import type { ReactNode } from 'react';
import { useMediaQuery } from '../../shell/useMediaQuery';
import { spotMode, type SpotKind } from '../../lib/spot-modes';
import { SpotTypeLinks } from '../vsraise/SpotTypeLinks';
import '../../styles/learn.css';
import '../../styles/preflop-shell.css';

/** Below this width the layout is one column and the chart comes straight after the table and seat controls. */
const STACKED_QUERY = '(max-width: 1099px)';

interface PreflopShellProps {
  current: SpotKind;
  /** The name of the left column for a screen reader. */
  sideLabel?: string;
  /** The name of the centre column for a screen reader. */
  chartLabel?: string;
  /** Table size, and raise size where the mode has it. Right under the mode switch, the same in every mode. */
  settings: ReactNode;
  /** The table graphic, with the seats the chart is about marked. Right under the settings, the same in every mode. */
  table: ReactNode;
  /** The seat controls of the mode. Each block is its own `.learn-section`. */
  controls?: ReactNode;
  /** Reading and lesson links. Under the seat controls on wide screens, under the grid and hand detail on narrow ones. */
  about?: ReactNode;
  /** The situation heading block. It takes the height it needs; the grid gets what is left. */
  header?: ReactNode;
  /** The 13 by 13 grid, or the message that stands in for it. */
  grid: ReactNode;
  /** What sits right under the grid, such as the exact percentages switch. */
  foot?: ReactNode;
  /** Right column on wide screens, after the grid on narrow ones: table diagram and hand detail. */
  detail?: ReactNode;
  /** Long notes under the chart. */
  notes?: ReactNode;
  /** Anything that is not part of the layout, such as a dialog. */
  after?: ReactNode;
}

/**
 * The frame of the three preflop screens (first to act, facing a raise, any situation): the mode
 * switch, table size, table and seat controls on the left, the situation heading and the grid in
 * the middle, the hand detail on the right. Switching mode changes the content, never the layout.
 */
export function PreflopShell({
  current,
  sideLabel = 'Chart settings',
  chartLabel = 'Chart',
  settings,
  table,
  controls,
  about,
  header,
  grid,
  foot,
  detail,
  notes,
  after,
}: PreflopShellProps) {
  const mode = spotMode(current);
  const isStacked = useMediaQuery(STACKED_QUERY);
  const aboutBox = about ? <div className="learn-section pf-about">{about}</div> : null;
  return (
    <main className="page learn-page">
      <div className="learn-layout pf-layout">
        <section aria-label={sideLabel} className="learn-inspector panel pf-side">
          <h1 className="learn-title">{mode.label}</h1>
          <div className="learn-section pf-mode">
            <SpotTypeLinks base="/learn" current={current} />
            <p className="pf-mode-note">{mode.description}</p>
          </div>
          <div className="learn-section pf-settings">{settings}</div>
          <div className="learn-section pf-table">{table}</div>
          {(controls || (aboutBox && !isStacked)) && (
            <div className="pf-side-scroll">
              {controls}
              {!isStacked && aboutBox}
            </div>
          )}
        </section>

        <section aria-label={chartLabel} className="learn-chart pf-chart">
          <div className="pf-fit">
            {header}
            <div className="pf-grid-slot">{grid}</div>
          </div>
          {foot}
        </section>

        {detail && <div className="learn-detail pf-detail">{detail}</div>}

        {isStacked && aboutBox && <div className="learn-chart pf-about-below">{aboutBox}</div>}

        {notes && <div className="learn-chart pf-notes">{notes}</div>}
      </div>
      {after}
    </main>
  );
}

interface ChartHeaderProps {
  /** The situation heading. */
  heading: ReactNode;
  /** One line under the heading, when the mode has one. */
  summary?: ReactNode;
  /** The summary bar and the legend, right above the grid. */
  legend?: ReactNode;
  /** A short note under the heading, such as the in-review note. */
  note?: ReactNode;
  /** The Strategy / EV switch, in the same row at the foot of the heading block in every mode. */
  view?: ReactNode;
  /** The quiet "Report this chart" button. */
  report?: ReactNode;
  /** The "Drill this chart" link, at the top right of the block from 1100px and above it below that. */
  drill?: ReactNode;
  /** A line of help under the controls. `reserveLine` keeps the room for it free where a screen has none. */
  line?: ReactNode;
  reserveLine?: boolean;
}

/** The block above the grid. All three screens fill it the same way: heading, one line, legend. */
export function ChartHeader({ heading, summary, legend, note, view, report, drill, line, reserveLine }: ChartHeaderProps) {
  return (
    <div className="pf-head" data-drill={drill ? '' : undefined}>
      <div className="pf-head-top">
        {heading}
        {summary}
      </div>
      {drill && <div className="pf-head-drill">{drill}</div>}
      {(legend || view || note || report || line || reserveLine) && (
        <div className="pf-head-key">
          {legend}
          {(view || note) && (
            <div className="pf-head-controls">
              {view}
              {note}
            </div>
          )}
          {(line || reserveLine || report) && (
            <div className="pf-head-line-row">
              {line ?? (reserveLine ? <p className="pf-head-line" aria-hidden="true" /> : null)}
              {report}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
