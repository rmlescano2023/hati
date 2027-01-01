import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MethodDetails } from './MethodDetails';
import type { PayMethod } from '../../types';

const PAYLOAD =
  '00020101021127580012com.p2pqrpay0111GXCHPHM2XXX0208999644030411091712345675204601653036085802PH5914JUAN DELA CRUZ6006MANILA6304FA33';

const methods: PayMethod[] = [
  { id: 'pm_1', type: 'ewallet', provider: 'gcash', accountName: 'Dino', mobile: '09171234567' },
  { id: 'pm_2', type: 'bank', bank: 'BPI', accountName: 'Dino', accountNumber: '123456789012' },
  { id: 'pm_3', type: 'qr', label: 'My QR', accountName: 'Juan', qr: PAYLOAD },
];

const render = (props: { masked?: boolean; actions?: boolean } = {}) =>
  renderToStaticMarkup(
    createElement(MethodDetails, { methods, member: 'Dino', preferredTag: true, ...props }),
  );

describe('MethodDetails without masked (AC-M7)', () => {
  const markup = render();

  it('shows every number in full and the QR', () => {
    expect(markup).toContain('0917 123 4567');
    expect(markup).toContain('1234 5678 9012');
    expect(markup).toContain('<svg');
    expect(markup).not.toContain('•');
    expect(markup).not.toContain('aria-pressed');
  });

  it('heads each block and tags the first as Preferred', () => {
    for (const heading of ['GCash', 'Bank transfer', 'QR · My QR']) {
      expect(markup).toContain(`>${heading}<`);
    }
    expect(markup.match(/>Preferred</g)).toHaveLength(1);
  });

  it('has no Copy or Save QR unless asked', () => {
    expect(markup).not.toContain('>Copy<');
    const withActions = render({ actions: true });
    expect(withActions.match(/>Copy</g)).toHaveLength(2);
    expect(withActions).toContain('>Save QR<');
  });
});

describe('MethodDetails with masked (AC-M1 to AC-M5, AC-M8)', () => {
  const markup = render({ masked: true });

  it('hides the numbers and the QR image', () => {
    expect(markup).toContain('0917 ••• 4567');
    expect(markup).toContain('•••• •••• 9012');
    expect(markup).not.toContain('0917 123 4567');
    expect(markup).not.toContain('<svg');
  });

  it("has one toggle for the person's numbers and one per QR", () => {
    expect(markup).toMatch(/aria-label="Show Dino&#x27;s numbers"[^>]*aria-pressed="false"/);
    expect(markup).toMatch(/aria-label="Show the My QR QR"[^>]*aria-pressed="false"/);
  });
});
