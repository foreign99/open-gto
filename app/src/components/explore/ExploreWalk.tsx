import { cardToDisplay, combosToRawRange, remapChunkSuits } from '@schema/postflop-chunk';
import type {
  DecodedChanceNode,
  DecodedDecisionNode,
  DecodedPostflopChunk,
  DecodedTurnLeafNode,
} from '@schema/postflop.types';
import { AlertCircle, Cpu, Loader2, Square } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  aggregateHandGroups,
  aggregateMatrixCells,
  describeLineStep,
  findFirstMixedDecision,
  seatWords,
} from '../../lib/postflop';
import { loadSimplifiedView, saveSimplifiedView } from '../../lib/storage';
import { useRiverSolver } from '../../wasm/useRiverSolver';
import { ComboInspector } from '../ComboInspector';
import { HandGroupsPanel } from '../HandGroupsPanel';
import { PostflopMatrix } from '../PostflopMatrix';
import { RunoutPicker } from '../RunoutPicker';
import { useMediaQuery } from '../../shell/useMediaQuery';
import { boardLabel, BoardStrip } from './BoardBand';
import { MiniCards } from './Cards';
import { ChartHeader } from '../preflop/PreflopShell';
import { ChartReport } from '../ChartReport';
import { reportForExplore } from '../../lib/chart-report';
import { ALERT_CLASS, BUTTON_BASE, PANEL } from './cardStyle';
import { DecisionPanel } from './DecisionPanel';
import { colourKey, GridLegend } from './GridLegend';
import { ActionKey } from './StrategyBar';
import { LineBreadcrumb, type BreadcrumbStep } from './LineBreadcrumb';
import { RunoutIntro } from './RunoutIntro';
import { ViewControls } from './ViewControls';
import '../../styles/explore.css';

type Street = 'flop' | 'turn' | 'river';

const STACKED_QUERY = '(max-width: 1099px)';

/** One opened flop, whatever it was loaded from. Amounts are in tenths of a big blind. */
export interface WalkSpot {
  /** Changes whenever a different flop opens, so the walk starts over. */
  key: string;
  /** The flop chunk in the suits the player sees. */
  flop: DecodedPostflopChunk;
  oopSeat: string;
  ipSeat: string;
  /** "Button raised, big blind called". */
  preflopLine: string;
  /** Settings for the river the browser solves live. */
  river: { rakeRate: number; rakeCap: number; betSizes: string; raiseSizes: string };
  /** A stored turn chunk, in its canonical suits; the walk maps it to the shown suits. */
  loadTurn: (lineId: string, canonicalCard: number) => Promise<DecodedPostflopChunk>;
}

interface ExploreWalkProps {
  spot: WalkSpot | null;
  /** Top of the rail panel: the title and whatever picks the spot. */
  header: ReactNode;
  /** Bottom of the rail panel, under the decision: notes on the open spot. */
  footer?: ReactNode;
  /** Main column, above the walk: loading and error lines for the manifest. */
  status?: ReactNode;
  /** Under the board band, full width: what picks the spot, and its notices. */
  controls?: ReactNode;
  /** A new flop is on its way: the one on screen stays, dimmed and out of reach. */
  dimmed?: boolean;
}

/** The flop high to low. */
function sortedFlop(board: number[]): number[] {
  return [...board.slice(0, 3)].sort((a, b) => b - a);
}

/** A slim alert: a red mark and the message. */
export function Alert({ message, children }: { message: string; children?: ReactNode }) {
  return (
    <div role="alert" className={ALERT_CLASS}>
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--act-raise-fill)]" strokeWidth={1.5} aria-hidden="true" />
      <div className="flex min-w-0 flex-col items-start gap-2">
        <span>{message}</span>
        {children}
      </div>
    </div>
  );
}

