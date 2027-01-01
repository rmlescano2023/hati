import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import handler from '../../api/friends';
import type { FriendsList } from '../types';

/**
 * `/api/friends` against a faked database, so the access rules are checked by the SQL it sends and
 * in what order. The tests live here rather than under `api/`, because Vercel would deploy
 * anything there as a function.
 */

const TOKEN = 'abcdefghijklmnopqrstuv';

const db = vi.hoisted(() => ({
  userId: 'user_me' as string | null,
  statements: [] as { text: string; values: unknown[] }[],
  friendRows: [] as Record<string, unknown>[],
  incomingRows: [] as Record<string, unknown>[],
  outgoingRows: [] as Record<string, unknown>[],
  related: [] as { other: string }[],
  candidates: [] as Record<string, unknown>[],
  /** The account that owns the add-me token, or null for a dead link. */
  tokenOwner: { id: 'user_ben', display_name: 'Ben' } as {
    id: string;
    display_name: string | null;
  } | null,
  /** The relationship a ref re-verifies to: an account id, or null for none. */
  refAccount: 'user_ben' as string | null,
  /** The pair's locked or previewed row, or none. */
  pair: null as Record<string, unknown> | null,
  /** The id the insert returns; null simulates a crossed request that committed first. */
  insertReturns: ['fr_new'] as (string | null)[],
  pendingOut: 0,
  /** Row of the by-id select used by accept, decline and remove. */
  byId: null as Record<string, unknown> | null,
  displayName: 'Ana' as string | null,
}));

vi.mock('../../api/_shared.js', () => {
  const sql = (strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.join('?').replace(/\s+/g, ' ').trim();
    db.statements.push({ text, values });
    let rows: unknown[] = [];
    if (text.includes('select f.id, f.decided_at')) rows = db.friendRows;
    else if (text.includes('join users u on u.id = f.requester_id')) rows = db.incomingRows;
    else if (text.includes('join users u on u.id = f.addressee_id')) rows = db.outgoingRows;
    else if (text.includes('as other from friendships')) rows = db.related;
    else if (text.includes('union all')) rows = db.candidates;
    else if (text.startsWith('select id, display_name from users where friend_token')) {
      rows = db.tokenOwner ? [db.tokenOwner] : [];
    } else if (text.startsWith('select id from users where friend_token')) {
      rows = db.tokenOwner ? [{ id: db.tokenOwner.id }] : [];
    } else if (text.includes('p.user_id as account') || text.includes('s.user_id as account')) {
      rows = db.refAccount ? [{ account: db.refAccount }] : [];
    } else if (text.includes('least(requester_id, addressee_id)')) {
      rows = db.pair ? [db.pair] : [];
    } else if (text.includes('select count(*)')) rows = [{ n: db.pendingOut }];
    else if (text.startsWith('insert into friendships')) {
      const id = db.insertReturns.shift() ?? null;
      rows = id ? [{ id }] : [];
    } else if (text.startsWith('select display_name from users')) {
      rows = [{ display_name: db.displayName }];
    } else if (text.startsWith('update users set friend_token')) {
      const [reset, fresh] = values as [boolean, string];
      rows = [{ friend_token: reset ? fresh : 'storedtoken' }];
    } else if (text.includes('from friendships where id = ?')) {
      rows = db.byId ? [db.byId] : [];
    }
    return Promise.resolve({ rows, rowCount: rows.length });
  };
  return {
    getUserId: async () => db.userId,
    ensureUser: async () => {
      db.statements.push({ text: 'ensureUser', values: [] });
    },
    iso: (v: Date | string) => (v instanceof Date ? v.toISOString() : String(v)),
    pool: { sql, connect: async () => ({ sql, release: () => {} }) },
  };
});

function response() {
  const res = {
    statusCode: 0,
    body: undefined as unknown,
    headers: {} as Record<string, string>,
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    json(body: unknown) {
      res.body = body;
      return res;
    },
    end() {
      return res;
    },
    setHeader(k: string, v: string) {
      res.headers[k] = v;
      return res;
    },
  };
  return res;
}

