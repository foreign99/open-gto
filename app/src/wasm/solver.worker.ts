/// <reference lib="webworker" />

import { formatPostflopActionLabel } from '@schema/postflop-chunk';
import type {
  DecodedChunkNode,
  DecodedNodeAction,
  DecodedPostflopChunk,
  PostflopActionKind,
} from '@schema/postflop.types';
import { extractRootActionFrequencies } from './parse-results';
import type {
  RiverSolveRequest,
  SolverMode,
  SolverSpotConfig,
  WorkerInboundMessage,
  WorkerOutboundMessage,
} from './solver-types';

type SolverModule = typeof import('./pkg/solver-st/solver');
type MultiThreadSolverModule = typeof import('./pkg/solver-mt/solver');

interface LoadedEngine {
  mode: SolverMode;
  threads: number;
  mod: SolverModule;
}

let cachedEngine: LoadedEngine | null = null;

function post(msg: WorkerOutboundMessage): void {
  self.postMessage(msg);
}

function canUseWasmThreads(): boolean {
  return (
    typeof self.crossOriginIsolated === 'boolean' &&
    self.crossOriginIsolated &&
    typeof SharedArrayBuffer !== 'undefined'
  );
}

function pickThreadCount(): number {
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
  return Math.max(2, Math.min(cores, 8));
}

async function ensureEngine(preferMultiThread: boolean): Promise<LoadedEngine> {
  const wantMt = preferMultiThread && canUseWasmThreads();
  const targetMode: SolverMode = wantMt ? 'mt' : 'st';

  if (cachedEngine && cachedEngine.mode === targetMode) {
    return cachedEngine;
  }

  if (targetMode === 'mt') {
    try {
      const mtMod: MultiThreadSolverModule = await import('./pkg/solver-mt/solver');
      await mtMod.default();
      const threads = pickThreadCount();
      await mtMod.initThreadPool(threads);
      cachedEngine = { mode: 'mt', threads, mod: mtMod as unknown as SolverModule };
      return cachedEngine;
    } catch {
      // Automatic fallback to single-threaded WASM if threaded init fails.
    }
  }

  const stMod: SolverModule = await import('./pkg/solver-st/solver');
  await stMod.default();
  cachedEngine = { mode: 'st', threads: 1, mod: stMod };
  return cachedEngine;
}

function parseRawActionKind(raw: string): { kind: PostflopActionKind; amount: number } {
  const [prefix, amtStr] = raw.split(':');
  const amount = Number(amtStr ?? '0');
  if (prefix === 'Fold') return { kind: 'Fold', amount: 0 };
  if (prefix === 'Check') return { kind: 'Check', amount: 0 };
  if (prefix === 'Call') return { kind: 'Call', amount: 0 };
  if (prefix === 'Bet') return { kind: 'Bet', amount };
  if (prefix === 'Raise') return { kind: 'Raise', amount };
  if (prefix === 'Allin') return { kind: 'AllIn', amount };
  return { kind: 'Check', amount: 0 };
}

function quantizeRow20(probs: number[]): number[] {
  const scaled = probs.map((p) => Math.max(0, Math.min(1, p)) * 20);
  const floors = scaled.map((v) => Math.floor(v));
  let sum = floors.reduce((a, b) => a + b, 0);
  if (sum < 20) {
    const order = scaled
      .map((v, idx) => ({ idx, rem: v - Math.floor(v) }))
      .sort((a, b) => b.rem - a.rem);
    for (let i = 0; i < 20 - sum && i < order.length; i++) {
      floors[order[i].idx] += 1;
    }
  } else if (sum > 20) {
    while (sum > 20) {
      let bestIdx = 0;
      for (let i = 1; i < floors.length; i++) {
        if (floors[i] > floors[bestIdx]) bestIdx = i;
      }
      floors[bestIdx] -= 1;
      sum -= 1;
    }
  }
  return floors;
}

