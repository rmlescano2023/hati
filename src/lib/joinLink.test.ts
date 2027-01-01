import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  JOIN_RAW_MAX,
  JOIN_STASH_KEY,
  JOIN_STASH_MS,
  clearJoin,
  inviteTokenFrom,
  inviteUrl,
  peekJoin,
  readJoinParam,
  stashJoin,
  tokenAfterParam,
  withoutJoinParam,
  type JoinStorage,
} from './joinLink';

const memoryStorage = (): JoinStorage & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
};

const throwingStorage: JoinStorage = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
  removeItem: () => {
    throw new Error('blocked');
  },
};

describe('readJoinParam', () => {
  it('reads the value, an empty value, and no parameter', () => {
    expect(readJoinParam('?join=abc')).toBe('abc');
    expect(readJoinParam('?join=')).toBe('');
    expect(readJoinParam('')).toBeNull();
    expect(readJoinParam('?other=1')).toBeNull();
  });

  it('cuts a long value', () => {
    expect(readJoinParam(`?join=${'a'.repeat(200)}`)).toHaveLength(JOIN_RAW_MAX);
    expect(JOIN_RAW_MAX).toBe(64);
  });
});

describe('withoutJoinParam', () => {
  it('keeps the other parameters and the hash', () => {
    expect(withoutJoinParam('https://x.app/?a=1&join=x#/sign-in')).toBe('/?a=1#/sign-in');
  });

  it('leaves a bare path when join was the only parameter', () => {
    expect(withoutJoinParam('https://x.app/?join=x')).toBe('/');
  });
});

describe('the stash', () => {
  const T0 = 1_000_000;

  it('is readable for under an hour and gone at an hour, without ever removing it', () => {
    const storage = memoryStorage();
    stashJoin(storage, 'tok', T0);
    expect(storage.data.has(JOIN_STASH_KEY)).toBe(true);
    expect(peekJoin(storage, T0 + JOIN_STASH_MS - 60_000)).toBe('tok');
    expect(peekJoin(storage, T0 + JOIN_STASH_MS)).toBeNull();
    expect(storage.data.has(JOIN_STASH_KEY)).toBe(true);
  });

  it('is removed by clearJoin', () => {
    const storage = memoryStorage();
    stashJoin(storage, 'tok', T0);
    clearJoin(storage, 'tok');
    expect(peekJoin(storage, T0)).toBeNull();
  });

  it("keeps a different link's stash", () => {
    const storage = memoryStorage();
    stashJoin(storage, 'other', T0);
    clearJoin(storage, 'tok');
    expect(peekJoin(storage, T0)).toBe('other');
  });

  it("removes this link's stash after the hour too", () => {
    const storage = memoryStorage();
    stashJoin(storage, 'tok', T0);
    clearJoin(storage, 'tok');
    expect(storage.data.has(JOIN_STASH_KEY)).toBe(false);
  });

  it('leaves an unreadable stash alone', () => {
    const storage = memoryStorage();
    storage.setItem(JOIN_STASH_KEY, 'not json');
    clearJoin(storage, 'tok');
    expect(storage.data.has(JOIN_STASH_KEY)).toBe(true);
  });

  it('treats an unreadable stash as none', () => {
    const storage = memoryStorage();
    storage.setItem(JOIN_STASH_KEY, 'not json');
    expect(peekJoin(storage, T0)).toBeNull();
    storage.setItem(JOIN_STASH_KEY, JSON.stringify({ raw: 5, at: T0 }));
    expect(peekJoin(storage, T0)).toBeNull();
  });

  it('never throws on a blocked or missing storage', () => {
    expect(() => stashJoin(throwingStorage, 'tok', T0)).not.toThrow();
    expect(peekJoin(throwingStorage, T0)).toBeNull();
    expect(() => clearJoin(throwingStorage, 'tok')).not.toThrow();
    expect(() => stashJoin(null, 'tok', T0)).not.toThrow();
    expect(peekJoin(null, T0)).toBeNull();
    expect(() => clearJoin(null, 'tok')).not.toThrow();
  });
});

describe('inviteUrl', () => {
  it('puts the token in a join parameter on the origin', () => {
    expect(inviteUrl('https://x.app', 'abc')).toBe('https://x.app/?join=abc');
  });
});

describe('main.tsx', () => {
  it('stashes the token and cleans the address bar before it renders', () => {
    const source = readFileSync(resolve(__dirname, '../main.tsx'), 'utf8');
    const stash = source.indexOf('stashJoin(');
    const strip = source.indexOf('replaceState(');
    const render = source.indexOf('createRoot(');
    expect(stash).toBeGreaterThan(-1);
    expect(strip).toBeGreaterThan(-1);
    expect(render).toBeGreaterThan(-1);
    expect(stash).toBeLessThan(render);
    expect(strip).toBeLessThan(render);
  });
});

