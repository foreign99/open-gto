import { describe, expect, it } from 'vitest';
import type { ReturnTicket } from '../src/lib/basics-progress';
import { buildRungs } from '../src/lib/ladder';
import { backTarget, finishTargets } from '../src/lib/lesson-links';

const ticket: ReturnTicket = {
  lessonId: 'seats',
  route: '/practise',
  label: 'your drill, hand 7 of 20',
  createdAt: '2026-12-09T10:00:00.000Z',
};

function rungs(passed: string[], ladder = ['seats', 'chart']) {
  return buildRungs({
    ladder,
    lessonOf: (id) => ({ id, title: id, idea: 'i', minutes: 3, truth: 'rules', needs: [], steps: [], questions: { ask: 1, pool: [] } }),
    isPassed: (id) => passed.includes(id),
  });
}

describe('the back link', () => {
  it('says where the player came from and goes only to the ticket route', () => {
    expect(backTarget(ticket)).toEqual({ href: '#/practise', label: 'Back to your drill, hand 7 of 20', usesTicket: true });
  });

  it('goes to the basics home when there is no ticket', () => {
    expect(backTarget(null)).toEqual({ href: '#/basics', label: 'Back to the basics', usesTicket: false });
  });

  it('keeps a label that looks like markup as plain text and out of the address', () => {
    const odd = { ...ticket, label: '<img src=x onerror=alert(1)>' };
    const target = backTarget(odd);
    expect(target.href).toBe('#/practise');
    expect(target.label).toBe('Back to <img src=x onerror=alert(1)>');
  });
});

describe('the done screen', () => {
  it('returns to where the player came from, with the short label', () => {
    const { main, all } = finishTargets(ticket, rungs(['seats']), 'seats');
    expect(main).toEqual({ href: '#/practise', label: 'Back to your drill', usesTicket: true });
    expect(all?.href).toBe('#/basics');
  });

  it('offers the next lesson from the basics home', () => {
    const { main, all } = finishTargets(null, rungs(['seats']), 'seats');
    expect(main).toMatchObject({ href: '#/basics/chart', label: 'Next: chart' });
    expect(all).toMatchObject({ label: 'All lessons' });
  });

  it('offers the lesson list when there is nothing next', () => {
    const { main, all } = finishTargets(null, rungs(['seats', 'chart']), 'chart');
    expect(main).toMatchObject({ href: '#/basics', label: 'All lessons' });
    expect(all).toBeUndefined();
  });
});
