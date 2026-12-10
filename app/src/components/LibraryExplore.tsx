import { cardToDisplay, remapFlopChunkSuits } from '@schema/postflop-chunk';
import { useEffect, useMemo, useState } from 'react';
import notes from '../content/library/notes.json';
import { describeLibraryTree, LIVE_RIVER } from '../lib/library/describe';
import { canonicalFlop, flopCards, flopFeatures, matchFlop, type FlopMatch } from '../lib/library/flops';
import { LibraryLoader, type OpenSpot, type Progress } from '../lib/library/loader';
import { availableMatchups, libraryEntries, type LibraryManifest } from '../lib/library/manifest';
import { describePreflopLine, formatFlopString } from '../lib/postflop';
import { BUTTON_BASE } from './explore/cardStyle';
import { Alert, ExploreWalk, LoadingLine, type WalkSpot } from './explore/ExploreWalk';
import { LibraryPicker } from './explore/LibraryPicker';

const loader = new LibraryLoader();

interface Request {
  matchup: string;
  cards: number[];
}

interface Opened {
  walk: WalkSpot;
  spot: OpenSpot;
  match: Exclude<FlopMatch, { kind: 'none' }>;
}

const showCards = (cards: readonly number[]) => cards.map(cardToDisplay).join(' ');
const MATCHUP_NOTES: Record<string, string | undefined> = notes.matchups;

