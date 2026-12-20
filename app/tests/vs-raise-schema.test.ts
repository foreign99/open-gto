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
const FOUR_BET_SITUATIONS = ['facing-open', 'facing-3bet', 'facing-4bet', 'facing-4bet-allin', 'facing-5bet-allin'];
const firstOf = (d: VsRaiseDataset, situation: string) => d.charts.find((c) => c.situation === situation)!;
const heldId = Object.entries(status.charts).find(([, entry]) => !entry.ready)![0];

function messages(result: { errors: { message: string }[] }): string {
  return result.errors.map((e) => e.message).join('\n');
}

describe('the committed facing-a-raise charts', () => {
  it('pass the validator', () => {
    const result = validateVsRaiseDataset(dataset);
    expect(messages(result)).toBe('');
    expect(result.valid).toBe(true);
  });

  it('hold every one of the five situations, each with the same set of seat pairs', () => {
    const pairs = (situation: string) => dataset.charts.filter((c) => c.situation === situation).length;
    expect(dataset.charts.every((c) => FOUR_BET_SITUATIONS.includes(c.situation))).toBe(true);
    for (const situation of FOUR_BET_SITUATIONS) expect(pairs(situation), situation).toBe(pairs('facing-open'));
    expect(dataset.charts.some((c) => c.id === 'cash-100bb-6max-BB-vs-SB-facing-open-2.5')).toBe(true);
  });

  it('keep the solver provenance fields the app shows: engine, table version, iterations and the export file hash', () => {
    const p = dataset.source.provenance;
    expect(p.engineCommit).toMatch(/^[0-9a-f]{40}$/);
    expect(p.dampedTable.version).toMatch(/^(damped|avgB)-/);
    expect(p.iterations).toBeGreaterThan(0);
    expect(p.exportFile.name).toBe('cash-6max-100bb-vs-raise-2.5.json');
    expect(p.exportFile.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(p.exportFile.exportVersion).toBeTruthy();
  });

  it('size the four-bet by kind: sized and below the stack, or all-in for the stack', () => {
    for (const chart of dataset.charts) {
      const { sizes } = chart;
      if (chart.situation === 'facing-3bet') expect(chart.allinLabel).toBe('All-in 100bb');
      if (chart.situation === 'facing-4bet-allin') expect(sizes.fourBetIsAllin).toBe(true);
      if (chart.situation === 'facing-4bet') {
        expect(sizes.fourBetIsAllin).toBe(false);
        expect(sizes.fourBetToBb).toBe(sizes.facingToBb);
        expect(sizes.fourBetToBb!).toBeLessThan(sizes.stackBb);
        expect(chart.actions).toEqual(['fold', 'call', 'allin']);
      }
      if (chart.situation === 'facing-5bet-allin') {
        expect(sizes.fourBetIsAllin).toBe(false);
        expect(sizes.facingToBb).toBe(sizes.stackBb);
        expect(sizes.heroInvestedBb).toBe(sizes.fourBetToBb);
        expect(chart.actions).toEqual(['fold', 'call']);
      }
    }
  });

  it('have ids built from their own fields', () => {
    for (const chart of dataset.charts) expect(chart.id).toBe(expectedVsRaiseId(chart));
  });

  it('list totals that match the cells', () => {
    for (const situation of FOUR_BET_SITUATIONS) {
      const chart = firstOf(dataset, situation);
      const got = recomputeTotals(chart);
      for (const action of chart.actions) expect(got.totals[action] ?? 0, `${chart.id} ${action}`).toBeCloseTo(chart.totals[action] ?? 0, 0);
      expect(got.stored).toBe(chart.heroRange.classesStored);
    }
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

  it('a facing-4bet chart whose four-bet is not the bet it faces, or is all-in', () => {
    const d = copy();
    const chart = firstOf(d, 'facing-4bet');
    chart.sizes.fourBetToBb = (chart.sizes.fourBetToBb ?? 0) + 1;
    expect(messages(validateVsRaiseDataset(d))).toMatch(/facing the sized four-bet/);
    const e = copy();
    firstOf(e, 'facing-4bet').sizes.fourBetIsAllin = true;
    expect(messages(validateVsRaiseDataset(e))).toMatch(/facing the sized four-bet/);
  });

  it('a facing-5bet-allin chart that does not face the whole stack', () => {
    const d = copy();
    const chart = firstOf(d, 'facing-5bet-allin');
    chart.sizes.facingToBb = 50;
    expect(messages(validateVsRaiseDataset(d))).toMatch(/facing the five-bet all-in/);
  });

  it('actions that are not the ones the kind offers', () => {
    const d = copy();
    firstOf(d, 'facing-5bet-allin').actions = ['fold', 'call', 'allin'];
    expect(messages(validateVsRaiseDataset(d))).toMatch(/actions must be fold, call/);
    const e = copy();
    firstOf(e, 'facing-4bet').actions = ['fold', 'call'];
    expect(messages(validateVsRaiseDataset(e))).toMatch(/actions must be fold, call, allin/);
  });

  it('an allinToBb that disagrees with the all-in action', () => {
    const d = copy();
    firstOf(d, 'facing-4bet').sizes.allinToBb = null;
    expect(messages(validateVsRaiseDataset(d))).toMatch(/allinToBb is the stack exactly when/);
  });

  it('a facing-5bet-allin chart whose hero did not open first', () => {
    const d = copy();
    const chart = firstOf(d, 'facing-5bet-allin');
    [chart.heroSeat, chart.villainSeat] = [chart.villainSeat, chart.heroSeat];
    expect(messages(validateVsRaiseDataset(d))).toMatch(/opener must act before/);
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
  const noteKinds: Record<string, string[]> = {
    'facing-open': ['general', 'measured', 'facingOpenSplit'],
    'facing-3bet': ['general', 'measured', 'fourBetSizes'],
    'facing-4bet': ['general', 'measured', 'fourBetPot'],
    'facing-4bet-allin': ['general', 'measured', 'allinFourBet'],
    'facing-5bet-allin': ['general', 'measured', 'fiveBetAllin'],
  };

  it('passes the status and release checks, with at least one chart ready and one held back', () => {
    expect(messages(validateVsRaiseStatus(status, dataset))).toBe('');
    expect(validateVsRaiseRelease(status).valid).toBe(true);
    const states = dataset.charts.map((c) => status.charts[c.id].ready);
    expect(states).toContain(true);
    expect(states).toContain(false);
  });

  it('starts every chart on the general and measured notes, then the one note of its kind', () => {
    for (const chart of dataset.charts) {
      expect(status.charts[chart.id].notes.slice(0, 3), chart.id).toEqual(noteKinds[chart.situation]);
    }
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
    s.charts[heldId].heldNote = 'nope';
    s.charts[BTN_VS_CO].heldNote = 'general';
    const text = messages(validateVsRaiseStatus(s, dataset));
    expect(text).toMatch(/unknown note key "nope"/);
    expect(text).toMatch(/a ready chart cannot have a held note/);
    delete s.charts[heldId].heldNote;
    expect(messages(validateVsRaiseRelease(s))).toMatch(/a held chart needs a held note/);
  });

  it('accepts the in-review mark on a ready chart only, and no other value', () => {
    const s = structuredClone(status);
    s.charts[BTN_VS_CO].reviewMark = 'in-review';
    expect(messages(validateVsRaiseStatus(s, dataset))).toBe('');
    s.charts[heldId].reviewMark = 'in-review';
    expect(messages(validateVsRaiseStatus(s, dataset))).toMatch(/a held chart cannot carry a review mark/);
    delete s.charts[heldId].reviewMark;
    (s.charts[BTN_VS_CO] as { reviewMark?: string }).reviewMark = 'checked';
    expect(messages(validateVsRaiseStatus(s, dataset))).toMatch(/reviewMark can only be "in-review"/);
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
    expect(schema.$defs.chart.properties.situation.enum).toEqual(FOUR_BET_SITUATIONS);
  });
});
