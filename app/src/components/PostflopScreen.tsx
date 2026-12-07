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

const CHUNKS_BASE =
  (import.meta.env.VITE_CHUNKS_BASE_URL as string | undefined)?.replace(/\/+$/, '') ||
  '/chunks/v1';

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
  const [showAllSpots, setShowAllSpots] = useState<boolean>(false);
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
  const [showGuides, setShowGuides] = useState<boolean>(true);
  const [selectedHand, setSelectedHand] = useState<string | null>(null);
  const [hoveredHand, setHoveredHand] = useState<string | null>(null);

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

  const { visibleSpots, showingAllFallback } = useMemo(() => {
    if (!manifest) return { visibleSpots: [] as ManifestSpotEntry[], showingAllFallback: false };
    if (showAllSpots) {
      return { visibleSpots: manifest.spots, showingAllFallback: false };
    }
    const matched = manifest.spots.filter((s) => {
      const f = formationsById.get(s.formationId);
      if (!f) return false;
      return f.gameType === gameType && f.stackBb === targetStack && f.formats.includes(format);
    });
    if (matched.length > 0) {
      return { visibleSpots: matched, showingAllFallback: false };
    }
    return { visibleSpots: manifest.spots, showingAllFallback: manifest.spots.length > 0 };
  }, [format, formationsById, gameType, manifest, showAllSpots, targetStack]);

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

  useEffect(() => {
    if (!activeSpot) return;
    let cancelled = false;
    setChunkLoading(true);
    setChunkError(null);
    setTurnChunk(null);
    setActiveTurnCard(null);
    setActiveRiverCard(null);
    setSelectedHand(null);
    setHoveredHand(null);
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
    setHoveredHand(null);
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
    setHoveredHand(null);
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
    setHoveredHand(null);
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
    setHoveredHand(null);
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

  const previewCell = hoveredHand
    ? (matrixCells[hoveredHand] ?? null)
    : selectedHand
      ? (matrixCells[selectedHand] ?? null)
      : null;

  return (
    <main className="w-full px-3 py-3 sm:px-5 lg:px-6 xl:px-8">
      {manifestError && (
        <div
          role="alert"
          className="mb-3 flex items-start gap-2 rounded-xl border border-[#C83E37]/40 bg-[#FEF2F2] p-3 text-xs text-[#991B1B]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{manifestError}</span>
        </div>
      )}

      {showingAllFallback && (
        <div
          role="status"
          className="mb-3 flex items-center gap-2 rounded-lg border border-[#93C5FD] bg-[#EFF6FF] px-3 py-1.5 text-xs text-[#1E40AF]"
        >
          <Trophy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Showing all {manifest?.spots.length ?? 0} calibrated spots across Cash 100bb, MTT 40bb,
            and MTT 20bb.
          </span>
        </div>
      )}

      {/* Full-width 3-column workbench — Action controls & summary in Left Rail so ALL 13 rows fit above the fold! */}
      <div className="grid min-w-0 gap-4 lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start xl:grid-cols-[300px_minmax(0,1fr)_320px]">
        {/* Left Rail: Active Decision Context & Actions + Solved Spots Picker */}
        <div className="flex min-w-0 flex-col gap-3">
          {/* Active Node Summary + Clickable Actions right in the Left Rail */}
          {!chunkLoading && decisionNode && activeChunk && (
            <section
              aria-label="Current decision and actions"
              className="rounded-xl border border-[#D5DEE9] bg-white p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#1D4ED8]">
                  {activeFormation
                    ? `${activeFormation.ipSeat} vs ${activeFormation.oopSeat} · ${activeFormation.potType}`
                    : 'Active Spot'}
                </span>
                <span className="font-mono-num rounded bg-[#EFF6FF] px-2 py-0.5 text-xs font-bold text-[#0F172A]">
                  {formatBoardBadges(currentBoard)}
                </span>
              </div>

              <div className="mt-2 flex items-baseline justify-between gap-2">
                <h1 className="text-base font-bold text-[#0F172A]">{actingSeatLabel} to act</h1>
                <span className="font-mono-num text-[11px] text-[#475569]">
                  Pot {(decisionNode.pot / 10).toFixed(1)} · {(decisionNode.remainingStack / 10).toFixed(0)}bb
                </span>
              </div>

              <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                {buildPlainEnglishPostflopSummary(decisionNode, actingSeatLabel)}
              </p>

              {street === 'river' && riverSolver.result && (
                <p className="mt-1.5 rounded-md bg-[#EFF6FF] px-2 py-1 font-mono-num text-[11px] font-semibold text-[#1D4ED8]">
                  Solved live ({riverSolver.result.elapsedMs} ms · {riverSolver.result.mode.toUpperCase()}{' '}
                  {riverSolver.result.threads}T · {riverSolver.result.exploitabilityPct.toFixed(2)}% pot)
                </p>
              )}

              <div
                aria-hidden="true"
                className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-[#DDE3EC]"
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

              <div className="mt-3 flex flex-col gap-1.5">
                {decisionNode.actions.map((act, idx) => {
                  if (act.aggFreqPct < 3 && visibleActions.length > 0) return null;
                  const token = getPostflopActionToken(act.kind, act.potPct);
                  return (
                    <button
                      key={`act-${act.label}-${idx}`}
                      type="button"
                      onClick={() => handleTakeAction(idx)}
                      className="focus-ring flex w-full items-center justify-between rounded-lg border border-[#D5DEE9] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#1D4ED8] hover:bg-white"
                    >
                      <span className="inline-flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="h-3 w-3 rounded-xs"
                          style={{ backgroundColor: token.bg }}
                        />
                        <span>{act.label}</span>
                      </span>
                      <span className="font-mono-num text-[#475569]">
                        {act.aggFreqPct.toFixed(1)}%
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Solved Spots Picker (with All / Current toggle!) */}
          <aside
            aria-label="Spot and flop catalog"
            className="rounded-xl border border-[#D5DEE9] bg-white p-3.5"
          >
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold text-[#0F172A]">
                Solved spots ({visibleSpots.length})
              </h2>
              {manifest && manifest.spots.length > visibleSpots.length && (
                <button
                  type="button"
                  onClick={() => setShowAllSpots(true)}
                  className="focus-ring text-[11px] font-semibold text-[#1D4ED8] hover:underline"
                >
                  Show all ({manifest.spots.length})
                </button>
              )}
              {showAllSpots && (
                <button
                  type="button"
                  onClick={() => setShowAllSpots(false)}
                  className="focus-ring text-[11px] font-semibold text-[#475569] hover:text-[#0F172A]"
                >
                  Filter by header
                </button>
              )}
            </div>

            {visibleSpots.length === 0 ? (
              <p className="text-xs text-[#475569]">
                No solved spots found in manifest yet. Run{' '}
                <code className="font-mono-num">open-gto-batch calibrate</code>.
              </p>
            ) : (
              <div className="space-y-2.5">
                {[...spotsByTexture.entries()].map(([texture, spots]) => (
                  <div key={texture}>
                    <h3 className="mb-1 text-[11px] font-semibold text-[#475569]">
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
                            className={`focus-ring flex w-full flex-col items-start rounded-lg border p-2 text-left transition-colors ${
                              isSelected
                                ? 'border-[#1D4ED8] bg-[#EFF6FF]'
                                : 'border-[#D5DEE9] bg-[#F8FAFC] hover:border-[#1D4ED8]/60 hover:bg-white'
                            }`}
                          >
                            <div className="flex w-full items-center justify-between gap-2">
                              <span className="font-mono-num text-xs font-bold text-[#0F172A]">
                                {spot.flop}
                              </span>
                              <span
                                className={`rounded px-1.5 py-0.5 font-mono-num text-[10px] font-semibold ${
                                  f?.gameType === 'mtt'
                                    ? 'bg-[#DBEAFE] text-[#1E40AF]'
                                    : 'bg-white text-[#0E7C66] ring-1 ring-[#D5DEE9]'
                                }`}
                              >
                                {f ? `${f.gameType === 'mtt' ? 'MTT' : 'Cash'} ${f.stackBb}bb` : ''}
                              </span>
                            </div>
                            <span className="mt-0.5 text-[11px] font-medium text-[#0F172A]">
                              {f?.label ?? spot.formationId}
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
        </div>

        {/* Center Canvas: Compact Breadcrumb + Ultra-Slim View/Legend Strip -> Maximized 14px Grid -> Hover HUD */}
        <section aria-label="Postflop strategy explorer" className="flex min-w-0 flex-col gap-2">
          {/* Compact Breadcrumb + Grid/Groups + Simplified strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D5DEE9] bg-white px-3 py-2 text-xs">
            <nav aria-label="Action line breadcrumb" className="flex flex-wrap items-center gap-1">
              {trail.map((step, idx) => (
                <span
                  key={`${step.street}-${step.nodeIdx}-${idx}`}
                  className="inline-flex items-center"
                >
                  {idx > 0 && (
                    <ChevronRight className="mx-0.5 h-3.5 w-3.5 text-[#94A3B8]" aria-hidden="true" />
                  )}
                  <button
                    type="button"
                    onClick={() => handleJumpBreadcrumb(idx)}
                    className={`focus-ring rounded-md px-2 py-0.5 font-semibold transition-colors ${
                      idx === trail.length - 1
                        ? 'bg-[#1D4ED8] text-white'
                        : 'bg-[#F1F5F9] text-[#0F172A] hover:bg-[#E2E8F0]'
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
                  aria-label="Reset line to flop"
                  className="focus-ring ml-1 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              )}
            </nav>

            {decisionNode && (
              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="tablist"
                  aria-label="Strategy view"
                  className="inline-flex rounded-lg border border-[#D5DEE9] bg-[#F1F5F9] p-0.5"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={viewTab === 'grid'}
                    onClick={() => setViewTab('grid')}
                    className={`focus-ring inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ${
                      viewTab === 'grid'
                        ? 'bg-white text-[#0F172A] shadow-2xs'
                        : 'text-[#475569]'
                    }`}
                  >
                    <Grid3x3 className="h-3 w-3" aria-hidden="true" />
                    <span>13×13 Grid</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={viewTab === 'groups'}
                    onClick={() => setViewTab('groups')}
                    className={`focus-ring inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ${
                      viewTab === 'groups'
                        ? 'bg-white text-[#0F172A] shadow-2xs'
                        : 'text-[#475569]'
                    }`}
                  >
                    <Layers className="h-3 w-3" aria-hidden="true" />
                    <span>Hand Groups</span>
                  </button>
                </div>

                {viewTab === 'grid' && (
                  <>
                    <label className="hidden cursor-pointer items-center gap-1 rounded-md border border-[#D5DEE9] bg-[#F1F5F9] px-2 py-1 text-[11px] font-semibold text-[#0F172A] sm:inline-flex">
                      <input
                        type="checkbox"
                        checked={showGuides}
                        onChange={(e) => setShowGuides(e.target.checked)}
                        className="accent-[#1D4ED8]"
                      />
                      <span>Guides</span>
                    </label>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isSimplifiedView}
                      onClick={toggleSimplified}
                      className="focus-ring inline-flex items-center gap-1.5 rounded-md border border-[#D5DEE9] bg-[#F1F5F9] px-2 py-1 text-[11px] font-semibold text-[#0F172A]"
                    >
                      <span>Simplified</span>
                      <span
                        aria-hidden="true"
                        className={`inline-flex h-3.5 w-6 items-center rounded-full p-0.5 transition-colors ${
                          isSimplifiedView ? 'bg-[#1D4ED8]' : 'bg-[#94A3B8]'
                        }`}
                      >
                        <span
                          className={`h-2.5 w-2.5 rounded-full bg-white transition-transform ${
                            isSimplifiedView ? 'translate-x-2.5' : 'translate-x-0'
                          }`}
                        />
                      </span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {chunkError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#C83E37]/40 bg-[#FEF2F2] p-3 text-xs text-[#991B1B]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{chunkError}</span>
            </div>
          )}

          {chunkLoading && (
            <div className="flex items-center gap-2 rounded-xl border border-[#D5DEE9] bg-white p-5 text-sm text-[#475569]">
              <Loader2 className="h-4 w-4 animate-spin text-[#1D4ED8]" aria-hidden="true" />
              <span>Loading compressed strategy chunk…</span>
            </div>
          )}

          {riverSolver.solving && (
            <div
              aria-live="polite"
              className="rounded-xl border border-[#1D4ED8]/40 bg-white p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#0F172A]">
                <span className="inline-flex items-center gap-1.5">
                  <Cpu className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" />
                  Solving river live in browser (Tier C WASM)…
                  {riverSolver.progress && (
                    <span className="font-mono-num text-[#1D4ED8]">
                      iter {riverSolver.progress.iteration} ·{' '}
                      {riverSolver.progress.exploitabilityPct.toFixed(2)}% pot
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={riverSolver.cancel}
                  className="focus-ring inline-flex items-center gap-1 rounded-md border border-[#C83E37] bg-[#FEF2F2] px-2.5 py-1 text-[11px] text-[#991B1B]"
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
              className="flex items-start gap-2 rounded-xl border border-[#C83E37]/40 bg-[#FEF2F2] p-3 text-xs text-[#991B1B]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{riverSolver.error}</span>
            </div>
          )}

          {/* Maximized 14px Matrix OR Beginner Hand Groups */}
          {!chunkLoading && decisionNode && activeChunk && (
            <>
              {viewTab === 'grid' ? (
                <>
                  <PostflopMatrix
                    cells={matrixCells}
                    actions={decisionNode.actions}
                    isSimplifiedView={isSimplifiedView}
                    showBeginnerGuides={showGuides}
                    selectedHand={selectedHand}
                    onSelectHand={(hand) =>
                      setSelectedHand((prev) => (prev === hand ? null : hand))
                    }
                    onHoverHand={setHoveredHand}
                  />

                  {/* Zero-Click Hover HUD */}
                  <div
                    aria-live="polite"
                    className="flex min-h-[38px] flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D5DEE9] bg-white px-3.5 py-2 text-xs"
                  >
                    {previewCell ? (
                      <>
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num rounded bg-[#1D4ED8] px-2 py-0.5 font-bold text-white">
                            {previewCell.hand}
                          </span>
                          <span className="font-mono-num text-[#475569]">
                            {previewCell.combos.length} combos ({previewCell.totalWeight.toFixed(2)} wt)
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 font-semibold text-[#0F172A]">
                          {decisionNode.actions.map((act, idx) => {
                            const pct = Math.round(previewCell.freqs[idx] ?? 0);
                            if (pct === 0) return null;
                            const tok = getPostflopActionToken(act.kind, act.potPct);
                            return (
                              <span key={`hud-${act.label}`} className="inline-flex items-center gap-1">
                                <span
                                  className="h-2.5 w-2.5 rounded-xs"
                                  style={{ backgroundColor: tok.bg }}
                                />
                                {act.label} <span className="font-mono-num">{pct}%</span>
                              </span>
                            );
                          })}
                        </div>
                      </>
                    ) : (
                      <span className="text-[#475569]">
                        Hover any hand to inspect exact frequencies — click to pin suit combos on the right.
                      </span>
                    )}
                  </div>
                </>
              ) : (
                <HandGroupsPanel groups={handGroups} actions={decisionNode.actions} />
              )}
            </>
          )}

          {/* Chance Node -> Pick Turn Card (Tier B Lazy Chunk) */}
          {!chunkLoading && chanceNode && flopChunk && (
            <div className="space-y-3">
              <div className="rounded-xl border border-[#1D4ED8]/40 bg-white p-4">
                <h2 className="text-base font-bold text-[#0F172A]">
                  Flop action complete — deal a turn card
                </h2>
                <p className="mt-1 text-xs text-[#475569]">
                  Line <code className="font-mono-num font-semibold">{chanceNode.lineId}</code> ·
                  Pot {(chanceNode.pot / 10).toFixed(1)}bb · Stack{' '}
                  {(chanceNode.remainingStack / 10).toFixed(1)}bb. Pick any turn card to load its
                  lazy Tier B chunk (suit-equivalent cards reuse canonical files).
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
              <div className="rounded-xl border border-[#1D4ED8]/40 bg-white p-4">
                <h2 className="text-base font-bold text-[#0F172A]">
                  Turn action complete — solve any river live in your browser
                </h2>
                <p className="mt-1 text-xs text-[#475569]">
                  Pot {(turnLeafNode.pot / 10).toFixed(1)}bb · Stack{' '}
                  {(turnLeafNode.remainingStack / 10).toFixed(1)}bb. Picking a river card feeds the
                  exact turn-end ranges into the WebAssembly engine and opens the solved river right
                  here.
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

          {!chunkLoading && currentNode?.type === 'terminal' && (
            <div className="rounded-xl border border-[#D5DEE9] bg-white p-5">
              <h2 className="text-base font-bold text-[#0F172A]">Hand reached showdown or fold</h2>
              <p className="mt-1 text-xs text-[#475569]">
                Pot {(currentNode.pot / 10).toFixed(1)}bb. Click any step in the breadcrumb bar
                above to explore another branch.
              </p>
            </div>
          )}
        </section>

        {/* Right Rail: Combo Inspector + Solver Verification */}
        <div className="flex min-w-0 flex-col gap-3">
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
              className="hidden rounded-xl border border-[#D5DEE9] bg-white p-4 text-xs text-[#475569] xl:block"
            >
              <h2 className="text-sm font-bold text-[#0F172A]">Solver verification</h2>
              <dl className="mt-2.5 space-y-2">
                <div className="flex justify-between gap-2">
                  <dt>Exploitability</dt>
                  <dd className="font-mono-num font-semibold text-[#0E7C66]">
                    {activeSpot.exploitabilityPct.toFixed(3)}% pot
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Max 5% rounding drift</dt>
                  <dd className="font-mono-num font-semibold text-[#0F172A]">
                    {activeSpot.maxRoundingDriftPct.toFixed(2)}%
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Flop chunk (Brotli)</dt>
                  <dd className="font-mono-num font-semibold text-[#0F172A]">
                    {(activeSpot.flopBytesBr / 1024).toFixed(1)} KB
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Turn chunks stored</dt>
                  <dd className="font-mono-num font-semibold text-[#0F172A]">
                    {activeSpot.turnChunkCount} ({(activeSpot.turnBytesBrTotal / 1024).toFixed(0)}{' '}
                    KB br)
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Rake / Ante</dt>
                  <dd className="font-mono-num font-semibold text-[#0F172A]">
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