async function call(method: string, body?: unknown) {
  const res = response();
  const req = { method, query: {}, headers: {}, body };
  await handler(req as unknown as VercelRequest, res as unknown as VercelResponse);
  return res;
}
const post = (body: unknown) => call('POST', body);

const sent = (prefix: string) => db.statements.filter((s) => s.text.startsWith(prefix));
const notes = () => sent('insert into notifications');
const noteType = (i: number) => notes()[i].values[2];

beforeEach(() => {
  db.userId = 'user_me';
  db.statements = [];
  db.friendRows = [];
  db.incomingRows = [];
  db.outgoingRows = [];
  db.related = [];
  db.candidates = [];
  db.tokenOwner = { id: 'user_ben', display_name: 'Ben' };
  db.refAccount = 'user_ben';
  db.pair = null;
  db.insertReturns = ['fr_new'];
  db.pendingOut = 0;
  db.byId = null;
  db.displayName = 'Ana';
});

const ref = (x: object) => Buffer.from(JSON.stringify(x)).toString('base64url');

describe('/api/friends: access', () => {
  it('is a 401 without a user, a 405 for another method, a 400 for a malformed body', async () => {
    db.userId = null;
    expect((await call('GET')).statusCode).toBe(401);
    db.userId = 'user_me';
    const wrong = await call('DELETE');
    expect(wrong.statusCode).toBe(405);
    expect(wrong.headers.Allow).toBe('GET, POST');
    expect((await post({ action: 'nope' })).statusCode).toBe(400);
    expect((await post('{bad')).statusCode).toBe(400);
  });
});

describe('GET /api/friends', () => {
  it('lists accepted friends with their details, and only those, by name with unnamed last', async () => {
    db.friendRows = [
      {
        id: 'fr_1',
        decided_at: new Date('2026-12-01'),
        display_name: null,
        nicknames: null,
        pay_methods: null,
      },
      {
        id: 'fr_2',
        decided_at: new Date('2026-12-02'),
        display_name: 'zed',
        nicknames: ['Z'],
        pay_methods: [],
      },
      {
        id: 'fr_3',
        decided_at: new Date('2026-12-03'),
        display_name: 'Ben',
        nicknames: [],
        pay_methods: [{ id: 'pm_1' }],
      },
    ];
    const body = (await call('GET')).body as FriendsList;
    expect(body.friends.map((f) => f.name)).toEqual(['Ben', 'zed', null]);
    expect(body.friends[2]).toMatchObject({ nicknames: [], payMethods: [] });
    const selects = db.statements.filter(
      (s) => s.text.includes('pay_methods') || s.text.includes('nicknames'),
    );
    // Only the accepted list reads another account's nicknames and methods (architect 5.4).
    expect(selects).toHaveLength(1);
    expect(selects[0].text).toContain("f.status = 'accepted'");
  });

  it('lists incoming and outgoing with a name only, and a declined one reads like a pending one', async () => {
    db.incomingRows = [{ id: 'fr_i', display_name: 'Cara', created_at: new Date('2026-12-01') }];
    db.outgoingRows = [{ id: 'fr_o', display_name: null, created_at: new Date('2026-12-02') }];
    const body = (await call('GET')).body as FriendsList;
    expect(body.incoming).toEqual([
      { id: 'fr_i', name: 'Cara', createdAt: '2026-12-01T00:00:00.000Z' },
    ]);
    expect(body.outgoing[0]).toMatchObject({ id: 'fr_o', name: null });
    const out = db.statements.find((s) =>
      s.text.includes('join users u on u.id = f.addressee_id'),
    )!;
    expect(out.text).toContain("status in ('pending', 'declined')");
    expect(JSON.stringify(body)).not.toContain('user_');
  });

  it('suggests one per account, drops nameless and related accounts, never co-participants', async () => {
    db.related = [{ other: 'user_old' }];
    db.candidates = [
      { session_id: 's1', member: 'Ben', account: 'user_ben', display_name: 'Ben' },
      { session_id: 's2', member: 'Ben', account: 'user_ben', display_name: 'Ben' },
      { session_id: 's1', member: 'Nan', account: 'user_nan', display_name: '  ' },
      { session_id: 's3', member: null, account: 'user_old', display_name: 'Old' },
      { session_id: 's4', member: null, account: 'user_cy', display_name: 'Cy' },
    ];
    const body = (await call('GET')).body as FriendsList;
    expect(body.suggestions.map((s) => s.name)).toEqual(['Ben', 'Cy']);
    const decoded = (r: string) => JSON.parse(Buffer.from(r, 'base64url').toString());
    expect(decoded(body.suggestions[0].ref)).toEqual({ s: 's1', m: 'Ben' });
    expect(decoded(body.suggestions[1].ref)).toEqual({ s: 's4' });
    const query = db.statements.find((s) => s.text.includes('union all'))!;
    // The second half is the participant side: organizers only, of finished sessions.
    expect(query.text).toContain("s.status = 'closed'");
    expect(JSON.stringify(body)).not.toContain('user_');
  });
});