/** The quiet "Loading ..." line. */
export function LoadingLine({ children }: { children: ReactNode }) {
  return (
    <div role="status" className={`${PANEL} flex items-center gap-2.5 text-sm text-[var(--ink-muted)]`}>
      <Loader2 className="h-4 w-4 animate-spin text-[var(--brand-primary)]" strokeWidth={1.5} aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}

function formatBlinds(tenths: number): string {
  return `${(tenths / 10).toFixed(1)} big blinds`;
}

/** Steps from the first decision to the one the screen opens on, as breadcrumb entries. */
function buildOpeningTrail(spot: WalkSpot): { nodeIdx: number; trail: BreadcrumbStep[] } {
  const chunk = spot.flop;
  const { nodeIdx, path } = findFirstMixedDecision(chunk.nodes);
  const flop = sortedFlop(chunk.board);
  const trail: BreadcrumbStep[] = [
    { label: `Flop ${flop.map(cardToDisplay).join(' ')}`, street: 'flop', nodeIdx: 0, cards: flop },
  ];
  for (const step of path) {
    const node = chunk.nodes[step.fromNodeIdx];
    if (node?.type !== 'decision') continue;
    const action = node.actions[step.actionIdx];
    const seat = node.actingPlayer === 'oop' ? spot.oopSeat : spot.ipSeat;
    trail.push({ label: describeLineStep(seat, action), street: 'flop', nodeIdx: action.childNodeIdx });
  }
  return { nodeIdx, trail };
}

/**
 * The Explore walk for one opened flop: breadcrumb, decision panel, hand groups or grid, the
 * turn picker over stored turns, and the river solved live in the browser.
 */
export function ExploreWalk({ spot, header, footer, status, controls, dimmed = false }: ExploreWalkProps) {
  const flopChunk = spot?.flop ?? null;
  const [turnChunk, setTurnChunk] = useState<DecodedPostflopChunk | null>(null);
  const [activeTurnCard, setActiveTurnCard] = useState<number | null>(null);
  const [activeRiverCard, setActiveRiverCard] = useState<number | null>(null);
  const [turnLoading, setTurnLoading] = useState(false);
  const [walkError, setWalkError] = useState<string | null>(null);

  const [street, setStreet] = useState<Street>('flop');
  const [nodeIdx, setNodeIdx] = useState<number>(0);
  const [trail, setTrail] = useState<BreadcrumbStep[]>([]);

  // Below 1100px the layout stacks: settings, the grid, then the line and the decision.
  const isStacked = useMediaQuery(STACKED_QUERY);
  const [isSimplifiedView, setIsSimplifiedView] = useState<boolean>(() => loadSimplifiedView());
  const [showGuides, setShowGuides] = useState<boolean>(true);
  const [selectedHand, setSelectedHand] = useState<string | null>(null);

  const riverSolver = useRiverSolver();
  // The key of the spot on screen, read after an await to drop a turn that belongs to an old spot.
  const openKey = useRef<string | null>(null);
  useEffect(() => {
    openKey.current = spot?.key ?? null;
  });

  useEffect(() => {
    setTurnChunk(null);
    setActiveTurnCard(null);
    setActiveRiverCard(null);
    setSelectedHand(null);
    setWalkError(null);
    setTurnLoading(false);
    riverSolver.reset();
    if (!spot) {
      setTrail([]);
      return;
    }
    const opening = buildOpeningTrail(spot);
    setStreet('flop');
    setNodeIdx(opening.nodeIdx);
    setTrail(opening.trail);
  }, [spot?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const activeChunk: DecodedPostflopChunk | null =
    street === 'river' ? (riverSolver.result?.chunk ?? null) : street === 'turn' ? turnChunk : flopChunk;

  const currentNode = activeChunk?.nodes[nodeIdx] ?? null;
  const decisionNode: DecodedDecisionNode | null = currentNode?.type === 'decision' ? currentNode : null;
  const chanceNode: DecodedChanceNode | null = currentNode?.type === 'chance' ? currentNode : null;
  const turnLeafNode: DecodedTurnLeafNode | null = currentNode?.type === 'turn-leaf' ? currentNode : null;

  const actingCombos = useMemo(() => {
    if (!activeChunk || !decisionNode) return null;
    return decisionNode.actingPlayer === 'oop' ? activeChunk.oopCombos : activeChunk.ipCombos;
  }, [activeChunk, decisionNode]);

  const actingSeat = decisionNode && spot ? (decisionNode.actingPlayer === 'oop' ? spot.oopSeat : spot.ipSeat) : '';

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
    setTrail((prev) => [...prev, { label: describeLineStep(actingSeat, action), street, nodeIdx: action.childNodeIdx }]);
  };

  const handleJumpBreadcrumb = (index: number) => {
    const step = trail[index];
    if (!step) return;
    setSelectedHand(null);
    setWalkError(null);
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
    if (!spot || !flopChunk || !chanceNode) return;
    if (!chanceNode.hasTurnChunks) {
      setWalkError(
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

    const key = spot.key;
    setTurnLoading(true);
    setWalkError(null);
    setSelectedHand(null);
    setActiveRiverCard(null);
    riverSolver.reset();

    try {
      const raw = await spot.loadTurn(chanceNode.lineId, canonCard);
      if (openKey.current !== key) return;
      setTurnChunk(remapChunkSuits(raw, suitPerm));
      setActiveTurnCard(card);
      setStreet('turn');
      setNodeIdx(0);
      setTrail((prev) => [...prev, { label: `Turn ${cardToDisplay(card)}`, street: 'turn', nodeIdx: 0, cards: [card] }]);
    } catch (err) {
      setWalkError(err instanceof Error ? err.message : String(err));
    } finally {
      setTurnLoading(false);
    }
  };

  const handleSelectRiverCard = (riverCard: number) => {
    if (!spot || !turnChunk || !turnLeafNode) return;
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
      rakeRate: spot.river.rakeRate,
      rakeCap: spot.river.rakeCap,
      betSizes: spot.river.betSizes,
      raiseSizes: spot.river.raiseSizes,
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
        { label: `River ${cardToDisplay(activeRiverCard)}`, street: 'river', nodeIdx: 0, cards: [activeRiverCard] },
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
  const showDecision = !turnLoading && decisionNode && activeChunk;
  const boardCards = useMemo(() => {
    if (!flopChunk) return [];
    const cards = sortedFlop(flopChunk.board);
    if (street !== 'flop' && activeTurnCard !== null) cards.push(activeTurnCard);
    if (street === 'river' && activeRiverCard !== null) cards.push(activeRiverCard);
    return cards;
  }, [flopChunk, street, activeTurnCard, activeRiverCard]);
  const viewControls =
    spot && decisionNode ? (
      <ViewControls
        viewTab="grid"
        onViewTab={() => undefined}
        isSimplified={isSimplifiedView}
        onToggleSimplified={toggleSimplified}
        showGuides={showGuides}
        onShowGuides={setShowGuides}
        showTabs={false}
      />
    ) : null;
  const boardMoves = trail.filter((step) => !step.cards).map((step) => step.label);
  const lastMove = boardMoves.length > 0 ? boardMoves[boardMoves.length - 1].replace(/^./, (c) => c.toLowerCase()) : null;
  const dimProps = { 'data-dimmed': dimmed || undefined, inert: dimmed };

  const runoutPicker = spot && !turnLoading && flopChunk && (chanceNode || turnLeafNode || currentNode?.type === 'terminal');
  const heading = !spot ? null : showDecision ? (
    <BoardStrip
      cards={boardCards}
      street={street}
      pot={currentNode && 'pot' in currentNode ? currentNode.pot : null}
      lastMove={lastMove}
    />
  ) : (
    <>
      <h2 className="pf-heading explore-strip">
        <span className="board-street">{street === 'flop' ? 'Flop' : street === 'turn' ? 'Turn' : 'River'}</span>
        <span role="img" aria-label={boardLabel(boardCards)} className="explore-strip-cards">
          <MiniCards cards={boardCards} />
        </span>
      </h2>
    </>
  );

  // The line, the decision and the notes: in the left box on a wide screen, after the grid below 1100px.
  const rail = spot ? (
    <div className="explore-rail" {...dimProps}>
      {trail.length > 0 && <LineBreadcrumb trail={trail} onJump={handleJumpBreadcrumb} />}
      {showDecision && (
        <DecisionPanel
          node={decisionNode}
          actingSeat={actingSeat}
          preflopLine={spot.preflopLine}
          riverSolveMs={street === 'river' && riverSolver.result ? riverSolver.result.elapsedMs : null}
          onTakeAction={handleTakeAction}
        />
      )}
      {showDecision && (
        <details className="explore-howto">
          <summary className="focus-ring">How to read the grid</summary>
          <GridLegend actions={decisionNode.actions} isSimplified={isSimplifiedView} showGuides={showGuides} />
        </details>
      )}
      {footer}
    </div>
  ) : (
    footer
  );

  return (
    <main className="page learn-page">
      <div className="learn-layout pf-layout explore-shell" aria-busy={dimmed || undefined}>
        <section aria-label="Spot settings" className="learn-inspector panel pf-side">
          {header}
          <div className="pf-side-scroll explore-side-scroll">
            {controls}
            {status}
            {walkError && <Alert message={walkError} />}
            {turnLoading && <LoadingLine>Loading this turn...</LoadingLine>}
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
            {!isStacked && rail}
          </div>
        </section>

        <section aria-label="Strategy explorer" className="learn-chart pf-chart explore-main explore-board" {...dimProps}>
          {spot && (
            <div className="pf-fit">
              <ChartHeader
                heading={heading}
                legend={
                  showDecision ? (
                    <ActionKey swatches={colourKey(decisionNode.actions, isSimplifiedView)} label="Grid colour key" />
                  ) : undefined
                }
                view={viewControls}
                reserveLine
                report={
                  <ChartReport
                    buildReport={() =>
                      reportForExplore({
                        board: boardCards.map(cardToDisplay).join(' '),
                        street: street === 'flop' ? 'Flop' : street === 'turn' ? 'Turn' : 'River',
                        preflopLine: spot.preflopLine,
                        moves: boardMoves,
                        potBb: currentNode && 'pot' in currentNode ? currentNode.pot : null,
                        hand: selectedHand,
                        url: window.location.href,
                      })
                    }
                  />
                }
              />
              <div className="pf-grid-slot">
                {showDecision && (
                  <PostflopMatrix
                    cells={matrixCells}
                    actions={decisionNode.actions}
                    isSimplifiedView={isSimplifiedView}
                    showBeginnerGuides={showGuides}
                    selectedHand={selectedHand}
                    onSelectHand={(hand) => setSelectedHand((prev) => (prev === hand ? null : hand))}
                  />
                )}
                {runoutPicker && chanceNode && (
                  <div className="explore-runout">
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
                {runoutPicker && turnLeafNode && turnChunk && (
                  <div className="explore-runout">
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
                {runoutPicker && currentNode?.type === 'terminal' && (
                  <div className={`${PANEL} explore-runout`}>
                    <RunoutIntro title="The hand ends here">
                      {`The pot is ${formatBlinds(currentNode.pot)}. Use the moves in the line to go back and try another action.`}
                    </RunoutIntro>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        {spot && showDecision && (
          <div className="learn-detail pf-detail explore-detail" {...dimProps}>
            <HandGroupsPanel groups={handGroups} actions={decisionNode.actions} player={`the ${seatWords(actingSeat)}`} />
            <div data-empty={selectedHand === null}>
              <ComboInspector cell={selectedCell} actions={decisionNode.actions} onClose={() => setSelectedHand(null)} />
            </div>
          </div>
        )}

        {isStacked && rail && <div className="learn-chart panel explore-rail-below">{rail}</div>}
      </div>
    </main>
  );
}
