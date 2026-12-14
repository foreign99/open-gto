import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, SlidersHorizontal, Undo2 } from 'lucide-react';
import type { ActionKind } from '@schema/hand.types';
import { ActionLog, type LogItem } from '../components/hands/ActionLog';
import { ActionPanel, type MainAction, type SkipChip } from '../components/hands/ActionPanel';
import { AmountSheet } from '../components/hands/AmountSheet';
import { CardPicker } from '../components/hands/CardPicker';
import { DonePanel, ShowdownPanel, type SaveDetails } from '../components/hands/EndPanel';
import { HandTable, type TableMotion } from '../components/hands/HandTable';
import { SettingsSheet } from '../components/hands/SettingsSheet';
import { idleState, tableModel } from '../components/hands/table-model';
import type { TableHandle } from '../components/hands/table-engine';
import { cardFromKeys, cardLabel, cardsLabel } from '../lib/hand-builder/cards';
import { actionLine, madeTitle, moneyText, namerFor } from '../lib/hand-builder/describe';
import {
  act,
  boardSlotInfo,
  buildHand,
  deal,
  draftHand,
  heroNet,
  newEntry,
  newSetup,
  phaseOf,
  playOf,
  replaceBoardCard,
  revertLatestBoardSwap,
  setShown,
  setWinners,
  setupReady,
  settlementOf,
  skip,
  stackOf,
  todayText,
  type Entry,
  type EntryResult,
  type EntrySetup,
  type HistorySnap,
  type SwapNotice,
} from '../lib/hand-builder/entry';
import { isTextEntry } from '../lib/hand-builder/keys';
import { layoutFor, longName } from '../lib/hand-builder/layout';
import { checkTyped, DEFAULT_PRESETS, percentOfPot, presetsFor, situationOf, type AmountUnit, type Preset, type SizeSpot } from '../lib/hand-builder/presets';
import { applyPrefs, loadHandPrefs, prefsFrom, saveHandPrefs, type HandPrefs } from '../lib/hand-builder/prefs';
import { handStore, newHandId } from '../lib/hand-builder/store';
import { cardsDue, computeResults, formatAmount, formatHundredths, fromHundredths, legalActions, liveSeats, potTotal, skipToSeat, toHundredths, type DisplayUnit } from '../lib/hands';
import { navigate, routeHref } from '../shell/routes';
import { useMediaQuery } from '../shell/useMediaQuery';
import { usePageTitle } from '../shell/usePageTitle';
import '../styles/hands.css';

const STREET_WORD = { preflop: 'Preflop', flop: 'Flop', turn: 'Turn', river: 'River' } as const;
const PHONE = '(max-width: 860px)';

interface Amount {
  text: string;
  unit: AmountUnit;
}
const NO_AMOUNT: Amount = { text: '', unit: 'bb' };

/** "You won 9 BB." or "You won $18." for a result in hundredths. */
function resultLine(net: number | null, early: boolean, unit: DisplayUnit): string {
  if (early) return 'This hand ends early.';
  if (net === null) return '';
  return net > 0 ? `You won ${moneyText(net, unit)}.` : net < 0 ? `You lost ${moneyText(-net, unit)}.` : 'You broke even.';
}

const visible = (el: Element | null): el is HTMLElement => el instanceof HTMLElement && el.getClientRects().length > 0 && !el.closest('[hidden]');

type Mode = 'setup' | 'cardedit' | 'boardedit' | 'addcards' | 'action' | 'board' | 'runout' | 'show' | 'done' | 'saved';
const PICKER_MODES: readonly Mode[] = ['setup', 'cardedit', 'boardedit', 'addcards', 'board', 'runout'];

/**
 * The hand entry screen. Setup and play are one screen: the table and the panel are in their play
 * layout from the start, and the hand begins as soon as the seat and both cards are set.
 */