describe('POST request', () => {
  it('a new request is a 201 pending with one friend_request notification, in the transaction', async () => {
    const res = await post({ action: 'request', token: TOKEN });
    expect(res.statusCode).toBe(201);
    expect(res.body).toEqual({ id: 'fr_new', status: 'pending' });
    expect(notes()).toHaveLength(1);
    expect(noteType(0)).toBe('friend_request');
    expect(notes()[0].values[1]).toBe('user_ben');
    expect(JSON.parse(notes()[0].values[5] as string)).toEqual({
      friendshipId: 'fr_new',
      via: 'link',
    });
    const order = db.statements.map((s) => s.text.split(' ')[0]);
    expect(order.indexOf('begin')).toBeLessThan(order.indexOf('insert'));
    expect(sent('commit')).toHaveLength(1);
  });

  it('an unknown token is a dead link, and your own is own_link, with no row written', async () => {
    db.tokenOwner = null;
    const dead = await post({ action: 'request', token: TOKEN });
    expect(dead.statusCode).toBe(404);
    expect(dead.body).toMatchObject({ code: 'dead_link' });
    db.tokenOwner = { id: 'user_me', display_name: 'Ana' };
    const own = await post({ action: 'request', token: TOKEN });
    expect(own.statusCode).toBe(409);
    expect(own.body).toMatchObject({ code: 'own_link' });
    expect(sent('insert into friendships')).toHaveLength(0);
  });

  it('a stale or unreadable ref is a 404 not_found', async () => {
    db.refAccount = null;
    const stale = await post({ action: 'request', ref: ref({ s: 's1', m: 'Ben' }) });
    expect(stale.statusCode).toBe(404);
    expect(stale.body).toMatchObject({ code: 'not_found' });
    expect((await post({ action: 'request', ref: 'AAAA' })).statusCode).toBe(404);
  });

  it('re-verifies a ref against the caller: the organizer side by member, the participant side by closed', async () => {
    await post({ action: 'request', ref: ref({ s: 's1', m: 'Ben' }) });
    const org = db.statements.find((s) => s.text.includes('p.user_id as account'))!;
    expect(org.values).toEqual(['s1', 'user_me', 'Ben']);
    db.statements = [];
    db.insertReturns = ['fr_new'];
    await post({ action: 'request', ref: ref({ s: 's9' }) });
    const part = db.statements.find((s) => s.text.includes('s.user_id as account'))!;
    expect(part.text).toContain("s.status = 'closed'");
    expect(JSON.parse(notes()[0].values[5] as string)).toMatchObject({ via: 'suggestion' });
  });

  it('refuses at 50 pending requests', async () => {
    db.pendingOut = 50;
    const res = await post({ action: 'request', token: TOKEN });
    expect(res.statusCode).toBe(409);
    expect(res.body).toMatchObject({ code: 'too_many_requests' });
    expect(sent('insert into friendships')).toHaveLength(0);
    expect(sent('rollback')).toHaveLength(1);
  });

  it('retries once when a crossed request committed first', async () => {
    db.insertReturns = [null];
    db.pair = null;
    const res = await post({ action: 'request', token: TOKEN });
    expect(sent('insert into friendships')).toHaveLength(2);
    expect(res.statusCode).toBe(409);
  });

  it('is already_friends for an accepted pair, and a quiet 200 when I already asked', async () => {
    db.pair = { id: 'fr_1', requester_id: 'user_me', addressee_id: 'user_ben', status: 'accepted' };
    expect((await post({ action: 'request', token: TOKEN })).body).toMatchObject({
      code: 'already_friends',
    });
    db.pair = { id: 'fr_1', requester_id: 'user_me', addressee_id: 'user_ben', status: 'pending' };
    const again = await post({ action: 'request', token: TOKEN });
    expect(again.statusCode).toBe(200);
    expect(notes()).toHaveLength(0);
  });

  it('accepts at once when they asked first, and tells them', async () => {
    db.pair = { id: 'fr_1', requester_id: 'user_ben', addressee_id: 'user_me', status: 'pending' };
    const res = await post({ action: 'request', ref: ref({ s: 's1', m: 'Ben' }) });
    expect(res.statusCode).toBe(201);
    expect(res.body).toEqual({ id: 'fr_1', status: 'accepted' });
    expect(noteType(0)).toBe('friend_accepted');
    expect(notes()[0].values[1]).toBe('user_ben');
  });

  it('a link reopens a declined row in place, clears the old request notifications and notifies', async () => {
    db.pair = { id: 'fr_1', requester_id: 'user_ben', addressee_id: 'user_me', status: 'declined' };
    const res = await post({ action: 'request', token: TOKEN });
    expect(res.statusCode).toBe(201);
    expect(res.body).toEqual({ id: 'fr_1', status: 'pending' });
    const [update] = sent('update friendships');
    expect(update.values).toEqual(['user_me', 'user_ben', 'fr_1']);
    const [del] = sent('delete from notifications');
    expect(del.text).toContain("type = 'friend_request'");
    expect(del.values).toEqual(['fr_1']);
    expect(noteType(0)).toBe('friend_request');
  });

  it('a suggestion never reopens a declined row: silent for the sender, 404 for the other', async () => {
    db.pair = { id: 'fr_1', requester_id: 'user_me', addressee_id: 'user_ben', status: 'declined' };
    const mine = await post({ action: 'request', ref: ref({ s: 's1', m: 'Ben' }) });
    expect(mine.statusCode).toBe(200);
    expect(mine.body).toEqual({ id: 'fr_1', status: 'pending' });
    db.pair = { id: 'fr_1', requester_id: 'user_ben', addressee_id: 'user_me', status: 'declined' };
    expect((await post({ action: 'request', ref: ref({ s: 's1', m: 'Ben' }) })).statusCode).toBe(
      404,
    );
    expect(notes()).toHaveLength(0);
  });
});

