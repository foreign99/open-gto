import type { CSSProperties } from 'react';
import { raiseFrequency } from '../../lib/charts';
import { closeDecisionText, closeThresholdOf, describeEvGap, isCloseHand } from '../../lib/close-mark';
import { explainHand } from '../../lib/explain';
import { evOf, openingEvDecimals, type EvDecimals } from '../../lib/ev-view';
import type { HandFrequencies, TableFormat } from '@schema/preflop.types';
import { handEvMap } from '../../lib/hand-line';
import { playCell, type PlayNode } from '../../lib/hand-play';
import { handRows } from '../../lib/hand-play-view';
import { handName, type AnyOpeningSeat } from '../../lib/preflop';
import { getVsRaiseCell, isInHeroRange } from '../../lib/vs-raise';
import { describeGap } from '../../lib/vs-raise-view';
import { formatShare, NOT_IN_RANGE_DETAIL, NOT_IN_RANGE_LABEL, vsRaiseCloseText } from '../../lib/vs-raise-labels';
import { returnTo } from '../../lib/basics-entry';
import { BasicsEntry } from '../basics/BasicsEntry';
import { CloseSwatch } from '../learn/ChartLegend';
import { EvNote, EvValue } from '../preflop/EvValue';
import { SuitText } from '../drill/PlayingCard';
import '../../styles/frame.css';

function evDecimals(node: PlayNode, hand: string): EvDecimals {
  return node.ref.kind === 'open' ? openingEvDecimals(node.ref.chart.hands[hand]) : 1;
}

/** For an opening chart: the close-decision line, what the gap is worth, and a sentence on why the hand plays as it does. */
export function OpeningHandLines({
  hand,
  frequencies,
  seat,
  format,
  openSizeBb,
  thresholdBb,
}: {
  hand: string;
  frequencies: HandFrequencies;
  seat: AnyOpeningSeat;
  format: TableFormat;
  openSizeBb: number;
  thresholdBb?: number;
}) {
  const close = isCloseHand(frequencies);
  const gap = describeEvGap(frequencies.evGapBb);
  const why = explainHand({ seat, hand, raisePct: raiseFrequency(frequencies), openSizeBb, format, handLabel: hand, close });
  return (
    <>
      {close && (
        <p className="of-note of-close-line">
          <CloseSwatch />
          <span>
            <strong>{closeDecisionText(thresholdBb)}.</strong> Either choice is fine.
          </span>
        </p>
      )}
      {gap && <p className="of-note">{gap}</p>}
      <p className="of-note">
        <SuitText text={why} />
      </p>
    </>
  );
}

function VsRaiseHandLines({ node, hand }: { node: PlayNode; hand: string }) {
  if (node.ref.kind !== 'vs-raise') return null;
  const cell = getVsRaiseCell(node.ref.chart, hand);
  if (!cell) return null;
  if (!cell.inRange) return <p className="of-note">{NOT_IN_RANGE_DETAIL}</p>;
  const gap = describeGap(cell);
  return (
    <>
      {cell.isClose && (
        <p className="of-note of-close-line">
          <CloseSwatch />
          <span>{vsRaiseCloseText()}</span>
        </p>
      )}
      {gap && <p className="of-note">{gap}</p>}
    </>
  );
}

function OpeningWhy({ node, hand, format, openSizeBb }: { node: PlayNode; hand: string; format: TableFormat; openSizeBb: number }) {
  if (node.ref.kind !== 'open' || node.kind !== 'open') return null;
  const frequencies = node.ref.chart.hands[hand];
  if (!frequencies) return null;
  return (
    <OpeningHandLines
      hand={hand}
      frequencies={frequencies}
      seat={node.seat as AnyOpeningSeat}
      format={format}
      openSizeBb={openSizeBb}
      thresholdBb={closeThresholdOf(node.ref.chart)}
    />
  );
}

/** The chosen hand: the exact share (and EV) of every action the seat has, one bar each. */
export function HandPicked({ node, hand, format, openSizeBb }: { node: PlayNode; hand: string | null; format: TableFormat; openSizeBb: number }) {
  const cell = hand ? playCell(node.ref, hand) : null;
  const rows = cell ? handRows(node, cell) : [];
  const ev = hand ? handEvMap(node.ref, hand) : null;
  return (
    <section aria-label="Selected hand" className="of-block">
      <h3 className="of-h">
        <span>Selected hand</span>
        {hand && (
          <strong className="font-num">
            {hand}
            <span className="sr-only">, {handName(hand)}</span>
          </strong>
        )}
      </h3>
      {!hand && <p className="of-note">Select a hand on the chart.</p>}
      {hand && !cell && (
        <p className="of-note">
          {handName(hand)}: {node.ref.kind === 'vs-raise' ? `${NOT_IN_RANGE_LABEL}.` : "not in this seat's range here."}
        </p>
      )}
      {cell && hand && node.ref.kind === 'vs-raise' && !isInHeroRange(node.ref.chart, hand) && (
        <p className="of-note">
          {handName(hand)}: {NOT_IN_RANGE_LABEL}.
        </p>
      )}
      {cell && hand && (
        <ul className="of-rows">
          {rows.map((r) => {
            const value = evOf(ev, r.action);
            return (
              <li key={r.action}>
                <span>{r.name}</span>
                <span className="vr-detail-bar of-bar-track" aria-hidden="true">
                  <i className="vr-fill" data-action={r.action} style={{ flexBasis: `${r.pct}%` } as CSSProperties} />
                </span>
                <b>{formatShare(r.pct)}</b>
                <span className="of-ev">{value !== null ? <EvValue value={value} decimals={evDecimals(node, hand)} /> : null}</span>
              </li>
            );
          })}
        </ul>
      )}
      {cell && hand && rows.some((r) => r.action !== 'fold' && evOf(ev, r.action) !== null) && <EvNote />}
      {cell && hand && <VsRaiseHandLines node={node} hand={hand} />}
      {cell && hand && <OpeningWhy node={node} hand={hand} format={format} openSizeBb={openSizeBb} />}
      <BasicsEntry screen="hand-detail" variant="text" label="What do these words mean? Start from the basics" onOpen={returnTo('/learn', 'the charts')} />
    </section>
  );
}
