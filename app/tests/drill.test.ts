import { describe, expect, it } from 'vitest';
import { gradeAnswer } from '../src/lib/drill';

describe('gradeAnswer', () => {
  it('grades a raise by the raise frequency', () => {
    expect(gradeAnswer(100, 'raise')).toBe('best');
    expect(gradeAnswer(50, 'raise')).toBe('best');
    expect(gradeAnswer(49.9, 'raise')).toBe('fine');
    expect(gradeAnswer(25, 'raise')).toBe('fine');
    expect(gradeAnswer(24.9, 'raise')).toBe('rarely');
    expect(gradeAnswer(5, 'raise')).toBe('rarely');
    expect(gradeAnswer(4.9, 'raise')).toBe('mistake');
    expect(gradeAnswer(0, 'raise')).toBe('mistake');
  });

  it('grades a fold by the fold frequency (100 minus raise)', () => {
    expect(gradeAnswer(0, 'fold')).toBe('best');
    expect(gradeAnswer(50, 'fold')).toBe('best');
    expect(gradeAnswer(50.1, 'fold')).toBe('fine');
    expect(gradeAnswer(75, 'fold')).toBe('fine');
    expect(gradeAnswer(75.1, 'fold')).toBe('rarely');
    expect(gradeAnswer(95, 'fold')).toBe('rarely');
    expect(gradeAnswer(95.1, 'fold')).toBe('mistake');
    expect(gradeAnswer(100, 'fold')).toBe('mistake');
  });

  it('calls either choice best when the hand is exactly even', () => {
    expect(gradeAnswer(50, 'raise')).toBe('best');
    expect(gradeAnswer(50, 'fold')).toBe('best');
  });

  it('clamps out of range input', () => {
    expect(gradeAnswer(120, 'raise')).toBe('best');
    expect(gradeAnswer(-5, 'raise')).toBe('mistake');
  });
});