function kb(bytes: number): string {
  return bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`;
}

function progressText(p: Progress | null): string {
  return p && p.total > 0 ? ` ${kb(p.loaded)} of ${kb(p.total)}` : '';
}

/** The first rainbow, unpaired flop of the match-up, else its first flop: where Explore opens. */
function defaultRequest(manifest: LibraryManifest): Request | null {
  const matchups = availableMatchups(manifest);
  const matchup = matchups.includes('btn-vs-bb') ? 'btn-vs-bb' : matchups[0];
  if (!matchup) return null;
  const have = new Set(libraryEntries(manifest, matchup).map((e) => e.flop));
  const flops = manifest.flops.filter((f) => have.has(f));
  if (flops.length === 0) return null;
  const plain = flops.find((f) => {
    const feat = flopFeatures(canonicalFlop(flopCards(f)));
    return feat.pattern === 'rainbow' && feat.pairing === 'none';
  });
  return { matchup, cards: flopCards(plain ?? flops[0]).sort((a, b) => b - a) };
}

function toWalk(spot: OpenSpot, match: Opened['match'], shown: string): WalkSpot {
  const { header } = spot;
  const flop = match.kind === 'same' ? remapFlopChunkSuits(spot.flop, match.displayToStored) : spot.flop;
  const seats = { potType: 'SRP', oopSeat: header.matchup.oop, ipSeat: header.matchup.ip };
  return {
    key: `${spot.entry.id}:${shown}`,
    flop,
    oopSeat: seats.oopSeat,
    ipSeat: seats.ipSeat,
    preflopLine: describePreflopLine(seats),
    river: {
      rakeRate: header.rake.pct / 100,
      rakeCap: header.rake.capBb * 10,
      betSizes: LIVE_RIVER.betSizes,
      raiseSizes: LIVE_RIVER.raiseSizes,
    },
    loadTurn: (line, card) => loader.turnChunk(header.library, spot, line, card),
  };
}

/** Explore on the solved library: pick who raised and a flop, then walk it. */
export function LibraryExplore() {
  const [manifest, setManifest] = useState<LibraryManifest | null>(null);
  const [manifestError, setManifestError] = useState<string | null>(null);
  const [manifestTry, setManifestTry] = useState(0);
  const [request, setRequest] = useState<Request | null>(null);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [loading, setLoading] = useState<Progress | null>(null);
  const [spotError, setSpotError] = useState<string | null>(null);
  const [spotTry, setSpotTry] = useState(0);
  const [turns, setTurns] = useState<{ progress: Progress | null; failed: boolean }>({ progress: null, failed: false });

  useEffect(() => {
    let active = true;
    setManifestError(null);
    loader
      .manifest()
      .then((m) => {
        if (!active) return;
        setManifest(m);
        setRequest((prev) => prev ?? defaultRequest(m));
      })
      .catch((err: unknown) => {
        if (active) setManifestError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      active = false;
    };
  }, [manifestTry]);

  const match = useMemo<FlopMatch | null>(() => {
    if (!manifest || !request) return null;
    return matchFlop(request.cards, libraryEntries(manifest, request.matchup).map((e) => e.flop));
  }, [manifest, request]);

  useEffect(() => {
    if (!manifest || !request || !match || match.kind === 'none') {
      setOpened(null);
      return;
    }
    const entry = libraryEntries(manifest, request.matchup).find((e) => e.flop === match.flop)!;
    const shown = showCards(request.cards);
    let active = true;
    setSpotError(null);
    setLoading({ loaded: 0, total: entry.bytes.spot });
    setOpened(null);
    setTurns({ progress: null, failed: false });
    loader
      .spot(manifest.version, entry, (p) => active && setLoading(p))
      .then((spot) => {
        if (!active) return;
        setOpened({ spot, match, walk: toWalk(spot, match, shown) });
        setLoading(null);
        // The turns file is the big one: fetch it now so a turn opens at once later.
        loader
          .turns(manifest.version, entry, (p) => active && setTurns({ progress: p, failed: false }))
          .catch(() => active && setTurns({ progress: null, failed: true }));
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoading(null);
        setSpotError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      active = false;
    };
  }, [manifest, request, match, spotTry]);

  const notice = useMemo(() => {
    if (!request || !match) return null;
    if (match.kind === 'nearest') {
      return `Showing ${formatFlopString(match.flop)}, the closest solved flop to ${showCards(request.cards)}.`;
    }
    if (match.kind === 'none') {
      return `No solved flop for this match-up has the same suits and pairing as ${showCards(request.cards)} yet. Try another flop.`;
    }
    return null;
  }, [request, match]);

  const matchups = manifest ? availableMatchups(manifest) : [];
  const turnsLoading = turns.progress !== null && turns.progress.loaded < turns.progress.total;

  const header = (
    <>
      <header className="explore-group">
        <span className="explore-chip">
          <span aria-hidden="true" className="notice-dot" />
          <span>Preview</span>
        </span>
        <h1 className="display mt-3 text-[1.625rem] text-[var(--ink-primary)]">Explore the flop, turn and river</h1>
        <p className="mt-2.5 text-[0.8125rem] leading-relaxed text-[var(--ink-muted)]">
          Each flop here comes from our own solve of two players. The reviews of these solves are still running, so
          treat the answers as a preview.
        </p>
      </header>
      {manifest && request && (
        <LibraryPicker
          matchups={matchups}
          matchup={request.matchup}
          onMatchup={(id) => setRequest({ matchup: id, cards: request.cards })}
          flopText={showCards(request.cards)}
          onFlop={(cards) => setRequest({ matchup: request.matchup, cards })}
          notice={notice}
        />
      )}
    </>
  );

  const footer = opened && (
    <section aria-label="About this solve" className="explore-group">
      <h2 className="eyebrow">About this solve</h2>
      <p className="mt-2 text-[0.8125rem] leading-relaxed text-[var(--ink-muted)]">{notes.general}</p>
      {MATCHUP_NOTES[opened.spot.header.matchup.id] && (
        <p className="mt-2 text-[0.8125rem] leading-relaxed text-[var(--ink-muted)]">
          {MATCHUP_NOTES[opened.spot.header.matchup.id]}
        </p>
      )}
      <ul className="mt-2 flex flex-col gap-1 text-[0.8125rem] leading-relaxed text-[var(--ink-muted)]">
        {describeLibraryTree(opened.spot.header.tree, opened.spot.header.rake).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {turnsLoading && (
        <p className="mt-2 text-xs text-[var(--ink-muted)]">
          Turn data:{progressText(turns.progress)}
        </p>
      )}
      {turns.failed && (
        <p className="mt-2 text-xs text-[var(--ink-muted)]">Turn data did not load yet. Picking a turn card tries again.</p>
      )}
    </section>
  );

  const status = (
    <>
      {manifestError && (
        <Alert message={manifestError}>
          <button type="button" className={BUTTON_BASE} onClick={() => setManifestTry((n) => n + 1)}>
            Try again
          </button>
        </Alert>
      )}
      {!manifest && !manifestError && <LoadingLine>Loading the solved flops...</LoadingLine>}
      {spotError && (
        <Alert message={spotError}>
          <button type="button" className={BUTTON_BASE} onClick={() => setSpotTry((n) => n + 1)}>
            Try again
          </button>
        </Alert>
      )}
      {loading && <LoadingLine>{`Loading this flop...${progressText(loading)}`}</LoadingLine>}
    </>
  );

  return <ExploreWalk spot={opened?.walk ?? null} header={header} footer={footer} status={status} />;
}
