import type { EwalletProvider, PayMethod, PayMethodType, PayTo } from '../types';

/**
 * Payment methods: how a person can be paid (F1, F3). One module holds the rules so the browser's
 * forms, the SOA and the API all accept and refuse exactly the same things. It is DOM-free
 * because `api/_validate.ts` imports it, so every relative import here carries a `.js` suffix.
 */

export const PAY_METHODS_MAX = 3;
/** The longest QR Ph payload kept, in characters. 512 ASCII characters always fit QR version 18. */
export const QR_TEXT_MAX = 512;
export const LABEL_MAX = 30;
export const BANK_MAX = 60;
export const ACCOUNT_NAME_MAX = 80;
export const PAY_METHOD_ID = /^pm_[A-Za-z0-9]{1,64}$/;
export const PROVIDER_LABEL: Record<EwalletProvider, string> = { gcash: 'GCash', maya: 'Maya' };

/* ------------------------------------- Text fields ------------------------------------- */

/**
 * Control characters become spaces, which also keeps NUL out of Postgres `text`, and then the text
 * is trimmed. Runs of spaces inside and the case are kept as typed (BR-SD3).
 */
export const tidyText = (raw: string): string => raw.replace(/\p{Cc}/gu, ' ').trim();

/** Length in code points, so an emoji counts once and a cut never leaves half of one. */
const length = (text: string): number => Array.from(text).length;

const text = (raw: unknown, max: number): string | null => {
  if (typeof raw !== 'string') return null;
  const tidy = tidyText(raw);
  return tidy !== '' && length(tidy) <= max ? tidy : null;
};

/* ---------------------------------- Numbers and display ---------------------------------- */

/** Digits only, 4 to 34 of them; spaces and dashes are allowed in the input. Null when it isn't one. */
export function normaliseAccountNumber(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const digits = raw.replace(/[\s-]/g, '');
  return /^\d{4,34}$/.test(digits) ? digits : null;
}

/** A Philippine mobile number as `09XXXXXXXXX` from any of its usual spellings, or null. */
export function normaliseMobile(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const match = /^(?:\+?63|0)?(9\d{9})$/.exec(raw.replace(/[\s\-().]/g, ''));
  return match ? `0${match[1]}` : null;
}

/** `09171234567` as `0917 123 4567`. */
export const formatMobile = (mobile: string): string =>
  `${mobile.slice(0, 4)} ${mobile.slice(4, 7)} ${mobile.slice(7)}`;

/** Digits in groups of four from the left. */
export const formatAccountNumber = (digits: string): string =>
  digits.replace(/(\d{4})(?=\d)/g, '$1 ');

/** What replaces a hidden digit. */
export const MASK = '•';

/**
 * The account number with every digit but the last four hidden, keeping the spaces (AC-M1). Masking
 * is display only: it is not access control, and nothing a payer pays from uses it (AC-M6, AC-M7).
 */
export function maskAccountNumber(digits: string): string {
  let seen = 0;
  return Array.from(formatAccountNumber(digits))
    .reverse()
    .map((ch) => {
      if (!/\d/.test(ch)) return ch;
      return ++seen <= 4 ? ch : MASK;
    })
    .reverse()
    .join('');
}

/** The mobile number with the three digits in the middle hidden: `0917 ••• 4567` (AC-M2). */
export const maskMobile = (mobile: string): string =>
  `${mobile.slice(0, 4)} ${MASK.repeat(3)} ${mobile.slice(7)}`;

/* -------------------------------------- QR Ph check -------------------------------------- */

/** CRC-16/CCITT-FALSE: polynomial 0x1021, start 0xFFFF, no reflection, no final XOR. */
export function crc16(input: string): number {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= (input.charCodeAt(i) & 0xff) << 8;
    for (let bit = 0; bit < 8; bit++)
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}

/**
 * The root fields of an EMVCo merchant-presented payload (what QR Ph is), or null when the text
 * isn't a well-formed one with a correct CRC. Each field is a 2-digit id, a 2-digit length from 01
 * to 99, then that many characters. The text must start `000201`, end with the CRC field
 * `6304xxxx`, and that CRC must match. A repeated id keeps the first.
 */
