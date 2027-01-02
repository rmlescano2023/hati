import { downloadBlob } from '../../lib/downloadBlob';
import { encodeQr, qrPath } from '../../lib/qr';
import { qrImageScale, wrapTitle } from '../../lib/qrImage';

const QUIET_MODULES = 4;
const FONT = "600 40px 'DM Sans', system-ui, -apple-system, sans-serif";
const LINE_PX = 52;

/**
 * The invite QR with the session's title under it, as a PNG file (A22): the code on white with its
 * own quiet-zone border, then the title in at most two lines. Nothing else goes in the image.
 */
export async function makeQrPng(text: string, title: string, fileName: string): Promise<File> {
  const matrix = encodeQr(text);
  const size = matrix.length + 2 * QUIET_MODULES;
  const scale = qrImageScale(matrix.length, QUIET_MODULES);
  const qrPx = size * scale;
  const quietPx = QUIET_MODULES * scale;

  // The lines are worked out first, on a throwaway canvas, because how many there are decides how
  // tall the real one is.
  const measuring = document.createElement('canvas').getContext('2d');
  if (!measuring) throw new Error('No 2D canvas');
  measuring.font = FONT;
  const lines = wrapTitle(title, qrPx - 2 * quietPx, (s) => measuring.measureText(s).width);

  const canvas = document.createElement('canvas');
  canvas.width = qrPx;
  canvas.height = qrPx + lines.length * LINE_PX + quietPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No 2D canvas');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.scale(scale, scale);
  ctx.fillStyle = '#000000';
  ctx.fill(new Path2D(qrPath(matrix, QUIET_MODULES)));
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  // Below the code's own quiet zone, so the text never eats into it.
  ctx.font = FONT;
  ctx.fillStyle = '#111111';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  lines.forEach((line, i) => ctx.fillText(line, qrPx / 2, qrPx + i * LINE_PX));

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No PNG'))), 'image/png');
  });
  return new File([blob], fileName, { type: 'image/png' });
}

/**
 * A touch-first device whose browser can share this file (A21). Desktop browsers that can share
 * files are left out on purpose: a download is what's wanted there.
 */
export function canShareFile(file: File): boolean {
  return (
    window.matchMedia('(pointer: coarse)').matches &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  );
}

/**
 * Shares a payment QR's PNG on a touch device that can, else downloads it. Never rejects: it says
 * what happened, so the caller can show a failure and stay quiet about the rest.
 */
export async function saveQrFile(
  text: string,
  title: string,
  fileName: string,
): Promise<'shared' | 'downloaded' | 'dismissed' | 'failed'> {
  try {
    const file = await makeQrPng(text, title, fileName);
    if (canShareFile(file)) {
      try {
        await navigator.share({ files: [file], title });
        return 'shared';
      } catch (err) {
        // Dismissing the sheet is a choice, not a failure. Anything else falls back to a download.
        if (err instanceof DOMException && err.name === 'AbortError') return 'dismissed';
      }
    }
    downloadBlob(file, fileName);
    return 'downloaded';
  } catch {
    return 'failed';
  }
}
