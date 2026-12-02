import { describe, expect, it } from 'vitest';
import {
  decidePop,
  fixScreen,
  isStale,
  failedCreateBy,
  releaseBy,
  type PopInput,
  type StatusOf,
} from './historyNav';
import { entryFor, screenToPath, type RealScreen } from './route';

const A = 'session_aaaaaaaaaaaa';
const statusOf: StatusOf = (id) => (id === A ? 'draft' : id === 'closed1' ? 'closed' : undefined);
const CLOSED = 'closed1';
const GONE = 'gone1';

const home: RealScreen = { kind: 'home' };
const tab = (
  sessionId: string,
  t: 'expenses' | 'breakdown' | 'summary' = 'expenses',
): RealScreen => ({
  kind: 'session',
  sessionId,
  tab: t,
});

describe('fixScreen', () => {
  it('leaves a draft session`s tab, a missing session`s tab and anything else alone', () => {
    const draftTab = tab(A, 'breakdown');
    expect(fixScreen(draftTab, statusOf, 'load')).toBe(draftTab);
    const missing = tab(GONE);
    expect(fixScreen(missing, statusOf, 'load')).toBe(missing);
    for (const s of [home, { kind: 'collection' }, { kind: 'history' }] as RealScreen[]) {
      expect(fixScreen(s, statusOf, 'load')).toBe(s);
      expect(fixScreen(s, statusOf, 'pop')).toBe(s);
    }
  });

  it('sends a finished session`s tab to its Collection card', () => {
    for (const how of ['load', 'pop'] as const) {
      expect(fixScreen(tab(CLOSED, 'summary'), statusOf, how)).toEqual({
        kind: 'collection',
        openSessionId: CLOSED,
        arrival: 'open',
      });
    }
  });

  it('sends a draft`s detail to its Expenses tab, and leaves the others', () => {
    const draft: RealScreen = { kind: 'historyDetail', sessionId: A, back: 'history' };
    expect(fixScreen(draft, statusOf, 'load')).toEqual(tab(A));
    const closed: RealScreen = { kind: 'historyDetail', sessionId: CLOSED, back: 'history' };
    expect(fixScreen(closed, statusOf, 'load')).toBe(closed);
    const gone: RealScreen = { kind: 'historyDetail', sessionId: GONE, back: 'collection' };
    expect(fixScreen(gone, statusOf, 'pop')).toBe(gone);
  });

  it('handles an open card by the status of its session', () => {
    expect(fixScreen({ kind: 'collection', openSessionId: A }, statusOf, 'pop')).toEqual(tab(A));
    expect(fixScreen({ kind: 'collection', openSessionId: A }, statusOf, 'load')).toEqual(tab(A));
    expect(fixScreen({ kind: 'collection', openSessionId: CLOSED }, statusOf, 'load')).toEqual({
      kind: 'collection',
      openSessionId: CLOSED,
      arrival: 'open',
    });
    const closed: RealScreen = { kind: 'collection', openSessionId: CLOSED };
    expect(fixScreen(closed, statusOf, 'pop')).toBe(closed);
    for (const how of ['load', 'pop'] as const) {
      expect(fixScreen({ kind: 'collection', openSessionId: GONE }, statusOf, how)).toEqual({
        kind: 'collection',
        restored: true,
      });
    }
  });
});

