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
  ManifestSpotEntry,
  PostflopManifest,
} from '@schema/postflop.types';
import type { GameType, StackDepthBb, TableFormat } from '@schema/preflop.types';
import { AlertCircle, Cpu, Loader2, Square } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  aggregateHandGroups,
  aggregateMatrixCells,
  CHUNKS_BASE,
  describeLineStep,
  describePreflopLine,
  fetchPostflopManifest,
  findFirstMixedDecision,
  seatWords,
} from '../lib/postflop';
import { loadSimplifiedView, saveSimplifiedView } from '../lib/storage';
import { useRiverSolver } from '../wasm/useRiverSolver';
import { BoardBand } from './explore/BoardBand';
import { ComboInspector } from './ComboInspector';
import { ALERT_CLASS, BUTTON_BASE, PANEL } from './explore/cardStyle';
import { DecisionPanel } from './explore/DecisionPanel';
import { GridLegend } from './explore/GridLegend';
import { LineBreadcrumb, type BreadcrumbStep } from './explore/LineBreadcrumb';
import { PreviewNotice } from './explore/PreviewNotice';
import { RunoutIntro } from './explore/RunoutIntro';
import { SelectedHandLine } from './explore/SelectedHandLine';
import { SpotPicker } from './explore/SpotPicker';
import { ViewControls, type ViewTab } from './explore/ViewControls';
import { HandGroupsPanel } from './HandGroupsPanel';
import { PostflopMatrix } from './PostflopMatrix';
import { RunoutPicker } from './RunoutPicker';
import '../styles/explore.css';

interface PostflopScreenProps {
  gameType: GameType;
  format: TableFormat;
  mttStackBb: StackDepthBb;
  /** Lists every spot in the manifest when the filter finds none. Off in the release. */
  allowAllSpots?: boolean;
}

type Street = 'flop' | 'turn' | 'river';
type Formation = PostflopManifest['formations'][number];

/** The flop high to low, as the spot list shows it. */
function sortedFlop(board: number[]): number[] {
  return [...board.slice(0, 3)].sort((a, b) => b - a);
}

/** A slim alert: a red mark and the message. */
function Alert({ message }: { message: string }) {
  return (
    <div role="alert" className={ALERT_CLASS}>
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--action-raise-big)]" strokeWidth={1.5} aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

function formatBlinds(tenths: number): string {
  return `${(tenths / 10).toFixed(1)} big blinds`;
}

function seatFor(formation: Formation | null, player: 'oop' | 'ip'): string {
  if (!formation) return player === 'oop' ? 'big blind' : 'button';
  return player === 'oop' ? formation.oopSeat : formation.ipSeat;
}

/** Steps from the first decision to the one the screen opens on, as breadcrumb entries. */
function buildOpeningTrail(
  chunk: DecodedPostflopChunk,
  formation: Formation | null,
): { nodeIdx: number; trail: BreadcrumbStep[] } {
  const { nodeIdx, path } = findFirstMixedDecision(chunk.nodes);
  const flop = sortedFlop(chunk.board);
  const trail: BreadcrumbStep[] = [
    { label: `Flop ${flop.map(cardToDisplay).join(' ')}`, street: 'flop', nodeIdx: 0, cards: flop },
  ];
  for (const step of path) {
    const node = chunk.nodes[step.fromNodeIdx];
    if (node?.type !== 'decision') continue;
    const action = node.actions[step.actionIdx];
    trail.push({
      label: describeLineStep(seatFor(formation, node.actingPlayer), action),
      street: 'flop',
      nodeIdx: action.childNodeIdx,
    });
  }
  return { nodeIdx, trail };
}

