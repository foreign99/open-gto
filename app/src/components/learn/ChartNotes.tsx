import type { PreflopChart } from '@schema/preflop.types';
import { SlimNote } from '../../shell/SlimNote';
import { requestSection } from '../../shell/pending-section';
import { routeHref } from '../../shell/routes';

/**
 * The notes that come with a solved chart, word for word from the data: how far to trust it,
 * and an extra line for a chart with hands at the edge of its range. Slim lines under the
 * chart, with a way to the page that explains how the charts were made.
 */
export function ChartNotes({ chart }: { chart: Pick<PreflopChart, 'limitsNote' | 'namedNote'> }) {
  const notes = [chart.limitsNote, chart.namedNote].filter((note): note is string => Boolean(note));
  if (notes.length === 0) return null;
  return (
    <section aria-label="Notes on this chart" className="learn-chart-notes">
      {notes.map((note) => (
        <SlimNote key={note} tone="info">
          {note}
        </SlimNote>
      ))}
      <a
        href={routeHref('/about')}
        onClick={() => requestSection('about-charts')}
        className="focus-ring learn-notes-link"
      >
        About these charts
      </a>
    </section>
  );
}
