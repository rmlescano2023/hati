import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  entryFor,
  parsePath,
  readEntry,
  samePlace,
  screenId,
  screenToPath,
  storedScreen,
  type RealScreen,
} from './route';

const ID = 'session_3f9a0c1b2d4e';

describe('screenToPath', () => {
  it('writes a clean path for each screen', () => {
    expect(screenToPath({ kind: 'home' })).toBe('/');
    expect(screenToPath({ kind: 'collection' })).toBe('/collection');
    expect(screenToPath({ kind: 'collection', openSessionId: ID })).toBe(`/collection/${ID}`);
    expect(screenToPath({ kind: 'history' })).toBe('/history');
    expect(screenToPath({ kind: 'historyDetail', sessionId: ID, back: 'collection' })).toBe(
      `/history/${ID}`,
    );
    expect(screenToPath({ kind: 'session', sessionId: ID, tab: 'breakdown' })).toBe(
      `/session/${ID}/breakdown`,
    );
  });

  it('encodes an id so a slash or a percent sign stays inside its segment', () => {
    expect(screenToPath({ kind: 'collection', openSessionId: 'a/b%c' })).toBe(
      '/collection/a%2Fb%25c',
    );
  });

  it('leaves out the transient fields', () => {
    expect(
      screenToPath({ kind: 'collection', openSessionId: ID, arrival: 'finish', restored: true }),
    ).toBe(`/collection/${ID}`);
  });
});

describe('parsePath', () => {
  it('reads every screen back', () => {
    expect(parsePath('/')).toEqual({ kind: 'home' });
    expect(parsePath('/collection')).toEqual({ kind: 'collection' });
    expect(parsePath(`/collection/${ID}`)).toEqual({ kind: 'collection', openSessionId: ID });
    expect(parsePath('/history')).toEqual({ kind: 'history' });
    expect(parsePath(`/history/${ID}`)).toEqual({
      kind: 'historyDetail',
      sessionId: ID,
      back: 'history',
    });
    expect(parsePath(`/session/${ID}/breakdown`)).toEqual({
      kind: 'session',
      sessionId: ID,
      tab: 'breakdown',
    });
  });

  it('drops one trailing slash', () => {
    expect(parsePath('/history/')).toEqual({ kind: 'history' });
    expect(parsePath(`/session/${ID}/`)).toEqual({
      kind: 'session',
      sessionId: ID,
      tab: 'expenses',
    });
  });

  it('opens Expenses when the tab is missing or unknown', () => {
    const expenses: RealScreen = { kind: 'session', sessionId: ID, tab: 'expenses' };
    expect(parsePath(`/session/${ID}`)).toEqual(expenses);
    expect(parsePath(`/session/${ID}/foo`)).toEqual(expenses);
  });

  it.each([
    '/session',
    `/collection/${ID}/extra`,
    '/index.html',
    '/foo',
    '/Collection',
    '/collection/practice_beach',
    '/session//expenses',
    '/collection/%E0%A4%A',
    `/collection/${'a'.repeat(201)}`,
    `/session/${ID}/expenses/extra`,
  ])('has no screen for %s', (path) => {
    expect(parsePath(path)).toBeNull();
  });

  it('accepts any id the server could have stored', () => {
    for (const id of [ID, 'session_l2k3j4abc123x', 'Ab-9_z', 'a'.repeat(200)]) {
      expect(parsePath(`/collection/${id}`)).toEqual({ kind: 'collection', openSessionId: id });
    }
  });

  it('reads an encoded id', () => {
    expect(parsePath('/history/a%2Fb')).toEqual({
      kind: 'historyDetail',
      sessionId: 'a/b',
      back: 'history',
    });
  });

  it('round-trips every screen', () => {
    const screens: RealScreen[] = [
      { kind: 'home' },
      { kind: 'collection' },
      { kind: 'collection', openSessionId: ID },
      { kind: 'history' },
      { kind: 'historyDetail', sessionId: ID, back: 'history' },
      { kind: 'session', sessionId: ID, tab: 'summary' },
      { kind: 'collection', openSessionId: 'a/b%c' },
    ];
    for (const s of screens) expect(parsePath(screenToPath(s))).toEqual(s);
  });
});

