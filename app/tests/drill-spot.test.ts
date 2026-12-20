import type { PreflopDataset } from '@schema/preflop.types';
import type { VsRaiseDataset, VsRaiseStatusFile } from '@schema/vs-raise.types';
import { describe, expect, it } from 'vitest';
import open6 from '../src/data/preflop/cash-6max-100bb.json';
import open9 from '../src/data/preflop/cash-9max-100bb.json';
import vsData from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.json';
import vsStatus from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.status.json';
import { canDrillChart, drillSpotFor, mostPlayedOf, spotTotals, type DrillSpot } from '../src/lib/drill-spot';
import { createVsRaiseLibrary, getVsRaiseChart } from '../src/lib/vs-raise';

const library = createVsRaiseLibrary(vsData as unknown as VsRaiseDataset, vsStatus as unknown as VsRaiseStatusFile);
const openCharts = [...(open6 as unknown as PreflopDataset).charts, ...(open9 as unknown as PreflopDataset).charts];

function vsSpot(rest: string): DrillSpot {
  const chart = getVsRaiseChart(library, `cash-100bb-6max-${rest}-2.5`);
  if (!chart) throw new Error(`no chart ${rest}`);
  const spot = drillSpotFor({ kind: 'vs-raise', chart });
  if (!spot) throw new Error(`no drill ${rest}`);
  return spot;
}

function openSpot(id: string): DrillSpot {
  const chart = openCharts.find((candidate) => candidate.id === id);
  if (!chart) throw new Error(`no chart ${id}`);
  const spot = drillSpotFor({ kind: 'open', chart });
  if (!spot) throw new Error(`no drill ${id}`);
  return spot;
}

describe('every chart the app ships can be drilled', () => {
  it('has a drill for each opening chart, six and nine players', () => {
    expect(openCharts.length).toBe(23);
    for (const chart of openCharts) {
      const spot = drillSpotFor({ kind: 'open', chart });
      expect(spot, chart.id).not.toBeNull();
      expect(canDrillChart({ kind: 'open', chart }), chart.id).toBe(true);
      expect(Object.keys(spot!.hands), chart.id).toHaveLength(169);
      expect(spot!.options.map((option) => option.action), chart.id).toEqual(['fold', 'raise']);
      expect(spot!.table.pot, chart.id).toBeCloseTo(1.5 + 0, 5);
    }
  });

  it('has a drill for each ready facing-a-raise chart', () => {
    expect(library.charts.length).toBeGreaterThan(20);
    for (const chart of library.charts) {
      const spot = drillSpotFor({ kind: 'vs-raise', chart });
      expect(spot, chart.id).not.toBeNull();
      expect(canDrillChart({ kind: 'vs-raise', chart }), chart.id).toBe(true);
      expect(spot!.options.map((option) => option.action), chart.id).toEqual(chart.actions);
      // The table adds up to the pot the chart states.
      expect(spot!.table.pot, chart.id).toBeCloseTo(chart.sizes.potBb, 5);
      expect(spot!.table.seats.filter((seat) => seat.state === 'hero'), chart.id).toHaveLength(1);
      expect(spot!.table.seats.find((seat) => seat.state === 'hero')?.seat, chart.id).toBe(chart.heroSeat);
      expect(spot!.strip.at(-1), chart.id).toMatchObject({ seat: chart.heroSeat, tone: 'you' });
    }
  });
});

