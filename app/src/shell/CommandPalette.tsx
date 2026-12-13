import type { TableFormat } from '@schema/preflop.types';
import {
  BookOpen,
  Compass,
  GraduationCap,
  Grid3x3,
  Layers,
  Milestone,
  Calculator,
  HelpCircle,
  History,
  PlusCircle,
  Home,
  Info,
  Search,
  Target,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { seatName } from '../components/drill/seat-info';
import { getLesson, ladderIds } from '../lib/basics';
import { openingSeats, type AnyOpeningSeat } from '../lib/preflop';
import { HAND_PLAY_PARAM, LIBRARY_PARAM, routeHref, vsRaiseParam, type RoutePath } from './routes';

export interface PaletteAction {
  group: 'Go to' | 'Basics' | 'Common spots' | 'First to act' | 'Facing a raise' | 'Help';
  label: string;
  hint: string;
  Icon: LucideIcon;
  run: () => void;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenGuide: () => void;
  /** Opens Learn on one seat's chart. */
  onOpenChart: (seat: AnyOpeningSeat, format: TableFormat) => void;
}

/** A page of the app: the route, an optional parameter, the label, the hint and the icon. */
type PageEntry = readonly [RoutePath, string | undefined, string, string, LucideIcon];

const PAGES: ReadonlyArray<PageEntry> = [
  ['/', undefined, 'Home', 'Page', Home],
  ['/learn', undefined, 'First to act: what to open with', 'Learn', BookOpen],
  ['/learn', vsRaiseParam(), 'Facing a raise: what to do after a raise or re-raise', 'Learn', BookOpen],
  ['/learn', LIBRARY_PARAM, 'Any situation: build a spot seat by seat', 'Learn', BookOpen],
  ['/learn', HAND_PLAY_PARAM, 'Play a hand: follow one hand seat by seat', 'Learn', BookOpen],
  ['/practice', undefined, 'Practice: start a drill', 'Practice', Target],
  ['/practice', vsRaiseParam(), 'Practice: facing a raise', 'Practice', Target],
  ['/spots', undefined, 'Common spots: situations after the flop', 'Learn', Layers],
  ['/explore', undefined, 'Explore the flop, turn and river', 'Explore', Compass],
  ['/hands', 'new', 'Record a hand', 'Hands', PlusCircle],
  ['/hands', undefined, 'Your hands', 'Hands', History],
  ['/about', undefined, 'About the solver', 'About', Info],
  ['/next', undefined, "What's next: what is being worked on", 'Page', Milestone],
  ['/work', undefined, 'The work behind a chart: how much computing', 'Page', Calculator],
];

const FORMAT_WORDS: Record<TableFormat, string> = { '6max': '6 players', '9max': '9 players' };

/**
 * The "Basics" group: the basics home and one entry for each lesson that exists. Nothing while
 * there are no lessons. Lesson titles come from the lessons themselves.
 */
export function basicsActions(
  ladder: readonly string[],
  titleOf: (id: string) => string | undefined,
  go: (path: RoutePath, param?: string) => void,
): PaletteAction[] {
  if (ladder.length === 0) return [];
  const home: PaletteAction = {
    group: 'Basics',
    label: 'Start from the basics',
    hint: 'Lessons',
    Icon: GraduationCap,
    run: () => go('/basics'),
  };
  const lessons = ladder.flatMap((id): PaletteAction[] => {
    const title = titleOf(id);
    if (!title) return [];
    return [{ group: 'Basics', label: title, hint: 'Lesson', Icon: GraduationCap, run: () => go('/basics', id) }];
  });
  return [home, ...lessons];
}

const goTo = (path: RoutePath, param?: string) => {
  window.location.hash = routeHref(path, param);
};

function buildActions(props: CommandPaletteProps, chartsAfterRaise: readonly PaletteAction[], spotActions: readonly PaletteAction[]): PaletteAction[] {
  const pages = PAGES.map(([path, param, label, hint, Icon]): PaletteAction => ({
    group: 'Go to',
    label,
    hint,
    Icon,
    run: () => goTo(path, param),
  }));
  const basics = basicsActions(ladderIds(), (id) => getLesson(id)?.title, goTo);
  const charts = (['6max', '9max'] as const).flatMap((format) =>
    openingSeats(format).map(
      (seat): PaletteAction => ({
        group: 'First to act',
        label: `${seatName(seat)}, ${FORMAT_WORDS[format]}`,
        hint: seat,
        Icon: Grid3x3,
        run: () => props.onOpenChart(seat, format),
      }),
    ),
  );
  const help: PaletteAction = {
    group: 'Help',
    label: 'Quick guide: how to read a chart and how answers are graded',
    hint: 'Guide',
    Icon: HelpCircle,
    run: props.onOpenGuide,
  };
  return [...pages, ...basics, ...spotActions, ...charts, ...chartsAfterRaise, help];
}

/** Every word of the query appears in the label, the hint or the group. */
export function matchesQuery(action: Pick<PaletteAction, 'group' | 'label' | 'hint'>, query: string): boolean {
  const text = `${action.label} ${action.hint} ${action.group}`.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => text.includes(word));
}

