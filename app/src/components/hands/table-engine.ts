/**
 * The hand table as plain DOM, built once per table size and then updated in place, so seats, bets,
 * cards and the turn ring keep their nodes between actions and can animate.
 *
 * Motion uses the Web Animations API on transform and opacity only. The hand state is always applied
 * first; animations only show what already happened, and each new update finishes the running ones
 * at once. Nothing here holds input: no control is disabled while something moves.
 *
 * Every string put into the page is either fixed here, a card code from the engine, or set as text.
 */
import { cardName, SUIT_SYMBOL } from '../drill/PlayingCard';
import { isCardText } from '../../lib/cards';
import { faceOf } from '../../lib/hand-builder/cards';

const EASE = { move: 'cubic-bezier(0.2, 0.8, 0.2, 1)', pop: 'cubic-bezier(0.3, 1.4, 0.5, 1)', out: 'cubic-bezier(0.4, 0, 1, 1)', linear: 'linear' } as const;

/** One seat as the table draws it. */
export interface SeatModel {
  hero: boolean;
  folded: boolean;
  allin: boolean;
  acting: boolean;
  winner: boolean;
  /** The seat can be tapped (to take it as the hero's seat, or to skip to it). */
  tap: boolean;
  pressed?: boolean;
  /** Position name on the circle: "BTN". */
  label: string;
  /** Chips behind, as text. */
  stack: string;
  /** Chips behind, in hundredths. */
  stackU: number;
  /** Opponent cards turned face up at the showdown. */
  face: readonly string[] | null;
  /** Two card backs beside the circle. */
  backs: boolean;
  /** Chips in front, in hundredths, and as text. */
  put: number;
  putText: string;
  /** A word shown in the bet slot when there is no bet: "Winner". */
  tag: string;
  aria: string;
}

export interface TableModel {
  n: number;
  hero: number;
  button: number;
  /** Seats clockwise from the bottom of the screen, the hero first. */
  order: readonly number[];
  seats: Readonly<Record<number, SeatModel>>;
  /** The pot as text, or null before the hand starts. */
  pot: string | null;
  potUnit?: 'bb' | 'chips' | 'usd';
  potGone: boolean;
  board: readonly string[];
  /** Board slots to draw, filled or empty. */
  boardTotal: number;
  /** True when dealt board cards can be tapped to replace them. */
  boardTap?: boolean;
  /** Board slot currently being replaced (0..4), drawn with a gold outline. */
  boardActive?: number | null;
  heroCards: readonly (string | null)[];
  heroShow: boolean;
  /** The hero card slot being picked, drawn with a solid outline. */
  heroActive: number | null;
  heroTap: boolean;
  acting: number | null;
}

export type Motion = 'none' | 'entry' | 'replay' | 'undo' | 'fade';

export interface SetOptions {
  motion?: Motion;
  last?: { act: string; seat: number };
  skip?: boolean;
}

export interface TableCallbacks {
  onSeat?: (seat: number) => void;
  onHeroCard?: (slot: number) => void;
  onBoardCard?: (slot: number) => void;
}

export interface TableHandle {
  set: (model: TableModel, options?: SetOptions) => void;
  focusSeat: () => boolean;
  focusBoardCard: (slot: number) => boolean;
  measure: () => void;
  destroy: () => void;
}

interface Pt {
  x: number;
  y: number;
}
interface Box extends Pt {
  w: number;
  h: number;
  m?: number;
}
interface Sizes {
  ph: boolean;
  pod: number;
  lab: number;
  stk: number;
  board: number;
  hero: number;
  gap: number;
  pot: number;
  bet: number;
  dealer: number;
  back: number;
  py: number;
  by: number;
  hy: number;
  rx: number;
  ry: number;
  betW: number;
  betH: number;
}
interface Layout {
  seat: Record<number, Pt>;
  bet: Record<number, Pt>;
  backs: Record<number, Pt>;
  pot: Pt;
  board: Pt;
  hero: Pt;
  dealer: Pt;
}
interface SeatNodes {
  seat: HTMLElement;
  pod: HTMLElement;
  lb: HTMLElement;
  st: HTMLElement;
  backs: HTMLElement;
  bet: HTMLElement;
  amt: HTMLElement;
  tg: HTMLElement;
}
interface Table {
  el: HTMLElement;
  cb: TableCallbacks;
  n: number;
  prev: TableModel | null;
  anims: Animation[];
  ghosts: HTMLElement[];
  q: Record<number, SeatNodes>;
  tapIds: number[];
  rove: number | undefined;
  potEl: HTMLElement;
  potTx: HTMLElement;
  boardEl: HTMLElement;
  heroEl: HTMLElement;
  boardSlots: HTMLElement[];
  heroSlots: HTMLElement[];
  ring: HTMLElement;
  dealer: HTMLElement;
  fx: HTMLElement;
  order: readonly number[] | null;
  button: number;
  orderKey: string;
  ringSeat: number | null;
  W: number;
  H: number;
  S: Sizes;
  pos: Layout | null;
  tagTimer: number | undefined;
  tagNode: HTMLElement | null;
  restoreTag: (() => void) | null;
}

