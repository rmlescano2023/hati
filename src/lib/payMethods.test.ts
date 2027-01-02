import { describe, expect, it } from 'vitest';
import {
  MASK,
  copyText,
  crc16,
  formatAccountNumber,
  formatMobile,
  maskAccountNumber,
  maskMobile,
  merchantName,
  methodProblems,
  methodSummary,
  normaliseAccountNumber,
  normaliseMobile,
  parseEmv,
  parsePayMethod,
  parsePayMethods,
  parsePayTo,
  qrProblem,
  showLabel,
  type MethodDraft,
} from './payMethods';
import type { PayMethod } from '../types';

const PAYLOAD =
  '00020101021127580012com.p2pqrpay0111GXCHPHM2XXX0208999644030411091712345675204601653036085802PH5914JUAN DELA CRUZ6006MANILA6304FA33';

const wallet: PayMethod = {
  id: 'pm_1',
  type: 'ewallet',
  provider: 'gcash',
  accountName: 'Dino Reyes',
  mobile: '09171234567',
};
const bank: PayMethod = {
  id: 'pm_2',
  type: 'bank',
  bank: 'BPI',
  accountName: 'Dino Reyes',
  accountNumber: '123456789012',
};
const qr: PayMethod = {
  id: 'pm_3',
  type: 'qr',
  label: 'My GCash',
  accountName: 'Juan Dela Cruz',
  qr: PAYLOAD,
};

describe('mobile numbers', () => {
  it.each(['0917 123 4567', '+63 917 123 4567', '639171234567', '9171234567', '(0917) 123-4567'])(
    'reads %s as 09171234567',
    (raw) => expect(normaliseMobile(raw)).toBe('09171234567'),
  );

  it.each(['', '0817 123 4567', '091712345', '+1 917 123 4567', 'abc', 5])('refuses %s', (raw) =>
    expect(normaliseMobile(raw)).toBeNull(),
  );

  it('formats in 4, 3 and 4', () => {
    expect(formatMobile('09171234567')).toBe('0917 123 4567');
  });
});

describe('account numbers', () => {
  it('strips spaces and dashes and keeps the digits', () => {
    expect(normaliseAccountNumber('1234-5678 9012')).toBe('123456789012');
  });

  it('takes 4 to 34 digits', () => {
    expect(normaliseAccountNumber('123')).toBeNull();
    expect(normaliseAccountNumber('1234')).toBe('1234');
    expect(normaliseAccountNumber('1'.repeat(34))).toBe('1'.repeat(34));
    expect(normaliseAccountNumber('1'.repeat(35))).toBeNull();
  });

  it('refuses letters', () => {
    expect(normaliseAccountNumber('1234a678')).toBeNull();
  });

  it('groups in fours from the left', () => {
    expect(formatAccountNumber('123456789012')).toBe('1234 5678 9012');
    expect(formatAccountNumber('1234567890')).toBe('1234 5678 90');
    expect(formatAccountNumber('1234')).toBe('1234');
  });
});

describe('masking (AC-M1, AC-M2)', () => {
  it('hides all but the last 4 digits of an account number, keeping the spaces', () => {
    expect(maskAccountNumber('123456789012')).toBe('•••• •••• 9012');
    expect(maskAccountNumber('1234567890')).toBe('•••• ••78 90');
    expect(maskAccountNumber('12345')).toBe('•234 5');
  });

  it('shows a 4-digit number in full', () => {
    expect(maskAccountNumber('1234')).toBe('1234');
  });

  it('keeps the first 4 and last 4 digits of a mobile number', () => {
    expect(maskMobile('09171234567')).toBe('0917 ••• 4567');
  });

  it('uses the bullet', () => {
    expect(MASK).toBe('•');
  });

  it('keeps the provider, bank and label visible in a masked summary (AC-M3)', () => {
    expect(methodSummary(wallet, true)).toBe('GCash · 0917 ••• 4567');
    expect(methodSummary(bank, true)).toBe('BPI · •••• •••• 9012');
    expect(methodSummary(qr, true)).toBe('My GCash · QR code');
  });

  it('shows everything when not masked', () => {
    expect(methodSummary(wallet)).toBe('GCash · 0917 123 4567');
    expect(methodSummary(bank)).toBe('BPI · 1234 5678 9012');
    expect(methodSummary(qr)).toBe('My GCash · QR code');
  });

  it('labels each Show button by what it shows (AC-M8)', () => {
    expect(showLabel(wallet)).toBe('Show the GCash number');
    expect(showLabel({ ...wallet, provider: 'maya' })).toBe('Show the Maya number');
    expect(showLabel(bank)).toBe('Show the BPI number');
    expect(showLabel(qr)).toBe('Show the My GCash QR');
  });

  it('copies the digits', () => {
    expect(copyText(wallet as Extract<PayMethod, { type: 'ewallet' }>)).toBe('09171234567');
    expect(copyText(bank as Extract<PayMethod, { type: 'bank' }>)).toBe('123456789012');
  });
});

