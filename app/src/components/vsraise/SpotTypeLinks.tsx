import { LIBRARY_PARAM, routeHref, vsRaiseParam, type RoutePath } from '../../shell/routes';
import '../../styles/vs-raise.css';

interface SpotTypeLinksProps {
  base: Extract<RoutePath, '/learn' | '/practise'>;
  current: 'opening' | 'raise' | 'library';
}

/** Links that switch between the opening charts, the charts after a raise and, under Learn, the preflop library. */
export function SpotTypeLinks({ base, current }: SpotTypeLinksProps) {
  const items = [
    { id: 'opening', label: 'Opening', href: routeHref(base) },
    { id: 'raise', label: 'After a raise', href: routeHref(base, vsRaiseParam()) },
    ...(base === '/learn' ? [{ id: 'library', label: 'Preflop library', href: routeHref(base, LIBRARY_PARAM) }] : []),
  ] as const;
  return (
    <nav aria-label="Kind of spot" className="vr-spot-links">
      {items.map((item) => (
        <a
          key={item.id}
          href={item.href}
          aria-current={item.id === current ? 'page' : undefined}
          className="vr-spot-link focus-ring"
        >
          {item.label}
        </a>
      ))}
    </nav>
  );
}