describe('a name for every request (BR-FR13)', () => {
  it.each([null, '   '])(
    'refuses a new request from an account named %j, before the cap',
    async (name) => {
      db.displayName = name;
      db.pendingOut = 50;
      const res = await post({ action: 'request', token: TOKEN });
      expect(res.statusCode).toBe(409);
      expect(res.body).toMatchObject({ code: 'no_name' });
      expect(sent('insert into friendships')).toHaveLength(0);
      expect(notes()).toHaveLength(0);
      expect(sent('select count(*)')).toHaveLength(0);
    },
  );

  it('refuses a suggestion request the same way', async () => {
    db.displayName = null;
    const res = await post({ action: 'request', ref: ref({ s: 's1', m: 'Ben' }) });
    expect(res.body).toMatchObject({ code: 'no_name' });
  });

  it('refuses reopening a declined row, with no update', async () => {
    db.displayName = null;
    db.pair = { id: 'fr_1', requester_id: 'user_ben', addressee_id: 'user_me', status: 'declined' };
    const res = await post({ action: 'request', token: TOKEN });
    expect(res.statusCode).toBe(409);
    expect(res.body).toMatchObject({ code: 'no_name' });
    expect(sent('update friendships')).toHaveLength(0);
  });

  it('still accepts a request waiting from the other person, and repeats its own', async () => {
    db.displayName = null;
    db.pair = { id: 'fr_1', requester_id: 'user_ben', addressee_id: 'user_me', status: 'pending' };
    expect((await post({ action: 'request', token: TOKEN })).body).toEqual({
      id: 'fr_1',
      status: 'accepted',
    });
    db.pair = { id: 'fr_1', requester_id: 'user_me', addressee_id: 'user_ben', status: 'pending' };
    expect((await post({ action: 'request', token: TOKEN })).statusCode).toBe(200);
  });

  it('never checks on accept and decline, and link still refuses', async () => {
    db.displayName = null;
    db.byId = {
      id: 'fr_1',
      requester_id: 'user_ben',
      addressee_id: 'user_me',
      status: 'pending',
    };
    expect((await post({ action: 'accept', id: 'fr_1' })).statusCode).toBe(200);
    db.byId = { ...db.byId, status: 'pending' };
    expect((await post({ action: 'decline', id: 'fr_1' })).statusCode).toBe(200);
    const link = await post({ action: 'link' });
    expect(link.statusCode).toBe(409);
    expect(link.body).toMatchObject({ code: 'no_name' });
  });
});

