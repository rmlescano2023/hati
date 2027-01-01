import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import handler from '../../api/invites';
import { isInviteToken } from './joinedSessions';

/**
 * `POST /api/invites` against a faked database, so the access rules are checked by what SQL it
 * sends and in what order. The tests live here rather than under `api/`, because Vercel would
 * deploy anything there as a function.
 */

const TOKEN = 'abcdefghijklmnopqrstuv';

const db = vi.hoisted(() => ({
  userId: 'user_b' as string | null,
  /** The token the link's update finds already stored, or null when it mints one. */
  existingToken: null as string | null,
  /** Whether the link's update matches a row at all (owner, closed). */
  linkMatches: true,
  /** The send form's friendship lookup: the friend's account, or null for none. */
  friend: 'user_f' as string | null,
  /** The token lookup's row, or none. */
  lookup: null as Record<string, unknown> | null,
  dates: [] as { date: string }[],
  joiners: [] as { user_id: string; member: string }[],
  /** The session's purchases and confirmed payments, which decide whether any line is unpaid. */
  recordRows: [] as Record<string, unknown>[],
  paymentRows: [] as Record<string, unknown>[],
  statements: [] as { text: string; values: unknown[] }[],
  loaded: [] as unknown[][],
}));

/** Ana paid ₱300 for all three members, so Ben and Carla each owe her ₱100. */
const RECORD_ROWS = [
  {
    id: 'rec_1',
    date: '2026-11-01',
    payor_mode: 'single',
    payors: [{ member: 'Ana', amount: 0 }],
    items: [
      { id: 'i1', mode: 'equal', name: 'Dinner', totalPrice: 300, owners: ['Ana', 'Ben', 'Carla'] },
    ],
    created_at: new Date('2026-11-01T02:00:00.000Z'),
  },
];
const PAYMENT_ROWS = [
  {
    id: 'p1',
    debtor: 'Ben',
    creditor: 'Ana',
    amount_cents: 10000,
    created_at: new Date('2026-11-03'),
  },
  {
    id: 'p2',
    debtor: 'Carla',
    creditor: 'Ana',
    amount_cents: 10000,
    created_at: new Date('2026-11-03'),
  },
];

