import {
  cardToDisplay,
  cardToString,
  combosToRawRange,
  decodePostflopChunk,
  remapChunkSuits,
} from '@schema/postflop-chunk';
import type {
  DecodedChanceNode,
  DecodedDecisionNode,
  DecodedPostflopChunk,
  DecodedTurnLeafNode,
  FlopTextureGroup,
  ManifestSpotEntry,
  PostflopManifest,
} from '@schema/postflop.types';
import type { GameType, StackDepthBb, TableFormat } from '@schema/preflop.types';
import {
  AlertCircle,
  ChevronRight,
  Cpu,
  Grid3x3,
  Layers,
  Loader2,
  RotateCcw,
  Square,
  Trophy,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  aggregateHandGroups,
  aggregateMatrixCells,
  buildPlainEnglishPostflopSummary,
  getPostflopActionToken,
} from '../lib/postflop';
import { loadSimplifiedView, saveSimplifiedView } from '../lib/storage';
import { useRiverSolver } from '../wasm/useRiverSolver';
import { ComboInspector } from './ComboInspector';
import { HandGroupsPanel } from './HandGroupsPanel';
import { PostflopMatrix } from './PostflopMatrix';
import { RunoutPicker } from './RunoutPicker';

const CHUNKS_BASE = (import.meta.env.VITE_CHUNKS_BASE_URL as string | undefined)?.replace(/\/+$/, '') || '/chunks/v1';

const TEXTURE_LABELS: Record<FlopTextureGroup, string> = {
  'ace-high-dry': 'Ace-high dry',
  broadway: 'Broadway',
  'low-connected': 'Low connected',
  paired: 'Paired',
  monotone: 'Monotone',
  'two-tone': 'Two-tone',
};

interface BreadcrumbStep {
  label: string;
  street: 'flop' | 'turn' | 'river';
  nodeIdx: number;
}

interface PostflopScreenProps {
  gameType: GameType;
  format: TableFormat;
  mttStackBb: StackDepthBb;
}

function formatBoardBadges(board: number[]): string {
  return board.map(cardToDisplay).join(' ');
}

