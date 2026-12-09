import { DEFAULT_OPEN_SIZE_BB } from '@schema/preflop.types';
import { Check } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { findOpenChart } from '../../lib/charts';
import { openingSeats } from '../../lib/preflop';
import { routeHref, type RoutePath } from '../../shell/routes';
import { useOpeningDataset } from '../../shell/useOpeningDataset';
import { HandCards } from '../drill/PlayingCard';
import { PreflopMatrix } from '../PreflopMatrix';
import { MiniTable } from './MiniTable';

const NINE_SEATS: readonly string[] = [...openingSeats('9max'), 'BB'];

const doNothing = () => {};

/** Decoration inside a tile: hidden from assistive technology and never focusable. */
function TileArt({ className, children }: { className: string; children: ReactNode }) {
  return (
    <div className={`landing-tile-art ${className}`} aria-hidden="true" inert>
      {children}
    </div>
  );
}

interface TileCopyProps {
  eyebrow: ReactNode;
  title: string;
  text: string;
}

function TileCopy({ eyebrow, title, text }: TileCopyProps) {
  return (
    <div className="landing-tile-copy">
      <span className="eyebrow">{eyebrow}</span>
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  );
}

interface LinkTileProps {
  to: RoutePath;
  className: string;
  children: ReactNode;
}

function LinkTile({ to, className, children }: LinkTileProps) {
  return (
    <a href={routeHref(to)} className={`focus-ring landing-tile panel ${className}`}>
      {children}
    </a>
  );
}

/** Two cards on the felt, the two answer buttons and a grade, as in a drill. */
function PractiseArt() {
  return (
    <TileArt className="landing-practise-art">
      <div className="landing-art-cards">
        <HandCards
          faces={[
            { rank: 'A', suit: 'h' },
            { rank: 'K', suit: 'h' },
          ]}
        />
      </div>
      <div className="landing-art-buttons">
        <span className="landing-art-fold">Fold</span>
        <span className="landing-art-raise">Raise to 2.5bb</span>
      </div>
      <span className="landing-art-grade">
        <Check />
        Best
      </span>
    </TileArt>
  );
}

/** A small copy of the button's opening chart. */
function LearnArt() {
  const dataset = useOpeningDataset('6max');
  const chart = dataset ? findOpenChart(dataset, 'BTN', DEFAULT_OPEN_SIZE_BB) : undefined;
  return (
    <TileArt className="landing-learn-art">
      {chart && (
        <PreflopMatrix
          hands={chart.hands}
          showExact={false}
          selectedHand={null}
          opensDialog={false}
          onSelectHand={doNothing}
          label="Opening chart for the button"
          readOnly
        />
      )}
    </TileArt>
  );
}

const STRATEGY_BARS: readonly { group: string; check: number; small: number }[] = [
  { group: 'Top pair', check: 58, small: 23 },
  { group: 'Draws', check: 8, small: 25 },
  { group: 'Air', check: 56, small: 23 },
];

/** Three hand groups with how often each checks, bets small or bets big. */
function ExploreArt() {
  return (
    <TileArt className="landing-explore-art">
      {STRATEGY_BARS.map(({ group, check, small }) => (
        <div key={group} className="landing-xbar">
          <span>{group}</span>
          <i style={{ '--check': `${check}%`, '--small': `${small}%` } as CSSProperties} />
        </div>
      ))}
      <ul className="landing-xlegend">
        <li>
          <i className="landing-key-check" />
          Check
        </li>
        <li>
          <i className="landing-key-small" />
          Bet small
        </li>
        <li>
          <i className="landing-key-big" />
          Bet big
        </li>
      </ul>
    </TileArt>
  );
}

const LOCAL_STATS: readonly { figure: string; unit: string }[] = [
  { figure: '0', unit: 'accounts' },
  { figure: '∞', unit: 'hands' },
  { figure: '$0', unit: 'forever' },
];

/** The study modes as a bento of tiles. Tiles that lead somewhere are links. */
export function FeatureGrid() {
  return (
    <div className="landing-bento">
      <LinkTile to="/practise" className="landing-tile-practise">
        <PractiseArt />
        <TileCopy
          eyebrow="Practise"
          title="Two cards, one decision"
          text="You get a seat and a hand, then raise or fold. Each answer shows how often the solver makes the same choice, and why."
        />
      </LinkTile>
      <LinkTile to="/learn" className="landing-tile-learn">
        <LearnArt />
        <TileCopy
          eyebrow="Learn"
          title="Every seat, every hand"
          text="Opening charts for six and nine players, with a short reason for each hand."
        />
      </LinkTile>
      <LinkTile to="/explore" className="landing-tile-explore">
        <ExploreArt />
        <TileCopy
          eyebrow={
            <>
              Explore <em className="landing-soon">Preview</em>
            </>
          }
          title="The flop, turn and river"
          text="What the solver does after the flop, grouped by hand strength."
        />
      </LinkTile>
      <div className="landing-tile panel landing-tile-seats">
        <TileArt className="landing-seats-art">
          <MiniTable seats={NINE_SEATS} lit="LJ" centre="9 players" />
        </TileArt>
        <TileCopy eyebrow="Tables" title="Six seats or nine" text="Switch table size on the charts and in the drill." />
      </div>
      <div className="landing-tile panel landing-tile-local">
        <TileCopy
          eyebrow="Private"
          title="Nothing leaves your device"
          text="No sign-up and no tracking. Your progress is kept in this browser."
        />
        <ul className="landing-local-stats">
          {LOCAL_STATS.map(({ figure, unit }) => (
            <li key={unit}>
              <b>{figure}</b>
              <span>{unit}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
