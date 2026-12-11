import { SPOT_MODES, type SpotKind } from '../../lib/spot-modes';
import { LIBRARY_PARAM, routeHref, vsRaiseParam, type RoutePath } from '../../shell/routes';
import '../../styles/vs-raise.css';

interface SpotTypeLinksProps {
  base: Extract<RoutePath, '/learn' | '/practise'>;
  current: SpotKind;
}

function hrefOf(base: SpotTypeLinksProps['base'], id: SpotKind): string {
  if (id === 'opening') return routeHref(base);
  return id === 'raise' ? routeHref(base, vsRaiseParam()) : routeHref(base, LIBRARY_PARAM);
}

/** Links that switch between the three ways to read a chart. Under Practise there is no "Any situation". */
export function SpotTypeLinks({ base, current }: SpotTypeLinksProps) {
  const modes = SPOT_MODES.filter((mode) => mode.id !== 'library' || base === '/learn');
  return (
    <nav aria-label="Kind of spot" className="vr-spot-links">
      {modes.map((mode) => (
        <a
          key={mode.id}
          href={hrefOf(base, mode.id)}
          aria-current={mode.id === current ? 'page' : undefined}
          className="vr-spot-link focus-ring"
        >
          {mode.label}
        </a>
      ))}
    </nav>
  );
}
