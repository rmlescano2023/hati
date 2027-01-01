import { randomBytes } from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { VercelPoolClient } from '@vercel/postgres';
import { compareNames } from '../src/lib/format.js';
import { createId } from '../src/lib/id.js';
import type { Friend, FriendRequest, FriendSuggestion, FriendsList, PayMethod } from '../src/types';
import { ensureUser, getUserId, iso, pool } from './_shared.js';
import { notify } from './_notify.js';
import { parseFriendsInput } from './_validate.js';

type Client = VercelPoolClient;

/** How many requests one account may have waiting for an answer at once (BR-FR7). */
const PENDING_OUT_MAX = 50;

const DEAD_LINK = { error: "This link doesn't work any more.", code: 'dead_link' } as const;
const NOT_FOUND = { error: 'This request is no longer available.', code: 'not_found' } as const;

/** What a handler step answers with: the status decides whether the transaction commits. */
type Answer = { status: number; body: unknown };
const answer = (status: number, body: unknown): Answer => ({ status, body });

/**
 * Runs one request in a transaction on its own connection. An answer of 400 or above rolls it back,
 * so a refusal never leaves a half-made change, and anything thrown rolls back too.
 */
async function transaction(run: (client: Client) => Promise<Answer>): Promise<Answer> {
  const client = await pool.connect();
  try {
    await client.sql`begin`;
    const result = await run(client);
    if (result.status >= 400) await client.sql`rollback`;
    else await client.sql`commit`;
    return result;
  } catch (err) {
    await client.sql`rollback`;
    throw err;
  } finally {
    client.release();
  }
}

/** A suggestion's `ref`: opaque to the client, and checked again when it is used (AC-F4.11). */
const encodeRef = (x: { s: string; m?: string }): string =>
  Buffer.from(JSON.stringify(x)).toString('base64url');

function decodeRef(ref: string): { s: string; m?: string } | null {
  try {
    const x: unknown = JSON.parse(Buffer.from(ref, 'base64url').toString('utf8'));
    if (typeof x !== 'object' || x === null || Array.isArray(x)) return null;
    const { s, m } = x as { s?: unknown; m?: unknown };
    const short = (v: unknown): v is string =>
      typeof v === 'string' && v.length > 0 && v.length <= 200;
    if (!short(s) || (m !== undefined && !short(m))) return null;
    return m === undefined ? { s } : { s, m };
  } catch {
    return null;
  }
}

/** Names alphabetically, with a missing name last. */
const byName = (a: string | null, b: string | null): number =>
  a === null ? (b === null ? 0 : 1) : b === null ? -1 : compareNames(a, b);

