import { describe, expect, it } from 'vitest';
import {
  DUE_CHIPS,
  NO_DUE_CHOICE,
  addDays,
  canEditDueDate,
  choiceFor,
  dueChoiceDate,
  dueDateProblem,
  dueDisplay,
  dueSavedText,
  hasUnpaidForOverdue,
  inServerDueRange,
  parseDueDate,
  toggleDueChip,
  utcToday,
} from './dueDate';
import type { Claim, Payment, PurchaseRecord, Session } from '../types';

/** Ana paid 300 for all three, so Ben and Carla each owe Ana 100.00 (10000 centavos). */
const purchase: PurchaseRecord = {
  id: 'rec_1',
  date: '2026-11-01',
  payorMode: 'single',
  payors: [{ member: 'Ana', amount: 0 }],
  items: [
    {
      id: 'itm_1',
      mode: 'equal',
      name: 'Dinner',
      totalPrice: 300,
      owners: ['Ana', 'Ben', 'Carla'],
    },
  ],
  createdAt: '2026-11-01T02:00:00.000Z',
};

const session = (over: Partial<Session> = {}): Session => ({
  id: 'sess_1',
  status: 'closed',
  createdAt: '2026-11-01T00:00:00.000Z',
  closedAt: '2026-11-02T00:00:00.000Z',
  members: ['Ana', 'Ben', 'Carla'],
  records: [purchase],
  name: null,
  activityAt: null,
  me: null,
  finishedWithCollection: true,
  payments: [],
  dueDate: '2026-12-15',
  ...over,
});

const pay = (debtor: string, amountCents = 10000): Payment => ({
  id: `pay_${debtor}`,
  debtor,
  creditor: 'Ana',
  amountCents,
  createdAt: '2026-11-03T00:00:00.000Z',
});

const claim = (debtor: string, amountCents = 10000): Claim => ({
  id: `clm_${debtor}`,
  debtor,
  creditor: 'Ana',
  amountCents,
  createdAt: '2026-11-03T00:00:00.000Z',
  status: 'pending',
  decidedAt: null,
  mine: false,
});

describe('parseDueDate', () => {
  it('keeps a real calendar day', () => {
    expect(parseDueDate('2026-12-15')).toBe('2026-12-15');
    expect(parseDueDate('2028-02-29')).toBe('2028-02-29');
  });

  it('refuses anything that is not one', () => {
    for (const bad of [
      '2026-02-30',
      '2027-02-29',
      'Dec 15',
      '20261215',
      '2026-1-5',
      '',
      null,
      5,
      {},
    ]) {
      expect(parseDueDate(bad)).toBeNull();
    }
  });
});

describe('addDays', () => {
  it('crosses months, years and a leap day', () => {
    expect(addDays('2026-12-01', 3)).toBe('2026-12-04');
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
    expect(addDays('2026-12-01', -1)).toBe('2026-11-30');
  });
});

describe('the ranges', () => {
  const now = Date.UTC(2026, 11, 1, 23, 30);

  it('takes the server day from UTC', () => {
    expect(utcToday(now)).toBe('2026-12-01');
  });

  it("holds the server's range from UTC - 1 to UTC + 366, both included", () => {
    expect(inServerDueRange('2026-11-29', now)).toBe(false);
    expect(inServerDueRange('2026-11-30', now)).toBe(true);
    expect(inServerDueRange(addDays('2026-12-01', 366), now)).toBe(true);
    expect(inServerDueRange(addDays('2026-12-01', 367), now)).toBe(false);
    expect(inServerDueRange('2026-02-30', now)).toBe(false);
  });

  it("holds the app's range from today to today + 365", () => {
    expect(dueDateProblem('2026-11-30', '2026-12-01')).toBe('early');
    expect(dueDateProblem('2026-12-01', '2026-12-01')).toBeNull();
    expect(dueDateProblem(addDays('2026-12-01', 365), '2026-12-01')).toBeNull();
    expect(dueDateProblem(addDays('2026-12-01', 366), '2026-12-01')).toBe('late');
  });

  it('does not let a five-digit year pass by comparing as text', () => {
    expect(dueDateProblem('20260-01-01', '2026-12-01')).toBe('late');
  });
});