export function parseEmv(payload: string): Map<string, string> | null {
  const fields = new Map<string, string>();
  let at = 0;
  let lastId = '';
  let lastStart = -1;
  let first = true;
  while (at < payload.length) {
    const header = payload.slice(at, at + 4);
    if (!/^\d{4}$/.test(header)) return null;
    const id = header.slice(0, 2);
    const len = Number(header.slice(2));
    if (len < 1) return null;
    const value = payload.slice(at + 4, at + 4 + len);
    if (value.length !== len) return null;
    if (first && (id !== '00' || value !== '01')) return null;
    first = false;
    if (!fields.has(id)) fields.set(id, value);
    lastId = id;
    lastStart = at;
    at += 4 + len;
  }
  // The CRC field is `6304` and four hex digits, and it ends the text exactly.
  if (first || lastId !== '63' || lastStart !== payload.length - 8) return null;
  const crc = payload.slice(-4);
  if (payload.slice(-8, -4) !== '6304' || !/^[0-9A-Fa-f]{4}$/.test(crc)) return null;
  const expected = crc16(payload.slice(0, -4)).toString(16).toUpperCase().padStart(4, '0');
  return expected === crc.toUpperCase() ? fields : null;
}

export type QrProblem = 'notPayment' | 'tooLong';

/** Whether a decoded QR is a payment code Hati can redraw: null when it is, else why not. */
export function qrProblem(payload: string): QrProblem | null {
  if (!/^[\x20-\x7e]*$/.test(payload)) return 'notPayment';
  if (parseEmv(payload) === null) return 'notPayment';
  return payload.length > QR_TEXT_MAX ? 'tooLong' : null;
}

/** The merchant name (field 59) of a payment code, which pre-fills Account name. */
export function merchantName(payload: string): string | null {
  const name = parseEmv(payload)?.get('59')?.trim();
  return name ? name : null;
}

/* -------------------------------------- Validation -------------------------------------- */

/** One method as the API stores it, normalised, or null when any rule fails. */
export function parsePayMethod(raw: unknown): PayMethod | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const m = raw as Record<string, unknown>;
  if (typeof m.id !== 'string' || !PAY_METHOD_ID.test(m.id)) return null;
  const accountName = text(m.accountName, ACCOUNT_NAME_MAX);
  if (accountName === null) return null;
  if (m.type === 'qr') {
    const label = text(m.label, LABEL_MAX);
    if (label === null || typeof m.qr !== 'string' || qrProblem(m.qr) !== null) return null;
    return { id: m.id, type: 'qr', label, accountName, qr: m.qr };
  }
  if (m.type === 'bank') {
    const bank = text(m.bank, BANK_MAX);
    const accountNumber = normaliseAccountNumber(m.accountNumber);
    if (bank === null || accountNumber === null) return null;
    return { id: m.id, type: 'bank', bank, accountName, accountNumber };
  }
  if (m.type === 'ewallet') {
    const mobile = normaliseMobile(m.mobile);
    if (m.provider !== 'gcash' && m.provider !== 'maya') return null;
    if (mobile === null) return null;
    return { id: m.id, type: 'ewallet', provider: m.provider, accountName, mobile };
  }
  return null;
}

/** A list of methods, strictly: at most 3, every one valid, ids distinct. Null on any failure. */
export function parsePayMethods(raw: unknown): PayMethod[] | null {
  if (!Array.isArray(raw) || raw.length > PAY_METHODS_MAX) return null;
  const methods: PayMethod[] = [];
  for (const entry of raw) {
    const method = parsePayMethod(entry);
    if (method === null || methods.some((m) => m.id === method.id)) return null;
    methods.push(method);
  }
  return methods;
}

/**
 * A session's stored details, leniently: it never refuses. Methods that fail are dropped, repeated
 * ids and entries are dropped, and each entry keeps at most 3. Null when nothing is left (BR-PD5).
 */
export function parsePayTo(raw: unknown): PayTo | null {
  if (!Array.isArray(raw)) return null;
  const entries: PayTo = [];
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) continue;
    const { member, methods } = entry as { member?: unknown; methods?: unknown };
    if (typeof member !== 'string' || member === '' || !Array.isArray(methods)) continue;
    if (entries.some((e) => e.member === member)) continue;
    const kept: PayMethod[] = [];
    for (const candidate of methods) {
      const method = parsePayMethod(candidate);
      if (method !== null && !kept.some((m) => m.id === method.id)) kept.push(method);
    }
    if (kept.length > 0) entries.push({ member, methods: kept.slice(0, PAY_METHODS_MAX) });
  }
  return entries.length > 0 ? entries : null;
}

/* ------------------------------------- Form messages ------------------------------------- */

export type MethodField = 'qr' | 'label' | 'bank' | 'accountName' | 'accountNumber' | 'mobile';

