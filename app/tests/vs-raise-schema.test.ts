import { validatePreflopDataset } from '@schema/validate-preflop';
import {
  expectedVsRaiseId,
  recomputeTotals,
  validateVsRaiseDataset,
  validateVsRaiseRelease,
  validateVsRaiseStatus,
} from '@schema/validate-vs-raise';
import type { VsRaiseDataset, VsRaiseStatusFile } from '@schema/vs-raise.types';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import data from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.json';
import statusFile from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.status.json';

const dataset = data as unknown as VsRaiseDataset;
const status = statusFile as unknown as VsRaiseStatusFile;

function copy(): VsRaiseDataset {
  return structuredClone(dataset);
}

function chartOf(d: VsRaiseDataset, id: string) {
  return d.charts.find((chart) => chart.id === id)!;
}

const BTN_VS_CO = 'cash-100bb-6max-BTN-vs-CO-facing-open-2.5';
const UTG_VS_HJ_3BET = 'cash-100bb-6max-UTG-vs-HJ-facing-3bet-2.5';
const UTG_VS_BB_ALLIN = 'cash-100bb-6max-BB-vs-UTG-facing-4bet-allin-2.5';

function messages(result: { errors: { message: string }[] }): string {
  return result.errors.map((e) => e.message).join('\n');
}

describe('the committed facing-a-raise charts', () => {
  it('pass the validator', () => {
    const result = validateVsRaiseDataset(dataset);
    expect(messages(result)).toBe('');
    expect(result.valid).toBe(true);
  });

  it('hold 15 facing-open, 15 facing-3bet and 15 facing-the-all-in charts, with the big blind against the small blind facing an open', () => {
    const count = (situation: string) => dataset.charts.filter((c) => c.situation === situation).length;
    expect([count('facing-open'), count('facing-3bet'), count('facing-4bet-allin')]).toEqual([15, 15, 15]);
    expect(dataset.charts.some((c) => c.id === 'cash-100bb-6max-BB-vs-SB-facing-open-2.5')).toBe(true);
  });

  it('keep the solver provenance: engine commit, table version, iterations and the export file hash', () => {
    const p = dataset.source.provenance;
    expect(p.engineCommit).toBe('4786016a398435fd95387a4f1e915150a3d5f680');
    expect(p.dampedTable.version).toBe('damped-r09-aa6f7510c12e');
    expect(p.iterations).toBe(3000);
    expect(p.exportFile).toEqual({
      name: 'cash-6max-100bb-vs-raise-2.5.json',
      sha256: 'cfe48e06d9638fbed726260e67fc16e44cc2d0a8694d6e7bbc79239b3b46c49a',
      exportVersion: 'v1-vs-raise-refined-1',
    });
  });

  it('show the four-bet as an all-in, never as a small four-bet', () => {
    for (const chart of dataset.charts.filter((c) => c.situation !== 'facing-open')) {
      if (chart.situation === 'facing-3bet') expect(chart.allinLabel).toBe('All-in 100bb');
      else expect(chart.sizes.fourBetIsAllin).toBe(true);
    }
  });

  it('have ids built from their own fields', () => {
    for (const chart of dataset.charts) expect(chart.id).toBe(expectedVsRaiseId(chart));
  });

  it('list totals that match the cells', () => {
    const chart = chartOf(dataset, UTG_VS_HJ_3BET);
    const got = recomputeTotals(chart);
    expect(got.totals.allin).toBeCloseTo(chart.totals.allin!, 1);
    expect(got.stored).toBe(chart.heroRange.classesStored);
  });
});

