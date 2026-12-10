import type { Spot } from '@schema/spots.types';
import { Check } from 'lucide-react';
import { boardNumbers, cardsText, variationsOf } from '../../lib/spots';
import { routeHref } from '../../shell/routes';
import { MiniCards } from '../explore/Cards';
import { TruthChip } from '../truth/TruthChip';

interface SpotCardProps {
  spot: Spot;
  number: number;
  done: boolean;
}

/** The two hole cards as numbers for the small cards (rank and suit in the same order as the board). */
function heroNumbers(hero: readonly string[]): number[] {
  return boardNumbers(hero);
}

/**
 * One spot in the list: the title, the board and the hand as small cards, the one-line setup and
 * whether the player has answered it. The whole card is one link.
 */
export function SpotCard({ spot, number, done }: SpotCardProps) {
  const variations = variationsOf(spot).length;
  return (
    <li className="spot-card-item">
      <a href={routeHref('/spots', spot.id)} className="spot-card focus-ring" data-done={done || undefined}>
        <span className="spot-card-top">
          <TruthChip truth="solver" />
          <span className="spot-card-n">Spot {number}</span>
        </span>
        <span className="spot-card-cards">
          <MiniCards cards={boardNumbers(spot.board)} />
          <span aria-hidden="true" className="spot-card-gap" />
          <MiniCards cards={heroNumbers(spot.hero)} />
        </span>
        <span className="sr-only">
          Board {cardsText(spot.board)}. Your hand {cardsText(spot.hero)}.{' '}
        </span>
        <span className="spot-card-title">{spot.title}</span>
        <span className="spot-card-setup">{spot.setup}</span>
        <span className="spot-card-foot">
          <span>{variations === 0 ? '' : variations === 1 ? '1 variation' : `${variations} variations`}</span>
          {done ? (
            <span className="spot-card-state spot-card-done">
              <Check aria-hidden="true" strokeWidth={2} />
              Done
            </span>
          ) : (
            <span className="spot-card-state">Not done</span>
          )}
        </span>
      </a>
    </li>
  );
}
