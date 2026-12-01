import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import handler from '../../api/sessions/[id]';

/**
 * The `PUT` handler against a faked database, so the rule that a save never
 * creates a session is checked by what SQL it sends. The tests live here
 * rather than under `api/`, because Vercel would deploy anything there as a
 * function.
 */

type Statement = { text: string; values: unknown[] };

const db = vi.hoisted(() => ({
  userId: 'user_a' as string | null,
  /** The stored row the locking `select … for update` finds, or none. */
  stored: null as { status: string; members: string[]; me: string | null } | null,
  /** The members other accounts have joined as. */
  claimed: [] as string[],
  /** How the caller relates to the session `lockSessionRole` finds: null is no relation at all. */
  access: { role: 'owner' } as { role: 'owner' } | { role: 'participant'; member: string } | null,
  /** The status the due-date PATCH reads back. */
  status: 'closed',
  /** Whether `ownsSession` finds the session, for the open's PATCH. */
  owns: false,
  locks: 0,
  connects: 0,
  statements: [] as Statement[],
}));

vi.mock('../../api/_shared.js', () => {
  const sql = (strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.join('?').replace(/\s+/g, ' ').trim();
    db.statements.push({ text, values });
    let rows: unknown[] = [];
    if (text.startsWith('select status, members, me from expense_sessions')) {
      rows = db.stored ? [db.stored] : [];
    } else if (text.startsWith('select member from session_participants')) {
      rows = db.claimed.map((member) => ({ member }));
    } else if (text.startsWith('select status from expense_sessions')) {
      rows = [{ status: db.status }];
    }
    return Promise.resolve({ rows, rowCount: rows.length });
  };
  return {
    getUserId: async () => db.userId,
    ensureUser: async () => {},
    ownsSession: async () => db.owns,
    lockSessionRole: async () => {
      db.locks += 1;
      return db.access;
    },
    pool: {
      sql,
      connect: async () => {
        db.connects += 1;
        return { sql, release: () => {} };
      },
    },
  };
});

function response() {
  const res = {
    statusCode: 0,
    body: undefined as unknown,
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
    setHeader() {
      return res;
    },
  };
  return res;
}

const SESSION = {
  status: 'draft',
  createdAt: '2026-11-01T00:00:00.000Z',
  closedAt: null,
  members: ['Ana', 'Ben'],
  name: 'Trip',
  activityAt: '2026-11-02T00:00:00.000Z',
  records: [
    {
      id: 'r1',
      date: '2026-11-01',
      payorMode: 'single',
      payors: [{ member: 'Ana', amount: 0 }],
      items: [{ id: 'i1', mode: 'equal', name: 'Lunch', totalPrice: 100, owners: ['Ana', 'Ben'] }],
      createdAt: '2026-11-01T01:00:00.000Z',
    },
    {
      id: 'r2',
      date: '2026-11-01',
      payorMode: 'single',
      payors: [{ member: 'Ben', amount: 0 }],
      items: [],
      createdAt: '2026-11-01T02:00:00.000Z',
    },
  ],
};

async function put(body: unknown = SESSION) {
  const res = response();
  const req = { method: 'PUT', query: { id: 's1' }, headers: {}, body };
  await handler(req as unknown as VercelRequest, res as unknown as VercelResponse);
  return res;
}

async function patch(body: unknown, id = 's1') {
  const res = response();
  const req = { method: 'PATCH', query: { id }, headers: {}, body };
  await handler(req as unknown as VercelRequest, res as unknown as VercelResponse);
  return res;
}

const sent = (prefix: string) => db.statements.filter((s) => s.text.startsWith(prefix));

const DRAFT = { status: 'draft', members: [], me: null };
const CLOSED = { status: 'closed', members: ['Ana', 'Ben'], me: 'Ana' };

beforeEach(() => {
  db.userId = 'user_a';
  db.stored = null;
  db.claimed = [];
  db.access = { role: 'owner' };
  db.status = 'closed';
  db.owns = false;
  db.locks = 0;
  db.connects = 0;
  db.statements = [];
});