describe('the quick picks', () => {
  const today = '2026-12-01';

  it('lists the chips in order', () => {
    expect(DUE_CHIPS.map((c) => c.label)).toEqual([
      'In 3 days',
      'In 1 week',
      'In 2 weeks',
      'Pick a date',
    ]);
  });

  it('gives today + 3, 7 and 14 at the tap', () => {
    expect(toggleDueChip(NO_DUE_CHOICE, 'days3', today)).toEqual({
      chip: 'days3',
      date: '2026-12-04',
    });
    expect(toggleDueChip(NO_DUE_CHOICE, 'week1', today)).toEqual({
      chip: 'week1',
      date: '2026-12-08',
    });
    expect(toggleDueChip(NO_DUE_CHOICE, 'weeks2', today)).toEqual({
      chip: 'weeks2',
      date: '2026-12-15',
    });
  });

  it('releases the pressed chip on a second tap', () => {
    const on = toggleDueChip(NO_DUE_CHOICE, 'week1', today);
    expect(toggleDueChip(on, 'week1', today)).toEqual(NO_DUE_CHOICE);
  });

  it('moves between chips', () => {
    const on = toggleDueChip(NO_DUE_CHOICE, 'week1', today);
    expect(toggleDueChip(on, 'weeks2', today)).toEqual({ chip: 'weeks2', date: '2026-12-15' });
  });

  it('starts "Pick a date" empty and forgets what was typed on release or on leaving', () => {
    const pick = toggleDueChip(NO_DUE_CHOICE, 'pick', today);
    expect(pick).toEqual({ chip: 'pick', date: '' });
    const typed = { chip: 'pick' as const, date: '2026-12-20' };
    expect(toggleDueChip(typed, 'pick', today)).toEqual(NO_DUE_CHOICE);
    const away = toggleDueChip(typed, 'days3', today);
    expect(toggleDueChip(away, 'pick', today)).toEqual({ chip: 'pick', date: '' });
  });

  it('starts the edit dialog on the stored date under "Pick a date"', () => {
    expect(choiceFor('2026-12-15')).toEqual({ chip: 'pick', date: '2026-12-15' });
    expect(choiceFor(null)).toEqual(NO_DUE_CHOICE);
  });

  it('reads an empty date as none', () => {
    expect(dueChoiceDate({ chip: 'pick', date: '' })).toBeNull();
    expect(dueChoiceDate({ chip: 'pick', date: '2026-12-15' })).toBe('2026-12-15');
  });
});

describe('hasUnpaidForOverdue', () => {
  it('is true for an organizer with a line unpaid', () => {
    expect(hasUnpaidForOverdue(session({ payments: [pay('Ben')] }))).toBe(true);
  });

  it('is false once every line is paid', () => {
    expect(hasUnpaidForOverdue(session({ payments: [pay('Ben'), pay('Carla')] }))).toBe(false);
  });

  it('counts a line fully covered by a pending claim as not unpaid (Q3)', () => {
    const s = session({ payments: [pay('Ben')], claims: [claim('Carla')] });
    expect(hasUnpaidForOverdue(s)).toBe(false);
  });

  it('counts a line only partly covered by a pending claim as unpaid', () => {
    const s = session({ payments: [pay('Ben')], claims: [claim('Carla', 4000)] });
    expect(hasUnpaidForOverdue(s)).toBe(true);
  });

  it('does not count a declined claim', () => {
    const declined: Claim = {
      ...claim('Carla'),
      status: 'declined',
      decidedAt: '2026-11-04T00:00:00.000Z',
    };
    expect(hasUnpaidForOverdue(session({ payments: [pay('Ben')], claims: [declined] }))).toBe(true);
  });

  it("looks at a joined member's own lines only", () => {
    // Ben paid his line, so only Carla's is unpaid, and that is none of Ben's business.
    const joinedBen = session({ role: 'participant', me: 'Ben', payments: [pay('Ben')] });
    expect(hasUnpaidForOverdue(joinedBen)).toBe(false);
    const joinedCarla = session({ role: 'participant', me: 'Carla' });
    expect(hasUnpaidForOverdue(joinedCarla)).toBe(true);
    const joinedAna = session({ role: 'participant', me: 'Ana', payments: [pay('Ben')] });
    expect(hasUnpaidForOverdue(joinedAna)).toBe(true);
  });
});

