import { describe, expect, it } from 'vitest';
import { checkAmount, checkTyped, DEFAULT_PRESETS, parseAmount, parsePercentOfPot, percentOfPot, presetsFor, situationOf, type SizeSpot } from '../../src/lib/hand-builder/presets';

const base: SizeSpot = { kind: 'raise', street: 'preflop', minTo: 200, maxTo: 10000, currentBet: 100, pot: 150, toCall: 100, bigBlind: 100, limpers: 0, raises: 0 };
const tos = (spot: SizeSpot) => presetsFor(spot).map((p) => p.to / 100);
const labels = (spot: SizeSpot) => presetsFor(spot).map((p) => p.label);

describe('size presets', () => {
  it('first raise before the flop: 2, 2.5, 3 and 4 big blinds', () => {
    expect(situationOf(base)).toBe('open');
    expect(labels(base)).toEqual(['2', '2.5', '3', '4']);
    expect(tos(base)).toEqual([2, 2.5, 3, 4]);
  });

  it('adds one big blind per limper to every preset', () => {
    expect(tos({ ...base, limpers: 2 })).toEqual([4, 4.5, 5, 6]);
    expect(presetsFor({ ...base, limpers: 1 })[1].name).toBe('Raise to 2.5 plus 1 for the limper, 3.5 big blinds');
  });

  it('three-bet: 3x, 3.5x, 4x and 5x the bet faced', () => {
    const spot = { ...base, currentBet: 250, minTo: 400, raises: 1, pot: 400 };
    expect(situationOf(spot)).toBe('three-bet');
    expect(labels(spot)).toEqual(['3x', '3.5x', '4x', '5x']);
    expect(tos(spot)).toEqual([7.5, 8.8, 10, 12.5]);
  });

  it('four-bet and more: 2.2x, 2.5x and all-in', () => {
    const spot = { ...base, currentBet: 750, minTo: 1250, raises: 2, pot: 1100, maxTo: 10000 };
    expect(situationOf(spot)).toBe('four-bet');
    expect(labels(spot)).toEqual(['2.2x', '2.5x', 'All-in']);
    expect(tos(spot)).toEqual([16.5, 18.8, 100]);
  });

  it('bet after the flop: shares of the pot, rounded to a tenth', () => {
    const spot: SizeSpot = { ...base, kind: 'bet', street: 'flop', currentBet: 0, toCall: 0, minTo: 100, pot: 550 };
    expect(labels(spot)).toEqual(['25%', '33%', '50%', '75%', '100%', '150%']);
    expect(tos(spot)).toEqual([1.4, 1.8, 2.8, 4.1, 5.5, 8.3]);
  });

  it('75% of a 9.1 pot is 6.8', () => {
    const spot: SizeSpot = { ...base, kind: 'bet', street: 'river', currentBet: 0, toCall: 0, minTo: 100, pot: 910 };
    expect(presetsFor(spot).find((p) => p.key === 'b75')?.to).toBe(680);
  });

  it('raise after the flop: 2.5x, 3x, 4x and all-in', () => {
    const spot: SizeSpot = { ...base, street: 'flop', currentBet: 200, minTo: 400, pot: 800, raises: 0 };
    expect(situationOf(spot)).toBe('raise');
    expect(labels(spot)).toEqual(['2.5x', '3x', '4x', 'All-in']);
    expect(tos(spot)).toEqual([5, 6, 8, 100]);
  });

  it('never goes under the minimum or over the stack, and drops repeats', () => {
    const short: SizeSpot = { ...base, kind: 'bet', street: 'flop', currentBet: 0, toCall: 0, minTo: 100, maxTo: 300, pot: 550 };
    const result = presetsFor(short);
    expect(result.every((p) => p.to >= 100 && p.to <= 300)).toBe(true);
    expect(new Set(result.map((p) => p.to)).size).toBe(result.length);
    expect(result[result.length - 1].allIn).toBe(true);
  });

  it('counts the opening sizes in straddles when there is one', () => {
    const straddled: SizeSpot = { ...base, currentBet: 200, toCall: 200, minTo: 400, pot: 350 };
    expect(tos(straddled)).toEqual([4, 5, 6, 8]);
    expect(presetsFor(straddled).every((p) => p.to >= straddled.minTo)).toBe(true);
    expect(presetsFor(straddled)[1].name).toBe('2.5 times the straddle, 5 big blinds');
    expect(tos({ ...straddled, limpers: 1, pot: 550 })).toEqual([6, 7, 8, 10]);
  });

  it('keeps the preset order fixed', () => {
    expect(presetsFor(base).map((p) => p.key)).toEqual(['p2', 'p2.5', 'p3', 'p4']);
  });
});

