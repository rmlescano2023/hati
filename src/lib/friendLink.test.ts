import { describe, expect, it } from 'vitest';
import {
  FRIEND_STASH_KEY,
  addFriendInputFrom,
  FRIEND_STASH_MS,
  clearFriend,
  friendUrl,
  peekFriend,
  readFriendParam,
  stashFriend,
  withoutFriendParam,
} from './friendLink';
import { JOIN_RAW_MAX, type JoinStorage } from './joinLink';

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

describe('readFriendParam and withoutFriendParam', () => {
  it('reads the value, an empty value, and no parameter', () => {
    expect(readFriendParam('?friend=abc')).toBe('abc');
    expect(readFriendParam('?friend=')).toBe('');
    expect(readFriendParam('?join=abc')).toBeNull();
    expect(readFriendParam('')).toBeNull();
  });

  it('cuts a long value', () => {
    expect(readFriendParam(`?friend=${'a'.repeat(200)}`)).toHaveLength(JOIN_RAW_MAX);
  });

  it('strips only friend, keeping the rest and the hash', () => {
    expect(withoutFriendParam('https://x.app/?friend=abc&a=1#/sso')).toBe('/?a=1#/sso');
    expect(withoutFriendParam('https://x.app/?friend=abc&join=zzz')).toBe('/?join=zzz');
  });
});

describe('the stash', () => {
  it('holds a token for an hour', () => {
    const s = memoryStorage();
    stashFriend(s, 'abc', 1000);
    expect(peekFriend(s, 1000 + FRIEND_STASH_MS - 1)).toBe('abc');
    expect(peekFriend(s, 1000 + FRIEND_STASH_MS)).toBeNull();
  });

  it('peeking never writes', () => {
    const s = memoryStorage();
    stashFriend(s, 'abc', 1000);
    peekFriend(s, 1000 + FRIEND_STASH_MS * 2);
    expect(s.data.has(FRIEND_STASH_KEY)).toBe(true);
  });

  it('clears only the token it was given', () => {
    const s = memoryStorage();
    stashFriend(s, 'abc', 1000);
    clearFriend(s, 'other');
    expect(peekFriend(s, 1000)).toBe('abc');
    clearFriend(s, 'abc');
    expect(peekFriend(s, 1000)).toBeNull();
  });

  it('survives a storage that refuses, and a damaged stash', () => {
    expect(() => stashFriend(throwingStorage, 'abc', 1)).not.toThrow();
    expect(peekFriend(throwingStorage, 1)).toBeNull();
    expect(() => clearFriend(throwingStorage, 'abc')).not.toThrow();
    expect(peekFriend(null, 1)).toBeNull();
    const s = memoryStorage();
    s.setItem(FRIEND_STASH_KEY, '{nope');
    expect(peekFriend(s, 1)).toBeNull();
    s.setItem(FRIEND_STASH_KEY, JSON.stringify({ raw: 5, at: 1 }));
    expect(peekFriend(s, 1)).toBeNull();
  });
});

describe('friendUrl', () => {
  it('puts the token in the friend parameter', () => {
    expect(friendUrl('https://hati.app', 'abc')).toBe('https://hati.app/?friend=abc');
  });
});

describe('addFriendInputFrom (BR-FR12)', () => {
  const T = 'abcdefghijklmnopqrstuv';
  const U = 'ABCDEFGHIJKLMNOPQRSTUV';

  it('reads an add-me link from any host, inside a sentence, and after other parameters', () => {
    const friend = { kind: 'friend', token: T };
    expect(addFriendInputFrom(`https://hati.app/?friend=${T}`)).toEqual(friend);
    expect(addFriendInputFrom(`https://other.example/x?a=1&friend=${T}`)).toEqual(friend);
    expect(addFriendInputFrom(`Add me: https://hati.app/?friend=${T} thanks`)).toEqual(friend);
    for (const after of ['.', ')', '”', '!']) {
      expect(addFriendInputFrom(`see https://hati.app/?friend=${T}${after}`)).toEqual(friend);
    }
  });

  it('reads an invite link as an invite', () => {
    expect(addFriendInputFrom(`https://hati.app/?join=${T}`)).toEqual({ kind: 'invite', token: T });
  });

  it('prefers the add-me link when both are in one text', () => {
    expect(addFriendInputFrom(`https://x/?join=${U} and https://x/?friend=${T}`)).toEqual({
      kind: 'friend',
      token: T,
    });
  });

  it('reads a bare token as an add-me token', () => {
    expect(addFriendInputFrom(`  ${T} `)).toEqual({ kind: 'friend', token: T });
  });

  it('refuses anything else', () => {
    for (const text of [
      'hello',
      'https://example.com',
      `https://x/?befriend=${T}`,
      `https://x/#friend=${T}`,
      'https://x/?friend=%E0%A4%A',
      'https://x/?friend=short',
      '',
    ]) {
      expect(addFriendInputFrom(text), text).toBeNull();
    }
  });
});
