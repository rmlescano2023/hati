import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import handler from '../../api/notifications';
import { parseNotificationsRead } from '../../api/_validate';

/** `GET` and `PATCH /api/notifications` against a faked database, as `participantsApi.test.ts` does. */

const db = vi.hoisted(() => ({
  userId: 'user_a' as string | null,
  rows: [] as unknown[],
  unread: 0,
  statements: [] as { text: string; values: unknown[] }[],
}));

vi.mock('../../api/_shared.js', () => {
  const sql = (strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.join('?').replace(/\s+/g, ' ').trim();
    db.statements.push({ text, values });
    let rows: unknown[] = [];
    if (text.startsWith('select count(*)')) rows = [{ unread: db.unread }];
    else if (text.startsWith('select n.id')) rows = db.rows;
    return Promise.resolve({ rows, rowCount: rows.length });
  };
  return {
    getUserId: async () => {
      if (db.userId === 'throw') throw new Error('no clerk');
      return db.userId;
    },
    iso: (v: Date | string) => (v instanceof Date ? v.toISOString() : String(v)),
    pool: { sql },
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

const sent = (prefix: string) => db.statements.filter((s) => s.text.startsWith(prefix));

const row = (over: Record<string, unknown> = {}) => ({
  id: 'ntf_1',
  type: 'member_joined',
  session_id: 's1',
  data: { title: 'T', member: 'Ben', via: 'x' },
  created_at: new Date('2026-12-07T10:00:00.000Z'),
  read_at: null,
  actor_name: 'Ana',
  request_status: null,
  // Columns the select doesn't ask for must never be sent, even if a row carried them.
  user_id: 'user_a',
  actor_id: 'user_z',
  ...over,
});

beforeEach(() => {
  db.userId = 'user_a';
  db.rows = [];
  db.unread = 0;
  db.statements = [];
});

describe('/api/notifications', () => {
  it('is a 401 without a user, a 500 when auth throws, and a 405 with Allow otherwise', async () => {
    db.userId = null;
    expect((await call('GET')).statusCode).toBe(401);
    db.userId = 'throw';
    expect((await call('GET')).statusCode).toBe(500);
    db.userId = 'user_a';
    const res = await call('POST');
    expect(res.statusCode).toBe(405);
    expect(res.headers.Allow).toBe('GET, PATCH');
    expect(db.statements).toHaveLength(0);
  });

  it('GET cleans up first, scoped to the caller, then lists at most 50 and counts unread', async () => {
    db.rows = [row()];
    db.unread = 3;
    const res = await call('GET');
    expect(res.statusCode).toBe(200);
    expect(db.statements.map((s) => s.text.split(' ').slice(0, 2).join(' '))).toEqual([
      'delete from',
      'select n.id,',
      'select count(*)::int',
    ]);
    const [cleanup] = sent('delete from notifications');
    expect(cleanup.values).toEqual(['user_a']);
    expect(cleanup.text).toContain("interval '30 days'");
    expect(cleanup.text).toContain("interval '90 days'");
    const [list] = sent('select n.id');
    expect(list.values).toEqual(['user_a', 50]);
    expect(list.text).toContain('order by n.created_at desc');
    expect(res.body).toMatchObject({ unread: 3 });
  });

  it('never sends an account id or the stored via (BR-NT9)', async () => {
    db.rows = [row()];
    const res = await call('GET');
    const text = JSON.stringify(res.body);
    expect(text).not.toContain('user_a');
    expect(text).not.toContain('user_z');
    expect(text).not.toContain('actor_id');
    expect(text).not.toContain('via');
    expect((res.body as { items: unknown[] }).items[0]).toMatchObject({
      type: 'member_joined',
      actorName: 'Ana',
      read: false,
    });
  });

  it('PATCH is a 400 for extra keys, a bad id or a non-object', async () => {
    for (const body of [
      { upTo: 'ntf_1', extra: 1 },
      { upTo: 'abc' },
      { upTo: 'ntf_' },
      {},
      null,
      [],
      { upTo: 7 },
    ]) {
      const res = await call('PATCH', body);
      expect(res.statusCode).toBe(400);
      expect(res.body).toEqual({ error: 'Malformed request.' });
    }
    expect(db.statements).toHaveLength(0);
  });

  it('PATCH marks read up to the id, scoped to the caller twice, and answers the new count', async () => {
    db.unread = 1;
    const res = await call('PATCH', { upTo: 'ntf_abc123' });
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ unread: 1 });
    const [update] = sent('update notifications');
    expect(update.text).toContain('read_at is null');
    expect(update.text).toContain('created_at <= (select created_at from notifications where id');
    expect(update.values).toEqual(['user_a', 'ntf_abc123', 'user_a']);
  });

  it('PATCH reads a JSON string body', async () => {
    expect((await call('PATCH', '{"upTo":"ntf_1"}')).statusCode).toBe(200);
    expect((await call('PATCH', 'not json')).statusCode).toBe(400);
  });
});

describe('parseNotificationsRead', () => {
  it('accepts only { upTo: ntf_… }', () => {
    expect(parseNotificationsRead({ upTo: 'ntf_a1B2' })).toEqual({ upTo: 'ntf_a1B2' });
    expect(parseNotificationsRead({ upTo: 'ntf_' + 'a'.repeat(65) })).toBeNull();
    expect(parseNotificationsRead({ upTo: 'x' })).toBeNull();
  });
});
