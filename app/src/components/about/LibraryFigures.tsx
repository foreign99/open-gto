import { useEffect, useState } from 'react';
import { describeLibraryTree } from '../../lib/library/describe';
import { libraryLoader } from '../../lib/library/instance';
import { raiserTitle } from '../../lib/library/matchup';
import { availableMatchups, libraryEntries, type LibraryManifest } from '../../lib/library/manifest';
import { ExternalLink } from './AboutSection';
import { forkCommitUrl, formatPctOfPot, joinWithAnd, shortCommit } from './format';

type LoadState = { status: 'loading' } | { status: 'failed' } | { status: 'ready'; manifest: LibraryManifest };

/** Entries also carry the engine commit; the shared type does not list it. */
type EntryWithCommit = { forkCommit?: string };

function engineCommits(manifest: LibraryManifest): string[] {
  const commits = (manifest.entries as (LibraryManifest['entries'][number] & EntryWithCommit)[]).map((e) => e.forkCommit);
  return [...new Set(commits.filter((c): c is string => typeof c === 'string' && c !== ''))];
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
  const solves = matchups.reduce((n, m) => n + libraryEntries(manifest, m).length, 0);
  const commits = engineCommits(manifest);
  const target = manifest.solve?.targetExploitability;

  return (
    <div className="panel p-5">
      <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
        <div>
          <dt className={TERM}>Match-ups</dt>
          <dd className="mt-1 text-[var(--ink-primary)]">
            {matchups.length}: {joinWithAnd(matchups.map((m) => raiserTitle(m).toLowerCase()))}, each against the big
            blind
          </dd>
        </div>
        <div>
          <dt className={TERM}>Flops</dt>
          <dd className="mt-1 text-[var(--ink-primary)]">
            {manifest.flops.length} per match-up, {solves} solves in all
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
        <ul className="mt-2 flex flex-col gap-1.5">
          {describeLibraryTree(manifest.tree, { pct: manifest.solve.rakePct, capBb: manifest.solve.rakeCapBb }).map(
            (line) => (
              <li key={line}>{line}</li>
            ),
          )}
        </ul>
      </div>
    </div>
  );
}