describe('typed amounts', () => {
  it('reads decimals with a point or a comma, at most two places', () => {
    expect(parseAmount('2.5')).toBe(250);
    expect(parseAmount(' 7,25 ')).toBe(725);
    expect(parseAmount('2.555')).toBeNull();
    expect(parseAmount('0')).toBeNull();
    expect(parseAmount('-3')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
    expect(parseAmount('1e3')).toBeNull();
    expect(parseAmount('')).toBeNull();
  });

  it('facing a raise to 2.5 the smallest re-raise is to 4', () => {
    const spot = { ...base, minTo: 400, currentBet: 250, raises: 1 };
    expect(checkAmount(spot, 300)).toEqual({ ok: false, message: 'The smallest raise here is to 4 BB.' });
    expect(checkAmount(spot, 400)).toEqual({ ok: true, to: 400, allIn: false });
  });

  it('turns an amount at or over the stack into an all-in', () => {
    expect(checkAmount(base, 99999)).toEqual({ ok: true, to: 10000, allIn: true });
    expect(checkAmount(base, 10000)).toEqual({ ok: true, to: 10000, allIn: true });
  });

  it('asks for a number when there is none', () => {
    expect(checkAmount(base, null).ok).toBe(false);
  });
});

describe('typed amounts', () => {
  it('reads big blinds as typed and checks them against the spot', () => {
    expect(checkTyped(base, '12', 'bb')).toMatchObject({ ok: true });
    expect(checkTyped(base, '1', 'bb')).toMatchObject({ ok: false, message: 'The smallest raise here is to 2 BB.' });
    expect(checkTyped(base, 'abc', 'bb')).toMatchObject({ ok: false });
  });

  it('reads a share of the pot', () => {
    const bet: SizeSpot = { ...base, kind: 'bet', street: 'flop', currentBet: 0, toCall: 0, minTo: 100, pot: 550 };
    expect(parsePercentOfPot('50', { pot: 550, currentBet: 0, toCall: 0 })).toBe(280);
    expect(checkTyped(bet, '50', 'pct')).toMatchObject({ ok: true });
    expect(checkTyped(bet, 'x', 'pct')).toMatchObject({ ok: false });
  });

  it('reads a share of the pot facing a bet as a pot-sized raise after calling', () => {
    // A bet of 2 into 5.5: the pot is 7.5 with the bet, 9.5 once called, so pot is a raise to 11.5.
    const facing: SizeSpot = { ...base, street: 'flop', currentBet: 200, toCall: 200, minTo: 400, pot: 750 };
    expect(parsePercentOfPot('100', facing)).toBe(1150);
    expect(parsePercentOfPot('50', facing)).toBe(680);
    expect(percentOfPot(facing, 1150)).toBe(100);
    // The big blind facing a raise to 3 (pot 4.5) calls 2 more, so pot is a raise to 3 + 6.5.
    const blind: SizeSpot = { ...base, currentBet: 300, toCall: 200, minTo: 500, pot: 450, raises: 1 };
    expect(parsePercentOfPot('100', blind)).toBe(950);
  });

  it('clamps a share of the pot to the minimum raise and to all-in', () => {
    const facing: SizeSpot = { ...base, street: 'flop', currentBet: 200, toCall: 200, minTo: 400, maxTo: 1000, pot: 750 };
    expect(checkTyped(facing, '10', 'pct')).toMatchObject({ ok: false, message: 'The smallest raise here is to 4 BB.' });
    expect(checkTyped(facing, '100', 'pct')).toEqual({ ok: true, to: 1000, allIn: true });
  });

  it('an unopened pot open is a pot-sized raise: 3.5 under the gun', () => {
    expect(parsePercentOfPot('100', base)).toBe(350);
  });

  it('outlines the common size in each spot', () => {
    expect(DEFAULT_PRESETS.open).toBe('p2.5');
    expect(DEFAULT_PRESETS.bet).toBe('b33');
  });
});
