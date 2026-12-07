import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@clerk/clerk-react';
import { WRITE_TIMEOUT_MS, authorisedFetch, withDeadline } from '../lib/writeQueue';
import type { FriendLinkOutcome, FriendsList } from '../types';
import { PracticeContactsContext } from './useContacts';

const ENDPOINT = '/api/friends';

const EMPTY: FriendsList = { friends: [], incoming: [], outgoing: [], suggestions: [] };

/**
 * The account's friends, requests and suggestions. Like contacts it isn't optimistic: every change
 * reloads from the server. A guide's practice session never reads the account, so there it is
 * always empty and ready (BR-TG3).
 */
export function useFriends() {
  const { getToken } = useAuth();
  const practice = useContext(PracticeContactsContext);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    practice ? 'ready' : 'loading',
  );
  const [list, setList] = useState<FriendsList>(EMPTY);
  const [reloads, setReloads] = useState(0);

  useEffect(() => {
    if (practice) return;
    let cancelled = false;
    (async () => {
      try {
        const next = await withDeadline(WRITE_TIMEOUT_MS, async (signal) => {
          const res = await authorisedFetch(
            () => getToken(),
            fetch,
            ENDPOINT,
            { method: 'GET' },
            signal,
          );
          if (!res.ok) throw new Error(`Could not load your friends (${res.status}).`);
          return (await res.json()) as FriendsList;
        });
        if (cancelled) return;
        setList(next);
        setStatus('ready');
      } catch (err) {
        if (cancelled) return;
        if (import.meta.env.DEV) console.warn('friends: could not load', err);
        setStatus('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [practice, reloads, getToken]);

  /** Loads again. The list stays as it was until the answer arrives, so a row never flickers away. */
  const reload = useCallback(() => setReloads((n) => n + 1), []);
  /** Loads again from the loading state, for "Try again" after a failure. */
  const retry = useCallback(() => {
    setStatus('loading');
    setReloads((n) => n + 1);
  }, []);
  /** Takes a suggestion off locally, for one that no longer holds, until the reload lands. */
  const dropSuggestion = useCallback(
    (ref: string) =>
      setList((l) => ({ ...l, suggestions: l.suggestions.filter((s) => s.ref !== ref) })),
    [],
  );

  return {
    status,
    friends: list.friends,
    incoming: list.incoming,
    outgoing: list.outgoing,
    suggestions: list.suggestions,
    reload,
    retry,
    dropSuggestion,
  };
}

/** A server answer as the status and body it came with, or null when the request didn't complete. */
export type FriendReply = { status: number; body: unknown } | null;

/** What the friends API says in an error body: a `code`, and for `not_pending` the `status`. */
export const replyCode = (reply: FriendReply): string | null => {
  const code = (reply?.body as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : null;
};

/**
 * The POSTs behind Friends, with no state of their own. Each resolves rather than rejects, to the
 * status and body, or null on a network failure, so a caller reads the outcome.
 */
export function useFriendActions() {
  const { getToken } = useAuth();

  const post = useCallback(
    async (body: unknown): Promise<FriendReply> => {
      try {
        return await withDeadline(WRITE_TIMEOUT_MS, async (signal) => {
          const res = await authorisedFetch(
            () => getToken(),
            fetch,
            ENDPOINT,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(body),
            },
            signal,
          );
          const json: unknown = await res.json().catch(() => null);
          return { status: res.status, body: json };
        });
      } catch {
        return null;
      }
    },
    [getToken],
  );

  const request = useCallback(
    (by: { ref: string } | { token: string }) => post({ action: 'request', ...by }),
    [post],
  );
  const answer = useCallback(
    (id: string, action: 'accept' | 'decline') => post({ action, id }),
    [post],
  );
  const remove = useCallback((id: string) => post({ action: 'remove', id }), [post]);
  const link = useCallback((reset: boolean) => post({ action: 'link', reset }), [post]);
  const preview = useCallback((token: string) => post({ action: 'preview', token }), [post]);

  return useMemo(
    () => ({ request, answer, remove, link, preview }),
    [request, answer, remove, link, preview],
  );
}

/** The outcome and name of a successful preview, or null for any other answer. */
export function previewFrom(
  reply: FriendReply,
): { outcome: FriendLinkOutcome; name: string | null } | null {
  if (reply?.status !== 200) return null;
  const b = reply.body as { outcome?: unknown; name?: unknown } | null;
  const outcomes: unknown[] = ['own', 'friends', 'requested', 'asked_you', 'open'];
  if (!outcomes.includes(b?.outcome)) return null;
  return {
    outcome: b!.outcome as FriendLinkOutcome,
    name: typeof b?.name === 'string' ? b.name : null,
  };
}
