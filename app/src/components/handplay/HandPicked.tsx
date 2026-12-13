import type { CSSProperties } from 'react';
import { playCell, type PlayNode } from '../../lib/hand-play';
import { handRows } from '../../lib/hand-play-view';
import { handName } from '../../lib/preflop';
import { formatShare } from '../../lib/vs-raise-labels';
import '../../styles/hand-play.css';

/** The chosen hand: its most played action and the exact share of every action the seat has. */
export function HandPicked({ node, hand }: { node: PlayNode; hand: string | null }) {
  const cell = hand ? playCell(node.ref, hand) : null;
  const rows = cell ? handRows(node, cell) : [];
  const top = rows.find((r) => r.action === cell?.top);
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
            {rows.map((r) => (
              <li key={r.action}>
                <span className="hp-picked-name">{r.name}</span>
                <span className="vr-detail-bar hp-bar" aria-hidden="true">
                  <i className="vr-fill" data-action={r.action} style={{ flexBasis: `${r.pct}%` } as CSSProperties} />
                </span>
                <b className="font-num hp-picked-pct">{formatShare(r.pct)}</b>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
