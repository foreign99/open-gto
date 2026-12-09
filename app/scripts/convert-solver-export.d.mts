import type { PreflopDataset } from '../../schema/preflop.types.ts';

export function sha256Hex(bytes: Uint8Array): string;
export function findBadStrings(value: unknown, at?: string): string[];
export function convertSolverExport(input: unknown): PreflopDataset;
export function datasetToText(dataset: PreflopDataset): string;
export function convertFile(args: { in?: string; out?: string; sha256?: string }): {
  dataset: PreflopDataset;
  sha256: string;
};
