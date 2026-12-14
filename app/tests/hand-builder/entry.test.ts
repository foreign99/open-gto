import { describe, expect, it } from 'vitest';
import {
  act,
  buildHand,
  convertSetupUnit,
  draftHand,
  handSetupOf,
  heroNet,
  newEntry,
  newSetup,
  parsePositiveAmount,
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
  validateStackValue,
} from '../../src/lib/hand-builder/entry';
import { madeTitle, summarise } from '../../src/lib/hand-builder/describe';
import { potTotal, validateHand } from '../../src/lib/hands';
import { HAND_A, HAND_B, play, setupAt, type Move } from './helpers';

const meta = { id: 'hand1', title: '', notes: '', tags: [] as string[], now: '2026-12-09T20:00:00.000Z' };

describe('entering a hand through the engine', () => {
  it('hand A reaches the showdown with the plan pot', () => {
    const entry = play(setupAt(6, ['Ah', 'Kd']), HAND_A);
    const run = playOf(entry);
    expect(run?.state.phase).toBe('showdown');
    expect(potTotal(run!.state)).toBe(2270);
    expect(phaseOf(entry, run!.state)).toBe('showdown');
  });

  it('hand A needs the winner, and then saves as complete with the hero down 11.1', () => {
    const entry = play(setupAt(6, ['Ah', 'Kd']), HAND_A);
    const state = playOf(entry)!.state;
    expect(settlementOf(entry, state)?.resolved).toBe(false);
    expect(buildHand(entry, meta).ok && draftHand(entry, meta)?.status).toBe('draft');

    const won = setWinners(entry, 0, [2]);
    const built = buildHand(won, meta);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.hand.status).toBe('complete');
    expect(heroNet(built.hand)).toBe(-1110);
    expect(validateHand(built.hand).ok).toBe(true);
  });

  it('hand B ends on a fold and the hero wins 9', () => {
    const entry = play(setupAt(6, ['As', 'Qs']), HAND_B);
    const run = playOf(entry)!;
    expect(run.state.phase).toBe('ended');
    expect(potTotal(run.state)).toBe(1650);
    const built = buildHand(entry, meta);
    expect(built.ok && built.hand.status).toBe('complete');
    expect(built.ok && heroNet(built.hand)).toBe(900);
  });

  it('works out the winner from the cards when the opponent shows', () => {
    const shown = setShown(play(setupAt(6, ['Ah', 'Kd']), HAND_A), 2, { cards: ['Qd', 'Jd'] });
    const state = playOf(shown)!.state;
    const settlement = settlementOf(shown, state);
    expect(settlement?.resolved).toBe(true);
    expect(settlement?.pots[0].derived).toEqual([2]);
  });

  it('forgets a named winner when the cards change who wins', () => {
    const named = setWinners(play(setupAt(6, ['Ah', 'Kd']), HAND_A), 0, [6]);
    const shown = setShown(named, 2, { cards: ['Qd', 'Jd'] });
    expect(shown.winners).toEqual([]);
  });

  it('a mucked opponent cannot win', () => {
    const mucked = setShown(play(setupAt(6, ['Ah', 'Kd']), HAND_A), 2, 'muck');
    const settlement = settlementOf(mucked, playOf(mucked)!.state);
    expect(settlement?.pots[0].derived).toEqual([6]);
    expect(buildHand(mucked, meta).ok).toBe(true);
  });

  it('refuses an illegal action with the engine reason and keeps the entry', () => {
    const entry = newEntry(setupAt(6, ['Ah', 'Kd']));
    const bad = act(entry, { seat: 3, act: 'raise', to: 1.5 });
    expect(bad.ok).toBe(false);
    const wrongSeat = act(entry, { seat: 4, act: 'fold' });
    expect(wrongSeat.ok).toBe(false);
  });

  it('skip folds the seats in between and refuses a seat that already acted', () => {
    const entry = newEntry(setupAt(6, ['Ah', 'Kd']));
    const skipped = skip(entry, 5);
    expect(skipped.ok && skipped.entry.steps).toHaveLength(2);
    expect(skip(entry, 3).ok).toBe(false);
  });

  it('a hand left early is saved as ends-early without winners', () => {
    const entry = { ...play(setupAt(6, ['Ah', 'Kd']), HAND_A.slice(0, 3)), stoppedEarly: true };
    const built = buildHand(entry, meta);
    expect(built.ok && built.hand.status).toBe('ends-early');
    expect(built.ok && built.hand.showdown).toEqual({ shown: [], winners: [] });
  });

  it('writes the straddle, ante and stakes label into the record', () => {
    const entry = newEntry(setupAt(6, ['Ah', 'Kd'], { straddle: { amount: 2 }, ante: { type: 'every', amount: 0.25 }, stakesLabel: '1/2 live' }));
    const hand = draftHand(entry, meta)!;
    expect(hand.game).toMatchObject({ straddle: { amount: 2 }, ante: { type: 'every', amount: 0.25 }, stakesLabel: '1/2 live', unit: 'bb' });
    expect(validateHand(hand).ok).toBe(true);
  });

  it('a straddle is the bet faced before the flop, so opening sizes count from it', () => {
    const state = playOf(newEntry(setupAt(6, ['Ah', 'Kd'], { straddle: { amount: 2 } })))!.state;
    expect(state.currentBet).toBe(200);
    expect(state.bigBlind).toBe(100);
  });

  it('is ready only with a seat and both cards', () => {
    expect(setupReady(newSetup())).toBe(false);
    expect(setupReady({ ...newSetup(), heroSeat: 3, heroCards: ['Ah', null] })).toBe(false);
    expect(setupReady({ ...newSetup(), heroSeat: 3, heroCards: ['Ah', 'Kd'] })).toBe(true);
  });

  it('gives a nine-player table nine seats with the button last', () => {
    const setup = handSetupOf(setupAt(9, ['Ah', 'Kd'], { tableSize: 9 }));
    expect(setup.seats).toHaveLength(9);
    expect(setup.button).toBe(9);
  });
});

