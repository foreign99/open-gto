import { useCallback, useEffect, useMemo, useState } from 'react';
import { Undo2 } from 'lucide-react';
import type { ActionKind } from '@schema/hand.types';
import { ActionBar, ACTION_KEYS } from '../components/hands/ActionBar';
import { ActionLog, type LogItem } from '../components/hands/ActionLog';
import { CardPicker } from '../components/hands/CardPicker';
import { SaveBlock, ShowdownPanel, type SaveDetails } from '../components/hands/EndPanel';
import { HandTable } from '../components/hands/HandTable';
import { SetupPanel } from '../components/hands/SetupPanel';
import { SizeSheet, type SizeChoice } from '../components/hands/SizeSheet';
import { seatViews } from '../components/hands/table-view';
import { SeatPicker } from '../components/table/SeatTable';
import { cardFromKeys } from '../lib/hand-builder/cards';
import { actionLine, bb, madeTitle, namerFor } from '../lib/hand-builder/describe';
import {
  act,
  buildHand,
  deal,
  draftHand,
  newEntry,
  newSetup,
  todayText,
  phaseOf,
  playOf,
  setShown,
  setupReady,
  setWinners,
  settlementOf,
  skip,
  type Entry,
  type EntryResult,
  type EntrySetup,
} from '../lib/hand-builder/entry';
import { layoutFor, longName, seatNamed } from '../lib/hand-builder/layout';
import { presetsFor, situationOf, type SizeSpot } from '../lib/hand-builder/presets';
import { applyPrefs, loadHandPrefs, prefsFrom, saveHandPrefs } from '../lib/hand-builder/prefs';
import { handStore, newHandId } from '../lib/hand-builder/store';
import { cardsDue, fromHundredths, legalActions, liveSeats, potTotal } from '../lib/hands';
import { isTextEntry } from '../lib/hand-builder/keys';
import { usePageTitle } from '../shell/usePageTitle';
import { navigate, routeHref } from '../shell/routes';
import { heroNet } from '../lib/hand-builder/entry';
import '../styles/hands.css';
import '../styles/practise.css';

type Slot = 0 | 1 | null;

const STREET_WORD = { preflop: 'Preflop', flop: 'Flop', turn: 'Turn', river: 'River' } as const;

