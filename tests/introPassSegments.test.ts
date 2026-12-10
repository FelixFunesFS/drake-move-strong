import { describe, expect, test } from 'bun:test';
import { introPassSegment } from '../src/lib/introPassSegments';

describe('intro pass source segments', () => {
  test('three remaining classes stay separate from two and one', () => {
    expect(introPassSegment({ punches: 3 })).toBe('three');
    expect(introPassSegment({ punches: 2 })).toBe('two');
    expect(introPassSegment({ punches: 1 })).toBe('one');
  });
  test('only an explicit zero means exhausted', () => {
    expect(introPassSegment({ punches: 0 })).toBe('zero');
    expect(introPassSegment({ punches: null })).toBe('unknown');
  });
  test('other source balances are not forced into a three-class offer', () => {
    expect(introPassSegment({ punches: 5 })).toBe('three');
    expect(introPassSegment({ punches: -1 })).toBe('unknown');
  });
});