describe('titles and summaries', () => {
  it('makes the title from the cards and the seats at the flop', () => {
    const entry = setWinners(play(setupAt(6, ['Ah', 'Kd']), HAND_A), 0, [2]);
    const hand = buildHand(entry, meta);
    if (!hand.ok) throw new Error(hand.reason);
    expect(madeTitle(hand.hand)).toBe('Button against big blind · single raised pot');
    const summary = summarise(hand.hand);
    expect(summary).toMatchObject({ resultText: 'Lost 11.1 BB', seatLine: 'Button against big blind', pot: 'Single raised', reached: 'Showdown', flopPlayers: 'Two', board: ['Qs', '7d', '2c', '5h', '2d'] });
  });

  it('uses the player title when there is one', () => {
    const built = buildHand(play(setupAt(6, ['As', 'Qs']), HAND_B), { ...meta, title: 'My three-bet' });
    if (!built.ok) throw new Error(built.reason);
    expect(summarise(built.hand)).toMatchObject({ title: 'My three-bet', hasOwnTitle: true, resultText: 'Won 9 BB', seatLine: 'Button against cutoff', pot: 'Three-bet', reached: 'Flop' });
  });

  it('does not call a walk a limped pot', () => {
    const folds = [3, 4, 5, 6, 1].map((seat) => ({ seat, act: 'fold' as const }));
    const built = buildHand(play(setupAt(2, ['7h', '2d']), folds), meta);
    if (!built.ok) throw new Error(built.reason);
    expect(summarise(built.hand)).toMatchObject({ pot: 'Unopened', title: 'Big blind' });
  });

  it('names four-bet and five-bet pots for what they are', () => {
    const raises = [
      { skip: 5 },
      { seat: 5, act: 'raise' as const, to: 2.5 },
      { seat: 6, act: 'raise' as const, to: 7.5 },
      { seat: 1, act: 'fold' as const },
      { seat: 2, act: 'fold' as const },
      { seat: 5, act: 'raise' as const, to: 20 },
    ];
    const titleAfter = (moves: Move[]) => {
      const built = buildHand({ ...play(setupAt(6, ['Ah', 'Ad']), moves), stoppedEarly: true }, meta);
      if (!built.ok) throw new Error(built.reason);
      return summarise(built.hand);
    };
    expect(titleAfter([...raises, { seat: 6, act: 'call' }])).toMatchObject({ pot: 'Four-bet or more', title: 'Button against cutoff · four-bet pot' });
    expect(titleAfter([...raises, { seat: 6, act: 'raise', to: 50 }, { seat: 5, act: 'call' }])).toMatchObject({ pot: 'Four-bet or more', title: 'Button against cutoff · five-bet pot' });
  });

  it('calls a pot limped only when someone limped', () => {
    const moves = [{ skip: 6 }, { seat: 6, act: 'call' as const }, { seat: 1, act: 'fold' as const }, { seat: 2, act: 'check' as const }];
    const entry = { ...play(setupAt(6, ['9h', '8h']), moves), stoppedEarly: true };
    const built = buildHand(entry, meta);
    if (!built.ok) throw new Error(built.reason);
    expect(summarise(built.hand)).toMatchObject({ pot: 'Limped', title: 'Button against big blind · limped pot' });
  });
});