describe('PUT /api/sessions/:id', () => {
  it('is a 404 that writes nothing when no row of the caller has this id', async () => {
    db.stored = null;
    const res = await put();

    expect(res.statusCode).toBe(404);
    expect(res.body).toEqual({ error: 'No such session.' });
    expect(sent('rollback')).toHaveLength(1);
    expect(sent('commit')).toHaveLength(0);
    expect(sent('insert into expense_sessions')).toHaveLength(0);
    expect(db.statements.filter((s) => s.text.includes('purchase_records'))).toHaveLength(0);
  });

  it('locks and reads the stored row of the caller first, scoped to both ids', async () => {
    db.stored = DRAFT;
    await put();

    const [lock] = sent('select status, members, me from expense_sessions');
    expect(lock.text).toMatch(/for update$/);
    expect(lock.values).toEqual(['s1', 'user_a']);
    expect(db.statements[1]).toBe(lock);
  });

  it('scopes the update to both the session id and the signed-in user', async () => {
    db.stored = DRAFT;
    await put();

    const [update] = sent('update expense_sessions');
    expect(update).toBeDefined();
    expect(update.values).toContain('s1');
    expect(update.values).toContain('user_a');
  });

  it('updates an owned session and replaces its records', async () => {
    db.stored = DRAFT;
    const res = await put();

    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ id: 's1', name: 'Trip', members: ['Ana', 'Ben'] });
    expect(sent('delete from purchase_records')).toHaveLength(1);
    expect(sent('insert into purchase_records')).toHaveLength(2);
    expect(sent('commit')).toHaveLength(1);
  });

  it('never inserts a session, found or not', async () => {
    for (const stored of [null, DRAFT, CLOSED]) {
      db.stored = stored;
      await put();
    }
    expect(sent('insert into expense_sessions')).toHaveLength(0);
  });

  it('is a 401 without a user, and touches no database', async () => {
    db.userId = null;
    const res = await put();

    expect(res.statusCode).toBe(401);
    expect(db.statements).toHaveLength(0);
    expect(db.connects).toBe(0);
  });

  it('is a 400 for a malformed body, and touches no database', async () => {
    const res = await put(['not', 'a', 'session']);

    expect(res.statusCode).toBe(400);
    expect(db.statements).toHaveLength(0);
    expect(db.connects).toBe(0);
  });
});

describe('PUT /api/sessions/:id on a finished session (BR-R1, E1-17)', () => {
  const closed = { ...SESSION, status: 'closed', closedAt: '2026-11-02T00:00:00.000Z' };

  it('sends no purchase_records statement, and never touches status, members or closed_at', async () => {
    db.stored = CLOSED;
    const res = await put({ ...closed, members: ['Zed'], records: [] });

    expect(res.statusCode).toBe(200);
    expect(db.statements.filter((s) => s.text.includes('purchase_records'))).toHaveLength(0);
    const [update] = sent('update expense_sessions');
    expect(update.text).toContain('name = ?');
    expect(update.text).toContain('activity_at = greatest');
    expect(update.text).toContain('me = ?');
    expect(update.text).not.toMatch(/status\s*=/);
    expect(update.text).not.toContain('members');
    expect(update.text).not.toContain('closed_at');
    expect(update.text).not.toContain('finished_with_collection');
    expect(sent('commit')).toHaveLength(1);
  });

  it('still takes a pick of an unclaimed member', async () => {
    db.stored = CLOSED;
    db.claimed = [];
    await put({ ...closed, me: 'Ben' });
    expect(sent('update expense_sessions')[0].values).toContain('Ben');
  });

  it('keeps the stored pick when the body names a member someone has joined as', async () => {
    db.stored = CLOSED;
    db.claimed = ['Ben'];
    await put({ ...closed, me: 'Ben' });
    const [update] = sent('update expense_sessions');
    expect(update.values).not.toContain('Ben');
    expect(update.values).toContain('Ana');
  });

  it('takes a draft save as before when the stored row is a draft, even if the body says closed', async () => {
    db.stored = DRAFT;
    await put(closed);
    expect(sent('delete from purchase_records')).toHaveLength(1);
    expect(sent('select member from session_participants')).toHaveLength(0);
  });
});

describe('PUT /api/sessions/:id and the due date', () => {
  const closing = { ...SESSION, status: 'closed', closedAt: '2026-11-02T00:00:00.000Z' };
  /** A date well inside the server's range whatever day the tests run. */
  const soon = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);

  it('writes a due date when a draft is finished', async () => {
    db.stored = DRAFT;
    const res = await put({ ...closing, dueDate: soon });

    expect(res.statusCode).toBe(200);
    const [update] = sent('update expense_sessions');
    expect(update.text).toContain('due_date = ?::date');
    expect(update.values).toContain(soon);
  });

  it('writes none, and still finishes, when the date is out of range or malformed', async () => {
    for (const dueDate of ['2001-01-01', '2999-01-01', '2026-02-30', 'Dec 15', 5]) {
      db.statements = [];
      db.stored = DRAFT;
      const res = await put({ ...closing, dueDate });

      expect(res.statusCode).toBe(200);
      const [update] = sent('update expense_sessions');
      expect(update.values).not.toContain(dueDate);
      expect(update.values).toContain(null);
      expect(sent('commit')).toHaveLength(1);
    }
  });

  it('writes null for a draft that is saved as a draft, even when the body has a date', async () => {
    db.stored = DRAFT;
    await put({ ...SESSION, dueDate: soon });

    const [update] = sent('update expense_sessions');
    expect(update.text).toContain('due_date = ?::date');
    expect(update.values).not.toContain(soon);
  });

  it('never mentions due_date for a stored finished session, whatever the body says', async () => {
    db.stored = CLOSED;
    await put({ ...closing, dueDate: soon });

    const [update] = sent('update expense_sessions');
    expect(update.text).not.toContain('due_date');
    expect(update.values).not.toContain(soon);
  });
});

