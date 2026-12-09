/**
 * Routes are hash routes, so a link cannot also carry a `#section` anchor. A link that wants a
 * page to open at one of its sections asks here first; the page takes the request when it mounts.
 */
let pending: string | null = null;

export function requestSection(id: string): void {
  pending = id;
}

/** Returns the requested section id once, then forgets it. */
export function takeRequestedSection(): string | null {
  const id = pending;
  pending = null;
  return id;
}
