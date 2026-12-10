import { describe, expect, it } from 'vitest';
import { faceCard } from '../src/components/hands/table-engine';

describe('hand table card markup', () => {
  it('draws a real card code', () => {
    const html = faceCard('Th');
    expect(html).toContain('aria-label="Ten of hearts"');
    expect(html).toContain('data-suit="h"');
  });

  it('draws nothing for text that is not a card code', () => {
    for (const code of ['', 'A', 'ah', 'Ax', '<i', '"h', 'Ah"', 'Ah<img src=x>', '1h']) {
      expect(faceCard(code), code).toBe('');
    }
  });
});
