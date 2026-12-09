import { useEffect, useMemo, useRef, useState } from 'react';
import type { Hand, Street } from '@schema/hand.types';
import { ActionLog, type LogItem } from '../components/hands/ActionLog';
import { HandTable } from '../components/hands/HandTable';
import { StepControl } from '../components/hands/StepControl';
import { actionOrder, seatViews } from '../components/hands/table-view';
import { cardsLabel } from '../lib/hand-builder/cards';
import { actionLine, bb, dateLabel, namerFor, namesOf, resultText, summarise } from '../lib/hand-builder/describe';
import { handStore } from '../lib/hand-builder/store';
import { computeResults, potTotal, replayHand } from '../lib/hands';
import { navigate } from '../shell/routes';
import { isTextEntry } from '../lib/hand-builder/keys';
import { usePageTitle } from '../shell/usePageTitle';
import '../styles/hands.css';

const STREET_WORD: Readonly<Record<Street, string>> = { preflop: 'Preflop', flop: 'Flop', turn: 'Turn', river: 'River' };
const BOARD_WORD: Readonly<Record<Street, string>> = { preflop: '', flop: 'The flop', turn: 'The turn', river: 'The river' };

/** `#/hands/<id>`: one saved hand, stepped through. */
export function HandReplayScreen({ handId }: { handId: string }) {
  const [hand, setHand] = useState<Hand | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    handStore()
      .load(handId)
      .then(
        (stored) => live && setHand(stored?.hand ?? null),
        () => live && setHand(null),
      );
    return () => {
      live = false;
    };
  }, [handId]);

  useEffect(() => {
    if (hand === null) navigate('/hands', { replace: true });
  }, [hand]);

  if (!hand) return <main className="page hand-page">{hand === undefined && <p className="hand-muted">Opening the hand.</p>}</main>;
  return <Replay hand={hand} />;
}

