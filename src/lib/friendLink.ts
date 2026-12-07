/**
 * The add-me link in the browser: reading `?friend=` off the address, holding it through sign-in,
 * and building the link a person shares. It mirrors `joinLink.ts` and, like it, is browser only.
 */

import type { FriendLinkOutcome } from '../types';
import { isInviteToken } from './joinedSessions';
import { JOIN_RAW_MAX, tokenAfterParam, type JoinStorage } from './joinLink';

export const FRIEND_STASH_KEY = 'hati:friend';
/** As long as an invite link's, for the same reason: long enough to sign up, not to be replayed days later. */
export const FRIEND_STASH_MS = 60 * 60 * 1000;

/** The `friend` value of an address's query string, cut to a token's limit. Null when there is none. */
export function readFriendParam(search: string): string | null {
  const value = new URLSearchParams(search).get('friend');
  return value === null ? null : value.slice(0, JOIN_RAW_MAX);
}

/** The address without `friend`, keeping the other parameters and the hash that Clerk's routing uses. */
export function withoutFriendParam(href: string): string {
  const url = new URL(href);
  url.searchParams.delete('friend');
  return url.pathname + url.search + url.hash;
}

/** Remembers the raw token and when it arrived. A storage that fails means no stash, never an error. */
export function stashFriend(storage: JoinStorage | null, raw: string, now: number): void {
  try {
    storage?.setItem(FRIEND_STASH_KEY, JSON.stringify({ raw, at: now }));
  } catch {
    // Without a stash the link is lost at the next sign-in redirect, and must be opened again.
  }
}

/** The stashed token while it is under an hour old, else null. A pure read. */
export function peekFriend(storage: JoinStorage | null, now: number): string | null {
  try {
    const text = storage?.getItem(FRIEND_STASH_KEY);
    if (!text) return null;
    const stash: unknown = JSON.parse(text);
    if (typeof stash !== 'object' || stash === null) return null;
    const { raw, at } = stash as { raw?: unknown; at?: unknown };
    if (typeof raw !== 'string' || typeof at !== 'number') return null;
    return now - at < FRIEND_STASH_MS ? raw : null;
  } catch {
    return null;
  }
}

/** Removes the stash, but only while it still holds `raw`: a newer link in another tab is that tab's. */
export function clearFriend(storage: JoinStorage | null, raw: string): void {
  try {
    const text = storage?.getItem(FRIEND_STASH_KEY);
    if (!text) return;
    const stash: unknown = JSON.parse(text);
    if (typeof stash === 'object' && stash !== null && (stash as { raw?: unknown }).raw === raw) {
      storage?.removeItem(FRIEND_STASH_KEY);
    }
  } catch {
    // Nothing to clear if the storage can't be reached or the stash can't be read.
  }
}

export type AddFriendInput = { kind: 'friend'; token: string } | { kind: 'invite'; token: string };

/**
 * What the Add friend dialog does with a pasted text or a QR's text (BR-FR12), or null. The order
 * matters: an add-me link wins over an invite link in the same text, and a bare token is read as
 * an add-me token.
 */
export function addFriendInputFrom(text: string): AddFriendInput | null {
  const trimmed = text.trim();
  const friend = tokenAfterParam(trimmed, 'friend');
  if (friend !== null) return { kind: 'friend', token: friend };
  const invite = tokenAfterParam(trimmed, 'join');
  if (invite !== null) return { kind: 'invite', token: invite };
  if (isInviteToken(trimmed)) return { kind: 'friend', token: trimmed };
  return null;
}

/** The link a person shares, on whichever address the app is open at. */
export const friendUrl = (origin: string, token: string): string => `${origin}/?friend=${token}`;

/** What the add-me dialog is showing. */
export type Stage = 'checking' | 'failed' | 'dead_link' | 'no_name' | FriendLinkOutcome;

/** The stage a successful check leads to. Only a request that would be sent needs a name. */
export function stageAfterPreview(outcome: FriendLinkOutcome, named: boolean): Stage {
  return outcome === 'open' && !named ? 'no_name' : outcome;
}

/** Whether a stage offers Close alone, as the primary button. */
export function closeOnly(stage: Stage, from: 'link' | 'friends'): boolean {
  return from === 'friends' && (stage === 'own' || stage === 'friends');
}
