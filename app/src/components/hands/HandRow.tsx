import { useEffect, useId, useRef, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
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

  const result = summary.net === null ? 'none' : summary.net > 0 ? 'won' : summary.net < 0 ? 'lost' : 'even';

  return (
    <li className="hb-hrow" data-testid="hand-row">
      <div className="hb-hrow-top">
        <div className="hb-hrow-cards">
          <MiniHand cards={summary.heroCards} label="Your cards" />
          {summary.board.length > 0 && <MiniHand cards={summary.board} label="Board" />}
        </div>
        {mode === 'idle' && (
          <div className="hb-hrow-tools">
            <button type="button" className="hb-iconbtn focus-ring" aria-label={`Rename ${summary.title}`} onClick={(event) => open('rename', event.currentTarget)}>
              <Pencil aria-hidden="true" strokeWidth={1.6} />
            </button>
            <button type="button" className="hb-iconbtn focus-ring" aria-label={`Delete ${summary.title}`} onClick={(event) => open('delete', event.currentTarget)}>
              <Trash2 aria-hidden="true" strokeWidth={1.6} />
            </button>
          </div>
        )}
      </div>
      <a className="hb-hrow-title focus-ring" href={routeHref('/hands', summary.id)} aria-label={`Open ${summary.title}`}>
        {summary.title}
      </a>
      {summary.hasOwnTitle && summary.autoTitle && <p className="hb-hrow-sub">{summary.autoTitle}</p>}
      <p className="hb-hrow-meta">
        <span className="hb-result font-num" data-result={result}>
          {result === 'won' ? '\u25b2 ' : result === 'lost' ? '\u25bc ' : ''}
          {summary.resultText}
        </span>
        <span className="hb-date">{dateLabel(summary.playedOn)}</span>
        {summary.tags.slice(0, 3).map((tag) => (
          <span key={tag} className="hb-tagchip">
            {tag}
          </span>
        ))}
        {summary.kind === 'built' && <span className="hb-badge">Built</span>}
      </p>
      {mode === 'rename' && (
        <form
          className="hb-inline"
          onSubmit={(event) => {
            event.preventDefault();
            onRename(summary.id, title);
            close();
          }}
        >
          <label htmlFor={inputId} className="hb-lab">
            Title
          </label>
          <input
            id={inputId}
            ref={input}
            className="hb-field focus-ring"
            maxLength={HAND_LIMITS.title}
            value={title}
            placeholder="Leave empty for the automatic title"
            onChange={(event) => setTitle(event.target.value)}
          />
          <div className="hb-btnrow">
            <button type="submit" className="hb-btn btn-metal focus-ring">
              Save title
            </button>
            <button type="button" className="hb-btn btn-quiet focus-ring" onClick={close}>
              Cancel
            </button>
          </div>
        </form>
      )}
      {mode === 'delete' && (
        <div className="hb-inline" role="group" aria-label="Confirm delete">
          <p className="hb-confirm-text">Delete this hand from this browser? This cannot be undone.</p>
          <div className="hb-btnrow">
            <button type="button" className="hb-btn hb-danger focus-ring" onClick={() => onDelete(summary.id)}>
              Delete hand
            </button>
            <button ref={keep} type="button" className="hb-btn btn-quiet focus-ring" onClick={close}>
              Keep it
            </button>
          </div>
        </div>
      )}
    </li>
  );
}
