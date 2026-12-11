import type { VsRaiseDataset, VsRaiseStatusFile } from '@schema/vs-raise.types';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import data from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.json';
import statusFile from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.status.json';
import { sha256Hex } from '../scripts/convert-solver-export.mjs';
import { convertVsRaiseExport, convertVsRaiseFile, seedVsRaiseStatus } from '../scripts/convert-vs-raise.mjs';

import { stripEvBb } from './strip-ev-bb';

const committed = data as unknown as VsRaiseDataset;
const committedStatus = statusFile as unknown as VsRaiseStatusFile;
const NAME = 'cash-6max-100bb-vs-raise-2.5.json';
/** The r03 status file no longer has a near-equal note, so the test export carries its own. */
const NEAR_EQUAL_NOTE = 'Hands that are close to equal can change in a later update.';
const SHA = committed.source.provenance.exportFile.sha256;

/** The solver's export as it looks before conversion: the app data plus keys the app does not keep. */
function solverExport(): Record<string, unknown> {
  const raw = structuredClone(stripEvBb(committed)) as unknown as Record<string, unknown> & VsRaiseDataset;
  const provenance = raw.source.provenance as Record<string, unknown>;
  delete provenance.exportFile;
  const out: Record<string, unknown> = {
    exportVersion: committed.source.provenance.exportFile.exportVersion,
    gameType: raw.gameType,
    format: raw.format,
    stackBb: raw.stackBb,
    anteBb: raw.anteBb,
    rakeProfile: raw.rakeProfile,
    source: raw.source,
    notes: { status: 'draft', general: committedStatus.noteTexts.general, allinFourBet: committedStatus.noteTexts.allinFourBet, nearEqual: NEAR_EQUAL_NOTE },
    isDevPlaceholder: false,
    charts: raw.charts.map((chart) => ({ ...chart, limitsNote: 'x', allinNote: 'y', solverOnly: 1 })),
  };
  return out;
}

const folders: string[] = [];
function tempFolder(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vs-raise-'));
  folders.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of folders.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function writeExport(dir: string, value: unknown = solverExport()): string {
  const file = path.join(dir, NAME);
  fs.writeFileSync(file, JSON.stringify(value));
  return file;
}

describe('convertVsRaiseExport', () => {
  it('gives back the committed data: every share, weight and value as the solver wrote it', () => {
    expect(convertVsRaiseExport(solverExport(), { name: NAME, sha256: SHA })).toEqual(stripEvBb(committed));
  });

  it('keeps notes out of the chart data', () => {
    const chart = convertVsRaiseExport(solverExport(), { name: NAME, sha256: SHA }).charts[0] as unknown as Record<string, unknown>;
    expect(chart.limitsNote).toBeUndefined();
    expect(chart.allinNote).toBeUndefined();
    expect(chart.solverOnly).toBeUndefined();
  });

  it('refuses an export whose cells do not add up, listing the problem', () => {
    const bad = solverExport() as { charts: { hands: Record<string, { fold: number }> }[] };
    bad.charts[0].hands.AA.fold = 50;
    expect(() => convertVsRaiseExport(bad, { name: NAME, sha256: SHA })).toThrow(/AA shares sum to/);
  });

  it('refuses a local file path in any string', () => {
    const bad = solverExport() as { source: { label: string } };
    bad.source.label = 'from C:\\solver\\out';
    expect(() => convertVsRaiseExport(bad, { name: NAME, sha256: SHA })).toThrow(/local file path/);
  });
});

describe('seedVsRaiseStatus', () => {
  const verdicts = {
    rows: [
      { key: 'facing-open:HJ-vs-UTG', reasons: ['unstable near-equal hands: 66 moves 20.9 points'] },
      { key: 'facing-4bet-allin:SB-vs-UTG', reasons: ['all-in four-bet note', 'hole: QQ folds while TT calls'] },
    ],
  };
  const seeded = seedVsRaiseStatus(solverExport(), committed, NAME, verdicts);

  it('makes every facing-open and facing-3bet chart ready and holds back every facing-the-all-in chart', () => {
    for (const chart of committed.charts) {
      expect(seeded.charts[chart.id].ready).toBe(chart.situation !== 'facing-4bet-allin');
    }
  });

  it('gives every chart the general note, the all-in note after a three-bet, and the named notes from the verdicts', () => {
    expect(seeded.charts['cash-100bb-6max-HJ-vs-UTG-facing-open-2.5'].notes).toEqual(['general', 'nearEqual']);
    expect(seeded.charts['cash-100bb-6max-CO-vs-UTG-facing-open-2.5'].notes).toEqual(['general']);
    expect(seeded.charts['cash-100bb-6max-UTG-vs-HJ-facing-3bet-2.5'].notes).toEqual(['general', 'allinFourBet']);
    expect(seeded.charts['cash-100bb-6max-SB-vs-UTG-facing-4bet-allin-2.5'].notes).toEqual(['general', 'allinFourBet', 'nearBreakEven']);
  });
});

describe('convertVsRaiseFile', () => {
  it('writes the data and a first status file, then keeps a hand-edited status file on the next run', () => {
    const dir = tempFolder();
    const input = writeExport(dir);
    const out = path.join(dir, 'out');
    const first = convertVsRaiseFile({ in: input, 'out-dir': out });
    expect(first.statusCreated).toBe(true);
    const statusPath = path.join(out, 'cash-6max-100bb-vs-raise-2.5.status.json');
    const edited = JSON.parse(fs.readFileSync(statusPath, 'utf8')) as VsRaiseStatusFile;
    edited.charts['cash-100bb-6max-BTN-vs-CO-facing-open-2.5'].ready = false;
    edited.noteTexts.general = 'A reviewed note.';
    fs.writeFileSync(statusPath, JSON.stringify(edited));
    const second = convertVsRaiseFile({ in: input, 'out-dir': out });
    expect(second.statusCreated).toBe(false);
    expect(JSON.parse(fs.readFileSync(statusPath, 'utf8'))).toEqual(edited);
    const written = JSON.parse(fs.readFileSync(path.join(out, NAME), 'utf8')) as VsRaiseDataset;
    expect(written.source.provenance.exportFile.sha256).toBe(sha256Hex(fs.readFileSync(input)));
  });

  it('writes nothing when the hash does not match', () => {
    const dir = tempFolder();
    const out = path.join(dir, 'out');
    expect(() => convertVsRaiseFile({ in: writeExport(dir), sha256: '0'.repeat(64), 'out-dir': out })).toThrow(/Nothing was written/);
    expect(fs.existsSync(out)).toBe(false);
  });

  it('refuses a status file that names a chart the new data does not have', () => {
    const dir = tempFolder();
    const out = path.join(dir, 'out');
    fs.mkdirSync(out);
    const stale = structuredClone(committedStatus);
    stale.charts['cash-100bb-6max-BB-vs-SB-facing-open-2.5'] = { ready: true, notes: ['general'] };
    fs.writeFileSync(path.join(out, 'cash-6max-100bb-vs-raise-2.5.status.json'), JSON.stringify(stale));
    expect(() => convertVsRaiseFile({ in: writeExport(dir), 'out-dir': out })).toThrow(/not in the data file/);
  });
});
