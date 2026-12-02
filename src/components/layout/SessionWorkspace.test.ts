import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EDIT_ITEM_MESSAGE, SessionWorkspace } from './SessionWorkspace';
import { PracticeSessionsProvider } from '../../context/SessionsStoreContext';
import { PracticeProfileProvider } from '../../context/ProfileContext';
import type { SessionTabId } from './SessionTabs';
import type { StagedItem } from '../../lib/staging';
import type { Session } from '../../types';

describe('the "Edit item" prompt (bill-ux-polish-2 item 6)', () => {
  it('tells the user where Cancel leads', () => {
    expect(EDIT_ITEM_MESSAGE).toBe(
      'It opens on the Expenses tab with its date and Paid By. Breakdown keeps it as it is until you press Save Edits. Cancel brings you back to Breakdown.',
    );
  });
});

describe('the "Need help?" link (tab-guides AC-TG1.1, AC-TG1.2)', () => {
  const draft: Session = {
    id: 'practice_test',
    status: 'draft',
    createdAt: '2026-11-16T12:00:00.000Z',
    closedAt: null,
    members: ['Ana'],
    records: [],
    name: 'Beach trip',
    activityAt: null,
    me: null,
    finishedWithCollection: false,
    payments: [],
  };
  const noop = () => {};

  const render = (tab: SessionTabId, onHelp?: () => void, session: Session = draft) =>
    renderToStaticMarkup(
      createElement(PracticeSessionsProvider, {
        seed: [session],
        children: createElement(PracticeProfileProvider, {
          children: createElement(SessionWorkspace, {
            sessionId: session.id,
            paidByPicks: new Map(),
            tab,
            onTabChange: noop,
            onBack: noop,
            onClosed: noop,
            onHelp,
          }),
        }),
      }),
    );

  it('shows on Expenses when a guide can start, named for the tab', () => {
    const markup = render('expenses', noop);
    expect(markup).toContain('aria-label="Need help? See how to log expenses"');
    expect(markup).toContain('id="workspace-help"');
  });

  it('puts the text before the icon, under the date, inside the title stack', () => {
    const markup = render('expenses', noop);
    const date = markup.indexOf('Started');
    const help = markup.indexOf('id="workspace-help"');
    expect(date).toBeGreaterThan(-1);
    expect(help).toBeGreaterThan(date);
    expect(markup.indexOf('Need help?', help)).toBeLessThan(markup.indexOf('<svg', help));
  });

  it('is absent on Expenses without onHelp', () => {
    const markup = render('expenses');
    expect(markup).not.toContain('Need help?');
    expect(markup).not.toContain('workspace-help');
  });

  it('is absent on Breakdown even with onHelp', () => {
    const markup = render('breakdown', noop);
    expect(markup).not.toContain('Need help?');
    expect(markup).not.toContain('workspace-help');
  });

  it('keeps its line on Breakdown and Summary as an empty, hidden spacer, so the tabs do not move', () => {
    for (const tab of ['breakdown', 'summary'] as const) {
      const markup = render(tab, noop);
      const spacer =
        markup.match(/<span class="[^"]*helpSpacer[^"]*"[^>]*>[^<]*<\/span>/)?.[0] ?? '';
      expect(spacer).toContain('aria-hidden="true"');
      expect(spacer).toContain('help');
      expect(spacer).not.toContain('id=');
      expect(spacer).not.toContain('data-tour');
      expect(spacer).not.toContain('tabindex');
      expect(spacer.replace(/<[^>]+>/g, '').trim()).toBe('');
      expect(markup).not.toContain('<button type="button" id="workspace-help"');
    }
  });

  it('shows no spacer on Expenses, where the link is, or when no guide can start', () => {
    expect(render('expenses', noop)).not.toContain('helpSpacer');
    for (const tab of ['expenses', 'breakdown', 'summary'] as const) {
      expect(render(tab)).not.toContain('helpSpacer');
    }
  });
});