function extractRiverChunk(
  gm: ReturnType<SolverModule['GameManager']['new']>,
  request: RiverSolveRequest,
  exploitabilityPct: number,
  use16Bit: boolean,
): DecodedPostflopChunk {
  gm.apply_history([]);
  const oopCombos = new Uint16Array(gm.private_cards(0));
  const ipCombos = new Uint16Array(gm.private_cards(1));
  const n0 = oopCombos.length;
  const n1 = ipCombos.length;
  const nodes: DecodedChunkNode[] = [];

  const walk = (history: number[]): number => {
    gm.apply_history(history);
    const playerStr = gm.current_player();
    const bets = gm.total_bet_amount([]);
    const pot = request.startingPot + (bets[0] ?? 0) + (bets[1] ?? 0);
    const remainingStack = Math.max(0, request.effectiveStack - Math.max(bets[0] ?? 0, bets[1] ?? 0));

    if (playerStr === 'terminal' || playerStr === 'chance') {
      const idx = nodes.length;
      nodes.push({ type: 'terminal', pot, remainingStack, reachFreqPct: 0 });
      return idx;
    }

    const actingPlayer: 'oop' | 'ip' = playerStr === 'oop' ? 'oop' : 'ip';
    const handCount = actingPlayer === 'oop' ? n0 : n1;
    const actionsStr = gm.actions_after([]);
    const rawActions = actionsStr.split('/');
    const results = gm.get_results();
    const isEmptyFlag = results[2];

    const weightsStart = actingPlayer === 'oop' ? 3 : 3 + n0;
    const normStart = actingPlayer === 'oop' ? 3 + n0 + n1 : 3 + 2 * n0 + n1;
    const weightSrc = isEmptyFlag === 0 ? normStart : weightsStart;
    const strategyStart = isEmptyFlag === 0 ? 3 + 5 * n0 + 5 * n1 : 3 + 2 * n0 + 2 * n1;

    let totalWeight = 0;
    const actingWeights = new Uint8Array(handCount);
    for (let h = 0; h < handCount; h++) {
      const rawW = results[weightsStart + h] ?? 0;
      actingWeights[h] = Math.round(Math.max(0, Math.min(1, rawW)) * 255);
      totalWeight += results[weightSrc + h] ?? 0;
    }

    const numActions = rawActions.length;
    const strategies = new Uint8Array(handCount * numActions);
    const aggWeighted = new Array<number>(numActions).fill(0);

    for (let h = 0; h < handCount; h++) {
      const row: number[] = [];
      for (let a = 0; a < numActions; a++) {
        row.push(results[strategyStart + a * handCount + h] ?? 0);
      }
      const q = quantizeRow20(row);
      const w = results[weightSrc + h] ?? 0;
      for (let a = 0; a < numActions; a++) {
        strategies[h * numActions + a] = q[a];
        aggWeighted[a] += (q[a] / 20) * w;
      }
    }

    const myIdx = nodes.length;
    nodes.push({ type: 'terminal', pot, remainingStack, reachFreqPct: 0 });

    const decodedActions: DecodedNodeAction[] = [];
    for (let a = 0; a < numActions; a++) {
      const { kind, amount } = parseRawActionKind(rawActions[a]);
      const potPct = amount > 0 && pot > 0 ? Math.round((amount / pot) * 100) : 0;
      const aggFreqPct =
        totalWeight > 0 ? Math.round((aggWeighted[a] / totalWeight) * 1000) / 10 : 0;
      const childNodeIdx = walk([...history, a]);
      decodedActions.push({
        kind,
        amount,
        potPct,
        aggFreqPct,
        childNodeIdx,
        label: formatPostflopActionLabel(kind, potPct),
      });
    }

    nodes[myIdx] = {
      type: 'decision',
      actingPlayer,
      pot,
      remainingStack,
      reachFreqPct: history.length === 0 ? 100 : 0,
      actions: decodedActions,
      strategies,
      actingWeights,
    };
    return myIdx;
  };

  walk([]);

  return {
    version: 1,
    street: 'turn',
    board: request.board,
    startingPot: request.startingPot,
    effectiveStack: request.effectiveStack,
    exploitabilityPct: Math.round(exploitabilityPct * 100) / 100,
    is16BitSolved: use16Bit,
    oopCombos,
    ipCombos,
    turnIsoCard: null,
    turnSuitPerm: null,
    nodes,
  };
}

