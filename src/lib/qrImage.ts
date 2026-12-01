/** The pure layout rules for the invite QR saved as an image; the drawing itself is in `saveQr.ts`. */

/** The QR's side, quiet zone included, is at least this many pixels, so a chat app's preview still scans. */
export const QR_IMAGE_MIN_PX = 720;

/**
 * Pixels per module: a whole number, so every module edge lands on a pixel and
 * the code stays sharp, big enough that the image is at least `QR_IMAGE_MIN_PX`
 * across. `quiet` is the quiet zone's width in modules.
 */
export function qrImageScale(moduleCount: number, quiet = 4): number {
  return Math.ceil(QR_IMAGE_MIN_PX / (moduleCount + 2 * quiet));
}

/**
 * Splits a title into at most `maxLines` lines no wider than `maxWidth`, as
 * `measure` reports. Words fill a line greedily, a word wider than a line is
 * broken by code point, and a title that needs more lines is cut after the
 * last allowed one with an ellipsis that still fits.
 */
export function wrapTitle(
  text: string,
  maxWidth: number,
  measure: (s: string) => number,
  maxLines = 2,
): string[] {
  const lines: string[] = [];
  let line = '';

  for (const word of text.split(/\s+/).filter(Boolean)) {
    const joined = line ? `${line} ${word}` : word;
    if (measure(joined) <= maxWidth) {
      line = joined;
      continue;
    }
    if (line) {
      lines.push(line);
      line = '';
    }
    if (measure(word) <= maxWidth) {
      line = word;
      continue;
    }
    for (const char of word) {
      if (line && measure(line + char) > maxWidth) {
        lines.push(line);
        line = char;
      } else {
        line += char;
      }
    }
  }
  if (line) lines.push(line);

  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  const last = Array.from(kept[maxLines - 1]);
  while (last.length > 0 && measure(`${last.join('')}…`) > maxWidth) last.pop();
  kept[maxLines - 1] = `${last.join('').trimEnd()}…`;
  return kept;
}
