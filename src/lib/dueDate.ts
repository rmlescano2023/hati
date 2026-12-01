import type { Session } from '../types';
import { everyLinePaid, isJoined, settlementPairs } from './collection.js';
import { formatLongDate, formatShortDate } from './format.js';
import { isPracticeId } from './practiceId.js';

/**
 * A payment due date is a calendar day, `YYYY-MM-DD`, with no time or time zone, so every screen
 * shows the same day wherever it is read. Everything about it that isn't a screen lives here, so
 * the API and the app apply one set of rules.
 */

/** The furthest ahead a due date can be picked in the app: today + 365 days (A9). */
export const DUE_DATE_MAX_DAYS = 365;

/** A real calendar day written YYYY-MM-DD, or null. "2026-02-30" is null. */
export function parseDueDate(raw: unknown): string | null {
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const date = new Date(`${raw}T00:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== raw ? null : raw;
}

/** `ymd` plus `days` calendar days, in UTC arithmetic so a DST change never moves it. */
export function addDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** The server's date for BR-D3: the UTC day of `nowMs`. */
export function utcToday(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

/**
 * BR-D3's server range: from the UTC day before today to 366 days ahead, both included. It is a day
 * wider than the app's on each side, so a viewer a day ahead of or behind UTC is never refused for
 * a date the app let them pick.
 */
export function inServerDueRange(ymd: string, nowMs: number): boolean {
  if (parseDueDate(ymd) === null) return false;
  const today = utcToday(nowMs);
  return ymd >= addDays(today, -1) && ymd <= addDays(today, DUE_DATE_MAX_DAYS + 1);
}

export type DueProblem = 'early' | 'late';

/**
 * BR-D3 in the app: before `today` is early, after today + 365 is late. Plain string comparison
 * works because both are YYYY-MM-DD. Anything that isn't a real day (a date input can hold a
 * five-digit year) is late, so it never passes as in range by comparing as text.
 */
export function dueDateProblem(ymd: string, today: string): DueProblem | null {
  if (parseDueDate(ymd) === null) return 'late';
  if (ymd < today) return 'early';
  return ymd > addDays(today, DUE_DATE_MAX_DAYS) ? 'late' : null;
}

export const DUE_PROBLEM_TEXT: Record<DueProblem, string> = {
  early: 'Pick today or a later date.',
  late: 'Pick a date within the next year.',
};

export type DueChip = 'days3' | 'week1' | 'weeks2' | 'pick';

/** In this order (AC-1.1). `days` is BR-D6's offset; "Pick a date" has none. */
export const DUE_CHIPS: readonly { chip: DueChip; label: string; days?: number }[] = [
  { chip: 'days3', label: 'In 3 days', days: 3 },
  { chip: 'week1', label: 'In 1 week', days: 7 },
  { chip: 'weeks2', label: 'In 2 weeks', days: 14 },
  { chip: 'pick', label: 'Pick a date' },
];

/** What the picker holds: the pressed chip (or none) and its date ('' for none yet). */
export type DueChoice = { chip: DueChip | null; date: string };

export const NO_DUE_CHOICE: DueChoice = { chip: null, date: '' };

/** The edit dialog's start: a stored date shows under "Pick a date" (AC-4.2); none presses nothing. */
export function choiceFor(stored: string | null): DueChoice {
  return stored === null ? NO_DUE_CHOICE : { chip: 'pick', date: stored };
}

/**
 * A tap on a chip (A11, BR-D6). The pressed chip releases to NO_DUE_CHOICE (AC-1.4). "Pick a date"
 * starts empty, so releasing or leaving it forgets what was typed (AC-1.5). A quick pick is
 * today + its days, worked out at the tap.
 */
export function toggleDueChip(prev: DueChoice, chip: DueChip, today: string): DueChoice {
  if (prev.chip === chip) return NO_DUE_CHOICE;
  const days = DUE_CHIPS.find((c) => c.chip === chip)?.days;
  return { chip, date: days === undefined ? '' : addDays(today, days) };
}

/** The chosen date, or null when there is none ('' included). */
export function dueChoiceDate(choice: DueChoice): string | null {
  return choice.date === '' ? null : choice.date;
}

/**
 * Whether anything is unpaid for this viewer, for the overdue check only (BR-D7 with Q3). The
 * organizer counts every settlement line; a joined member only lines where they are the debtor or
 * the creditor (`session.me` is their member). A line is unpaid when its amount, less its confirmed
 * payments, less its pending claims, is above 0. A line fully covered by pending claims is not
 * unpaid here (Q3), unlike everywhere else in Collection.
 */
export function hasUnpaidForOverdue(
  session: Pick<Session, 'role' | 'me' | 'members' | 'records' | 'payments' | 'claims'>,
): boolean {
  const joined = isJoined(session);
  return settlementPairs(session)
    .filter((pair) => !joined || pair.debtor === session.me || pair.creditor === session.me)
    .some((pair) => {
      const onPair = (x: { debtor: string; creditor: string }) =>
        x.debtor === pair.debtor && x.creditor === pair.creditor;
      const paid = session.payments.filter(onPair).reduce((sum, p) => sum + p.amountCents, 0);
      const pending = (session.claims ?? [])
        .filter((c) => c.status === 'pending' && onPair(c))
        .reduce((sum, c) => sum + c.amountCents, 0);
      return pair.amountCents - paid - pending > 0;
    });
}

export type DueDisplay = { text: string; overdue: boolean };

/**
 * The due line, or null when the session has no date (BR-D9, A1). Overdue only when `today` is
 * after the date (never on it, AC-3.3) and `hasUnpaidForOverdue` holds (BR-D8). Once nothing is
 * unpaid it stays as a neutral "Due …" (Q2). 'short' is the card's ("Due Dec 15",
 * "Overdue since Dec 15", with the year added when it isn't today's year, AC-3.4); 'long' is History
 * detail's ("Due December 15, 2026", via formatLongDate).
 */
export function dueDisplay(
  session: Pick<Session, 'dueDate' | 'role' | 'me' | 'members' | 'records' | 'payments' | 'claims'>,
  today: string,
  style: 'short' | 'long',
): DueDisplay | null {
  const due = session.dueDate ?? null;
  if (due === null) return null;
  const overdue = today > due && hasUnpaidForOverdue(session);
  const day = style === 'short' ? formatShortDate(due, today) : formatLongDate(due);
  return { text: `${overdue ? 'Overdue since' : 'Due'} ${day}`, overdue };
}

/**
 * Whether this viewer is offered "Change due date" or "Add a due date": the organizer of a finished,
 * non-practice session with at least one line still unpaid by confirmed payments (A3, A8, A10,
 * AC-4.13 with Q2). `everyLinePaid` is true for a session with no lines, so A10 is covered. An Undo
 * that leaves a line unpaid brings it back.
 */
export function canEditDueDate(
  session: Pick<Session, 'id' | 'status' | 'role' | 'members' | 'records' | 'payments'>,
): boolean {
  return (
    !isJoined(session) &&
    !isPracticeId(session.id) &&
    session.status === 'closed' &&
    !everyLinePaid(session)
  );
}

/** The announcement after an edit: "Payment due date set to Dec 22." or "Payment due date removed." */
export function dueSavedText(dueDate: string | null, today: string): string {
  return dueDate === null
    ? 'Payment due date removed.'
    : `Payment due date set to ${formatShortDate(dueDate, today)}.`;
}