describe('the QR Ph check', () => {
  it('computes CRC-16/CCITT-FALSE', () => {
    expect(crc16('123456789')).toBe(0x29b1);
  });

  it('accepts a well-formed payload', () => {
    expect(qrProblem(PAYLOAD)).toBeNull();
    expect(parseEmv(PAYLOAD)?.get('59')).toBe('JUAN DELA CRUZ');
  });

  it('gives the merchant name', () => {
    expect(merchantName(PAYLOAD)).toBe('JUAN DELA CRUZ');
    expect(merchantName('nope')).toBeNull();
  });

  it.each([
    ['a changed CRC digit', PAYLOAD.slice(0, -1) + '4'],
    ['a missing 000201', PAYLOAD.replace('000201', '000202')],
    ['a broken length', PAYLOAD.replace('5914', '5915')],
    ['a trailing byte', PAYLOAD + 'X'],
    ['non-ASCII text', PAYLOAD.replace('JUAN', 'JUÁN')],
    ['a Hati invite link', 'https://hati.example/?join=Zx9_Qk-3VbT0aLmN4pRsWw'],
    ['empty text', ''],
  ])('refuses %s as not a payment', (_, payload) => {
    expect(qrProblem(payload)).toBe('notPayment');
  });

  it('refuses a payload over 512 characters as too long', () => {
    // A valid payload padded in a proprietary field, with its CRC recomputed.
    let long = '000201';
    while (long.length < 520) long += '8099' + 'x'.repeat(99);
    long += '6304';
    const full = long + crc16(long).toString(16).toUpperCase().padStart(4, '0');
    expect(full.length).toBeGreaterThan(512);
    expect(qrProblem(full)).toBe('tooLong');
  });
});

describe('parsePayMethod', () => {
  it('normalises each type', () => {
    expect(
      parsePayMethod({ ...wallet, mobile: '+63 917 123 4567', accountName: '  Dino  Reyes ' }),
    ).toEqual({ ...wallet, accountName: 'Dino  Reyes' });
    expect(parsePayMethod({ ...bank, accountNumber: '1234 5678 9012' })).toEqual(bank);
    expect(parsePayMethod(qr)).toEqual(qr);
  });

  it('drops extra keys', () => {
    expect(parsePayMethod({ ...wallet, extra: 1 })).toEqual(wallet);
  });

  it.each([
    ['a bad id', { ...wallet, id: 'x1' }],
    ['an unknown type', { ...wallet, type: 'card' }],
    ['a blank account name', { ...wallet, accountName: '  ' }],
    ['an unknown provider', { ...wallet, provider: 'paypal' }],
    ['a bad mobile', { ...wallet, mobile: '123' }],
    ['a bad account number', { ...bank, accountNumber: '12' }],
    ['a blank bank', { ...bank, bank: ' ' }],
    ['a blank QR label', { ...qr, label: '' }],
    ['a QR that is not a payment', { ...qr, qr: 'hello' }],
    ['a non-object', 'x'],
  ])('refuses %s', (_, raw) => expect(parsePayMethod(raw)).toBeNull());

  it('counts the 30, 60 and 80 limits in code points', () => {
    expect(parsePayMethod({ ...qr, label: '😀'.repeat(30) })).not.toBeNull();
    expect(parsePayMethod({ ...qr, label: '😀'.repeat(31) })).toBeNull();
    expect(parsePayMethod({ ...bank, bank: 'b'.repeat(60) })).not.toBeNull();
    expect(parsePayMethod({ ...bank, bank: 'b'.repeat(61) })).toBeNull();
    expect(parsePayMethod({ ...wallet, accountName: 'a'.repeat(80) })).not.toBeNull();
    expect(parsePayMethod({ ...wallet, accountName: 'a'.repeat(81) })).toBeNull();
  });

  it('turns control characters into spaces', () => {
    expect(parsePayMethod({ ...wallet, accountName: 'Dino\u0000Reyes' })?.accountName).toBe(
      'Dino Reyes',
    );
  });
});