/** What the method form holds: raw strings as typed, `qr` the accepted payload or null. */
export type MethodDraft = {
  type: PayMethodType;
  provider: EwalletProvider;
  label: string;
  bank: string;
  accountName: string;
  accountNumber: string;
  mobile: string;
  qr: string | null;
};

const ACCOUNT_NUMBER_MESSAGE = 'Enter 4 to 34 digits. Spaces and dashes are fine.';
const MOBILE_MESSAGE = 'Enter a Philippine mobile number, like 0917 123 4567.';

const textMessage = (
  raw: string,
  max: number,
  empty: string,
  tooLong: string,
): string | undefined => {
  const tidy = tidyText(raw);
  if (tidy === '') return empty;
  return length(tidy) > max ? tooLong : undefined;
};

/** The message for each field of the draft that fails, for the form's error lines (AC-F3.1). */
export function methodProblems(draft: MethodDraft): Partial<Record<MethodField, string>> {
  const problems: Partial<Record<MethodField, string>> = {};
  const set = (field: MethodField, message: string | undefined) => {
    if (message !== undefined) problems[field] = message;
  };
  if (draft.type === 'qr') {
    if (draft.qr === null) problems.qr = 'Upload the QR image.';
    set(
      'label',
      textMessage(
        draft.label,
        LABEL_MAX,
        'Add a label, like GCash or BPI.',
        'Keep the label to 30 characters.',
      ),
    );
  }
  if (draft.type === 'bank') {
    set(
      'bank',
      textMessage(
        draft.bank,
        BANK_MAX,
        "Add the bank's name.",
        "Keep the bank's name to 60 characters.",
      ),
    );
  }
  set(
    'accountName',
    textMessage(
      draft.accountName,
      ACCOUNT_NAME_MAX,
      'Add the account name.',
      'Keep the account name to 80 characters.',
    ),
  );
  if (draft.type === 'bank' && normaliseAccountNumber(draft.accountNumber) === null) {
    problems.accountNumber = ACCOUNT_NUMBER_MESSAGE;
  }
  if (draft.type === 'ewallet' && normaliseMobile(draft.mobile) === null) {
    problems.mobile = MOBILE_MESSAGE;
  }
  return problems;
}

/** What the QR upload says when it can't take the image (AC-F3.3). */
export const QR_UPLOAD_MESSAGES = {
  noQr: "Couldn't find a QR code in that image. Try a clearer screenshot.",
  notPayment: "This isn't a payment QR. Upload the QR from your bank or e-wallet app.",
  tooLong:
    'This QR holds more than Hati can redraw. Add this account as a bank transfer or e-wallet instead.',
  badImage: "Couldn't open that image. Try a screenshot saved as PNG or JPEG.",
  tooLarge: 'That image is too large. Try a screenshot of the QR instead.',
  readerFailed: "Couldn't load the QR reader. Check your connection and try again.",
} as const;

/* ------------------------------------- Display text ------------------------------------- */

/** A method's heading: `GCash`, `Maya`, `Bank transfer` or `QR · {label}`. */
export function methodHeading(m: PayMethod): string {
  if (m.type === 'ewallet') return PROVIDER_LABEL[m.provider];
  return m.type === 'bank' ? 'Bank transfer' : `QR · ${m.label}`;
}

/**
 * One line for a method, in lists. `masked` hides the number as the masked lists do (AC-M1 to
 * AC-M3): the provider, bank and label never hide.
 */
export function methodSummary(m: PayMethod, masked = false): string {
  if (m.type === 'ewallet') {
    return `${PROVIDER_LABEL[m.provider]} · ${masked ? maskMobile(m.mobile) : formatMobile(m.mobile)}`;
  }
  if (m.type === 'bank') {
    return `${m.bank} · ${masked ? maskAccountNumber(m.accountNumber) : formatAccountNumber(m.accountNumber)}`;
  }
  return `${m.label} · QR code`;
}

/** The `aria-label` of a method's Show button (AC-M8). */
export function showLabel(m: PayMethod): string {
  if (m.type === 'ewallet') return `Show the ${PROVIDER_LABEL[m.provider]} number`;
  return m.type === 'bank' ? `Show the ${m.bank} number` : `Show the ${m.label} QR`;
}

/** The digits a Copy button copies. */
export const copyText = (m: Extract<PayMethod, { type: 'bank' | 'ewallet' }>): string =>
  m.type === 'bank' ? m.accountNumber : m.mobile;
