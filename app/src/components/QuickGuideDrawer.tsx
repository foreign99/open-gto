import { BookOpen, X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import type { OpenState } from '../lib/charts';
import { OPEN_STATE_LABEL, openStateStyle } from '../lib/open-state-style';
import { routeHref } from '../shell/routes';
import { LINK_CLASS } from './about/AboutSection';
import { BasicsEntry, useEntryTarget } from './basics/BasicsEntry';
import { SpotsEntry } from './spots/SpotsEntry';
import { GRADE_LABEL, GRADE_MEANING, GRADES } from './drill/grade-text';
import '../styles/guide.css';

interface QuickGuideDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ExampleCell {
  hand: string;
  kind: 'Pair' | 'Suited' | 'Offsuit';
  state: OpenState;
}

/** A corner of the chart, three ranks by three. Illustration only. */
const EXAMPLE_GRID: readonly ExampleCell[] = [
  { hand: 'AA', kind: 'Pair', state: 'always' },
  { hand: 'AKs', kind: 'Suited', state: 'always' },
  { hand: 'AQs', kind: 'Suited', state: 'always' },
  { hand: 'AKo', kind: 'Offsuit', state: 'always' },
  { hand: 'KK', kind: 'Pair', state: 'always' },
  { hand: 'KQs', kind: 'Suited', state: 'sometimes' },
  { hand: 'AQo', kind: 'Offsuit', state: 'sometimes' },
  { hand: 'KQo', kind: 'Offsuit', state: 'never' },
  { hand: 'QQ', kind: 'Pair', state: 'always' },
];

const STATE_MEANING: Record<OpenState, string> = {
  always: 'The solver raises this hand almost every time.',
  sometimes: 'The solver mixes: it raises this hand some of the time and folds the rest.',
  never: 'The solver almost never raises this hand. Fold it.',
};

const WORDS: readonly { word: string; meaning: string }[] = [
  { word: 'Suited', meaning: 'Both cards are the same suit, such as K♠T♠. This makes flushes possible.' },
  { word: 'Offsuit', meaning: 'The two cards are different suits, such as K♠T♦.' },
  { word: 'Top pair', meaning: 'A pair made with the highest card on the flop.' },
  { word: 'Flush draw', meaning: 'Four cards of one suit, with one more needed to make a flush.' },
  {
    word: 'Big blinds (bb)',
    meaning: 'The unit for bet sizes. A raise to 2.5bb is two and a half times the big blind.',
  },
];

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Keeps Tab inside the panel by wrapping from the last control to the first and back. */
function trapTab(event: KeyboardEvent, panel: HTMLElement) {
  const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));
  if (items.length === 0) return;
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement;
  if (event.shiftKey && (active === first || !panel.contains(active))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (active === last || !panel.contains(active))) {
    event.preventDefault();
    first.focus();
  }
}

function GuideSection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section
      aria-labelledby={id}
      className="border-t border-[rgb(243_239_230/0.08)] py-6 first:border-t-0 first:pt-1"
    >
      <h3 id={id} className="text-[1.0625rem] font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
        {title}
      </h3>
      <div className="mt-2.5 space-y-3 text-sm leading-relaxed text-[var(--ink-muted)]">{children}</div>
    </section>
  );
}

function StateSwatch({ state }: { state: OpenState }) {
  const { style, className } = openStateStyle(state);
  return (
    <span
      aria-hidden="true"
      style={style}
      className={`inline-block h-10 w-10 shrink-0 rounded-lg ${className}`}
    />
  );
}

/** The first block of the guide: a way into the short lessons. Absent while there are none. */
function BasicsBlock({ onClose }: { onClose: () => void }) {
  const target = useEntryTarget('quick-guide');
  if (!target) return null;
  return (
    <GuideSection id="guide-basics" title="Start from the basics">
      <p>Prefer to learn by doing? The same ideas as short lessons.</p>
      <BasicsEntry screen="quick-guide" variant="button" label="Open the lessons" onOpen={onClose} />
    </GuideSection>
  );
}

