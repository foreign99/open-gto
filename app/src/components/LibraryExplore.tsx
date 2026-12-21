import { cardToDisplay, remapFlopChunkSuits } from '@schema/postflop-chunk';
import { TriangleAlert } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import notes from '../content/library/notes.json';
import { describeLibraryTree, hasLiveRiver, LIVE_RIVER } from '../lib/library/describe';
import { canonicalFlop, flopCards, flopFeatures, matchFlop, type FlopMatch } from '../lib/library/flops';
import { compareFlops, strongNoticeText } from '../lib/library/texture';
import { libraryLoader as loader } from '../lib/library/instance';
import type { OpenSpot, Progress } from '../lib/library/loader';
import { availablePotTypes, availablePots, defaultMatchup, libraryEntries, type LibraryManifest } from '../lib/library/manifest';
import { formatFlopString } from '../lib/postflop';
import { BUTTON_BASE } from './explore/cardStyle';
import { Alert, ExploreWalk, LoadingLine, type WalkSpot } from './explore/ExploreWalk';
import { FlopSheetModal, LibraryPicker } from './explore/LibraryPicker';
import { POT_KIND_NAMES, potFromHeader, potInKind, potLine, spotLabel, usesPlainLabels, type PotType } from '../lib/library/matchup';
import { LoadLine } from './explore/LoadLine';

interface FlopNotice {
  text: string;
  level: 'mild' | 'strong';
  /** What differs and how to read it: the second line of a strong notice. */
  detail?: string;
}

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
/** The per-pot notes describe the ranges of this version only. */
const NOTES_VERSION = notes.matchupNotesVersion;

const byRank = (cards: number[]) => cards.sort((a, b) => b - a);

