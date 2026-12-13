import { useCallback, useMemo, useState } from 'react';
import { HandChart } from '../components/handplay/HandChart';
import { HandPicked } from '../components/handplay/HandPicked';
import { HandSeats } from '../components/handplay/HandSeats';
import { HandSpot } from '../components/handplay/HandSpot';
import { HandTypes } from '../components/handplay/HandTypes';
import { WalkTable } from '../components/walk/WalkTable';
import { useWalkSource } from '../components/walk/useWalkSource';
import { useStoredChartStyle } from '../components/preflop/useStoredChartStyle';
import { DEFAULT_PLAY_LINE, playHand, type PlayAction, type PlaySource } from '../lib/hand-play';
import { playTableView } from '../lib/hand-play-view';
import { handTypeById } from '../lib/hand-types';
import { seatSubject } from '../lib/vs-raise-labels';
import { PlaceholderBanner } from '../shell/PlaceholderBanner';
import { usePageTitle } from '../shell/usePageTitle';
import '../styles/hand-play.css';
import '../styles/learn.css';
import '../styles/vs-raise.css';
import '../styles/walk.css';

const TITLE = 'Play a hand';
const FIRST_HAND = 'AJo';

/** One six-player hand, played seat by seat from the charts. The three columns are the hand, the chart and the table with its numbers. */
export function HandPlayScreen() {
  usePageTitle(TITLE);
  const loaded = useWalkSource('6max', 2.5);
  if (loaded.status === 'loading') {
    return (
      <main className="page learn-page">
        <h1 className="learn-title">{TITLE}</h1>
        <p role="status" className="learn-hint mt-3">
          Loading charts
        </p>
      </main>
    );
  }
  if (loaded.status === 'error' || !loaded.source.vsRaise) {
    const retry = loaded.status === 'error' ? loaded.retry : null;
    return (
      <main className="page learn-page">
        <h1 className="learn-title">{TITLE}</h1>
        <div className="learn-unavailable panel mt-4" role="alert">
          <p className="learn-unavailable-title">The charts did not load</p>
          <p className="learn-hint">Check your connection and try again.</p>
          {retry && (
            <button type="button" onClick={retry} className="practise-btn btn-quiet focus-ring mt-3 px-4">
              Try again
            </button>
          )}
        </div>
      </main>
    );
  }
  const source: PlaySource = { opening: loaded.source.opening, vsRaise: loaded.source.vsRaise, held: loaded.source.held };
  return (
    <>
      <PlaceholderBanner dataset={loaded.dataset} className="learn-notice" />
      <Play source={source} />
    </>
  );
}

function Play({ source }: { source: PlaySource }) {
  const [actions, setActions] = useState<readonly PlayAction[]>(DEFAULT_PLAY_LINE);
  const [selectedHand, setSelectedHand] = useState<string | null>(FIRST_HAND);
  const [typeId, setTypeId] = useState<string | null>(null);
  const [chartStyle, setChartStyle] = useStoredChartStyle();
  const state = useMemo(() => playHand(source, actions), [source, actions]);
  const table = useMemo(() => playTableView(state), [state]);
  const type = typeId ? handTypeById(typeId) : undefined;
  const isDimmed = useMemo(() => (type ? (hand: string) => !type.has(hand) : undefined), [type]);
  const node = state.node;

  const pick = useCallback(
    (stepIndex: number, action: PlayAction) => {
      setActions(state.actions.slice(0, stepIndex).concat(action));
      setTypeId(null);
    },
    [state.actions],
  );
  const reset = useCallback(() => {
    setActions([]);
    setTypeId(null);
  }, []);
  const announcement = node
    ? `${seatSubject(node.seat)} to act. ${node.title}.`
    : `${state.end?.title ?? 'The hand is over'}. ${state.end?.detail ?? ''}`;

  return (
    <main className="hp-page">
      <h1 className="sr-only">{TITLE}</h1>
      <p role="status" className="sr-only">
        {announcement}
      </p>
      <div className="hp-trio">
        <div className="hp-col hp-col-left">
          <HandSeats state={state} onPick={pick} onStartOver={reset} />
          <HandSpot state={state} />
        </div>
        <div className="hp-col hp-col-mid">
          {node ? (
            <HandChart
              node={node}
              chartStyle={chartStyle}
              onChartStyle={setChartStyle}
              selectedHand={selectedHand}
              onSelectHand={setSelectedHand}
              isDimmed={isDimmed}
            />
          ) : (
            <section aria-labelledby="hp-over-heading" className="hp-panel hp-chart hp-over" data-kind={state.end?.kind}>
              <h2 id="hp-over-heading" className="hp-h">
                {state.end?.title}
              </h2>
              <p className="hp-note">{state.end?.detail}</p>
              <p className="hp-note">Pick a different action on any seat, or start over, to see a chart.</p>
            </section>
          )}
        </div>
        <div className="hp-col hp-col-right">
          <section aria-label="The table" className="hp-panel hp-table">
            <WalkTable view={table} />
          </section>
          {node && <HandPicked node={node} hand={selectedHand} />}
          {node && <HandTypes chart={node.ref} kind={node.kind} selected={typeId} onSelect={setTypeId} />}
        </div>
      </div>
    </main>
  );
}