describe('the validator refuses broken charts', () => {
  it('a cell whose shares do not sum to 100', () => {
    const d = copy();
    chartOf(d, BTN_VS_CO).hands['55'].call = 50;
    expect(messages(validateVsRaiseDataset(d))).toMatch(/55 shares sum to/);
  });

  it('a chart with a missing cell', () => {
    const d = copy();
    delete (chartOf(d, BTN_VS_CO).hands as Record<string, unknown>)['72o'];
    expect(messages(validateVsRaiseDataset(d))).toMatch(/need the 169 hand classes \(missing 72o/);
  });

  it('a hero-range weight outside 0 to 1', () => {
    const d = copy();
    chartOf(d, UTG_VS_HJ_3BET).hands.AKs.heroWeight = 1.2;
    expect(messages(validateVsRaiseDataset(d))).toMatch(/AKs heroWeight must be between 0 and 1/);
  });

  it('listed totals that differ from the cells', () => {
    const d = copy();
    chartOf(d, UTG_VS_HJ_3BET).totals.call = 30;
    expect(messages(validateVsRaiseDataset(d))).toMatch(/totals\.call|listed 30 differs/);
  });

  it('aces that fold', () => {
    const d = copy();
    Object.assign(chartOf(d, UTG_VS_HJ_3BET).hands.AA, { fold: 10, call: 0, raise: 0, allin: 90 });
    expect(messages(validateVsRaiseDataset(d))).toMatch(/AA folds 10%/);
  });

  it('duplicate and unstable ids', () => {
    const d = copy();
    d.charts[1].id = d.charts[0].id;
    const text = messages(validateVsRaiseDataset(d));
    expect(text).toMatch(/duplicate id/);
    expect(text).toMatch(/id must be cash-100bb-6max-CO-vs-UTG-facing-open-2.5/);
  });

  it('a close flag that does not follow the 0.05 big blind gap', () => {
    const d = copy();
    chartOf(d, BTN_VS_CO).hands.A9s.close = false;
    expect(messages(validateVsRaiseDataset(d))).toMatch(/A9s close must follow gapBb < 0.05/);
  });

  it('an evBb that is not a number or null, while the committed charts carry it', () => {
    const d = copy();
    expect(chartOf(d, BTN_VS_CO).hands.A9s).toHaveProperty('evBb');
    Object.assign(chartOf(d, BTN_VS_CO).hands.A9s, { evBb: { fold: 0, call: 'x' } });
    expect(messages(validateVsRaiseDataset(d))).toMatch(/A9s evBb call must be a finite number or null/);
  });

  it('an out-of-range cell with shares', () => {
    const d = copy();
    chartOf(d, UTG_VS_HJ_3BET).hands['22'].fold = 100;
    expect(messages(validateVsRaiseDataset(d))).toMatch(/22 is not in range/);
  });

  it('missing provenance', () => {
    const d = copy();
    const p = d.source.provenance as Record<string, unknown>;
    delete p.engineCommit;
    delete p.dampedTable;
    delete p.iterations;
    delete p.exportFile;
    const text = messages(validateVsRaiseDataset(d));
    for (const part of ['engineCommit', 'realization table version', 'iterations', 'exportFile']) expect(text).toContain(part);
  });

  it('a hero who opened after the three-bettor', () => {
    const d = copy();
    const chart = chartOf(d, UTG_VS_HJ_3BET);
    chart.villainSeat = 'UTG';
    chart.heroSeat = 'HJ';
    expect(messages(validateVsRaiseDataset(d))).toMatch(/opener must act before/);
  });
});

describe('the status file', () => {
  it('passes, with the 30 charts the in-review status marks ready and the rest held back', () => {
    expect(messages(validateVsRaiseStatus(status, dataset))).toBe('');
    expect(validateVsRaiseRelease(status).valid).toBe(true);
    const ready = dataset.charts.filter((c) => status.charts[c.id].ready);
    expect(ready).toHaveLength(30);
    expect(ready.filter((c) => c.situation === 'facing-open')).toHaveLength(15);
    const held3bet = dataset.charts.filter((c) => c.situation === 'facing-3bet' && !status.charts[c.id].ready).map((c) => c.id);
    expect(held3bet).toEqual([]);
    expect(ready.some((c) => c.situation === 'facing-4bet-allin')).toBe(false);
  });

  it('attaches the review notes to the charts the review names', () => {
    const notesOf = (rest: string) => status.charts[`cash-100bb-6max-${rest}-2.5`].notes;
    for (const c of dataset.charts.filter((chart) => chart.situation === 'facing-open')) {
      expect(status.charts[c.id].notes.slice(0, 3)).toEqual(['general', 'measured', 'facingOpenSplit']);
    }
    expect(notesOf('SB-vs-UTG-facing-open')).toContain('smallBlind');
    for (const pair of ['SB-vs-HJ', 'SB-vs-CO', 'SB-vs-BTN']) expect(notesOf(`${pair}-facing-open`)).not.toContain('smallBlind');
    expect(notesOf('BTN-vs-BB-facing-3bet')).toContain('allinFourBet');
    expect(notesOf('UTG-vs-HJ-facing-3bet')).toContain('wheelAcesUtgHjThreeBet');
    // Charts whose wheel-ace fact reads the same share one note key.
    expect(notesOf('UTG-vs-CO-facing-3bet')).toContain('wheelAcesUtgHjThreeBet');
    expect(notesOf('CO-vs-BB-facing-3bet')).toContain('wheelAcesUtgBtnThreeBet');
    expect(status.noteTexts.allinFourBet).toContain('75 to 81 big blinds');
    expect(status.noteTexts.measured).toContain('a called open or a called three-bet');
  });

  it('refuses a missing entry, an unknown note key and a dash used as punctuation', () => {
    const s = structuredClone(status);
    delete s.charts[BTN_VS_CO];
    s.charts[UTG_VS_HJ_3BET].notes.push('nope');
    s.noteTexts.general = 'Read this — then decide.';
    const text = messages(validateVsRaiseStatus(s, dataset));
    expect(text).toMatch(/chart has no status entry/);
    expect(text).toMatch(/unknown note key "nope"/);
    expect(text).toMatch(/copy rule/);
  });

  it('gives every held chart a held note and checks the key', () => {
    for (const [id, entry] of Object.entries(status.charts)) {
      if (entry.ready) expect(entry.heldNote, id).toBeUndefined();
      else expect(status.noteTexts[entry.heldNote ?? ''], id).toMatch(/^Held because /);
    }
    const s = structuredClone(status);
    s.charts[UTG_VS_BB_ALLIN].heldNote = 'nope';
    s.charts[BTN_VS_CO].heldNote = 'general';
    const text = messages(validateVsRaiseStatus(s, dataset));
    expect(text).toMatch(/unknown note key "nope"/);
    expect(text).toMatch(/a ready chart cannot have a held note/);
    delete s.charts[UTG_VS_BB_ALLIN].heldNote;
    expect(messages(validateVsRaiseRelease(s))).toMatch(/a held chart needs a held note/);
  });

  it('fails the release gate when no chart is ready', () => {
    const s = structuredClone(status);
    for (const entry of Object.values(s.charts)) entry.ready = false;
    expect(validateVsRaiseRelease(s).valid).toBe(false);
  });
});

describe('the opening charts are untouched', () => {
  const dir = resolve(__dirname, '../src/data/preflop');
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.json'))) {
    it(`${file} still passes the opening chart validator`, () => {
      const result = validatePreflopDataset(JSON.parse(readFileSync(resolve(dir, file), 'utf8')));
      expect(result.errors).toEqual([]);
    });
  }
});

describe('vs-raise.schema.json', () => {
  const schema = JSON.parse(readFileSync(resolve(__dirname, '../../schema/vs-raise.schema.json'), 'utf8'));

  it('names every chart and cell key the data uses, and requires the ones every chart has', () => {
    const chartProps = Object.keys(schema.$defs.chart.properties);
    const cellProps = Object.keys(schema.$defs.cell.properties);
    for (const chart of dataset.charts) {
      for (const key of Object.keys(chart)) expect(chartProps).toContain(key);
      for (const key of schema.$defs.chart.required) expect(chart).toHaveProperty(key);
      for (const cell of Object.values(chart.hands)) for (const key of Object.keys(cell)) expect(cellProps).toContain(key);
    }
    expect(schema.$defs.chart.properties.situation.enum).toEqual(['facing-open', 'facing-3bet', 'facing-4bet-allin']);
  });
});