const phoneQ = (): boolean => window.matchMedia('(max-width: 860px)').matches;
export const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i + 1);

/* ---------- Sizes and layout, in px from the table box ---------- */
function sizesFor(W: number, n: number): Sizes {
  const ph = phoneQ();
  const base = ph
    ? { pod: n === 9 ? 46 : 48, lab: 12, stk: 11, board: W * 0.145, hero: W * 0.17, gap: 4, pot: 14, bet: 12, dealer: 20, back: 20, py: 0.22, by: 0.43, hy: 0.69, rx: 0.43, ry: 0.44 }
    : {
        pod: clamp(W * 0.078, 44, 76),
        lab: clamp(W * 0.0162, 12, 15),
        stk: clamp(W * 0.0141, 11, 13),
        board: W * 0.09,
        hero: W * 0.1,
        gap: 8,
        pot: W >= 900 ? 18 : 16,
        bet: W >= 900 ? 15 : 14,
        dealer: W >= 900 ? 28 : 24,
        back: 28,
        py: 0.24,
        by: 0.44,
        hy: 0.7,
        rx: 0.44,
        ry: 0.39,
      };
  return { ph, ...base, betW: Math.round(base.bet * (ph ? 4.7 : 5.2)), betH: Math.round(base.bet * 2) };
}

const hitR = (a: Box, b: Box, m = 0): boolean => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + m && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + m;
const hitC = (r: Box, c: Pt, R: number, m = 0): boolean => {
  const dx = Math.max(Math.abs(c.x - r.x) - r.w / 2, 0);
  const dy = Math.max(Math.abs(c.y - r.y) - r.h / 2, 0);
  return dx * dx + dy * dy < (R + m) * (R + m);
};
const rot = (u: Pt, deg: number): Pt => {
  const a = (deg * Math.PI) / 180;
  return { x: u.x * Math.cos(a) - u.y * Math.sin(a), y: u.x * Math.sin(a) + u.y * Math.cos(a) };
};

