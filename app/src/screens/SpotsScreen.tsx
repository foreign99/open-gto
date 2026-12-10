import { useState } from 'react';
import { SpotCard } from '../components/spots/SpotCard';
import { groupedSpots, orderedSpots, spotPlace, SPOTS } from '../lib/spots';
import { isSpotDone, loadSpotsProgress } from '../lib/spots-progress';
import { routeHref } from '../shell/routes';
import { usePageTitle } from '../shell/usePageTitle';
import '../styles/spots.css';

/**
 * The common spots at `#/spots`: three groups in the order a learner should meet them, each
 * spot a card with its board, its setup and whether the player has answered it.
 */
const SPOT_IDS = SPOTS.spots.map((spot) => spot.id);

export function SpotsScreen() {
  usePageTitle('Common spots');
  const [progress] = useState(() => loadSpotsProgress(SPOT_IDS));
  const total = orderedSpots().length;
  const doneCount = orderedSpots().filter((spot) => isSpotDone(progress, spot.id)).length;

  return (
    <main className="page spots-page pb-12 pt-8 sm:pt-14">
      <header className="spots-head">
        <p className="eyebrow">Learn</p>
        <h1 className="display mt-4 text-[2.25rem] text-[var(--ink-primary)] sm:text-[3rem]">Common spots</h1>
        <p className="spots-lede">Situations after the flop that come up again and again. Pick an action, then see what our solve does.</p>
        <p className="spots-count" role="status">
          {doneCount} of {total} done. Your progress stays in this browser.
        </p>
      </header>
      {groupedSpots().map(({ group, spots }) => (
        <section key={group.id} aria-labelledby={`group-${group.id}`} className="spots-group">
          <h2 id={`group-${group.id}`}>{group.title}</h2>
          <ul className="spots-grid">
            {spots.map((spot) => (
              <SpotCard key={spot.id} spot={spot} number={spotPlace(spot.id).number} done={isSpotDone(progress, spot.id)} />
            ))}
          </ul>
        </section>
      ))}
      <a href={routeHref('/learn')} className="focus-ring btn-quiet spots-back">
        Back to the charts
      </a>
    </main>
  );
}