export function PostflopScreen({
  gameType,
  format,
  mttStackBb,
  allowAllSpots = false,
}: PostflopScreenProps) {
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

  const [street, setStreet] = useState<Street>('flop');
  const [nodeIdx, setNodeIdx] = useState<number>(0);
  const [trail, setTrail] = useState<BreadcrumbStep[]>([]);

  const [viewTab, setViewTab] = useState<ViewTab>('groups');
  const [isSimplifiedView, setIsSimplifiedView] = useState<boolean>(() => loadSimplifiedView());
  const [showGuides, setShowGuides] = useState<boolean>(true);
  const [selectedHand, setSelectedHand] = useState<string | null>(null);

  const riverSolver = useRiverSolver();

  useEffect(() => {
    let active = true;
    fetchPostflopManifest()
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
    const map = new Map<string, Formation>();
    if (!manifest) return map;
    for (const f of manifest.formations) map.set(f.id, f);
    return map;
  }, [manifest]);

  const visibleSpots = useMemo(() => {
    if (!manifest) return [] as ManifestSpotEntry[];
    const matched = manifest.spots.filter((s) => {
      const f = formationsById.get(s.formationId);
      if (!f) return false;
      return f.gameType === gameType && f.stackBb === targetStack && f.formats.includes(format);
    });
    if (matched.length > 0 || !allowAllSpots) return matched;
    return manifest.spots;
  }, [allowAllSpots, format, formationsById, gameType, manifest, targetStack]);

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
  const activeFormation = activeSpot ? (formationsById.get(activeSpot.formationId) ?? null) : null;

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
        if (!res.ok) throw new Error(`Could not load this spot (HTTP ${res.status})`);
        return res.arrayBuffer();
      })
      .then((buf) => {
        if (cancelled) return;
        const decoded = decodePostflopChunk(buf);
        const opening = buildOpeningTrail(decoded, formationsById.get(activeSpot.formationId) ?? null);
        setFlopChunk(decoded);
        setStreet('flop');
        setNodeIdx(opening.nodeIdx);
        setTrail(opening.trail);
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
  const chanceNode: DecodedChanceNode | null = currentNode?.type === 'chance' ? currentNode : null;
  const turnLeafNode: DecodedTurnLeafNode | null =
    currentNode?.type === 'turn-leaf' ? currentNode : null;

  const actingCombos = useMemo(() => {
    if (!activeChunk || !decisionNode) return null;
    return decisionNode.actingPlayer === 'oop' ? activeChunk.oopCombos : activeChunk.ipCombos;
  }, [activeChunk, decisionNode]);

  const actingSeat = decisionNode ? seatFor(activeFormation, decisionNode.actingPlayer) : '';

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
        label: describeLineStep(actingSeat, action),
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
        'This line almost never happens (under 1% of the time), so no turn answers were saved for it. Step back and pick another action.',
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
      if (!res.ok) throw new Error(`Could not load that turn card (HTTP ${res.status})`);
      const buf = await res.arrayBuffer();
      const rawDecoded = decodePostflopChunk(buf);
      const remapped = remapChunkSuits(rawDecoded, suitPerm);
      setTurnChunk(remapped);
      setActiveTurnCard(card);
      setStreet('turn');
      setNodeIdx(0);
      setTrail((prev) => [
        ...prev,
        { label: `Turn ${cardToDisplay(card)}`, street: 'turn', nodeIdx: 0, cards: [card] },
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
          cards: [activeRiverCard],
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

  const selectedCell = selectedHand ? (matrixCells[selectedHand] ?? null) : null;
  const showDecision = !chunkLoading && decisionNode && activeChunk;
  const boardCards = useMemo(() => {
    if (!flopChunk) return [];
    const cards = sortedFlop(flopChunk.board);
    if (street !== 'flop' && activeTurnCard !== null) cards.push(activeTurnCard);
    if (street === 'river' && activeRiverCard !== null) cards.push(activeRiverCard);
    return cards;
  }, [flopChunk, street, activeTurnCard, activeRiverCard]);
  const boardMoves = trail.filter((step) => !step.cards).map((step) => step.label);

  return (
    <main className="page py-5 sm:py-8">
      <div className="explore-layout" data-view={viewTab}>
        {flopChunk && boardCards.length > 0 && (
          <div className="explore-board">
            <BoardBand
              cards={boardCards}
              street={street}
              pot={currentNode && 'pot' in currentNode ? currentNode.pot : null}
              moves={boardMoves}
              dealKey={selectedSpotKey ?? ''}
            />
          </div>
        )}
        <div className="explore-rail">
          <div className="panel">
            <PreviewNotice />
            <SpotPicker
              spots={visibleSpots}
              formations={formationsById}
              selectedKey={selectedSpotKey}
              onSelect={setSelectedSpotKey}
            />
            {trail.length > 0 && <LineBreadcrumb trail={trail} onJump={handleJumpBreadcrumb} />}
            {showDecision && (
              <DecisionPanel
                node={decisionNode}
                actingSeat={actingSeat}
                preflopLine={activeFormation ? describePreflopLine(activeFormation) : ''}
                riverSolveMs={street === 'river' && riverSolver.result ? riverSolver.result.elapsedMs : null}
                onTakeAction={handleTakeAction}
              />
            )}
          </div>
          {manifestError && <Alert message={manifestError} />}
        </div>

        <section aria-label="Strategy explorer" className="explore-main">
          {decisionNode && (
            <ViewControls
              viewTab={viewTab}
              onViewTab={setViewTab}
              isSimplified={isSimplifiedView}
              onToggleSimplified={toggleSimplified}
              showGuides={showGuides}
              onShowGuides={setShowGuides}
            />
          )}

          {chunkError && <Alert message={chunkError} />}

          {chunkLoading && (
            <div
              role="status"
              className={`${PANEL} flex items-center gap-2.5 text-sm text-[var(--ink-muted)]`}
            >
              <Loader2 className="h-4 w-4 animate-spin text-[var(--brand-primary)]" strokeWidth={1.5} aria-hidden="true" />
              <span>Loading this spot...</span>
            </div>
          )}

          {riverSolver.solving && (
            <div role="status" className={PANEL}>
              <div className="flex flex-wrap items-center justify-between gap-3 text-sm font-medium text-[var(--ink-primary)]">
                <span className="inline-flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-[var(--brand-primary)]" strokeWidth={1.5} aria-hidden="true" />
                  Solving this river in your browser...
                </span>
                <button type="button" onClick={riverSolver.cancel} className={BUTTON_BASE}>
                  <Square className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  Cancel
                </button>
              </div>
            </div>
          )}

          {riverSolver.error && <Alert message={riverSolver.error} />}

          {showDecision && viewTab === 'groups' && (
            <HandGroupsPanel
              groups={handGroups}
              actions={decisionNode.actions}
              player={`the ${seatWords(actingSeat)}`}
            />
          )}

          {showDecision && viewTab === 'grid' && (
            <>
              {/* Phones: the grid runs to the edges of the screen, as on Learn. */}
              <div className="explore-grid">
                <PostflopMatrix
                  cells={matrixCells}
                  actions={decisionNode.actions}
                  isSimplifiedView={isSimplifiedView}
                  showBeginnerGuides={showGuides}
                  selectedHand={selectedHand}
                  onSelectHand={(hand) => setSelectedHand((prev) => (prev === hand ? null : hand))}
                />
              </div>
              <SelectedHandLine cell={selectedCell} actions={decisionNode.actions} />
              <GridLegend
                actions={decisionNode.actions}
                isSimplified={isSimplifiedView}
                showGuides={showGuides}
              />
            </>
          )}

          {!chunkLoading && chanceNode && flopChunk && (
            <div className="flex flex-col gap-4">
              <RunoutIntro title="The flop betting is over. Choose a turn card.">
                {`The pot is ${formatBlinds(chanceNode.pot)}. Pick any card that is not already on the board.`}
              </RunoutIntro>
              <RunoutPicker
                title="Pick the turn card"
                subtitle="Cards already on the board are greyed out."
                deadCards={flopChunk.board}
                selectedCard={activeTurnCard}
                onSelectCard={handleSelectTurnCard}
              />
            </div>
          )}

          {!chunkLoading && turnLeafNode && turnChunk && (
            <div className="flex flex-col gap-4">
              <RunoutIntro title="The turn betting is over. Choose a river card.">
                {`The pot is ${formatBlinds(turnLeafNode.pot)}. When you pick a card, your browser works out the best plays for that river.`}
              </RunoutIntro>
              <RunoutPicker
                title="Pick the river card"
                subtitle="Cards already on the board are greyed out."
                deadCards={turnChunk.board}
                selectedCard={activeRiverCard}
                disabled={riverSolver.solving}
                onSelectCard={handleSelectRiverCard}
              />
            </div>
          )}

          {!chunkLoading && currentNode?.type === 'terminal' && (
            <div className={PANEL}>
              <RunoutIntro title="The hand ends here">
                {`The pot is ${formatBlinds(currentNode.pot)}. Use the moves in the line to go back and try another action.`}
              </RunoutIntro>
            </div>
          )}
        </section>

        {showDecision && viewTab === 'grid' && (
          // Under the rail once a hand is picked; from 1280px a column of its own, always shown.
          <div className="explore-detail" data-empty={selectedHand === null}>
            <ComboInspector
              cell={selectedCell}
              actions={decisionNode.actions}
              onClose={() => setSelectedHand(null)}
            />
          </div>
        )}
      </div>
    </main>
  );
}
