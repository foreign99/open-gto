export const RENAME_WAITS: readonly number[];
export function renameWithRetry(
  from: string,
  to: string,
  options?: { rename?: (from: string, to: string) => void; sleep?: (ms: number) => void; waits?: readonly number[] },
): number;
export function checkInstalledLibrary(libraryDir: string): string[];
