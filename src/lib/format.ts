const amountFormatter = new Intl.NumberFormat('en-PH', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const longDateFormatter = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  timeZone: 'UTC',
});

/** `1234.5` -> `"1,234.50"` */
export function formatAmount(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  // Avoid rendering "-0.00".
  return amountFormatter.format(Math.abs(safe) < 0.005 ? 0 : safe);
}

/** `1234.5` -> `"₱1,234.50"` */
export function formatMoney(value: number): string {
  return `₱${formatAmount(value)}`;
}

/** U+2212: the true minus sign. DM Mono has it at the digits' width (600/1000 em), so it fits the PDF's columns. */
const MINUS = '−';

/** Money with a leading minus, "−₱300.00", for a discount (BR-CA37); otherwise formatMoney. */
export function formatSignedMoney(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe <= -0.005 ? `${MINUS}${formatMoney(-safe)}` : formatMoney(safe);
}

/** The same for the PDF, whose amounts carry no currency: "−300.00". */
export function formatSignedAmount(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe <= -0.005 ? `${MINUS}${formatAmount(-safe)}` : formatAmount(safe);
}

/**
 * Money for the PDF. DM Sans and DM Mono have no U+20B1 glyph, so the peso sign
 * would print as a zero-width .notdef struck through the first digit — the
 * statement spells the currency out instead.
 */
export function formatPdfMoney(value: number): string {
  return `PHP ${formatAmount(value)}`;
}

/** `"2026-04-27"` -> `"April 27, 2026"`. Parsed as UTC so the day never shifts. */
export function formatLongDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return iso;
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return iso;
  return longDateFormatter.format(date);
}

const shortDateFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

const shortDateYearFormatter = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

const weekdayDateFormatter = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

const weekdayDateYearFormatter = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

/** A calendar date as a UTC moment, or null if it isn't one, so the day never shifts. */
function calendarDate(iso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const date = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * `"2026-12-15"` -> `"Dec 15"`, or `"Jan 5, 2027"` when its year isn't `today`'s. Parsed as UTC like
 * `formatLongDate`; unreadable input is returned unchanged.
 */
export function formatShortDate(iso: string, today: string): string {
  const date = calendarDate(iso);
  if (!date) return iso;
  const sameYear = iso.slice(0, 4) === today.slice(0, 4);
  return (sameYear ? shortDateFormatter : shortDateYearFormatter).format(date);
}

/** The same with the weekday: `"Fri, Dec 4"`, or `"Tue, Jan 5, 2027"` in another year. */
export function formatWeekdayDate(iso: string, today: string): string {
  const date = calendarDate(iso);
  if (!date) return iso;
  const sameYear = iso.slice(0, 4) === today.slice(0, 4);
  return (sameYear ? weekdayDateFormatter : weekdayDateYearFormatter).format(date);
}

const localDateFormatter = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
});

const localDateTimeFormatter = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

/**
 * An ISO time as the day it fell on where the user is: "November 4, 2026".
 * Unlike `formatLongDate`, this is a moment rather than a calendar date, so it
 * follows the device's time zone. An unreadable time is returned unchanged.
 */
export function formatLocalDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : localDateFormatter.format(date);
}

/** An ISO time in the device's time zone: "Nov 4, 2026, 3:15 PM". Unreadable is returned unchanged. */
export function formatLocalDateTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : localDateTimeFormatter.format(date);
}

/** Today in local time as `YYYY-MM-DD` (the value an `<input type="date">` wants). */
export function todayIso(): string {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offsetMs).toISOString().slice(0, 10);
}

/**
 * The span two dates cover, as `"April 26, 2026 — April 28, 2026"`. A single
 * day collapses to just that date rather than repeating itself. Matches the
 * em-dash the SOA's "Period" header uses.
 */
export function formatDateRange(from: string, to: string): string {
  const start = formatLongDate(from);
  const end = formatLongDate(to);
  return start === end ? start : `${start} — ${end}`;
}

/**
 * Title-case a member name: "renmar lescano" -> "Renmar Lescano".
 * Hyphenated and apostrophised parts are capitalised too ("mary-jane" -> "Mary-Jane").
 */
export function toTitleCase(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase()
    .replace(
      /(^|[\s\-'’])([\p{L}\p{N}])/gu,
      (_, sep: string, ch: string) => sep + ch.toLocaleUpperCase(),
    );
}

/** Case-insensitive alphabetical sort used for every member list in the app. */
export function compareNames(a: string, b: string): number {
  return a.localeCompare(b, 'en', { sensitivity: 'base' });
}

export function sortNames(names: string[]): string[] {
  return [...names].sort(compareNames);
}

/** "1 item" / "3 items" */
export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

/** Join names as "A", "A and B", "A, B and C". */
export function joinNames(names: string[]): string {
  if (names.length === 0) return '';
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}
