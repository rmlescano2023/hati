import { createElement, type ReactNode } from 'react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DueDatePicker } from './DueDatePicker';
import { DueDateDialog } from './DueDateDialog';
import { CollectionPage } from '../../pages/CollectionPage';
import { HistoryDetailPage } from '../../pages/HistoryDetailPage';
import { PracticeProfileProvider } from '../../context/ProfileContext';
import { PracticeSessionsProvider } from '../../context/SessionsStoreContext';
import type { Session } from '../../types';

/**
 * The due date on the picker, the edit dialog, the Collection card and History detail, rendered
 * through the practice providers so no request is ever sent. The practice profile is "Ana", so an
 * owned session whose pick is Ana lands as hers. "Today" is Dec 1, 2026 in local time.
 */

const source = (path: string) => readFileSync(resolve(__dirname, path), 'utf8');

const wrap = (sessions: Session[], child: ReactNode) =>
  renderToStaticMarkup(
    createElement(PracticeSessionsProvider, {
      seed: sessions,
      children: createElement(PracticeProfileProvider, { children: child }),
    }),
  )
    .replace(/&#x27;/g, "'")
    .replace(/<!-- -->/g, '');

const pay = (debtor: string) => ({
  id: `pay_${debtor}`,
  debtor,
  creditor: 'Ana',
  amountCents: 10000,
  createdAt: '2026-11-03T00:00:00.000Z',
});

/** Ana paid 300 for all three, so Ben and Carla each owe her 100. */
const finished = (id: string, over: Partial<Session> = {}): Session => ({
  id,
  status: 'closed',
  createdAt: '2026-11-01T12:00:00.000Z',
  closedAt: '2026-11-02T12:00:00.000Z',
  members: ['Ana', 'Ben', 'Carla'],
  records: [
    {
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
    },
  ],
  name: 'Bali Trip',
  activityAt: null,
  me: 'Ana',
  finishedWithCollection: true,
  payments: [],
  dueDate: '2026-12-15',
  ...over,
});

const joined = (over: Partial<Session> = {}) =>
  finished('session_joined', {
    role: 'participant',
    organizerName: 'Ana',
    me: 'Ben',
    participants: [],
    ...over,
  });

const collection = (sessions: Session[], openSessionId?: string) =>
  wrap(sessions, createElement(CollectionPage, { canAsk: false, openSessionId }));

const detail = (session: Session) =>
  wrap(
    [session],
    createElement(HistoryDetailPage, { sessionId: session.id, back: 'history', onBack: () => {} }),
  );

/** The content of the card's header button, which is the card's accessible name. */
const headerOf = (markup: string) => {
  const start = markup.indexOf('aria-expanded');
  return markup.slice(start, markup.indexOf('</button>', start));
};

const ADD = 'Add a due date';
const CHANGE = 'Change due date';

/** Dec 1, 2026 at noon, local time, for as long as a test needs it. */
const onDec = (day: number) => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, day, 12));
};

describe('DueDatePicker', () => {
  const picker = (choice: { chip: 'week1' | 'pick' | null; date: string }) =>
    renderToStaticMarkup(
      createElement(DueDatePicker, {
        choice,
        onChange: () => {},
        today: '2026-12-01',
        labelId: 'x',
      }),
    ).replace(/<!-- -->/g, '');

  it('shows the confirmation under a pressed quick pick', () => {
    const markup = picker({ chip: 'week1', date: '2026-12-08' });
    expect(markup).toContain('Due Tue, Dec 8');
    expect(markup).toMatch(/aria-pressed="true"[^>]*>In 1 week</);
    expect(markup.match(/aria-pressed="false"/g)).toHaveLength(3);
    expect(markup).not.toContain('type="date"');
  });

  it('bounds the date input to today and a year ahead', () => {
    const markup = picker({ chip: 'pick', date: '' });
    expect(markup).toContain('type="date"');
    expect(markup).toContain('min="2026-12-01"');
    expect(markup).toContain('max="2027-12-01"');
  });

  it('says why a date is out of range, marks the input and shows no Due line', () => {
    const markup = picker({ chip: 'pick', date: '2026-11-30' });
    expect(markup).toContain('Pick today or a later date.');
    expect(markup).toContain('aria-invalid="true"');
    expect(markup).toMatch(/aria-describedby=":[^"]+:"/);
    expect(markup).toContain('role="alert"');
    expect(markup).not.toContain('Due Mon');
    expect(picker({ chip: 'pick', date: '2028-01-01' })).toContain(
      'Pick a date within the next year.',
    );
  });
});

