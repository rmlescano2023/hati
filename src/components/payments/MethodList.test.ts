import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { MethodList } from './MethodList';
import type { PayMethod } from '../../types';

// The QR Ph sample from payment-details.md, section 5.1.
const PAYLOAD =
  '00020101021127580012com.p2pqrpay0111GXCHPHM2XXX0208999644030411091712345675204601653036085802PH5914JUAN DELA CRUZ6006MANILA6304FA33';

const methods: PayMethod[] = [
  { id: 'pm_1', type: 'ewallet', provider: 'gcash', accountName: 'Dino', mobile: '09171234567' },
  { id: 'pm_2', type: 'bank', bank: 'BPI', accountName: 'Dino', accountNumber: '123456789012' },
  { id: 'pm_3', type: 'qr', label: 'My QR', accountName: 'Juan', qr: PAYLOAD },
];

const render = (masked: boolean, list = methods) =>
  renderToStaticMarkup(createElement(MethodList, { methods: list, onChange: vi.fn(), masked }));

describe('MethodList, masked (AC-M3, AC-M4, AC-M8)', () => {
  const markup = render(true);

  it('shows no full number and keeps the provider, bank and label', () => {
    expect(markup).not.toContain('0917 123 4567');
    expect(markup).not.toContain('1234 5678 9012');
    expect(markup).toContain('GCash · 0917 ••• 4567');
    expect(markup).toContain('BPI · •••• •••• 9012');
    expect(markup).toContain('My QR · QR code');
  });

  it('gives every method a Show toggle with its label, unpressed', () => {
    for (const label of ['Show the GCash number', 'Show the BPI number', 'Show the My QR QR']) {
      expect(markup).toMatch(new RegExp(`aria-label="${label}"[^>]*aria-pressed="false"`));
    }
    expect(markup).toContain('>Show QR<');
  });

  it('draws no QR image until Show QR is pressed', () => {
    expect(markup).not.toContain('<svg');
  });

  it('names Edit and Remove by method, never by number', () => {
    expect(markup).toContain('aria-label="Edit BPI"');
    expect(markup).toContain('aria-label="Remove GCash"');
    expect(markup).toContain('aria-label="Make BPI preferred"');
  });

  it('tags the first as Preferred and stops offering Add at three', () => {
    expect(markup.match(/Preferred/g)).toHaveLength(1);
    expect(markup).toContain('You can save up to 3.');
    expect(markup).not.toContain('Add payment method');
  });
});

describe('MethodList, not masked (the Finish editor)', () => {
  const markup = render(false);

  it('shows full numbers and has no Show toggles', () => {
    expect(markup).toContain('GCash · 0917 123 4567');
    expect(markup).toContain('BPI · 1234 5678 9012');
    expect(markup).not.toContain('aria-pressed');
    expect(markup).not.toContain('>Show');
  });
});

describe('MethodList, empty', () => {
  it('says so and offers Add (AC-F3.7)', () => {
    const markup = render(true, []);
    expect(markup).toContain('No payment details yet.');
    expect(markup).toContain('Add payment method');
  });
});
