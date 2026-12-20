import { decodeCombo } from '@schema/postflop-chunk';
import type { DecodedDecisionNode, DecodedNodeAction } from '@schema/postflop.types';
import { postflopKind, tileWords } from '../../lib/explore-line';
import { describeHandKey, getPostflopActionToken, MIN_TILE_PCT, type HandGroupSummary, type MatrixCellSummary } from '../../lib/postflop';
import type { Tile } from '../frame/ActionTiles';
import { ActionRows, Dot, Section, TypeRow, type BarPart, type Look } from '../frame/PanelParts';
import { MiniCards, SuitText } from './Cards';
import '../../styles/frame.css';

/** Combinations of the range that take each action at this decision, each weighted by how often the player holds it. */
export function combosByAction(cells: Record<string, MatrixCellSummary>, count: number): number[] {
  const totals = new Array<number>(count).fill(0);
  for (const cell of Object.values(cells)) {
    for (const combo of cell.combos) combo.freqs.forEach((pct, i) => (totals[i] += (combo.weight * pct) / 100));
  }
  return totals;
}

/** How each action of a decision is named and drawn, in the order of the action list. */
export interface ActionFigure {
  index: number;
  /** "Bet 33%": the name a tile, a row and a hand type use. */
  name: string;
  size: string | null;
  /** "Bet 33% (1.8bb)". */
  full: string;
  look: Look;
}

export function actionFigures(actions: readonly DecodedNodeAction[]): ActionFigure[] {
  return actions.map((action, index) => {
    const token = getPostflopActionToken(action.kind, action.potPct);
    return { index, ...tileWords(action), look: { kind: postflopKind(action), fill: token.bg, ink: token.ink, hatch: token.hatch } };
  });
}

/** The tiles of a decision: one for each action in use, with its colour from the one action set. */
export function postflopTiles(node: DecodedDecisionNode, cells: Record<string, MatrixCellSummary>): (Tile & { index: number })[] {
  const combos = combosByAction(cells, node.actions.length);
  const hasCommon = node.actions.some((a) => a.aggFreqPct >= MIN_TILE_PCT);
  const figures = actionFigures(node.actions);
  return node.actions.flatMap((action, index) => {
    if (hasCommon && action.aggFreqPct < MIN_TILE_PCT) return [];
    const { name, size, full, look } = figures[index];
    return [{ index, id: String(index), name, size, full, kind: look.kind, fill: look.fill, ink: look.ink, pct: action.aggFreqPct, combos: combos[index] }];
  });
}

/** The figures to show for a hand or a group, in the order of the tiles on screen: the last action first. */
function displayOrder(figures: readonly ActionFigure[]): ActionFigure[] {
  return [...figures].reverse();
}

function barParts(figures: readonly ActionFigure[], freqs: readonly number[]): BarPart[] {
  return displayOrder(figures).map((f) => ({ key: String(f.index), pct: freqs[f.index] ?? 0, look: f.look }));
}

function topOf(figures: readonly ActionFigure[], freqs: readonly number[]): { name: string; pct: number; look: Look } {
  let best = figures[0];
  for (const f of figures) if ((freqs[f.index] ?? 0) > (freqs[best.index] ?? 0)) best = f;
  return { name: best.name, pct: freqs[best.index] ?? 0, look: best.look };
}

interface PostflopHandProps {
  cell: MatrixCellSummary | null;
  actions: DecodedNodeAction[];
  /** The indexes of the actions the tiles show. */
  shown: readonly number[];
}

function SuitTable({ cell, figures }: { cell: MatrixCellSummary; figures: readonly ActionFigure[] }) {
  return (
    <div className="of-table-wrap">
      <table className="of-suit-table" aria-label="Each suit version on its own">
        <thead>
          <tr>
            <th scope="col">Suit version</th>
            {figures.map((f) => (
              <th key={f.index} scope="col">
                <Dot look={f.look} />
                {f.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {cell.combos.map((combo) => {
            const best = Math.max(...figures.map((f) => combo.freqs[f.index] ?? 0));
            return (
              <tr key={combo.comboIndex}>
                <th scope="row">
                  <MiniCards cards={[...decodeCombo(combo.packed)]} />
                  <span className="sr-only">
                    <SuitText text={combo.label} />
                  </span>
                </th>
                {figures.map((f) => {
                  const pct = combo.freqs[f.index] ?? 0;
                  return (
                    <td key={f.index} data-top={pct === best && pct > 0 ? '' : undefined}>
                      {Math.round(pct)}%
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** The chosen hand: its name, its overall split in the order of the tiles, then a table with one row for each suit version that can get here. */
export function PostflopHand({ cell, actions, shown }: PostflopHandProps) {
  const all = actionFigures(actions);
  const figures = displayOrder(all.filter((f) => shown.includes(f.index)));
  const single = cell && cell.combos.length === 1 ? cell.combos[0] : null;
  return (
    <Section title="Selected hand" area="hand" live>
      {!cell && <p className="of-note">Select a hand on the chart to see each suit version of it.</p>}
      {cell && (
        <>
          <h4 className="of-hand">
            <span className="of-hand-name font-num">{cell.hand}</span>
            <span className="of-hand-sub">{describeHandKey(cell.hand)}</span>
            {single && <MiniCards cards={[...decodeCombo(single.packed)]} />}
          </h4>
          <p className="of-note">
            {cell.combos.length} suit {cell.combos.length === 1 ? 'version' : 'versions'} can get here.
          </p>
          <ActionRows rows={figures.map((f) => ({ key: String(f.index), name: f.full, pct: cell.freqs[f.index] ?? 0, look: f.look }))} />
          {cell.combos.length > 1 && <SuitTable cell={cell} figures={figures} />}
        </>
      )}
    </Section>
  );
}

/** What the player does with each kind of hand, and how much of the range each kind is. */
export function PostflopTypes({ groups, actions, player }: { groups: HandGroupSummary[]; actions: DecodedNodeAction[]; player: string }) {
  const figures = actionFigures(actions);
  if (groups.length === 0) return <p className="of-note">No hands reach this point.</p>;
  return (
    <Section title="By hand type" name="Strategy by hand strength" area="types">
      <p className="of-note">What {player} does with each kind of hand, and how many of their hands fall in each kind.</p>
      <ul className="of-types">
        {groups.map((group) => (
          <TypeRow
            key={group.id}
            label={group.label}
            note={
              <>
                {' '}
                <span className="of-ev font-num">{group.rangeSharePct.toFixed(0)}%</span>
                <span className="sr-only"> of their hands</span>
              </>
            }
            title={group.hint}
            parts={barParts(figures, group.freqs)}
            top={topOf(figures, group.freqs)}
          />
        ))}
      </ul>
    </Section>
  );
}
