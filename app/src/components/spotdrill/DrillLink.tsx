import { routeHref, spotDrillParam } from '../../shell/routes';

/** "Drill this chart": the way from a Learn chart to the drill for that exact spot. */
export function DrillLink({ chartId }: { chartId: string }) {
  return (
    <a className="pf-drill-link focus-ring" href={routeHref('/practise', spotDrillParam(chartId))}>
      Drill this chart
    </a>
  );
}
