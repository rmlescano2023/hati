import { scanSize } from '../../lib/joinInput';

export type QrImageRead =
  | { kind: 'found'; text: string }
  | { kind: 'noQr' }
  | { kind: 'badImage' }
  | { kind: 'readerFailed' };

/**
 * The text of the QR code in a picture. The picture is decoded by the browser, scaled to at most
 * QR_SCAN_MAX_SIDE on its long side so a large photo can't exhaust a phone's memory, and put on
 * white so a transparent PNG scans. jsQR is imported here, on first use, so it never lands in the
 * main bundle. A failed import isn't kept, so the next pick tries again.
 */
export async function readQrImage(file: File): Promise<QrImageRead> {
  let pixels: ImageData;
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    // Rejects for anything the browser can't draw: not an image, a corrupt file, a PDF, or a HEIC
    // that this browser has no decoder for.
    await img.decode();
    if (img.naturalWidth === 0 || img.naturalHeight === 0) return { kind: 'badImage' };
    const { width, height } = scanSize(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx === null) return { kind: 'badImage' };
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    pixels = ctx.getImageData(0, 0, width, height);
  } catch {
    return { kind: 'badImage' };
  } finally {
    URL.revokeObjectURL(url);
  }

  // After the image has decoded, so a bad file costs no download.
  let jsQR: (typeof import('jsqr'))['default'];
  try {
    ({ default: jsQR } = await import('jsqr'));
  } catch {
    return { kind: 'readerFailed' };
  }
  // Hati's QR is always dark on white, so scanning inverted too would only double a miss's time.
  const code = jsQR(pixels.data, pixels.width, pixels.height, { inversionAttempts: 'dontInvert' });
  return code === null || code.data === '' ? { kind: 'noQr' } : { kind: 'found', text: code.data };
}
