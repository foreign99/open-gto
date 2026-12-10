import type { PreflopDataset } from '@schema/preflop.types';
import { Fragment } from 'react';
import { tableSizeWord } from '../table/TableSizeSwitch';
import { ExternalLink } from './AboutSection';
import { ENGINE_REPO_URL, forkCommitUrl, joinWithAnd, solvedProvenance } from './format';

/**
 * Who wrote the engine behind the opening charts, and the fork commit each solved table size
 * was computed at. A table size whose charts are still placeholders is named as to come.
 */
export function EngineCredit({ datasets }: { datasets: readonly (PreflopDataset | null)[] }) {
  const loaded = datasets.filter((dataset) => dataset !== null);
  const solved = loaded.flatMap((dataset) => {
    const commit = solvedProvenance(dataset)?.forkCommit;
    return commit ? [{ format: dataset.format, commit }] : [];
  });
  const pending = loaded.filter((dataset) => solvedProvenance(dataset) === null).map((dataset) => tableSizeWord(dataset.format));
  return (
    <p>
      The opening charts {solved.length > 0 ? 'were' : 'are'} computed with{' '}
      <ExternalLink href={ENGINE_REPO_URL}>cfr-poker-lab</ExternalLink> by Morten Victor Nordbye
      {solved.length > 0 && ', using our public fork: '}
      {solved.map(({ format, commit }, index) => (
        <Fragment key={format}>
          {index > 0 && (index === solved.length - 1 ? ' and ' : ', ')}
          the {tableSizeWord(format)} charts at{' '}
          <ExternalLink href={forkCommitUrl(commit)}>commit {commit}</ExternalLink>
        </Fragment>
      ))}
      .{solved.length > 0 && pending.length > 0 && ` The ${joinWithAnd(pending)} charts will be computed the same way.`} Both
      projects are also AGPL.
    </p>
  );
}