describe('dueDisplay', () => {
  it('is null without a date', () => {
    expect(dueDisplay(session({ dueDate: null }), '2026-12-01', 'short')).toBeNull();
    expect(dueDisplay(session({ dueDate: undefined }), '2026-12-01', 'short')).toBeNull();
  });

  it('shows "Due Dec 15" before the date and on it', () => {
    expect(dueDisplay(session(), '2026-12-01', 'short')).toEqual({
      text: 'Due Dec 15',
      overdue: false,
    });
    expect(dueDisplay(session(), '2026-12-15', 'short')).toEqual({
      text: 'Due Dec 15',
      overdue: false,
    });
  });

  it('turns overdue the day after, while something is unpaid', () => {
    expect(dueDisplay(session(), '2026-12-16', 'short')).toEqual({
      text: 'Overdue since Dec 15',
      overdue: true,
    });
  });

  it('stays a neutral "Due" once everything is paid (Q2)', () => {
    const paid = session({ payments: [pay('Ben'), pay('Carla')] });
    expect(dueDisplay(paid, '2026-12-16', 'short')).toEqual({ text: 'Due Dec 15', overdue: false });
  });

  it("adds the year when it isn't this year", () => {
    expect(dueDisplay(session({ dueDate: '2027-01-05' }), '2026-12-01', 'short')?.text).toBe(
      'Due Jan 5, 2027',
    );
    expect(dueDisplay(session({ dueDate: '2026-12-15' }), '2027-01-02', 'short')?.text).toBe(
      'Overdue since Dec 15, 2026',
    );
  });

  it('has a long form for History detail', () => {
    expect(dueDisplay(session(), '2026-12-01', 'long')?.text).toBe('Due December 15, 2026');
    expect(dueDisplay(session(), '2026-12-16', 'long')?.text).toBe(
      'Overdue since December 15, 2026',
    );
  });
});

describe('canEditDueDate', () => {
  it('is true for an organizer with a line unpaid', () => {
    expect(canEditDueDate(session())).toBe(true);
  });

  it('is false for a joined member, a practice session and a draft', () => {
    expect(canEditDueDate(session({ role: 'participant', me: 'Ben' }))).toBe(false);
    expect(canEditDueDate(session({ id: 'practice_1' }))).toBe(false);
    expect(canEditDueDate(session({ status: 'draft' }))).toBe(false);
  });

  it('is false with no lines', () => {
    expect(canEditDueDate(session({ records: [] }))).toBe(false);
  });

  it('is false once every line is paid, and true again when a payment is undone', () => {
    expect(canEditDueDate(session({ payments: [pay('Ben'), pay('Carla')] }))).toBe(false);
    expect(canEditDueDate(session({ payments: [pay('Ben')] }))).toBe(true);
  });

  it('is not held back by a pending claim, which pays nothing', () => {
    expect(canEditDueDate(session({ payments: [pay('Ben')], claims: [claim('Carla')] }))).toBe(
      true,
    );
  });
});

describe('dueSavedText', () => {
  it('says what was set or removed', () => {
    expect(dueSavedText('2026-12-22', '2026-12-01')).toBe('Payment due date set to Dec 22.');
    expect(dueSavedText(null, '2026-12-01')).toBe('Payment due date removed.');
  });
});