describe('DueDateDialog', () => {
  const render = (session: Session) =>
    wrap(
      [session],
      createElement(DueDateDialog, { session, onClose: () => {}, onSaved: () => {} }),
    );

  beforeEach(() => onDec(1));
  afterEach(() => vi.useRealTimers());

  it('opens on the stored date under "Pick a date", with Remove, and Save off until it changes', () => {
    const markup = render(finished('session_own'));
    expect(markup).toContain('Payment due date');
    expect(markup).toContain(
      "Shows in Collection and on the SOA. An SOA you've already sent keeps the date it had.",
    );
    expect(markup).toMatch(/aria-pressed="true"[^>]*>Pick a date</);
    expect(markup).toContain('value="2026-12-15"');
    expect(markup).toContain('Remove due date');
    expect(markup).toMatch(/<button type="submit"[^>]*disabled=""[^>]*>Save</);
  });

  it('offers no Remove, and no pressed chip, when there is no date yet', () => {
    const markup = render(finished('session_own', { dueDate: null }));
    expect(markup).not.toContain('Remove due date');
    expect(markup).not.toContain('aria-pressed="true"');
  });

  it('shows a stored date that has passed as out of range at once, and can still remove it', () => {
    const markup = render(finished('session_own', { dueDate: '2026-11-20' }));
    expect(markup).toContain('Pick today or a later date.');
    expect(markup).toContain('Remove due date');
  });

  it('never touches the finish SOA or a download (AC-4.12)', () => {
    const code = source('./DueDateDialog.tsx');
    expect(code).not.toContain('finishSoaJobs');
    expect(code).not.toContain('downloadSoa');
  });
});

describe('the due line and the edit button on a Collection card', () => {
  beforeEach(() => onDec(1));
  afterEach(() => vi.useRealTimers());

  it('puts "Due Dec 15" after "Finished" inside the header button', () => {
    const header = headerOf(collection([finished('session_own')]));
    expect(header).toContain('Finished November 2, 2026');
    expect(header).toContain('Due Dec 15');
    expect(header.indexOf('Finished')).toBeLessThan(header.indexOf('Due Dec 15'));
    expect(header).not.toContain('Overdue');
  });

  it('turns red as "Overdue since Dec 15" the day after, while something is unpaid', () => {
    vi.setSystemTime(new Date(2026, 11, 16, 12));
    const header = headerOf(collection([finished('session_own')]));
    expect(header).toContain('Overdue since Dec 15');
    expect(header).toMatch(/class="[^"]*_overdue_[^"]*"[^>]*>Overdue since Dec 15/);
  });

  it('is not red on the due day itself', () => {
    vi.setSystemTime(new Date(2026, 11, 15, 12));
    const header = headerOf(collection([finished('session_own')]));
    expect(header).toContain('Due Dec 15');
    expect(header).not.toMatch(/_overdue_/);
  });

  it('shows nothing without a date', () => {
    const markup = collection([finished('session_own', { dueDate: null })]);
    expect(markup).not.toContain('Due Dec');
    expect(markup).not.toContain('Overdue');
  });

  it('offers "Change due date" on the open card, labelled for a screen reader', () => {
    const markup = collection([finished('session_own')], 'session_own');
    expect(markup).toContain(CHANGE);
    expect(markup).toContain('aria-label="Change the payment due date of Bali Trip"');
    expect(markup).not.toContain(ADD);
  });

  it('offers "Add a due date" when there is none, and nothing on a collapsed card', () => {
    const open = collection([finished('session_own', { dueDate: null })], 'session_own');
    expect(open).toContain(ADD);
    expect(open).toContain('aria-label="Add a payment due date to Bali Trip"');
    expect(collection([finished('session_own')])).not.toContain(CHANGE);
  });

  it('keeps the row out of the lines and out of Mark all', () => {
    const markup = collection([finished('session_own')], 'session_own');
    const row = markup.indexOf('data-due-date-edit');
    const owed = markup.indexOf('data-tour="collection-owed"');
    const markAll = markup.indexOf('data-tour="collection-mark-all"');
    expect(row).toBeGreaterThan(-1);
    expect(row).toBeLessThan(owed);
    expect(row).toBeLessThan(markAll);
    expect(markup.slice(owed, markup.indexOf('</section>', owed))).not.toContain(CHANGE);
  });

  it('puts the row directly after "You are"', () => {
    const markup = collection([finished('session_own')], 'session_own');
    expect(markup.indexOf('You are')).toBeGreaterThan(-1);
    expect(markup.indexOf('You are')).toBeLessThan(markup.indexOf(CHANGE));
  });

  it('shows the line and the button on a Needs setup card, before the question', () => {
    const unplaced = finished('session_setup', {
      me: null,
      members: ['Zed', 'Ben', 'Carla'],
      records: [
        {
          id: 'rec_z',
          date: '2026-11-01',
          payorMode: 'single',
          payors: [{ member: 'Zed', amount: 0 }],
          items: [
            {
              id: 'itm_z',
              mode: 'equal',
              name: 'Dinner',
              totalPrice: 300,
              owners: ['Zed', 'Ben', 'Carla'],
            },
          ],
          createdAt: '2026-11-01T02:00:00.000Z',
        },
      ],
    });
    const markup = collection([unplaced], 'session_setup');
    expect(markup).toContain('Which one are you?');
    expect(markup).toContain('Due Dec 15');
    expect(markup.indexOf(CHANGE)).toBeGreaterThan(-1);
    expect(markup.indexOf(CHANGE)).toBeLessThan(markup.indexOf('Which one are you?'));
  });

  it('gives a practice session neither the line nor the button', () => {
    const markup = collection([finished('practice_own', { dueDate: null })], 'practice_own');
    expect(markup).not.toContain(ADD);
    expect(markup).not.toContain(CHANGE);
  });

  it('shows a joined member the date after "Shared by", read-only', () => {
    const markup = collection([joined()], 'session_joined');
    const header = headerOf(markup);
    expect(header).toContain('Shared by Ana');
    expect(header).toContain('Due Dec 15');
    expect(header.indexOf('Shared by')).toBeLessThan(header.indexOf('Due Dec 15'));
    expect(markup).not.toContain(CHANGE);
    expect(markup).not.toContain(ADD);
  });

  it('turns red for a joined member while a line of theirs is unpaid', () => {
    vi.setSystemTime(new Date(2026, 11, 16, 12));
    expect(headerOf(collection([joined()], 'session_joined'))).toContain('Overdue since Dec 15');
  });
});