describe('POST accept and decline', () => {
  const row = (over: Record<string, unknown> = {}) => ({
    id: 'fr_1',
    requester_id: 'user_ben',
    addressee_id: 'user_me',
    status: 'pending',
    ...over,
  });

  it('accept updates, notifies the requester and answers 200', async () => {
    db.byId = row();
    const res = await post({ action: 'accept', id: 'fr_1' });
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ id: 'fr_1', status: 'accepted' });
    expect(noteType(0)).toBe('friend_accepted');
    expect(notes()[0].values[1]).toBe('user_ben');
  });

  it('decline updates and notifies nobody', async () => {
    db.byId = row();
    const res = await post({ action: 'decline', id: 'fr_1' });
    expect(res.body).toEqual({ id: 'fr_1', status: 'declined' });
    expect(notes()).toHaveLength(0);
  });

  it('only the addressee answers: 403 for the requester, 404 with no relation', async () => {
    db.byId = row({ requester_id: 'user_me', addressee_id: 'user_ben' });
    const res = await post({ action: 'accept', id: 'fr_1' });
    expect(res.statusCode).toBe(403);
    expect(res.body).toMatchObject({ code: 'not_addressee' });
    db.byId = null;
    expect((await post({ action: 'accept', id: 'fr_1' })).statusCode).toBe(404);
  });

  it('an answered request is a 409 not_pending carrying its status', async () => {
    db.byId = row({ status: 'accepted' });
    const res = await post({ action: 'decline', id: 'fr_1' });
    expect(res.statusCode).toBe(409);
    expect(res.body).toEqual({ code: 'not_pending', status: 'accepted' });
    expect(notes()).toHaveLength(0);
  });
});

describe('POST link', () => {
  it('needs a profile name', async () => {
    db.displayName = ' ';
    const res = await post({ action: 'link' });
    expect(res.statusCode).toBe(409);
    expect(res.body).toMatchObject({ code: 'no_name' });
    expect(sent('update users')).toHaveLength(0);
  });

  it('keeps the stored token, and a reset replaces it', async () => {
    const keep = await post({ action: 'link' });
    expect(keep.body).toEqual({ token: 'storedtoken' });
    expect(sent('update users')[0].values[0]).toBe(false);
    const reset = await post({ action: 'link', reset: true });
    expect(sent('update users')[1].values[0]).toBe(true);
    expect((reset.body as { token: string }).token).not.toBe('storedtoken');
  });

  it('a reset touches no friendship and withdraws no request', async () => {
    await post({ action: 'link', reset: true });
    expect(db.statements.some((s) => s.text.includes('friendships'))).toBe(false);
  });
});

