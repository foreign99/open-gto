import { describe, expect, it } from 'vitest';
import { flopCards } from '../src/lib/library/flops';
import { compareFlops, flopMatchesFilter, flopTexture, groupFlops, strongNoticeText, TEXTURES } from '../src/lib/library/texture';

const cards = flopCards;
const texture = (name: string) => flopTexture(cards(name));

describe('flop texture', () => {
  it('puts each flop in one simple group', () => {
    expect(texture('Ac7d2h')).toBe('ace-high');
    expect(texture('Ac7c2h')).toBe('ace-high');
    expect(texture('Kc9d3h')).toBe('king-high');
    expect(texture('Qc9d6h')).toBe('queen-or-lower');
    expect(texture('Jc8d3h')).toBe('queen-or-lower');
    expect(texture('9c7d5h')).toBe('low-connected');
    expect(texture('Tc8d6h')).toBe('low-connected');
    expect(texture('KdKc9h')).toBe('paired');
    expect(texture('7c7d2h')).toBe('paired');
    expect(texture('AcAdAh')).toBe('paired');
    expect(texture('Qc9c6c')).toBe('monotone');
    expect(texture('Ac5c2c')).toBe('monotone');
  });

  it('takes a paired flop before suits or the high card', () => {
    expect(texture('AcAd5h')).toBe('paired');
    expect(texture('6c5d4h')).toBe('low-connected');
  });

  it('keeps ace-low wheel flops with the ace', () => {
    expect(texture('Ac4d3h')).toBe('ace-high');
  });

  it('groups a list, once each, in a fixed order, strongest first inside a group', () => {
    const names = ['Qc9c6c', 'KdKc9h', 'Kc9d3h', 'Ks9d3h', 'Ac7d2h', 'Ad8c3h', '9c7d5h', 'Jc8d3h'];
    const groups = groupFlops(names);
    expect(groups.map((g) => g.title)).toEqual([
      'Ace high',
      'King high',
      'Queen high or lower',
      'Low and connected',
      'Paired',
      'Three of one suit',
    ]);
    expect(groups[0].flops).toEqual(['Ad8c3h', 'Ac7d2h']);
    expect(groups.flatMap((g) => g.flops).sort()).toEqual([...names].sort());
  });

  it('leaves out empty groups and keeps to six headings', () => {
    expect(groupFlops(['Kc9d3h']).map((g) => g.id)).toEqual(['king-high']);
    expect(groupFlops([])).toEqual([]);
    expect(TEXTURES).toHaveLength(6);
  });
});

describe('closest-flop notice level', () => {
  const level = (picked: string, shown: string) => compareFlops(cards(picked), cards(shown));

  it('is mild when only the lower cards differ', () => {
    expect(level('Ks8d3h', 'Kc9d3h')).toEqual({ level: 'mild', differences: [] });
  });

  it('is strong for a different high card', () => {
    const r = level('Qs8d3h', 'Kc9d3h');
    expect(r.level).toBe('strong');
    expect(r.differences).toEqual(['high-card']);
  });

  it('is strong for paired against unpaired, either way', () => {
    expect(level('Ks9d3h', 'KdKc9h').differences).toContain('shown-paired');
    expect(level('KsKd9h', 'Kc9d3h').differences).toContain('picked-paired');
    expect(level('Ks9d3h', 'KdKc9h').level).toBe('strong');
  });

  it('is strong for a different number of suits', () => {
    expect(level('Ks9s3h', 'Kc9d3h')).toEqual({ level: 'strong', differences: ['suits'] });
    expect(level('Ks9s3s', 'Ks9s3h').differences).toEqual(['suits']);
  });

  it('is none for the same ranks', () => {
    expect(level('Ks9d3h', 'Kc9d3h').level).toBe('none');
  });

  it('says what differs in plain words', () => {
    expect(strongNoticeText(['high-card'])).toBe('It has a different high card. Treat it as a rough guide.');
    expect(strongNoticeText(['shown-paired', 'suits'])).toBe(
      'It is paired and yours is not, and it has a different number of suits. Treat it as a rough guide.',
    );
  });
});

describe('solved list filter', () => {
  it('matches ranks, ignoring suits and case', () => {
    expect(flopMatchesFilter('Kc9d3h', 'King high', 'k9')).toBe(true);
    expect(flopMatchesFilter('Kc9d3h', 'King high', 'Ks 9d')).toBe(true);
    expect(flopMatchesFilter('Kc9d3h', 'King high', 'k8')).toBe(false);
    expect(flopMatchesFilter('KdKc9h', 'Paired', 'kk')).toBe(true);
    expect(flopMatchesFilter('Kc9d3h', 'King high', 'kk')).toBe(false);
    expect(flopMatchesFilter('Tc8d6h', 'Low and connected', '10 8')).toBe(true);
  });

  it('matches a group heading and an empty query', () => {
    expect(flopMatchesFilter('Kc9d3h', 'King high', 'king')).toBe(true);
    expect(flopMatchesFilter('Kc9d3h', 'King high', 'paired')).toBe(false);
    expect(flopMatchesFilter('KdKc9h', 'Paired', 'paired')).toBe(true);
    expect(flopMatchesFilter('Kc9d3h', 'King high', '  ')).toBe(true);
  });
});