describe('the due date in History detail', () => {
  beforeEach(() => onDec(1));
  afterEach(() => vi.useRealTimers());

  it('reads "Finished … · Due … · names" with the local Finished day', () => {
    // Only the due part is in a span of its own, which carries the red class once overdue.
    const text = detail(finished('session_own')).replace(/<\/?span>/g, '');
    expect(text).toContain(
      'Finished November 2, 2026 · Due December 15, 2026 · Ana, Ben and Carla',
    );
  });

  it('wraps only the overdue part in the red class', () => {
    vi.setSystemTime(new Date(2026, 11, 16, 12));
    const markup = detail(finished('session_own'));
    expect(markup).toMatch(
      /<span class="[^"]*_overdue_[^"]*">Overdue since December 15, 2026<\/span>/,
    );
    expect(markup).toContain('Finished November 2, 2026 · <span');
  });

  it('is as before, apart from the local day, with no date', () => {
    const markup = detail(finished('session_own', { dueDate: null }));
    expect(markup).toContain('Finished November 2, 2026 · Ana, Ben and Carla');
    expect(markup).not.toContain('Due');
    expect(markup).toContain(ADD);
  });

  it('gives the organizer the button on its own row after the line', () => {
    const markup = detail(finished('session_own'));
    expect(markup).toContain(CHANGE);
    expect(markup.indexOf(CHANGE)).toBeGreaterThan(markup.indexOf('Ana, Ben and Carla</p>'));
  });

  it('stays neutral and has no button once everything is paid (Q2)', () => {
    vi.setSystemTime(new Date(2026, 11, 16, 12));
    const markup = detail(finished('session_own', { payments: [pay('Ben'), pay('Carla')] }));
    expect(markup).toContain('Due December 15, 2026');
    expect(markup).not.toContain('Overdue');
    expect(markup).not.toContain(CHANGE);
    expect(markup).not.toContain(ADD);
  });

  it('shows a joined member the date and no button, and keeps "Shared by … · You joined as"', () => {
    const markup = detail(joined());
    expect(markup).toContain('Due December 15, 2026');
    expect(markup).toContain('Shared by Ana · You joined as Ben');
    expect(markup).not.toContain(CHANGE);
    expect(markup).not.toContain(ADD);
  });
});

describe('the styles', () => {
  /** Splits the CSS into what is inside a 640px query and what is not (other queries stay outside). */
  const split = (css: string) => {
    let phone = '';
    let rest = '';
    let depth = 0;
    let inPhone = false;
    for (const line of css.split('\n')) {
      if (line.startsWith('@media (max-width: 640px)')) inPhone = true;
      if (inPhone) phone += `${line}\n`;
      else rest += `${line}\n`;
      depth += (line.match(/{/g) ?? []).length - (line.match(/}/g) ?? []).length;
      if (inPhone && depth === 0) inPhone = false;
    }
    return { phone, rest };
  };
  const topLevel = (css: string) => split(css).rest;

  it('keeps every phone rule of the new components inside the 640px query', () => {
    for (const path of ['./DueDatePicker.module.css', './DueDateDialog.module.css']) {
      const css = source(path);
      expect(css, path).toContain('@media (max-width: 640px)');
      expect(topLevel(css), path).not.toContain('flex-basis');
    }
    expect(topLevel(source('./DueDatePicker.module.css'))).not.toContain('.chips > button');
    expect(topLevel(source('./DueDateDialog.module.css'))).not.toContain('flex-wrap: wrap');
  });

  it('adds no phone rule to the card or to History detail', () => {
    const card = source('./CollectionCard.module.css');
    expect(split(card).phone).not.toMatch(/\.(due|overdue)\b/);
    expect(split(source('../../pages/HistoryDetailPage.module.css')).phone).not.toContain(
      '.overdue',
    );
    expect(topLevel(card)).toContain('.due {');
    expect(topLevel(card)).toContain('.overdue {');
    expect(topLevel(source('../../pages/HistoryDetailPage.module.css'))).toContain('.overdue {');
  });
});
