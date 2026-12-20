import { useId, useState, type ReactNode } from 'react';
import { IN_REVIEW_NOTE } from '../../lib/vs-raise-labels';
import '../../styles/frame.css';

interface OneLayoutProps {
  /** The page's own heading. It is read by a screen reader and not drawn: the chart panel carries the visible title. */
  heading: string;
  setup: ReactNode;
  strip: ReactNode;
  chart: ReactNode;
  side: ReactNode;
  /** Below the frame: notes, legends and links. */
  notes?: ReactNode;
}

/**
 * The frame of every chart screen: the setup row, the strip of the hand's line, the chart at
 * about 62 percent and one panel at about 38 percent. Under 900px they stack in that order.
 */
export function OneLayout({ heading, setup, strip, chart, side, notes }: OneLayoutProps) {
  return (
    <main className="of-page">
      <h1 className="sr-only">{heading}</h1>
      {setup}
      {strip}
      <div className="of-frame">
        {chart}
        {side}
      </div>
      {notes && <div className="of-notes">{notes}</div>}
    </main>
  );
}

interface ChartFrameProps {
  title: string;
  /** The chart comes from a solve that is still being checked. */
  inReview?: boolean;
  /** What the In review tag says in full. */
  reviewNote?: string;
  /** What the "?" button shows. */
  help: ReactNode;
  /** The switches of the header. */
  switches?: ReactNode;
  /** "Drill this chart" and "Report". */
  actions?: ReactNode;
  /** Covers the grid, as a drill does before the answer. */
  cover?: ReactNode;
  /** One line under the grid: what the colors mean. Its room is kept free when it is empty. */
  legend?: ReactNode;
  /** The grid, or whatever stands in for it. */
  children: ReactNode;
}

/** The chart panel: a header on one line, the grid in the one size and place, and a line under it. */
export function ChartFrame({ title, inReview = false, reviewNote = IN_REVIEW_NOTE, help, switches, actions, cover, legend, children }: ChartFrameProps) {
  const [helpOpen, setHelpOpen] = useState(false);
  const helpId = useId();
  const reviewId = useId();
  return (
    <section aria-label="Chart" className="of-panel of-chart">
      <div className="of-bar">
        <h2 className="of-title" title={title}>
          {title}
        </h2>
        {inReview && (
          <>
            <button type="button" className="of-tag focus-ring" title={reviewNote} aria-describedby={reviewId} aria-expanded={helpOpen} aria-controls={helpId} onClick={() => setHelpOpen(!helpOpen)}>
              In review
            </button>
            <span id={reviewId} className="sr-only">
              {reviewNote}
            </span>
          </>
        )}
        <div className="of-tools">
          {switches}
          <button type="button" className="of-btn focus-ring" aria-label="How to read this chart" aria-expanded={helpOpen} aria-controls={helpId} onClick={() => setHelpOpen(!helpOpen)}>
            ?
          </button>
          {actions}
        </div>
      </div>
      {helpOpen && (
        <div id={helpId} className="of-help">
          {help}
          {inReview && <p className="m-0 mt-1">{reviewNote}</p>}
        </div>
      )}
      <div className="of-gridbox">
        {children}
        {cover && <div className="of-cover">{cover}</div>}
      </div>
      <div className="of-legend">{legend}</div>
    </section>
  );
}