function computeLayout(W: number, Ht: number, n: number, order: readonly number[], S: Sizes, button: number): Layout {
  const cx = W / 2;
  const cy = Ht / 2;
  const R = S.pod / 2;
  const P: Layout = {
    seat: {},
    bet: {},
    backs: {},
    pot: { x: cx, y: S.py * Ht },
    board: { x: cx, y: S.by * Ht },
    hero: { x: cx, y: S.hy * Ht },
    dealer: { x: 0, y: 0 },
  };
  order.forEach((id, i) => {
    const a = ((90 + (360 / n) * i) * Math.PI) / 180;
    P.seat[id] = { x: cx + S.rx * W * Math.cos(a), y: cy + S.ry * Ht * Math.sin(a) };
  });
  const potR: Box = { x: cx, y: P.pot.y, w: S.pot * 8.6, h: S.pot * 2.2, m: 8 };
  const boardR: Box = { x: cx, y: P.board.y, w: 5 * S.board + 4 * S.gap, h: S.board * 1.4, m: 12 };
  const heroR: Box = { x: cx, y: P.hero.y, w: 2 * S.hero + 6 + 6, h: S.hero * 1.4 + 8, m: 12 };
  const placed: Box[] = [potR, boardR, heroR];
  const pods = order.map((id) => P.seat[id]);
  const bw2 = S.back * 1.55;
  const bh2 = S.back * 1.4;
  const inside = (r: Box): boolean => r.x - r.w / 2 >= 3 && r.x + r.w / 2 <= W - 3 && r.y - r.h / 2 >= 3 && r.y + r.h / 2 <= Ht - 3;
  const free = (r: Box): boolean => inside(r) && !placed.some((p) => hitR(r, p, p.m || 6)) && !pods.some((c) => hitC(r, c, R, 5));
  // Fallback: the nearest free spot to a seat on a 4 px grid, with the margins relaxed step by step.
  const nearest = (c: Pt, w: number, h: number): Box | null => {
    for (const slack of [0, 3, 6]) {
      let best: Box | null = null;
      let bd = 1e9;
      for (let y = h / 2 + 3; y <= Ht - h / 2 - 3; y += 4) {
        for (let x = w / 2 + 3; x <= W - w / 2 - 3; x += 4) {
          const r: Box = { x, y, w, h };
          if (placed.some((p) => hitR(r, p, Math.max((p.m || 6) - slack, 0))) || pods.some((q) => hitC(r, q, R, Math.max(5 - slack, 0)))) continue;
          const d = Math.hypot(x - c.x, y - c.y);
          if (d < bd) {
            bd = d;
            best = r;
          }
        }
      }
      if (best) return best;
    }
    return null;
  };
  const heroId = order[0];
  // The hero's bet sits to the right of the hero's cards, level with their middle.
  const hb: Box = { x: cx + heroR.w / 2 + 12 + S.betW / 2, y: P.hero.y, w: S.betW, h: S.betH };
  const hbOk = inside(hb) && !pods.some((c) => hitC(hb, c, R, 5));
  const hp: Box = hbOk ? hb : (nearest(hb, S.betW, S.betH) ?? hb);
  P.bet[heroId] = { x: hp.x, y: hp.y };
  placed.push({ x: hp.x, y: hp.y, w: S.betW, h: S.betH });
  const ANG = [0, 30, -30, 60, -60, 90, -90, 120, -120, 150, -150];
  const BANG = [0, 20, -20, 40, -40, 60, -60, 85, -85];
  const towards = (c: Pt): { u: Pt; d0: number } => {
    const d0 = Math.hypot(cx - c.x, cy - c.y);
    return { u: { x: (cx - c.x) / d0, y: (cy - c.y) / d0 }, d0 };
  };
  // Backs first, then bets, so the bet slots never depend on who is still in the hand.
  order.slice(1).forEach((id) => {
    const c = P.seat[id];
    const { u } = towards(c);
    let pick: Box | null = null;
    for (const a of ANG) {
      const v = rot(u, a);
      const d = R + 8 + (Math.abs(v.x) * bw2) / 2 + (Math.abs(v.y) * bh2) / 2;
      const r: Box = { x: c.x + v.x * d, y: c.y + v.y * d, w: bw2, h: bh2 };
      if (free(r)) {
        pick = r;
        break;
      }
    }
    pick = pick ?? nearest(c, bw2, bh2) ?? { x: c.x + u.x * (R + 26), y: c.y + u.y * (R + 26), w: bw2, h: bh2 };
    P.backs[id] = { x: pick.x, y: pick.y };
    placed.push({ ...pick, m: 4 });
  });
  order.slice(1).forEach((id) => {
    const c = P.seat[id];
    const { u, d0 } = towards(c);
    let pick: Box | null = null;
    outer: for (const a of BANG) {
      const v = rot(u, a);
      const dmin = R + 8 + (Math.abs(v.x) * S.betW) / 2 + (Math.abs(v.y) * S.betH) / 2;
      for (let d = dmin; d < d0 + 20; d += 5) {
        const r: Box = { x: c.x + v.x * d, y: c.y + v.y * d, w: S.betW, h: S.betH };
        if (free(r)) {
          pick = r;
          break outer;
        }
      }
    }
    pick = pick ?? nearest(c, S.betW, S.betH) ?? { x: c.x + u.x * (R + 50), y: c.y + u.y * (R + 50), w: S.betW, h: S.betH };
    P.bet[id] = { x: pick.x, y: pick.y };
    placed.push({ ...pick, m: 6 });
  });
  // Dealer button: on the rail beside the button seat, on the side away from its bet slot.
  const bc = P.seat[button];
  const bb = P.bet[button];
  const cands: Box[] = [];
  for (let a = 0; a < 360; a += 15) {
    const rad = (a * Math.PI) / 180;
    const d = R + S.dealer / 2 + 3;
    cands.push({ x: bc.x + Math.cos(rad) * d, y: bc.y + Math.sin(rad) * d, w: S.dealer, h: S.dealer });
  }
  cands.sort((p, q) => Math.hypot(q.x - bb.x, q.y - bb.y) - Math.hypot(p.x - bb.x, p.y - bb.y));
  const dpick = cands.find((r) => inside(r) && !placed.some((p) => hitR(r, p, 6)) && !pods.some((c) => c !== bc && hitC(r, c, R, 3)) && !hitC(r, bc, R, 1)) ?? cands[0];
  P.dealer = { x: dpick.x, y: dpick.y };
  return P;
}

/* ---------- Markup. Fixed strings and card codes only. ---------- */
const CHIP_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#2A2724"/><circle cx="12" cy="12" r="9.6" fill="none" stroke="#D6BC8B" stroke-width="2.6" stroke-dasharray="3.8 3.75"/><circle cx="12" cy="12" r="6" fill="none" stroke="rgb(255 255 255 / .35)" stroke-width=".8"/></svg>';
const STACK_SVG = `<svg viewBox="0 0 28 22" aria-hidden="true"><g>${[14, 9, 4]
  .map(
    (y, i) =>
      `<ellipse cx="14" cy="${y + 4}" rx="12" ry="4" fill="#120F0B"/><ellipse cx="14" cy="${y}" rx="12" ry="4" fill="${['#C2413A', '#2A2724', '#F3EFE6'][i]}"/><ellipse cx="14" cy="${y}" rx="12" ry="4" fill="none" stroke="${['#F3EFE6', '#D6BC8B', '#C2413A'][i]}" stroke-width="1.6" stroke-dasharray="3 3.3"/>`,
  )
  .join('')}</g></svg>`;