describe('parsePayMethods', () => {
  it('takes up to 3 distinct valid methods', () => {
    expect(parsePayMethods([])).toEqual([]);
    expect(parsePayMethods([wallet, bank, qr])).toEqual([wallet, bank, qr]);
  });

  it('refuses 4, a bad one, a repeated id or a non-array', () => {
    expect(parsePayMethods([wallet, bank, qr, { ...wallet, id: 'pm_4' }])).toBeNull();
    expect(parsePayMethods([wallet, { ...bank, accountNumber: '1' }])).toBeNull();
    expect(parsePayMethods([wallet, { ...bank, id: 'pm_1' }])).toBeNull();
    expect(parsePayMethods('x')).toBeNull();
  });
});

describe('parsePayTo', () => {
  it('keeps valid entries and drops the rest without refusing', () => {
    expect(
      parsePayTo([
        { member: 'Dino', methods: [wallet, { ...bank, accountNumber: '1' }, wallet] },
        { member: 'Ana', methods: [{ nope: true }] },
        { member: 'Dino', methods: [bank] },
        { methods: [bank] },
        'junk',
      ]),
    ).toEqual([{ member: 'Dino', methods: [wallet] }]);
  });

  it('cuts to the first 3 methods', () => {
    const many = [1, 2, 3, 4].map((n) => ({ ...wallet, id: `pm_${n}` }));
    expect(parsePayTo([{ member: 'Dino', methods: many }])?.[0].methods).toHaveLength(3);
  });

  it('is null for a non-array or when nothing is left', () => {
    expect(parsePayTo(null)).toBeNull();
    expect(parsePayTo({})).toBeNull();
    expect(parsePayTo([])).toBeNull();
    expect(parsePayTo([{ member: 'Dino', methods: [] }])).toBeNull();
  });
});

describe('methodProblems', () => {
  const draft: MethodDraft = {
    type: 'ewallet',
    provider: 'gcash',
    label: '',
    bank: '',
    accountName: '',
    accountNumber: '',
    mobile: '',
    qr: null,
  };

  it('names each empty e-wallet field', () => {
    expect(methodProblems(draft)).toEqual({
      accountName: 'Add the account name.',
      mobile: 'Enter a Philippine mobile number, like 0917 123 4567.',
    });
  });

  it('names each empty bank field', () => {
    expect(methodProblems({ ...draft, type: 'bank' })).toEqual({
      bank: "Add the bank's name.",
      accountName: 'Add the account name.',
      accountNumber: 'Enter 4 to 34 digits. Spaces and dashes are fine.',
    });
  });

  it('names each empty QR field', () => {
    expect(methodProblems({ ...draft, type: 'qr' })).toEqual({
      qr: 'Upload the QR image.',
      label: 'Add a label, like GCash or BPI.',
      accountName: 'Add the account name.',
    });
  });

  it('names the too-long fields at their boundaries', () => {
    const qrDraft: MethodDraft = { ...draft, type: 'qr', qr: PAYLOAD, accountName: 'Ana' };
    expect(methodProblems({ ...qrDraft, label: 'l'.repeat(30) })).toEqual({});
    expect(methodProblems({ ...qrDraft, label: 'l'.repeat(31) })).toEqual({
      label: 'Keep the label to 30 characters.',
    });
    const bankDraft: MethodDraft = {
      ...draft,
      type: 'bank',
      accountName: 'Ana',
      accountNumber: '1234',
    };
    expect(methodProblems({ ...bankDraft, bank: 'b'.repeat(61) })).toEqual({
      bank: "Keep the bank's name to 60 characters.",
    });
    expect(methodProblems({ ...bankDraft, bank: 'BPI', accountName: 'a'.repeat(81) })).toEqual({
      accountName: 'Keep the account name to 80 characters.',
    });
  });

  it('has no problems for a good draft', () => {
    expect(methodProblems({ ...draft, accountName: 'Ana', mobile: '0917 123 4567' })).toEqual({});
  });
});
