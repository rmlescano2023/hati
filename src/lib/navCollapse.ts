/** How far the reader's own scroll must go down in one go before the bar collapses (BR-4 asks 20px to be enough). */
export const COLLAPSE_AFTER_PX = 8;
/** How long after the last wheel event, drag release or own scroll step a scroll still counts as the reader's (momentum). */
export const OWN_SCROLL_GAP_MS = 150;
/** How long after a scroll key a scroll counts as the reader's: the browser's smooth key scroll takes about this long. */
export const KEY_SCROLL_MS = 500;

export type ScrollTrack = { lastY: number; down: number };
export type ScrollVerdict = 'expand' | 'collapse' | null;

/**
 * Decides what one scroll event means for the phone bar. `y` is the page's scroll position and
 * `own` is whether the reader made this scroll, as opposed to the app or the browser.
 *
 * The top always expands, whatever brought the page there (BR-5). Anything above it, which is
 * what an iOS rubber band reports, counts as the top too, so the bounce never flips the bar.
 * Only the reader's own downward scroll collapses it, and only once it has gone on for
 * COLLAPSE_AFTER_PX without an upward move in between (BR-4). There is no rule that expands on an
 * upward scroll, so a bar collapsed partway down stays collapsed until the top.
 */
export function trackScroll(
  track: ScrollTrack,
  y: number,
  own: boolean,
): { track: ScrollTrack; verdict: ScrollVerdict } {
  if (y <= 0) return { track: { lastY: y, down: 0 }, verdict: 'expand' };

  const dy = y - track.lastY;
  let down = 0;
  if (dy > 0 && own) down = track.down + dy;
  else if (dy === 0) down = track.down;

  if (down >= COLLAPSE_AFTER_PX) return { track: { lastY: y, down: 0 }, verdict: 'collapse' };
  return { track: { lastY: y, down }, verdict: null };
}

/**
 * Whether this key press is about to scroll the page down by the reader's own hand. `on` is
 * where the key landed: in a text field the keys move the caret, and on a control Space
 * activates it rather than scrolling.
 */
export function scrollKeyCounts(
  key: {
    key: string;
    shiftKey: boolean;
    altKey: boolean;
    ctrlKey: boolean;
    metaKey: boolean;
    defaultPrevented: boolean;
  },
  on: 'field' | 'control' | 'page',
): boolean {
  if (key.defaultPrevented || key.altKey || key.ctrlKey || key.metaKey || on === 'field') {
    return false;
  }
  // Shift+Space scrolls up, so it never counts.
  if (key.key === ' ') return on === 'page' && !key.shiftKey;
  return key.key === 'PageDown' || key.key === 'ArrowDown' || key.key === 'End';
}
