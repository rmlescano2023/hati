import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import { useAuth } from '@clerk/clerk-react';
import type { NotificationItem, NotificationsList } from '../types';
import { unreadCount } from '../lib/unreadCount';
import { WRITE_TIMEOUT_MS, authorisedFetch, withDeadline } from '../lib/writeQueue';

const ENDPOINT = '/api/notifications';

/** The bell's badge count, kept fresh by the sessions' change check. */
export function useUnreadCount(): number {
  return useSyncExternalStore(unreadCount.subscribe, unreadCount.get, unreadCount.get);
}

export type NotificationsState =
  | 'idle'
  | 'loading'
  | 'error'
  /** `wasUnread` keeps the unread mark on those rows for as long as the panel stays open (AC-F2.8). */
  | { items: NotificationItem[]; wasUnread: Set<string> };

/**
 * The panel's list. `open` loads the 50 newest and marks what it shows as read; `close` forgets
 * them, so every open loads afresh.
 */
export function useNotifications() {
  const { getToken } = useAuth();
  const [state, setState] = useState<NotificationsState>('idle');

  const request = useCallback(
    (method: 'GET' | 'PATCH', body?: unknown) =>
      withDeadline(WRITE_TIMEOUT_MS, async (signal) => {
        const res = await authorisedFetch(
          () => getToken(),
          fetch,
          ENDPOINT,
          {
            method,
            headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
            body: body === undefined ? undefined : JSON.stringify(body),
          },
          signal,
        );
        if (!res.ok) throw new Error('The request failed.');
        return (await res.json()) as unknown;
      }),
    [getToken],
  );

  const open = useCallback(async () => {
    setState('loading');
    let list: NotificationsList;
    try {
      list = (await request('GET')) as NotificationsList;
      if (!Array.isArray(list.items)) throw new Error('Unexpected answer.');
    } catch {
      // Nothing was shown, so nothing is marked read (AC-F2.11).
      setState('error');
      return;
    }
    const wasUnread = new Set(list.items.filter((n) => !n.read).map((n) => n.id));
    setState({ items: list.items, wasUnread });
    if (wasUnread.size === 0) return;
    unreadCount.beginRead();
    try {
      const body = (await request('PATCH', { upTo: list.items[0].id })) as { unread?: unknown };
      unreadCount.fromRead(body.unread);
    } catch {
      // Silent: the next check brings back the true count.
    }
  }, [request]);

  const close = useCallback(() => setState('idle'), []);

  return useMemo(() => ({ state, open, close }), [state, open, close]);
}
