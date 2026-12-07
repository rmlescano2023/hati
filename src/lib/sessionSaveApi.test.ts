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
  /** Whether `ownsSession` finds the session, for the open's PATCH. */
  owns: false,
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
    }
    return Promise.resolve({ rows, rowCount: rows.length });
  };
  return {
    getUserId: async () => db.userId,
    ensureUser: async () => {},
    ownsSession: async () => db.owns,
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
  db.owns = false;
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

describe('PUT /api/sessions/:id and the payment details (BR-PD3, BR-PD5, AC-F1.36)', () => {
  const closing = { ...SESSION, status: 'closed', closedAt: '2026-11-02T00:00:00.000Z' };
  const wallet = (id: string) => ({
    id,
    type: 'ewallet',
    provider: 'gcash',
    accountName: 'Ana',
    mobile: '09171234567',
  });
  const storedPayTo = () => {
    const [update] = sent('update expense_sessions');
    expect(update.text).toContain('pay_to = ?::jsonb');
    const json = update.values.find((v) => typeof v === 'string' && v.includes('"member"'));
    return json === undefined ? null : JSON.parse(json as string);
  };

  it('stores only receivers, with only valid methods, when a draft is finished', async () => {
    db.stored = DRAFT;
    // Ben owes Ana, so only Ana is a receiver; Ben's entry and Ana's bad method are dropped.
    const res = await put({
      ...closing,
      payTo: [
        { member: 'Ben', methods: [wallet('pm_b')] },
        { member: 'Ana', methods: [wallet('pm_a'), { id: 'pm_x', type: 'bank' }] },
      ],
    });

    expect(res.statusCode).toBe(200);
    expect(storedPayTo()).toEqual([{ member: 'Ana', methods: [wallet('pm_a')] }]);
  });

  it('keeps a receiver who owes more overall (AC-F1.36a)', async () => {
    db.stored = DRAFT;
    const body = {
      ...closing,
      members: ['Ana', 'Ben', 'Carla'],
      records: [
        {
          id: 'r1',
          date: '2026-11-01',
          payorMode: 'single',
          payors: [{ member: 'Ben', amount: 0 }],
          items: [{ id: 'i1', mode: 'equal', name: 'A', totalPrice: 200, owners: ['Ana', 'Ben'] }],
          createdAt: '2026-11-01T01:00:00.000Z',
        },
        {
          id: 'r2',
          date: '2026-11-01',
          payorMode: 'single',
          payors: [{ member: 'Carla', amount: 0 }],
          items: [
            { id: 'i2', mode: 'equal', name: 'B', totalPrice: 600, owners: ['Ben', 'Carla'] },
          ],
          createdAt: '2026-11-01T02:00:00.000Z',
        },
      ],
      payTo: [
        { member: 'Ana', methods: [wallet('pm_a')] },
        { member: 'Ben', methods: [wallet('pm_b')] },
        { member: 'Carla', methods: [wallet('pm_c')] },
      ],
    };
    await put(body);

    expect(storedPayTo()?.map((e: { member: string }) => e.member)).toEqual(['Ben', 'Carla']);
  });

  it('writes null, and still finishes, when nothing valid is left or none is sent', async () => {
    for (const payTo of [undefined, 'junk', [{ member: 'Ana', methods: [{ nope: 1 }] }]]) {
      db.statements = [];
      db.stored = DRAFT;
      const res = await put({ ...closing, payTo });

      expect(res.statusCode).toBe(200);
      const [update] = sent('update expense_sessions');
      expect(update.text).toContain('pay_to = ?::jsonb');
      expect(update.values.some((v) => typeof v === 'string' && v.includes('"member"'))).toBe(
        false,
      );
      expect(sent('commit')).toHaveLength(1);
    }
  });

  it('writes null for a draft that is saved as a draft', async () => {
    db.stored = DRAFT;
    await put({ ...SESSION, payTo: [{ member: 'Ana', methods: [wallet('pm_a')] }] });

    expect(storedPayTo()).toBeNull();
  });

  it('never mentions pay_to for a stored finished session, whatever the body says', async () => {
    db.stored = CLOSED;
    await put({ ...closing, payTo: [{ member: 'Ana', methods: [wallet('pm_a')] }] });

    const [update] = sent('update expense_sessions');
    expect(update.text).not.toContain('pay_to');
    expect(JSON.stringify(update.values)).not.toContain('pm_a');
  });
});

describe('PATCH /api/sessions/:id never changes the due date', () => {
  const soon = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
  const GUARD = { error: "A due date can't be changed after Finish.", code: 'due_date_final' };

  it('is a 400 due_date_final for any body with a dueDate key, before any database work', async () => {
    const bodies = [
      { dueDate: soon },
      { dueDate: null },
      { dueDate: 'Dec 15' },
      { dueDate: soon, activityAt: '2026-11-05T00:00:00.000Z' },
    ];
    // Once as a stranger and once as the owner, so it is the key that refuses, not access.
    for (const owns of [false, true]) {
      db.owns = owns;
      for (const body of bodies) {
        const res = await patch(body);
        expect(res.statusCode).toBe(400);
        expect(res.body).toEqual(GUARD);
      }
    }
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
    expect(res.body).toEqual({ error: 'Practice sessions are never saved.' });
    expect(db.connects).toBe(0);
  });

  it('still records an open: 204 for the owner, writing activity_at and not due_date', async () => {
    db.owns = true;
    const res = await patch({ activityAt: '2026-11-05T00:00:00.000Z' });

    expect(res.statusCode).toBe(204);
    expect(db.connects).toBe(0);
    const [update] = sent('update expense_sessions');
    expect(update.text).toContain('activity_at = greatest');
    expect(update.text).not.toContain('due_date');
  });

  it('is a 404 for an open on a session the caller does not own', async () => {
    db.owns = false;
    const res = await patch({ activityAt: '2026-11-05T00:00:00.000Z' });

    expect(res.statusCode).toBe(404);
    expect(sent('update expense_sessions')).toHaveLength(0);
  });
});
