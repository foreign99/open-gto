import type { OtherHand, SpotOption } from '@schema/spots.types';
import { shortLabel, wholePercent } from '../../lib/spots';
import { SuitText } from '../drill/PlayingCard';

interface OtherHandsProps {
  hands: readonly OtherHand[];
  options: readonly SpotOption[];
  /** The id of the heading above the list, for its spoken name. */
  headingId: string;
}

/** Hands that play the node differently: the hand, the content's clause and each action's share. */
export function OtherHands({ hands, options, headingId }: OtherHandsProps) {
  return (
    <ul aria-labelledby={headingId} className="spot-hands">
      {hands.map((hand) => (
        <li key={hand.hand} className="spot-hand">
          <span className="spot-hand-name font-num">{hand.hand}</span>
          <span className="spot-hand-clause">
            <SuitText text={hand.clause}  />
          </span>
          <span className="spot-hand-freq">
            {options.map((option) => (
              <span key={option.action}>
                {shortLabel(option.label)} <b>{wholePercent(hand.freq[option.action] ?? 0)}%</b>
              </span>
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}