async function runRiverSolve(
  runId: string,
  request: RiverSolveRequest,
  preferMultiThread: boolean,
  use16Bit: boolean,
  memoryBudgetMb: number,
): Promise<void> {
  if (request.board.length !== 5 || request.startingPot <= 0 || request.effectiveStack <= 0) {
    post({ type: 'error', runId, message: 'River solve requires 5 board cards and positive pot/stack.' });
    return;
  }

  const engine = await ensureEngine(preferMultiThread);
  const { GameManager } = engine.mod;
  const gm = GameManager.new();

  try {
    const initError = gm.init(
      request.oopRawRange,
      request.ipRawRange,
      new Uint8Array(request.board),
      request.startingPot,
      request.effectiveStack,
      request.rakeRate,
      request.rakeCap,
      false,
      '',
      '',
      '',
      '',
      '',
      request.betSizes,
      request.raiseSizes,
      '',
      '',
      '',
      '',
      '',
      request.betSizes,
      request.raiseSizes,
      1.5,
      0.15,
      0.1,
      '',
      '',
    );

    if (initError) {
      post({ type: 'error', runId, message: `River solver init failed: ${initError}` });
      return;
    }

    const estimatedMemoryMb =
      Math.round((Number(gm.memory_usage(use16Bit)) / (1024 * 1024)) * 10) / 10;
    if (estimatedMemoryMb > memoryBudgetMb) {
      post({
        type: 'error',
        runId,
        message: `Estimated river solve memory (${estimatedMemoryMb} MB) exceeds ${memoryBudgetMb} MB cap.`,
        estimatedMemoryMb,
        budgetMb: memoryBudgetMb,
      });
      return;
    }

    gm.allocate_memory(use16Bit);
    const startTime = performance.now();
    let iterations = 0;
    let exploitabilityPct = Number.POSITIVE_INFINITY;

    for (let iter = 0; iter < request.maxIterations; iter++) {
      gm.solve_step(iter);
      iterations = iter + 1;
      if (iterations % 10 === 0 || iterations === request.maxIterations) {
        exploitabilityPct = (gm.exploitability() / request.startingPot) * 100;
        post({
          type: 'progress',
          runId,
          mode: engine.mode,
          threads: engine.threads,
          iteration: iterations,
          maxIterations: request.maxIterations,
          exploitabilityPct,
          elapsedMs: performance.now() - startTime,
          estimatedMemoryMb,
        });
        if (exploitabilityPct <= request.targetExploitabilityPct) break;
      }
    }

    gm.finalize();
    const chunk = extractRiverChunk(gm, request, exploitabilityPct, use16Bit);

    post({
      type: 'river-complete',
      runId,
      mode: engine.mode,
      threads: engine.threads,
      elapsedMs: Math.round(performance.now() - startTime),
      iterations,
      exploitabilityPct: Math.round(exploitabilityPct * 1000) / 1000,
      estimatedMemoryMb,
      chunk,
    });
  } finally {
    gm.free();
  }
}

