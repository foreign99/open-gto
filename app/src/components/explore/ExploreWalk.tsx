import { cardToDisplay, combosToRawRange, remapChunkSuits } from '@schema/postflop-chunk';
import type {
  DecodedChanceNode,
  DecodedDecisionNode,
  DecodedPostflopChunk,
  DecodedTurnLeafNode,
} from '@schema/postflop.types';
import { AlertCircle, Cpu, Loader2, Square } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { reportForExplore } from '../../lib/chart-report';
import {
  chartTitle,
  choicesOf,
  droppedNote,
  exploreStrip,
  isAllInCall,
  postflopFacts,
  tenthsToBb,
  type LineEnd,
  type Street,
  type TrailStep,
} from '../../lib/explore-line';
import {
  aggregateHandGroups,
  aggregateMatrixCells,
  describeLineStep,
  findFirstMixedDecision,
  seatWords,
} from '../../lib/postflop';
import { loadSimplifiedView, saveSimplifiedView } from '../../lib/storage';
import { useRiverSolver } from '../../wasm/useRiverSolver';
import { ChartReport } from '../ChartReport';
import { ActionTiles } from '../frame/ActionTiles';
import { ChartFrame, OneLayout } from '../frame/ChartFrame';
import { LineStrip } from '../frame/LineStrip';
import { SetupChip, type SetupChipProps } from '../frame/SetupChip';
import { Bar, Section, SidePanel } from '../frame/PanelParts';
import { ViewSwitches } from '../frame/ViewSwitches';
import { PostflopMatrix } from '../PostflopMatrix';
import { RunoutPicker } from '../RunoutPicker';
import { boardLabel } from './BoardBand';
import { ALERT_CLASS, BUTTON_BASE, PANEL } from './cardStyle';
import { colourKey, GridLegend } from './GridLegend';
import { PostflopHand, PostflopTypes, postflopTiles } from './PostflopSide';
import { RunoutIntro } from './RunoutIntro';
import { ActionKey } from './StrategyBar';
import '../../styles/explore.css';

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
  /** The setup row: what is open, the controls that change it and the shortcuts. */
  setup: Omit<SetupChipProps, 'end'>;
  /** Under the frame: notes on the open spot. */
  footer?: ReactNode;
  /** In the chart's place while there is no flop: loading and error lines for the manifest. */
  status?: ReactNode;
  /** Under the grid: the flop notice and the progress of a flop on its way. */
  legendExtra?: ReactNode;
  /** Dialogs that sit above the page, such as the flop picker sheet. */
  overlay?: ReactNode;
  /** A new flop is on its way: the one on screen stays, covered and out of reach. */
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

/** Steps from the first decision to the one the screen opens on, as strip entries. */
function buildOpeningTrail(spot: WalkSpot): { nodeIdx: number; trail: TrailStep[] } {
  const chunk = spot.flop;
  const { nodeIdx, path } = findFirstMixedDecision(chunk.nodes);
  const flop = sortedFlop(chunk.board);
  const trail: TrailStep[] = [{ label: `Flop ${flop.map(cardToDisplay).join(' ')}`, street: 'flop', nodeIdx: 0, cards: flop }];
  for (const step of path) {
    const node = chunk.nodes[step.fromNodeIdx];
    if (node?.type !== 'decision') continue;
    const action = node.actions[step.actionIdx];
    const seat = node.actingPlayer === 'oop' ? spot.oopSeat : spot.ipSeat;
    trail.push({
      label: describeLineStep(seat, action),
      street: 'flop',
      nodeIdx: action.childNodeIdx,
      seat,
      stack: tenthsToBb(node.remainingStack),
      choices: choicesOf(node, step.actionIdx),
    });
  }
  return { nodeIdx, trail };
}

/**
 * The Explore walk for one opened flop: breadcrumb, decision panel, hand groups or grid, the
 * turn picker over stored turns, and the river solved live in the browser.
 */
