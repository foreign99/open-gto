import { useEffect, useId, useRef, useState } from 'react';
import { HAND_LIMITS } from '@schema/hand.types';
import { dateLabel, type HandSummary } from '../../lib/hand-builder/describe';
import { routeHref } from '../../shell/routes';
import { MiniHand } from './MiniCards';
import '../../styles/hands.css';

interface HandRowProps {
  summary: HandSummary;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
}

type Mode = 'idle' | 'rename' | 'delete';

/**
 * One saved hand. Everything typed by the player (title, tags) is rendered as a text node.
 * Rename and delete happen inside the row: delete asks first, in the page.
 */
export function HandRow({ summary, onRename, onDelete }: HandRowProps) {
  const [mode, setMode] = useState<Mode>('idle');
  const [title, setTitle] = useState(summary.hasOwnTitle ? summary.title : '');
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);

  const close = () => {
    setMode('idle');
    opener.current?.focus();
  };

  useEffect(() => {
    if (mode === 'rename') input.current?.focus();
    if (mode === 'delete') keep.current?.focus();
    if (mode === 'idle') return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMode('idle');
        opener.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mode]);

  const open = (next: Mode, button: HTMLButtonElement) => {
    opener.current = button;
    setMode(next);
  };

  return (
    <li className="hand-row-item" data-testid="hand-row">
      <div className="hand-row-main">
        <MiniHand cards={summary.heroCards} label="Your cards" />
        <div className="hand-row-text">
          <a className="hand-row-title focus-ring" href={routeHref('/hands', summary.id)}>
            {summary.title}
          </a>
          <p className="hand-muted">
            {[summary.seatLine, dateLabel(summary.playedOn), summary.kind === 'built' ? 'Built' : null].filter(Boolean).join('. ')}
          </p>
          {summary.board.length > 0 && <MiniHand cards={summary.board} label="Board" />}
          {summary.tags.length > 0 && (
            <ul className="hand-tag-list" aria-label="Tags">
              {summary.tags.slice(0, 3).map((tag) => (
                <li key={tag} className="hand-tag">
                  {tag}
                </li>
              ))}
            </ul>
          )}
        </div>
        <p className="hand-row-result font-num" data-result={summary.net === null ? 'none' : summary.net > 0 ? 'won' : summary.net < 0 ? 'lost' : 'even'}>
          {summary.resultText}
        </p>
      </div>
      {mode === 'idle' && (
        <div className="hand-row hand-row-actions">
          <a className="hand-chip focus-ring" href={routeHref('/hands', summary.id)} aria-label={`Open ${summary.title}`}>
            Open
          </a>
          <button type="button" className="hand-chip focus-ring" aria-label={`Rename ${summary.title}`} onClick={(event) => open('rename', event.currentTarget)}>
            Rename
          </button>
          <button type="button" className="hand-chip focus-ring" aria-label={`Delete ${summary.title}`} onClick={(event) => open('delete', event.currentTarget)}>
            Delete
          </button>
        </div>
      )}
      {mode === 'rename' && (
        <form
          className="hand-inline"
          onSubmit={(event) => {
            event.preventDefault();
            onRename(summary.id, title);
            close();
          }}
        >
          <label htmlFor={inputId} className="hand-field-label">
            Title
          </label>
          <div className="hand-row">
            <input
              id={inputId}
              ref={input}
              className="hand-input focus-ring"
              maxLength={HAND_LIMITS.title}
              value={title}
              placeholder="Leave empty for the automatic title"
              onChange={(event) => setTitle(event.target.value)}
            />
            <button type="submit" className="hand-chip hand-chip-main btn-metal focus-ring">
              Save title
            </button>
            <button type="button" className="hand-chip focus-ring" onClick={close}>
              Cancel
            </button>
          </div>
        </form>
      )}
      {mode === 'delete' && (
        <div className="hand-inline" role="group" aria-label="Confirm delete">
          <p className="hand-confirm-text">Delete this hand from this browser? This cannot be undone.</p>
          <div className="hand-row">
            <button type="button" className="hand-chip hand-chip-danger focus-ring" onClick={() => onDelete(summary.id)}>
              Delete hand
            </button>
            <button ref={keep} type="button" className="hand-chip focus-ring" onClick={close}>
              Keep it
            </button>
          </div>
        </div>
      )}
    </li>
  );
}