/**
 * Friends, one route for everything about them (the Hobby plan's function limit): `GET` lists the
 * caller's friends, requests and suggestions, and `POST` takes an `action`. Nothing here sends an
 * account id to the browser; the client holds only `fr_` ids, opaque refs and tokens (BR-NT9).
 *
 * A friend's nicknames and payment methods are read in exactly one place, the accepted list in
 * `GET`, which is the privacy filter: a removal deletes the row, so every read misses it at once.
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
  const me = userId;

  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: `${req.method} not allowed.` });
  }

  if (req.method === 'GET') {
    await ensureUser(me);
    return res.status(200).json(await listFriends(me));
  }

  let raw: unknown;
  try {
    raw = typeof req.body === 'string' ? JSON.parse(req.body || 'null') : req.body;
  } catch {
    raw = null;
  }
  const input = parseFriendsInput(raw);
  if (!input) return res.status(400).json({ error: 'Malformed request.' });

  let result: Answer;
  switch (input.action) {
    case 'request': {
      // A brand-new account opening a link may not have a row yet; it runs outside the transaction.
      await ensureUser(me);
      result =
        'token' in input
          ? await request(me, { token: input.token })
          : await request(me, { ref: input.ref });
      break;
    }
    case 'accept':
    case 'decline':
      result = await decide(me, input.id, input.action);
      break;
    case 'link':
      result = await link(me, input.reset);
      break;
    case 'preview':
      result = await preview(me, input.token);
      break;
    case 'remove':
      result = await remove(me, input.id);
      break;
  }
  return res.status(result.status).json(result.body);
}

type NamedRow = { id: string; display_name: string | null; created_at: Date | string };

async function listFriends(me: string): Promise<FriendsList> {
  const { rows: friendRows } = await pool.sql<{
    id: string;
    decided_at: Date | string;
    display_name: string | null;
    nicknames: string[] | null;
    pay_methods: PayMethod[] | null;
  }>`
    select f.id, f.decided_at, u.display_name, u.nicknames, u.pay_methods
    from friendships f
    join users u on u.id = case when f.requester_id = ${me} then f.addressee_id else f.requester_id end
    where f.status = 'accepted' and (f.requester_id = ${me} or f.addressee_id = ${me})`;
  const friends: Friend[] = friendRows
    .map((r) => ({
      id: r.id,
      name: r.display_name,
      nicknames: r.nicknames ?? [],
      payMethods: r.pay_methods ?? [],
      since: iso(r.decided_at),
    }))
    .sort((a, b) => byName(a.name, b.name));

  const toRequest = (r: NamedRow): FriendRequest => ({
    id: r.id,
    name: r.display_name,
    createdAt: iso(r.created_at),
  });
  const { rows: incomingRows } = await pool.sql<NamedRow>`
    select f.id, u.display_name, f.created_at
    from friendships f join users u on u.id = f.requester_id
    where f.addressee_id = ${me} and f.status = 'pending'
    order by f.created_at desc`;
  // A declined request reads as a pending one to the person who sent it (BR-FR8).
  const { rows: outgoingRows } = await pool.sql<NamedRow>`
    select f.id, u.display_name, f.created_at
    from friendships f join users u on u.id = f.addressee_id
    where f.requester_id = ${me} and f.status in ('pending', 'declined')
    order by f.created_at desc`;

  const { rows: related } = await pool.sql<{ other: string }>`
    select case when requester_id = ${me} then addressee_id else requester_id end as other
    from friendships where requester_id = ${me} or addressee_id = ${me}`;
  const known = new Set(related.map((r) => r.other));

  // The organizer side lists the people who joined the caller's sessions; the participant side
  // lists only the organizers of finished sessions the caller joined. It never selects
  // co-participants (AC-F4.8).
  const { rows: candidates } = await pool.sql<{
    session_id: string;
    member: string | null;
    account: string;
    display_name: string | null;
  }>`
    select p.session_id, p.member, p.user_id as account, u.display_name
    from session_participants p
    join expense_sessions s on s.id = p.session_id
    join users u on u.id = p.user_id
    where s.user_id = ${me} and p.user_id <> ${me}
    union all
    select s.id, null, s.user_id, u.display_name
    from session_participants p
    join expense_sessions s on s.id = p.session_id
    join users u on u.id = s.user_id
    where p.user_id = ${me} and s.user_id <> ${me} and s.status = 'closed'`;
  const seen = new Set<string>();
  const suggestions: FriendSuggestion[] = [];
  for (const c of candidates) {
    if (c.display_name === null || c.display_name.trim() === '') continue;
    if (known.has(c.account) || seen.has(c.account)) continue;
    seen.add(c.account);
    suggestions.push({
      ref: encodeRef({ s: c.session_id, ...(c.member === null ? {} : { m: c.member }) }),
      name: c.display_name,
    });
  }
  suggestions.sort((a, b) => compareNames(a.name, b.name));

  return {
    friends,
    incoming: incomingRows.map(toRequest),
    outgoing: outgoingRows.map(toRequest),
    suggestions,
  };
}

type Pair = {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: 'pending' | 'accepted' | 'declined';
};

/** The pair's one row, locked, whichever way round it was made. */
async function pairRow(client: Client, me: string, other: string): Promise<Pair | undefined> {
  const a = me < other ? me : other;
  const b = me < other ? other : me;
  const { rows } = await client.sql<Pair>`
    select id, requester_id, addressee_id, status from friendships
    where least(requester_id, addressee_id) = ${a} and greatest(requester_id, addressee_id) = ${b}
    for update`;
  return rows[0];
}

/** Whether the caller already has the most requests waiting that one account may have (BR-FR7). */
async function atCap(client: Client, me: string): Promise<boolean> {
  const { rows } = await client.sql<{ n: number }>`
    select count(*)::int as n from friendships where requester_id = ${me} and status = 'pending'`;
  return (rows[0]?.n ?? 0) >= PENDING_OUT_MAX;
}