describe('isStale', () => {
  const entry = (screen: RealScreen) => entryFor(screen, 2);
  it('is stale when a finished or missing session`s tab is asked for', () => {
    expect(isStale(entry(tab(CLOSED)), statusOf)).toBe(true);
    expect(isStale(entry(tab(GONE)), statusOf)).toBe(true);
    expect(isStale(entry(tab(A)), statusOf)).toBe(false);
  });
  it('is stale when a detail or a card names a session that is gone', () => {
    expect(
      isStale(entry({ kind: 'historyDetail', sessionId: GONE, back: 'history' }), statusOf),
    ).toBe(true);
    expect(isStale(entry({ kind: 'collection', openSessionId: GONE }), statusOf)).toBe(true);
    expect(
      isStale(entry({ kind: 'historyDetail', sessionId: CLOSED, back: 'history' }), statusOf),
    ).toBe(false);
    expect(isStale(entry({ kind: 'collection', openSessionId: CLOSED }), statusOf)).toBe(false);
  });
  it('is not stale for Collection, History or Home', () => {
    for (const s of [home, { kind: 'collection' }, { kind: 'history' }] as RealScreen[]) {
      expect(isStale(entry(s), statusOf)).toBe(false);
    }
  });
  it('is stale for an entry a tutorial has used up', () => {
    expect(isStale(entryFor(home, 3, 'tour'), statusOf)).toBe(true);
    expect(isStale(entryFor(tab(A), 3, 'guide'), statusOf)).toBe(true);
  });
});

describe('releaseBy', () => {
  it('goes back when the tutorial ended where it started, and replaces otherwise', () => {
    expect(releaseBy('/', home)).toBe('back');
    expect(releaseBy('/collection', { kind: 'collection' })).toBe('back');
    expect(releaseBy('/collection', home)).toBe('replace');
    expect(releaseBy(`/session/${A}/expenses`, home)).toBe('replace');
  });
});