describe('the spots of the four-bet kinds', () => {
  const dataset = vsData as unknown as VsRaiseDataset;
  const ofKind = (situation: string) => dataset.charts.filter((c) => c.situation === situation);

  it('add up to the pot the chart states, on every chart of the data held or not, for all five kinds', () => {
    for (const chart of dataset.charts) {
      const spot = drillSpotFor({ kind: 'vs-raise', chart });
      if (!spot) continue;
      expect(spot.table.pot, chart.id).toBeCloseTo(chart.sizes.potBb, 5);
      expect(spot.table.seats.filter((seat) => seat.state === 'hero'), chart.id).toHaveLength(1);
      expect(spot.options.map((o) => o.action), chart.id).toEqual(chart.actions);
    }
    expect(ofKind('facing-4bet').length).toBeGreaterThan(0);
    expect(ofKind('facing-5bet-allin').length).toBeGreaterThan(0);
  });

  it('say what the three-bettor and the opener are facing in the chart sizes', () => {
    const four = ofKind('facing-4bet').find((c) => drillSpotFor({ kind: 'vs-raise', chart: c }))!;
    const fourSpot = drillSpotFor({ kind: 'vs-raise', chart: four })!;
    expect(fourSpot.title).toContain('facing a four-bet from');
    expect(fourSpot.options.map((o) => o.name)).toEqual(['Fold', 'Call', 'All-in']);
    expect(fourSpot.options.find((o) => o.action === 'call')!.size).toBe(`Put in ${four.sizes.toCallBb}bb more`);
    const five = ofKind('facing-5bet-allin').find((c) => drillSpotFor({ kind: 'vs-raise', chart: c }))!;
    const fiveSpot = drillSpotFor({ kind: 'vs-raise', chart: five })!;
    expect(fiveSpot.options.map((o) => o.name)).toEqual(['Fold', 'Call']);
    expect(fiveSpot.table.seats.find((s) => s.seat === five.villainSeat)!.put).toBe(100);
    expect(fiveSpot.table.seats.find((s) => s.seat === five.heroSeat)!.put).toBe(five.sizes.fourBetToBb);
  });

  it('carry the review note of a marked chart, and none otherwise', () => {
    const chart = ofKind('facing-4bet').find((c) => drillSpotFor({ kind: 'vs-raise', chart: c }))!;
    expect(drillSpotFor({ kind: 'vs-raise', chart })!.reviewNote).toBeUndefined();
    expect(drillSpotFor({ kind: 'vs-raise', chart }, 'In review. Marked.')!.reviewNote).toBe('In review. Marked.');
    expect(drillSpotFor({ kind: 'vs-raise', chart })!.inReview).toBe(true);
  });
});

describe('the spot of an opening chart', () => {
  it('shows a six-player cutoff first to act with nothing in front of it', () => {
    const spot = openSpot('cash-100bb-6max-CO-open-2.5');
    expect(spot.title).toBe('Cutoff, first to act');
    expect(spot.facts).toEqual(['Six players', '100bb deep', 'Raise to 2.5bb']);
    expect(spot.strip.map((step) => `${step.seat} ${step.text}`)).toEqual(['UTG fold', 'HJ fold', 'CO your turn']);
    expect(spot.options).toEqual([
      { action: 'fold', name: 'Fold', size: 'Give up the hand', key: 'F' },
      { action: 'raise', name: 'Raise', size: 'Raise to 2.5bb', key: 'R' },
    ]);
    const bySeat = Object.fromEntries(spot.table.seats.map((seat) => [seat.seat, seat]));
    expect(bySeat.UTG).toMatchObject({ state: 'folded', said: 'Fold', stack: 100 });
    expect(bySeat.SB).toMatchObject({ state: 'waiting', put: 0.5, stack: 99.5, chips: 'blind' });
    expect(bySeat.BB).toMatchObject({ put: 1, stack: 99, chips: 'blind' });
    expect(bySeat.BTN.dealer).toBe(true);
  });

  it('takes the raise size and the fold wording from the chart, for the small blind too', () => {
    const spot = openSpot('cash-100bb-6max-SB-open-2.5');
    expect(spot.options[1].size).toBe('Raise to 3bb');
    expect(spot.options[0].size).toBe('Give up the 0.5bb');
    expect(spot.table.seats.find((seat) => seat.state === 'hero')?.put).toBe(0.5);
  });

  it('draws a nine-player table with nine seats and every earlier seat folded', () => {
    const spot = openSpot('cash-100bb-9max-lj-open');
    expect(spot.table.seats).toHaveLength(9);
    expect(spot.facts[0]).toBe('Nine players');
    expect(spot.strip.map((step) => step.seat)).toEqual(['UTG', 'UTG+1', 'UTG+2', 'LJ']);
  });

  it('values a raise by the chart gap and a fold at zero', () => {
    const spot = openSpot('cash-100bb-6max-CO-open-2.5');
    expect(spot.hasEv).toBe(true);
    expect(spot.hands.AA.ev?.fold).toBe(0);
    expect(spot.hands.AA.ev?.raise).toBeGreaterThan(0);
    expect(spot.hands['72o'].ev?.raise).toBeLessThan(0);
  });

  it('takes the close marks from the chart', () => {
    const spot = openSpot('cash-100bb-6max-UTG-open-2.5');
    expect(Object.values(spot.hands).filter((hand) => hand.close)).toHaveLength(29);
  });

  it('reports the chart totals', () => {
    const totals = spotTotals(openSpot('cash-100bb-6max-CO-open-2.5'));
    expect((totals.raise ?? 0) + (totals.fold ?? 0)).toBeCloseTo(100, 5);
    expect(totals.raise).toBeGreaterThan(20);
  });
});

