import { useEffect, useMemo, useRef, useState } from 'react';
import type { Hand, Street } from '@schema/hand.types';
import { ActionLog, type LogItem } from '../components/hands/ActionLog';
import { HandTable, type TableMotion } from '../components/hands/HandTable';
import { tableModel } from '../components/hands/table-model';
import { cardsLabel } from '../lib/hand-builder/cards';
import { actionLine, dateLabel, moneyText, namerFor, namesOf, resultText, summarise } from '../lib/hand-builder/describe';
import { isTextEntry } from '../lib/hand-builder/keys';
import { handStore } from '../lib/hand-builder/store';
import { computeResults, displayUnitOf, potTotal, replayHand } from '../lib/hands';
import { navigate } from '../shell/routes';
import { usePageTitle } from '../shell/usePageTitle';
import '../styles/hands.css';

const BOARD_WORD: Readonly<Record<Street, string>> = { preflop: '', flop: 'The flop', turn: 'The turn', river: 'The river' };
/** One step of Play every 1.2 s. */
const PLAY_MS = 1200;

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

  if (!hand) return <main className="page hand-page">{hand === undefined && <p className="hb-muted">Opening the hand.</p>}</main>;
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
  const [playing, setPlaying] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [gone, setGone] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const motionRef = useRef<TableMotion>({ motion: 'none' });
  const last = replay.steps.length;

  const deleteButton = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);
  useEffect(() => {
    if (confirming) keep.current?.focus();
    // "Keep it" leaves the page with the question, so focus goes back to Delete.
    else if (wasConfirming.current) deleteButton.current?.focus();
    wasConfirming.current = confirming;
  }, [confirming]);

  /** Moves to a step. One step forward plays its motion; anything else cross-fades. */
  const go = (next: number, forward = false) => {
    const to = Math.max(0, Math.min(last, next));
    const action = to > 0 ? replay.steps[to - 1] : null;
    motionRef.current =
      forward && to === step + 1 && action ? { motion: 'replay', last: action.kind === 'action' ? { act: action.action.act, seat: action.action.seat } : undefined } : { motion: 'fade' };
    setStep(to);
  };
  const stop = () => setPlaying(false);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setStep((now) => {
        if (now >= last) {
          setPlaying(false);
          return now;
        }
        const action = replay.steps[now];
        motionRef.current = { motion: 'replay', last: action.kind === 'action' ? { act: action.action.act, seat: action.action.seat } : undefined };
        return now + 1;
      });
    }, PLAY_MS);
    return () => window.clearInterval(timer);
  }, [playing, last, replay.steps]);

  useEffect(() => {
    if (step >= last) setPlaying(false);
  }, [step, last]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isTextEntry(event.target) || (event.target as HTMLElement).tagName === 'INPUT') return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const moves: Record<string, () => void> = {
        ArrowRight: () => go(step + 1, true),
        ArrowLeft: () => go(step - 1),
        Home: () => go(0),
        End: () => go(last),
      };
      if (event.key in moves) {
        event.preventDefault();
        stop();
        moves[event.key]();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, last, replay.steps]);

  // A phone pads the page by the real height of the fixed step bar.
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const set = () => document.documentElement.style.setProperty('--bar-h', `${el.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => {
      ro.disconnect();
      document.documentElement.style.removeProperty('--bar-h');
    };
  }, []);

  if (replay.error || replay.states.length === 0) {
    return (
      <main className="page hand-page">
        <h1 className="hb-title">Replay</h1>
        <p className="hb-err is-bad" role="alert">
          This hand does not play through: {replay.error?.reason ?? 'it cannot be dealt'}.
        </p>
        <a className="hb-btn btn-quiet focus-ring" href="#/hands">
          Your hands
        </a>
      </main>
    );
  }

  const state = replay.states[step];
  const unit = displayUnitOf(hand.game);
  const current = step > 0 ? replay.steps[step - 1] : null;
  const heroSeat = summary.heroSeat ?? hand.seats[0].seat;
  const atEnd = step === last;
  const winners = atEnd && results?.resolved ? [...new Set(results.pots.flatMap((pot) => pot.winners ?? []))] : [];
  const faces: Record<number, readonly string[]> = {};
  if (atEnd) hand.showdown.shown.forEach((shown) => shown.cards && (faces[shown.seat] = shown.cards));
  const acting = current?.kind === 'action' ? current.action.seat : null;
  const model = tableModel({
    state,
    unit,
    names,
    hero: heroSeat,
    started: true,
    acting,
    heroCards: summary.heroCards,
    heroShow: true,
    boardTotal: state.board.length,
    faces,
    winners,
    ariaFor: (seat, plain) => `${plain.replace('. Skip to this seat', '')}${acting === seat ? ', just acted' : ''}`,
  });

  let says = 'Start. The blinds are posted.';
  if (current?.kind === 'action') says = `${actionLine(replay.states[step - 1], current.action, namer, false, unit)}.`;
  else if (current) says = `${BOARD_WORD[current.street]}: ${cardsLabel(current.cards)}.`;

  const log: LogItem[] = replay.steps.flatMap((item, index) =>
    item.kind === 'action'
      ? [{ step: index + 1, street: item.street, text: actionLine(replay.states[index], item.action, namer, true, unit), long: actionLine(replay.states[index], item.action, namer, false, unit) }]
      : [],
  );
  const count = step === 0 ? 'Start' : current?.kind === 'board' ? BOARD_WORD[current.street] : `Step ${step} of ${last}`;
  const noteText = hand.notes.trim();

  const remove = async () => {
    try {
      await handStore().remove(hand.id);
    } catch {
      return setDeleteError('The browser would not delete this hand.');
    }
    setGone(true);
    navigate('/hands');
  };

  if (gone) return <main className="page hand-page" />;

  return (
    <main className="page hand-page hb-page hb-replay">
      <div className="hb-grid">
        <div className="hb-tablecol">
          <h1 className="sr-only">{`Replay: ${summary.title}`}</h1>
          <div className="hb-tablewrap">
            <HandTable model={model} motionRef={motionRef} label={`The table at step ${step} of ${last}. ${says}`} />
          </div>
          <p className="hb-says" aria-live="polite" data-testid="says">
            {says}
          </p>
          <div className="hb-steps" role="group" aria-label="Step through the hand" ref={bar}>
            <div className="hb-slider">
              <input
                type="range"
                className="hb-range focus-ring"
                min={0}
                max={last}
                value={step}
                aria-label="Step"
                aria-valuetext={count}
                onChange={(event) => {
                  stop();
                  go(Number(event.target.value));
                }}
              />
              <output className="hb-count">{count}</output>
            </div>
            <div className="hb-btns">
              <button
                type="button"
                className="hb-btn btn-quiet focus-ring"
                aria-keyshortcuts="ArrowLeft"
                disabled={step === 0}
                onClick={() => {
                  stop();
                  go(step - 1);
                }}
              >
                Back
              </button>
              <button
                type="button"
                className="hb-btn btn-metal focus-ring"
                aria-pressed={playing}
                onClick={() => {
                  if (playing) return stop();
                  if (step >= last) go(0);
                  setPlaying(true);
                }}
              >
                {playing ? 'Pause' : 'Play'}
              </button>
              <button
                type="button"
                className="hb-btn btn-quiet focus-ring"
                aria-keyshortcuts="ArrowRight"
                disabled={step === last}
                onClick={() => {
                  stop();
                  go(step + 1, true);
                }}
              >
                Next
              </button>
            </div>
          </div>
        </div>
        <div className="hb-side">
          <section className="hb-sec hb-panelbox" aria-labelledby="hb-log-h">
            <h2 id="hb-log-h">Actions</h2>
            <div className="hb-logscroll">
              <ActionLog
                items={log}
                current={step}
                follow="current"
                onJump={(next) => {
                  stop();
                  go(next);
                }}
              />
            </div>
          </section>
          <section className="hb-sec hb-panelbox" aria-labelledby="hb-res-h">
            <h2 id="hb-res-h">Result</h2>
            <p className="hb-big" data-testid="result">
              {summary.net === null
                ? resultText(hand, null)
                : summary.net > 0
                  ? `You won ${moneyText(summary.net, unit)}`
                  : summary.net < 0
                    ? `You lost ${moneyText(-summary.net, unit)}`
                    : 'You broke even'}
            </p>
            <p className="hb-muted">Before rake</p>
            {atEnd && (
              <p className="hb-muted font-num" data-testid="final-pot">
                {`Final pot ${moneyText(potTotal(state), unit)}`}
              </p>
            )}
            <p className="hb-muted">{[summary.seatLine, dateLabel(hand.playedOn)].filter(Boolean).join('. ')}</p>
          </section>
          {(noteText || hand.tags.length > 0) && (
            <section className="hb-sec hb-panelbox" aria-labelledby="hb-note-h">
              <h2 id="hb-note-h">Note and tags</h2>
              {noteText && <p className="hb-note-text">{noteText}</p>}
              {hand.tags.length > 0 && (
                <ul className="hb-taglist" aria-label="Tags">
                  {hand.tags.map((tag) => (
                    <li key={tag} className="hb-tagchip">
                      {tag}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
          <div className="hb-btnrow">
            <a className="hb-btn btn-quiet focus-ring" href="#/hands">
              Your hands
            </a>
            {!confirming && (
              <button ref={deleteButton} type="button" className="hb-btn hb-danger focus-ring" onClick={() => setConfirming(true)}>
                Delete
              </button>
            )}
          </div>
          {confirming && (
            <div className="hb-inline" role="group" aria-label="Confirm delete">
              <p className="hb-confirm-text">Delete this hand from this browser? This cannot be undone.</p>
              <div className="hb-btnrow">
                <button type="button" className="hb-btn hb-danger focus-ring" onClick={remove}>
                  Delete hand
                </button>
                <button ref={keep} type="button" className="hb-btn btn-quiet focus-ring" onClick={() => setConfirming(false)}>
                  Keep it
                </button>
              </div>
            </div>
          )}
          {deleteError && (
            <p className="hb-err is-bad" role="alert">
              {deleteError}
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
