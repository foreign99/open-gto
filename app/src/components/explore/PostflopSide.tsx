import { decodeCombo } from '@schema/postflop-chunk';
import type { DecodedDecisionNode, DecodedNodeAction } from '@schema/postflop.types';
import { actionWords } from '../../lib/explore-line';
import { describeHandKey, getPostflopActionToken, MIN_TILE_PCT, type HandGroupSummary, type MatrixCellSummary } from '../../lib/postflop';
import type { Tile } from '../frame/ActionTiles';
import { MiniCards, SuitText } from './Cards';
import { actionSwatches, type ActionSwatch } from './StrategyBar';
import '../../styles/frame.css';

/** Combinations of the range that take each action at this decision, each weighted by how often the player holds it. */
export function combosByAction(cells: Record<string, MatrixCellSummary>, count: number): number[] {
  const totals = new Array<number>(count).fill(0);
  for (const cell of Object.values(cells)) {
    for (const combo of cell.combos) combo.freqs.forEach((pct, i) => (totals[i] += (combo.weight * pct) / 100));
  }
  return totals;
}

/** The tiles of a decision: one for each action in use, with its colour from the one action set. */
export function postflopTiles(node: DecodedDecisionNode, cells: Record<string, MatrixCellSummary>): (Tile & { index: number })[] {
  const combos = combosByAction(cells, node.actions.length);
  const hasCommon = node.actions.some((a) => a.aggFreqPct >= MIN_TILE_PCT);
  return node.actions.flatMap((action, index) => {
    if (hasCommon && action.aggFreqPct < MIN_TILE_PCT) return [];
    const token = getPostflopActionToken(action.kind, action.potPct);
    const words = actionWords(action);
    return [
      {
        index,
        id: String(index),
        name: words.name,
        size: words.size,
        kind: action.kind === 'Fold' ? 'fold' : token.simplifiedGroup === 'check-call' ? 'call' : token.simplifiedGroup === 'bet-big' ? 'allin' : 'raise',
        fill: token.bg,
        ink: token.ink,
        pct: action.aggFreqPct,
        combos: combos[index],
      },
    ];
  });
}

function Track({ swatches, freqs }: { swatches: readonly ActionSwatch[]; freqs: readonly number[] }) {
  return (
    <span className="vr-detail-bar of-bar-track" aria-hidden="true">
      {swatches.map((swatch, i) =>
        (freqs[i] ?? 0) >= 0.5 ? (
          <i key={swatch.key} className="vr-fill" data-hatch={swatch.hatch ? '' : undefined} style={{ flexBasis: `${freqs[i]}%`, backgroundColor: swatch.fill }} />
        ) : null,
      )}
    </span>
  );
}

function topOf(swatches: readonly ActionSwatch[], freqs: readonly number[]): { label: string; pct: number } {
  let best = 0;
  freqs.forEach((f, i) => {
    if (f > (freqs[best] ?? 0)) best = i;
  });
  return { label: (swatches[best]?.label ?? '').split(' ')[0], pct: freqs[best] ?? 0 };
}

interface PostflopHandProps {
  cell: MatrixCellSummary | null;
  actions: DecodedNodeAction[];
}

/** The chosen hand: its overall split, then one row for each suit version that can get here. */
export function PostflopHand({ cell, actions }: PostflopHandProps) {
  const swatches = actionSwatches(actions);
  return (
    <section aria-label="Selected hand" aria-live="polite" className="of-block">
      <h3 className="of-h">
        <span>Selected hand</span>
        {cell && <strong className="font-num">{cell.hand}</strong>}
      </h3>
      {!cell && <p className="of-note">Select a hand on the chart to see each suit version of it.</p>}
      {cell && (
        <>
          <p className="of-note">
            {describeHandKey(cell.hand)}. {cell.combos.length} suit {cell.combos.length === 1 ? 'version' : 'versions'} can get here.
          </p>
          <ul className="of-rows">
            {actions.map((action, i) =>
              cell.freqs[i] >= 0.5 ? (
                <li key={`${action.label}-${i}`}>
                  <span>{actionWords(action).name}</span>
                  <Track swatches={[swatches[i]]} freqs={[cell.freqs[i]]} />
                  <b>{Math.round(cell.freqs[i])}%</b>
                  <span />
                </li>
              ) : null,
            )}
          </ul>
          <ul className="of-rows of-suits" aria-label="Each suit version on its own">
            {cell.combos.map((combo) => {
              const top = topOf(swatches, combo.freqs);
              return (
                <li key={combo.comboIndex}>
                  <span className="of-combo">
                    <MiniCards cards={[...decodeCombo(combo.packed)]} />
                    <span className="sr-only">
                      <SuitText text={combo.label} />
                    </span>
                  </span>
                  <Track swatches={swatches} freqs={combo.freqs} />
                  <span>{top.label}</span>
                  <b>{Math.round(top.pct)}%</b>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

/** What the player does with each kind of hand, and how much of the range each kind is. */
export function PostflopTypes({ groups, actions, player }: { groups: HandGroupSummary[]; actions: DecodedNodeAction[]; player: string }) {
  const swatches = actionSwatches(actions);
  if (groups.length === 0) return <p className="of-note">No hands reach this point.</p>;
  return (
    <section aria-label="Strategy by hand strength" className="of-block">
      <h3 className="of-h">By hand type</h3>
      <p className="of-note">What {player} does with each kind of hand, and how many of their hands fall in each kind.</p>
      <ul className="of-types">
        {groups.map((group) => {
          const top = topOf(swatches, group.freqs);
          return (
            <li key={group.id} className="of-type of-type-static" title={group.hint}>
              <span>
                {group.label} <span className="of-ev font-num">{group.rangeSharePct.toFixed(0)}%</span>
                <span className="sr-only"> of their hands</span>
              </span>
              <Track swatches={swatches} freqs={group.freqs} />
              <span className="of-type-top">
                {top.label} {Math.round(top.pct)}%
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