export function ExploreWalk({ spot, setup, footer, status, legendExtra, overlay, dimmed = false }: ExploreWalkProps) {
  const flopChunk = spot?.flop ?? null;
  const [turnChunk, setTurnChunk] = useState<DecodedPostflopChunk | null>(null);
  const [activeTurnCard, setActiveTurnCard] = useState<number | null>(null);
  const [activeRiverCard, setActiveRiverCard] = useState<number | null>(null);
  // The pot of a hand that went all in on the turn, once its river card is dealt: no river solve.
  const [showdownPot, setShowdownPot] = useState<number | null>(null);
  const [turnLoading, setTurnLoading] = useState(false);
  const [walkError, setWalkError] = useState<string | null>(null);

  const [street, setStreet] = useState<Street>('flop');
  const [nodeIdx, setNodeIdx] = useState<number>(0);
  const [trail, setTrail] = useState<TrailStep[]>([]);

  const [isSimplifiedView, setIsSimplifiedView] = useState<boolean>(() => loadSimplifiedView());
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
    setShowdownPot(null);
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
  const allInTurn = street === 'turn' && activeChunk !== null && isAllInCall(activeChunk.nodes, nodeIdx);
  const turnLeafNode: DecodedTurnLeafNode | null = currentNode?.type === 'turn-leaf' && !allInTurn ? currentNode : null;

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
    setTrail((prev) => [
      ...prev,
      {
        label: describeLineStep(actingSeat, action),
        street,
        nodeIdx: action.childNodeIdx,
        seat: actingSeat,
        stack: tenthsToBb(decisionNode.remainingStack),
        choices: choicesOf(decisionNode, actionIdx),
      },
    ]);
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
      setShowdownPot(null);
      riverSolver.reset();
    } else if (step.street === 'turn') {
      setActiveRiverCard(null);
      setShowdownPot(null);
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
    setShowdownPot(null);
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

  /** Both players are all in: the river card is dealt and the hand goes to showdown, with nothing to solve. */
  const handleDealAllInRiver = (riverCard: number) => {
    if (!allInTurn || !currentNode) return;
    setSelectedHand(null);
    setActiveRiverCard(riverCard);
    setShowdownPot(currentNode.pot);
    setStreet('river');
    setTrail((prev) => [...prev, { label: `River ${cardToDisplay(riverCard)}`, street: 'river', nodeIdx, cards: [riverCard] }]);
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
      effectiveStack: turnLeafNode.remainingStack,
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

  const setSimplified = (next: boolean) => {
    setIsSimplifiedView(next);
    saveSimplifiedView(next);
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
  const boardMoves = trail.filter((step) => !step.cards).map((step) => step.label);
  const potNow = currentNode && 'pot' in currentNode ? currentNode.pot : null;

  const runoutPicker = spot && !turnLoading && flopChunk && (chanceNode || turnLeafNode || currentNode?.type === 'terminal' || allInTurn);
  const shownDownPot = spot && street === 'river' ? showdownPot : null;
  const riverToPick = turnLeafNode || allInTurn;
  const end: LineEnd = shownDownPot !== null ? 'over' : !runoutPicker ? null : chanceNode ? 'turn' : riverToPick ? 'river' : 'over';
  const tiles = useMemo(() => (showDecision ? postflopTiles(decisionNode, matrixCells) : []), [showDecision, decisionNode, matrixCells]);

  const strip = exploreStrip(
    trail,
    showDecision ? { seat: actingSeat, stack: tenthsToBb(decisionNode.remainingStack), node: decisionNode } : null,
    end,
  );
  const onStripChoice = (id: string) => handleTakeAction(Number(id.replace('act-', '')));
  const onStripBack = (id: string) => handleJumpBreadcrumb(Number(id.replace('back-', '')) - 1);

  const facts = showDecision ? postflopFacts(decisionNode) : null;
  const heading = chartTitle(street, showDecision ? actingSeat : null, end);

  const cover = dimmed ? (
    <p role="status" className="of-cover-text">
      Loading this flop...
    </p>
  ) : turnLoading ? (
    <p role="status" className="of-cover-text">
      <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} aria-hidden="true" /> Loading this turn...
    </p>
  ) : riverSolver.solving ? (
    <div role="status" className="of-cover-text">
      <span className="inline-flex items-center gap-2">
        <Cpu className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
        Solving this river in your browser...
      </span>
      <button type="button" onClick={riverSolver.cancel} className={BUTTON_BASE}>
        <Square className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
        Cancel
      </button>
    </div>
  ) : null;

  const chart = (
    <ChartFrame
      title={spot ? heading : 'Flop'}
      inReview
      reviewNote={IN_REVIEW_EXPLORE}
      help={<p className="m-0">{HELP}</p>}
      switches={
        <ViewSwitches
          view="strategy"
          onView={() => undefined}
          hasEv={false}
          chartStyle={isSimplifiedView ? 'simplified' : 'mixed'}
          onChartStyle={(next) => setSimplified(next === 'simplified')}
        />
      }
      actions={
        spot ? (
          <ChartReport
            buildReport={() =>
              reportForExplore({
                board: boardCards.map(cardToDisplay).join(' '),
                street: street === 'flop' ? 'Flop' : street === 'turn' ? 'Turn' : 'River',
                preflopLine: spot.preflopLine,
                moves: boardMoves,
                potBb: potNow === null ? null : potNow / 10,
                hand: selectedHand,
                url: window.location.href,
              })
            }
          />
        ) : null
      }
      cover={cover}
      legend={
        <>
          {showDecision && <ActionKey swatches={colourKey(decisionNode.actions, isSimplifiedView)} label="Grid color key" />}
          {legendExtra}
        </>
      }
    >
      {spot && showDecision && (
        <div {...dimProps(dimmed)}>
          <PostflopMatrix
            cells={matrixCells}
            actions={decisionNode.actions}
            isSimplifiedView={isSimplifiedView}
            showBeginnerGuides
            selectedHand={selectedHand}
            onSelectHand={(hand) => setSelectedHand((prev) => (prev === hand ? null : hand))}
          />
        </div>
      )}
      {runoutPicker && chanceNode && (
        <div className="of-runout" {...dimProps(dimmed)}>
          <RunoutPicker
            title="Pick the turn card"
            subtitle="Cards already on the board are grayed out."
            deadCards={flopChunk.board}
            selectedCard={activeTurnCard}
            onSelectCard={handleSelectTurnCard}
          />
        </div>
      )}
      {runoutPicker && riverToPick && turnChunk && (
        <div className="of-runout" {...dimProps(dimmed)}>
          <RunoutPicker
            title="Pick the river card"
            subtitle="Cards already on the board are grayed out."
            deadCards={turnChunk.board}
            selectedCard={activeRiverCard}
            disabled={riverSolver.solving}
            onSelectCard={allInTurn ? handleDealAllInRiver : handleSelectRiverCard}
          />
        </div>
      )}
      {shownDownPot !== null && (
        <div className="of-runout" {...dimProps(dimmed)}>
          <RunoutIntro title="The hand goes to showdown">
            {`Both players are all in, so there is no betting on the river. The pot of ${formatBlinds(shownDownPot)} goes to the better hand.`}
          </RunoutIntro>
        </div>
      )}
      {runoutPicker && currentNode?.type === 'terminal' && !allInTurn && (
        <div className="of-runout" {...dimProps(dimmed)}>
          <RunoutIntro title="The hand ends here">
            {`The pot is ${formatBlinds(currentNode.pot)}. Use the cards in the line to go back and try another action.`}
          </RunoutIntro>
        </div>
      )}
      {!spot && <div className="of-runout">{status}</div>}
    </ChartFrame>
  );

  const nav =
    trail.length > 1 ? (
      <div className="of-steps">
        <button type="button" className="of-btn focus-ring" onClick={() => handleJumpBreadcrumb(trail.length - 2)}>
          Back one step
        </button>
        <button type="button" className="of-btn focus-ring" onClick={() => handleJumpBreadcrumb(0)}>
          Start of the flop
        </button>
      </div>
    ) : null;

  const side = (
    <SidePanel label="Current decision" wide dimmed={dimmed}>
        {spot && <span role="img" aria-label={boardLabel(boardCards)} className="sr-only" />}
        <Section title="Actions" area="actions" head={nav}>
          {walkError && <Alert message={walkError} />}
          {riverSolver.error && <Alert message={riverSolver.error} />}
          {street === 'river' && riverSolver.result && showDecision && (
            <p className="of-note of-solved">
              This river was solved just now in your browser ({(riverSolver.result.elapsedMs / 1000).toFixed(1)} seconds).
            </p>
          )}
          {spot && showDecision && (
            <>
              <ActionTiles tiles={tiles} showFigures label={`Actions for ${seatWords(actingSeat)}`} onTake={(id) => handleTakeAction(Number(id))} />
              <Bar parts={[...tiles].reverse().map((tile) => ({ key: tile.id, pct: tile.pct ?? 0, look: { kind: tile.kind, fill: tile.fill, ink: tile.ink } }))} share />
              {droppedNote(decisionNode) && <p className="of-note">{droppedNote(decisionNode)}</p>}
              {facts && (
                <dl className="of-facts" aria-label="The spot">
                  {[
                    ['Pot', facts.pot],
                    ['To call', facts.toCall],
                    ['Pot odds', facts.odds],
                  ].map(([name, value]) => (
                    <div key={name}>
                      <dt>{name}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </>
          )}
          {spot && runoutPicker && chanceNode && (
            <RunoutIntro title="The flop betting is over. Choose a turn card.">
              {`The pot is ${formatBlinds(chanceNode.pot)}. Pick any card that is not already on the board.`}
            </RunoutIntro>
          )}
          {spot && runoutPicker && turnLeafNode && (
            <RunoutIntro title="The turn betting is over. Choose a river card.">
              {`The pot is ${formatBlinds(turnLeafNode.pot)}. When you pick a card, your browser works out the best plays for that river.`}
            </RunoutIntro>
          )}
          {spot && runoutPicker && allInTurn && currentNode && (
            <RunoutIntro title="Both players are all in. Choose a river card.">
              {`The pot is ${formatBlinds(currentNode.pot)}. No one has chips left to bet, so the river only deals the last card.`}
            </RunoutIntro>
          )}
          {shownDownPot !== null && (
            <RunoutIntro title="The hand goes to showdown.">
              {`The pot is ${formatBlinds(shownDownPot)}. Use the cards in the line to go back and try another action.`}
            </RunoutIntro>
          )}
          {!spot && <p className="of-note">The actions of the seat to act show here once a flop is open.</p>}
        </Section>
        {spot && showDecision && (
          <>
            <PostflopHand cell={selectedCell} actions={decisionNode.actions} shown={tiles.map((t) => t.index)} />
            <PostflopTypes groups={handGroups} actions={decisionNode.actions} player={`the ${seatWords(actingSeat)}`} />
          </>
        )}
    </SidePanel>
  );

  return (
    <OneLayout
      heading="Explore the flop, turn and river"
      setup={<SetupChip {...setup} />}
      strip={<LineStrip items={strip} onBack={onStripBack} onChoose={onStripChoice} label="The line so far" />}
      chart={chart}
      side={side}
      notes={
        <>
          {showDecision && (
            <details className="explore-howto">
              <summary className="focus-ring">How to read the grid</summary>
              <GridLegend actions={decisionNode.actions} isSimplified={isSimplifiedView} showGuides />
            </details>
          )}
          {footer}
          {overlay}
        </>
      }
    />
  );
}

const IN_REVIEW_EXPLORE =
  'Answers from our own solve, still in review. Each flop here comes from our own solve of two players. The reviews of these solves are still running, so treat the answers as a preview.';
const HELP =
  'Each cell is a starting hand the player could hold here. Simplified shows the action played most with the hand. Mixed splits the cell by how often each action is played. A diagonal marks the pairs. Press an action on the right, or on the strip, to see what happens next.';

/** A flop on its way keeps the old one on screen, out of reach. */
const dimProps = (dimmed: boolean) => ({ 'data-dimmed': dimmed || undefined, inert: dimmed });