export function HandEntryScreen() {
  usePageTitle('New hand');
  const phone = useMediaQuery(PHONE);
  const [prefs, setPrefs] = useState<HandPrefs>(loadHandPrefs);
  const [setup, setSetup] = useState<EntrySetup>(() => applyPrefs(newSetup(), prefs));
  const [entry, setEntry] = useState<Entry | null>(null);
  const [history, setHistory] = useState<HistorySnap[]>([]);
  const [cardEdit, setCardEdit] = useState<number | null>(null);
  const [boardEdit, setBoardEdit] = useState<number | null>(null);
  const [swapNotice, setSwapNotice] = useState<SwapNotice | null>(null);
  const [pending, setPending] = useState<string[]>([]);
  const [addFor, setAddFor] = useState<number | null>(null);
  const [amount, setAmount] = useState<Amount>(NO_AMOUNT);
  const [problem, setProblem] = useState<string | null>(null);
  const [rank, setRank] = useState<string | null>(null);
  const [keypad, setKeypad] = useState(false);
  const [settings, setSettings] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [date, setDate] = useState(setup.playedOn);

  const motionRef = useRef<TableMotion>({ motion: 'none' });
  const focusRef = useRef<string | null>(null);
  const lastMode = useRef<Mode | null>(null);
  const table = useRef<TableHandle | null>(null);
  const saveRef = useRef<(() => void) | null>(null);
  const savingRef = useRef(false);
  const keyRef = useRef<(event: KeyboardEvent) => void>(() => undefined);
  const settingsOpener = useRef<HTMLElement | null>(null);
  const boardEditOpener = useRef<{ kind: 'table'; index: number } | { kind: 'element'; el: HTMLElement } | null>(null);
  const skipAutoFocus = useRef(false);

  const layout = layoutFor(setup.tableSize);
  const namer = useMemo(() => namerFor(layout.names), [layout]);
  const heroSeat = setup.heroSeat;
  const play = useMemo(() => (entry ? playOf(entry) : null), [entry]);
  const state = play?.state ?? null;
  const phase = entry && state ? phaseOf(entry, state) : null;
  const legal = state && phase === 'betting' ? legalActions(state) : null;
  const due = state ? cardsDue(state) : null;
  const settlement = entry && state && (phase === 'showdown' || phase === 'ended') ? settlementOf(entry, state) : null;
  const finished = phase === 'ended' || phase === 'showdown' || phase === 'stopped';
  const resolved = phase === 'stopped' || phase === 'ended' || (settlement?.resolved ?? false);

  let mode: Mode;
  if (savedId) mode = 'saved';
  else if (!entry || !play) mode = 'setup';
  else if (cardEdit !== null) mode = 'cardedit';
  else if (boardEdit !== null) mode = 'boardedit';
  else if (addFor !== null) mode = 'addcards';
  else if (phase === 'betting') mode = 'action';
  else if (phase === 'board') mode = 'board';
  else if (phase === 'runout') mode = 'runout';
  else mode = resolved ? 'done' : 'show';
  const picking = PICKER_MODES.includes(mode);

  const meta = { id: 'draft', title: '', notes: '', tags: [] as string[], now: new Date().toISOString() };
  const draft = entry && finished ? draftHand({ ...entry, setup: { ...setup, playedOn: date } }, meta) : null;
  const net = draft ? heroNet(draft) : null;
  const winners = useMemo(() => {
    if (!draft || phase === 'stopped') return [];
    const results = computeResults(draft);
    return results?.resolved ? [...new Set(results.pots.flatMap((pot) => pot.winners ?? []))] : [];
    // The draft is rebuilt each render; its content only changes with the entry and the date.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry, phase, date]);

  /** Which hero card is being picked: the one tapped on the felt, else the first empty one. */
  const slot = cardEdit ?? (setup.heroCards[0] === null ? 0 : setup.heroCards[1] === null ? 1 : null);

  /** Cards that cannot be picked: the hero's (but the one being changed), the board (but the one being changed), the shown hands. */
  const used = useMemo(() => {
    const cards = new Set<string>();
    const replaced = mode === 'setup' || mode === 'cardedit' ? slot : null;
    setup.heroCards.forEach((card, i) => card && i !== replaced && cards.add(card));
    const replacedBoard = mode === 'boardedit' ? boardEdit : null;
    state?.board.forEach((card, i) => i !== replacedBoard && cards.add(card));
    pending.forEach((card) => cards.add(card));
    entry?.shown.forEach((shown) => shown.cards?.forEach((card) => cards.add(card)));
    return cards;
  }, [mode, slot, boardEdit, setup.heroCards, state, pending, entry]);

  const closeBoardEdit = useCallback((restoreFocus = true) => {
    const opener = boardEditOpener.current;
    boardEditOpener.current = null;
    setBoardEdit(null);
    setRank(null);
    if (!restoreFocus || !opener) return;
    skipAutoFocus.current = true;
    window.requestAnimationFrame(() => {
      if (opener.kind === 'table') table.current?.focusBoardCard(opener.index);
      else opener.el.focus();
    });
  }, []);

  const openHeroCardEdit = (index: number) => {
    if (savedId) return;
    boardEditOpener.current = null;
    setBoardEdit(null);
    setAddFor(null);
    setPending([]);
    setRank(null);
    setCardEdit(index);
  };

  const openBoardEditFromTable = (index: number) => {
    if (savedId || !entry || !state || index >= state.board.length) return;
    boardEditOpener.current = { kind: 'table', index };
    setCardEdit(null);
    setAddFor(null);
    setPending([]);
    setSwapNotice(null);
    setProblem(null);
    setBoardEdit(index);
  };

  const openBoardEditFromLog = (index: number, opener: HTMLElement) => {
    if (savedId || !entry || !state || index >= state.board.length) return;
    boardEditOpener.current = { kind: 'element', el: opener };
    setCardEdit(null);
    setAddFor(null);
    setPending([]);
    setSwapNotice(null);
    setProblem(null);
    setBoardEdit(index);
  };

  /* ---------- Changing the hand ---------- */
  const commit = useCallback(
    (next: { setup?: EntrySetup; entry?: Entry | null }, motion: TableMotion, focus: string | null = null) => {
      setHistory((now) => [...now, { setup, entry }]);
      if (next.setup) setSetup(next.setup);
      if (next.entry !== undefined) setEntry(next.entry);
      motionRef.current = motion;
      focusRef.current = focus;
      setProblem(null);
      setAmount(NO_AMOUNT);
      setPending([]);
      setCardEdit(null);
      setBoardEdit(null);
      setSwapNotice(null);
      boardEditOpener.current = null;
      setAddFor(null);
      setRank(null);
      setKeypad(false);
    },
    [setup, entry],
  );

  const apply = useCallback(
    (result: EntryResult, motion: TableMotion, focus: string | null) => {
      if (result.ok) commit({ entry: result.entry }, motion, focus);
      else setProblem(result.reason);
    },
    [commit],
  );

  /** A new setup. The hand starts the moment the seat and both cards are in. */
  const changeSetup = (next: EntrySetup, motion: TableMotion, focus: string | null) => {
    if (!entry && setupReady(next)) {
      const remembered = { ...prefs, ...prefsFrom(next, prefs.lastPresets) };
      saveHandPrefs(remembered);
      setPrefs(remembered);
      return commit({ setup: next, entry: newEntry(next) }, motion, focus);
    }
    commit({ setup: next, ...(entry ? { entry: { ...entry, setup: next } } : {}) }, motion, focus);
  };

  const pickSeat = (seat: number) => {
    if (mode === 'setup') changeSetup({ ...setup, heroSeat: seat }, { motion: 'none' }, setup.heroCards.includes(null) ? '.hb-cell[tabindex="0"]' : '[data-act="main"]');
    else if (mode === 'action') skipTo(seat);
  };

  const pickCard = (card: string) => {
    if (used.has(card)) return;
    if (mode === 'setup' || mode === 'cardedit') {
      if (slot === null) return;
      const cards: [string | null, string | null] = [setup.heroCards[0], setup.heroCards[1]];
      cards[slot] = card;
      const next = { ...setup, heroCards: cards };
      return changeSetup(next, { motion: 'entry' }, entry || setupReady(next) ? '[data-act="main"]' : null);
    }
    if (mode === 'boardedit' && boardEdit !== null && entry) {
      const swapped = replaceBoardCard(entry, boardEdit, card);
      if (!swapped.ok) return setProblem(swapped.reason);
      if (!swapped.changed) return closeBoardEdit(true);
      const actionCount = entry.steps.filter((step) => step.kind === 'action').length;
      const stayed = actionCount === 1 ? 'Your 1 action stays.' : `Your ${actionCount} actions stay.`;
      const extra = swapped.invalidatedWinners ? ' Pick the winner again.' : '';
      const text = `${STREET_WORD[swapped.street]} changed from ${cardLabel(swapped.previousCard)} to ${cardLabel(card)}. ${stayed}${extra}`;
      commit({ entry: swapped.entry }, { motion: 'entry' }, swapped.invalidatedWinners ? '[data-win]' : '[data-act="main"]');
      setSwapNotice({ text, canUndo: true, historyLength: history.length + 1 });
      return;
    }
    if (mode === 'addcards' && addFor !== null && entry) {
      const next = [...pending, card];
      if (next.length < 2) {
        motionRef.current = { motion: 'none' };
        return setPending(next);
      }
      setAddFor(null);
      return commit({ entry: setShown(entry, addFor, { cards: [next[0], next[1]] }) }, { motion: 'entry' }, '[data-win]');
    }
    if ((mode === 'board' || mode === 'runout') && due && entry) {
      const next = [...pending, card];
      if (next.length < due.count) {
        motionRef.current = { motion: 'entry' };
        return setPending(next);
      }
      apply(deal(entry, next), { motion: 'entry' }, null);
    }
  };

  const spotOf = (): SizeSpot | null => {
    const range = legal?.aggressive;
    if (!legal || !range || !state || !play) return null;
    const onStreet = play.steps.filter((step) => step.kind === 'action' && step.street === state.street);
    const raises = onStreet.filter((step) => step.kind === 'action' && step.action.act === 'raise').length;
    const firstRaise = onStreet.findIndex((step) => step.kind === 'action' && step.action.act === 'raise');
    const limpers = (firstRaise < 0 ? onStreet : onStreet.slice(0, firstRaise)).filter((step) => step.kind === 'action' && step.action.act === 'call').length;
    return {
      kind: range.kind,
      street: state.street,
      unit: setup.unit,
      minTo: range.minTo,
      maxTo: range.maxTo,
      currentBet: state.currentBet,
      pot: potTotal(state),
      toCall: Math.max(0, state.currentBet - state.bets[legal.seat]),
      bigBlind: state.bigBlind,
      limpers: state.street === 'preflop' ? limpers : 0,
      raises,
    };
  };
  const spot = mode === 'action' ? spotOf() : null;
  const presets: Preset[] = spot ? presetsFor(spot) : [];
  const situation = spot ? situationOf(spot) : null;
  const lastKey = situation ? (prefs.lastPresets[situation] ?? DEFAULT_PRESETS[situation]) : null;
  const verb = spot?.kind === 'bet' ? 'Bet' : 'Raise to';
  const typed = spot && amount.text.trim() !== '' ? checkTyped(spot, amount.text, amount.unit) : null;

  const doAct = (kind: ActionKind) => {
    if (!legal || !entry || !legal.actions.includes(kind)) return;
    apply(
      act(entry, { seat: legal.seat, act: kind, ...(kind === 'call' && legal.callIsAllIn ? { allIn: true as const } : {}) }),
      { motion: 'entry', last: { act: kind, seat: legal.seat } },
      '[data-act="main"]',
    );
  };
  const doMain = () => doAct(legal?.actions.includes('check') ? 'check' : 'call');

  const recordTo = (to: number, allIn: boolean, key: string | null) => {
    if (!legal || !entry || !spot) return;
    if (key && situation) {
      const next = { ...prefs, lastPresets: { ...prefs.lastPresets, [situation]: key } };
      setPrefs(next);
      saveHandPrefs(next);
    }
    apply(act(entry, { seat: legal.seat, act: spot.kind, to: fromHundredths(to), ...(allIn ? { allIn: true as const } : {}) }), { motion: 'entry', last: { act: spot.kind, seat: legal.seat } }, '[data-act="main"]');
  };
  const recordPreset = (preset: Preset) => recordTo(preset.to, preset.allIn, preset.key);
  const recordTyped = () => {
    if (typed?.ok) recordTo(typed.to, typed.allIn, null);
  };
  const recordAllIn = () => spot && recordTo(spot.maxTo, true, null);

  const skipChips: SkipChip[] =
    mode === 'action' && state
      ? state.pending
          .slice(1)
          .filter((seat) => skipToSeat(state, seat).ok)
          .map((seat) => ({ seat, text: `${namer.short(seat)}${seat === heroSeat ? ' (you)' : ''}` }))
      : [];

  function skipTo(seat: number) {
    if (!entry || mode !== 'action') return;
    apply(skip(entry, seat), { motion: 'entry', skip: true }, '[data-act="main"]');
  }
  const foldToHero = () => {
    if (heroSeat !== null && skipChips.some((chip) => chip.seat === heroSeat)) skipTo(heroSeat);
  };

  const stopHere = () => entry && !finished && commit({ entry: { ...entry, stoppedEarly: true } }, { motion: 'entry' }, '[data-save]');

  const undo = useCallback(() => {
    if (savedId) return;
    if (keypad) return setKeypad(false);
    if (pending.length > 0) {
      motionRef.current = { motion: 'undo' };
      return setPending(pending.slice(0, -1));
    }
    if (addFor !== null) return setAddFor(null);
    if (boardEdit !== null) return closeBoardEdit(true);
    if (cardEdit !== null) return setCardEdit(null);
    const previous = history[history.length - 1];
    if (!previous) return;
    setHistory(history.slice(0, -1));
    setSetup(previous.setup);
    setEntry(previous.entry);
    setSwapNotice(null);
    setProblem(null);
    setAmount(NO_AMOUNT);
    setRank(null);
    motionRef.current = { motion: 'undo' };
    focusRef.current = previous.entry ? '[data-act="main"]' : null;
  }, [savedId, keypad, pending, addFor, boardEdit, cardEdit, closeBoardEdit, history]);

  const putSwapBack = () => {
    if (savedId) return;
    const res = revertLatestBoardSwap({ setup, entry }, history, swapNotice);
    setKeypad(false);
    setPending([]);
    setAddFor(null);
    setCardEdit(null);
    setBoardEdit(null);
    boardEditOpener.current = null;
    setProblem(null);
    setAmount(NO_AMOUNT);
    setRank(null);
    if (res.reverted) {
      setHistory([...res.history]);
      setSetup(res.setup);
      setEntry(res.entry);
      motionRef.current = { motion: 'undo' };
      focusRef.current = res.entry ? '[data-act="main"]' : null;
    }
    setSwapNotice(res.notice);
  };

  const save = async (details: SaveDetails) => {
    // Enter and Ctrl+S reach here while the button is disabled; a second call would save a copy.
    if (!entry || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setSaveError(null);
    const built = buildHand({ ...entry, setup: { ...setup, playedOn: date } }, { ...meta, id: newHandId(), ...details, now: new Date().toISOString() });
    if (!built.ok) {
      savingRef.current = false;
      setSaving(false);
      return setSaveError(`This hand could not be saved: ${built.reason}.`);
    }
    try {
      const saved = await handStore().save(built.hand);
      if (saved.ok) {
        focusRef.current = '[data-replay]';
        setSavedId(saved.hand.id);
      } else setSaveError(`This hand could not be saved: ${saved.reason}.`);
    } catch {
      setSaveError('The browser would not save this hand. Check that it is allowed to keep site data.');
    }
    savingRef.current = false;
    setSaving(false);
  };

  const again = () => {
    setEntry(null);
    setHistory([]);
    setSavedId(null);
    setSetup({ ...setup, heroSeat: null, heroCards: [null, null], playedOn: todayText() });
    setDate(todayText());
    motionRef.current = { motion: 'none' };
    focusRef.current = 'seat';
  };

  const applySettings = (next: EntrySetup) => {
    setSettings(false);
    const remembered = { ...prefs, ...prefsFrom(next, prefs.lastPresets) };
    saveHandPrefs(remembered);
    setPrefs(remembered);
    setDate(next.playedOn);
    if (next.tableSize !== setup.tableSize) return commit({ setup: { ...next, heroSeat: null }, entry: null }, { motion: 'none' });
    if (entry && entry.steps.length === 0 && setupReady(next)) return commit({ setup: next, entry: newEntry(next) }, { motion: 'none' }, '[data-act="main"]');
    commit({ setup: next, ...(entry ? { entry: { ...entry, setup: next } } : {}) }, { motion: 'none' });
  };

  /* ---------- Amount ---------- */
  const setUnit = (unit: AmountUnit) => {
    if (!spot) return;
    const now = amount.text.trim() !== '' ? checkTyped(spot, amount.text, amount.unit) : null;
    const text = now?.ok ? (unit === 'pct' ? String(percentOfPot(spot, now.to)) : formatHundredths(now.to)) : amount.text;
    setAmount({ text, unit });
  };
  const keyAmount = (key: string) => {
    setAmount((now) => {
      if (key === 'del') return { ...now, text: now.text.slice(0, -1) };
      if (key === '.' && now.text.includes('.')) return now;
      return { ...now, text: now.text + key };
    });
  };
  const allInToField = () => {
    if (!spot) return;
    setAmount({ text: formatHundredths(spot.maxTo), unit: 'bb' });
    focusRef.current = phone ? null : '[data-amt]';
  };

  /* ---------- Keyboard ---------- */
  keyRef.current = (event: KeyboardEvent) => {
    if (event.defaultPrevented) return;
    const key = event.key;
    const low = key.toLowerCase();
    const target = event.target as HTMLElement | null;
    if ((event.ctrlKey || event.metaKey) && low === 'z') {
      if (!isTextEntry(event.target) && !settings) {
        event.preventDefault();
        undo();
      }
      return;
    }
    if ((event.ctrlKey || event.metaKey) && low === 's') {
      if (mode === 'done' || mode === 'action' || mode === 'board') {
        event.preventDefault();
        if (mode === 'done') saveRef.current?.();
        else stopHere();
      }
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey || settings) return;
    if (keypad) {
      if (/^[0-9.]$/.test(key)) {
        event.preventDefault();
        keyAmount(key);
      } else if (key === 'Backspace') {
        event.preventDefault();
        keyAmount('del');
      } else if (key === 'Enter' && !target?.closest('button')) {
        event.preventDefault();
        recordTyped();
      }
      return;
    }
    if (isTextEntry(event.target)) return;
    if (key === 'Escape') {
      if (boardEdit !== null) {
        event.preventDefault();
        closeBoardEdit(true);
        return;
      }
      if (cardEdit !== null || addFor !== null || rank || amount.text) {
        setCardEdit(null);
        setAddFor(null);
        setPending([]);
        setRank(null);
        setAmount(NO_AMOUNT);
      }
      return;
    }
    if (key === 'Backspace' && !savedId) {
      event.preventDefault();
      return undo();
    }
    if (picking) {
      if (rank === '1' && key === '0') {
        event.preventDefault();
        return setRank('T');
      }
      const rankKey = key === '1' ? '1' : cardFromKeys(low, 's') ? low.toUpperCase() : null;
      if (rankKey && key.length === 1) {
        event.preventDefault();
        return setRank(rankKey);
      }
      if (rank && rank !== '1' && 'shdc'.includes(low) && key.length === 1) {
        event.preventDefault();
        setRank(null);
        const card = cardFromKeys(rank, low);
        if (card) pickCard(card);
      }
      return;
    }
    if (mode === 'done' && key === 'Enter' && !target?.closest('button, a, summary')) {
      event.preventDefault();
      return saveRef.current?.();
    }
    if (mode !== 'action' || !legal) return;
    const map: Record<string, ActionKind> = { f: 'fold', x: 'check', c: 'call' };
    if (map[low]) {
      if (legal.actions.includes(map[low])) {
        event.preventDefault();
        doAct(map[low]);
      }
      return;
    }
    if (low === 'h') {
      event.preventDefault();
      return foldToHero();
    }
    if (!spot) return;
    if (low === 'b' || low === 'r') {
      event.preventDefault();
      if (phone) return setKeypad(true);
      const row = document.querySelector('[data-testid="presets"]');
      (row?.querySelector<HTMLElement>(`[data-preset="${lastKey}"]:not(:disabled)`) ?? row?.querySelector<HTMLElement>('button:not(:disabled)'))?.focus();
      return;
    }
    if (/^[0-9.]$/.test(key)) {
      event.preventDefault();
      setAmount({ text: key, unit: amount.unit });
      if (phone) return setKeypad(true);
      focusRef.current = '[data-amt]';
      return;
    }
    if (low === 'a') {
      event.preventDefault();
      allInToField();
      if (phone) setKeypad(true);
    }
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => keyRef.current(event);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  /* ---------- Focus: after every action it goes to the next thing to do ---------- */
  useEffect(() => {
    const wanted = focusRef.current;
    focusRef.current = null;
    if (skipAutoFocus.current) {
      skipAutoFocus.current = false;
      lastMode.current = mode;
      return;
    }
    const first = lastMode.current === null;
    const ae = document.activeElement;
    const inDialog = ae instanceof HTMLElement && ae.closest('[role="dialog"]');
    const lost = !ae || ae === document.body || !visible(ae) || (ae as HTMLButtonElement).disabled;
    const defaults: Record<Mode, string | null> = {
      action: '[data-act="main"]',
      board: '.hb-cell[tabindex="0"]',
      runout: '.hb-cell[tabindex="0"]',
      cardedit: '.hb-cell[tabindex="0"]',
      boardedit: '.hb-cell[tabindex="0"]',
      addcards: '.hb-cell[tabindex="0"]',
      setup: heroSeat !== null ? '.hb-cell[tabindex="0"]' : 'seat',
      show: '[data-win]',
      done: '[data-save]',
      saved: '[data-replay]',
    };
    const reach = (selector: string | null): HTMLElement | 'seat' | null => {
      if (selector === 'seat') return 'seat';
      const el = selector ? document.querySelector<HTMLElement>(selector) : null;
      return visible(el) && !(el as HTMLButtonElement).disabled ? el : null;
    };
    // The control an action asked for may not exist in the next view (the call that ends the hand
    // leaves no Call button), so the view's own first control is the fallback.
    let target = first ? 'seat' : reach(wanted);
    if (!target && !first && !inDialog && (lost || lastMode.current !== mode)) target = reach(defaults[mode]);
    lastMode.current = mode;
    if (target === 'seat') table.current?.focusSeat();
    else target?.focus();
  });

  /* ---------- What the table and the panel show ---------- */
  const shownState = state ?? idleState(setup);
  const heroCardsNow: (string | null)[] = [setup.heroCards[0], setup.heroCards[1]];
  const faces = useMemo(() => {
    const result: Record<number, readonly string[]> = {};
    if (finished && phase !== 'stopped' && phase !== 'ended') entry?.shown.forEach((shown) => shown.cards && (result[shown.seat] = shown.cards));
    return result;
  }, [entry, finished, phase]);
  const tappable = new Set<number>();
  if (mode === 'setup') shownState.seats.forEach((seat) => tappable.add(seat));
  else if (mode === 'action') skipChips.forEach((chip) => tappable.add(chip.seat));
  const model = tableModel({
    state: shownState,
    unit: setup.unit,
    names: layout.names,
    hero: heroSeat,
    started: entry !== null,
    acting: mode === 'action' && state ? state.toAct : null,
    tappable,
    pressed: mode === 'setup' ? (seat) => seat === heroSeat : undefined,
    heroCards: heroCardsNow,
    heroShow: true,
    heroActive: mode === 'setup' || mode === 'cardedit' ? slot : null,
    heroTap: !savedId && mode !== 'show',
    boardTotal: state && (mode === 'board' || mode === 'runout') && due ? state.board.length + due.count : state?.board.length ?? 0,
    extraBoard: mode === 'board' || mode === 'runout' ? pending : [],
    boardTap: !savedId && Boolean(entry) && (state?.board.length ?? 0) > 0,
    boardActive: mode === 'boardedit' ? boardEdit : null,
    faces,
    winners,
    ariaFor: mode === 'setup' ? (seat, plain) => `${plain.split(',')[0]}${seat === heroSeat ? ', your seat' : ''}. Choose as your seat` : undefined,
  });

  const log: LogItem[] = play
    ? play.steps.map((step, index) => {
        if (step.kind === 'board') {
          const startIndex = step.street === 'flop' ? 0 : step.street === 'turn' ? 3 : 4;
          return {
            step: index,
            street: step.street,
            text: `${STREET_WORD[step.street]} ${cardsLabel(step.cards)}`,
            long: `${STREET_WORD[step.street]}: ${cardsLabel(step.cards)}`,
            board: { cards: step.cards, startIndex },
          };
        }
        return {
          step: index,
          street: step.street,
          text: actionLine(play.states[index], step.action, namer, true, setup.unit),
          long: actionLine(play.states[index], step.action, namer, false, setup.unit),
        };
      })
    : [];
  const lastStep = play?.steps[play.steps.length - 1];
  const lastLine = play && lastStep?.kind === 'action' ? `${actionLine(play.states[play.steps.length - 1], lastStep.action, namer, false, setup.unit)}. ` : '';
  const toActName = legal ? `${namer.long(legal.seat)}${legal.seat === heroSeat ? ' (you)' : ''}` : '';
  const live = mode === 'action' && legal ? `${lastLine}${namer.long(legal.seat)} to act.` : mode === 'board' && due ? `${lastLine}Pick the ${due.street}.` : lastLine.trim();

  const streetNow = state ? (state.phase === 'board' && due ? due.street : state.street) : 'preflop';
  const barTitle = mode === 'setup' ? 'New hand' : mode === 'saved' ? 'Saved' : mode === 'show' ? 'Showdown' : mode === 'done' ? 'Hand complete' : STREET_WORD[streetNow];

  const pickHead = (): string => {
    if (mode === 'setup') {
      const count = setup.heroCards.filter(Boolean).length;
      if (heroSeat === null) return count === 0 ? 'Tap your seat and pick your two cards' : count === 1 ? 'Tap your seat. One card to go' : 'Tap your seat';
      return count === 0 ? `${longName(layout.names[heroSeat])}: pick your two cards` : 'One card to go';
    }
    if (mode === 'cardedit') return `Your card ${(cardEdit ?? 0) + 1}: pick another`;
    if (mode === 'boardedit' && boardEdit !== null && state) {
      const cur = state.board[boardEdit];
      const info = boardSlotInfo(boardEdit);
      return cur && info ? `Replace ${cardLabel(cur)} on the ${info.street}` : 'Replace board card';
    }
    if (mode === 'addcards' && addFor !== null) return `${namer.long(addFor)}: pick two cards`;
    if (mode === 'runout') return 'Pick the rest of the board, or leave it';
    if (due) {
      const left = due.count - pending.length;
      if (due.street === 'flop') return pending.length === 0 ? 'Flop: pick 3 cards' : `Flop: ${left} to go`;
      return `${STREET_WORD[due.street]}: pick a card`;
    }
    return '';
  };
  const who: string[] | string = (() => {
    if (mode === 'action' && legal) return [`${toActName} to act`, `${formatAmount(legal.stack, setup.unit, 'short')} behind`];
    if (mode === 'show') return 'Showdown';
    if (mode === 'done') return phase === 'stopped' ? 'Hand stopped here' : 'Hand complete';
    if (mode === 'saved') return 'Saved';
    return pickHead();
  })();

  const view = mode === 'action' ? 'action' : picking ? 'pick' : 'end';
  const previousView = useRef(view);
  const mid = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (previousView.current !== view && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      mid.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: 'linear' });
    }
    previousView.current = view;
  }, [view]);

  const contenders = state && heroSeat !== null ? liveSeats(state).filter((seat) => seat !== heroSeat) : [];
  const canUndo = !savedId && (history.length > 0 || pending.length > 0 || addFor !== null || cardEdit !== null || boardEdit !== null);
  const canStop = Boolean(entry) && (mode === 'action' || mode === 'board') && !finished;
  const toolButtons = (
    <>
      <button type="button" className="hb-tbtn focus-ring" data-stop disabled={!canStop} onClick={stopHere}>
        Stop here
      </button>
      <button type="button" className="hb-tbtn focus-ring" data-undo aria-keyshortcuts="Control+Z Backspace" disabled={!canUndo} onClick={undo}>
        <Undo2 aria-hidden="true" strokeWidth={1.6} />
        Undo
        <kbd aria-hidden="true">Ctrl Z</kbd>
      </button>
      <button
        type="button"
        className="hb-tbtn hb-tbtn-icon focus-ring"
        aria-label="Hand settings"
        disabled={mode === 'saved'}
        onClick={(event) => {
          settingsOpener.current = event.currentTarget;
          setSettings(true);
        }}
      >
        <SlidersHorizontal aria-hidden="true" strokeWidth={1.6} />
      </button>
    </>
  );

  const closeSettings = () => {
    setSettings(false);
    window.requestAnimationFrame(() => settingsOpener.current?.focus());
  };

  const seatStacks = layout.order.map((seat) => stackOf(setup, seat));
  const minStack = Math.min(...seatStacks);
  const maxStack = Math.max(...seatStacks);
  const stackSummary =
    minStack === maxStack
      ? moneyText(toHundredths(minStack), setup.unit)
      : `stacks ${formatAmount(toHundredths(minStack), setup.unit, 'short')} to ${moneyText(toHundredths(maxStack), setup.unit)}`;
  const summary = `${setup.tableSize} players · ${stackSummary} · blinds ${formatAmount(toHundredths(setup.smallBlind), setup.unit, 'short')} / ${formatAmount(toHundredths(setup.bigBlind), setup.unit, 'short')}`;
  const hintText = rank ? `${rank === '1' ? '1, now 0 for a ten' : rank === 'T' ? '10' : rank} typed. Now the suit: s, h, d or c` : 'Type q s for Q♠';
  const cardLabelText = mode === 'setup' || mode === 'cardedit' ? 'Your cards' : mode === 'boardedit' ? 'Pick the right card' : mode === 'addcards' ? 'Opponent cards' : due?.count === 3 ? 'Flop cards' : 'Board card';
  const currentPickerCard = mode === 'boardedit' && boardEdit !== null && state ? (state.board[boardEdit] ?? null) : null;

  const logEl = <ActionLog items={log} animateNew follow="end" onEditBoard={!savedId && entry ? openBoardEditFromLog : undefined} />;

  return (
    <main className="page hand-page hb-page" data-mode={mode} data-view={view}>
      {phone && (
        <header className="hb-bar">
          <a className="hb-back focus-ring" href={routeHref('/hands')} aria-label="Back to your hands">
            <ArrowLeft aria-hidden="true" strokeWidth={1.6} />
          </a>
          <p className="hb-bar-t" data-testid="bar-title">
            {barTitle}
          </p>
          {mode !== 'saved' && <span className="hb-bar-r">{toolButtons}</span>}
        </header>
      )}
      <div className="hb-grid">
        <div className="hb-tablecol">
          <h1 className="sr-only">New hand</h1>
          <div className="hb-tablewrap">
            <HandTable
              model={model}
              motionRef={motionRef}
              onSeat={pickSeat}
              onHeroCard={openHeroCardEdit}
              onBoardCard={openBoardEditFromTable}
              label="The table"
              onReady={(handle) => (table.current = handle)}
            />
          </div>
          <p className="sr-only" aria-live="polite" data-testid="says">
            {live}
          </p>
        </div>
        <div className="hb-panelcell">
          <aside className="hb-panel" aria-label="Enter the hand">
            <div className="hb-head">
              <p className="hb-who" data-testid="who">
                {Array.isArray(who) ? (
                  <>
                    <span className="hb-w1">{who[0]}</span>
                    <span className="sr-only"> · </span>
                    <span className="hb-w2">{who[1]}</span>
                  </>
                ) : (
                  who
                )}
              </p>
              {!phone && mode !== 'saved' && <span className="hb-tools">{toolButtons}</span>}
            </div>
            <div className="hb-mid" ref={mid}>
              {mode === 'action' && legal && (
                <ActionPanel
                  phone={phone}
                  canFold={legal.actions.includes('fold')}
                  main={(legal.actions.includes('check') ? 'check' : 'call') as MainAction}
                  mainText={legal.actions.includes('check') ? 'Check' : `Call ${formatAmount(legal.callAmount, setup.unit, 'short')}${legal.callIsAllIn ? ' all-in' : ''}`}
                  caption={verb}
                  canRaise={spot !== null}
                  presets={presets}
                  lastKey={lastKey}
                  amountText={amount.text}
                  unit={amount.unit}
                  displayUnit={setup.unit}
                  confirmText={typed?.ok ? (typed.allIn ? `All-in for ${moneyText(typed.to, setup.unit)}` : `${verb} ${moneyText(typed.to, setup.unit)}`) : verb}
                  confirmOk={Boolean(typed?.ok)}
                  line={typed && !typed.ok ? typed.message : (problem ?? (spot ? `Other amount: ${spot.kind === 'bet' ? 'bet' : 'raise to'} ${moneyText(spot.minTo, setup.unit)} to ${moneyText(spot.maxTo, setup.unit)}` : ''))}
                  lineIsError={Boolean((typed && !typed.ok) || problem)}
                  allInText={spot ? formatAmount(spot.maxTo, setup.unit, 'short') : ''}
                  chips={skipChips}
                  onFold={() => doAct('fold')}
                  onMain={doMain}
                  onPreset={recordPreset}
                  onAmountText={(text) => setAmount((now) => ({ ...now, text }))}
                  onUnit={setUnit}
                  onAllInField={allInToField}
                  onAllInNow={recordAllIn}
                  onConfirm={recordTyped}
                  onOther={() => setKeypad(true)}
                  onClearAmount={() => setAmount(NO_AMOUNT)}
                  onSkip={skipTo}
                />
              )}
              <div className="hb-view hb-pick" data-view="pick" hidden={!picking}>
                <CardPicker label={cardLabelText} used={used} current={currentPickerCard} onPick={pickCard} />
                <p className="hb-gkey">
                  {mode === 'boardedit' ? 'Cards already in the hand are grayed out. Your actions stay as they are.' : hintText}
                </p>
                <div className="hb-pkfoot">
                  {mode === 'setup' && (
                    <div className="hb-sumline">
                      <span>{summary}</span>
                      <button
                        type="button"
                        className="hb-text focus-ring"
                        onClick={(event) => {
                          settingsOpener.current = event.currentTarget;
                          setSettings(true);
                        }}
                      >
                        Change<span className="sr-only"> settings</span>
                      </button>
                    </div>
                  )}
                  {mode === 'runout' && entry && (
                    <button type="button" className="hb-btn btn-quiet focus-ring" onClick={() => commit({ entry: { ...entry, boardLeft: true } }, { motion: 'entry' })}>
                      Leave it
                    </button>
                  )}
                  {(mode === 'cardedit' || mode === 'boardedit' || mode === 'addcards') && (
                    <button
                      type="button"
                      className="hb-btn btn-quiet focus-ring"
                      onClick={() => {
                        if (mode === 'boardedit') return closeBoardEdit(true);
                        setCardEdit(null);
                        setAddFor(null);
                        setPending([]);
                      }}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
              {swapNotice && mode !== 'boardedit' && mode !== 'saved' && (!swapNotice.canUndo || swapNotice.historyLength === history.length) && (
                <p className="hb-swap-msg" role="status" data-testid="swap-status">
                  <span>{swapNotice.text}</span>
                  {swapNotice.canUndo && (
                    <button type="button" className="hb-text hb-swap-undo focus-ring" onClick={putSwapBack}>
                      Put it back
                    </button>
                  )}
                </p>
              )}
              {mode === 'show' && entry && heroSeat !== null && (
                <ShowdownPanel
                  entry={entry}
                  displayUnit={setup.unit}
                  heroSeat={heroSeat}
                  contenders={contenders}
                  settlement={settlement}
                  namer={namer}
                  onAddCards={(seat) => {
                    boardEditOpener.current = null;
                    setBoardEdit(null);
                    setCardEdit(null);
                    setPending([]);
                    setRank(null);
                    setAddFor(seat);
                  }}
                  onMuck={(seat) => commit({ entry: setShown(entry, seat, 'muck') }, { motion: 'entry' }, '[data-win]')}
                  onClear={(seat) => commit({ entry: setShown(entry, seat, null) }, { motion: 'entry' }, '[data-win]')}
                  onWinner={(pot, seats) => commit({ entry: setWinners(entry, pot, seats) }, { motion: 'entry' }, '[data-save]')}
                />
              )}
              {mode === 'done' && draft && (
                <DonePanel
                  result={phase === 'stopped' ? 'This hand ends early.' : resultLine(net, false, setup.unit)}
                  placeholder={madeTitle(draft)}
                  playedOn={date}
                  onPlayedOn={setDate}
                  onSave={save}
                  register={(fn) => (saveRef.current = fn)}
                  saving={saving}
                  error={saveError}
                />
              )}
              {mode === 'saved' && (
                <div className="hb-view hb-end" data-view="end">
                  <h2 className="hb-done" id="hb-saved-h">
                    Hand saved
                  </h2>
                  <p className="hb-line">{resultLine(net, phase === 'stopped', setup.unit)}</p>
                  <div className="hb-saved-links">
                    <button type="button" className="hb-btn btn-metal focus-ring" data-replay onClick={() => savedId && navigate('/hands', { param: savedId })}>
                      Replay this hand
                    </button>
                    <a className="hb-btn btn-quiet focus-ring" href={routeHref('/hands')}>
                      Your hands
                    </a>
                    <button type="button" className="hb-btn btn-quiet focus-ring" onClick={again}>
                      Record another
                    </button>
                  </div>
                </div>
              )}
              {problem && mode !== 'action' && (
                <p className="hb-err is-bad" role="alert">
                  {problem}
                </p>
              )}
            </div>
            {!phone && <div className="hb-logbox">{logEl}</div>}
          </aside>
        </div>
        {phone && <div className="hb-strip">{logEl}</div>}
      </div>
      {keypad && spot && (
        <AmountSheet
          text={amount.text}
          unit={amount.unit}
          displayUnit={setup.unit}
          confirmText={typed?.ok ? (typed.allIn ? `All-in for ${moneyText(typed.to, setup.unit)}` : `${verb} ${moneyText(typed.to, setup.unit)}`) : verb}
          confirmOk={Boolean(typed?.ok)}
          hint={typed && !typed.ok ? typed.message : `Min ${moneyText(spot.minTo, setup.unit)}`}
          onKey={keyAmount}
          onUnit={setUnit}
          onConfirm={recordTyped}
          onClose={() => {
            setKeypad(false);
            window.requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-other]')?.focus());
          }}
        />
      )}
      {settings && <SettingsSheet setup={setup} locked={Boolean(entry && entry.steps.length > 0)} onApply={applySettings} onClose={closeSettings} />}
    </main>
  );
}