/** Whether the caller has a profile name; a request is never sent without one (BR-FR13). */
async function named(db: Pick<typeof pool, 'sql'>, me: string): Promise<boolean> {
  const { rows } = await db.sql<{ display_name: string | null }>`
    select display_name from users where id = ${me}`;
  const name = rows[0]?.display_name;
  return typeof name === 'string' && name.trim() !== '';
}

const NO_NAME = { error: 'Set your name in Profile first.', code: 'no_name' } as const;

const TOO_MANY = {
  error: `You have ${PENDING_OUT_MAX} friend requests waiting for an answer. Wait for some to be accepted before sending more.`,
  code: 'too_many_requests',
} as const;

async function request(me: string, by: { token: string } | { ref: string }): Promise<Answer> {
  const viaToken = 'token' in by;

  // Who it is to, settled before the transaction: a link's owner, or the person a suggestion
  // still points at, checked against the caller's sessions as they are now (AC-F4.11).
  let target: string;
  if (viaToken) {
    const { rows } = await pool.sql<{ id: string }>`
      select id from users where friend_token = ${by.token}`;
    if (rows.length === 0) return answer(404, DEAD_LINK);
    target = rows[0].id;
    if (target === me) {
      return answer(409, { error: 'This is your own add-me link.', code: 'own_link' });
    }
  } else {
    const ref = decodeRef(by.ref);
    const gone = answer(404, {
      error: "That person can't be added from here any more.",
      code: 'not_found',
    });
    if (!ref) return gone;
    const { rows } =
      ref.m !== undefined
        ? await pool.sql<{ account: string }>`
            select p.user_id as account from session_participants p
            join expense_sessions s on s.id = p.session_id
            where s.id = ${ref.s} and s.user_id = ${me} and p.member = ${ref.m}`
        : await pool.sql<{ account: string }>`
            select s.user_id as account from expense_sessions s
            join session_participants p on p.session_id = s.id
            where s.id = ${ref.s} and p.user_id = ${me} and s.user_id <> ${me}
              and s.status = 'closed'`;
    if (rows.length === 0 || rows[0].account === me) return gone;
    target = rows[0].account;
  }

  return transaction(async (client) => {
    // A crossed request may commit between the read and the insert; the second pass sees it.
    for (let pass = 0; pass < 2; pass++) {
      const row = await pairRow(client, me, target);

      if (!row) {
        if (!(await named(client, me))) return answer(409, NO_NAME);
        if (await atCap(client, me)) return answer(409, TOO_MANY);
        const { rows } = await client.sql<{ id: string }>`
          insert into friendships (id, requester_id, addressee_id)
          values (${createId('fr')}, ${me}, ${target})
          on conflict do nothing returning id`;
        if (rows.length === 0) continue;
        await notify(client, {
          userId: target,
          type: 'friend_request',
          actorId: me,
          sessionId: null,
          data: { friendshipId: rows[0].id, via: viaToken ? 'link' : 'suggestion' },
        });
        return answer(201, { id: rows[0].id, status: 'pending' });
      }

      if (row.status === 'accepted') return answer(409, { code: 'already_friends' });

      if (row.status === 'pending') {
        if (row.requester_id === me) return answer(200, { id: row.id, status: 'pending' });
        // They asked first, so this is the answer to their request (BR-FR4).
        await client.sql`
          update friendships set status = 'accepted', decided_at = now() where id = ${row.id}`;
        await notify(client, {
          userId: target,
          type: 'friend_accepted',
          actorId: me,
          sessionId: null,
          data: { friendshipId: row.id },
        });
        return answer(201, { id: row.id, status: 'accepted' });
      }

      // Declined. Only a link reopens it: its owner handed it out (BR-FR6). A suggestion is silent
      // for the sender, and never reopens a request the other side declined (BR-FR3, BR-FR8).
      if (!viaToken) {
        return row.requester_id === me
          ? answer(200, { id: row.id, status: 'pending' })
          : answer(404, {
              error: "That person can't be added from here any more.",
              code: 'not_found',
            });
      }
      if (!(await named(client, me))) return answer(409, NO_NAME);
      if (await atCap(client, me)) return answer(409, TOO_MANY);
      await client.sql`
        update friendships set requester_id = ${me}, addressee_id = ${target}, status = 'pending',
               created_at = now(), decided_at = null where id = ${row.id}`;
      // The old request rows go, so the new one is the only live one.
      await client.sql`
        delete from notifications
        where type = 'friend_request' and data->>'friendshipId' = ${row.id}`;
      await notify(client, {
        userId: target,
        type: 'friend_request',
        actorId: me,
        sessionId: null,
        data: { friendshipId: row.id, via: 'link' },
      });
      return answer(201, { id: row.id, status: 'pending' });
    }
    return answer(409, { error: 'Try again.', code: 'busy' });
  });
}

