import { createElement, type ReactNode } from 'react';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DueDatePicker } from './DueDatePicker';
import { CollectionPage } from '../../pages/CollectionPage';
import { HistoryDetailPage } from '../../pages/HistoryDetailPage';
import { PracticeProfileProvider } from '../../context/ProfileContext';
import { PracticeSessionsProvider } from '../../context/SessionsStoreContext';
import type { Session } from '../../types';

/**
 * The due date on the picker, the Collection card and History detail, rendered through the practice providers so no request is ever sent. The practice profile is "Ana", so an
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
  wrap(
    sessions,
    createElement(CollectionPage, { canAsk: false, openSessionId, onOpenChange: () => {} }),
  );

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
const EDIT_CONTROLS = [ADD, CHANGE, 'data-due-date-edit'];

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
        label: 'Payment due (optional)',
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

describe('the due text on a Collection card', () => {
  beforeEach(() => onDec(1));
  afterEach(() => vi.useRealTimers());

  const noEdit = (markup: string) => {
    for (const control of EDIT_CONTROLS) expect(markup).not.toContain(control);
  };

  it('puts "Finished", a hidden bar and the "Due" text in that order inside the header button', () => {
    const header = headerOf(collection([finished('session_own')]));
    expect(header).toMatch(
      /Finished November 2, 2026<\/span><span[^>]*><span aria-hidden="true"[^>]*>\|<\/span><span class="_due_[^"]*">Due December 15, 2026<\/span>/,
    );
    expect(header).not.toContain('Overdue');
  });

  it('turns red as "Overdue since December 15, 2026" the day after, while something is unpaid', () => {
    vi.setSystemTime(new Date(2026, 11, 16, 12));
    const header = headerOf(collection([finished('session_own')]));
    expect(header).toMatch(
      /class="[^"]*_due_[^"]*_overdue_[^"]*"[^>]*>Overdue since December 15, 2026</,
    );
  });

  it('is not red on the due day itself', () => {
    vi.setSystemTime(new Date(2026, 11, 15, 12));
    const header = headerOf(collection([finished('session_own')]));
    expect(header).toContain('Due December 15, 2026');
    expect(header).not.toMatch(/_overdue_/);
  });

  it('shows no bar and no due text without a date', () => {
    const header = headerOf(collection([finished('session_own', { dueDate: null })]));
    expect(header).toContain('Finished November 2, 2026');
    expect(header).not.toContain('|');
    expect(header).not.toContain('_dueSep_');
    expect(header).not.toContain('Due ');
    expect(header).not.toContain('Overdue');
  });

  it('puts the date before "Shared by" on a joined card, read-only', () => {
    const markup = collection([joined()], 'session_joined');
    const header = headerOf(markup);
    expect(header).toContain('Due December 15, 2026');
    expect(header).toContain('Shared by Ana');
    expect(header.indexOf('Due December 15, 2026')).toBeLessThan(header.indexOf('Shared by'));
    noEdit(markup);
  });

  it('turns red for a joined member while a line of theirs is unpaid', () => {
    vi.setSystemTime(new Date(2026, 11, 16, 12));
    expect(headerOf(collection([joined()], 'session_joined'))).toContain(
      'Overdue since December 15, 2026',
    );
  });

  const unplaced = () =>
    finished('session_setup', {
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

  it('shows the same line on a Needs setup card', () => {
    const header = headerOf(collection([unplaced()], 'session_setup'));
    expect(header).toContain('Finished November 2, 2026');
    expect(header).toContain('Due December 15, 2026');
  });

  it('gives a practice session no line and no date control', () => {
    const markup = collection([finished('practice_own', { dueDate: null })], 'practice_own');
    expect(markup).not.toContain('Due ');
    noEdit(markup);
  });

  describe('has no way to change the date', () => {
    it('on the open organizer card, with a date or without one', () => {
      noEdit(collection([finished('session_own')], 'session_own'));
      noEdit(collection([finished('session_own', { dueDate: null })], 'session_own'));
    });

    it('on an open Needs setup card', () => {
      noEdit(collection([unplaced()], 'session_setup'));
    });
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
    expect(markup).not.toContain(ADD);
  });

  it('offers the organizer no way to change it', () => {
    const markup = detail(finished('session_own'));
    expect(markup).toContain('Due December 15, 2026');
    for (const control of EDIT_CONTROLS) expect(markup).not.toContain(control);
  });

  it('stays neutral once everything is paid (Q2)', () => {
    vi.setSystemTime(new Date(2026, 11, 16, 12));
    const markup = detail(finished('session_own', { payments: [pay('Ben'), pay('Carla')] }));
    expect(markup).toContain('Due December 15, 2026');
    expect(markup).not.toContain('Overdue');
    expect(markup).not.toContain(CHANGE);
    expect(markup).not.toContain(ADD);
  });

  it('shows a joined member the date, and keeps "Shared by … · You joined as"', () => {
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

  it('keeps every phone rule of the picker inside the 640px query', () => {
    const css = source('./DueDatePicker.module.css');
    expect(css).toContain('@media (max-width: 640px)');
    expect(topLevel(css)).not.toContain('flex-basis');
    expect(topLevel(css)).not.toContain('.chips > button');
  });

  it('has no edit dialog left', () => {
    expect(existsSync(resolve(__dirname, './DueDateDialog.tsx'))).toBe(false);
    expect(existsSync(resolve(__dirname, './DueDateDialog.module.css'))).toBe(false);
  });

  it('wraps the card line with no phone rule, so a desktop card where it fits is one line', () => {
    const card = source('./CollectionCard.module.css');
    expect(split(card).phone).not.toMatch(/\.(dates|datesRow|due|dueSep|overdue)\b/);
    const top = topLevel(card);
    expect(top).toMatch(/\.dates \{[^}]*overflow: hidden/);
    expect(top).toMatch(/\.datesRow \{[^}]*flex-wrap: wrap[^}]*margin-left: -16px/);
    expect(top).toContain('.due {');
    expect(top).toContain('.overdue {');
  });

  it('highlights the due date as text only, with no pill', () => {
    const top = topLevel(source('./CollectionCard.module.css'));
    const rule = (name: string) =>
      top.slice(top.indexOf(`${name} {`), top.indexOf('}', top.indexOf(`${name} {`)));
    expect(rule('.due')).toContain('color: var(--warn-text)');
    expect(rule('.due')).toContain('font-weight: 700');
    expect(rule('.overdue')).toContain('color: var(--danger-text)');
    for (const name of ['.due', '.overdue']) {
      for (const property of ['background', 'border', 'padding']) {
        expect(rule(name), `${name} ${property}`).not.toContain(property);
      }
    }
  });

  it('keeps History detail free of phone rules for the overdue part', () => {
    const css = source('../../pages/HistoryDetailPage.module.css');
    expect(split(css).phone).not.toContain('.overdue');
    expect(topLevel(css)).toContain('.overdue {');
  });
});