const backCard = (): string => '<span class="t2-back" role="img" aria-label="Face-down card"></span>';

/**
 * One face-up card, in the same markup as the playing card component. The markup is parsed as
 * HTML, so anything that is not a card code ("Ah") draws nothing.
 */
export function faceCard(code: string): string {
  if (!isCardText(code)) return '';
  const face = faceOf(code);
  const sym = SUIT_SYMBOL[face.suit];
  const rank = face.rank === 'T' ? '10' : face.rank;
  return `<span role="img" aria-label="${cardName(face)}" class="drill-card" data-suit="${face.suit}"><span class="drill-card-index" aria-hidden="true"><span class="drill-card-rank">${rank}</span><span class="drill-card-corner">${sym}</span></span><span class="drill-card-suit" aria-hidden="true">${sym}</span></span>`;
}

function build(t: Table, n: number): void {
  t.n = n;
  const ids = range(n);
  let html =
    '<div class="t2-rail"><div class="t2-felt"></div></div>' +
    `<div class="t2-pot" data-pot><span class="ic">${STACK_SVG}</span><span class="tx">Pot <b></b></span></div>` +
    `<div class="t2-board" data-board>${range(5)
      .map((i) => `<div class="t2-slot" data-board-slot="${i - 1}"></div>`)
      .join('')}</div>` +
    `<div class="t2-hero" data-hero>${range(2)
      .map((i) => `<div class="t2-slot" data-hero-slot="${i - 1}"></div>`)
      .join('')}</div>`;
  ids.forEach((id) => {
    html +=
      `<div class="t2-backs" data-backs="${id}" hidden>${backCard()}${backCard()}</div>` +
      `<div class="t2-bet" data-bet="${id}" hidden><span class="ic">${CHIP_SVG}</span><b></b><span class="t2-tag" hidden></span></div>` +
      `<div class="t2-seat" data-seat="${id}"><span class="t2-pod"><span class="lb"></span><span class="st"></span></span></div>`;
  });
  html += '<span class="t2-ring" hidden></span><span class="t2-dealer" aria-hidden="true">D</span><div class="t2-fx" aria-hidden="true"></div>';
  t.el.innerHTML = html;
  t.el.classList.toggle('is-nine', n === 9);
  t.q = {};
  const g = <E extends HTMLElement>(s: string): E => t.el.querySelector<E>(s) as E;
  ids.forEach((id) => {
    t.q[id] = {
      seat: g(`[data-seat="${id}"]`),
      pod: g(`[data-seat="${id}"] .t2-pod`),
      lb: g(`[data-seat="${id}"] .lb`),
      st: g(`[data-seat="${id}"] .st`),
      backs: g(`[data-backs="${id}"]`),
      bet: g(`[data-bet="${id}"]`),
      amt: g(`[data-bet="${id}"] b`),
      tg: g(`[data-bet="${id}"] .t2-tag`),
    };
  });
  t.potEl = g('[data-pot]');
  t.potTx = g('[data-pot] b');
  t.boardEl = g('[data-board]');
  t.heroEl = g('[data-hero]');
  t.boardSlots = [...t.boardEl.querySelectorAll<HTMLElement>('.t2-slot')];
  t.heroSlots = [...t.heroEl.querySelectorAll<HTMLElement>('.t2-slot')];
  t.ring = g('.t2-ring');
  t.dealer = g('.t2-dealer');
  t.fx = g('.t2-fx');
  t.order = null;
  t.prev = null;
  t.ringSeat = null;
  t.pos = null;
}

function place(el: HTMLElement | undefined, p: Pt | undefined): void {
  if (el && p) {
    el.style.left = `${p.x}px`;
    el.style.top = `${p.y}px`;
  }
}

function measure(t: Table): void {
  const W = t.el.clientWidth;
  const Hh = t.el.clientHeight;
  if (!W || !Hh || !t.n || !t.order) return;
  t.W = W;
  t.H = Hh;
  const S = sizesFor(W, t.n);
  t.S = S;
  const st = t.el.style;
  const vars: Record<string, number> = { pod: S.pod, lab: S.lab, stk: S.stk, bd: S.board, hr: S.hero, gp: S.gap, potfs: S.pot, betfs: S.bet, dl: S.dealer, bk: S.back, betw: S.betW, beth: S.betH };
  for (const [name, value] of Object.entries(vars)) st.setProperty(`--${name}`, `${value}px`);
  const P = computeLayout(W, Hh, t.n, t.order, S, t.button);
  t.pos = P;
  place(t.potEl, P.pot);
  place(t.boardEl, P.board);
  place(t.heroEl, P.hero);
  place(t.dealer, P.dealer);
  range(t.n).forEach((id) => {
    place(t.q[id].seat, P.seat[id]);
    place(t.q[id].backs, P.backs[id]);
    place(t.q[id].bet, P.bet[id]);
  });
  if (t.ringSeat) {
    place(t.ring, P.seat[t.ringSeat]);
    t.ring.style.width = t.ring.style.height = `${S.pod + 12}px`;
  }
}