async function decide(me: string, id: string, action: 'accept' | 'decline'): Promise<Answer> {
  return transaction(async (client) => {
    const { rows } = await client.sql<Pair>`
      select id, requester_id, addressee_id, status from friendships
      where id = ${id} and (requester_id = ${me} or addressee_id = ${me}) for update`;
    const row = rows[0];
    if (!row) return answer(404, NOT_FOUND);
    if (row.requester_id === me) return answer(403, { code: 'not_addressee' });
    if (row.status !== 'pending') return answer(409, { code: 'not_pending', status: row.status });

    if (action === 'accept') {
      await client.sql`
        update friendships set status = 'accepted', decided_at = now() where id = ${id}`;
      await notify(client, {
        userId: row.requester_id,
        type: 'friend_accepted',
        actorId: me,
        sessionId: null,
        data: { friendshipId: id },
      });
      return answer(200, { id, status: 'accepted' });
    }
    // A decline is silent: the requester is told nothing (BR-FR8).
    await client.sql`
      update friendships set status = 'declined', decided_at = now() where id = ${id}`;
    return answer(200, { id, status: 'declined' });
  });
}

async function link(me: string, reset: boolean): Promise<Answer> {
  await ensureUser(me);
  if (!(await named(pool, me))) return answer(409, NO_NAME);
  const fresh = randomBytes(16).toString('base64url');
  // One statement, scoped to the caller. Reset replaces the token and nothing else: it removes no
  // friendship and withdraws no request (BR-FR5).
  const { rows } = await pool.sql<{ friend_token: string }>`
    update users set friend_token = case when ${reset}::boolean then ${fresh}
                                         else coalesce(friend_token, ${fresh}) end
    where id = ${me} returning friend_token`;
  return answer(200, { token: rows[0].friend_token });
}

async function preview(me: string, token: string): Promise<Answer> {
  const { rows } = await pool.sql<{ id: string; display_name: string | null }>`
    select id, display_name from users where friend_token = ${token}`;
  if (rows.length === 0) return answer(404, DEAD_LINK);
  const owner = rows[0];
  if (owner.id === me) return answer(200, { outcome: 'own', name: owner.display_name });

  const a = me < owner.id ? me : owner.id;
  const b = me < owner.id ? owner.id : me;
  const { rows: pair } = await pool.sql<Pair>`
    select id, requester_id, addressee_id, status from friendships
    where least(requester_id, addressee_id) = ${a} and greatest(requester_id, addressee_id) = ${b}`;
  const row = pair[0];
  let outcome: 'friends' | 'requested' | 'asked_you' | 'open' = 'open';
  if (row?.status === 'accepted') outcome = 'friends';
  else if (row?.status === 'pending') {
    outcome = row.requester_id === me ? 'requested' : 'asked_you';
  }
  return answer(200, { outcome, name: owner.display_name });
}

/**
 * Either friend can remove the other, quietly (US-F4.7). The row goes, so no read returns either
 * one's details to the other from then on, and the "Session sent to you" notifications between
 * them go in the same transaction. Nobody is told.
 */
async function remove(me: string, id: string): Promise<Answer> {
  return transaction(async (client) => {
    const { rows } = await client.sql<Pair>`
      select id, requester_id, addressee_id, status from friendships where id = ${id} for update`;
    const row = rows[0];
    // A gone row and one that never existed can't be told apart; the one a person can reach is
    // their own friend, removed meanwhile (AC-F4.41).
    if (!row) return answer(200, { id, removed: true });
    if (row.requester_id !== me && row.addressee_id !== me) return answer(404, NOT_FOUND);
    if (row.status !== 'accepted') {
      return answer(409, { error: "You aren't friends.", code: 'not_friends' });
    }
    await client.sql`delete from friendships where id = ${id}`;
    const a = row.requester_id;
    const b = row.addressee_id;
    await client.sql`
      delete from notifications where type = 'session_invite'
        and ((user_id = ${a} and actor_id = ${b}) or (user_id = ${b} and actor_id = ${a}))`;
    return answer(200, { id, removed: true });
  });
}
