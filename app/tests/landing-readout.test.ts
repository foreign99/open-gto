import { describe, expect, it } from 'vitest';
import { describeHandReadout } from '../src/components/landing/handReadout';

describe('describeHandReadout', () => {
  it('words each state plainly', () => {
    expect(describeHandReadout('AKs', 100, 'always')).toBe('A♠K♠ suited: always raise');
    expect(describeHandReadout('K7o', 40.2, 'sometimes')).toBe(
      'K7 offsuit: sometimes raise (about 40%)',
    );
    expect(describeHandReadout('72o', 0, 'never')).toBe('72 offsuit: fold');
    expect(describeHandReadout('77', 100, 'always')).toBe('77 pair: always raise');
  });
});
