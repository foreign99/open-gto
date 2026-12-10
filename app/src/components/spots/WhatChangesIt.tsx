import type { Spot, SpotRelatedRow } from '@schema/spots.types';
import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { boardNumbers, cardsText, faceOf, getSpot, namedOptions, variationsOf, viewOf } from '../../lib/spots';
import { routeHref } from '../../shell/routes';
import { HandCards, SuitText } from '../drill/PlayingCard';
import { BoardBand } from '../explore/BoardBand';
import { AnswerNumbers } from './AnswerNumbers';
import { OtherHands } from './OtherHands';

/** Whole spot ids or variation keys are never shown; labels come from the content. */
function RelatedCard({ row }: { row: SpotRelatedRow }) {
  const target = row.published ? getSpot(row.spotId) : undefined;
  return (
    <li className="spot-related">
      <h3>{row.label}</h3>
      {row.board && row.board.length > 0 && (
        <div className="spot-related-cards">
          <span className="sr-only">Board {cardsText(row.board)}. </span>
          <span aria-hidden="true">
            <BoardBand cards={boardNumbers(row.board)} street={row.board.length >= 4 ? 'turn' : 'flop'} pot={null} moves={[]} dealKey={`${row.spotId}-${row.variation}`} />
          </span>
        </div>
      )}
      <p>
        <SuitText text={row.text} />
      </p>
      {target && (
        <a href={routeHref('/spots', target.id)} className="focus-ring spot-related-link">
          Open this spot
          <span className="sr-only">: {target.title}</span>
        </a>
      )}
    </li>
  );
}

/**
 * "What changes it": one tab for each variation of the spot. Choosing a tab swaps the board and
 * all the numbers in the panel in place. Contrasts that point at another row are listed under
 * the panel; a row held back as a question shows only as the sentence the content gives it.
 */
export function WhatChangesIt({ spot }: { spot: Spot }) {
  const variations = variationsOf(spot);
  const related = spot.whatChangesIt.filter((change): change is SpotRelatedRow => change.kind === 'related-row');
  const [selected, setSelected] = useState(0);
  const base = useId();
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const current = variations[Math.min(selected, variations.length - 1)];
  const view = current ? viewOf(spot, current.variation) : undefined;

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    const jump = event.key === 'Home' ? 0 : event.key === 'End' ? variations.length - 1 : null;
    if (!step && jump === null) return;
    event.preventDefault();
    const next = jump ?? (selected + step + variations.length) % variations.length;
    setSelected(next);
    tabs.current[next]?.focus();
  };

  return (
    <section aria-labelledby={`${base}-h`} className="spot-section">
      <h2 id={`${base}-h`}>What changes it</h2>
      {variations.length > 0 && view && current && (
        <>
          <div role="tablist" aria-label="Variations" className="spot-tabs">
            {variations.map((variation, index) => (
              <button
                key={variation.variation}
                ref={(element) => {
                  tabs.current[index] = element;
                }}
                id={`${base}-tab-${index}`}
                type="button"
                role="tab"
                aria-selected={index === selected}
                aria-controls={`${base}-panel`}
                tabIndex={index === selected ? 0 : -1}
                className="spot-tab focus-ring"
                onClick={() => setSelected(index)}
                onKeyDown={onKeyDown}
              >
                {variation.label}
              </button>
            ))}
          </div>
          <div id={`${base}-panel`} role="tabpanel" aria-labelledby={`${base}-tab-${selected}`} className="spot-variation panel">
            <BoardBand cards={boardNumbers(view.board)} street={view.street} pot={null} moves={[]} dealKey={`${spot.id}-${view.key}`} />
            <div className="spot-variation-hand">
              <HandCards faces={[faceOf(view.hero[0]), faceOf(view.hero[1])]} compact />
              <p className="spot-meta">
                {view.matchup.text}. Pot {view.potBb} big blinds{view.toCallBb > 0 ? `, ${view.toCallBb} to call` : ''}.
              </p>
            </div>
            <ol className="spot-steps spot-steps-small" aria-label="The hand so far">
              {view.line.map((step, index) => (
                <li key={`${index}-${step}`}>
                  <SuitText text={step} />
                </li>
              ))}
            </ol>
            <p className="spot-contrast">
              <SuitText text={view.contrast ?? ''} />
            </p>
            <AnswerNumbers options={namedOptions(view.question.options, view.potBb)} answer={view.answer} />
            {view.caveat && (
              <div role="note" className="spot-caveat">
                <strong>Caveat</strong>
                <p>
                  <SuitText text={view.caveat} />
                </p>
              </div>
            )}
            {view.otherHands.length > 0 && (
              <>
                <h3 id={`${base}-oh`} className="spot-sub">
                  Other hands here
                </h3>
                <OtherHands hands={view.otherHands} options={namedOptions(view.question.options, view.potBb)} headingId={`${base}-oh`} />
              </>
            )}
          </div>
        </>
      )}
      {related.length > 0 && (
        <ul className="spot-related-list" aria-label="Related comparisons">
          {related.map((row) => (
            <RelatedCard key={`${row.spotId}-${row.variation}-${row.label}`} row={row} />
          ))}
        </ul>
      )}
    </section>
  );
}