export function PostflopScreen({ gameType, format, mttStackBb }: PostflopScreenProps) {
  const targetStack = gameType === 'cash' ? 100 : mttStackBb === 20 ? 20 : 40;

  const [manifest, setManifest] = useState<PostflopManifest | null>(null);
  const [manifestError, setManifestError] = useState<string | null>(null);
  const [selectedSpotKey, setSelectedSpotKey] = useState<string | null>(null);

  const [flopChunk, setFlopChunk] = useState<DecodedPostflopChunk | null>(null);
  const [turnChunk, setTurnChunk] = useState<DecodedPostflopChunk | null>(null);
  const [activeTurnCard, setActiveTurnCard] = useState<number | null>(null);
  const [activeRiverCard, setActiveRiverCard] = useState<number | null>(null);
  const [chunkLoading, setChunkLoading] = useState(false);
  const [chunkError, setChunkError] = useState<string | null>(null);

  const [street, setStreet] = useState<'flop' | 'turn' | 'river'>('flop');
  const [nodeIdx, setNodeIdx] = useState<number>(0);
  const [trail, setTrail] = useState<BreadcrumbStep[]>([]);

  const [viewTab, setViewTab] = useState<'grid' | 'groups'>('grid');
  const [isSimplifiedView, setIsSimplifiedView] = useState<boolean>(() => loadSimplifiedView());
  const [selectedHand, setSelectedHand] = useState<string | null>(null);

  const riverSolver = useRiverSolver();

  useEffect(() => {
    let active = true;
    fetch(`${CHUNKS_BASE}/manifest.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to load postflop manifest (HTTP ${res.status})`);
        return res.json() as Promise<PostflopManifest>;
      })
      .then((data) => {
        if (!active) return;
        setManifest(data);
        setManifestError(null);
      })
      .catch((err) => {
        if (!active) return;
        setManifestError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      active = false;
    };
  }, []);

  const formationsById = useMemo(() => {
    const map = new Map<string, PostflopManifest['formations'][number]>();
    if (!manifest) return map;
    for (const f of manifest.formations) map.set(f.id, f);
    return map;
  }, [manifest]);

  // Filter spots matching the active gameType & stack, falling back to all calibrated spots if none match yet
  const { visibleSpots, showingAllFallback } = useMemo(() => {
    if (!manifest) return { visibleSpots: [] as ManifestSpotEntry[], showingAllFallback: false };
    const matched = manifest.spots.filter((s) => {
      const f = formationsById.get(s.formationId);
      if (!f) return false;
      return f.gameType === gameType && f.stackBb === targetStack && f.formats.includes(format);
    });
    if (matched.length > 0) {
      return { visibleSpots: matched, showingAllFallback: false };
    }
    return { visibleSpots: manifest.spots, showingAllFallback: manifest.spots.length > 0 };
  }, [format, formationsById, gameType, manifest, targetStack]);

  useEffect(() => {
    if (visibleSpots.length === 0) return;
    setSelectedSpotKey((prev) => {
      if (prev && visibleSpots.some((s) => s.spotKey === prev)) return prev;
      return visibleSpots[0].spotKey;
    });
  }, [visibleSpots]);

  const activeSpot = useMemo(
    () => manifest?.spots.find((s) => s.spotKey === selectedSpotKey) ?? null,
    [manifest, selectedSpotKey],
  );
  const activeFormation = activeSpot ? formationsById.get(activeSpot.formationId) ?? null : null;

  // Fetch Tier A flop chunk whenever selected spot changes
  useEffect(() => {
    if (!activeSpot) return;
    let cancelled = false;
    setChunkLoading(true);
    setChunkError(null);
    setTurnChunk(null);
    setActiveTurnCard(null);
    setActiveRiverCard(null);
    setSelectedHand(null);
    riverSolver.reset();

    fetch(`${CHUNKS_BASE}/${activeSpot.flopPath}`)
      .then((res) => {
        if (!res.ok) throw new Error(`Failed loading flop chunk (HTTP ${res.status})`);
        return res.arrayBuffer();
      })
      .then((buf) => {
        if (cancelled) return;
        const decoded = decodePostflopChunk(buf);
        setFlopChunk(decoded);
        setStreet('flop');
        setNodeIdx(0);
        setTrail([{ label: `Flop ${formatBoardBadges(decoded.board)}`, street: 'flop', nodeIdx: 0 }]);
        setChunkLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setChunkError(err instanceof Error ? err.message : String(err));
        setChunkLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeSpot]); // eslint-disable-line react-hooks/exhaustive-deps

  const activeChunk: DecodedPostflopChunk | null =
    street === 'river'
      ? (riverSolver.result?.chunk ?? null)
      : street === 'turn'
        ? turnChunk
        : flopChunk;

  const currentNode = activeChunk?.nodes[nodeIdx] ?? null;

  const decisionNode: DecodedDecisionNode | null =
    currentNode?.type === 'decision' ? currentNode : null;
  const chanceNode: DecodedChanceNode | null =
    currentNode?.type === 'chance' ? currentNode : null;
  const turnLeafNode: DecodedTurnLeafNode | null =
    currentNode?.type === 'turn-leaf' ? currentNode : null;

  const actingCombos = useMemo(() => {
    if (!activeChunk || !decisionNode) return null;
    return decisionNode.actingPlayer === 'oop' ? activeChunk.oopCombos : activeChunk.ipCombos;
  }, [activeChunk, decisionNode]);

  const actingSeatLabel = useMemo(() => {
    if (!decisionNode || !activeFormation) return 'Player';
    return decisionNode.actingPlayer === 'oop'
      ? `${activeFormation.oopSeat} (OOP)`
      : `${activeFormation.ipSeat} (IP)`;
  }, [activeFormation, decisionNode]);

  const matrixCells = useMemo(() => {
    if (!decisionNode || !actingCombos || !activeChunk) return {};
    return aggregateMatrixCells(decisionNode, actingCombos, activeChunk.board);
  }, [activeChunk, actingCombos, decisionNode]);

  const handGroups = useMemo(() => {
    if (!decisionNode || !actingCombos || !activeChunk) return [];
    return aggregateHandGroups(decisionNode, actingCombos, activeChunk.board);
  }, [activeChunk, actingCombos, decisionNode]);

  const handleTakeAction = (actionIdx: number) => {
    if (!decisionNode || !activeChunk) return;
    const action = decisionNode.actions[actionIdx];
    if (!action || action.childNodeIdx >= activeChunk.nodes.length) return;
    setSelectedHand(null);
    setNodeIdx(action.childNodeIdx);
    setTrail((prev) => [
      ...prev,
      {
        label: `${decisionNode.actingPlayer === 'oop' ? activeFormation?.oopSeat ?? 'OOP' : activeFormation?.ipSeat ?? 'IP'} ${action.label}`,
        street,
        nodeIdx: action.childNodeIdx,
      },
    ]);
  };

  const handleJumpBreadcrumb = (index: number) => {
    const step = trail[index];
    if (!step) return;
    setSelectedHand(null);
    setTrail(trail.slice(0, index + 1));
    setStreet(step.street);
    setNodeIdx(step.nodeIdx);
    if (step.street === 'flop') {
      setTurnChunk(null);
      setActiveTurnCard(null);
      setActiveRiverCard(null);
      riverSolver.reset();
    } else if (step.street === 'turn') {
      setActiveRiverCard(null);
      riverSolver.reset();
    }
  };

  const handleSelectTurnCard = async (card: number) => {
    if (!flopChunk || !chanceNode || !activeSpot) return;
    if (!chanceNode.hasTurnChunks) {
      setChunkError(
        `Turn line "${chanceNode.lineId}" was reached under 1% of the time and was not pre-stored.`,
      );
      return;
    }

    const canonCard = flopChunk.turnIsoCard?.[card] ?? card;
    if (canonCard === 255) return;
    const permOffset = card * 4;
    const suitPerm = flopChunk.turnSuitPerm
      ? flopChunk.turnSuitPerm.slice(permOffset, permOffset + 4)
      : new Uint8Array([0, 1, 2, 3]);

    setChunkLoading(true);
    setChunkError(null);
    setSelectedHand(null);
    setActiveRiverCard(null);
    riverSolver.reset();

    const cardStr = cardToString(canonCard);
    try {
      const res = await fetch(
        `${CHUNKS_BASE}/${activeSpot.turnBasePath}/${chanceNode.lineId}/${cardStr}.bin`,
      );
      if (!res.ok) throw new Error(`Turn chunk ${cardStr}.bin not found (HTTP ${res.status})`);
      const buf = await res.arrayBuffer();
      const rawDecoded = decodePostflopChunk(buf);
      const remapped = remapChunkSuits(rawDecoded, suitPerm);
      setTurnChunk(remapped);
      setActiveTurnCard(card);
      setStreet('turn');
      setNodeIdx(0);
      setTrail((prev) => [
        ...prev,
        { label: `Turn ${cardToDisplay(card)}`, street: 'turn', nodeIdx: 0 },
      ]);
    } catch (err) {
      setChunkError(err instanceof Error ? err.message : String(err));
    } finally {
      setChunkLoading(false);
    }
  };

  const handleSelectRiverCard = (riverCard: number) => {
    if (!turnChunk || !turnLeafNode || !activeFormation) return;
    const oopRawRange = combosToRawRange(turnChunk.oopCombos, turnLeafNode.oopWeights);
    const ipRawRange = combosToRawRange(turnChunk.ipCombos, turnLeafNode.ipWeights);
    const board5 = [...turnChunk.board, riverCard];

    setSelectedHand(null);
    setActiveRiverCard(riverCard);
    riverSolver.solveRiver({
      board: board5,
      oopRawRange,
      ipRawRange,
      startingPot: Math.max(10, turnLeafNode.pot),
      effectiveStack: Math.max(10, turnLeafNode.remainingStack),
      rakeRate: activeFormation.rakeRate,
      rakeCap: activeFormation.rakeCap,
      betSizes: activeFormation.riverBetSizes,
      raiseSizes: activeFormation.riverRaiseSizes,
      targetExploitabilityPct: 0.3,
      maxIterations: 350,
    });
  };

  // When a live Tier C river solve completes, enter the solved river tree seamlessly!
  useEffect(() => {
    if (!riverSolver.result || activeRiverCard === null) return;
    setStreet('river');
    setNodeIdx(0);
    setTrail((prev) => {
      const withoutPriorRiver = prev.filter((step) => step.street !== 'river');
      return [
        ...withoutPriorRiver,
        {
          label: `River ${cardToDisplay(activeRiverCard)}`,
          street: 'river',
          nodeIdx: 0,
        },
      ];
    });
  }, [riverSolver.result, activeRiverCard]);

  const toggleSimplified = () => {
    setIsSimplifiedView((prev) => {
      const next = !prev;
      saveSimplifiedView(next);
      return next;
    });
  };

  const visibleActions = useMemo(
    () => (decisionNode ? decisionNode.actions.filter((a) => a.aggFreqPct >= 3) : []),
    [decisionNode],
  );

  // Group spots by texture for the left-rail Flop Picker
  const spotsByTexture = useMemo(() => {
    const groups = new Map<FlopTextureGroup, ManifestSpotEntry[]>();
    for (const spot of visibleSpots) {
      const list = groups.get(spot.texture) ?? [];
      list.push(spot);
      groups.set(spot.texture, list);
    }
    return groups;
  }, [visibleSpots]);

  const currentBoard =
    street === 'river' && riverSolver.result
      ? riverSolver.result.chunk.board
      : street === 'turn' && turnChunk
        ? turnChunk.board
        : flopChunk?.board ?? [];

  return (
    <main className="w-full px-3 py-4 sm:px-5 lg:px-6 xl:px-8">
      {manifestError && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-xl border border-[#C43E1A]/40 bg-[#FDEEE9] p-3.5 text-xs text-[#8E1C14]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{manifestError}</span>
        </div>
      )}

      {showingAllFallback && (
        <div
          role="status"
          className="mb-4 flex items-start gap-2 rounded-xl border border-[#8DA8CE]/70 bg-[#EBF1FA] px-3.5 py-2 text-xs text-[#24416B]"
        >
          <Trophy className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Showing all calibrated Phase 2 spots across Cash 100bb, MTT 40bb, and MTT 20bb. Full
            275-spot catalog loads once batch solve completes.
          </span>
        </div>
      )}

      {/* Full-width 3-column Postflop Explorer workbench */}
      <div className="grid min-w-0 gap-5 lg:grid-cols-[310px_minmax(0,1fr)] lg:items-start xl:grid-cols-[310px_minmax(0,1fr)_340px]">
        {/* Left Rail: Flop & Formation Catalog Picker */}
        <aside
          aria-label="Spot and flop catalog"
          className="flex min-w-0 flex-col gap-3 rounded-xl border border-[#D4DCD5] bg-white p-3.5 sm:p-4"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-bold text-[#141C18]">Solved spots</h2>
            <span className="font-mono-num text-[11px] text-[#4A5A51]">
              {visibleSpots.length} available
            </span>
          </div>

          {visibleSpots.length === 0 ? (
            <p className="text-xs text-[#4A5A51]">
              No solved spots found in manifest yet. Run <code className="font-mono-num">open-gto-batch calibrate</code> to export chunks.
            </p>
          ) : (
            <div className="space-y-3">
              {[...spotsByTexture.entries()].map(([texture, spots]) => (
                <div key={texture}>
                  <h3 className="mb-1.5 text-xs font-semibold text-[#4A5A51]">
                    {TEXTURE_LABELS[texture] ?? texture}
                  </h3>
                  <div className="space-y-1.5">
                    {spots.map((spot) => {
                      const f = formationsById.get(spot.formationId);
                      const isSelected = spot.spotKey === selectedSpotKey;
                      return (
                        <button
                          key={spot.spotKey}
                          type="button"
                          onClick={() => setSelectedSpotKey(spot.spotKey)}
                          className={`focus-ring flex w-full flex-col items-start rounded-lg border p-2.5 text-left transition-colors ${
                            isSelected
                              ? 'border-[#174B38] bg-[#EAEFEA]'
                              : 'border-[#D4DCD5] bg-[#F8FAF8] hover:border-[#174B38]/60 hover:bg-white'
                          }`}
                        >
                          <div className="flex w-full items-center justify-between gap-2">
                            <span className="font-mono-num text-sm font-bold text-[#141C18]">
                              {spot.flop}
                            </span>
                            <span
                              className={`rounded-sm px-1.5 py-0.5 font-mono-num text-[10px] font-semibold ${
                                f?.gameType === 'mtt'
                                  ? 'bg-[#EBF1FA] text-[#24416B]'
                                  : 'bg-white text-[#174B38] ring-1 ring-[#D4DCD5]'
                              }`}
                            >
                              {f ? `${f.gameType === 'mtt' ? 'MTT' : 'Cash'} ${f.stackBb}bb` : ''}
                            </span>
                          </div>
                          <span className="mt-0.5 text-xs font-medium text-[#141C18]">
                            {f?.label ?? spot.formationId}
                          </span>
                          <span className="mt-1 font-mono-num text-[10px] text-[#4A5A51]">
                            Exploit {spot.exploitabilityPct.toFixed(2)}% ·{' '}
                            {(spot.flopBytesBr / 1024).toFixed(1)} KB br · {spot.turnChunkCount}{' '}
                            turns
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </aside>

        {/* Center Canvas: Line Breadcrumb -> Summary Card -> Action Bar -> Grid / Hand Groups */}
        <section aria-label="Postflop strategy explorer" className="flex min-w-0 flex-col gap-3.5">
          {/* Line Breadcrumb */}
          <nav
            aria-label="Action line breadcrumb"
            className="flex flex-wrap items-center gap-1 rounded-xl border border-[#D4DCD5] bg-white px-3.5 py-2.5 text-xs"
          >
            {activeFormation && (
              <span className="mr-1 font-semibold text-[#174B38]">
                {activeFormation.ipSeat} vs {activeFormation.oopSeat} {activeFormation.potType}
              </span>
            )}
            {trail.map((step, idx) => (
              <span key={`${step.street}-${step.nodeIdx}-${idx}`} className="inline-flex items-center">
                <ChevronRight className="mx-0.5 h-3.5 w-3.5 text-[#9BA8A0]" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => handleJumpBreadcrumb(idx)}
                  className={`focus-ring rounded-md px-2 py-0.5 font-medium transition-colors ${
                    idx === trail.length - 1
                      ? 'bg-[#174B38] text-white'
                      : 'bg-[#F3F5F2] text-[#141C18] hover:bg-[#EAEFEA]'
                  }`}
                >
                  {step.label}
                </button>
              </span>
            ))}
            {trail.length > 1 && (
              <button
                type="button"
                onClick={() => handleJumpBreadcrumb(0)}
                className="focus-ring ml-auto inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-[#4A5A51] hover:bg-[#F3F5F2] hover:text-[#141C18]"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Reset to flop</span>
              </button>
            )}
          </nav>

          {chunkError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#C43E1A]/40 bg-[#FDEEE9] p-3 text-xs text-[#8E1C14]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{chunkError}</span>
            </div>
          )}

          {chunkLoading && (
            <div className="flex items-center gap-2 rounded-xl border border-[#D4DCD5] bg-white p-5 text-sm text-[#4A5A51]">
              <Loader2 className="h-4 w-4 animate-spin text-[#174B38]" aria-hidden="true" />
              <span>Loading compressed strategy chunk…</span>
            </div>
          )}

          {/* Live Tier C River Solve Progress Banner */}
          {riverSolver.solving && (
            <div
              aria-live="polite"
              className="rounded-xl border border-[#174B38]/40 bg-white p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#141C18]">
                <span className="inline-flex items-center gap-1.5">
                  <Cpu className="h-4 w-4 text-[#174B38]" aria-hidden="true" />
                  Solving river live in browser (Tier C WASM)…
                  {riverSolver.progress && (
                    <span className="font-mono-num text-[#174B38]">
                      iter {riverSolver.progress.iteration} ·{' '}
                      {riverSolver.progress.exploitabilityPct.toFixed(2)}% pot
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={riverSolver.cancel}
                  className="focus-ring inline-flex items-center gap-1 rounded-md border border-[#C43E1A] bg-[#FDEEE9] px-2.5 py-1 text-[11px] text-[#8E1C14]"
                >
                  <Square className="h-3 w-3" aria-hidden="true" />
                  Cancel
                </button>
              </div>
            </div>
          )}

          {riverSolver.error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#C43E1A]/40 bg-[#FDEEE9] p-3 text-xs text-[#8E1C14]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{riverSolver.error}</span>
            </div>
          )}

          {/* Summary Card First + Action Bar when at a Decision Node */}
          {!chunkLoading && decisionNode && activeChunk && (
            <>
              <div className="rounded-xl border border-[#D4DCD5] bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="text-base font-bold text-[#141C18] sm:text-lg">
                        {actingSeatLabel} to act
                      </h1>
                      <span className="rounded-md bg-[#EAEFEA] px-2 py-0.5 font-mono-num text-xs font-semibold text-[#174B38]">
                        {formatBoardBadges(currentBoard)}
                      </span>
                      <span className="font-mono-num text-xs text-[#4A5A51]">
                        Pot {(decisionNode.pot / 10).toFixed(1)}bb · Stack{' '}
                        {(decisionNode.remainingStack / 10).toFixed(1)}bb
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-[#141C18]">
                      {buildPlainEnglishPostflopSummary(decisionNode, actingSeatLabel)}
                    </p>
                    {street === 'river' && riverSolver.result && (
                      <p className="mt-1 font-mono-num text-[11px] text-[#174B38]">
                        Solved live in browser ({riverSolver.result.elapsedMs} ms ·{' '}
                        {riverSolver.result.mode.toUpperCase()} {riverSolver.result.threads}T ·
                        exploit {riverSolver.result.exploitabilityPct.toFixed(2)}% pot)
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      role="tablist"
                      aria-label="Strategy view"
                      className="inline-flex rounded-lg border border-[#D4DCD5] bg-[#F3F5F2] p-0.5"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={viewTab === 'grid'}
                        onClick={() => setViewTab('grid')}
                        className={`focus-ring inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${
                          viewTab === 'grid'
                            ? 'bg-white text-[#141C18] shadow-2xs'
                            : 'text-[#4A5A51]'
                        }`}
                      >
                        <Grid3x3 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>13x13 Grid</span>
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={viewTab === 'groups'}
                        onClick={() => setViewTab('groups')}
                        className={`focus-ring inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${
                          viewTab === 'groups'
                            ? 'bg-white text-[#141C18] shadow-2xs'
                            : 'text-[#4A5A51]'
                        }`}
                      >
                        <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Hand Groups</span>
                      </button>
                    </div>

                    {viewTab === 'grid' && (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isSimplifiedView}
                        onClick={toggleSimplified}
                        className="focus-ring inline-flex items-center gap-2 rounded-lg border border-[#D4DCD5] bg-[#F3F5F2] px-3 py-1.5 text-xs font-semibold text-[#141C18]"
                      >
                        <span>Simplified</span>
                        <span
                          aria-hidden="true"
                          className={`inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors ${
                            isSimplifiedView ? 'bg-[#174B38]' : 'bg-[#B5C0B9]'
                          }`}
                        >
                          <span
                            className={`h-3 w-3 rounded-full bg-white transition-transform ${
                              isSimplifiedView ? 'translate-x-3' : 'translate-x-0'
                            }`}
                          />
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Stacked overall action bar */}
                <div
                  aria-hidden="true"
                  className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-[#E3E8E5]"
                >
                  {decisionNode.actions.map((act) => {
                    const token = getPostflopActionToken(act.kind, act.potPct);
                    return (
                      <div
                        key={`bar-${act.label}`}
                        style={{ width: `${act.aggFreqPct}%`, backgroundColor: token.bg }}
                      />
                    );
                  })}
                </div>

                {/* Clickable Action Bar (actions <3% hidden per roadmap spec) */}
                <div className="mt-3 flex flex-wrap gap-2">
                  {decisionNode.actions.map((act, idx) => {
                    if (act.aggFreqPct < 3 && visibleActions.length > 0) return null;
                    const token = getPostflopActionToken(act.kind, act.potPct);
                    return (
                      <button
                        key={`act-${act.label}-${idx}`}
                        type="button"
                        onClick={() => handleTakeAction(idx)}
                        className="focus-ring inline-flex items-center gap-2 rounded-lg border border-[#D4DCD5] bg-[#F8FAF8] px-3 py-2 text-xs font-semibold text-[#141C18] transition-colors hover:border-[#174B38] hover:bg-white"
                      >
                        <span
                          aria-hidden="true"
                          className="h-3 w-3 rounded-xs"
                          style={{ backgroundColor: token.bg }}
                        />
                        <span>{act.label}</span>
                        <span className="font-mono-num text-[#4A5A51]">
                          {act.aggFreqPct.toFixed(1)}%
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Matrix or Beginner Hand Groups Tab */}
              {viewTab === 'grid' ? (
                <div className="mx-auto w-full max-w-[700px]">
                  <PostflopMatrix
                    cells={matrixCells}
                    actions={decisionNode.actions}
                    isSimplifiedView={isSimplifiedView}
                    selectedHand={selectedHand}
                    onSelectHand={(hand) =>
                      setSelectedHand((prev) => (prev === hand ? null : hand))
                    }
                  />
                </div>
              ) : (
                <HandGroupsPanel groups={handGroups} actions={decisionNode.actions} />
              )}
            </>
          )}

          {/* Chance Node -> Pick Turn Card (Tier B Lazy Chunk) */}
          {!chunkLoading && chanceNode && flopChunk && (
            <div className="space-y-3">
              <div className="rounded-xl border border-[#174B38]/40 bg-white p-4">
                <h2 className="text-base font-bold text-[#141C18]">
                  Flop action complete — deal a turn card
                </h2>
                <p className="mt-1 text-xs text-[#4A5A51]">
                  Line <code className="font-mono-num font-semibold">{chanceNode.lineId}</code> ·
                  Pot {(chanceNode.pot / 10).toFixed(1)}bb · Stack{' '}
                  {(chanceNode.remainingStack / 10).toFixed(1)}bb. Pick any turn card to fetch its
                  lazy Tier B strategy chunk (suit-equivalent turns share canonical files).
                </p>
              </div>
              <RunoutPicker
                title="Pick Turn Card (Tier B)"
                subtitle="Loads compressed turn strategy chunk on demand."
                deadCards={flopChunk.board}
                selectedCard={activeTurnCard}
                onSelectCard={handleSelectTurnCard}
              />
            </div>
          )}

          {/* Turn Leaf Node -> Pick River Card (Tier C Live Browser WASM Solve) */}
          {!chunkLoading && turnLeafNode && turnChunk && (
            <div className="space-y-3">
              <div className="rounded-xl border border-[#174B38]/40 bg-white p-4">
                <h2 className="text-base font-bold text-[#141C18]">
                  Turn action complete — solve any river live in your browser
                </h2>
                <p className="mt-1 text-xs text-[#4A5A51]">
                  Pot {(turnLeafNode.pot / 10).toFixed(1)}bb · Stack{' '}
                  {(turnLeafNode.remainingStack / 10).toFixed(1)}bb. Picking a river card feeds the
                  exact turn-end ranges directly into the browser WASM engine (Tier C) and opens the
                  solved river strategy right here.
                </p>
              </div>
              <RunoutPicker
                title="Pick River Card (Tier C Live WASM Solve)"
                subtitle="Solves in ~40–200 ms on desktop using the exact turn-end OOP & IP ranges."
                deadCards={turnChunk.board}
                selectedCard={activeRiverCard}
                disabled={riverSolver.solving}
                onSelectCard={handleSelectRiverCard}
              />
            </div>
          )}

          {/* Terminal Fold / Showdown Node */}
          {!chunkLoading && currentNode?.type === 'terminal' && (
            <div className="rounded-xl border border-[#D4DCD5] bg-white p-5">
              <h2 className="text-base font-bold text-[#141C18]">Hand reached showdown or fold</h2>
              <p className="mt-1 text-xs text-[#4A5A51]">
                Pot {(currentNode.pot / 10).toFixed(1)}bb. Click any step in the breadcrumb bar
                above to explore another branch.
              </p>
            </div>
          )}
        </section>

        {/* Right Rail: Combo Inspector + Quick Spot Metrics */}
        <div className="flex min-w-0 flex-col gap-4">
          {decisionNode && (
            <ComboInspector
              cell={selectedHand ? (matrixCells[selectedHand] ?? null) : null}
              actions={decisionNode.actions}
              onClose={() => setSelectedHand(null)}
            />
          )}

          {activeSpot && activeFormation && (
            <aside
              aria-label="Spot solver metadata"
              className="hidden rounded-xl border border-[#D4DCD5] bg-white p-4 text-xs text-[#4A5A51] xl:block"
            >
              <h2 className="text-sm font-bold text-[#141C18]">Solver verification</h2>
              <dl className="mt-2.5 space-y-2">
                <div className="flex justify-between gap-2">
                  <dt>Exploitability</dt>
                  <dd className="font-mono-num font-semibold text-[#174B38]">
                    {activeSpot.exploitabilityPct.toFixed(3)}% pot
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Max 5% rounding drift</dt>
                  <dd className="font-mono-num font-semibold text-[#141C18]">
                    {activeSpot.maxRoundingDriftPct.toFixed(2)}%
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Flop chunk (Brotli)</dt>
                  <dd className="font-mono-num font-semibold text-[#141C18]">
                    {(activeSpot.flopBytesBr / 1024).toFixed(1)} KB
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Turn chunks stored</dt>
                  <dd className="font-mono-num font-semibold text-[#141C18]">
                    {activeSpot.turnChunkCount} ({(activeSpot.turnBytesBrTotal / 1024).toFixed(0)}{' '}
                    KB br)
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Rake / Ante</dt>
                  <dd className="font-mono-num font-semibold text-[#141C18]">
                    {activeFormation.rakeRate === 0
                      ? `0% · ${activeFormation.anteBb}bb BBA`
                      : `${Math.round(activeFormation.rakeRate * 100)}% (${activeFormation.rakeCap / 10}bb cap)`}
                  </dd>
                </div>
              </dl>
            </aside>
          )}
        </div>
      </div>
    </main>
  );
}
