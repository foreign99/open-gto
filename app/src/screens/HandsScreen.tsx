import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HandRow } from '../components/hands/HandRow';
import { summarise } from '../lib/hand-builder/describe';
import { handStore, type HandList } from '../lib/hand-builder/store';
import { routeHref } from '../shell/routes';
import { usePageTitle } from '../shell/usePageTitle';
import '../styles/hands.css';

/** `#/hands`: the saved hands, newest first. */
export function HandsScreen() {
  usePageTitle('Your hands');
  const store = handStore();
  const [list, setList] = useState<HandList | null>(null);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState('');
  const status = useRef<HTMLParagraphElement>(null);

  const load = useCallback(() => {
    store.list().then(
      (next) => {
        setList(next);
        setFailed(false);
      },
      () => setFailed(true),
    );
  }, [store]);

  useEffect(() => {
    load();
    return store.subscribe(load);
  }, [store, load]);

  const rows = useMemo(() => list?.hands.map((stored) => summarise(stored.hand)) ?? [], [list]);

  const rename = async (id: string, title: string) => {
    const result = await store.rename(id, title);
    setMessage(result.ok ? 'Title changed.' : `The title could not be changed: ${result.reason}.`);
  };
  const remove = async (id: string) => {
    await store.remove(id);
    setMessage('Hand deleted.');
    status.current?.focus();
  };

  return (
    <main className="page hand-page">
      <div className="hand-head">
        <h1 className="hand-title">Your hands</h1>
        {rows.length > 0 && (
          <a className="hand-confirm hand-new btn-metal focus-ring" href={routeHref('/hands', 'new')}>
            Record a hand
          </a>
        )}
      </div>
      <p className="hand-lede">Save hands you played and step through them later. They are kept in this browser.</p>
      <p ref={status} tabIndex={-1} role="status" className="hand-status">
        {message}
      </p>
      {list && !list.persistent && (
        <p className="hand-warning" role="alert">
          This browser is not letting GTO Libre save. Hands you record now will be lost when you close this tab.
        </p>
      )}
      {failed && (
        <p className="hand-error" role="alert">
          The saved hands could not be read from this browser.
        </p>
      )}
      {list && list.unreadable > 0 && (
        <p className="hand-warning" role="status">
          {`${list.unreadable} saved ${list.unreadable === 1 ? 'hand' : 'hands'} could not be read and ${list.unreadable === 1 ? 'is' : 'are'} left as they are.`}
        </p>
      )}
      {list && rows.length === 0 && (
        <section className="hand-empty panel" aria-label="No hands yet">
          <p className="hand-empty-title">No hands yet</p>
          <p className="hand-muted">No account needed. Nothing leaves your browser.</p>
          <a className="hand-confirm hand-new btn-metal focus-ring" href={routeHref('/hands', 'new')}>
            Record a hand
          </a>
        </section>
      )}
      {rows.length > 0 && (
        <>
          <p className="hand-count font-num" data-testid="hand-count">{`${rows.length} ${rows.length === 1 ? 'hand' : 'hands'}`}</p>
          <ul className="hand-list" aria-label="Saved hands">
            {rows.map((summary) => (
              <HandRow key={summary.id} summary={summary} onRename={rename} onDelete={remove} />
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
