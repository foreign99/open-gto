import { BookOpen, Compass, HelpCircle, Target, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react';
import { Footer } from '../components/Footer';
import { PRODUCT_NAME } from '../lib/brand';
import { BrandMark } from './BrandMark';
import { routeHref, type ModeRoute, type RoutePath } from './routes';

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
  route: RoutePath;
  onOpenGuide: () => void;
  /**
   * The current screen. Each screen renders its own <main> element; the shell does not,
   * so that no page ends up with two.
   */
  children: ReactNode;
}

function topLinkClass(isActive: boolean, display: string): string {
  return `focus-ring ${display} min-h-10 items-center px-3 text-sm font-semibold transition-colors ${
    isActive
      ? 'text-[var(--ink-primary)] shadow-[inset_0_-2px_0_var(--brand-primary)]'
      : 'rounded-lg text-[var(--ink-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--ink-primary)]'
  }`;
}

function bottomLinkClass(isActive: boolean): string {
  return `focus-ring relative flex h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs transition-colors ${
    isActive
      ? 'font-bold text-[var(--brand-primary)]'
      : 'font-semibold text-[var(--ink-faint)] hover:text-[var(--ink-primary)]'
  }`;
}

/**
 * Page frame: skip link, top bar (brand mark, navigation from tablet width, About, Quick
 * Guide) and, below the `md` breakpoint, a fixed bottom bar with the three modes.
 */
export function AppShell({ route, onOpenGuide, children }: AppShellProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  const isFirstRender = useRef(true);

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
    <div className="flex min-h-dvh flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <a
        href={`#${CONTENT_ID}`}
        onClick={skipToContent}
        className="focus-ring sr-only z-50 rounded-lg bg-[var(--brand-primary)] px-4 py-2 text-sm font-semibold text-[var(--brand-ink)] focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="flex min-h-14 w-full items-center justify-between gap-3 px-4 sm:px-5 lg:px-6 xl:px-8">
          <a
            href={routeHref('/')}
            aria-label={`${PRODUCT_NAME}, home`}
            className="focus-ring -mx-1 rounded-lg px-1 py-2 text-[var(--ink-primary)] hover:text-[var(--brand-primary)]"
          >
            <BrandMark />
          </a>

          <div className="flex items-center gap-1">
            <nav aria-label="Main" className="flex items-center gap-1">
              {MODE_NAV.map(({ path, label }) => (
                <a
                  key={path}
                  href={routeHref(path)}
                  aria-current={route === path ? 'page' : undefined}
                  className={topLinkClass(route === path, 'hidden md:inline-flex')}
                >
                  {label}
                </a>
              ))}
              <a
                href={routeHref('/about')}
                aria-current={route === '/about' ? 'page' : undefined}
                className={topLinkClass(route === '/about', 'inline-flex')}
              >
                About
              </a>
            </nav>
            <button
              type="button"
              onClick={onOpenGuide}
              aria-label="Quick guide"
              className="focus-ring inline-flex min-h-10 min-w-10 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-raised)]"
            >
              <HelpCircle className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Quick guide</span>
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

      <nav
        aria-label="Modes"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] pb-[env(safe-area-inset-bottom,0px)] md:hidden"
      >
        <div className="flex">
          {MODE_NAV.map(({ path, label, Icon }) => {
            const isActive = route === path;
            return (
              <a
                key={path}
                href={routeHref(path)}
                aria-current={isActive ? 'page' : undefined}
                className={bottomLinkClass(isActive)}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 top-0 h-[3px] bg-[var(--brand-primary)]"
                  />
                )}
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{label}</span>
              </a>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
