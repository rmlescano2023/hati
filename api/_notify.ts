import type { NotificationItem, NotificationType } from '../src/types';
import { createId } from '../src/lib/id.js';
import { sessionDisplayTitle } from '../src/lib/sessionLabel.js';
import { iso, type pool } from './_shared.js';

/** Either the pool or a transaction's client: both run the same tagged template. */
type Db = Pick<typeof pool, 'sql'>;

/**
 * Writes one notification on the caller's own client, inside its open transaction, so it commits
 * or rolls back with the action that caused it (BR-NT2). Nothing is written when the recipient is
 * the actor (BR-NT4).
 *
 * The time is `clock_timestamp()`, not the column default `now()`: `now()` is the transaction's
 * start, and the moment the row is written is closer to when it becomes visible, which is what
 * the read marker compares against.
 */
export async function notify(
  db: Db,
  n: {
    /** The recipient. */
    userId: string;
    type: NotificationType;
    actorId: string | null;
    sessionId: string | null;
    data: Record<string, unknown>;
  },
): Promise<void> {
  if (n.userId === n.actorId) return;
  await db.sql`
    insert into notifications (id, user_id, type, actor_id, session_id, data, created_at)
    values (${createId('ntf')}, ${n.userId}, ${n.type}, ${n.actorId}, ${n.sessionId},
            ${JSON.stringify(n.data)}::jsonb, clock_timestamp())`;
}

/**
 * The session's title as Collection shows it, for the places no `Session` is to hand. It is the
 * computation `outcomeFor` in `invites.ts` does, which stays as it is.
 */
export async function notificationTitle(db: Db, sessionId: string): Promise<string> {
  const { rows } = await db.sql<{
    name: string | null;
    created_at: Date | string;
    closed_at: Date | string | null;
  }>`select name, created_at, closed_at from expense_sessions where id = ${sessionId}`;
  const { rows: dates } = await db.sql<{ date: string }>`
    select date::text as date from purchase_records where session_id = ${sessionId}`;
  const row = rows[0];
  return sessionDisplayTitle({
    name: row?.name ?? null,
    status: 'closed',
    closedAt: row?.closed_at ? iso(row.closed_at) : null,
    createdAt: row ? iso(row.created_at) : new Date().toISOString(),
    records: dates,
  });
}

/** One row of the list's select. */
export type NotificationRow = {
  id: string;
  type: string;
  session_id: string | null;
  data: Record<string, unknown> | null;
  created_at: Date | string;
  read_at: Date | string | null;
  actor_name: string | null;
  request_status: 'pending' | 'accepted' | 'declined' | null;
};

/**
 * The wire shape of a row. Each type's fields are picked by name rather than spread from `data`,
 * so nothing stored there that isn't part of the type, such as `via`, can leave the server, and no
 * account id ever does (BR-NT9). A type this code doesn't know gives null and is left out.
 */
export function toItem(row: NotificationRow): NotificationItem | null {
  const d = row.data ?? {};
  const base = { id: row.id, createdAt: iso(row.created_at), read: row.read_at !== null };
  const sessionId = row.session_id ?? '';
  const text = (k: string) => (typeof d[k] === 'string' ? (d[k] as string) : '');
  const num = (k: string) => (typeof d[k] === 'number' ? (d[k] as number) : 0);
  switch (row.type) {
    case 'claim_received':
      return {
        ...base,
        type: 'claim_received',
        sessionId,
        title: text('title'),
        debtor: text('debtor'),
        creditor: text('creditor'),
        amountCents: num('amountCents'),
        count: num('count') || 1,
        toYou: d.toYou === true,
      };
    case 'claim_confirmed':
    case 'claim_declined':
      return {
        ...base,
        type: row.type,
        sessionId,
        title: text('title'),
        creditor: text('creditor'),
        amountCents: num('amountCents'),
      };
    case 'friend_request':
      return {
        ...base,
        type: 'friend_request',
        friendshipId: text('friendshipId'),
        actorName: row.actor_name,
        requestStatus: row.request_status,
      };
    case 'friend_accepted':
      return {
        ...base,
        type: 'friend_accepted',
        friendshipId: text('friendshipId'),
        actorName: row.actor_name,
      };
    case 'session_invite':
      return {
        ...base,
        type: 'session_invite',
        title: text('title'),
        member: text('member'),
        token: text('token'),
        actorName: row.actor_name,
      };
    case 'member_joined':
      return {
        ...base,
        type: 'member_joined',
        sessionId,
        title: text('title'),
        member: text('member'),
        actorName: row.actor_name,
      };
    default:
      return null;
  }
}
