import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Filter, Plus, Search, X } from 'lucide-react';
import { HandRow } from '../components/hands/HandRow';
import { cardsLabel } from '../lib/hand-builder/cards';
import { summarise, type HandSummary } from '../lib/hand-builder/describe';
import { handStore, type HandList } from '../lib/hand-builder/store';
import { routeHref } from '../shell/routes';
import { usePageTitle } from '../shell/usePageTitle';
import '../styles/hands.css';

type FacetKey = 'seat' | 'reached' | 'pot' | 'flop' | 'tag' | 'kind';

interface Facet {
  key: FacetKey;
  label: string;
  /** The values to offer, from the hands that exist. */
  options: (all: readonly HandSummary[]) => string[];
  /** The value this hand has. */
  of: (hand: HandSummary) => string[];
}

const SEAT_ORDER = ['UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'];
const REACHED = ['Preflop', 'Flop', 'Turn', 'River', 'Showdown'];
const POTS = ['Limped', 'Single raised', 'Three-bet', 'Four-bet or more'];
const unique = (values: readonly string[]): string[] => [...new Set(values)];

const FACETS: readonly Facet[] = [
  { key: 'seat', label: 'Your seat', options: (all) => SEAT_ORDER.filter((seat) => all.some((hand) => hand.heroPosition === seat)), of: (h) => (h.heroPosition ? [h.heroPosition] : []) },
  { key: 'reached', label: 'Street reached', options: () => REACHED, of: (h) => [h.reached] },
  { key: 'pot', label: 'Pot', options: () => POTS, of: (h) => [h.pot] },
  { key: 'flop', label: 'Players at the flop', options: () => ['Two', 'Three or more'], of: (h) => (h.flopPlayers ? [h.flopPlayers] : []) },
  { key: 'tag', label: 'Tag', options: (all) => unique(all.flatMap((hand) => hand.tags)).sort(), of: (h) => [...h.tags] },
  { key: 'kind', label: 'Played or built', options: () => ['Played', 'Built'], of: (h) => [h.kind === 'built' ? 'Built' : 'Played'] },
];

type Filters = Record<FacetKey, string[]>;
const NO_FILTERS: Filters = { seat: [], reached: [], pot: [], flop: [], tag: [], kind: [] };

function matches(hand: HandSummary, query: string, filters: Filters): boolean {
  for (const facet of FACETS) {
    const wanted = filters[facet.key];
    if (wanted.length > 0 && !facet.of(hand).some((value) => wanted.includes(value))) return false;
  }
  const text = query.trim().toLowerCase();
  if (!text) return true;
  const haystack = [hand.title, hand.autoTitle, hand.seatLine, hand.tags.join(' '), cardsLabel(hand.heroCards), cardsLabel(hand.board), [...hand.heroCards, ...hand.board].join(' ')].join(' ').toLowerCase();
  return haystack.includes(text);
}

