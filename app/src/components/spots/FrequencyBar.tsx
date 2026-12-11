import type { ActionFrequencies } from '@schema/spots.types';
import { ROUNDING_NOTE, roundedFiguresMissHundred, tonesOf, wholePercent, type NamedOption } from '../../lib/spots';

interface FrequencyBarProps {
  options: readonly NamedOption[];
  freq: ActionFrequencies;
  /** The action the player picked, marked in the key. */
  pick?: string | null;
  /** The action the solve plays most often, marked in the key. */
  top?: string;
  /** What the bar shows, for the spoken name: "How often the solve plays each action". */
  name: string;
}

/** Segments narrower than this share are left out of the bar; the key still lists them. */
const MIN_SEGMENT = 0.005;
/** A segment at least this wide carries its own percentage. */
const LABEL_MIN = 0.12;

/**
 * One bar for the solve's actions, with a key under it that gives every action its name and its
 * whole-number percentage. The bar is one picture with a spoken name that lists the percentages;
 * the key repeats them as text, and a segment is never told apart by colour alone.
 */
export function FrequencyBar({ options, freq, pick = null, top, name }: FrequencyBarProps) {
  const tones = tonesOf(options);
  const spoken = options.map((option) => `${option.text} ${wholePercent(freq[option.action] ?? 0)}%`).join(', ');
  return (
    <div className="fbar-wrap">
      <div role="img" aria-label={`${name}: ${spoken}`} className="fbar">
        {options.map((option) => {
          const share = freq[option.action] ?? 0;
          if (share < MIN_SEGMENT) return null;
          return (
            <span key={option.action} className="fbar-seg" data-tone={tones.get(option.action)} style={{ flexGrow: share, flexBasis: 0 }}>
              {share >= LABEL_MIN && <span className="fbar-seg-text">{wholePercent(share)}%</span>}
            </span>
          );
        })}
      </div>
      <ul className="fkey" aria-label={`${name}, as a list`}>
        {options.map((option) => {
          const share = freq[option.action] ?? 0;
          return (
            <li key={option.action} className="fkey-row">
              <span aria-hidden="true" className="fkey-swatch" data-tone={tones.get(option.action)} />
              <span className="fkey-name">
                {option.name}
                {option.amount && <span className="spot-amount"> ({option.amount})</span>}
              </span>
              {top === option.action && <span className="fkey-tag">Most often</span>}
              {pick === option.action && <span className="fkey-tag fkey-tag-pick">Your pick</span>}
              <b className="fkey-pct">{wholePercent(share)}%</b>
            </li>
          );
        })}
      </ul>
      {roundedFiguresMissHundred(options, freq) && <p className="fkey-note">{ROUNDING_NOTE}</p>}
    </div>
  );
}
