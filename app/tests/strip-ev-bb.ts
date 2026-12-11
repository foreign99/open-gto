/**
 * The chart files carry an optional `evBb` on each cell that the converters do not keep. A test
 * that converts a committed file and compares the result with it removes `evBb` from the
 * committed side first.
 */
export function stripEvBb<T>(value: T): T {
  if (Array.isArray(value)) return value.map(stripEvBb) as T;
  if (typeof value !== 'object' || value === null) return value;
  const entries = Object.entries(value).filter(([key]) => key !== 'evBb');
  return Object.fromEntries(entries.map(([key, inner]) => [key, stripEvBb(inner)])) as T;
}
