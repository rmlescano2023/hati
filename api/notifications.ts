import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { NotificationsList } from '../src/types';
import { getUserId, pool } from './_shared.js';
import { toItem, type NotificationRow } from './_notify.js';
import { parseNotificationsRead } from './_validate.js';

/** How many notifications the panel lists (AC-F2.7). */
const LIMIT = 50;

async function unreadOf(userId: string): Promise<number> {
  const { rows } = await pool.sql<{ unread: number }>`
    select count(*)::int as unread from notifications
    where user_id = ${userId} and read_at is null`;
  return rows[0]?.unread ?? 0;
}

/**
 * `GET` lists the caller's 50 newest notifications and their unread count. `PATCH` marks read
 * everything up to and including the newest one the panel showed.
 *
 * A notification is private to its recipient: every statement is scoped by `user_id`, and an id
 * that isn't the caller's reads as if it weren't there. Account ids are never sent (BR-NT9).
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  let userId: string | null;
  try {
    userId = await getUserId(req);
  } catch (err) {
    console.error('auth check failed', err);
    return res.status(500).json({ error: 'Auth is misconfigured.' });
  }
  if (!userId) return res.status(401).json({ error: 'Not signed in.' });

  if (req.method !== 'GET' && req.method !== 'PATCH') {
    res.setHeader('Allow', 'GET, PATCH');
    return res.status(405).json({ error: `${req.method} not allowed.` });
  }

  if (req.method === 'PATCH') {
    const raw = typeof req.body === 'string' ? safeJson(req.body) : req.body;
    const input = parseNotificationsRead(raw);
    if (!input) return res.status(400).json({ error: 'Malformed request.' });
    // An id that isn't the caller's, or is gone, makes the subquery null, so nothing is updated,
    // and the answer doesn't say whether it exists. Anything newer than what was shown stays unread.
    await pool.sql`
      update notifications set read_at = now()
      where user_id = ${userId} and read_at is null
        and created_at <= (select created_at from notifications where id = ${input.upTo} and user_id = ${userId})`;
    return res.status(200).json({ unread: await unreadOf(userId) });
  }

  // Old notifications are cleared when their owner reads them, so no scheduled job is needed
  // (BR-NT7): read ones after 30 days, anything after 90.
  await pool.sql`
    delete from notifications
    where user_id = ${userId}
      and ((read_at is not null and created_at < now() - interval '30 days')
           or created_at < now() - interval '90 days')`;

  const { rows } = await pool.sql<NotificationRow>`
    select n.id, n.type, n.session_id, n.data, n.created_at, n.read_at,
           u.display_name as actor_name, f.status as request_status
    from notifications n
    left join users u on u.id = n.actor_id
    left join friendships f on n.type = 'friend_request' and f.id = n.data->>'friendshipId'
    where n.user_id = ${userId}
    order by n.created_at desc, n.id desc
    limit ${LIMIT}`;

  const list: NotificationsList = {
    unread: await unreadOf(userId),
    items: rows.flatMap((r) => toItem(r) ?? []),
  };
  return res.status(200).json(list);
}

/** A body that isn't JSON is malformed, not a server error. */
function safeJson(text: string): unknown {
  try {
    return JSON.parse(text || 'null');
  } catch {
    return null;
  }
}
