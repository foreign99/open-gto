/**
 * Play sources built from the committed facing-a-raise data, for tests that walk the new
 * four-bet kinds without depending on which charts one export holds back or how often a
 * seat takes an action. `fullSource` marks every chart ready and lets every four-bet and
 * all-in be offered; `sourceWith` starts from it and lets a test change the status.
 */
import type { PreflopDataset } from '@schema/preflop.types';
import type { VsRaiseDataset, VsRaiseStatusFile } from '@schema/vs-raise.types';
import open6 from '../src/data/preflop/cash-6max-100bb.json';
import raiseData from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.json';
import raiseStatus from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.status.json';
import type { PlaySource } from '../src/lib/hand-play';
import { createVsRaiseLibrary, heldVsRaiseReasons } from '../src/lib/vs-raise';

export const rawDataset = raiseData as unknown as VsRaiseDataset;
export const rawStatus = raiseStatus as unknown as VsRaiseStatusFile;

/** The data with every share of the sized four-bet and every all-in lifted over the offer floor. */
export function offeredDataset(): VsRaiseDataset {
  const dataset = structuredClone(rawDataset);
  for (const chart of dataset.charts) {
    if (chart.situation === 'facing-3bet') {
      chart.totals.raise = Math.max(chart.totals.raise ?? 0, 5);
      chart.totals.allin = Math.max(chart.totals.allin ?? 0, 5);
    }
    if (chart.situation === 'facing-4bet') chart.totals.allin = Math.max(chart.totals.allin ?? 0, 5);
    if (chart.situation === 'facing-4bet' || chart.situation === 'facing-4bet-allin' || chart.situation === 'facing-5bet-allin') {
      chart.totals.call = Math.max(chart.totals.call ?? 0, 5);
    }
  }
  return dataset;
}

export function readyStatus(): VsRaiseStatusFile {
  const status = structuredClone(rawStatus);
  for (const entry of Object.values(status.charts)) {
    entry.ready = true;
    delete entry.heldNote;
  }
  return status;
}

/** A play source over `dataset` and `status`, six players at 2.5bb. */
export function sourceOf(dataset: VsRaiseDataset, status: VsRaiseStatusFile): PlaySource {
  return {
    format: '6max',
    openSizeBb: 2.5,
    opening: open6 as unknown as PreflopDataset,
    vsRaise: createVsRaiseLibrary(dataset, status),
    held: heldVsRaiseReasons(dataset, status),
  };
}

/** Every chart ready and every action offered. */
export function fullSource(): PlaySource {
  return sourceOf(offeredDataset(), readyStatus());
}

/** The full source with the named charts held back, each with its own reason text. */
export function fullSourceHolding(ids: readonly string[]): PlaySource {
  const status = readyStatus();
  status.noteTexts.testHeld = 'Held because this test says so.';
  for (const id of ids) status.charts[id] = { ...status.charts[id], ready: false, heldNote: 'testHeld' };
  return sourceOf(offeredDataset(), status);
}
