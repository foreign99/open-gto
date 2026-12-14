import type { CSSProperties } from 'react';
import { evOf, openingEvDecimals, openingHandEv, type EvDecimals, type EvMap } from '../../lib/ev-view';
import { playCell, type PlayNode } from '../../lib/hand-play';
import { handRows } from '../../lib/hand-play-view';
import { handName } from '../../lib/preflop';
import { formatShare } from '../../lib/vs-raise-labels';
import { EvValue } from '../preflop/EvValue';
import '../../styles/hand-play.css';

function evForHand(node: PlayNode, hand: string): { map: EvMap; decimals: EvDecimals } {
  if (node.ref.kind === 'open') {
    const freq = node.ref.chart.hands[hand];
    return { map: openingHandEv(freq), decimals: openingEvDecimals(freq) };
  }
  return { map: node.ref.chart.hands[hand]?.evBb, decimals: 1 };
}

/** The chosen hand: its most played action and the exact share (and EV) of every action the seat has. */
export function HandPicked({ node, hand }: { node: PlayNode; hand: string | null }) {
  const cell = hand ? playCell(node.ref, hand) : null;
  const rows = cell ? handRows(node, cell) : [];
  const top = rows.find((r) => r.action === cell?.top);
  const ev = hand ? evForHand(node, hand) : { map: null, decimals: 2 as EvDecimals };
  return (
    <section aria-labelledby="hp-picked-heading" className="hp-panel hp-picked">
      <div className="hp-head">
        <h2 id="hp-picked-heading" className="hp-h">
          Selected hand
        </h2>
        {hand && <span className="hp-picked-hand font-num">{hand}</span>}
      </div>
      {!hand && <p className="hp-note">Select a hand on the chart.</p>}
      {hand && !cell && <p className="hp-note">{handName(hand)} is not in this seat's range here.</p>}
      {cell && top && (
        <>
          <p className="hp-picked-top">
            Most played: <b>{top.label}</b>
          </p>
          <ul className="hp-picked-rows">
            {rows.map((r) => {
              const value = evOf(ev.map, r.action);
              return (
                <li key={r.action}>
                  <span className="hp-picked-name">{r.name}</span>
                  <span className="vr-detail-bar hp-bar" aria-hidden="true">
                    <i className="vr-fill" data-action={r.action} style={{ flexBasis: `${r.pct}%` } as CSSProperties} />
                  </span>
                  <span className="hp-picked-num font-num">
                    <b className="hp-picked-pct">{formatShare(r.pct)}</b>
                    {value !== null && <EvValue value={value} decimals={ev.decimals} />}
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
