import type { TableFormat } from '@schema/preflop.types';
import { BookOpen, Compass, HelpCircle, Search, Target, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Footer } from '../components/Footer';
import { PRODUCT_NAME } from '../lib/brand';
import type { AnyOpeningSeat } from '../lib/preflop';
import '../styles/shell.css';
import { BrandMark } from './BrandMark';
import { CommandPalette } from './CommandPalette';
import { StatusChip } from './StatusChip';
import { routeHref, type ModeRoute, type Route } from './routes';

interface ModeNavItem {
  path: ModeRoute;
  label: string;
  Icon: LucideIcon;
}

const MODE_NAV: readonly ModeNavItem[] = [
  { path: '/learn', label: 'Learn', Icon: BookOpen },
  { path: '/practise', label: 'Practise', Icon: Target },
  { path: '/explore', label: 'Explore', Icon: Compass },
];

const CONTENT_ID = 'content';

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
 * Page frame: skip link, a glass top bar (brand mark, the navigation pill from tablet width,
 * About, the placeholder chip, search and the Quick Guide) and, below the `md` breakpoint, a
 * floating dock with the three modes.
 */
export function AppShell({ route, onOpenGuide, onOpenChart, children }: AppShellProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  const isFirstRender = useRef(true);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  usePaletteShortcut(setIsPaletteOpen);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    window.scrollTo({ top: 0 });
    contentRef.current?.focus({ preventScroll: true });
  }, [route]);

  const skipToContent = (event: MouseEvent<HTMLAnchorElement>) => {
    // A plain #anchor would be read as a route by the hash router.
    event.preventDefault();
    contentRef.current?.focus();
  };

  return (
    <div className="flex min-h-dvh flex-col text-[var(--ink-primary)]">
      <a
        href={`#${CONTENT_ID}`}
        onClick={skipToContent}
        className="focus-ring btn-metal sr-only z-50 rounded-lg px-4 py-2 text-sm font-semibold focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to main content
      </a>

      <header className="shell-top">
        <div className="page shell-top-in">
          <a
            href={routeHref('/')}
            aria-label={`${PRODUCT_NAME}, home`}
            className="focus-ring -mx-1 rounded-lg px-1 py-2 text-[var(--ink-primary)] hover:text-[var(--brand-primary)]"
          >
            <BrandMark />
          </a>

          <nav aria-label="Main" className="shell-nav">
            {MODE_NAV.map(({ path, label }) => (
              <a
                key={path}
                href={routeHref(path)}
                aria-current={route.path === path ? 'page' : undefined}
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
            aria-current={route.path === path ? 'page' : undefined}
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