describe('the spot of a facing-a-raise chart', () => {
  it('builds the big blind against a button raise from the chart sizes', () => {
    const spot = vsSpot('BB-vs-BTN-facing-open');
    expect(spot.title).toBe('Big blind facing a raise from the button');
    expect(spot.facts).toEqual(['Six players', '100bb deep', 'Raise to 2.5bb', '1.5bb to call']);
    expect(spot.strip.map((step) => `${step.seat} ${step.text}`)).toEqual([
      'UTG fold',
      'HJ fold',
      'CO fold',
      'BTN raise 2.5bb',
      'SB fold',
      'BB your turn',
    ]);
    expect(spot.situationLine).toBe('Pot 4bb, 1.5bb to call');
    expect(spot.options.map((option) => [option.name, option.size, option.key])).toEqual([
      ['Fold', 'Give up the 1bb', 'F'],
      ['Call', 'Put in 1.5bb more', 'C'],
      ['Three-bet', expect.stringMatching(/^Raise to [\d.]+bb$/), 'R'],
      ['All-in', expect.stringMatching(/^All-in for 100bb$/), 'A'],
    ]);
    const bySeat = Object.fromEntries(spot.table.seats.map((seat) => [seat.seat, seat]));
    expect(bySeat.BTN).toMatchObject({ state: 'villain', put: 2.5, stack: 97.5, said: 'Raise 2.5bb', chips: 'bet' });
    expect(bySeat.SB).toMatchObject({ state: 'folded', put: 0.5, said: 'Fold' });
    expect(bySeat.BB).toMatchObject({ state: 'hero', put: 1, said: 'Your turn' });
  });

  it('names a re-raise and an all-in in order, with the hero in the right place', () => {
    const threeBet = vsSpot('UTG-vs-HJ-facing-3bet');
    expect(threeBet.strip.map((step) => `${step.seat} ${step.text}`)).toEqual([
      'UTG raise 2.5bb',
      'HJ re-raise 7.5bb',
      'CO fold',
      'BTN fold',
      'SB fold',
      'BB fold',
      'UTG your turn',
    ]);
    expect(threeBet.options.find((option) => option.action === 'raise')?.name).toBe('Four-bet');
    expect(threeBet.facts).toContain('5bb to call');
  });

  it('keeps only hands in the hero range', () => {
    const spot = vsSpot('UTG-vs-HJ-facing-3bet');
    const count = Object.keys(spot.hands).length;
    expect(count).toBeGreaterThan(10);
    expect(count).toBeLessThan(169);
    expect(spot.hands['72o']).toBeUndefined();
    expect(spot.inReview).toBe(true);
  });

  it('always has a most played action', () => {
    const spot = vsSpot('BB-vs-BTN-facing-open');
    for (const hand of Object.values(spot.hands)) {
      expect(spot.options.map((option) => option.action)).toContain(mostPlayedOf(hand));
    }
  });
});