/** A key typed while a picker is open: a rank, then a suit. */
function useCardKeys(enabled: boolean, onCard: (card: string) => void): void {
  useEffect(() => {
    if (!enabled) return;
    let rank: string | null = null;
    let timer: number | undefined;
    const onKey = (event: KeyboardEvent) => {
      if (isTextEntry(event.target)) return;
      if (event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1) return;
      const key = event.key;
      if (rank === null) {
        if (cardFromKeys(key, 's')) {
          rank = key;
          window.clearTimeout(timer);
          timer = window.setTimeout(() => (rank = null), 2000);
        }
        return;
      }
      const card = cardFromKeys(rank, key);
      rank = null;
      if (card) {
        event.preventDefault();
        onCard(card);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      window.clearTimeout(timer);
    };
  }, [enabled, onCard]);
}

/** The hand entry screen: setup first, then the action seat by seat, then the end and the save. */
export function HandEntryScreen() {
  usePageTitle('New hand');
  const [prefs, setPrefs] = useState(loadHandPrefs);
  const [setup, setSetup] = useState<EntrySetup>(() => applyPrefs(newSetup(), prefs));
  const [entry, setEntry] = useState<Entry | null>(null);
  const [history, setHistory] = useState<Entry[]>([]);
  const [slot, setSlot] = useState<Slot>(0);

  const changeSetup = (next: EntrySetup) => {
    setSetup(next);
    if (!next.heroCards.includes(null)) setSlot(null);
  };

  const pickHeroCard = (card: string) => {
    if (slot === null) return;
    const cards: [string | null, string | null] = [setup.heroCards[0], setup.heroCards[1]];
    cards[slot] = card;
    const next = cards[0] === null ? 0 : cards[1] === null ? 1 : null;
    setSetup({ ...setup, heroCards: cards });
    setSlot(next);
  };
  useCardKeys(!entry && slot !== null, (card) => {
    const used = setup.heroCards.includes(card);
    if (!used) pickHeroCard(card);
  });

  const start = () => {
    const next = { ...prefs, ...prefsFrom(setup, prefs.lastPresets) };
    saveHandPrefs(next);
    setPrefs(next);
    setHistory([]);
    setEntry(newEntry(setup));
  };

  const layout = layoutFor(setup.tableSize);
  const hero = setup.heroSeat === null ? null : layout.names[setup.heroSeat];
  const names = layout.order.map((seat) => layout.names[seat]);

  if (!entry) {
    return (
      <main className="page hand-page">
        <h1 className="hand-title">New hand</h1>
        <div className="hand-stage" data-step="setup">
          <div className="hand-stage-table hand-setup-table">
            <SeatPicker
              legend="Your seat"
              name="hand-hero-seat"
              seats={names}
              value={hero ?? null}
              onSelect={(name) => changeSetup({ ...setup, heroSeat: seatNamed(layout, name) })}
              seatLabel={(name) => longName(name)}
            />
            <p className="hand-says" aria-live="polite">
              {hero ? `Your seat: ${longName(hero)}` : 'Tap your seat.'}
            </p>
          </div>
          <div className="hand-stage-panel">
            <SetupPanel
              setup={setup}
              onChange={changeSetup}
              slot={slot}
              onSlot={setSlot}
              onPickCard={pickHeroCard}
              ready={setupReady(setup)}
              onStart={start}
            />
          </div>
        </div>
      </main>
    );
  }

  return (
    <PlayView
      entry={entry}
      history={history}
      lastPresets={prefs.lastPresets}
      onPreset={(situation, key) => {
        const next = { ...prefs, lastPresets: { ...prefs.lastPresets, [situation]: key } };
        setPrefs(next);
        saveHandPrefs(next);
      }}
      onChange={(next) => {
        setHistory((now) => [...now, entry]);
        setEntry(next);
      }}
      onUndo={() => {
        const previous = history[history.length - 1];
        if (previous) {
          setHistory(history.slice(0, -1));
          setEntry(previous);
        } else setEntry(null);
      }}
      onAgain={() => {
        setEntry(null);
        setHistory([]);
        setSetup({ ...setup, heroSeat: null, heroCards: [null, null], playedOn: todayText() });
        setSlot(0);
      }}
    />
  );
}

interface PlayProps {
  entry: Entry;
  history: readonly Entry[];
  lastPresets: Record<string, string>;
  onPreset: (situation: string, key: string) => void;
  onChange: (entry: Entry) => void;
  onUndo: () => void;
  onAgain: () => void;
}

/** "You won 9 BB." for a result in hundredths of a big blind. */
function resultLine(net: number | null, early: boolean): string {
  if (early) return 'This hand ends early.';
  if (net === null) return '';
  return net > 0 ? `You won ${bb(net)}.` : net < 0 ? `You lost ${bb(-net)}.` : 'You broke even.';
}

function PlayView({ entry, lastPresets, onPreset, onChange, onUndo, onAgain }: PlayProps) {
  const { setup } = entry;
  const layout = layoutFor(setup.tableSize);
  const heroSeat = setup.heroSeat as number;
  const heroCards = setup.heroCards as readonly string[];
  const play = playOf(entry);
  const [sizing, setSizing] = useState(false);
  const [pending, setPending] = useState<string[]>([]);
  const [addFor, setAddFor] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [date, setDate] = useState(setup.playedOn);

  const state = play?.state ?? null;
  const phase = state ? phaseOf(entry, state) : 'stopped';
  const namer = useMemo(() => namerFor(layout.names), [layout]);
  const legal = state ? legalActions(state) : null;

  const apply = useCallback(
    (result: EntryResult) => {
      if (result.ok) {
        setProblem(null);
        setSizing(false);
        setPending([]);
        onChange(result.entry);
      } else setProblem(result.reason);
    },
    [onChange],
  );

  const used = useMemo(() => {
    const cards = new Set<string>([...heroCards, ...(state?.board ?? []), ...pending]);
    entry.shown.forEach((shown) => shown.cards?.forEach((card) => cards.add(card)));
    return cards;
  }, [heroCards, state, pending, entry.shown]);

  const due = state ? cardsDue(state) : null;
  const pickingBoard = (phase === 'board' || phase === 'runout') && due !== null;
  const pickingShown = addFor !== null;

  const pickCard = useCallback(
    (card: string) => {
      if (used.has(card)) return;
      if (pickingShown && addFor !== null) {
        const next = [...pending, card];
        if (next.length === 2) {
          apply({ ok: true, entry: setShown(entry, addFor, { cards: [next[0], next[1]] }) });
          setAddFor(null);
        } else setPending(next);
        return;
      }
      if (!due) return;
      const next = [...pending, card];
      if (next.length === due.count) apply(deal(entry, next));
      else setPending(next);
    },
    [used, pickingShown, addFor, pending, due, entry, apply],
  );
  useCardKeys(pickingBoard || pickingShown, pickCard);

  const doAct = useCallback(
    (kind: ActionKind) => {
      if (!legal) return;
      if (kind === 'bet' || kind === 'raise') return setSizing(true);
      apply(act(entry, { seat: legal.seat, act: kind, ...(kind === 'call' && legal.callIsAllIn ? { allIn: true as const } : {}) }));
    },
    [legal, entry, apply],
  );

  const closeSizing = useCallback(() => {
    setSizing(false);
    // Put focus back on the button that opened the size control.
    window.requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-act="raise"], [data-act="bet"]')?.focus());
  }, []);

  const undo = useCallback(() => {
    if (sizing) return closeSizing();
    if (pending.length > 0) return setPending(pending.slice(0, -1));
    if (addFor !== null) return setAddFor(null);
    onUndo();
  }, [sizing, pending, addFor, onUndo, closeSizing]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isTextEntry(event.target)) return;
      if (event.key.toLowerCase() === 'z' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        return undo();
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === 'Backspace') {
        event.preventDefault();
        return undo();
      }
      if (!legal || sizing) return;
      const kind = legal.actions.find((candidate) => ACTION_KEYS[candidate].toLowerCase() === event.key.toLowerCase());
      if (kind) {
        event.preventDefault();
        doAct(kind);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [legal, sizing, doAct, undo]);

  if (!play || !state) {
    return (
      <main className="page hand-page">
        <h1 className="hand-title">New hand</h1>
        <p className="hand-error" role="alert">
          This hand cannot be played from the setup. Go back and check the stacks and blinds.
        </p>
        <button type="button" className="hand-chip focus-ring" onClick={onUndo}>
          Back to the setup
        </button>
      </main>
    );
  }

  const settlement = phase === 'showdown' || phase === 'ended' ? settlementOf(entry, state) : null;
  const log: LogItem[] = play.steps.flatMap((step, index) =>
    step.kind === 'action'
      ? [{ step: index, street: step.street, text: actionLine(play.states[index], step.action, namer, true), long: actionLine(play.states[index], step.action, namer) }]
      : [],
  );
  const lastStep = play.steps[play.steps.length - 1];
  const lastLine = lastStep?.kind === 'action' ? `${actionLine(play.states[play.steps.length - 1], lastStep.action, namer)}. ` : '';

  const streetNow = pickingBoard && due ? due.street : state.street;
  const strip = `${STREET_WORD[streetNow]}. Pot ${bb(potTotal(state))}`;
  const skippable = phase === 'betting' && !sizing ? new Set(state.pending.slice(1)) : undefined;
  const board = [...state.board, ...(pickingBoard ? pending : [])];
  const order = layout.order;

  let says = '';
  if (phase === 'betting' && legal) says = `${lastLine}${namer.long(legal.seat)} to act.`;
  else if (pickingBoard && due) says = `${lastLine}Pick the ${due.street}.`;
  else says = lastLine.trim();

  const spot = (): SizeSpot | null => {
    const range = legal?.aggressive;
    if (!legal || !range) return null;
    const onStreet = play.steps.filter((step) => step.kind === 'action' && step.street === state.street);
    const raises = onStreet.filter((step) => step.kind === 'action' && step.action.act === 'raise').length;
    const firstRaise = onStreet.findIndex((step) => step.kind === 'action' && step.action.act === 'raise');
    const limpers = (firstRaise < 0 ? onStreet : onStreet.slice(0, firstRaise)).filter((step) => step.kind === 'action' && step.action.act === 'call').length;
    return {
      kind: range.kind,
      street: state.street,
      minTo: range.minTo,
      maxTo: range.maxTo,
      currentBet: state.currentBet,
      pot: potTotal(state),
      bigBlind: state.bigBlind,
      limpers: state.street === 'preflop' ? limpers : 0,
      raises,
    };
  };
  const sizeSpot = sizing ? spot() : null;

  const onSize = (choice: SizeChoice) => {
    if (!legal || !sizeSpot) return;
    if (choice.presetKey) onPreset(situationOf(sizeSpot), choice.presetKey);
    apply(act(entry, { seat: legal.seat, act: sizeSpot.kind, to: fromHundredths(choice.to), ...(choice.allIn ? { allIn: true as const } : {}) }));
  };

  const contenders = liveSeats(state).filter((seat) => seat !== heroSeat);
  const finished = phase === 'ended' || phase === 'showdown' || phase === 'stopped';
  const meta = { id: 'draft', title: '', notes: '', tags: [] as string[], now: new Date().toISOString() };
  const draft = finished ? draftHand({ ...entry, setup: { ...setup, playedOn: date } }, meta) : null;
  const resolved = phase === 'stopped' || (settlement?.resolved ?? false);
  const net = draft ? heroNet(draft) : null;

  const save = async (details: SaveDetails) => {
    setSaving(true);
    setSaveError(null);
    const built = buildHand({ ...entry, setup: { ...setup, playedOn: date } }, { ...meta, id: newHandId(), ...details, now: new Date().toISOString() });
    if (!built.ok) {
      setSaving(false);
      return setSaveError(`This hand could not be saved: ${built.reason}.`);
    }
    try {
      const saved = await handStore().save(built.hand);
      if (saved.ok) setSavedId(saved.hand.id);
      else setSaveError(`This hand could not be saved: ${saved.reason}.`);
    } catch {
      setSaveError('The browser would not save this hand. Check that it is allowed to keep site data.');
    }
    setSaving(false);
  };

  return (
    <main className="page hand-page">
      <h1 className="hand-title">New hand</h1>
      <div className="hand-strip">
        <p className="hand-strip-text font-num" data-testid="strip">
          {strip}
        </p>
        <div className="hand-row">
          {!finished && !savedId && (
            <button type="button" className="hand-chip focus-ring" onClick={() => apply({ ok: true, entry: { ...entry, stoppedEarly: true } })}>
              Done
            </button>
          )}
          {!savedId && (
            <button type="button" className="hand-chip focus-ring" aria-keyshortcuts="Control+Z Backspace" onClick={undo}>
              <Undo2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              <span>Undo</span>
            </button>
          )}
        </div>
      </div>
      <div className="hand-stage" data-step="play">
        <div className="hand-stage-table">
          <HandTable
            order={order}
            seats={seatViews(state, layout.names, heroSeat, { acting: phase === 'betting' ? state.toAct : null })}
            heroSeat={heroSeat}
            pot={`Pot ${bb(potTotal(state))}`}
            board={board}
            heroCards={heroCards}
            skippable={skippable}
            onSkip={(seat) => apply(skip(entry, seat))}
            label={`The table. ${says}`}
          />
          <p className="hand-says" aria-live="polite" data-testid="says">
            {says}
          </p>
          {phase === 'betting' && !sizing && state.street === 'preflop' && play.steps.length === 0 && (
            <p className="hand-muted">Tap a seat to skip to it. Seats in between fold.</p>
          )}
        </div>
        <div className="hand-stage-panel">
          {problem && (
            <p className="hand-error" role="alert">
              {problem}
            </p>
          )}
          {savedId ? (
            <section className="hand-section" aria-labelledby="hand-saved-h">
              <h2 id="hand-saved-h" className="hand-panel-title">
                Hand saved
              </h2>
              <p className="hand-says">{resultLine(net, phase === 'stopped')}</p>
              <div className="hand-row">
                <button type="button" className="hand-chip hand-chip-main btn-metal focus-ring" onClick={() => navigate('/hands', { param: savedId })}>
                  Replay this hand
                </button>
                <a className="hand-chip focus-ring" href={routeHref('/hands')}>
                  Your hands
                </a>
                <button type="button" className="hand-chip focus-ring" onClick={onAgain}>
                  Record another
                </button>
              </div>
            </section>
          ) : (
            <>
              {phase === 'betting' && legal && !sizing && (
                <section aria-labelledby="hand-turn-h" className="hand-section">
                  <h2 id="hand-turn-h" className="hand-panel-title">
                    {`${namer.long(legal.seat)} to act`}
                  </h2>
                  <ActionBar legal={legal} onAct={doAct} />
                </section>
              )}
              {sizeSpot && legal && (
                <SizeSheet
                  title={`${namer.long(legal.seat)}: ${sizeSpot.kind === 'bet' ? 'bet' : 'raise to'}`}
                  spot={sizeSpot}
                  presets={presetsFor(sizeSpot)}
                  lastKey={lastPresets[situationOf(sizeSpot)] ?? null}
                  context={`Pot ${bb(potTotal(state))}. ${bb(legal.stack)} behind.`}
                  onChoose={onSize}
                  onCancel={closeSizing}
                />
              )}
              {pickingBoard && due && (
                <section className="hand-section" aria-labelledby="hand-board-h">
                  <h2 id="hand-board-h" className="hand-panel-title">
                    {phase === 'runout' ? 'Pick the rest of the board, or leave it' : due.count === 3 ? 'Flop: pick three cards' : `${STREET_WORD[due.street]}: pick a card`}
                  </h2>
                  <CardPicker label={due.count === 3 ? 'Flop cards' : `${STREET_WORD[due.street]} card`} used={used} onPick={pickCard} />
                  {phase === 'runout' && (
                    <button type="button" className="hand-chip focus-ring" onClick={() => apply({ ok: true, entry: { ...entry, boardLeft: true } })}>
                      Leave the rest of the board
                    </button>
                  )}
                </section>
              )}
              {pickingShown && addFor !== null && (
                <section className="hand-section" aria-labelledby="hand-add-h">
                  <h2 id="hand-add-h" className="hand-panel-title">{`Cards for ${namer.long(addFor).toLowerCase()}: pick two`}</h2>
                  <CardPicker label="Opponent cards" used={used} onPick={pickCard} />
                  <button type="button" className="hand-chip focus-ring" onClick={() => (setAddFor(null), setPending([]))}>
                    Cancel
                  </button>
                </section>
              )}
              {finished && !pickingShown && (
                <>
                  {phase === 'showdown' && (
                    <ShowdownPanel
                      entry={entry}
                      heroSeat={heroSeat}
                      contenders={contenders}
                      settlement={settlement}
                      namer={namer}
                      onAddCards={(seat) => (setPending([]), setAddFor(seat))}
                      onMuck={(seat) => apply({ ok: true, entry: setShown(entry, seat, 'muck') })}
                      onClear={(seat) => apply({ ok: true, entry: setShown(entry, seat, null) })}
                      onWinner={(pot, seats) => apply({ ok: true, entry: setWinners(entry, pot, seats) })}
                    />
                  )}
                  {resolved && draft && (
                    <>
                      <p className="hand-result" role="status">
                        {phase === 'stopped' ? 'This hand ends early.' : `Hand complete. ${resultLine(net, false)}`}
                        <span className="hand-muted"> Before rake.</span>
                      </p>
                      <SaveBlock
                        placeholder={madeTitle(draft)}
                        playedOn={date}
                        onPlayedOn={setDate}
                        onSave={save}
                        saving={saving}
                        error={saveError}
                      />
                    </>
                  )}
                </>
              )}
            </>
          )}
          <section className="hand-section" aria-labelledby="hand-log-h">
            <h2 id="hand-log-h" className="hand-panel-title">
              Actions
            </h2>
            <ActionLog items={log} />
          </section>
        </div>
      </div>
    </main>
  );
}