/* ---------- Animation helpers ---------- */
function finishAll(t: Table): void {
  t.anims.forEach((a) => {
    try {
      a.finish();
    } catch {
      /* already done */
    }
  });
  t.anims = [];
  t.ghosts.forEach((g) => g.remove());
  t.ghosts = [];
  window.clearTimeout(t.tagTimer);
  if (t.tagNode) {
    t.tagNode.hidden = true;
    t.tagNode = null;
    t.restoreTag?.();
    t.restoreTag = null;
  }
}

function anim(t: Table, el: Element | null | undefined, kf: Keyframe[], o: KeyframeAnimationOptions): Animation | null {
  if (reducedMotion() || !el) return null;
  const a = el.animate(kf, { fill: 'none', easing: EASE.move, ...o });
  t.anims.push(a);
  return a;
}

function ghost(t: Table, node: HTMLElement, pos: Pt): HTMLElement {
  const g = node.cloneNode(true) as HTMLElement;
  g.hidden = false;
  g.removeAttribute('data-bet');
  g.removeAttribute('data-backs');
  g.classList.add('t2-ghost');
  place(g, pos);
  t.fx.appendChild(g);
  t.ghosts.push(g);
  return g;
}

const delta = (from: Pt, to: Pt): string => `translate(${from.x - to.x}px, ${from.y - to.y}px)`;

function fly(t: Table, g: HTMLElement, kf: Keyframe[], o: KeyframeAnimationOptions): void {
  const a = anim(t, g, kf, o);
  if (a) a.onfinish = () => g.remove();
  else g.remove();
}

