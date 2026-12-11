import type { TableFormat } from '@schema/preflop.types';
import { BookOpen, Compass, HelpCircle, History, Search, Target, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Footer } from '../components/Footer';
import type { AnyOpeningSeat } from '../lib/preflop';
import '../styles/shell.css';
import { CommandPalette } from './CommandPalette';
import { BetaBadge } from './BetaBadge';
import { MotionLogo } from './MotionLogo';
import { PhoneNote } from './PhoneNote';
import { StatusChip } from './StatusChip';
import { NEW_HAND_PARAM, routeHref, type Route, type RoutePath } from './routes';

interface ModeNavItem {
  path: RoutePath;
  label: string;
  Icon: LucideIcon;
}

const MODE_NAV: readonly ModeNavItem[] = [
  { path: '/learn', label: 'Learn', Icon: BookOpen },
  { path: '/practise', label: 'Practise', Icon: Target },
  { path: '/explore', label: 'Explore', Icon: Compass },
  { path: '/hands', label: 'Hands', Icon: History },
];

const CONTENT_ID = 'content';

/** The common spots sit under Learn, so Learn is the current item on them. */
function isCurrent(route: Route, path: RoutePath): boolean {
  return route.path === path || (path === '/learn' && route.path === '/spots');
}

interface AppShellProps {
  route: Route;
  onOpenGuide: () => void;
  /** Opens Learn on one seat's chart (from the search palette). */
  onOpenChart: (seat: AnyOpeningSeat, format: TableFormat) => void;
  /**
   * The current screen. Each screen renders its own <main> element; the shell does not,
   * so that no page ends up with two.
   */
  children: ReactNode;
}

/** Opens the search palette on Ctrl K or Cmd K, from anywhere on the page. */
function usePaletteShortcut(setOpen: (update: (open: boolean) => boolean) => void) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen((open) => !open);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [setOpen]);
}

/**
 * Page frame: skip link, a glass top bar (logo, the navigation pill from tablet width,
 * About, the placeholder chip, search and the Quick Guide) and, below the `md` breakpoint, a
 * floating dock with the three modes.
 */
export function AppShell({ route, onOpenGuide, onOpenChart, children }: AppShellProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  const shownRoute = useRef<string | null>(null);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  usePaletteShortcut(setIsPaletteOpen);

  // On Learn and Practise the chart id after "raise" changes as the pickers move; only the
  // screen itself counts as a new page.
  const keyParam = route.path === '/learn' || route.path === '/practise' ? route.param?.split('/')[0] : route.param;
  const routeKey = `${route.path}/${keyParam ?? ''}`;
  useEffect(() => {
    // Keyed on the route, not on a first-render flag: React runs effects twice in development.
    const previous = shownRoute.current;
    shownRoute.current = routeKey;
    if (previous === null || previous === routeKey) return;
    window.scrollTo({ top: 0 });
    const holder = contentRef.current;
    const active = document.activeElement;
    // A screen that already put focus on its first control keeps it.
    if (holder && active && active !== holder && holder.contains(active)) return;
    holder?.focus({ preventScroll: true });
  }, [routeKey]);

  const skipToContent = (event: MouseEvent<HTMLAnchorElement>) => {
    // A plain #anchor would be read as a route by the hash router.
    event.preventDefault();
    contentRef.current?.focus();
  };

  const handsView =
    route.path !== '/hands' ? undefined : route.param === NEW_HAND_PARAM ? 'entry' : route.param ? 'replay' : 'list';

  return (
    <div className="flex min-h-dvh flex-col text-[var(--ink-primary)]" data-hands={handsView}>
      <a
        href={`#${CONTENT_ID}`}
        onClick={skipToContent}
        className="focus-ring btn-metal sr-only z-50 rounded-lg px-4 py-2 text-sm font-semibold focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to main content
      </a>

      <header className="shell-top">
        <div className="page shell-top-in">
          <div className="shell-brand">
            <MotionLogo href={routeHref('/')} onLanding={route.path === '/'} />
            <BetaBadge />
          </div>

          <nav aria-label="Main" className="shell-nav">
            {MODE_NAV.map(({ path, label }) => (
              <a
                key={path}
                href={routeHref(path)}
                aria-current={isCurrent(route, path) ? 'page' : undefined}
                className="shell-nav-link focus-ring max-md:hidden"
              >
                {label}
              </a>
            ))}
            <a
              href={routeHref('/about')}
              aria-current={route.path === '/about' ? 'page' : undefined}
              className="shell-nav-link focus-ring"
            >
              About
            </a>
          </nav>

          <div className="shell-actions">
            <StatusChip />
            <button
              type="button"
              onClick={() => setIsPaletteOpen(true)}
              aria-label="Search"
              aria-keyshortcuts="Control+K Meta+K"
              className="shell-pill focus-ring"
            >
              <Search className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              <span className="hidden lg:inline">Search</span>
              <kbd className="keycap hidden lg:inline-grid">Ctrl K</kbd>
            </button>
            <button
              type="button"
              onClick={onOpenGuide}
              aria-label="Quick guide"
              className="shell-pill shell-pill-round focus-ring"
            >
              <HelpCircle className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <PhoneNote />

      <div
        id={CONTENT_ID}
        ref={contentRef}
        tabIndex={-1}
        className="flex flex-1 flex-col pb-[calc(var(--bottom-bar-height)+env(safe-area-inset-bottom,0px))] outline-none md:pb-0"
      >
        <div className="flex-1">{children}</div>
        <Footer />
      </div>

      <nav aria-label="Modes" className="shell-dock">
        {MODE_NAV.map(({ path, label, Icon }) => (
          <a
            key={path}
            href={routeHref(path)}
            aria-current={isCurrent(route, path) ? 'page' : undefined}
            className="shell-dock-link focus-ring"
          >
            <Icon className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
            <span>{label}</span>
          </a>
        ))}
      </nav>

      <CommandPalette
        isOpen={isPaletteOpen}
        onClose={() => setIsPaletteOpen(false)}
        onOpenGuide={onOpenGuide}
        onOpenChart={onOpenChart}
      />
    </div>
  );
}
