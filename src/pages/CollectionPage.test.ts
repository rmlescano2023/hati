import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CollectionPage } from './CollectionPage';
import { collectionScenes } from '../components/onboarding/guides/collectionScenes';
import { PracticeProfileProvider } from '../context/ProfileContext';
import { PracticeSessionsProvider } from '../context/SessionsStoreContext';
import type { Session } from '../types';

const noop = () => {};
const K1 = collectionScenes(new Date(2026, 10, 17, 9, 0)).K1;

const render = (
  sessions: Session[],
  onHelp?: () => void,
  onJoin?: () => void,
  openSessionId?: string,
) =>
  renderToStaticMarkup(
    createElement(PracticeSessionsProvider, {
      seed: sessions,
      children: createElement(PracticeProfileProvider, {
        children: createElement(CollectionPage, {
          canAsk: false,
          onHelp,
          onJoin,
          openSessionId,
          onOpenChange: noop,
        }),
      }),
    }),
  ).replace(/&#x27;/g, "'");

const count = (text: string, part: string) => text.split(part).length - 1;

describe('"Need help?" on Collection (AC-TG8.1)', () => {
  it("sits in the Summary heading's row, before the strip, named for the guide", () => {
    const markup = render(K1.sessions, noop);
    expect(count(markup, 'aria-label="Need help? See how to track payments"')).toBe(1);
    expect(count(markup, 'id="collection-help"')).toBe(1);
    const summary = markup.indexOf('Summary');
    const help = markup.indexOf('id="collection-help"');
    expect(summary).toBeGreaterThan(-1);
    expect(help).toBeGreaterThan(summary);
    expect(help).toBeLessThan(markup.indexOf('Owed to you'));
    expect(markup.indexOf('Need help?', help)).toBeLessThan(markup.indexOf('<svg', help));
  });

  it('is left out of the empty state, with or without + New Collection', () => {
    for (const markup of [render([], noop, noop), render([], noop)]) {
      expect(markup).toContain('Nothing to collect yet');
      expect(markup).not.toContain('collection-help');
      expect(markup).not.toContain('Need help?');
      expect(markup).not.toContain('_helpRow_');
    }
  });

  it('is left out of "All settled" too', () => {
    // Ana paid 300 for Ana, Ben and Carla, and Ben and Carla have each paid her 100.00.
    const pay = (debtor: string) => ({
      id: `pay_${debtor}`,
      debtor,
      creditor: 'Ana',
      amountCents: 10000,
      createdAt: '2026-11-03T00:00:00.000Z',
    });
    const paid: Session = {
      id: 'session_paid',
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
      payments: [pay('Ben'), pay('Carla')],
    };
    const markup = render([paid], noop);
    expect(markup).toContain('All settled');
    expect(markup).not.toContain('collection-help');
    expect(markup).not.toContain('_helpRow_');
  });

  it('is absent without onHelp, as inside a practice or during the tour', () => {
    expect(render(K1.sessions)).not.toContain('collection-help');
    expect(render([])).not.toContain('collection-help');
  });
});

describe('New Collection on Collection', () => {
  const buttonAt = (markup: string) => {
    const at = markup.indexOf('+ New Collection');
    return markup.slice(markup.lastIndexOf('<button', at), at);
  };

  it('has the empty-state copy, and a New Collection button only when onJoin is given', () => {
    const empty = render([], noop, noop);
    expect(empty).toContain(
      'Finish a session, or join one you were invited to, and it will show up here.',
    );
    expect(count(empty, '+ New Collection')).toBe(1);
    expect(empty.indexOf('+ New Collection')).toBeGreaterThan(
      empty.indexOf('Nothing to collect yet'),
    );
    const button = buttonAt(empty);
    expect(button).toContain('id="collection-join"');
    expect(button).not.toContain('data-tour');
    expect(render([], noop)).not.toContain('New Collection');
  });

  it('is in no other state, and in no practice screen, which passes no onJoin', () => {
    expect(render(K1.sessions, noop, noop)).not.toContain('New Collection');
    expect(render(K1.sessions, noop)).not.toContain('New Collection');
  });
});

describe('the open card is controlled by the page`s parent', () => {
  it('opens no card unless one is given', () => {
    expect(count(render(K1.sessions, noop), 'aria-expanded="true"')).toBe(0);
  });

  it('opens exactly the card it is given, and no other', () => {
    const k2 = collectionScenes(new Date(2026, 10, 17, 9, 0)).K2;
    const markup = render(k2.sessions, noop, undefined, k2.openSessionId);
    expect(count(markup, 'aria-expanded="true"')).toBe(1);
  });
});