/* ---------- Update ---------- */
function update(t: Table, m: TableModel, o: SetOptions): void {
  const motion = o.motion ?? 'none';
  finishAll(t);
  const rebuilt = m.n !== t.n;
  if (rebuilt) build(t, m.n);
  const orderKey = `${m.order.join(',')}|${m.button}`;
  const relayout = rebuilt || t.orderKey !== orderKey;
  if (relayout) {
    t.order = m.order;
    t.button = m.button;
    t.orderKey = orderKey;
  }
  const prev = rebuilt || relayout ? null : t.prev;
  t.prev = m;
  if (relayout || !t.pos) measure(t);
  const changed: HTMLElement[] = [];
  const txt = (node: HTMLElement | null | undefined, v: string): void => {
    if (node && node.textContent !== v) {
      node.textContent = v;
      changed.push(node);
    }
  };
  const ids = range(m.n);
  const rep = motion === 'replay';
  const dur = (e: number, r: number): number => (rep ? r : e);
  const motionOn = (motion === 'entry' || motion === 'replay') && prev !== null && !reducedMotion();

  ids.forEach((id) => {
    const s = m.seats[id];
    const q = t.q[id];
    q.seat.className = `t2-seat${s.hero ? ' is-hero' : ''}${s.folded ? ' is-folded' : ''}${s.allin ? ' is-allin' : ''}${s.acting ? ' is-acting' : ''}${s.winner ? ' is-winner' : ''}${s.tap ? ' is-tap' : ''}`;
    q.seat.setAttribute('aria-label', s.aria);
    if (s.tap) {
      q.seat.setAttribute('role', 'button');
      if (s.pressed === undefined) q.seat.removeAttribute('aria-pressed');
      else q.seat.setAttribute('aria-pressed', String(s.pressed));
    } else {
      q.seat.setAttribute('role', 'img');
      q.seat.removeAttribute('aria-pressed');
      q.seat.tabIndex = -1;
    }
    txt(q.lb, s.label);
    txt(q.st, s.stack);
    const faceKey = s.face ? s.face.join('') : '';
    if ((q.backs.dataset.face ?? '') !== faceKey) {
      q.backs.dataset.face = faceKey;
      q.backs.innerHTML = s.face ? s.face.map(faceCard).join('') : backCard() + backCard();
      q.backs.classList.toggle('is-face', Boolean(s.face));
      changed.push(q.backs);
    }
    q.backs.hidden = !(s.backs || s.face);
    const showBet = s.put > 0;
    q.bet.hidden = !(showBet || s.tag);
    q.bet.classList.toggle('is-tag', !showBet && Boolean(s.tag));
    q.bet.classList.toggle('is-allin', s.allin && showBet);
    txt(q.amt, showBet ? s.putText : s.tag);
    q.tg.hidden = !(s.allin && showBet);
    q.tg.textContent = 'All-in';
  });

  t.potEl.hidden = m.pot === null;
  t.potEl.dataset.unit = m.potUnit ?? 'bb';
  t.potEl.classList.toggle('is-gone', m.potGone);
  txt(t.potTx, m.pot ?? '');
  const slotHtml = (code: string, ghostMode: string): string => (code ? faceCard(code) : ghostMode ? `<span class="t2-ghost-card${ghostMode === 'next' ? ' next' : ''}"></span>` : '');
  const newCards: (Element | null)[] = [];
  t.boardSlots.forEach((sl, i) => {
    const code = m.board[i] ?? '';
    const gm = !code && i < m.boardTotal ? (i === m.board.length ? 'next' : 'ghost') : '';
    const key = `${code}|${gm}`;
    if (sl.dataset.k !== key) {
      sl.dataset.k = key;
      sl.innerHTML = slotHtml(code, gm);
      if (code && !(prev && prev.board[i] === code)) newCards.push(sl.firstElementChild);
      changed.push(sl);
    }
    const isActive = Boolean(code && m.boardActive === i);
    sl.classList.toggle('is-active', isActive);
    if (m.boardTap && code) {
      const street = i < 3 ? 'flop' : i === 3 ? 'turn' : 'river';
      sl.setAttribute('role', 'button');
      sl.tabIndex = 0;
      sl.setAttribute('aria-label', `${cardName(faceOf(code))} on the ${street}. Change it`);
      if (isActive) sl.setAttribute('aria-pressed', 'true');
      else sl.removeAttribute('aria-pressed');
    } else {
      sl.removeAttribute('role');
      sl.removeAttribute('aria-label');
      sl.removeAttribute('aria-pressed');
      sl.removeAttribute('tabindex');
    }
  });
  t.heroSlots.forEach((sl, i) => {
    const code = m.heroCards[i] ?? '';
    const gm = !code && m.heroShow ? (m.heroActive === i ? 'next' : 'ghost') : '';
    const key = `${code}|${gm}|${m.heroTap ? 'b' : ''}`;
    if (sl.dataset.k !== key) {
      sl.dataset.k = key;
      sl.innerHTML = slotHtml(code, gm);
      changed.push(sl);
      if (code && !(prev && prev.heroCards[i] === code)) newCards.push(sl.firstElementChild);
    }
    sl.classList.toggle('is-active', Boolean(code && m.heroActive === i));
    if (m.heroTap) {
      sl.setAttribute('role', 'button');
      sl.tabIndex = 0;
      sl.setAttribute('aria-label', code ? `Your card ${i + 1}: ${cardName(faceOf(code))}. Change it` : `Your card ${i + 1}: empty. Pick it`);
    } else {
      sl.removeAttribute('role');
      sl.removeAttribute('aria-label');
      sl.removeAttribute('tabindex');
    }
  });
  t.heroEl.hidden = !(m.heroShow || m.heroCards.some(Boolean));

  // The ring is one element that slides from seat to seat.
  const ringFrom = t.ringSeat && t.pos ? t.pos.seat[t.ringSeat] : null;
  t.ringSeat = m.acting;
  t.ring.hidden = !m.acting;
  if (m.acting && t.pos) {
    place(t.ring, t.pos.seat[m.acting]);
    t.ring.style.width = t.ring.style.height = `${t.S.pod + 12}px`;
  }

  // Roving tab stop over the seats that can be tapped.
  const tapIds = m.order.filter((id) => m.seats[id].tap);
  const active = tapIds.find((id) => t.q[id].seat === document.activeElement);
  const cur = active ?? (t.rove !== undefined && tapIds.includes(t.rove) ? t.rove : tapIds[0]);
  t.rove = cur;
  tapIds.forEach((id) => {
    t.q[id].seat.tabIndex = id === cur ? 0 : -1;
  });
  t.tapIds = tapIds;

  // ---- Motion ----
  if (reducedMotion() || !prev) {
    applyTagTimer(t, m, o);
    return;
  }
  const P = t.pos;
  if (!P) return;
  if (motion === 'undo' || motion === 'fade') {
    changed.forEach((node) => anim(t, node, [{ opacity: 0.35 }, { opacity: 1 }], { duration: 120, easing: EASE.linear }));
    if (ringFrom && m.acting && motion === 'undo') anim(t, t.ring, [{ transform: delta(ringFrom, P.seat[m.acting]) }, { transform: 'none' }], { duration: 180 });
    return;
  }
  if (!motionOn) return;
  const skip = Boolean(o.skip);
  if (ringFrom && m.acting) {
    const to = P.seat[m.acting];
    if (Math.abs(ringFrom.x - to.x) + Math.abs(ringFrom.y - to.y) > 1) anim(t, t.ring, [{ transform: delta(ringFrom, to) }, { transform: 'none' }], { duration: skip ? dur(220, 260) : dur(180, 220) });
  }
  let foldIdx = 0;
  const closed = ids.some((id) => prev.seats[id].put > 0) && ids.every((id) => m.seats[id].put === 0);
  const handEnded = m.potGone && !prev.potGone;
  ids.forEach((id) => {
    const s = m.seats[id];
    const p = prev.seats[id];
    const q = t.q[id];
    if (s.folded && !p.folded) {
      const d = foldIdx++ * (skip ? 30 : 0);
      if (p.backs) {
        const g = ghost(t, q.backs, P.backs[id]);
        const dx = t.W / 2 - P.backs[id].x;
        const dy = t.H / 2 - P.backs[id].y;
        const dd = Math.hypot(dx, dy) || 1;
        fly(t, g, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translate(${(dx / dd) * 24}px, ${(dy / dd) * 24}px)` }], { duration: dur(160, 220), easing: EASE.out, delay: d });
      }
      if (p.put > 0 && !closed && !handEnded) {
        const g = ghost(t, q.bet, P.bet[id]);
        fly(t, g, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: delta(P.pot, P.bet[id]) }], { duration: dur(200, 300), delay: d });
      }
      anim(t, q.pod, [{ opacity: 0.6 }, { opacity: 1 }], { duration: dur(160, 220), delay: d, easing: EASE.out });
      return;
    }
    // Bet, raise, call: the chip leaves the seat circle and lands in the bet slot.
    if (s.put > p.put && s.put > 0) {
      anim(t, q.bet, [{ opacity: 0, transform: `${delta(P.seat[id], P.bet[id])} scale(0.8)` }, { opacity: 1, transform: 'none' }], { duration: dur(200, 300) });
      if (s.allin && !p.allin) anim(t, q.tg, [{ opacity: 0, transform: 'scale(0.9)' }, { opacity: 1, transform: 'none' }], { duration: dur(160, 200), delay: dur(200, 300), easing: EASE.pop });
    }
  });
  if (o.last?.act === 'check') anim(t, t.q[o.last.seat]?.pod, [{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }], { duration: 140, easing: EASE.pop });
  // The street ends: bets slide into the pot. The hand ends: the pot and bets go to the winner.
  if (closed || handEnded) {
    const winners = ids.filter((id) => m.seats[id].winner);
    const chips = (from: Pt, target: Pt, d1: number): void => {
      const g = ghost(t, t.q[1].bet, from);
      const amount = g.querySelector('b');
      if (amount) amount.textContent = '';
      fly(t, g, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: delta(target, from) }], { duration: d1 });
    };
    if (handEnded && winners.length) {
      const dd = dur(360, 480);
      winners.forEach((w) => {
        chips(P.pot, P.seat[w], dd);
        ids.forEach((id) => {
          if (prev.seats[id].put > 0) chips(P.bet[id], P.seat[w], dd);
        });
      });
    } else if (closed) {
      const d1 = dur(240, 320);
      ids.forEach((id) => {
        if (prev.seats[id].put > 0) {
          const g = ghost(t, t.q[id].bet, P.bet[id]);
          fly(t, g, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: delta(P.pot, P.bet[id]) }], { duration: d1 });
        }
      });
      const actor = o.last?.seat;
      if (actor && prev.seats[actor].stackU > m.seats[actor].stackU) chips(P.seat[actor], P.pot, d1);
      anim(t, t.potEl, [{ transform: 'translate(0,0) scale(1)' }, { transform: 'translate(0,0) scale(1.06)' }, { transform: 'translate(0,0) scale(1)' }], { duration: dur(140, 160), delay: d1, easing: EASE.pop });
    }
  }
  newCards.forEach((c, i) => anim(t, c, [{ opacity: 0, transform: 'translateY(-12px) scale(0.96)' }, { opacity: 1, transform: 'none' }], { duration: dur(180, 260), delay: rep ? i * 70 : 0 }));
  let fi = 0;
  ids.forEach((id) => {
    if (m.seats[id].face && !prev.seats[id].face) [...t.q[id].backs.children].forEach((c) => anim(t, c, [{ transform: 'scaleX(0.1)' }, { transform: 'none' }], { duration: dur(240, 300), delay: fi++ * 60 }));
  });
  applyTagTimer(t, m, o);
}

/** A "Check" tag in the bet slot for 700 ms, then a 200 ms fade. */
function applyTagTimer(t: Table, m: TableModel, o: SetOptions): void {
  if (!o.last || o.last.act !== 'check' || o.motion === 'none' || o.motion === undefined) return;
  const id = o.last.seat;
  const q = t.q[id];
  if (!q || m.seats[id].put > 0) return;
  q.bet.hidden = false;
  q.bet.classList.add('is-tag');
  q.amt.textContent = 'Check';
  t.tagNode = q.bet;
  t.restoreTag = () => {
    q.amt.textContent = '';
    q.bet.classList.remove('is-tag');
  };
  t.tagTimer = window.setTimeout(() => {
    const done = (): void => {
      q.bet.hidden = true;
      t.restoreTag?.();
      t.tagNode = null;
    };
    if (reducedMotion()) return done();
    const a = anim(t, q.bet, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: EASE.linear });
    if (a) a.onfinish = done;
    else done();
  }, 700);
}

/* ---------- Public ---------- */
export function createTable(el: HTMLElement, cb: TableCallbacks = {}): TableHandle {
  const t = {
    el,
    cb,
    n: 0,
    prev: null,
    anims: [],
    ghosts: [],
    q: {},
    tapIds: [],
    rove: undefined,
    order: null,
    button: 0,
    orderKey: '',
    ringSeat: null,
    W: 0,
    H: 0,
    pos: null,
    tagTimer: undefined,
    tagNode: null,
    restoreTag: null,
  } as unknown as Table;
  el.classList.add('t2');
  const onClick = (e: MouseEvent): void => {
    const target = e.target as Element;
    const seat = target.closest<HTMLElement>('.t2-seat');
    if (seat?.getAttribute('role') === 'button') return t.cb.onSeat?.(Number(seat.dataset.seat));
    const hs = target.closest<HTMLElement>('[data-hero-slot]');
    if (hs?.getAttribute('role') === 'button') return t.cb.onHeroCard?.(Number(hs.dataset.heroSlot));
    const bs = target.closest<HTMLElement>('[data-board-slot]');
    if (bs?.getAttribute('role') === 'button') t.cb.onBoardCard?.(Number(bs.dataset.boardSlot));
  };
  const onKey = (e: KeyboardEvent): void => {
    const target = e.target as Element;
    const seat = target.closest<HTMLElement>('.t2-seat');
    const hs = target.closest<HTMLElement>('[data-hero-slot]');
    const bs = target.closest<HTMLElement>('[data-board-slot]');
    if (e.key === 'Enter' || e.key === ' ') {
      if (seat?.getAttribute('role') === 'button') {
        e.preventDefault();
        t.cb.onSeat?.(Number(seat.dataset.seat));
      } else if (hs?.getAttribute('role') === 'button') {
        e.preventDefault();
        t.cb.onHeroCard?.(Number(hs.dataset.heroSlot));
      } else if (bs?.getAttribute('role') === 'button') {
        e.preventDefault();
        t.cb.onBoardCard?.(Number(bs.dataset.boardSlot));
      }
      return;
    }
    const dir = ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 } as Record<string, number>)[e.key];
    if (!dir || !seat || !t.tapIds.length) return;
    e.preventDefault();
    const i = t.tapIds.indexOf(Number(seat.dataset.seat));
    const next = t.tapIds[(i + dir + t.tapIds.length) % t.tapIds.length];
    t.tapIds.forEach((id) => {
      t.q[id].seat.tabIndex = -1;
    });
    t.q[next].seat.tabIndex = 0;
    t.rove = next;
    t.q[next].seat.focus();
  };
  el.addEventListener('click', onClick);
  el.addEventListener('keydown', onKey);
  const ro = new ResizeObserver(() => measure(t));
  ro.observe(el);
  return {
    set: (m, o = {}) => update(t, m, o),
    measure: () => measure(t),
    focusSeat: () => {
      const id = t.rove ?? t.tapIds[0];
      if (id && t.q[id]) {
        t.q[id].seat.focus();
        return true;
      }
      return false;
    },
    focusBoardCard: (slot: number) => {
      const el = t.boardSlots[slot];
      if (el?.getAttribute('role') === 'button') {
        el.focus();
        return true;
      }
      return false;
    },
    destroy: () => {
      finishAll(t);
      ro.disconnect();
      el.removeEventListener('click', onClick);
      el.removeEventListener('keydown', onKey);
    },
  };
}

/** A test fixture: every seat in the hand with a bet, five board cards, hero cards and a pot. */
export function fixtureModel(n: number, order: readonly number[]): TableModel {
  const seats: Record<number, SeatModel> = {};
  range(n).forEach((s) => {
    seats[s] = {
      hero: s === order[0],
      folded: false,
      allin: false,
      acting: false,
      winner: false,
      tap: false,
      label: `S${s}`,
      stack: '99.5',
      stackU: 9950,
      face: null,
      backs: s !== order[0],
      put: 9950,
      putText: '99.5',
      tag: '',
      aria: `Seat ${s}`,
    };
  });
  return { n, hero: order[0], button: n, order, seats, pot: '150.5', potGone: false, board: ['Qs', '7d', '2c', '5h', '9d'], boardTotal: 5, heroCards: ['Ah', 'Kd'], heroShow: true, heroActive: null, heroTap: false, acting: null };
}
