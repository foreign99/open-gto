import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHoverGate, HOVER_DWELL_MS, shouldPlayIntro } from '../src/shell/logo-motion';

describe('shouldPlayIntro', () => {
  const base = { reducedMotion: false, alreadySeen: false, onLanding: true };

  it('plays on the landing page the first time in a session', () => {
    expect(shouldPlayIntro(base)).toBe(true);
  });

  it('does not play on any other page', () => {
    expect(shouldPlayIntro({ ...base, onLanding: false })).toBe(false);
  });

  it('does not play a second time in the same session', () => {
    expect(shouldPlayIntro({ ...base, alreadySeen: true })).toBe(false);
  });

  it('does not play under reduced motion', () => {
    expect(shouldPlayIntro({ ...base, reducedMotion: true })).toBe(false);
  });
});

describe('createHoverGate', () => {
  let runs: number;
  let hoverAllowed: boolean;
  let gate: ReturnType<typeof createHoverGate>;

  beforeEach(() => {
    vi.useFakeTimers();
    runs = 0;
    hoverAllowed = true;
    gate = createHoverGate({ canHover: () => hoverAllowed, run: () => (runs += 1) });
  });

  afterEach(() => {
    gate.dispose();
    vi.useRealTimers();
  });

  it('runs once the mouse has rested for the dwell time', () => {
    gate.enter('mouse');
    vi.advanceTimersByTime(HOVER_DWELL_MS - 1);
    expect(runs).toBe(0);
    vi.advanceTimersByTime(1);
    expect(runs).toBe(1);
  });

  it('runs for a pen', () => {
    gate.enter('pen');
    vi.advanceTimersByTime(HOVER_DWELL_MS);
    expect(runs).toBe(1);
  });

  it('does nothing when the pointer only crosses the logo', () => {
    gate.enter('mouse');
    vi.advanceTimersByTime(HOVER_DWELL_MS - 20);
    gate.leave('mouse');
    vi.advanceTimersByTime(1000);
    expect(runs).toBe(0);
  });

  it('never runs for touch', () => {
    gate.enter('touch');
    vi.advanceTimersByTime(1000);
    expect(runs).toBe(0);
  });

  it('does not run when hover is not allowed (no real hover pointer, or reduced motion)', () => {
    hoverAllowed = false;
    gate.enter('mouse');
    vi.advanceTimersByTime(1000);
    expect(runs).toBe(0);
  });

  it('does not run again while the pointer stays after a run', () => {
    gate.enter('mouse');
    vi.advanceTimersByTime(HOVER_DWELL_MS);
    gate.end();
    vi.advanceTimersByTime(5000);
    expect(runs).toBe(1);
  });

  it('runs again after the pointer leaves and comes back', () => {
    gate.enter('mouse');
    vi.advanceTimersByTime(HOVER_DWELL_MS);
    gate.end();
    gate.leave('mouse');
    gate.enter('mouse');
    vi.advanceTimersByTime(HOVER_DWELL_MS);
    expect(runs).toBe(2);
  });

  it('does not restart a run in progress, and counts a pointer that left during it as outside', () => {
    gate.enter('mouse');
    vi.advanceTimersByTime(HOVER_DWELL_MS);
    gate.leave('mouse');
    gate.enter('mouse');
    vi.advanceTimersByTime(1000);
    expect(runs).toBe(1);
    gate.end();
    vi.advanceTimersByTime(1000);
    expect(runs).toBe(1);
  });

  it('treats the page-open run as a run, so hover cannot stack on it', () => {
    gate.begin();
    gate.enter('mouse');
    vi.advanceTimersByTime(1000);
    expect(runs).toBe(0);
    gate.end();
    vi.advanceTimersByTime(1000);
    expect(runs).toBe(0);
    gate.leave('mouse');
    gate.enter('mouse');
    vi.advanceTimersByTime(HOVER_DWELL_MS);
    expect(runs).toBe(1);
  });

  it('drops a pending dwell on dispose', () => {
    gate.enter('mouse');
    gate.dispose();
    vi.advanceTimersByTime(1000);
    expect(runs).toBe(0);
  });
});