/** `#/hands`: the saved hands, newest first. */
export function HandsScreen() {
  usePageTitle('Your hands');
  const store = handStore();
  const [list, setList] = useState<HandList | null>(null);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState('');
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [open, setOpen] = useState(false);
  const [first, setFirst] = useState(true);
  const status = useRef<HTMLParagraphElement>(null);
  const filterButton = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const rows = useRef<HTMLUListElement>(null);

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

  useEffect(() => {
    if (!list) return;
    const timer = window.setTimeout(() => setFirst(false), 400);
    return () => window.clearTimeout(timer);
  }, [list]);

  const all = useMemo(() => list?.hands.map((stored) => summarise(stored.hand)) ?? [], [list]);
  const shown = useMemo(() => all.filter((hand) => matches(hand, query, filters)), [all, query, filters]);
  const used = FACETS.flatMap((facet) => filters[facet.key].map((value) => ({ key: facet.key, value })));

  useEffect(() => {
    if (!open) return;
    pop.current?.querySelector<HTMLElement>('button')?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        filterButton.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const toggle = (key: FacetKey, value: string) =>
    setFilters((now) => ({ ...now, [key]: now[key].includes(value) ? now[key].filter((v) => v !== value) : [...now[key], value] }));

  const rename = async (id: string, title: string) => {
    try {
      const result = await store.rename(id, title);
      setMessage(result.ok ? 'Title changed.' : `The title could not be changed: ${result.reason}.`);
    } catch {
      setMessage('The browser would not save the new title.');
    }
  };
  const remove = async (id: string) => {
    const row = [...(rows.current?.children ?? [])].find((el) => el.querySelector(`a[href="${routeHref('/hands', id)}"]`));
    if (row && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      await row.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(0.98)' }], { duration: 160, easing: 'cubic-bezier(0.4, 0, 1, 1)' }).finished.catch(() => undefined);
    }
    try {
      await store.remove(id);
      setMessage('Hand deleted.');
    } catch {
      setMessage('The browser would not delete this hand.');
    }
    status.current?.focus();
  };

  const count = all.length;
  const filtering = used.length > 0 || query.trim() !== '';

  return (
    <main className="page hand-page hb-list">
      <div className="hb-listhead">
        <div>
          <h1 className="hb-title">Your hands</h1>
          {count > 0 && (
            <p className="hb-muted font-num" data-testid="hand-count">
              {filtering ? `${shown.length} of ${count} ${count === 1 ? 'hand' : 'hands'}` : `${count} ${count === 1 ? 'hand' : 'hands'}`}
            </p>
          )}
        </div>
        {count > 0 && (
          <a className="hb-btn hb-new btn-metal focus-ring" href={routeHref('/hands', 'new')}>
            <Plus aria-hidden="true" strokeWidth={1.8} />
            Record a hand
          </a>
        )}
      </div>
      {count === 0 && <p className="hb-lede">Save hands you played and step through them later. They are kept in this browser.</p>}
      <p ref={status} tabIndex={-1} role="status" className="hb-status">
        {message}
      </p>
      {list && !list.persistent && (
        <p className="hb-warning" role="alert">
          This browser is not letting GTO Libre save. Hands you record now will be lost when you close this tab.
        </p>
      )}
      {failed && (
        <p className="hb-err is-bad" role="alert">
          The saved hands could not be read from this browser.
        </p>
      )}
      {list && list.unreadable > 0 && (
        <p className="hb-warning" role="status">
          {`${list.unreadable} saved ${list.unreadable === 1 ? 'hand' : 'hands'} could not be read and ${list.unreadable === 1 ? 'is' : 'are'} left as they are.`}
        </p>
      )}
      {list && count === 0 && (
        <section className="hb-empty" aria-label="No hands yet">
          <p className="hb-empty-title">No hands yet</p>
          <p className="hb-muted">No account needed. Nothing leaves your browser.</p>
          <a className="hb-btn hb-new btn-metal focus-ring" href={routeHref('/hands', 'new')}>
            <Plus aria-hidden="true" strokeWidth={1.8} />
            Record a hand
          </a>
        </section>
      )}
      {count > 0 && (
        <>
          <div className="hb-listbar">
            <label className="hb-search">
              <Search aria-hidden="true" strokeWidth={1.6} />
              <span className="sr-only">Search hands, tags and cards</span>
              <input type="search" className="focus-ring" placeholder="Search hands, tags, cards" value={query} onChange={(event) => setQuery(event.target.value)} />
            </label>
            <button ref={filterButton} type="button" className="hb-btn btn-quiet hb-fbtn focus-ring" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(!open)}>
              <Filter aria-hidden="true" strokeWidth={1.6} />
              {used.length > 0 ? `Filters (${used.length})` : 'Filters'}
            </button>
            <div className="hb-fchips">
              {used.map(({ key, value }) => (
                <button key={`${key}-${value}`} type="button" className="hb-fchip focus-ring" aria-label={`Remove filter ${value}`} onClick={() => toggle(key, value)}>
                  {value}
                  <X aria-hidden="true" strokeWidth={2} />
                </button>
              ))}
            </div>
            {open && (
              <>
                <button type="button" tabIndex={-1} aria-hidden="true" className="hb-scrim hb-fscrim" onClick={() => setOpen(false)} />
                <div ref={pop} className="hb-fpop" role="dialog" aria-label="Filters">
                  {FACETS.map((facet) => {
                    const options = facet.options(all);
                    if (options.length === 0) return null;
                    return (
                      <div key={facet.key} className="hb-fgroup" role="group" aria-label={facet.label}>
                        <p className="hb-flabel">{facet.label}</p>
                        <div className="hb-fpills">
                          {options.map((value) => (
                            <button key={value} type="button" className="hb-pill focus-ring" aria-pressed={filters[facet.key].includes(value)} onClick={() => toggle(facet.key, value)}>
                              {value}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                  <div className="hb-btnrow">
                    <button
                      type="button"
                      className="hb-btn btn-metal focus-ring"
                      onClick={() => {
                        setOpen(false);
                        filterButton.current?.focus();
                      }}
                    >
                      Show hands
                    </button>
                    <button type="button" className="hb-btn btn-quiet focus-ring" onClick={() => setFilters(NO_FILTERS)}>
                      Clear filters
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
          {shown.length === 0 && <p className="hb-muted hb-nomatch">No hands match. Clear a filter or change the search.</p>}
          <ul ref={rows} className={`hb-rows${first ? ' is-first' : ''}`} aria-label="Saved hands">
            {shown.map((summary) => (
              <HandRow key={summary.id} summary={summary} onRename={rename} onDelete={remove} />
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
