import type { Spot } from '@schema/spots.types';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnswerChoice } from '../components/spots/AnswerChoice';
import { OtherHands } from '../components/spots/OtherHands';
import { SpotReveal } from '../components/spots/SpotReveal';
import { WhatChangesIt } from '../components/spots/WhatChangesIt';
import { HandCards, SuitText } from '../components/drill/PlayingCard';
import { BoardBand } from '../components/explore/BoardBand';
import { boardNumbers, faceOf, GENERAL_NOTE, getSpot, namedOptions, orderedSpots, seatWords, shortcutKeys, spotPlace, SPOTS } from '../lib/spots';
import { markSpotDone } from '../lib/spots-progress';
import { navigate, routeHref } from '../shell/routes';
import { usePageTitle } from '../shell/usePageTitle';
import '../styles/explore.css';
import '../styles/spots.css';

/** True when a key press belongs to a text field or another control that needs the key. */
function isTypingTarget(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null;
  if (!element) return false;
  if (element.isContentEditable) return true;
  if (element.tagName === 'TEXTAREA' || element.tagName === 'SELECT') return true;
  return element.tagName === 'INPUT' && (element as HTMLInputElement).type !== 'radio';
}

function useAnswerKeys(spot: Spot, enabled: boolean, chosen: number | null, choose: (index: number) => void, confirm: () => void) {
  const keys = useMemo(() => shortcutKeys(spot.question.options), [spot]);
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
      if (isTypingTarget(event.target)) return;
      // The search palette and the guide are modal; their keys are theirs.
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      if (event.key === 'Enter') {
        const tag = (event.target as HTMLElement | null)?.tagName;
        if (chosen !== null && tag !== 'BUTTON' && tag !== 'A') {
          event.preventDefault();
          confirm();
        }
        return;
      }
      const index = keys.get(event.key.toLowerCase());
      if (index !== undefined) {
        event.preventDefault();
        choose(index);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [enabled, chosen, keys, choose, confirm]);
}

function HandSoFar({ spot }: { spot: Spot }) {
  const stacks = Object.entries(spot.stacksBb).map(([seat, stack]) => `${seatWords(seat, true)} ${stack}`);
  return (
    <>
      <p className="spot-facts">
        <span>Pot {spot.potBb} big blinds</span>
        {spot.toCallBb > 0 && <span>{spot.toCallBb} to call</span>}
        <span>Stacks: {stacks.join(', ')}</span>
      </p>
      <section aria-labelledby="spot-line-h" className="spot-line">
        <h2 id="spot-line-h" className="spot-sub">
          The hand so far
        </h2>
        <ol className="spot-steps">
          {spot.line.map((step, index) => (
            <li key={`${index}-${step}`}>
              <SuitText text={step} />
            </li>
          ))}
        </ol>
      </section>
      <section aria-label="Your hand" className="spot-hero">
        <HandCards faces={[faceOf(spot.hero[0]), faceOf(spot.hero[1])]} />
        <p className="spot-meta">
          {spot.matchup.text}. You are the {seatWords(spot.matchup.heroSeat)}.
        </p>
      </section>
    </>
  );
}

function SpotPage({ spot }: { spot: Spot }) {
  const place = spotPlace(spot.id);
  const group = SPOTS.groups.find((entry) => entry.id === spot.group);
  const [chosen, setChosen] = useState<number | null>(null);
  const [answered, setAnswered] = useState<string | null>(null);
  const revealRef = useRef<HTMLElement>(null);
  const options = useMemo(() => namedOptions(spot.question.options, spot.potBb), [spot]);
  usePageTitle(`Spot ${place.number} of ${place.total}`);

  const confirm = () => {
    if (chosen === null || answered !== null) return;
    setAnswered(spot.question.options[chosen].action);
    markSpotDone(spot.id, orderedSpots().map((entry) => entry.id));
  };
  useAnswerKeys(spot, answered === null, chosen, setChosen, confirm);

  useEffect(() => {
    if (answered !== null) revealRef.current?.focus();
  }, [answered]);

  return (
    <main className="page spot-page">
      <div className="spot-col">
        <nav aria-label="Spot navigation" className="spot-crumbs">
          <a href={routeHref('/spots')} className="focus-ring spot-back">
            <ArrowLeft aria-hidden="true" />
            Common spots
          </a>
        </nav>
        {group && <p className="eyebrow">{group.title}</p>}
        <h1 className="spot-h1">
          Spot {place.number} of {place.total}
        </h1>

        <BoardBand cards={boardNumbers(spot.board)} street={spot.street} pot={null} moves={[]} dealKey={spot.id} />
        <HandSoFar spot={spot} />

        {answered === null ? (
          <AnswerChoice ask={spot.question.ask} options={options} chosen={chosen} onChoose={setChosen} onConfirm={confirm} />
        ) : (
          <>
            <p className="spot-asked">{spot.question.ask}</p>
            <SpotReveal ref={revealRef} spot={spot} pick={answered} />
            <WhatChangesIt spot={spot} />
            <section aria-labelledby="spot-oh-h" className="spot-section">
              <h2 id="spot-oh-h">Other hands</h2>
              <p className="spot-lede">Hands that play this spot differently.</p>
              <OtherHands hands={spot.otherHands} options={options} headingId="spot-oh-h" />
            </section>
          </>
        )}

        <p className="spot-general">{GENERAL_NOTE}</p>

        <nav aria-label="Other spots" className="spot-pager">
          {place.previous ? (
            <a href={routeHref('/spots', place.previous.id)} className="focus-ring btn-quiet spot-pager-link">
              <ArrowLeft aria-hidden="true" />
              Previous spot
            </a>
          ) : (
            <span />
          )}
          {place.next ? (
            <a href={routeHref('/spots', place.next.id)} className="focus-ring btn-quiet spot-pager-link">
              Next spot
              <ArrowRight aria-hidden="true" />
            </a>
          ) : (
            <a href={routeHref('/spots')} className="focus-ring btn-quiet spot-pager-link">
              All spots
            </a>
          )}
        </nav>
      </div>
    </main>
  );
}

/** One spot at `#/spots/<spotId>`. An id that names no spot goes back to the list. */
export function SpotScreen({ spotId }: { spotId: string }) {
  const spot = getSpot(spotId);
  useEffect(() => {
    if (!spot) navigate('/spots', { replace: true });
  }, [spot]);
  return spot ? <SpotPage key={spot.id} spot={spot} /> : null;
}