describe('PATCH /api/sessions/:id with a due date', () => {
  const soon = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);

  it('sets the date of a finished session for its organizer', async () => {
    const res = await patch({ dueDate: soon });

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ dueDate: soon });
    const [update] = sent('update expense_sessions');
    expect(update.text).toBe(
      'update expense_sessions set due_date = ?::date where id = ? and user_id = ?',
    );
    expect(update.values).toEqual([soon, 's1', 'user_a']);
    expect(update.text).not.toContain('activity_at');
    expect(sent('commit')).toHaveLength(1);
    expect(sent('rollback')).toHaveLength(0);
  });

  it('removes it with null, whatever the range', async () => {
    const res = await patch({ dueDate: null });

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ dueDate: null });
    expect(sent('update expense_sessions')[0].values).toEqual([null, 's1', 'user_a']);
  });

  it('is the same 200 when the same date is sent again', async () => {
    expect((await patch({ dueDate: soon })).statusCode).toBe(200);
    expect((await patch({ dueDate: soon })).statusCode).toBe(200);
  });

  it('is a 403 organizer_only for a participant, and writes nothing', async () => {
    db.access = { role: 'participant', member: 'Ben' };
    const res = await patch({ dueDate: soon });

    expect(res.statusCode).toBe(403);
    expect(res.body).toEqual({
      error: 'Only the organizer can change the due date.',
      code: 'organizer_only',
    });
    expect(sent('update expense_sessions')).toHaveLength(0);
    expect(sent('rollback')).toHaveLength(1);
    expect(sent('commit')).toHaveLength(0);
  });

  it('is a 404 for an account with no relation to the session, and writes nothing', async () => {
    db.access = null;
    const res = await patch({ dueDate: soon });

    expect(res.statusCode).toBe(404);
    expect(res.body).toEqual({ error: 'No such session.' });
    expect(sent('update expense_sessions')).toHaveLength(0);
    expect(sent('rollback')).toHaveLength(1);
  });

  it('is a 409 not_finished for a draft, and writes nothing', async () => {
    db.status = 'draft';
    const res = await patch({ dueDate: soon });

    expect(res.statusCode).toBe(409);
    expect(res.body).toEqual({ error: "This session isn't finished yet.", code: 'not_finished' });
    expect(sent('update expense_sessions')).toHaveLength(0);
    expect(sent('rollback')).toHaveLength(1);
  });

  it('is a 400 before any database work for a malformed or out-of-range date', async () => {
    for (const dueDate of [
      '2001-01-01',
      '2999-01-01',
      '2026-02-30',
      'Dec 15',
      '20261215',
      '',
      5,
      {},
    ]) {
      const res = await patch({ dueDate });
      expect(res.statusCode).toBe(400);
      expect(res.body).toEqual({ error: "That due date isn't valid." });
    }
    expect(
      (await patch({ dueDate: soon, activityAt: '2026-11-01T00:00:00.000Z' })).statusCode,
    ).toBe(400);
    expect(db.connects).toBe(0);
    expect(db.statements).toHaveLength(0);
  });

  it('is a 401 without a user, and touches no database', async () => {
    db.userId = null;
    const res = await patch({ dueDate: soon });

    expect(res.statusCode).toBe(401);
    expect(db.connects).toBe(0);
    expect(db.statements).toHaveLength(0);
  });

  it('is a 400 for a practice session id', async () => {
    const res = await patch({ dueDate: soon }, 'practice_1');

    expect(res.statusCode).toBe(400);
    expect(db.connects).toBe(0);
  });

  it('leaves the open write alone: an activity body never takes the lock', async () => {
    db.owns = true;
    const res = await patch({ activityAt: '2026-11-05T00:00:00.000Z' });

    expect(res.statusCode).toBe(204);
    expect(db.locks).toBe(0);
    expect(db.connects).toBe(0);
    expect(sent('update expense_sessions')[0].text).toContain('activity_at = greatest');
  });
});