/**
 * The entries for the charts after a raise. Their data is large, so it loads the first time
 * someone types in the palette, not when the palette opens or the app starts.
 */
function useChartsAfterRaise(wanted: boolean): readonly PaletteAction[] {
  const [actions, setActions] = useState<readonly PaletteAction[]>([]);
  const started = useRef(false);
  useEffect(() => {
    if (!wanted || started.current) return;
    started.current = true;
    import('./vs-raise-palette')
      .then((module) => module.vsRaiseChartActions(goTo))
      .then(setActions)
      .catch(() => {
        started.current = false;
      });
  }, [wanted]);
  return actions;
}

/**
 * One entry for each common spot, by its setup (the title tells the answer). The spots come with
 * their content file, so they load the first time someone types in the palette.
 */
function useSpotActions(wanted: boolean): readonly PaletteAction[] {
  const [actions, setActions] = useState<readonly PaletteAction[]>([]);
  const started = useRef(false);
  useEffect(() => {
    if (!wanted || started.current) return;
    started.current = true;
    import('./spots-palette')
      .then((module) => module.spotActions(goTo))
      .then(setActions)
      .catch(() => {
        started.current = false;
      });
  }, [wanted]);
  return actions;
}

/**
 * The search palette (Ctrl K or Cmd K): jump to a page, a seat's chart or the guide. A modal
 * dialog holding one combobox; arrow keys move through the list, Enter opens, Escape closes
 * and focus goes back to where it was.
 */
export function CommandPalette(props: CommandPaletteProps) {
  const { isOpen, onClose } = props;
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const chartsAfterRaise = useChartsAfterRaise(isOpen && query.trim() !== '');
  const spotActions = useSpotActions(isOpen && query.trim() !== '');
  const shown = buildActions(props, chartsAfterRaise, spotActions).filter((action) => matchesQuery(action, query));
  const activeIndex = Math.min(active, Math.max(0, shown.length - 1));

  useEffect(() => {
    if (!isOpen) return;
    const opener = document.activeElement as HTMLElement | null;
    setQuery('');
    setActive(0);
    inputRef.current?.focus();
    return () => opener?.focus();
  }, [isOpen]);

  if (!isOpen) return null;

  const choose = (action: PaletteAction | undefined) => {
    if (!action) return;
    onClose();
    action.run();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const steps: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };
    if (event.key in steps && shown.length > 0) {
      event.preventDefault();
      setActive((activeIndex + steps[event.key] + shown.length) % shown.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      choose(shown[activeIndex]);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    } else if (event.key === 'Tab') {
      // The input is the only stop in the dialog.
      event.preventDefault();
    }
  };

  const optionId = (index: number) => `${listId}-${index}`;

  return (
    <div
      className="palette-scrim"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div role="dialog" aria-modal="true" aria-label="Search" className="palette">
        <div className="palette-input-row">
          <Search className="h-[18px] w-[18px] shrink-0" strokeWidth={1.5} aria-hidden="true" />
          <input
            ref={inputRef}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={shown.length > 0 ? optionId(activeIndex) : undefined}
            aria-label="Search pages, charts and the guide"
            placeholder="Jump to a chart, a drill or the guide"
            className="palette-input"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={handleKeyDown}
          />
          <kbd className="keycap">Esc</kbd>
        </div>
        <ul id={listId} role="listbox" aria-label="Results" className="palette-list">
          {shown.length === 0 && <li className="palette-group">Nothing matches.</li>}
          {shown.map((action, index) => (
            <PaletteRow
              key={`${action.group}-${action.label}`}
              action={action}
              id={optionId(index)}
              showGroup={index === 0 || shown[index - 1].group !== action.group}
              isActive={index === activeIndex}
              onHover={() => setActive(index)}
              onChoose={() => choose(action)}
            />
          ))}
        </ul>
        <div className="palette-foot" aria-hidden="true">
          <span>
            <kbd className="keycap">↑</kbd>
            <kbd className="keycap">↓</kbd> move
          </span>
          <span>
            <kbd className="keycap">Enter</kbd> open
          </span>
          <span>
            <kbd className="keycap">Esc</kbd> close
          </span>
        </div>
      </div>
    </div>
  );
}

function PaletteRow({
  action,
  id,
  showGroup,
  isActive,
  onHover,
  onChoose,
}: {
  action: PaletteAction;
  id: string;
  showGroup: boolean;
  isActive: boolean;
  onHover: () => void;
  onChoose: () => void;
}) {
  const { Icon } = action;
  return (
    <>
      {showGroup && (
        <li role="presentation" className="palette-group eyebrow">
          {action.group}
        </li>
      )}
      <li
        id={id}
        role="option"
        aria-selected={isActive}
        className="palette-item"
        onPointerMove={onHover}
        // Pointer down, not click: the input keeps focus, as in any combobox. Keys are
        // handled on the input (aria-activedescendant).
        onPointerDown={(event) => {
          event.preventDefault();
          onChoose();
        }}
      >
        <Icon className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
        <span>{action.label}</span>
        <span className="palette-hint">{action.hint}</span>
      </li>
    </>
  );
}
