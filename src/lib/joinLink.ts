/**
 * The invite link in the browser: reading `?join=` off the address, holding it through sign-in,
 * and building the link the organizer shares. Browser only: it is never imported by `api/`,
 * whose typecheck has no DOM library, which is why the token's shape check lives in
 * `joinedSessions.ts`.
 */

import { isInviteToken } from './joinedSessions';

export const JOIN_STASH_KEY = 'hati:join';
/** Long enough to sign up and verify an email, short enough that a forgotten link isn't replayed days later. */
export const JOIN_STASH_MS = 60 * 60 * 1000;
/** Far beyond a real token, so a stuffed address can't fill storage. */
export const JOIN_RAW_MAX = 64;

/**
 * The `join` value of an address's query string, cut to `JOIN_RAW_MAX`. Null when there is none.
 * A present but empty one counts: it is an invite attempt, and reads as a dead link.
 */
export function readJoinParam(search: string): string | null {
  const value = new URLSearchParams(search).get('join');
  return value === null ? null : value.slice(0, JOIN_RAW_MAX);
}

/**
 * The invite token in pasted text or a QR's text: a bare token, or the value of the first `join=`
 * that follows `?` or `&`, wherever the link sits in the text and whatever its host. Null when
 * there is no token-shaped value. The host isn't checked, because only the token reaches the
 * server and the preview names the session before anything is created.
 */
export function inviteTokenFrom(text: string): string | null {
  const trimmed = text.trim();
  if (isInviteToken(trimmed)) return trimmed;
  return tokenAfterParam(trimmed, 'join');
}

/**
 * The token in the first `{param}=` that follows `?` or `&`, anywhere in the text and on any host,
 * with punctuation straight after the link trimmed; null when there is none or it isn't
 * token-shaped. Shared by the invite and the add-me readers.
 */
export function tokenAfterParam(text: string, param: 'join' | 'friend'): string | null {
  const found = new RegExp(`[?&]${param}=([^&#\\s]*)`).exec(text);
  if (found === null) return null;
  let value: string;
  try {
    value = decodeURIComponent(found[1]);
  } catch {
    // A stray "%" is not a link Hati made.
    return null;
  }
  // Chat apps and sentences put punctuation straight after a link. Only a value found after
  // `join=` is trimmed, so a bare token with a full stop after it is still refused.
  value = value.replace(/[.,;:!?)\]}'"’”]+$/u, '');
  return isInviteToken(value) ? value : null;
}

/** The address without `join`, keeping the other parameters and the hash that Clerk's routing uses. */
export function withoutJoinParam(href: string): string {
  const url = new URL(href);
  url.searchParams.delete('join');
  return url.pathname + url.search + url.hash;
}

export type JoinStorage = {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
};

/** `localStorage`, or null where the browser refuses it (a private window, blocked site data). */
export function browserStorage(): JoinStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Remembers the raw token and when it arrived. A storage that fails means no stash, never an error. */
export function stashJoin(storage: JoinStorage | null, raw: string, now: number): void {
  try {
    storage?.setItem(JOIN_STASH_KEY, JSON.stringify({ raw, at: now }));
  } catch {
    // Without a stash the link is lost at the next sign-in redirect, and the invite must be opened again.
  }
}

/** The stashed token while it is under an hour old, else null. A pure read: it never writes or removes. */
export function peekJoin(storage: JoinStorage | null, now: number): string | null {
  try {
    const text = storage?.getItem(JOIN_STASH_KEY);
    if (!text) return null;
    const stash: unknown = JSON.parse(text);
    if (typeof stash !== 'object' || stash === null) return null;
    const { raw, at } = stash as { raw?: unknown; at?: unknown };
    if (typeof raw !== 'string' || typeof at !== 'number') return null;
    return now - at < JOIN_STASH_MS ? raw : null;
  } catch {
    return null;
  }
}

/**
 * Removes the stash, but only while it still holds `raw`: a link opened in another tab since has
 * replaced it, and is that tab's to use up. Its age doesn't matter, so an expired copy goes too.
 */
export function clearJoin(storage: JoinStorage | null, raw: string): void {
  try {
    const text = storage?.getItem(JOIN_STASH_KEY);
    if (!text) return;
    const stash: unknown = JSON.parse(text);
    if (typeof stash === 'object' && stash !== null && (stash as { raw?: unknown }).raw === raw) {
      storage?.removeItem(JOIN_STASH_KEY);
    }
  } catch {
    // Nothing to clear if the storage can't be reached or the stash can't be read.
  }
}

/** The link the organizer shares, on whichever address the app is open at (D9). */
export const inviteUrl = (origin: string, token: string): string => `${origin}/?join=${token}`;
