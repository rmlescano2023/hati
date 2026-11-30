import { describe, expect, it } from 'vitest';
import { JOIN_INPUT_MESSAGES, QR_SCAN_MAX_SIDE, QR_UPLOAD_MAX_BYTES, scanSize } from './joinInput';

describe('JOIN_INPUT_MESSAGES', () => {
  it('has the agreed texts, exactly', () => {
    expect(JOIN_INPUT_MESSAGES).toEqual({
      notInviteLink: "That isn't a Hati invite link. Paste the whole link, or upload the QR image.",
      noQr: "Couldn't find a QR code in that image. Try a clearer screenshot, or paste the link instead.",
      notInviteQr: "That QR code isn't a Hati invite.",
      badImage: "Couldn't open that image. Try a screenshot saved as PNG or JPEG.",
      tooLarge: 'That image is too large. Try a screenshot of the QR instead.',
      readerFailed: "Couldn't load the QR reader. Check your connection and try again.",
      reading: 'Reading the QR…',
    });
  });
});

describe('image limits', () => {
  it('refuses pictures over 20 MB and scans at 1600px on the long side', () => {
    expect(QR_UPLOAD_MAX_BYTES).toBe(20 * 1024 * 1024);
    expect(QR_SCAN_MAX_SIDE).toBe(1600);
  });
});

describe('scanSize', () => {
  it('leaves a small picture as it is', () => {
    expect(scanSize(800, 900)).toEqual({ width: 800, height: 900 });
  });

  it('scales a large picture so its long side is 1600', () => {
    expect(scanSize(4032, 3024)).toEqual({ width: 1600, height: 1200 });
    expect(scanSize(1290, 2796)).toEqual({ width: 738, height: 1600 });
    expect(scanSize(3024, 4032)).toEqual({ width: 1200, height: 1600 });
  });

  it('never gives a side of zero', () => {
    expect(scanSize(1600, 1)).toEqual({ width: 1600, height: 1 });
    expect(scanSize(100000, 1)).toEqual({ width: 1600, height: 1 });
  });
});