vi.mock('../../api/_shared.js', () => {
  // Built inside the factory, which is hoisted above the constants.
  const ownedSession = () => ({
    id: 'session_1',
    status: 'closed',
    members: ['Ana', 'Ben', 'Carla'],
    records: db.recordRows.map((r) => ({
      id: r.id,
      date: r.date,
      payorMode: r.payor_mode,
      payors: r.payors,
      items: r.items,
      createdAt: String(r.created_at),
    })),
    payments: db.paymentRows.map((p) => ({
      id: p.id,
      debtor: p.debtor,
      creditor: p.creditor,
      amountCents: p.amount_cents,
      createdAt: String(p.created_at),
    })),
  });
  const sql = (strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.join('?').replace(/\s+/g, ' ').trim();
    db.statements.push({ text, values });
    let rows: unknown[] = [];
    if (text.startsWith('update expense_sessions set invite_token') && text.includes('case when')) {
      const [reset, fresh] = values as [boolean, string];
      const token = reset || db.existingToken === null ? fresh : db.existingToken;
      rows = db.linkMatches ? [{ invite_token: token }] : [];
    } else if (text.startsWith('update expense_sessions set invite_token')) {
      // The send form's coalescing update.
      rows = [{ invite_token: db.existingToken ?? (values[0] as string) }];
    } else if (text.includes('where s.invite_token') || text.includes('where s.id = ?')) {
      rows = db.lookup ? [db.lookup] : [];
    } else if (text.includes('from friendships')) {
      rows = db.friend ? [{ friend: db.friend }] : [];
    } else if (text.startsWith('select date::text')) {
      rows = db.dates;
    } else if (text.startsWith('select r.id, r.date::text')) {
      rows = db.recordRows;
    } else if (
      text.startsWith('select id, debtor, creditor, amount_cents, created_at from session_payments')
    ) {
      rows = db.paymentRows;
    } else if (text.startsWith('select user_id, member from session_participants')) {
      rows = db.joiners;
    }
    return Promise.resolve({ rows, rowCount: rows.length });
  };
  return {
    getUserId: async () => db.userId,
    ensureUser: async () => {
      db.statements.push({ text: 'ensureUser', values: [] });
    },
    iso: (v: Date | string) => (v instanceof Date ? v.toISOString() : String(v)),
    loadSessions: async (...args: unknown[]) => {
      db.statements.push({ text: 'loadSessions', values: args });
      return db.loaded.length > 0
        ? db.loaded
        : [{ ...ownedSession(), participants: [{ member: 'Ben', name: 'Benny', joinedAt: 'x' }] }];
    },
    pool: {
      sql,
      connect: async () => ({ sql, release: () => {} }),
    },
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

async function call(body: unknown, over: Record<string, unknown> = {}) {
  const res = response();
  const req = { method: 'POST', query: {}, headers: {}, body, ...over };
  await handler(req as unknown as VercelRequest, res as unknown as VercelResponse);
  return res;
}

const sent = (prefix: string) => db.statements.filter((s) => s.text.startsWith(prefix));
const order = () => db.statements.map((s) => s.text.split(' ').slice(0, 3).join(' '));

const lookupRow = (over: Record<string, unknown> = {}) => ({
  id: 'session_1',
  user_id: 'user_a',
  name: 'Bali Trip',
  created_at: new Date('2026-11-01T00:00:00.000Z'),
  closed_at: new Date('2026-11-02T00:00:00.000Z'),
  members: ['Ana', 'Ben', 'Carla'],
  me: 'Ana',
  organizer_name: 'Ana',
  organizer_nicknames: [],
  ...over,
});

beforeEach(() => {
  db.userId = 'user_b';
  db.existingToken = null;
  db.linkMatches = true;
  db.friend = 'user_f';
  db.lookup = lookupRow();
  db.dates = [{ date: '2026-11-01' }];
  db.joiners = [];
  db.recordRows = RECORD_ROWS;
  db.paymentRows = [];
  db.statements = [];
  db.loaded = [];
});

describe('POST /api/invites: the link', () => {
  it('scopes the update to the session, the signed-in user and a finished session', async () => {
    db.userId = 'user_a';
    await call({ sessionId: 'session_1' });
    const [update] = sent('update expense_sessions');
    expect(update.text).toContain("status = 'closed'");
    expect(update.values).toContain('session_1');
    expect(update.values).toContain('user_a');
  });

  it('is a 404 when no row matches: another account, a participant, a draft, a deleted session', async () => {
    db.linkMatches = false;
    const res = await call({ sessionId: 'session_1' });
    expect(res.statusCode).toBe(404);
    expect(res.body).toEqual({ error: 'No such session.' });
    // The session is read once, to check it is the caller's and still unpaid; the update then finds no row.
    expect(sent('loadSessions')).toHaveLength(1);
    expect(sent('update expense_sessions')).toHaveLength(1);
  });

  it('returns a minted token and the participants', async () => {
    db.userId = 'user_a';
    const res = await call({ sessionId: 'session_1' });
    expect(res.statusCode).toBe(200);
    const body = res.body as { token: string; participants: unknown[] };
    expect(isInviteToken(body.token)).toBe(true);
    expect(body.participants).toEqual([{ member: 'Ben', name: 'Benny', joinedAt: 'x' }]);
  });

  it('keeps the stored token when asked again, and sends the reset branch on a reset', async () => {
    db.userId = 'user_a';
    db.existingToken = TOKEN;
    expect((await call({ sessionId: 'session_1' })).body).toMatchObject({ token: TOKEN });
    expect(sent('update expense_sessions')[0].values[0]).toBe(false);

    const reset = await call({ sessionId: 'session_1', reset: true });
    expect(sent('update expense_sessions')[1].values[0]).toBe(true);
    expect((reset.body as { token: string }).token).not.toBe(TOKEN);
  });

  it('is organizer-only: it takes no transaction', async () => {
    await call({ sessionId: 'session_1' });
    expect(sent('begin')).toHaveLength(0);
  });
});

describe('POST /api/invites: preview', () => {
  it('is a 404 with dead_link for an unknown token', async () => {
    db.lookup = null;
    const res = await call({ token: TOKEN });
    expect(res.statusCode).toBe(404);
    expect(res.body).toEqual({ error: "This link doesn't work any more.", code: 'dead_link' });
  });

  it('tells the organizer it is their own session', async () => {
    db.userId = 'user_a';
    const res = await call({ token: TOKEN });
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ outcome: 'own', sessionId: 'session_1', title: 'Bali Trip' });
  });

  it('tells a participant they already joined, and as whom', async () => {
    db.joiners = [{ user_id: 'user_b', member: 'Ben' }];
    const res = await call({ token: TOKEN });
    expect(res.body).toEqual({
      outcome: 'already',
      sessionId: 'session_1',
      title: 'Bali Trip',
      member: 'Ben',
    });
  });

  it("offers anyone else the session without listing the organizer's member, labelling the claimed ones", async () => {
    db.joiners = [{ user_id: 'user_c', member: 'Carla' }];
    const res = await call({ token: TOKEN });
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({
      outcome: 'open',
      preview: {
        sessionId: 'session_1',
        title: 'Bali Trip',
        closedAt: '2026-11-02T00:00:00.000Z',
        members: ['Ben', 'Carla'],
        memberCount: 3,
        onHati: ['Carla'],
        organizerName: 'Ana',
      },
    });
  });

  it('never carries payment details, and never selects pay_to (AC-F1.37)', async () => {
    const res = await call({ token: TOKEN });
    expect(JSON.stringify(res.body)).not.toContain('payTo');
    expect(db.statements.some((s) => s.text.includes('pay_to'))).toBe(false);
  });

  it('does not list an organizer whose member is only a profile-name match, and refuses it', async () => {
    db.lookup = lookupRow({ me: null, organizer_name: 'Ana', organizer_nicknames: [] });
    const preview = await call({ token: TOKEN });
    expect((preview.body as { preview: { members: string[] } }).preview.members).toEqual([
      'Ben',
      'Carla',
    ]);
    const join = await call({ token: TOKEN, member: 'Ana' });
    expect(join.statusCode).toBe(409);
    expect(join.body).toMatchObject({ code: 'taken' });
    expect(sent('insert into session_participants')).toHaveLength(0);
  });

  it('lists everyone when the organizer is not in the session, or only a nickname matches', async () => {
    db.lookup = lookupRow({ me: '', organizer_name: 'Ana' });
    expect(
      ((await call({ token: TOKEN })).body as { preview: { members: string[] } }).preview.members,
    ).toEqual(['Ana', 'Ben', 'Carla']);
    db.lookup = lookupRow({ me: null, organizer_name: 'Zed', organizer_nicknames: ['Ana'] });
    expect(
      ((await call({ token: TOKEN })).body as { preview: { members: string[] } }).preview.members,
    ).toEqual(['Ana', 'Ben', 'Carla']);
  });

  it('only reads a finished session by its token, and takes no lock or transaction', async () => {
    await call({ token: TOKEN });
    const [lookup] = db.statements.filter((s) => s.text.includes('where s.invite_token'));
    expect(lookup.text).toContain("s.status = 'closed'");
    expect(lookup.values).toEqual([TOKEN]);
    expect(db.statements.some((s) => s.text.includes('for update'))).toBe(false);
    expect(sent('begin')).toHaveLength(0);
    expect(sent('ensureUser')).toHaveLength(0);
  });
});

describe('POST /api/invites: join', () => {
  it('locks first, reads who has joined, inserts, then commits, in that order', async () => {
    const res = await call({ token: TOKEN, member: 'Ben' });
    expect(res.statusCode).toBe(201);
    expect(res.body).toMatchObject({ outcome: 'joined' });
    expect(order()).toEqual([
      'ensureUser',
      'begin',
      'select s.id, s.user_id,',
      'select date::text as',
      'select user_id, member',
      'select r.id, r.date::text',
      'select id, debtor,',
      'insert into session_participants',
      'insert into notifications',
      'delete from notifications',
      'commit',
      'loadSessions',
    ]);
    const lookup = db.statements.find((s) => s.text.includes('where s.invite_token'))!;
    expect(lookup.text).toMatch(/for update of s$/);
    expect(sent('insert into session_participants')[0].values).toEqual([
      'session_1',
      'user_b',
      'Ben',
    ]);
  });

  it('tells the organizer who joined and as whom, in the join transaction (AC-F2.3)', async () => {
    await call({ token: TOKEN, member: 'Ben' });
    const [note] = sent('insert into notifications');
    // id, recipient, type, actor, session, data
    expect(note.values.slice(1, 5)).toEqual(['user_a', 'member_joined', 'user_b', 'session_1']);
    expect(JSON.parse(note.values[5] as string)).toEqual({ title: 'Bali Trip', member: 'Ben' });
    expect(order().indexOf('insert into notifications')).toBeLessThan(order().indexOf('commit'));
    expect(note.text).toContain('clock_timestamp()');
  });

  it('writes no notification for an outcome that is not a join (AC-F2.23)', async () => {
    db.lookup = lookupRow({ user_id: 'user_b' });
    await call({ token: TOKEN, member: 'Ben' });
    db.joiners = [{ user_id: 'user_c', member: 'Carla' }];
    await call({ token: TOKEN, member: 'Carla' });
    expect(sent('insert into notifications')).toHaveLength(0);
  });

  it('runs ensureUser before the transaction begins', async () => {
    await call({ token: TOKEN, member: 'Ben' });
    expect(order().indexOf('ensureUser')).toBeLessThan(order().indexOf('begin'));
  });

  it('reads the joined session back as the participant, narrowed to this one', async () => {
    await call({ token: TOKEN, member: 'Ben' });
    expect(sent('loadSessions')[0].values).toEqual(['user_b', 'session_1', true]);
  });

  it.each([
    ['a member someone has claimed', 'Carla', [{ user_id: 'user_c', member: 'Carla' }]],
    ["the organizer's own member", 'Ana', []],
    ['a name that is not a member', 'Zed', []],
  ])(
    'is a 409 taken, with a fresh preview and no insert, for %s',
    async (_what, member, joiners) => {
      db.joiners = joiners;
      const res = await call({ token: TOKEN, member });
      expect(res.statusCode).toBe(409);
      expect(res.body).toMatchObject({ code: 'taken', preview: { sessionId: 'session_1' } });
      expect(sent('insert into session_participants')).toHaveLength(0);
      expect(sent('commit')).toHaveLength(0);
      expect(sent('rollback')).toHaveLength(1);
    },
  );

  it('is a 404 dead_link for a dead token, and rolls back', async () => {
    db.lookup = null;
    const res = await call({ token: TOKEN, member: 'Ben' });
    expect(res.statusCode).toBe(404);
    expect(res.body).toMatchObject({ code: 'dead_link' });
    expect(sent('rollback')).toHaveLength(1);
  });

  it('answers own and already without inserting', async () => {
    db.userId = 'user_a';
    expect((await call({ token: TOKEN, member: 'Ben' })).body).toMatchObject({ outcome: 'own' });
    db.userId = 'user_b';
    db.joiners = [{ user_id: 'user_b', member: 'Ben' }];
    expect((await call({ token: TOKEN, member: 'Carla' })).body).toMatchObject({
      outcome: 'already',
    });
    expect(sent('insert into session_participants')).toHaveLength(0);
  });
});

describe('POST /api/invites: join answers a sent invitation (AC-F2.17)', () => {
  it("deletes the joiner's unread session_invite for that session before it commits", async () => {
    await call({ token: TOKEN, member: 'Ben' });
    const [del] = sent('delete from notifications');
    expect(del.text).toContain("type = 'session_invite'");
    expect(del.text).toContain('read_at is null');
    expect(del.values).toEqual(['user_b', 'session_1']);
  });
});

describe('POST /api/invites: send to a friend (US-F4.5)', () => {
  const body = { sessionId: 'session_1', friendId: 'fr_abc', member: 'Ben' };
  const asOwner = () => {
    db.userId = 'user_a';
  };

  it('locks the owned finished session, mints the token, replaces the unread invite and notifies once', async () => {
    asOwner();
    const res = await call(body);
    expect(res.statusCode).toBe(201);
    expect(res.body).toEqual({ sent: true });
    const lookup = db.statements.find((s) => s.text.includes('where s.id = ?'))!;
    expect(lookup.text).toContain("status = 'closed'");
    expect(lookup.text).toMatch(/for update of s$/);
    expect(lookup.values).toEqual(['session_1', 'user_a']);
    const [coalesce] = sent('update expense_sessions');
    expect(coalesce.text).toContain('coalesce(invite_token');
    const [del] = sent('delete from notifications');
    expect(del.values).toEqual(['user_f', 'session_1']);
    const notes = sent('insert into notifications');
    expect(notes).toHaveLength(1);
    expect(notes[0].values[1]).toBe('user_f');
    expect(notes[0].values[2]).toBe('session_invite');
    expect(JSON.parse(notes[0].values[5] as string)).toMatchObject({ member: 'Ben' });
    // The delete comes before the insert, so a re-send replaces rather than adds.
    expect(order().indexOf('delete from notifications')).toBeLessThan(
      order().indexOf('insert into notifications'),
    );
    expect(sent('commit')).toHaveLength(1);
  });

  it('keeps the stored token, so an earlier link and the sent one are the same', async () => {
    asOwner();
    db.existingToken = TOKEN;
    await call(body);
    const note = sent('insert into notifications')[0];
    expect(JSON.parse(note.values[5] as string).token).toBe(TOKEN);
  });

  it('is a 404 for a session that is not the caller\'s, a draft or gone', async () => {
    asOwner();
    db.lookup = null;
    const res = await call(body);
    expect(res.statusCode).toBe(404);
    expect(res.body).toEqual({ error: 'No such session.' });
    expect(sent('insert into notifications')).toHaveLength(0);
  });

  it('is a 404 not_friend when the friendship is not accepted, or is gone after a removal', async () => {
    asOwner();
    db.friend = null;
    const res = await call(body);
    expect(res.statusCode).toBe(404);
    expect(res.body).toMatchObject({ code: 'not_friend' });
    expect(sent('insert into notifications')).toHaveLength(0);
    expect(sent('rollback')).toHaveLength(1);
  });

  it('refuses when every line is paid', async () => {
    asOwner();
    db.paymentRows = PAYMENT_ROWS;
    const res = await call(body);
    expect(res.statusCode).toBe(409);
    expect(res.body).toMatchObject({ code: 'all_paid' });
  });

  it('refuses when the friend has already joined', async () => {
    asOwner();
    db.joiners = [{ user_id: 'user_f', member: 'Carla' }];
    const res = await call(body);
    expect(res.statusCode).toBe(409);
    expect(res.body).toMatchObject({ code: 'already_joined' });
  });

  it('refuses a taken member, with the participants so "As" can refresh', async () => {
    asOwner();
    db.joiners = [{ user_id: 'user_x', member: 'Ben' }];
    const res = await call(body);
    expect(res.statusCode).toBe(409);
    expect(res.body).toMatchObject({ code: 'taken' });
    expect((res.body as { participants: unknown[] }).participants).toHaveLength(1);
    expect(sent('insert into notifications')).toHaveLength(0);
  });

  it("refuses the organizer's own member and a name that is not on the session", async () => {
    asOwner();
    expect((await call({ ...body, member: 'Ana' })).body).toMatchObject({ code: 'taken' });
    expect((await call({ ...body, member: 'Zed' })).body).toMatchObject({ code: 'taken' });
  });

  it('reads no payment details and returns no account id', async () => {
    asOwner();
    const res = await call(body);
    expect(JSON.stringify(res.body)).not.toContain('user_');
    expect(db.statements.some((s) => s.text.includes('pay_methods'))).toBe(false);
  });
});

describe('POST /api/invites: the request', () => {
  it('is a 401 without a user, and touches no database', async () => {
    db.userId = null;
    const res = await call({ token: TOKEN });
    expect(res.statusCode).toBe(401);
    expect(db.statements).toHaveLength(0);
  });

  it('is a 405 with Allow: POST for any other method', async () => {
    const res = await call(undefined, { method: 'GET' });
    expect(res.statusCode).toBe(405);
    expect(res.headers.Allow).toBe('POST');
  });

  it('is a 400 for a malformed body', async () => {
    const res = await call({ token: 'short' });
    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({ error: 'Malformed invite request.' });
    expect(db.statements).toHaveLength(0);
  });

  it('reads a JSON string body', async () => {
    const res = await call(JSON.stringify({ token: TOKEN }));
    expect(res.statusCode).toBe(200);
  });

  it('never reads a token from the query string', async () => {
    const res = await call({}, { query: { token: TOKEN, member: 'Ben' } });
    expect(res.statusCode).toBe(400);
    expect(db.statements).toHaveLength(0);
  });
});

describe('the link expires once every line is paid (PR 4, BR-L1)', () => {
  it('refuses to get, mint or reset a link for a fully paid session, and writes nothing', async () => {
    db.userId = 'user_a';
    db.paymentRows = PAYMENT_ROWS;
    for (const body of [{ sessionId: 'session_1' }, { sessionId: 'session_1', reset: true }]) {
      const res = await call(body);
      expect(res.statusCode).toBe(409);
      expect(res.body).toEqual({
        error: 'Everyone has paid, so the invite link no longer works.',
        code: 'all_paid',
      });
    }
    expect(sent('update expense_sessions')).toHaveLength(0);
  });

  it('still mints for a session with an unpaid line, and reads the session once', async () => {
    db.userId = 'user_a';
    const res = await call({ sessionId: 'session_1' });
    expect(res.statusCode).toBe(200);
    expect(sent('loadSessions')).toHaveLength(1);
  });

  it('answers paid, and nothing about the session, to an outsider with a fully paid session', async () => {
    db.paymentRows = PAYMENT_ROWS;
    const res = await call({ token: TOKEN });
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ outcome: 'paid' });
  });

  it('still tells the organizer own and a member already, whatever is paid (AC-H11.5)', async () => {
    db.paymentRows = PAYMENT_ROWS;
    db.userId = 'user_a';
    expect((await call({ token: TOKEN })).body).toMatchObject({ outcome: 'own' });
    db.userId = 'user_b';
    db.joiners = [{ user_id: 'user_b', member: 'Ben' }];
    expect((await call({ token: TOKEN })).body).toMatchObject({ outcome: 'already' });
  });

  it('is open again after an undo makes a line unpaid, with the same token (Q1)', async () => {
    db.paymentRows = PAYMENT_ROWS;
    expect((await call({ token: TOKEN })).body).toEqual({ outcome: 'paid' });
    db.paymentRows = PAYMENT_ROWS.slice(0, 1);
    expect((await call({ token: TOKEN })).body).toMatchObject({ outcome: 'open' });
  });

  it('is open while a line between two other members is unpaid, though the organizer is paid', async () => {
    // Ben owes Ana ₱100 (paid) and Carla owes Ana ₱100 (unpaid): Ana's own lines are not all paid,
    // and a session with any unpaid pair stays open for a new joiner.
    db.paymentRows = PAYMENT_ROWS.slice(0, 1);
    expect((await call({ token: TOKEN })).body).toMatchObject({ outcome: 'open' });
  });

  it('treats a session with no pairs as paid', async () => {
    db.recordRows = [
      {
        ...RECORD_ROWS[0],
        items: [{ id: 'i1', mode: 'equal', name: 'Dinner', totalPrice: 100, owners: ['Ana'] }],
      },
    ];
    expect((await call({ token: TOKEN })).body).toEqual({ outcome: 'paid' });
  });

  it('rolls back a join into a fully paid session, with no insert, reading the ledger on the transaction', async () => {
    db.paymentRows = PAYMENT_ROWS;
    const res = await call({ token: TOKEN, member: 'Ben' });
    expect(res.body).toEqual({ outcome: 'paid' });
    expect(sent('insert into session_participants')).toHaveLength(0);
    expect(sent('rollback')).toHaveLength(1);
    const names = db.statements.map((s) => s.text.split(' ').slice(0, 3).join(' '));
    expect(names.indexOf('begin')).toBeLessThan(names.indexOf('select r.id, r.date::text'));
  });
});
