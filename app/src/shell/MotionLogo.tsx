import { useEffect, useMemo, useRef, useState, type AnimationEvent, type ReactNode } from 'react';
import { PRODUCT_NAME } from '../lib/brand';
import { readItem, writeItem } from '../lib/safe-storage';
import './logo-motion.css';
import { createHoverGate, INTRO_SEEN_KEY, RUN_LIMIT_MS, shouldPlayIntro, type HoverGate } from './logo-motion';

const ORDER = ['spade', 'heart', 'club', 'diamond'] as const;

/**
 * The suit artwork, copied from the champagne suit files of the logo kit. Every suit is drawn in
 * the same frame (translate 16 16, scale 1.45), so they share one centre.
 */
const SUITS: Record<(typeof ORDER)[number], ReactNode> = {
  spade: (
    <path d="M0-6.4C1.4-4.6 6-2 6 1.2C6 3.3 4.5 4.6 2.9 4.6C1.9 4.6 1 4.1 .55 3.3C.7 4.8 1.3 5.8 2.6 6.4L-2.6 6.4C-1.3 5.8-.7 4.8-.55 3.3C-1 4.1-1.9 4.6-2.9 4.6C-4.5 4.6-6 3.3-6 1.2C-6-2-1.4-4.6 0-6.4Z" />
  ),
  heart: (
    <path
      transform="translate(0 -0.1)"
      d="M0 6C-1.6 4.4-6.2 1.2-6.2-2.2C-6.2-4.4-4.6-5.8-2.9-5.8C-1.6-5.8-.5-5-0-3.8C.5-5 1.6-5.8 2.9-5.8C4.6-5.8 6.2-4.4 6.2-2.2C6.2 1.2 1.6 4.4 0 6Z"
    />
  ),
  club: (
    <>
      <circle cx="0" cy="-3.3" r="2.85" />
      <circle cx="-3.25" cy="1.35" r="2.85" />
      <circle cx="3.25" cy="1.35" r="2.85" />
      <circle cx="0" cy="0.6" r="1.8" />
      <path d="M-.6 1.8C-.6 4.4-1.3 5.7-2.6 6.4L2.6 6.4C1.3 5.7.6 4.4.6 1.8Z" />
    </>
  ),
  diamond: <path d="M0-6.6C1.4-4.2 3.2-1.9 5 0C3.2 1.9 1.4 4.2 0 6.6C-1.4 4.2-3.2 1.9-5 0C-3.2-1.9-1.4-4.2 0-6.6Z" />,
};

const media = (query: string): boolean => typeof window !== 'undefined' && window.matchMedia(query).matches;
const reducedMotion = () => media('(prefers-reduced-motion: reduce)');
const canHover = () => media('(hover: hover) and (pointer: fine)') && !reducedMotion();

function introSeen(): boolean {
  return readItem('session', INTRO_SEEN_KEY) === '1';
}

function markIntroSeen(): void {
  writeItem('session', INTRO_SEEN_KEY, '1');
}

/** The animated suit tile, laid over the tile of the logo file. Decorative: hidden from assistive technology. */
function SuitTile({ onDone }: { onDone: () => void }) {
  const onAnimationEnd = (event: AnimationEvent<SVGSVGElement>) => {
    if ((event.target as Element).classList.contains('gl-diamond')) onDone();
  };
  return (
    <svg
      className="gl-logo"
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
      data-state="playing"
      data-testid="logo-run"
      onAnimationEnd={onAnimationEnd}
    >
      <rect className="gl-tile" width="32" height="32" rx="8" fill="#D6BC8B" />
      <svg className="gl-clip" x="0" y="0" width="32" height="32" viewBox="0 0 32 32">
        <g fill="#1A1711">
          {ORDER.map((suit) => (
            <g key={suit} className={`gl-suit gl-${suit}`}>
              <g transform="translate(16 16) scale(1.45)">{SUITS[suit]}</g>
            </g>
          ))}
        </g>
      </svg>
    </svg>
  );
}

interface MotionLogoProps {
  /** True on the landing page: the only page that plays the page-open run. */
  onLanding: boolean;
  /** Where the link goes. */
  href: string;
  className?: string;
}

/**
 * The logo as the home link. The static logo file always stays on screen, name included; a run
 * only lays an animated suit tile over the file's own tile, so the name is never redrawn and
 * nothing moves in the layout. The link carries the one accessible name.
 */
export function MotionLogo({ onLanding, href, className = '' }: MotionLogoProps) {
  const [running, setRunning] = useState(() =>
    shouldPlayIntro({ reducedMotion: reducedMotion(), alreadySeen: introSeen(), onLanding }),
  );
  const gate = useRef<HoverGate | null>(null);
  const limit = useRef<ReturnType<typeof setTimeout> | null>(null);

  const finish = useMemo(
    () => () => {
      if (limit.current !== null) clearTimeout(limit.current);
      limit.current = null;
      setRunning(false);
      gate.current?.end();
    },
    [],
  );

  useEffect(() => {
    const hoverGate = createHoverGate({ canHover, run: () => setRunning(true) });
    gate.current = hoverGate;
    return () => {
      hoverGate.dispose();
      gate.current = null;
    };
  }, []);

  // The page-open run: marks the session, and also starts it when the visitor reaches the
  // landing page after another page was opened first.
  useEffect(() => {
    if (!onLanding) return;
    const play = shouldPlayIntro({ reducedMotion: reducedMotion(), alreadySeen: introSeen(), onLanding });
    // The first render already started the run; React may run this effect twice in development.
    if (play || running) markIntroSeen();
    if (play) setRunning(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onLanding]);

  // Tell the hover gate about any run, however it started, and stop a run the browser never ends.
  useEffect(() => {
    if (!running) return;
    gate.current?.begin();
    limit.current = setTimeout(finish, RUN_LIMIT_MS);
    return () => {
      if (limit.current !== null) clearTimeout(limit.current);
      limit.current = null;
    };
  }, [running, finish]);

  return (
    <a
      href={href}
      aria-label={`${PRODUCT_NAME} home`}
      className={`gl-brand focus-ring ${className}`}
      onPointerEnter={(event) => gate.current?.enter(event.pointerType)}
      onPointerLeave={(event) => gate.current?.leave(event.pointerType)}
    >
      <span className="gl-wrap">
        <img
          className="gl-rest"
          src={`${import.meta.env.BASE_URL}svg/gto-libre-logo-on-dark.svg`}
          alt=""
          width="175.25"
          height="40"
          data-testid="logo-rest"
        />
        {running && <SuitTile onDone={finish} />}
      </span>
    </a>
  );
}