async function runSolve(
  runId: string,
  spot: SolverSpotConfig,
  preferMultiThread: boolean,
  use16Bit: boolean,
  memoryBudgetMb: number,
): Promise<void> {
  if (spot.startingPot <= 0 || spot.effectiveStack <= 0) {
    post({ type: 'error', runId, message: 'Starting pot and effective stack must be positive.' });
    return;
  }

  const engine = await ensureEngine(preferMultiThread);
  const { GameManager, parse_board, parse_range } = engine.mod;

  const oopRange = parse_range(spot.oopRange);
  const ipRange = parse_range(spot.ipRange);
  const board = parse_board(spot.board);

  const gm = GameManager.new();
  try {
    const initError = gm.init(
      oopRange,
      ipRange,
      board,
      spot.startingPot,
      spot.effectiveStack,
      spot.rakeRate,
      spot.rakeCap,
      false,
      '',
      '',
      spot.betSizes,
      spot.raiseSizes,
      '',
      spot.betSizes,
      spot.raiseSizes,
      '',
      '',
      '',
      spot.betSizes,
      spot.raiseSizes,
      spot.betSizes,
      spot.raiseSizes,
      1.5,
      0.15,
      0.1,
      '',
      '',
    );

    if (initError) {
      post({ type: 'error', runId, message: `Solver init error: ${initError}` });
      return;
    }

    const estimatedBytes = Number(gm.memory_usage(use16Bit));
    const estimatedMemoryMb = Math.round((estimatedBytes / (1024 * 1024)) * 10) / 10;

    if (estimatedMemoryMb > memoryBudgetMb) {
      post({
        type: 'error',
        runId,
        message: `Estimated solver memory (${estimatedMemoryMb} MB) exceeds the ${memoryBudgetMb} MB device budget. Enable 16-bit mode or use a smaller bet tree.`,
        estimatedMemoryMb,
        budgetMb: memoryBudgetMb,
      });
      return;
    }

    gm.allocate_memory(use16Bit);

    const startTime = performance.now();
    const checkStride = spot.street === 'river' ? 10 : 5;
    let iteration = 0;
    let exploitabilityPct = Number.POSITIVE_INFINITY;
    let targetReached = false;

    for (let iter = 0; iter < spot.maxIterations; iter++) {
      gm.solve_step(iter);
      iteration = iter + 1;

      const shouldReport =
        iteration % checkStride === 0 || iteration === spot.maxIterations;

      if (shouldReport) {
        const rawExploitability = gm.exploitability();
        exploitabilityPct = (rawExploitability / spot.startingPot) * 100;
        const elapsedMs = performance.now() - startTime;

        post({
          type: 'progress',
          runId,
          mode: engine.mode,
          threads: engine.threads,
          iteration,
          maxIterations: spot.maxIterations,
          exploitabilityPct,
          elapsedMs,
          estimatedMemoryMb,
        });

        if (exploitabilityPct <= spot.targetExploitabilityPct) {
          targetReached = true;
          break;
        }
        if (elapsedMs >= spot.timeBudgetMs) {
          break;
        }
      }
    }

    gm.finalize();
    gm.apply_history([]);

    const actingPlayerRaw = gm.current_player();
    const actionsString = gm.actions_after([]);
    const results = gm.get_results();
    const oopHandCount = gm.private_cards(0).length;
    const ipHandCount = gm.private_cards(1).length;

    const rootActions =
      actingPlayerRaw === 'oop' || actingPlayerRaw === 'ip'
        ? extractRootActionFrequencies({
            actionsString,
            results,
            actingPlayer: actingPlayerRaw,
            oopHandCount,
            ipHandCount,
            startingPot: spot.startingPot,
          })
        : [];

    post({
      type: 'complete',
      runId,
      spotId: spot.id,
      spotLabel: spot.label,
      street: spot.street,
      mode: engine.mode,
      threads: engine.threads,
      use16Bit,
      elapsedMs: Math.round(performance.now() - startTime),
      iterations: iteration,
      exploitabilityPct: Math.round(exploitabilityPct * 1000) / 1000,
      targetReached,
      estimatedMemoryMb,
      actingPlayer: actingPlayerRaw === 'oop' ? spot.oopLabel : spot.ipLabel,
      rootActions,
    });
  } finally {
    gm.free();
  }
}

self.addEventListener('message', async (event: MessageEvent<WorkerInboundMessage>) => {
  const msg = event.data;
  try {
    if (msg.type === 'probe') {
      const engine = await ensureEngine(msg.preferMultiThread);
      post({
        type: 'ready',
        mode: engine.mode,
        threads: engine.threads,
        crossOriginIsolated: canUseWasmThreads(),
      });
      return;
    }

    if (msg.type === 'solve') {
      await runSolve(
        msg.runId,
        msg.spot,
        msg.preferMultiThread,
        msg.use16Bit,
        msg.memoryBudgetMb,
      );
      return;
    }

    if (msg.type === 'solve-river') {
      await runRiverSolve(
        msg.runId,
        msg.request,
        msg.preferMultiThread,
        msg.use16Bit,
        msg.memoryBudgetMb,
      );
    }
  } catch (err) {
    post({
      type: 'error',
      runId: msg.type === 'probe' ? 'probe' : msg.runId,
      message: err instanceof Error ? err.message : String(err),
    });
  }
});
