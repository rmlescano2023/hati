import { describe, expect, it } from 'vitest';
import { QR_IMAGE_MIN_PX, qrImageScale, wrapTitle } from './qrImage';

/** Versions 1 to 10 have 21, 25, ... 57 modules a side. */
const MODULE_COUNTS = Array.from({ length: 10 }, (_, i) => 21 + 4 * i);

describe('qrImageScale', () => {
  it('is a whole number of pixels per module that reaches the minimum width', () => {
    for (const n of MODULE_COUNTS) {
      const scale = qrImageScale(n);
      expect(Number.isInteger(scale)).toBe(true);
      expect((n + 8) * scale).toBeGreaterThanOrEqual(QR_IMAGE_MIN_PX);
      expect((n + 8) * (scale - 1)).toBeLessThan(QR_IMAGE_MIN_PX);
    }
  });
});

describe('wrapTitle', () => {
  const measure = (s: string) => [...s].length * 10;

  it('keeps a short title on one line', () => {
    expect(wrapTitle('Bali Trip', 200, measure)).toEqual(['Bali Trip']);
  });

  it('wraps onto a second line at a word boundary', () => {
    expect(wrapTitle('Bali Trip with friends', 120, measure)).toEqual(['Bali Trip', 'with friends']);
  });

  it('ends the last line with an ellipsis that fits when three lines are needed', () => {
    const lines = wrapTitle('one two three four five six seven', 80, measure);
    expect(lines).toHaveLength(2);
    expect(lines[1].endsWith('…')).toBe(true);
    for (const line of lines) expect(measure(line)).toBeLessThanOrEqual(80);
  });

  it('breaks a single word wider than the line', () => {
    const lines = wrapTitle('x'.repeat(15), 100, measure);
    expect(lines[0]).toBe('x'.repeat(10));
    expect(lines).toHaveLength(2);
    expect(lines.join('')).toBe('x'.repeat(15));
  });

  it('returns no lines for an empty title', () => {
    expect(wrapTitle('', 100, measure)).toEqual([]);
    expect(wrapTitle('   ', 100, measure)).toEqual([]);
  });
});