describe('App.tsx and the join flow', () => {
  const source = readFileSync(resolve(__dirname, '../App.tsx'), 'utf8');
  const count = (text: string) => source.split(text).length - 1;

  it('starts without clearing the stash or waiting for the load', () => {
    const from = source.indexOf('if (join === null || join.started) return;');
    const to = source.indexOf('const closeJoin = (');
    expect(from).toBeGreaterThan(-1);
    expect(to).toBeGreaterThan(from);
    const start = source.slice(from, to);
    expect(start).not.toContain('clearJoin(');
    expect(start).not.toContain('sync.loaded');
  });

  it('clears the stash only when the flow ends', () => {
    expect(count('clearJoin(')).toBe(1);
    const from = source.indexOf('const closeJoin = (');
    const to = source.indexOf('const focusAfterJoin');
    expect(source.indexOf('clearJoin(')).toBeGreaterThan(from);
    expect(source.indexOf('clearJoin(')).toBeLessThan(to);
  });

  it("clears only a stashed flow's link", () => {
    expect(count('stashed: true')).toBe(1);
    // The paste dialog, a "Session sent to you" notification and Add friend's invite link all start
    // a flow with no stash.
    expect(count('stashed: false')).toBe(3);
  });

  it('draws one keyed flow in both the loading and the main return', () => {
    expect(count('<JoinFlow')).toBe(1);
    expect(count('key="join-flow"')).toBe(1);
    expect(count('{joinFlow}')).toBe(2);
    const loading = source.indexOf('Loading your sessions…');
    const first = source.indexOf('{joinFlow}');
    const mainReturn = source.lastIndexOf('return (');
    expect(first).toBeGreaterThan(loading);
    expect(first).toBeLessThan(mainReturn);
  });
});

describe('inviteTokenFrom', () => {
  const T = 'abcdefghijklmnopqrstuv';

  it('takes a bare token, with whitespace around it', () => {
    expect(inviteTokenFrom(T)).toBe(T);
    expect(inviteTokenFrom(`  ${T} \n`)).toBe(T);
  });

  it('reads the token out of a link, whatever its host or scheme', () => {
    expect(inviteTokenFrom(`https://hati-uat.vercel.app/?join=${T}`)).toBe(T);
    expect(inviteTokenFrom(`http://localhost:3000/?join=${T}`)).toBe(T);
    expect(inviteTokenFrom(`hati.app/?join=${T}`)).toBe(T);
  });

  it('finds a link inside a chat message and drops trailing punctuation', () => {
    expect(inviteTokenFrom(`Join here: https://hati.app/?join=${T}. Thanks!`)).toBe(T);
    expect(inviteTokenFrom(`(https://hati.app/?join=${T})`)).toBe(T);
    expect(inviteTokenFrom(`"https://hati.app/?join=${T}"`)).toBe(T);
    expect(inviteTokenFrom(`https://hati.app/?join=${T}\u201D`)).toBe(T);
  });

  it('stops at the next parameter or the hash, and finds join after another parameter', () => {
    expect(inviteTokenFrom(`https://hati.app/?join=${T}&x=1`)).toBe(T);
    expect(inviteTokenFrom(`https://hati.app/?join=${T}#x`)).toBe(T);
    expect(inviteTokenFrom(`https://hati.app/?x=1&join=${T}`)).toBe(T);
  });

  it('decodes a percent-encoded token and refuses a malformed escape', () => {
    expect(inviteTokenFrom(`https://hati.app/?join=abcdefghijklmnopqrst%75v`)).toBe(T);
    expect(inviteTokenFrom('https://hati.app/?join=abc%')).toBeNull();
  });

  it('uses the first join= only', () => {
    const other = 'ABCDEFGHIJKLMNOPQRSTUV';
    expect(inviteTokenFrom(`?join=${T} and ?join=${other}`)).toBe(T);
    expect(inviteTokenFrom(`?join=short and ?join=${other}`)).toBeNull();
  });

  it('is null for anything that is not an invite', () => {
    expect(inviteTokenFrom('')).toBeNull();
    expect(inviteTokenFrom('   ')).toBeNull();
    expect(inviteTokenFrom('hello there')).toBeNull();
    expect(inviteTokenFrom('https://hati.app/')).toBeNull();
    expect(inviteTokenFrom('https://hati.app/?join=')).toBeNull();
    expect(inviteTokenFrom(`https://hati.app/?rejoin=${T}`)).toBeNull();
    expect(inviteTokenFrom(`https://hati.app/?join=${T}x`)).toBeNull();
    expect(inviteTokenFrom(`https://hati.app/?join=${T.slice(1)}`)).toBeNull();
  });

  it('refuses a bare token with a full stop and join= with no ? or & (A7 as written)', () => {
    expect(inviteTokenFrom(`${T}.`)).toBeNull();
    expect(inviteTokenFrom(`join=${T}`)).toBeNull();
  });
});

describe('tokenAfterParam', () => {
  const T = 'abcdefghijklmnopqrstuv';

  it('reads the named parameter only', () => {
    expect(tokenAfterParam(`https://x/?join=${T}`, 'join')).toBe(T);
    expect(tokenAfterParam(`https://x/?friend=${T}`, 'friend')).toBe(T);
    expect(tokenAfterParam(`https://x/?friend=${T}`, 'join')).toBeNull();
    expect(tokenAfterParam(`https://x/?join=${T}`, 'friend')).toBeNull();
  });
});
