import { useEffect, useState } from 'react';
import { describeLibraryTree, hasLiveRiver } from '../../lib/library/describe';
import { libraryLoader } from '../../lib/library/instance';
import { POT_KIND_NAMES, potOf, raiserTitle } from '../../lib/library/matchup';
import { availableMatchups, availablePotTypes, libraryEntries, matchupsOfType, treeFor, type LibraryManifest } from '../../lib/library/manifest';
import { ExternalLink } from './AboutSection';
import { forkCommitUrl, formatPctOfPot, joinWithAnd, shortCommit } from './format';

type LoadState = { status: 'loading' } | { status: 'failed' } | { status: 'ready'; manifest: LibraryManifest };

/** Entries also carry the engine commit; the shared type does not list it. */
type EntryWithCommit = { forkCommit?: string };

function engineCommits(manifest: LibraryManifest): string[] {
  const commits = (manifest.entries as (LibraryManifest['entries'][number] & EntryWithCommit)[]).map((e) => e.forkCommit);
  return [...new Set(commits.filter((c): c is string => typeof c === 'string' && c !== ''))];
}

/** True for a library of single-raised pots against the big blind only, the shape of the first library. */
function isPlainLibrary(manifest: LibraryManifest, matchups: string[]): boolean {
  return matchups.every((m) => potOf(m).potType === 'SRP' && potOf(m).other === 'bb') && availablePotTypes(manifest).length === 1;
}

/** The match-ups in words: the old list of raisers, or a count of pots for each kind. */
function matchupWords(manifest: LibraryManifest, matchups: string[]): string {
  if (isPlainLibrary(manifest, matchups)) return`${matchups.length}: ${joinWithAnd(matchups.map((m) => raiserTitle(m).toLowerCase()))}, each against the big blind`;
  const kinds = availablePotTypes(manifest).map((t) => `${matchupsOfType(manifest, t).length} ${POT_KIND_NAMES[t].toLowerCase()}`);
  return `${matchups.length}: ${joinWithAnd(kinds)}`;
}

const TERM = 'text-xs font-medium uppercase tracking-[0.08em] text-[var(--ink-faint)]';

/** What the solved flop library holds, read from its manifest. Leaves out anything the manifest does not say. */
export function LibraryFigures() {
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    libraryLoader
      .manifest()
      .then((manifest) => active && setState({ status: 'ready', manifest }))
      .catch(() => active && setState({ status: 'failed' }));
    return () => {
      active = false;
    };
  }, []);

  if (state.status === 'loading') return <p>Loading the figures.</p>;
  if (state.status === 'failed') return <p className="panel p-5">The figures for the solved flops did not load.</p>;

  const { manifest } = state;
  const matchups = availableMatchups(manifest);
  const counts = matchups.map((m) => libraryEntries(manifest, m).length);
  const solves = counts.reduce((n, c) => n + c, 0);
  const most = Math.max(0, ...counts);
  const same = counts.every((c) => c === most);
  const commits = engineCommits(manifest);
  const target = manifest.solve?.targetExploitability;
  // With pots against other seats, the player who acts first after the flop differs from pot to pot.
  const plain = isPlainLibrary(manifest, matchups);

  return (
    <div className="panel p-5">
      <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
        <div>
          <dt className={TERM}>Match-ups</dt>
          <dd className="mt-1 text-[var(--ink-primary)]">
            {matchupWords(manifest, matchups)}
          </dd>
        </div>
        <div>
          <dt className={TERM}>Flops</dt>
          <dd className="mt-1 text-[var(--ink-primary)]">
            {same ? '' : 'Up to '}{most} per match-up, {solves} solves in all
          </dd>
        </div>
        {typeof target === 'number' && (
          <div>
            <dt className={TERM}>Accuracy target</dt>
            <dd className="mt-1 text-[var(--ink-primary)]">{formatPctOfPot(target)}</dd>
          </div>
        )}
        {commits.length > 0 && (
          <div>
            <dt className={TERM}>Engine commit</dt>
            <dd className="mt-1 text-[var(--ink-primary)]">
              {commits.map((commit, i) => (
                <span key={commit}>
                  {i > 0 && ', '}
                  <ExternalLink href={forkCommitUrl(commit)}>{shortCommit(commit)}</ExternalLink>
                </span>
              ))}
            </dd>
          </div>
        )}
      </dl>
      <div className="mt-5 border-t border-[var(--border-hairline)] pt-4">
        <h3 className={TERM}>What was solved</h3>
        {availablePotTypes(manifest).map((type, _i, kinds) => (
          <div key={type}>
            {kinds.length > 1 && <h4 className={`${TERM} mt-3`}>{POT_KIND_NAMES[type]} pots</h4>}
            <ul className="mt-2 flex flex-col gap-1.5">
              {describeLibraryTree(treeFor(manifest, type), { pct: manifest.solve.rakePct, capBb: manifest.solve.rakeCapBb }, { liveRiver: hasLiveRiver(type), ...(plain ? {} : { oopSeat: null }) }).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