describe('the rename pencil (tab-guides PR 2)', () => {
  const draft: Session = {
    id: 'practice_test',
    status: 'draft',
    createdAt: '2026-11-16T12:00:00.000Z',
    closedAt: null,
    members: ['Ana'],
    records: [],
    name: 'Beach trip',
    activityAt: null,
    me: null,
    finishedWithCollection: false,
    payments: [],
  };
  const noop = () => {};

  const render = (practice?: Record<string, never>) =>
    renderToStaticMarkup(
      createElement(PracticeSessionsProvider, {
        seed: [draft],
        children: createElement(PracticeProfileProvider, {
          children: createElement(SessionWorkspace, {
            sessionId: draft.id,
            paidByPicks: new Map(),
            tab: 'expenses',
            onTabChange: noop,
            onBack: noop,
            onClosed: noop,
            practice,
          }),
        }),
      }),
    );

  it('shows on a real draft', () => {
    expect(render()).toContain('aria-label="Rename session"');
  });

  it('is gone in practice, which is never saved', () => {
    expect(render({})).not.toContain('aria-label="Rename session"');
  });
});

describe('the empty state in Group Members', () => {
  const empty: Session = {
    id: 'practice_empty',
    status: 'draft',
    createdAt: '2026-11-16T12:00:00.000Z',
    closedAt: null,
    members: [],
    records: [],
    name: null,
    activityAt: null,
    me: null,
    finishedWithCollection: false,
    payments: [],
  };
  const noop = () => {};

  const render = (session: Session, onHelp?: () => void) =>
    renderToStaticMarkup(
      createElement(PracticeSessionsProvider, {
        seed: [session],
        children: createElement(PracticeProfileProvider, {
          children: createElement(SessionWorkspace, {
            sessionId: session.id,
            paidByPicks: new Map(),
            tab: 'expenses',
            onTabChange: noop,
            onBack: noop,
            onClosed: noop,
            onHelp,
          }),
        }),
      }),
    );

  it('says only that there are no members, and leaves the guide to "Need help?" in the header', () => {
    const markup = render(empty, noop);
    expect(markup).toContain('No members yet.');
    expect(markup).not.toContain('Add some above');
    expect(markup).not.toContain('New to Hati?');
    expect(markup).not.toContain('See how to log expenses.');
    expect(markup).toContain('id="workspace-help"');
  });

  it('says the same with no guide to start, as during the first-run tour', () => {
    const markup = render(empty);
    expect(markup).toContain('No members yet.');
    expect(markup).not.toContain('New to Hati?');
  });

  it('shows the members instead once the session has some', () => {
    const markup = render({ ...empty, members: ['Ana'] }, noop);
    expect(markup).not.toContain('No members yet.');
    expect(markup).toContain('aria-label="Remove Ana"');
  });
});

describe('Save to Breakdown while nothing is staged', () => {
  const session: Session = {
    id: 'practice_save',
    status: 'draft',
    createdAt: '2026-11-16T12:00:00.000Z',
    closedAt: null,
    members: ['Ana', 'Ben'],
    records: [],
    name: null,
    activityAt: null,
    me: null,
    finishedWithCollection: false,
    payments: [],
  };
  const taxi: StagedItem = {
    item: { id: 'taxi', mode: 'equal', name: 'Taxi', totalPrice: 100, owners: ['Ana', 'Ben'] },
    date: '2026-11-16',
    payorMode: 'single',
    payors: [{ member: 'Ana', amount: 100 }],
  };
  const noop = () => {};

  const render = (initialStaged: StagedItem[]) =>
    renderToStaticMarkup(
      createElement(PracticeSessionsProvider, {
        seed: [session],
        children: createElement(PracticeProfileProvider, {
          children: createElement(SessionWorkspace, {
            sessionId: session.id,
            paidByPicks: new Map(),
            tab: 'expenses',
            onTabChange: noop,
            onBack: noop,
            onClosed: noop,
            practice: { initialStaged },
          }),
        }),
      }),
    );

  /** The Save to Breakdown button's opening tag. */
  const saveButton = (markup: string) =>
    markup.match(/<button[^>]*data-tour="save-to-breakdown"[^>]*>/)?.[0] ?? '';

  it('is disabled with an empty list, and says nothing about a missing item', () => {
    const markup = render([]);
    expect(saveButton(markup)).toContain('disabled=""');
    expect(markup).not.toContain('Add an item first.');
  });

  it('is enabled as soon as an item is staged', () => {
    const button = saveButton(render([taxi]));
    expect(button).toContain('data-tour="save-to-breakdown"');
    expect(button).not.toContain('disabled');
  });
});
