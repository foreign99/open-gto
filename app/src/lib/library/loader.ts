// Loads the solved library over HTTP. Each packed file is fetched whole (Cloudflare Pages answers
// Range requests with 200 and the full body, so slicing happens here), checked against the
// manifest's byte count and sha256 before use, and kept in memory for the session. The files are
// immutable per version, so the browser cache serves repeat visits.
import type { DecodedPostflopChunk } from '@schema/postflop.types';
import {
  checkManifest,
  isSafeFilePath,
  isSafeVersion,
  LIBRARY_BASE,
  versionBase,
  type LibraryEntry,
  type LibraryManifest,
  type LibraryPointer,
} from './manifest';
import {
  decodeLibraryChunk,
  readFlopChunkBytes,
  readSpotHeader,
  readTurnChunkBytes,
  sha256Hex,
  type PackHeader,
} from './pack';

export type LoadErrorKind = 'network' | 'http' | 'integrity' | 'format';

const MESSAGES: Record<LoadErrorKind, string> = {
  network: 'The solved library did not load. Check your connection and try again.',
  http: 'The solved library did not load. Try again in a moment.',
  integrity: 'A library file did not pass its check, so it was not used. Try again. If it fails again, the file on the server is wrong.',
  format: 'A library file could not be read. Try again. If it fails again, the file on the server is wrong.',
};

export class LibraryLoadError extends Error {
  readonly kind: LoadErrorKind;
  readonly detail: string;
  constructor(kind: LoadErrorKind, detail: string) {
    super(MESSAGES[kind]);
    this.kind = kind;
    this.detail = detail;
  }
}

export interface Progress {
  loaded: number;
  total: number;
}

type ProgressListener = (progress: Progress) => void;

interface Download {
  promise: Promise<Uint8Array>;
  progress: Progress;
  listeners: Set<ProgressListener>;
}

export interface OpenSpot {
  entry: LibraryEntry;
  header: PackHeader;
  /** In stored suits and tenths of a big blind. */
  flop: DecodedPostflopChunk;
}

export type FetchLike = (url: string) => Promise<Response>;

async function readBody(res: Response, total: number, onChunk: (loaded: number) => void): Promise<Uint8Array> {
  if (!res.body) return new Uint8Array(await res.arrayBuffer());
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    loaded += value.length;
    onChunk(Math.min(loaded, total));
  }
  const out = new Uint8Array(loaded);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

export class LibraryLoader {
  private readonly fetchFn: FetchLike;
  private readonly base: string;
  private readonly downloads = new Map<string, Download>();
  private manifestPromise: Promise<LibraryManifest> | null = null;

  constructor(fetchFn: FetchLike = (url) => fetch(url), base: string = LIBRARY_BASE) {
    this.fetchFn = fetchFn;
    this.base = base;
  }

  private async get(url: string): Promise<Response> {
    let res: Response;
    try {
      res = await this.fetchFn(url);
    } catch (err) {
      throw new LibraryLoadError('network', err instanceof Error ? err.message : String(err));
    }
    // No Range header is sent, so 200 with the whole file is the normal answer. Whatever comes
    // back is checked against the manifest's size and sha256 before use.
    if (!res.ok) throw new LibraryLoadError('http', `${url}: HTTP ${res.status}`);
    return res;
  }

  private async getJson(url: string): Promise<unknown> {
    const res = await this.get(url);
    try {
      return await res.json();
    } catch (err) {
      throw new LibraryLoadError('format', `${url}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /** The manifest of the version current.json names. A failure is not cached, so a retry refetches. */
  manifest(): Promise<LibraryManifest> {
    if (!this.manifestPromise) {
      this.manifestPromise = (async () => {
        const pointer = (await this.getJson(`${this.base}/current.json`)) as LibraryPointer;
        if (!pointer || !isSafeVersion(pointer.version)) throw new LibraryLoadError('format', 'current.json has no usable version');
        try {
          return checkManifest(await this.getJson(`${versionBase(pointer.version, this.base)}/manifest.json`));
        } catch (err) {
          if (err instanceof LibraryLoadError) throw err;
          throw new LibraryLoadError('format', err instanceof Error ? err.message : String(err));
        }
      })();
      this.manifestPromise.catch(() => {
        this.manifestPromise = null;
      });
    }
    return this.manifestPromise;
  }

  /** Fetches one file whole, checks size and sha256, and keeps it. Progress goes to `onProgress`. */
  file(version: string, path: string, bytes: number, sha256: string, onProgress?: ProgressListener): Promise<Uint8Array> {
    if (!isSafeVersion(version) || !isSafeFilePath(path)) {
      return Promise.reject(new LibraryLoadError('format', 'a library file path leaves its version folder'));
    }
    const url = `${versionBase(version, this.base)}/${path}`;
    let download = this.downloads.get(url);
    if (!download) {
      const listeners = new Set<ProgressListener>();
      const progress: Progress = { loaded: 0, total: bytes };
      const promise = (async () => {
        const res = await this.get(url);
        const body = await readBody(res, bytes, (loaded) => {
          progress.loaded = loaded;
          listeners.forEach((l) => l({ ...progress }));
        });
        if (body.length !== bytes) throw new LibraryLoadError('integrity', `${path}: ${body.length} bytes, the list says ${bytes}`);
        if ((await sha256Hex(body)) !== sha256) throw new LibraryLoadError('integrity', `${path}: sha256 does not match the list`);
        return body;
      })();
      download = { promise, progress, listeners };
      this.downloads.set(url, download);
      promise.catch(() => this.downloads.delete(url));
    }
    if (onProgress) {
      download.listeners.add(onProgress);
      onProgress({ ...download.progress });
      void download.promise.finally(() => download.listeners.delete(onProgress)).catch(() => undefined);
    }
    return download.promise;
  }

  async spot(version: string, entry: LibraryEntry, onProgress?: ProgressListener): Promise<OpenSpot> {
    const bytes = await this.file(version, entry.files.spot, entry.bytes.spot, entry.sha256.spot, onProgress);
    try {
      const header = readSpotHeader(bytes);
      const flop = decodeLibraryChunk(await readFlopChunkBytes(bytes, header), header);
      return { entry, header, flop };
    } catch (err) {
      throw new LibraryLoadError('format', err instanceof Error ? err.message : String(err));
    }
  }

  turns(version: string, entry: LibraryEntry, onProgress?: ProgressListener): Promise<Uint8Array> {
    return this.file(version, entry.files.turns, entry.bytes.turns, entry.sha256.turns, onProgress);
  }

  /** One turn chunk, in stored canonical suits and tenths of a big blind. */
  async turnChunk(version: string, spot: OpenSpot, line: string, card: number): Promise<DecodedPostflopChunk> {
    const turns = await this.turns(version, spot.entry);
    if (spot.header.turnsSha256 !== spot.entry.sha256.turns) {
      throw new LibraryLoadError('integrity', `${spot.entry.id}: .spot header names a different .turns file`);
    }
    try {
      return decodeLibraryChunk(await readTurnChunkBytes(spot.header, turns, line, card), spot.header);
    } catch (err) {
      throw new LibraryLoadError('format', err instanceof Error ? err.message : String(err));
    }
  }
}