describe('POST preview', () => {
  const pair = (requester: string, status: string) => ({
    id: 'fr_1',
    requester_id: requester,
    addressee_id: requester === 'user_me' ? 'user_ben' : 'user_me',
    status,
  });

  it('is dead_link for an unknown token', async () => {
    db.tokenOwner = null;
    const res = await post({ action: 'preview', token: TOKEN });
    expect(res.statusCode).toBe(404);
    expect(res.body).toMatchObject({ code: 'dead_link' });
  });

  it('answers the five outcomes with the owner name', async () => {
    const outcome = async () => (await post({ action: 'preview', token: TOKEN })).body;
    expect(await outcome()).toEqual({ outcome: 'open', name: 'Ben' });
    db.pair = pair('user_me', 'accepted');
    expect(await outcome()).toEqual({ outcome: 'friends', name: 'Ben' });
    db.pair = pair('user_me', 'pending');
    expect(await outcome()).toEqual({ outcome: 'requested', name: 'Ben' });
    db.pair = pair('user_ben', 'pending');
    expect(await outcome()).toEqual({ outcome: 'asked_you', name: 'Ben' });
    db.pair = pair('user_ben', 'declined');
    expect(await outcome()).toEqual({ outcome: 'open', name: 'Ben' });
    db.pair = pair('user_me', 'declined');
    expect(await outcome()).toEqual({ outcome: 'open', name: 'Ben' });
    db.tokenOwner = { id: 'user_me', display_name: null };
    expect(await outcome()).toEqual({ outcome: 'own', name: null });
  });

  it('writes nothing', async () => {
    await post({ action: 'preview', token: TOKEN });
    expect(db.statements.some((s) => /^(insert|update|delete)/.test(s.text))).toBe(false);
  });
});

describe('POST remove', () => {
  const row = (over: Record<string, unknown> = {}) => ({
    id: 'fr_1',
    requester_id: 'user_ben',
    addressee_id: 'user_me',
    status: 'accepted',
    ...over,
  });

  it('deletes the row and the session invites both ways in the same transaction, and notifies nobody', async () => {
    db.byId = row();
    const res = await post({ action: 'remove', id: 'fr_1' });
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ id: 'fr_1', removed: true });
    const order = db.statements.map((s) => s.text.split(' ').slice(0, 2).join(' '));
    expect(order.indexOf('begin')).toBeLessThan(order.indexOf('delete from'));
    const [rowDel, noteDel] = sent('delete from');
    expect(rowDel.text).toContain('friendships');
    expect(noteDel.text).toContain("type = 'session_invite'");
    expect(noteDel.values).toEqual(['user_ben', 'user_me', 'user_me', 'user_ben']);
    expect(notes()).toHaveLength(0);
    expect(sent('commit')).toHaveLength(1);
  });

  it('either friend can remove: the requester too', async () => {
    db.byId = row({ requester_id: 'user_me', addressee_id: 'user_ben' });
    expect((await post({ action: 'remove', id: 'fr_1' })).statusCode).toBe(200);
  });

  it('an id that is gone counts as done', async () => {
    db.byId = null;
    const res = await post({ action: 'remove', id: 'fr_1' });
    expect(res.statusCode).toBe(200);
    expect(sent('delete from')).toHaveLength(0);
  });

  it("someone else's id is a 404, and a pending or declined one is a 409 not_friends", async () => {
    db.byId = row({ requester_id: 'user_x', addressee_id: 'user_y' });
    expect((await post({ action: 'remove', id: 'fr_1' })).statusCode).toBe(404);
    db.byId = row({ status: 'pending' });
    const pending = await post({ action: 'remove', id: 'fr_1' });
    expect(pending.statusCode).toBe(409);
    expect(pending.body).toMatchObject({ code: 'not_friends' });
    db.byId = row({ status: 'declined' });
    expect((await post({ action: 'remove', id: 'fr_1' })).statusCode).toBe(409);
    expect(sent('delete from')).toHaveLength(0);
  });
});
