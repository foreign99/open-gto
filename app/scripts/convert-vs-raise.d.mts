import type { VsRaiseDataset, VsRaiseStatusFile } from '../../schema/vs-raise.types.ts';

export const DEFAULT_OUT_DIR: string;
export function convertVsRaiseExport(input: unknown, file: { name: string; sha256: string }): VsRaiseDataset;
export function seedVsRaiseStatus(
  input: unknown,
  dataset: VsRaiseDataset,
  dataFile: string,
  verdicts?: unknown,
): VsRaiseStatusFile;
export function convertVsRaiseFile(args: { in?: string; sha256?: string; verdicts?: string; 'out-dir'?: string }): {
  dataset: VsRaiseDataset;
  status: VsRaiseStatusFile;
  sha256: string;
  statusCreated: boolean;
};
