import { describe, expect, it } from 'vitest';
import {
  addMeQrFileName,
  PDF_HEADING_WORD_MAX,
  breakLongWords,
  payQrFileName,
  printableSessionName,
  qrFileName,
  soaFileName,
} from './soaName';

const DAY = '2026-05-05';

describe('soaFileName', () => {
  it('names the file after the session, with no date', () => {
    expect(soaFileName('Bali Trip', DAY)).toBe('Hati-SOA-Bali-Trip.pdf');
  });

  it('turns each run of punctuation into one hyphen and trims the ends', () => {
    expect(soaFileName('Dinner: 5/6 *final*?', DAY)).toBe(`Hati-SOA-Dinner-5-6-final.pdf`);
  });

  it('falls back to the date when nothing usable is left', () => {
    for (const name of ['🍻🍻', '???', '🍻️', null]) {
      expect(soaFileName(name, DAY)).toBe(`Hati-SOA-${DAY}.pdf`);
    }
  });

  it('never lets a character that file systems reject through', () => {
    expect(soaFileName('a/b\\c:d*e?f"g<h>i|j', DAY)).toBe(
      `Hati-SOA-a-b-c-d-e-f-g-h-i-j.pdf`,
    );
  });

  it('drops leading dots, so the file is never hidden', () => {
    expect(soaFileName('..hidden', DAY)).toBe(`Hati-SOA-hidden.pdf`);
  });

  it('keeps underscores', () => {
    expect(soaFileName('Bali_Trip', DAY)).toBe(`Hati-SOA-Bali_Trip.pdf`);
  });

  it('keeps accented letters, composed or decomposed', () => {
    expect(soaFileName('Café Ñandú', DAY)).toBe(`Hati-SOA-Café-Ñandú.pdf`);
    expect(soaFileName('Café', DAY)).toBe(`Hati-SOA-Café.pdf`);
  });

  it('keeps letters from other scripts', () => {
    expect(soaFileName('東京 旅行', DAY)).toBe(`Hati-SOA-東京-旅行.pdf`);
  });

  it('caps the name at 40 code points with no trailing hyphen', () => {
    // The 40th character of the slug is the hyphen that replaced the space.
    const name = `${'a'.repeat(39)} ${'b'.repeat(20)}`;
    const file = soaFileName(name, DAY);
    const slug = file.slice('Hati-SOA-'.length, -'.pdf'.length);
    expect(Array.from(slug).length).toBeLessThanOrEqual(40);
    expect(slug.endsWith('-')).toBe(false);
    expect(slug).toBe('a'.repeat(39));
  });
});

describe('qrFileName', () => {
  it('names the image after the session, cleaned as the SOA is', () => {
    expect(qrFileName('Bali Trip', DAY)).toBe('Hati-QR-Bali-Trip.png');
    expect(qrFileName('Dinner: 5/6?', DAY)).toBe('Hati-QR-Dinner-5-6.png');
  });

  it('uses the date for an unnamed session', () => {
    expect(qrFileName(null, DAY)).toBe(`Hati-QR-${DAY}.png`);
  });

  it('uses the date when nothing usable is left of the name', () => {
    expect(qrFileName('🍻🍻', DAY)).toBe(`Hati-QR-${DAY}.png`);
  });
});

describe('printableSessionName', () => {
  it('leaves a plain name alone', () => {
    expect(printableSessionName('Bali Trip')).toBe('Bali Trip');
  });

  it('drops emoji the font cannot draw and tidies the gap they leave', () => {
    expect(printableSessionName('Bali 🍻 Trip')).toBe('Bali Trip');
  });

  it('treats a name with nothing printable as unnamed', () => {
    expect(printableSessionName('🍻🍻')).toBeNull();
    expect(printableSessionName('東京')).toBeNull();
    expect(printableSessionName(null)).toBeNull();
  });

  it('keeps punctuation the font does draw', () => {
    expect(printableSessionName('???')).toBe('???');
  });

  it('composes a decomposed accent into the glyph the font has', () => {
    expect(printableSessionName('Café')).toBe('Café');
  });

  it('drops the peso sign, which DM Sans lacks', () => {
    expect(printableSessionName('₱')).toBeNull();
  });
});

describe('breakLongWords', () => {
  it('leaves words at or under the limit untouched', () => {
    const text = `${'a'.repeat(PDF_HEADING_WORD_MAX)} short words`;
    expect(breakLongWords(text, PDF_HEADING_WORD_MAX)).toBe(text);
  });

  it('cuts an unbroken run into lines no longer than the limit', () => {
    const lines = breakLongWords('x'.repeat(60), 18).split('\n');
    expect(lines).toHaveLength(4);
    for (const line of lines) expect(line.length).toBeLessThanOrEqual(18);
    expect(lines.join('')).toBe('x'.repeat(60));
  });

  it('breaks only the word that is too long', () => {
    expect(breakLongWords(`Trip ${'y'.repeat(30)}`, 18)).toBe(
      `Trip ${'y'.repeat(18)}\n${'y'.repeat(12)}`,
    );
  });
});

describe('payQrFileName', () => {
  it('names the file for the member and the label', () => {
    expect(payQrFileName('Dino', 'GCash QR')).toBe('Hati-pay-Dino-GCash-QR.png');
  });
});

describe('addMeQrFileName', () => {
  it('names the image after the person, cleaned as the SOA is', () => {
    expect(addMeQrFileName('Ana Cruz')).toBe('Hati-add-me-Ana-Cruz.png');
  });

  it('falls back to "link" with no usable name', () => {
    expect(addMeQrFileName(null)).toBe('Hati-add-me-link.png');
    expect(addMeQrFileName('???')).toBe('Hati-add-me-link.png');
  });
});