describe('an all-in before the flop', () => {
  const shove = play(setupAt(6, ['Ah', 'Ad']), [
    { skip: 6 },
    { seat: 6, act: 'raise', to: 100, allIn: true },
    { seat: 1, act: 'fold' },
    { seat: 2, act: 'call', allIn: true },
  ]);

  it('asks for the board with nobody left to bet, and may leave it empty', () => {
    const state = playOf(shove)!.state;
    expect(state.runout).toBe(true);
    expect(phaseOf(shove, state)).toBe('runout');
    expect(phaseOf({ ...shove, boardLeft: true }, state)).toBe('showdown');
  });

  it('saves with an unfinished board once the winner is named, and counts the dead small blind', () => {
    const left = setWinners({ ...shove, boardLeft: true }, 0, [6]);
    const built = buildHand(left, meta);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.hand.status).toBe('complete');
    expect(built.hand.streets.some((street) => street.cards)).toBe(false);
    expect(heroNet(built.hand)).toBe(10050);
  });

  it('works out the winner when the board is dealt and the opponent shows', () => {
    const dealt = play(setupAt(6, ['Ah', 'Ad']), [
      { skip: 6 },
      { seat: 6, act: 'raise', to: 100, allIn: true },
      { seat: 1, act: 'fold' },
      { seat: 2, act: 'call', allIn: true },
      { deal: ['2c', '7d', '9h'] },
      { deal: ['Jc'] },
      { deal: ['3s'] },
    ]);
    const shown = setShown(dealt, 2, { cards: ['Kc', 'Kd'] });
    const settlement = settlementOf(shown, playOf(shown)!.state);
    expect(settlement?.resolved).toBe(true);
    expect(settlement?.pots[0].derived).toEqual([6]);
    expect(buildHand(shown, meta).ok).toBe(true);
  });
});

describe('per-seat stacks and units', () => {
  it('passes per-seat stacks and dollar currency into the engine', () => {
    const setup = setupAt(6, ['Ah', 'Kd'], {
      unit: 'usd',
      smallBlind: 1,
      bigBlind: 2,
      stack: 200,
      stacks: { 1: 88, 2: 310, 3: 240, 4: 200, 5: 515, 6: 200 },
    });
    const handSetup = handSetupOf(setup);
    expect(handSetup.game.unit).toBe('chips');
    expect(handSetup.game.currency).toBe('USD');
    expect(handSetup.seats.find((s) => s.seat === 5)?.stack).toBe(515);
    expect(handSetup.seats.find((s) => s.seat === 1)?.stack).toBe(88);

    const state = playOf(newEntry(setup))!.state;
    expect(state.stacks[1]).toBe(8700);
    expect(state.stacks[2]).toBe(30800);
    expect(state.stacks[5]).toBe(51500);
    expect(stackOf(setup, 3)).toBe(240);
  });

  it('converts per-seat stacks, blinds, ante, and straddle through the big blind', () => {
    const start = {
      ...newSetup('2026-12-09'),
      unit: 'usd' as const,
      smallBlind: 1,
      bigBlind: 2,
      stack: 200,
      stacks: { 3: 240, 5: 515, 6: 200 },
      ante: { type: 'bb' as const, amount: 2 },
      straddle: { amount: 4 },
    };
    const inBB = convertSetupUnit(start, 'bb');
    expect(inBB.unit).toBe('bb');
    expect(inBB.smallBlind).toBe(0.5);
    expect(inBB.bigBlind).toBe(1);
    expect(inBB.stacks).toEqual({ 3: 120, 5: 257.5, 6: 100 });
    expect(inBB.ante.amount).toBe(1);
    expect(inBB.straddle).toEqual({ amount: 2 });

    const inChips = convertSetupUnit(inBB, 'chips');
    expect(inChips.smallBlind).toBe(100);
    expect(inChips.bigBlind).toBe(200);
    expect(inChips.stacks).toEqual({ 3: 24000, 5: 51500, 6: 20000 });
  });

  it('enforces stack bounds, decimal commas, and two-decimal precision', () => {
    expect(parsePositiveAmount('99,5')).toBe(99.5);
    expect(parsePositiveAmount('0,5')).toBe(0.5);
    expect(parsePositiveAmount('20,000')).toBe(20000);
    expect(parsePositiveAmount('1,250.5')).toBe(1250.5);
    expect(parsePositiveAmount('1,250.50')).toBe(1250.5);
    expect(parsePositiveAmount('1,2,3')).toBeNull();
    expect(validateStackValue(parsePositiveAmount('0'), 1).ok).toBe(false);
    expect(validateStackValue(parsePositiveAmount('-5'), 1).ok).toBe(false);
    expect(validateStackValue(parsePositiveAmount('12.345'), 1).ok).toBe(false);
    expect(validateStackValue(parsePositiveAmount('1000001'), 1).ok).toBe(false);
    expect(validateStackValue(parsePositiveAmount('430.25'), 2)).toEqual({ ok: true, value: 430.25 });
  });
});

