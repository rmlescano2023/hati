import { describe, expect, it } from 'vitest';
import {
  COLLAPSE_AFTER_PX,
  scrollKeyCounts,
  trackScroll,
  type ScrollTrack,
  type ScrollVerdict,
} from './navCollapse';

const start: ScrollTrack = { lastY: 0, down: 0 };

/** Feeds the positions in order, as scroll events would, and returns every verdict. */
const run = (positions: number[], own: boolean | boolean[] = true, from = start) => {
  let track = from;
  const verdicts: ScrollVerdict[] = [];
  positions.forEach((y, i) => {
    const next = trackScroll(track, y, Array.isArray(own) ? own[i] : own);
    track = next.track;
    verdicts.push(next.verdict);
  });
  return verdicts;
};

describe('trackScroll collapsing (AC-2.1, BR-4)', () => {
  it('collapses on a 50px scroll down by the reader', () => {
    expect(run([50])).toEqual(['collapse']);
  });

  it('collapses on 20px, which BR-4 requires', () => {
    expect(run([20])).toEqual(['collapse']);
  });

  it('ignores 7px of jitter and collapses at 8px', () => {
    expect(COLLAPSE_AFTER_PX).toBe(8);
    expect(run([7])).toEqual([null]);
    expect(run([8])).toEqual(['collapse']);
  });

  it('adds up several small steps in a row', () => {
    expect(run([3, 6, 9])).toEqual([null, null, 'collapse']);
  });

  it('starts counting again after an upward step', () => {
    expect(run([5, 3, 8, 12])).toEqual([null, null, null, 'collapse']);
  });

  it('never collapses on a scroll the reader did not make, at any size (AC-2.6, Q2)', () => {
    expect(run([10, 400, 3000], false, { lastY: 5, down: 0 })).toEqual([null, null, null]);
  });

  it('does not count an app scroll in the middle of the reader\'s own', () => {
    expect(run([5, 100, 105], [true, false, true], { lastY: 1, down: 0 })).toEqual([
      null,
      null,
      null,
    ]);
  });

  it('keeps the count when the position has not moved', () => {
    expect(run([5, 5, 9], true, { lastY: 1, down: 0 })).toEqual([null, null, 'collapse']);
  });
});

describe('trackScroll expanding (BR-5)', () => {
  it('expands at the very top, whoever scrolled there (AC-3.2, AC-3.3)', () => {
    expect(run([0], true, { lastY: 300, down: 0 })).toEqual(['expand']);
    expect(run([0], false, { lastY: 300, down: 0 })).toEqual(['expand']);
  });

  it('expands above the top, as iOS rubber band overshoots', () => {
    expect(run([-1], true, { lastY: 5, down: 0 })).toEqual(['expand']);
    expect(run([-30], false, { lastY: 5, down: 0 })).toEqual(['expand']);
  });

  it('never expands on a scroll up that stops short of the top (AC-3.1, AC-4.2)', () => {
    const ys = [];
    for (let y = 1400; y >= 100; y -= 100) ys.push(y);
    expect(run(ys, true, { lastY: 1500, down: 0 }).every((v) => v === null)).toBe(true);
  });

  it('does not flip-flop through a rubber band at the top (AC-3.4)', () => {
    expect(run([0, -40, -10, 0])).toEqual(['expand', 'expand', 'expand', 'expand']);
  });

  it('starts counting from zero after the top', () => {
    const top = trackScroll({ lastY: 200, down: 6 }, 0, true);
    expect(top.track).toEqual({ lastY: 0, down: 0 });
  });
});

describe('scrollKeyCounts', () => {
  const key = (k: string, extra: Partial<Parameters<typeof scrollKeyCounts>[0]> = {}) => ({
    key: k,
    shiftKey: false,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    defaultPrevented: false,
    ...extra,
  });

  it('counts Space on the page', () => {
    expect(scrollKeyCounts(key(' '), 'page')).toBe(true);
  });

  it('does not count Space on a control, Shift+Space, or Space in a field', () => {
    expect(scrollKeyCounts(key(' '), 'control')).toBe(false);
    expect(scrollKeyCounts(key(' ', { shiftKey: true }), 'page')).toBe(false);
    expect(scrollKeyCounts(key(' '), 'field')).toBe(false);
  });

  it('counts PageDown, ArrowDown and End on the page and on a control, but not in a field', () => {
    for (const k of ['PageDown', 'ArrowDown', 'End']) {
      expect(scrollKeyCounts(key(k), 'page')).toBe(true);
      expect(scrollKeyCounts(key(k), 'control')).toBe(true);
      expect(scrollKeyCounts(key(k), 'field')).toBe(false);
    }
  });

  it('ignores a key that was handled, or pressed with Alt, Ctrl or Meta', () => {
    expect(scrollKeyCounts(key('PageDown', { defaultPrevented: true }), 'page')).toBe(false);
    expect(scrollKeyCounts(key('PageDown', { altKey: true }), 'page')).toBe(false);
    expect(scrollKeyCounts(key('End', { ctrlKey: true }), 'page')).toBe(false);
    expect(scrollKeyCounts(key('ArrowDown', { metaKey: true }), 'page')).toBe(false);
  });

  it('ignores Enter and Tab', () => {
    expect(scrollKeyCounts(key('Enter'), 'page')).toBe(false);
    expect(scrollKeyCounts(key('Tab'), 'page')).toBe(false);
  });
});