function Replay({ hand }: { hand: Hand }) {
  const summary = useMemo(() => summarise(hand), [hand]);
  usePageTitle(`Replay: ${summary.title}`);
  const replay = useMemo(() => replayHand(hand), [hand]);
  const results = useMemo(() => computeResults(hand), [hand]);
  const names = useMemo(() => namesOf(hand), [hand]);
  const namer = useMemo(() => namerFor(names), [names]);
  const [step, setStep] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [gone, setGone] = useState(false);
  const keep = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (confirming) keep.current?.focus();
  }, [confirming]);
  const last = replay.steps.length;
  const go = (next: number) => setStep(Math.max(0, Math.min(last, next)));

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isTextEntry(event.target)) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const moves: Record<string, number> = { ArrowRight: step + 1, ArrowLeft: step - 1, Home: 0, End: last };
      if (event.key in moves) {
        event.preventDefault();
        go(moves[event.key]);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, last]);

  if (replay.error || replay.states.length === 0) {
    return (
      <main className="page hand-page">
        <h1 className="hand-title">Replay</h1>
        <p className="hand-error" role="alert">
          This hand does not play through: {replay.error?.reason ?? 'it cannot be dealt'}.
        </p>
        <a className="hand-chip focus-ring" href="#/hands">
          Your hands
        </a>
      </main>
    );
  }

  const state = replay.states[step];
  const current = step > 0 ? replay.steps[step - 1] : null;
  const heroSeat = summary.heroSeat ?? hand.seats[0].seat;
  const atEnd = step === last;
  const winners = atEnd && results?.resolved ? [...new Set(results.pots.flatMap((pot) => pot.winners ?? []))] : [];
  const order = actionOrder(hand.seats.map((seat) => seat.seat), hand.button);

  let says = 'Start. The blinds are posted.';
  if (current?.kind === 'action') says = `${actionLine(replay.states[step - 1], current.action, namer)}.`;
  else if (current) says = `${BOARD_WORD[current.street]}: ${cardsLabel(current.cards)}.`;

  const log: LogItem[] = replay.steps.flatMap((item, index) =>
    item.kind === 'action'
      ? [{ step: index + 1, street: item.street, text: actionLine(replay.states[index], item.action, namer, true), long: actionLine(replay.states[index], item.action, namer) }]
      : [],
  );
  const jumps = (['preflop', 'flop', 'turn', 'river'] as const).flatMap((street): { street: Street; step: number }[] => {
    if (street === 'preflop') return [{ street, step: 0 }];
    const index = replay.steps.findIndex((item) => item.kind === 'board' && item.street === street);
    return index < 0 ? [] : [{ street, step: index + 1 }];
  });
  const streetNow = jumps.filter((jump) => jump.step <= step).pop()?.street ?? 'preflop';
  const text = step === 0 ? 'Start' : current?.kind === 'board' ? BOARD_WORD[current.street] : `Step ${step} of ${last}`;
  const acting = current?.kind === 'action' ? current.action.seat : null;
  const noteText = hand.notes.trim();

  const remove = async () => {
    await handStore().remove(hand.id);
    setGone(true);
    navigate('/hands');
  };

  if (gone) return <main className="page hand-page" />;

  return (
    <main className="page hand-page">
      <h1 className="hand-title">{summary.title}</h1>
      <p className="hand-muted">{[summary.seatLine, dateLabel(hand.playedOn)].filter(Boolean).join('. ')}</p>
      <div className="hand-stage" data-step="replay">
        <div className="hand-stage-table">
          <HandTable
            order={order}
            seats={seatViews(state, names, summary.heroSeat, { winners, acting })}
            heroSeat={heroSeat}
            pot={`Pot ${bb(potTotal(state))}`}
            board={state.board}
            heroCards={summary.heroCards}
            label={`The table at step ${step} of ${last}. ${says}`}
          />
          <p className="hand-says" aria-live="polite" data-testid="says">
            {says}
          </p>
          <StepControl step={step} last={last} text={text} onStep={go} />
          <div className="hand-row hand-jumps" role="group" aria-label="Jump to a street">
            {jumps.map((jump) => (
              <button
                key={jump.street}
                type="button"
                className="hand-chip focus-ring"
                aria-pressed={streetNow === jump.street}
                onClick={() => go(jump.step)}
              >
                {STREET_WORD[jump.street]}
              </button>
            ))}
          </div>
        </div>
        <div className="hand-stage-panel">
          <section className="hand-section" aria-labelledby="hand-res-h">
            <h2 id="hand-res-h" className="hand-panel-title">
              Result
            </h2>
            <p className="hand-result" data-testid="result">
              {summary.net === null ? resultText(hand, null) : summary.net > 0 ? `You won ${bb(summary.net)}` : summary.net < 0 ? `You lost ${bb(-summary.net)}` : 'You broke even'}
            </p>
            <p className="hand-muted">Before rake</p>
            {atEnd && (
              <p className="hand-muted font-num" data-testid="final-pot">
                {`Final pot ${bb(potTotal(state))}`}
              </p>
            )}
          </section>
          <section className="hand-section" aria-labelledby="hand-log-h">
            <h2 id="hand-log-h" className="hand-panel-title">
              Actions
            </h2>
            <ActionLog items={log} current={step} onJump={go} />
          </section>
          {(noteText || hand.tags.length > 0) && (
            <section className="hand-section" aria-labelledby="hand-note-h">
              <h2 id="hand-note-h" className="hand-panel-title">
                Note
              </h2>
              {noteText && <p className="hand-note-text">{noteText}</p>}
              {hand.tags.length > 0 && (
                <ul className="hand-tag-list" aria-label="Tags">
                  {hand.tags.map((tag) => (
                    <li key={tag} className="hand-tag">
                      {tag}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
          <div className="hand-row">
            <a className="hand-chip focus-ring" href="#/hands">
              Your hands
            </a>
            {!confirming && (
              <button type="button" className="hand-chip hand-chip-danger focus-ring" onClick={() => setConfirming(true)}>
                Delete
              </button>
            )}
          </div>
          {confirming && (
            <div className="hand-inline" role="group" aria-label="Confirm delete">
              <p className="hand-confirm-text">Delete this hand from this browser? This cannot be undone.</p>
              <div className="hand-row">
                <button type="button" className="hand-chip hand-chip-danger focus-ring" onClick={remove}>
                  Delete hand
                </button>
                <button ref={keep} type="button" className="hand-chip focus-ring" onClick={() => setConfirming(false)}>
                  Keep it
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
