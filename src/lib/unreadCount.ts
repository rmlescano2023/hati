/**
 * The bell's unread count, held outside React so the change check in `useServerSessions` can
 * publish it and the bell can read it without either owning the other. No DOM or `fetch` here, so
 * the ordering rules can be tested directly.
 *
 * A check sent before the panel was read comes back after it with the old count. `readingSince`
 * lets the store drop such an answer rather than put back a count the read already cleared.
 */
export function createUnreadCount(now: () => number = () => Date.now()) {
  let count = 0;
  let readingSince = 0;
  const listeners = new Set<() => void>();

  const set = (n: number) => {
    if (n === count) return;
    count = n;
    for (const listener of [...listeners]) listener();
  };
  const valid = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0;

  return {
    get: () => count,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** A count the server sent, from a request that began at `sentAt`. */
    fromServer(n: unknown, sentAt: number) {
      if (!valid(n) || sentAt < readingSince) return;
      set(n);
    },
    /** The panel is being read: the badge clears at once, before the server confirms. */
    beginRead() {
      readingSince = now();
      set(0);
    },
    /** The count after the read was recorded. */
    fromRead(n: unknown) {
      if (valid(n)) set(n);
    },
  };
}

export const unreadCount = createUnreadCount();
