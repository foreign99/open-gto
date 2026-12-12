import { useId, type CSSProperties } from 'react';
import { hasCloseHands } from '../../lib/close-mark';
import { SIMPLIFIED_LINE, type ChartStyle } from '../../lib/chart-style';
import { formatEv } from '../../lib/ev-view';
import { spotTotals, type DrillSpot } from '../../lib/drill-spot';
import type { AnswerMark, SpotSession } from '../../lib/drill-spot-play';
import { formatShare } from '../../lib/vs-raise-labels';
import { PreflopMatrix } from '../PreflopMatrix';
import { CloseMark } from '../grid/CloseMark';
import { HandGrid, type HandGridCell } from '../grid/HandGrid';
import { FillSwatch } from '../vsraise/VsRaiseParts';
import { VsRaiseGrid } from '../vsraise/VsRaiseGrid';
import { SpotSegments } from './SpotSegments';

export type ChartPanelView = 'mine' | 'solver';

const MARK_WORDS: Record<AnswerMark, string> = { good: 'best play', ok: 'also played', bad: 'missed' };
const MARK_GLYPH: Record<AnswerMark, string> = { good: '✓', ok: '~', bad: '×' };

const MIXED_LINE = 'Each hand is split by how often the solver takes each action.';
export const MINE_LINE = 'The chart fills in as you answer. The outlined hand is the one on the table.';

/** What a hand reads as in the detail line: "AKs: fold 0%, call 100% (+0.85bb), three-bet 0% (-0.74bb)". Null when the hand is not in the chart. */
export function handDetailText(spot: DrillSpot, hand: string): string {
  const own = spot.hands[hand];
  if (!own) return `${hand}: not in your range here.`;
  const parts = spot.options.map((option) => {
    const share = formatShare(own.shares[option.action] ?? 0);
    const value = own.ev?.[option.action];
    const worth = option.action === 'fold' || value === undefined ? '' : ` (${formatEv(value, 2)})`;
    return `${option.name.toLowerCase()} ${share}${worth}`;
  });
  return `${hand}: ${parts.join(', ')}`;
}

function MyAnswers({ spot, session, current }: { spot: DrillSpot; session: SpotSession; current: string }) {
  const cellFor = (hand: string): HandGridCell => {
    if (!spot.hands[hand]) {
      return { label: `${hand}, not in your range here`, style: {}, className: 'vr-cell vr-cell-grey', isStatic: true };
    }
    const mark = session.marks[hand];
    // The close mark shows once the hand has been answered, so it does not give the hand away.
    const close = mark && spot.hands[hand].close ? <CloseMark /> : null;
    return {
      label: `${hand}, ${mark ? MARK_WORDS[mark] : 'not seen yet'}`,
      style: {},
      className: `sd-mark sd-mark-${mark ?? 'none'}`,
      isStatic: true,
      marks: (
        <>
          {mark && (
            <span className="sd-mark-glyph" aria-hidden="true">
              {MARK_GLYPH[mark]}
            </span>
          )}
          {close}
        </>
      ),
    };
  };
  return <HandGrid label="Your answers, 13 by 13" selectedHand={current} cellFor={cellFor} onSelectHand={() => undefined} />;
}

function SolverChart({ spot, chartStyle, selected, onSelect }: { spot: DrillSpot; chartStyle: ChartStyle; selected: string | null; onSelect: (hand: string) => void }) {
  const { ref } = spot;
  if (ref.kind === 'vs-raise') {
    return <VsRaiseGrid chart={ref.chart} selectedHand={selected} onSelectHand={(hand) => onSelect(hand)} chartStyle={chartStyle} />;
  }
  return (
    <PreflopMatrix
      hands={ref.chart.hands}
      showExact={false}
      chartStyle={chartStyle}
      selectedHand={selected}
      opensDialog={false}
      selectsOnFocus
      onSelectHand={(hand) => onSelect(hand)}
      closeThresholdBb={hasCloseHands(ref.chart.hands) ? spot.closeThresholdBb : undefined}
    />
  );
}

