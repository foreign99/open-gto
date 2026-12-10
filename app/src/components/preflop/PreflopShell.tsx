import type { ReactNode } from 'react';
import { SpotTypeLinks } from '../vsraise/SpotTypeLinks';
import '../../styles/learn.css';
import '../../styles/preflop-shell.css';

type SpotKind = 'opening' | 'raise' | 'library';

interface PreflopShellProps {
  title: string;
  current: SpotKind;
  /** The name of the left column for a screen reader. */
  sideLabel?: string;
  /** The name of the centre column for a screen reader. */
  chartLabel?: string;
  /** Table size and raise size, where the mode has them. Shown right under the mode switch. */
  settings?: ReactNode;
  /** The seat controls of the mode. Each block is its own `.learn-section`. */
  controls?: ReactNode;
  /** Lesson links and other reading, below the seat controls. */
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
 * The frame of the three preflop screens (opening, after a raise, preflop library): the mode
 * switch and settings on the left, the situation heading and the grid in the middle, the detail
 * on the right. Only the seat controls differ between the modes.
 */
export function PreflopShell({
  title,
  current,
  sideLabel = 'Chart settings',
  chartLabel = 'Chart',
  settings,
  controls,
  about,
  header,
  grid,
  foot,
  detail,
  notes,
  after,
}: PreflopShellProps) {
  return (
    <main className="page learn-page">
      <div className="learn-layout pf-layout">
        <section aria-label={sideLabel} className="learn-inspector panel pf-side">
          <h1 className="learn-title">{title}</h1>
          <div className="learn-section pf-mode">
            <SpotTypeLinks base="/learn" current={current} />
          </div>
          {settings && <div className="learn-section pf-settings">{settings}</div>}
          {controls}
          {about && <div className="learn-section pf-about">{about}</div>}
        </section>

        <section aria-label={chartLabel} className="learn-chart pf-chart">
          <div className="pf-fit">
            {header}
            <div className="pf-grid-slot">{grid}</div>
          </div>
          {foot}
        </section>

        {detail && <div className="learn-detail pf-detail">{detail}</div>}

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
}

/** The block above the grid. All three screens fill it the same way: heading, one line, legend. */
export function ChartHeader({ heading, summary, legend }: ChartHeaderProps) {
  return (
    <div className="pf-head">
      <div className="pf-head-top">
        {heading}
        {summary}
      </div>
      {legend && <div className="pf-head-key">{legend}</div>}
    </div>
  );
}