function kb(bytes: number): string {
  return bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`;
}

function progressText(p: Progress | null): string {
  return p && p.total > 0 ? ` ${kb(p.loaded)} of ${kb(p.total)}` : '';
}

/** The first rainbow, unpaired flop of the match-up, else its first flop: where Explore opens. */
function defaultRequest(manifest: LibraryManifest): Request | null {
  const asked = new URLSearchParams(window.location.hash.includes('?') ? window.location.hash.slice(window.location.hash.indexOf('?')) : '').get('m');
  const matchups = availablePots(manifest).map((p) => p.id);
  const matchup = asked && matchups.includes(asked) ? asked : defaultMatchup(manifest);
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

function toWalk(version: string, spot: OpenSpot, match: Opened['match'], shown: string): WalkSpot {
  const { header } = spot;
  const flop = match.kind === 'same' ? remapFlopChunkSuits(spot.flop, match.displayToStored) : spot.flop;
  const pot = potFromHeader(header.matchup);
  return {
    key: `${spot.entry.id}:${shown}`,
    flop,
    oopSeat: header.matchup.oop,
    ipSeat: header.matchup.ip,
    preflopLine: potLine(pot),
    river: hasLiveRiver(pot.potType)
      ? {
          rakeRate: header.rake.pct / 100,
          rakeCap: header.rake.capBb * 10,
          betSizes: LIVE_RIVER.betSizes,
          raiseSizes: LIVE_RIVER.raiseSizes,
        }
      : null,
    loadTurn: (line, card) => loader.turnChunk(version, spot, line, card),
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
  const [sheet, setSheet] = useState<{ slot: number | null } | null>(null);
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
      setLoading(null);
      setSpotError(null);
      return;
    }
    const entry = libraryEntries(manifest, request.matchup).find((e) => e.flop === match.flop)!;
    const shown = showCards(request.cards);
    let active = true;
    setSpotError(null);
    setLoading({ loaded: 0, total: entry.bytes.spot });
    setTurns({ progress: null, failed: false });
    loader
      .spot(manifest.version, entry, (p) => active && setLoading(p))
      .then((spot) => {
        if (!active) return;
        setOpened({ spot, match, walk: toWalk(manifest.version, spot, match, shown) });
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

  const notice = useMemo<FlopNotice | null>(() => {
    if (!request || !match) return null;
    if (match.kind === 'nearest') {
      const text = `Showing ${formatFlopString(match.flop)}, the closest solved flop to ${showCards(request.cards)}.`;
      const { level, differences } = compareFlops(request.cards, flopCards(match.flop));
      if (level === 'strong') return { text, level, detail: strongNoticeText(differences) };
      return { text, level: 'mild' };
    }
    if (match.kind === 'none') {
      return {
        text: `No solved flop for this match-up has the same suits and pairing as ${showCards(request.cards)} yet. Try another flop.`,
        level: 'strong',
      };
    }
    return null;
  }, [request, match]);

  const solved = useMemo(
    () => (manifest && request ? libraryEntries(manifest, request.matchup).map((e) => e.flop) : []),
    [manifest, request],
  );
  const openFlop = (flop: string) => setRequest((r) => r && { matchup: r.matchup, cards: byRank(flopCards(flop)) });
  const openRandom = () => {
    const current = match && match.kind !== 'none' ? match.flop : null;
    const others = solved.filter((f) => f !== current);
    const pool = others.length > 0 ? others : solved;
    if (pool.length > 0) openFlop(pool[Math.floor(Math.random() * pool.length)]);
  };

  const pots = useMemo(() => (manifest ? availablePots(manifest) : []), [manifest]);
  const kinds = useMemo(() => (manifest ? availablePotTypes(manifest) : []), [manifest]);
  const current = pots.find((p) => p.id === request?.matchup);
  const plain = usesPlainLabels(pots);
  const line = current ? potLine(current) : 'two players';
  const setMatchup = (id: string) => setRequest((r) => r && { matchup: id, cards: r.cards });
  const setKind = (kind: PotType) => {
    const next = potInKind(pots, current, kind);
    if (next) setMatchup(next.id);
  };
  const turnsLoading = turns.progress !== null && turns.progress.loaded < turns.progress.total;

  const settings = manifest && request && (
    <LibraryPicker
      kinds={kinds}
      kind={current?.potType ?? 'SRP'}
      onKind={setKind}
      pots={pots.filter((p) => p.potType === (current?.potType ?? 'SRP'))}
      plainLabels={plain}
      matchup={request.matchup}
      line={line}
      onMatchup={setMatchup}
      cards={request.cards}
      flopText={showCards(request.cards)}
      onFlop={(cards) => setRequest({ matchup: request.matchup, cards })}
      onRandom={openRandom}
      onOpenSheet={(slot) => setSheet({ slot })}
    />
  );

  const onSpot = (id: string) => {
    if (id === 'random') openRandom();
    else if (request) setMatchup(id);
  };
  const spots = pots.length
    ? [
        ...pots.map((pot) => ({
          id: pot.id,
          label: spotLabel(pot, plain),
          group: plain ? 'Who raised' : `${POT_KIND_NAMES[pot.potType]} pots`,
          current: pot.id === request?.matchup,
        })),
        { id: 'random', label: 'Random solved flop', group: 'Flop' },
      ]
    : [];
  const setup = {
    summary: `Cash 100bb · ${line}`,
    settings,
    settingsLabel: 'Match-up and flop',
    spots,
    onSpot,
  };

  const overlay = manifest && request && (
    <FlopSheetModal
      sheet={sheet}
      onClose={() => setSheet(null)}
      cards={request.cards}
      flopText={showCards(request.cards)}
      caption={line}
      solved={solved}
      shownFlop={match && match.kind !== 'none' ? match.flop : null}
      onFlop={(cards) => setRequest({ matchup: request.matchup, cards })}
      onSolved={openFlop}
      onRandom={openRandom}
    />
  );

  const legendExtra = (
    <>
      {/* Always mounted, so a screen reader hears the notice when it appears. */}
      <div role="status" aria-label="Flop notice" className={notice ? 'flop-notice' : 'sr-only'} data-level={notice?.level}>
        {notice?.level === 'strong' && (
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warn-ink)]" strokeWidth={1.75} aria-hidden="true" />
        )}
        <span>
          {notice?.text}
          {notice?.detail && (
            <>
              {' '}
              <strong className="font-semibold">{notice.detail}</strong>
            </>
          )}
        </span>
      </div>
      {spotError && (
        <Alert message={spotError}>
          <button type="button" className={BUTTON_BASE} onClick={() => setSpotTry((n) => n + 1)}>
            Try again
          </button>
        </Alert>
      )}
      {loading && <LoadLine progress={loading} />}
    </>
  );

  const footer = opened && (
    <section aria-label="About this solve" className="explore-group">
      <h2 className="eyebrow">About this solve</h2>
      <p className="mt-2 text-[0.8125rem] leading-relaxed text-[var(--ink-muted)]">{notes.general[potFromHeader(opened.spot.header.matchup).potType]}</p>
      {manifest?.version === NOTES_VERSION && MATCHUP_NOTES[opened.spot.header.matchup.id] && (
        <p className="mt-2 text-[0.8125rem] leading-relaxed text-[var(--ink-muted)]">
          {MATCHUP_NOTES[opened.spot.header.matchup.id]}
        </p>
      )}
      <ul className="mt-2 flex flex-col gap-1 text-[0.8125rem] leading-relaxed text-[var(--ink-muted)]">
        {describeLibraryTree(opened.spot.header.tree, opened.spot.header.rake, {
          oopSeat: opened.spot.header.matchup.oop,
          liveRiver: opened.walk.river !== null,
        }).map((line) => (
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
    </>
  );

  return (
    <ExploreWalk
      spot={opened?.walk ?? null}
      setup={setup}
      footer={footer}
      status={status}
      legendExtra={legendExtra}
      overlay={overlay}
      dimmed={loading !== null || spotError !== null}
    />
  );
}