describe('replacing a board card in place', () => {
  it('swaps a flop card without losing any later actions', () => {
    const entry = play(setupAt(6, ['Ah', 'Kd']), HAND_A);
    const beforeActions = entry.steps.filter((s) => s.kind === 'action');
    const swapped = replaceBoardCard(entry, 0, 'Jc');
    expect(swapped.ok).toBe(true);
    if (!swapped.ok) return;
    expect(swapped.changed).toBe(true);
    expect(swapped.street).toBe('flop');
    expect(swapped.previousCard).toBe('Qs');
    expect(swapped.entry.steps.filter((s) => s.kind === 'action')).toEqual(beforeActions);
    expect(playOf(swapped.entry)?.state.board).toEqual(['Jc', '7d', '2c', '5h', '2d']);
  });

  it('rejects a card already used by hero, the board, or a shown opponent hand', () => {
    const entry = setShown(play(setupAt(6, ['Ah', 'Kd']), HAND_A), 2, { cards: ['Qd', 'Jd'] });
    expect(replaceBoardCard(entry, 0, 'Ah').ok).toBe(false);
    expect(replaceBoardCard(entry, 0, '7d').ok).toBe(false);
    expect(replaceBoardCard(entry, 0, 'Qd').ok).toBe(false);
  });

  it('recomputes derived showdown winners when the new board flips who wins', () => {
    // On Qs 7d 2c 5h 2d, BB (Qd Jd) beats Hero (Ah Kd). Swapping Qs -> As makes Hero win with top pair Aces.
    const shown = setShown(play(setupAt(6, ['Ah', 'Kd']), HAND_A), 2, { cards: ['Qd', 'Jd'] });
    expect(settlementOf(shown, playOf(shown)!.state)?.pots[0].derived).toEqual([2]);

    const swapped = replaceBoardCard(shown, 0, 'As');
    expect(swapped.ok).toBe(true);
    if (!swapped.ok) return;
    expect(swapped.invalidatedWinners).toBe(false);
    expect(settlementOf(swapped.entry, playOf(swapped.entry)!.state)?.pots[0].derived).toEqual([6]);
  });

  it('clears manually entered showdown winners so the user confirms them on the new board', () => {
    const named = setWinners(play(setupAt(6, ['Ah', 'Kd']), HAND_A), 0, [2]);
    expect(settlementOf(named, playOf(named)!.state)?.resolved).toBe(true);

    const swapped = replaceBoardCard(named, 0, 'As');
    expect(swapped.ok).toBe(true);
    if (!swapped.ok) return;
    expect(swapped.invalidatedWinners).toBe(true);
    expect(swapped.entry.winners).toEqual([]);
    expect(settlementOf(swapped.entry, playOf(swapped.entry)!.state)?.resolved).toBe(false);
  });

  it('reverts a river swap at showdown directly and clears the notice once another step is committed', () => {
    const setup = setupAt(6, ['Ah', 'Kd']);
    const before = play(setup, HAND_A);
    expect(playOf(before)?.state.board[4]).toBe('2d');

    const swapped = replaceBoardCard(before, 4, '9s');
    expect(swapped.ok).toBe(true);
    if (!swapped.ok) return;
    expect(playOf(swapped.entry)?.state.board[4]).toBe('9s');

    const history = [{ setup, entry: before }];
    const notice = { text: 'River changed from 2♦ to 9♠.', canUndo: true, historyLength: history.length };

    // Reverting directly restores 2d and shows "Put back." even if a UI picker (such as Add cards) was open.
    const reverted = revertLatestBoardSwap({ setup, entry: swapped.entry }, history, notice);
    expect(reverted.reverted).toBe(true);
    expect(reverted.notice).toEqual({ text: 'Put back.', canUndo: false });
    expect(reverted.history).toHaveLength(0);
    expect(playOf(reverted.entry!)?.state.board[4]).toBe('2d');

    // If another step is committed after the swap, the swap is no longer the latest step.
    const afterShown = setShown(swapped.entry, 2, { cards: ['Qd', 'Jd'] });
    const laterHistory = [...history, { setup, entry: swapped.entry }];
    const stale = revertLatestBoardSwap({ setup, entry: afterShown }, laterHistory, notice);
    expect(stale.reverted).toBe(false);
    expect(stale.notice).toBeNull();
    expect(playOf(stale.entry!)?.state.board[4]).toBe('9s');
  });
});
