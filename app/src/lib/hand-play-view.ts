/**
 * What the Play a hand screen draws, worked out from the state of the hand: the table with each
 * seat's chips, the words of the spot panel, and the exact words of a chosen hand. No React in here.
 */
import type { ActionKind } from './action-kind';
import { PLAY_STACK_BB, type PlayAction, type PlayCell, type PlayNode, type PlayState } from './hand-play';
import { spellOutBigBlinds } from './preflop';
import { seatSubject } from './vs-raise-labels';
import type { TableSeat, TableView } from './walk-view';

const kindOf = (action: PlayAction, node: PlayNode): ActionKind => {
  if (action === 'raise') return node.kind === 'open' ? 'raise' : 'reraise';
  return action;
};

/** The words a seat's last action gets on the table: "raised to 2.5bb", "folded". */
function doing(put: number, last: { action: PlayAction; node: PlayNode } | undefined, assumed: boolean): string {
  if (!last) return assumed ? 'folds' : 'has not acted';
  if (last.action === 'fold') return 'folded';
  if (last.action === 'call') return 'called';
  if (last.action === 'allin') return `went all-in for ${PLAY_STACK_BB}bb`;
  return `${last.node.kind === 'open' ? 'raised' : 're-raised'} to ${put}bb`;
}

/** The hand as the app's table draws it. The seat to act is the hero; folded seats fade. */
export function playTableView(state: PlayState): TableView {
  const seats = state.seats.map((s): TableSeat => {
    const last = s.steps.length > 0 ? s.steps[s.steps.length - 1] : undefined;
    const chip = last && last.action !== 'fold' ? kindOf(last.action, last.node) : null;
    return {
      seat: s.seat,
      put: s.put,
      stack: s.stack,
      folded: s.folded,
      acting: s.isToAct,
      dealer: s.seat === 'BTN',
      doing: doing(s.put, last, s.assumedFold),
      chipKind: chip,
    };
  });
  const parts = seats.map((s) => {
    const front = s.put > 0 ? `${s.put}bb in front` : 'nothing in front';
    return `${seatSubject(s.seat)}${s.dealer ? ', has the dealer button' : ''}: ${s.doing}, ${front}, ${s.stack}bb behind.`;
  });
  const turn = state.node ? ` ${seatSubject(state.node.seat)} is to act.` : ' Nobody is to act.';
  return {
    seats,
    pot: state.pot,
    summary: spellOutBigBlinds(`${seats.length} players, ${PLAY_STACK_BB}bb each. ${parts.join(' ')} Pot ${state.pot}bb.${turn}`),
  };
}

const trim = (n: number) => `${Math.round(n * 10) / 10}`;
export const bb = (n: number) => `${trim(n)}bb`;

/** The three figures of the spot panel. */
export interface SpotFigures {
  title: string;
  stats: { value: string; label: string }[];
  /** The pot odds line, which says it is the pot odds alone and not the whole decision. */
  note: string | null;
}

export const POT_ODDS_NOTE = 'Pot odds only. They are not the whole decision.';

export function spotFigures(state: PlayState): SpotFigures {
  if (!state.node) {
    return { title: 'The result', stats: [{ value: bb(state.pot), label: 'pot' }], note: null };
  }
  if (state.node.kind === 'open') {
    return {
      title: 'The spot',
      stats: [
        { value: bb(state.pot), label: 'pot' },
        { value: '1bb', label: 'big blind' },
        { value: state.node.options.find((o) => o.action === 'raise')?.size ?? '2.5bb', label: 'raise size' },
      ],
      note: null,
    };
  }
  return {
    title: 'The spot',
    stats: [
      { value: bb(state.pot), label: 'pot' },
      { value: bb(state.toCall ?? 0), label: 'to call' },
      { value: `${Math.round(state.potOddsPct ?? 0)}%`, label: 'pot odds to break even' },
    ],
    note: POT_ODDS_NOTE,
  };
}

/** What the picked hand does here, for the selected hand panel. */
export interface HandRow {
  action: PlayAction;
  name: string;
  label: string;
  pct: number;
}

export function handRows(node: PlayNode, cell: PlayCell): HandRow[] {
  return node.options.map((o) => ({ action: o.action, name: o.name, label: o.label, pct: cell.shares[o.action] }));
}