describe('decidePop', () => {
  const base: PopInput = {
    entry: null,
    path: '/',
    cur: 3,
    top: 3,
    expecting: null,
    leaveOpen: false,
    unsaved: false,
    dialogOpen: false,
    owned: null,
    shown: home,
    loaded: true,
    statusOf,
  };
  const at = (idx: number, screen: RealScreen, owner?: 'tour' | 'guide') =>
    entryFor(screen, idx, owner);
  const pop = (over: Partial<PopInput>) => decidePop({ ...base, ...over });

  it('knows a traversal the app started has landed', () => {
    expect(pop({ entry: at(2, home), expecting: 2 })).toEqual({ type: 'arrived' });
  });

  it('does nothing on the entry already shown', () => {
    expect(pop({ entry: at(3, home) })).toEqual({ type: 'none' });
  });

  it('undoes a move while "Leave without saving?" is open, by the exact distance', () => {
    expect(pop({ entry: at(2, home), leaveOpen: true })).toEqual({ type: 'undo', delta: 1 });
    expect(pop({ entry: at(0, home), leaveOpen: true })).toEqual({ type: 'undo', delta: 3 });
    expect(pop({ entry: at(5, home), leaveOpen: true })).toEqual({ type: 'undo', delta: -2 });
  });

  describe('a running tour or guide', () => {
    it('is ended, and accepted when the entry landed on is the end screen', () => {
      expect(pop({ entry: at(2, home), owned: { idx: 3, endPath: '/' } })).toEqual({
        type: 'endTutorial',
        landed: 2,
        accept: true,
      });
    });
    it('is ended without accepting any other screen', () => {
      expect(
        pop({ entry: at(2, { kind: 'collection' }), owned: { idx: 3, endPath: '/' } }),
      ).toEqual({
        type: 'endTutorial',
        landed: 2,
        accept: false,
      });
    });
    it('accepts a guide landing on its origin', () => {
      const origin = tab(A);
      expect(
        pop({ entry: at(2, origin), owned: { idx: 3, endPath: screenToPath(origin) } }),
      ).toMatchObject({ type: 'endTutorial', accept: true });
    });
  });

  describe('unsaved work on Expenses', () => {
    const unsaved = { unsaved: true, shown: tab(A) };
    it('asks when Back leaves the screen', () => {
      expect(pop({ ...unsaved, entry: at(2, home) })).toEqual({
        type: 'ask',
        delta: 1,
        target: -1,
      });
    });
    it('asks when Forward leaves the screen', () => {
      expect(pop({ ...unsaved, cur: 2, top: 3, entry: at(3, home) })).toEqual({
        type: 'ask',
        delta: -1,
        target: 1,
      });
    });
    it('asks with the whole distance for a jump of three', () => {
      expect(pop({ ...unsaved, entry: at(0, home) })).toEqual({
        type: 'ask',
        delta: 3,
        target: -3,
      });
    });
    it('undoes without a second dialog when one is already open', () => {
      expect(pop({ ...unsaved, dialogOpen: true, entry: at(2, home) })).toEqual({
        type: 'undo',
        delta: 1,
      });
    });
    it('asks nothing when the entry is the same screen, which is skipped as a repeat', () => {
      // `unsaved` is false there by construction in App, but the path test is the rule's own.
      expect(pop({ ...unsaved, entry: at(2, tab(A)), shown: tab(A) })).toEqual({
        type: 'skip',
        landed: 2,
        step: -1,
      });
    });
  });

  describe('an entry Hati did not write', () => {
    it('shows the screen its path names, one below the current entry', () => {
      expect(pop({ path: '/history' })).toEqual({
        type: 'show',
        landed: 2,
        screen: { kind: 'history' },
        write: true,
      });
    });
    it('shows Home for a path that names no screen', () => {
      expect(pop({ path: '/nowhere' })).toMatchObject({ type: 'show', screen: home, write: true });
    });
    it('is fixed by the status of its session when loaded', () => {
      expect(pop({ path: `/history/${A}` })).toMatchObject({ screen: tab(A) });
    });
  });

  describe('a stale entry', () => {
    const finished = at(2, tab(CLOSED, 'summary'));
    it('is skipped going back', () => {
      expect(pop({ entry: finished })).toEqual({ type: 'skip', landed: 2, step: -1 });
    });
    it('is skipped going forward while there is something ahead', () => {
      expect(pop({ cur: 1, top: 3, entry: at(2, tab(CLOSED)) })).toEqual({
        type: 'skip',
        landed: 2,
        step: 1,
      });
    });
    it('is shown by the load rule at the end of the stack going forward', () => {
      expect(pop({ cur: 1, top: 2, entry: at(2, tab(CLOSED)) })).toEqual({
        type: 'show',
        landed: 2,
        screen: { kind: 'collection', openSessionId: CLOSED, arrival: 'open' },
        write: true,
      });
    });
    it('never sends the user out of Hati at the first entry', () => {
      expect(pop({ cur: 1, entry: at(0, tab(CLOSED)) })).toMatchObject({
        type: 'show',
        landed: 0,
        write: true,
        screen: { kind: 'collection', openSessionId: CLOSED, arrival: 'open' },
      });
    });
    it('is never shown as editable after Finish', () => {
      for (const t of ['expenses', 'breakdown', 'summary'] as const) {
        expect(pop({ entry: at(2, tab(CLOSED, t)) }).type).toBe('skip');
      }
    });
    it('is not skipped until the sessions have loaded', () => {
      expect(pop({ loaded: false, entry: finished })).toEqual({
        type: 'show',
        landed: 2,
        screen: tab(CLOSED, 'summary'),
        write: false,
      });
    });
    it('skips an entry a tutorial has used up when none is running', () => {
      expect(pop({ entry: at(2, home, 'tour') })).toEqual({ type: 'skip', landed: 2, step: -1 });
    });
  });

  describe('an entry that only repeats the screen on view', () => {
    const history: RealScreen = { kind: 'history' };
    it('is skipped going back while there is somewhere to go, as after skipping a deleted detail', () => {
      // History at 3, a deleted detail at 2 (skipped), History at 1: the same place again.
      expect(pop({ shown: history, entry: at(1, history) })).toEqual({
        type: 'skip',
        landed: 1,
        step: -1,
      });
    });
    it('is skipped past several in a row, Home to Home included', () => {
      expect(pop({ cur: 2, top: 3, shown: home, entry: at(1, home) })).toMatchObject({
        type: 'skip',
        step: -1,
      });
    });
    it('is shown at idx 0 going back, where Back is the way out of Hati', () => {
      expect(pop({ cur: 1, shown: home, entry: at(0, home) })).toEqual({
        type: 'show',
        landed: 0,
        screen: home,
        write: false,
      });
    });
    it('is skipped going forward while something is ahead', () => {
      expect(pop({ cur: 1, top: 3, shown: home, entry: at(2, home) })).toMatchObject({
        type: 'skip',
        step: 1,
      });
    });
    it('puts the browser back going forward at the end of the stack', () => {
      expect(pop({ cur: 2, top: 3, shown: home, entry: at(3, home) })).toEqual({
        type: 'undo',
        delta: -1,
      });
    });
    it('does that for a used-up tutorial entry left ahead, so Forward never lands on a copy', () => {
      expect(pop({ cur: 2, top: 3, shown: home, entry: at(3, home, 'tour') })).toEqual({
        type: 'undo',
        delta: -1,
      });
      expect(pop({ cur: 2, top: 3, shown: tab(A), entry: at(3, tab(A), 'guide') })).toEqual({
        type: 'undo',
        delta: -1,
      });
    });
    it('still shows a used-up entry that differs from the screen on view', () => {
      expect(
        pop({ cur: 2, top: 3, shown: { kind: 'history' }, entry: at(3, home, 'tour') }),
      ).toEqual({
        type: 'show',
        landed: 3,
        screen: home,
        write: true,
      });
    });
    it('leaves an entry that moves on alone', () => {
      expect(pop({ shown: { kind: 'history' }, entry: at(2, home) })).toMatchObject({
        type: 'show',
        screen: home,
      });
    });
    it('compares the screen, not transient fields', () => {
      const card: RealScreen = { kind: 'collection', openSessionId: CLOSED };
      expect(pop({ shown: { ...card, arrival: 'open' }, entry: at(2, card) })).toMatchObject({
        type: 'skip',
      });
    });
  });

  describe('an ordinary entry', () => {
    it('is shown as stored', () => {
      expect(pop({ entry: at(2, { kind: 'history' }) })).toEqual({
        type: 'show',
        landed: 2,
        screen: { kind: 'history' },
        write: false,
      });
    });
    it('is shown as Collection with no card opened by itself', () => {
      expect(pop({ entry: at(2, { kind: 'collection', openSessionId: CLOSED }) })).toEqual({
        type: 'show',
        landed: 2,
        screen: { kind: 'collection', openSessionId: CLOSED, restored: true },
        write: false,
      });
    });
    it('drops a card that is no longer there, and writes the correction', () => {
      // A missing card is stale, so with nothing to skip to it falls to the load rule.
      expect(pop({ cur: 1, entry: at(0, { kind: 'collection', openSessionId: GONE }) })).toEqual({
        type: 'show',
        landed: 0,
        screen: { kind: 'collection', restored: true },
        write: true,
      });
    });
    it('turns a draft`s detail into its Expenses tab and writes it', () => {
      expect(
        pop({ entry: at(2, { kind: 'historyDetail', sessionId: A, back: 'history' }) }),
      ).toEqual({ type: 'show', landed: 2, screen: tab(A), write: true });
    });
    it('turns a draft`s Collection card into its Expenses tab and writes it', () => {
      expect(pop({ entry: at(2, { kind: 'collection', openSessionId: A }) })).toEqual({
        type: 'show',
        landed: 2,
        screen: tab(A),
        write: true,
      });
    });
  });
});

describe('failedCreateBy', () => {
  it('goes back to the Home entry under a session created from Home, and replaces otherwise', () => {
    expect(failedCreateBy(home)).toBe('back');
    expect(failedCreateBy({ kind: 'collection' })).toBe('replace');
    expect(failedCreateBy({ kind: 'history' })).toBe('replace');
  });
});