export function QuickGuideDrawer({ isOpen, onClose }: QuickGuideDrawerProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;

    const opener = document.activeElement as HTMLElement | null;
    closeButtonRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
      } else if (event.key === 'Tab' && panelRef.current) {
        trapTab(event, panelRef.current);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      opener?.focus();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-end sm:items-stretch sm:p-2">
      <div aria-hidden="true" onClick={onClose} className="guide-backdrop absolute inset-0" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-guide-title"
        className="guide-sheet relative flex max-h-[90dvh] w-full flex-col rounded-t-[1.5rem] text-[var(--ink-primary)] sm:max-h-none sm:max-w-[30rem] sm:rounded-[1.25rem]"
      >
        <div aria-hidden="true" className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[var(--border-strong)] sm:hidden" />
        <div className="flex items-start justify-between gap-3 px-6 pt-4 pb-5 sm:pt-6">
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[0.625rem] bg-[var(--brand-soft)] text-[var(--brand-primary)] shadow-[inset_0_0_0_1px_rgb(214_188_139/0.2)]"
            >
              <BookOpen className="h-4 w-4" strokeWidth={1.5} />
            </span>
            <div>
              <h2 id="quick-guide-title" className="display text-[1.5rem]">
                Quick guide
              </h2>
              <p className="mt-1.5 text-sm text-[var(--ink-muted)]">How to read the charts, in two minutes.</p>
            </div>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            className="btn-quiet focus-ring inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-[0.625rem] px-3 text-sm font-medium"
          >
            <span>Close</span>
            <X className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto border-t border-[rgb(243_239_230/0.08)] px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] pt-6">
          <BasicsBlock onClose={onClose} />
          <GuideSection id="guide-spots" title="Common spots">
            <p>Situations after the flop, one at a time. Pick an action, then see what our solve does.</p>
            <SpotsEntry variant="button" label="Open the common spots" onOpen={onClose} />
          </GuideSection>
          <GuideSection id="guide-layout" title="How the chart is laid out">
            <p>
              Every starting hand has one square in a 13 by 13 grid. Pairs run down the diagonal
              from the top left. Suited hands are above the diagonal. Offsuit hands are below it.
            </p>
            <div className="rounded-xl bg-[var(--matrix-tray)] p-1.5 shadow-[inset_0_1px_0_rgb(255_255_255/0.03),0_0_0_1px_var(--matrix-tray-border)]" role="img" aria-label="A three by three corner of the chart: pairs on the diagonal, suited hands above it, offsuit hands below it.">
              <div className="grid grid-cols-3 gap-1 text-center">
                {EXAMPLE_GRID.map((cell) => {
                  const { style, className } = openStateStyle(cell.state);
                  return (
                    <div
                      key={cell.hand}
                      style={style}
                      className={`relative rounded-[6px] py-2.5 ${cell.kind === 'Pair' ? 'diag-mark' : ''} ${className}`}
                    >
                      <div className="font-num text-sm font-semibold leading-none">{cell.hand}</div>
                      <div className="mt-1 text-xs font-medium">{cell.kind}</div>
                    </div>
                  );
                })}
              </div>
            </div>
            <p>
              The grid above is a made-up example of the top left corner, not real strategy. The
              small corner mark shows a pair.
            </p>
          </GuideSection>
          <GuideSection id="guide-states" title="Always, sometimes and never">
            <p>
              The solver is a program that works out how often each action should be used. These are
              its answers for each hand.
            </p>
            <ul className="space-y-3">
              {(['always', 'sometimes', 'never'] as const).map((state) => (
                <li key={state} className="flex items-center gap-3">
                  <StateSwatch state={state} />
                  <p>
                    <strong className="text-[var(--ink-primary)]">{OPEN_STATE_LABEL[state]}.</strong>{' '}
                    {STATE_MEANING[state]}
                  </p>
                </li>
              ))}
            </ul>
            <p>
              <strong className="text-[var(--ink-primary)]">What sometimes means for you:</strong>{' '}
              both choices are close in value. Until you want more detail, pick the more common
              one. You do not need a random number at the table.
            </p>
          </GuideSection>

          <GuideSection id="guide-grades" title="How Practise grades you">
            <dl className="space-y-2">
              {GRADES.map((grade) => (
                <div key={grade}>
                  <dt className="inline font-semibold text-[var(--ink-primary)]">{GRADE_LABEL[grade]}: </dt>
                  <dd className="inline">{GRADE_MEANING[grade]}</dd>
                </div>
              ))}
            </dl>
          </GuideSection>

          <GuideSection id="guide-words" title="Words in the explanations">
            <dl className="space-y-2">
              {WORDS.map((entry) => (
                <div key={entry.word}>
                  <dt className="inline font-semibold text-[var(--ink-primary)]">{entry.word}: </dt>
                  <dd className="inline">{entry.meaning}</dd>
                </div>
              ))}
            </dl>
          </GuideSection>

          <GuideSection id="guide-size" title="The raise size setting">
            <p>
              Each raise size has its own chart, solved separately. Pick the size you really use at
              your table. The small blind raises a little more than the other seats at every size.
            </p>
          </GuideSection>

          <GuideSection id="guide-source" title="Where the answers come from">
            <p>
              <a href={routeHref('/about')} onClick={onClose} className={LINK_CLASS}>
                How the answers are computed
              </a>{' '}
              explains the solver, its settings, the checks the charts pass and where the model is
              weak.
            </p>
          </GuideSection>
        </div>
      </div>
    </div>
  );
}