function Totals({ spot }: { spot: DrillSpot }) {
  const totals = spotTotals(spot);
  const rows = spot.options.map((option) => ({ option, pct: totals[option.action] ?? 0 }));
  const sum = rows.reduce((total, row) => total + row.pct, 0) || 1;
  return (
    <div className="sd-totals">
      <div className="vr-totals-bar sd-totals-bar" aria-hidden="true">
        {rows.map(({ option, pct }) => (
          <i key={option.action} className="vr-fill" data-action={option.action} style={{ flexBasis: `${(pct / sum) * 100}%` } as CSSProperties} />
        ))}
      </div>
      <ul className="learn-legend" aria-label="Legend with the solver totals">
        {rows.map(({ option, pct }) => (
          <li key={option.action}>
            <FillSwatch kind={option.action} />
            <span>{option.name}</span>
            <b className="font-num">{formatShare(pct)}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

function MineLegend({ spot, session }: { spot: DrillSpot; session: SpotSession }) {
  const seen = Object.keys(session.marks).length;
  return (
    <ul className="learn-legend" aria-label="Legend">
      {(['good', 'ok', 'bad'] as const).map((mark) => (
        <li key={mark}>
          <i className={`sd-mark-swatch sd-mark-${mark}`} aria-hidden="true" />
          <span>{{ good: 'Best play', ok: 'Also played', bad: 'Missed' }[mark]}</span>
        </li>
      ))}
      <li>
        <span className="font-num">
          {seen} of {Object.keys(spot.hands).length} hands seen
        </span>
      </li>
    </ul>
  );
}

interface SpotChartPanelProps {
  spot: DrillSpot;
  session: SpotSession;
  /** The hand on the table. */
  current: string;
  view: ChartPanelView;
  onView: (view: ChartPanelView) => void;
  chartStyle: ChartStyle;
  onChartStyle: (style: ChartStyle) => void;
  selected: string | null;
  onSelect: (hand: string | null) => void;
  onReset: () => void;
}

/** "My answers" fills in as you play; "Solver chart" is the real chart, in the Simplified or Mixed look chosen on the Learn screens. */
export function SpotChartPanel({ spot, session, current, view, onView, chartStyle, onChartStyle, selected, onSelect, onReset }: SpotChartPanelProps) {
  const headingId = useId();
  const solver = view === 'solver';
  const hint = !solver ? MINE_LINE : chartStyle === 'simplified' ? SIMPLIFIED_LINE : MIXED_LINE;
  return (
    <section className="panel sd-panel sd-chart" aria-label="Chart for this spot">
      <div className="sd-row">
        <SpotSegments
          legend="Chart shows"
          name="spot-chart-view"
          value={view}
          onChange={(next) => {
            onView(next);
            if (next === 'mine') onSelect(null);
          }}
          choices={[
            { value: 'mine', label: 'My answers' },
            { value: 'solver', label: 'Solver chart' },
          ]}
        />
        {solver && (
          <SpotSegments
            legend="How each hand is drawn"
            name="spot-chart-style"
            value={chartStyle}
            onChange={onChartStyle}
            choices={[
              { value: 'simplified', label: 'Simplified' },
              { value: 'mixed', label: 'Mixed' },
            ]}
          />
        )}
      </div>
      {solver && <Totals spot={spot} />}
      <p className="sd-hint">{hint}</p>
      <div className="sd-grid">
        {solver ? <SolverChart spot={spot} chartStyle={chartStyle} selected={selected} onSelect={onSelect} /> : <MyAnswers spot={spot} session={session} current={current} />}
      </div>
      {!solver && <MineLegend spot={spot} session={session} />}
      <p className="sd-detail" aria-live="polite">
        {solver ? (selected ? handDetailText(spot, selected) : 'Select a hand to see its exact split and value.') : ''}
      </p>
      <div>
        <h2 id={headingId} className="eyebrow sd-missed-title">
          Missed this session
        </h2>
        {session.missed.length > 0 ? (
          <ul aria-labelledby={headingId} className="sd-missed">
            {session.missed.map((hand) => (
              <li key={hand} className="font-num">
                {hand}
              </li>
            ))}
          </ul>
        ) : (
          <p className="sd-empty">Nothing missed yet.</p>
        )}
      </div>
      <button type="button" className="sd-link focus-ring" onClick={onReset}>
        Start this spot again
      </button>
    </section>
  );
}
