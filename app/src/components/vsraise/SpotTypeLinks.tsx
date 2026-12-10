import { routeHref, vsRaiseParam, type RoutePath } from '../../shell/routes';
import '../../styles/vs-raise.css';

interface SpotTypeLinksProps {
  base: Extract<RoutePath, '/learn' | '/practise'>;
  current: 'opening' | 'raise';
}

/** Two links that switch between the opening charts and the charts after a raise. */
export function SpotTypeLinks({ base, current }: SpotTypeLinksProps) {
  const items = [
    { id: 'opening', label: 'Opening', href: routeHref(base) },
    { id: 'raise', label: 'After a raise', href: routeHref(base, vsRaiseParam()) },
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