describe('storedScreen and samePlace', () => {
  it('drops arrival, notice, previewSettled and restored', () => {
    expect(
      storedScreen({
        kind: 'collection',
        openSessionId: ID,
        arrival: 'finish',
        previewSettled: true,
        restored: true,
      }),
    ).toEqual({ kind: 'collection', openSessionId: ID });
    expect(
      storedScreen({
        kind: 'historyDetail',
        sessionId: ID,
        back: 'collection',
        notice: 'nothingToDo',
      }),
    ).toEqual({ kind: 'historyDetail', sessionId: ID, back: 'collection' });
  });

  it('keeps History detail`s back, which the path cannot hold', () => {
    expect(storedScreen({ kind: 'historyDetail', sessionId: ID, back: 'collection' })).toEqual({
      kind: 'historyDetail',
      sessionId: ID,
      back: 'collection',
    });
  });

  it('is the same place with and without an arrival, and a different one for another card', () => {
    expect(samePlace({ kind: 'collection' }, { kind: 'collection', arrival: 'open' })).toBe(true);
    expect(
      samePlace(
        { kind: 'collection', openSessionId: ID, arrival: 'join' },
        { kind: 'collection', openSessionId: ID, restored: true },
      ),
    ).toBe(true);
    expect(
      samePlace(
        { kind: 'collection', openSessionId: ID },
        { kind: 'collection', openSessionId: 'other' },
      ),
    ).toBe(false);
    expect(samePlace({ kind: 'collection', openSessionId: ID }, { kind: 'collection' })).toBe(
      false,
    );
    expect(
      samePlace(
        { kind: 'session', sessionId: ID, tab: 'expenses' },
        { kind: 'session', sessionId: ID, tab: 'summary' },
      ),
    ).toBe(false);
  });
});

describe('screenId', () => {
  it('is the session a screen names, or null', () => {
    expect(screenId({ kind: 'home' })).toBeNull();
    expect(screenId({ kind: 'collection' })).toBeNull();
    expect(screenId({ kind: 'collection', openSessionId: ID })).toBe(ID);
    expect(screenId({ kind: 'historyDetail', sessionId: ID, back: 'history' })).toBe(ID);
    expect(screenId({ kind: 'session', sessionId: ID, tab: 'summary' })).toBe(ID);
  });
});

describe('readEntry', () => {
  const screen: RealScreen = { kind: 'historyDetail', sessionId: ID, back: 'collection' };

  it('accepts an entry with and without an owner', () => {
    expect(readEntry(entryFor(screen, 3))).toEqual({ hati: 1, idx: 3, screen });
    expect(readEntry(entryFor({ kind: 'home' }, 4, 'tour'))).toEqual({
      hati: 1,
      idx: 4,
      screen: { kind: 'home' },
      owner: 'tour',
    });
    expect(readEntry({ hati: 1, idx: 0, screen: { kind: 'home' }, owner: 'guide' })?.owner).toBe(
      'guide',
    );
  });

  it('returns the screen without its transient fields', () => {
    const raw = {
      hati: 1,
      idx: 1,
      screen: { kind: 'collection', openSessionId: ID, arrival: 'finish' },
    };
    expect(readEntry(raw)?.screen).toEqual({ kind: 'collection', openSessionId: ID });
  });

  it.each([
    ['null', null],
    ['a string', 'x'],
    ['hati 2', { hati: 2, idx: 0, screen: { kind: 'home' } }],
    ['a fractional idx', { hati: 1, idx: 1.5, screen: { kind: 'home' } }],
    ['an unknown kind', { hati: 1, idx: 0, screen: { kind: 'settings' } }],
    [
      'a practice id',
      {
        hati: 1,
        idx: 0,
        screen: { kind: 'session', sessionId: 'practice_beach', tab: 'expenses' },
      },
    ],
    ['an unknown tab', { hati: 1, idx: 0, screen: { kind: 'session', sessionId: ID, tab: 'x' } }],
    [
      'a back of home',
      { hati: 1, idx: 0, screen: { kind: 'historyDetail', sessionId: ID, back: 'home' } },
    ],
    ['an unknown owner', { hati: 1, idx: 0, screen: { kind: 'home' }, owner: 'x' }],
    ['no screen', { hati: 1, idx: 0 }],
  ])('rejects %s', (_name, raw) => {
    expect(readEntry(raw)).toBeNull();
  });
});

describe('vercel.json', () => {
  // The served paths and `parsePath`'s sections are the same list, so they are checked together:
  // a new top-level section needs both (spec section 6).
  const config = JSON.parse(readFileSync(resolve(__dirname, '../../vercel.json'), 'utf8'));

  it('rewrites exactly the three sections to the app', () => {
    expect(config.rewrites).toEqual([
      { source: '/(collection|history|session)', destination: '/index.html' },
      { source: '/(collection|history|session)/(.*)', destination: '/index.html' },
    ]);
  });

  it('keeps the ignoreCommand', () => {
    expect(config.ignoreCommand).toBe(
      `bash -c '[[ ! "$VERCEL_GIT_COMMIT_REF" =~ ^(main|sit|qat|uat|stg|prod)$ ]]'`,
    );
  });
});
