import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import handler from '../../api/contacts';

/** `/api/contacts` against a faked database: every statement must be scoped to the caller. */

const db = vi.hoisted(() => ({
  userId: 'user_a' as string | null,
  /** Ids the caller does not own: the upsert returns no row for them. */
  foreign: [] as string[],
  /** A name whose insert raises a unique violation. */
  clash: null as string | null,
  total: 1,
  list: [] as Record<string, unknown>[],
  statements: [] as { text: string; values: unknown[] }[],
}));

vi.mock('../../api/_shared.js', () => {
  const sql = (strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.join('?').replace(/\s+/g, ' ').trim();
    db.statements.push({ text, values });
    if (text.startsWith('insert into contacts')) {
      if (db.clash !== null && values.includes(db.clash)) {
        return Promise.reject(Object.assign(new Error('duplicate'), { code: '23505' }));
      }
      const rows = db.foreign.includes(values[0] as string) ? [] : [{ id: values[0] }];
      return Promise.resolve({ rows, rowCount: rows.length });
    }
    let rows: unknown[] = [];
    if (text.startsWith('select count(*)')) rows = [{ n: db.total }];
    else if (text.startsWith('select id, name')) rows = db.list;
    return Promise.resolve({ rows, rowCount: rows.length });
  };
  return {
    getUserId: async () => db.userId,
    ensureUser: async () => {},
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

async function call(method: string, body?: unknown, query: Record<string, unknown> = {}) {
  const res = response();
  await handler(
    { method, query, headers: {}, body } as unknown as VercelRequest,
    res as unknown as VercelResponse,
  );
  return res;
}

const wallet = {
  id: 'pm_1',
  type: 'ewallet',
  provider: 'gcash',
  accountName: 'Dino',
  mobile: '09171234567',
};
const contact = (id = 'ct_1', name = 'Dino') => ({ id, name, nicknames: [], methods: [wallet] });
const sent = (prefix: string) => db.statements.filter((s) => s.text.startsWith(prefix));

beforeEach(() => {
  db.userId = 'user_a';
  db.foreign = [];
  db.clash = null;
  db.total = 1;
  db.list = [{ id: 'ct_1', name: 'Dino', nicknames: null, methods: [wallet] }];
  db.statements = [];
});

describe('/api/contacts', () => {
  it('is a 401 without a user, whatever the method', async () => {
    db.userId = null;
    for (const method of ['GET', 'PUT', 'DELETE']) {
      expect((await call(method)).statusCode).toBe(401);
    }
    expect(db.statements).toHaveLength(0);
  });

  it('is a 405 with Allow for another method', async () => {
    const res = await call('POST');
    expect(res.statusCode).toBe(405);
    expect(res.headers.Allow).toBe('GET, PUT, DELETE');
  });

  it('GET lists only the caller contacts', async () => {
    const res = await call('GET');
    expect(res.body).toEqual({ contacts: [contact()] });
    const [select] = sent('select id, name');
    expect(select.text).toContain('where user_id = ?');
    expect(select.values).toEqual(['user_a']);
  });

  it('PUT upserts in a transaction, guarding the update by owner, and returns the list', async () => {
    const res = await call('PUT', { contacts: [contact()] });
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ contacts: [contact()] });
    const [insert] = sent('insert into contacts');
    expect(insert.text).toContain('where contacts.user_id = ?');
    expect(insert.text).toContain('returning id');
    expect(insert.values).toContain('user_a');
    expect(sent('begin')).toHaveLength(1);
    expect(sent('commit')).toHaveLength(1);
    expect(sent('select count(*)')[0].values).toEqual(['user_a']);
  });

  it("is a 404 not_found for another account's id, and rolls back", async () => {
    db.foreign = ['ct_9'];
    const res = await call('PUT', { contacts: [contact('ct_1'), contact('ct_9', 'Zed')] });
    expect(res.statusCode).toBe(404);
    expect(res.body).toMatchObject({ code: 'not_found' });
    expect(sent('rollback')).toHaveLength(1);
    expect(sent('commit')).toHaveLength(0);
  });

  it('is a 409 name_taken on a unique violation, naming the contact', async () => {
    db.clash = 'Dino';
    const res = await call('PUT', { contacts: [contact()] });
    expect(res.statusCode).toBe(409);
    expect(res.body).toEqual({
      error: 'You already have a contact named Dino.',
      code: 'name_taken',
      name: 'Dino',
    });
    expect(sent('rollback')).toHaveLength(1);
  });

  it('is a 409 too_many_contacts past 200, and rolls back', async () => {
    db.total = 201;
    const res = await call('PUT', { contacts: [contact()] });
    expect(res.statusCode).toBe(409);
    expect(res.body).toMatchObject({ code: 'too_many_contacts' });
    expect(sent('commit')).toHaveLength(0);
  });

  it('is a 400 for a malformed body or a bad method, before any statement', async () => {
    expect((await call('PUT', { contacts: [] })).body).toEqual({ error: 'Malformed contacts.' });
    expect((await call('PUT', { contacts: [contact('x1')] })).statusCode).toBe(400);
    const bad = { ...contact(), methods: [{ ...wallet, mobile: '1' }] };
    const res = await call('PUT', { contacts: [bad] });
    expect(res.statusCode).toBe(400);
    expect(res.body).toMatchObject({ code: 'invalid_method' });
    expect(sent('insert into contacts')).toHaveLength(0);
  });

  it('DELETE is a 204 scoped to the caller, whether or not it existed', async () => {
    const res = await call('DELETE', undefined, { id: 'ct_1' });
    expect(res.statusCode).toBe(204);
    const [del] = sent('delete from contacts');
    expect(del.text).toContain('id = ? and user_id = ?');
    expect(del.values).toEqual(['ct_1', 'user_a']);
  });

  it('DELETE is a 400 for a malformed id', async () => {
    expect((await call('DELETE', undefined, { id: 'nope' })).statusCode).toBe(400);
    expect(sent('delete from contacts')).toHaveLength(0);
  });
});
