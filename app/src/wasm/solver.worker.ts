/// <reference lib="webworker" />

import { extractRootActionFrequencies } from './parse-results';
import type {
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
    }
  } catch (err) {
    post({
      type: 'error',
      runId: msg.type === 'solve' ? msg.runId : 'probe',
      message: err instanceof Error ? err.message : String(err),
    });
  }
});
