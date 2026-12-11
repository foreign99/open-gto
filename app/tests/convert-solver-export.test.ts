import type { PreflopDataset } from '@schema/preflop.types';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import cash6Max from '../src/data/preflop/cash-6max-100bb.json';
import { stripEvBb } from './strip-ev-bb';
import {
  convertFile,
  convertSolverExport,
  datasetToText,
  findBadStrings,
  sha256Hex,
} from '../scripts/convert-solver-export.mjs';

/** What the solver's export file looks like: the app data plus keys the app does not keep. */
function solverExport(): PreflopDataset {
  const raw = structuredClone(stripEvBb(cash6Max)) as unknown as PreflopDataset;
  raw.source.clearedDate = null;
  Object.assign(raw.charts[0].hands.AA, { solverOnlyField: 12 });
  Object.assign(raw.charts[0], { solverOnlyField: 'x' });
  return raw;
}

const tempFolders: string[] = [];
function tempFolder(): string {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'convert-solver-'));
  tempFolders.push(folder);
  return folder;
}
afterEach(() => {
  for (const folder of tempFolders.splice(0)) fs.rmSync(folder, { recursive: true, force: true });
});

describe('convertSolverExport', () => {
  it('returns the app data: every cell and the provenance as the solver wrote them', () => {
    const converted = convertSolverExport(solverExport());
    expect(converted).toEqual(stripEvBb(cash6Max));
  });

  it('drops keys the app does not know, and clearedDate', () => {
    const converted = convertSolverExport(solverExport());
    expect(converted.source).not.toHaveProperty('clearedDate');
    expect(converted.charts[0]).not.toHaveProperty('solverOnlyField');
    expect(converted.charts[0].hands.AA).not.toHaveProperty('solverOnlyField');
  });

  it('keeps the provenance: fork commit, tables, hashes and the per-chart record', () => {
    const { source, charts } = convertSolverExport(solverExport());
    expect(source.provenance?.forkCommit).toBe('ac48c9f');
    expect(source.provenance?.engineCommit).toMatch(/^ac48c9f/);
    expect(source.provenance?.rebuiltFromRaw).toHaveProperty('rawFileSha1');
    expect(charts[0].provenance).toHaveProperty('dampedTable');
    expect(charts[0].provenance).toHaveProperty('estimator');
    expect(charts[0].provenance?.closeMark?.thresholdBb).toBe(0.05);
  });

  it('refuses a local file path in any string', () => {
    const raw = solverExport();
    raw.source.provenance!.samplesFolder = 'D:\\data\\export';
    expect(() => convertSolverExport(raw)).toThrow(/local file path/);
  });

  it('refuses cut-off text', () => {
    const raw = solverExport();
    raw.source.provenance!.releaseAsset = 'built at 2026-12-09 from git undefin';
    expect(() => convertSolverExport(raw)).toThrow(/cut-off text/);
  });

  it('refuses a close flag that does not follow the EV gap', () => {
    const raw = solverExport();
    raw.charts[0].hands.AA.close = true;
    expect(() => convertSolverExport(raw)).toThrow(/close flag does not follow/);
  });

  it('refuses frequencies that do not sum to 100', () => {
    const raw = solverExport();
    raw.charts[3].hands.KK.fold = 40;
    expect(() => convertSolverExport(raw)).toThrow(/sum to/);
  });

  it('refuses an input that is not a chart export', () => {
    expect(() => convertSolverExport({})).toThrow(/no charts array/);
    expect(() => convertSolverExport(null)).toThrow(/no charts array/);
  });

  it('lists every problem, not only the first', () => {
    const raw = solverExport();
    raw.charts[0].hands.AA.close = true;
    raw.charts[1].hands.KK.fold = 40;
    expect(() => convertSolverExport(raw)).toThrow(/close flag[\s\S]*sum to/);
  });
});

describe('findBadStrings', () => {
  it('finds drive paths with either slash and says where', () => {
    expect(findBadStrings({ a: ['D:/x/y'] })).toEqual(['$.a[0]: local file path']);
    expect(findBadStrings({ a: 'relative/path' })).toEqual([]);
  });
});

describe('convertFile', () => {
  it('checks the input hash before writing anything', () => {
    const folder = tempFolder();
    const input = path.join(folder, 'export.json');
    const output = path.join(folder, 'out.json');
    fs.writeFileSync(input, JSON.stringify(solverExport()));
    expect(() => convertFile({ in: input, out: output, sha256: 'ab'.repeat(32) })).toThrow(/not the expected/);
    expect(fs.existsSync(output)).toBe(false);
  });

  it('writes the app data when the hash matches, and the result converts to itself', () => {
    const folder = tempFolder();
    const input = path.join(folder, 'export.json');
    const output = path.join(folder, 'out.json');
    const bytes = Buffer.from(JSON.stringify(solverExport()));
    fs.writeFileSync(input, bytes);
    const { sha256 } = convertFile({ in: input, out: output, sha256: sha256Hex(bytes).toUpperCase() });
    expect(sha256).toBe(sha256Hex(bytes));
    const written = fs.readFileSync(output, 'utf8');
    expect(JSON.parse(written)).toEqual(stripEvBb(cash6Max));
    expect(datasetToText(convertSolverExport(JSON.parse(written)))).toBe(written);
  });

  it('needs both paths', () => {
    expect(() => convertFile({})).toThrow(/Usage/);
  });
});
