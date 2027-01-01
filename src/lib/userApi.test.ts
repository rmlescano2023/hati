import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import handler from '../../api/user';

/** `GET` and `PATCH /api/user` against a faked database, as `participantsApi.test.ts` does. */

const db = vi.hoisted(() => ({
  userId: 'user_a' as string | null,
  row: {} as Record<string, unknown>,
  statements: [] as { text: string; values: unknown[] }[],
}));

vi.mock('../../api/_shared.js', () => {
  const sql = (strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.join('?').replace(/\s+/g, ' ').trim();
    db.statements.push({ text, values });
    const rows = text.startsWith('select') ? [db.row] : [];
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

async function call(method: string, body?: unknown) {
  const res = response();
  await handler(
    { method, query: {}, headers: {}, body } as unknown as VercelRequest,
    res as unknown as VercelResponse,
  );
  return res;
}

const wallet = {
  id: 'pm_1',
  type: 'ewallet',
  provider: 'gcash',
  accountName: 'Dino',
  mobile: '0917 123 4567',
};
const sent = (prefix: string) => db.statements.filter((s) => s.text.startsWith(prefix));

beforeEach(() => {
  db.userId = 'user_a';
  db.row = {};
  db.statements = [];
});

describe('GET /api/user and payMethods', () => {
  it('returns the stored methods, or [] when null', async () => {
    db.row = { pay_methods: [{ ...wallet, mobile: '09171234567' }] };
    const res = await call('GET');
    expect((res.body as { payMethods: unknown[] }).payMethods).toHaveLength(1);
    expect(sent('select')[0].text).toContain('pay_methods');

    db.row = { pay_methods: null };
    expect(((await call('GET')).body as { payMethods: unknown[] }).payMethods).toEqual([]);
  });

  it('is a 401 without a user', async () => {
    db.userId = null;
    expect((await call('GET')).statusCode).toBe(401);
  });
});

describe('PATCH /api/user with { payMethods }', () => {
  it('stores the normalised list for the caller only, and answers with it', async () => {
    const res = await call('PATCH', { payMethods: [wallet] });
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ payMethods: [{ ...wallet, mobile: '09171234567' }] });
    const [update] = sent('update users');
    expect(update.text).toContain('pay_methods = ?::jsonb');
    expect(update.text).toContain('where id = ?');
    expect(update.values).toContain('user_a');
    expect(update.values).toContain(JSON.stringify([{ ...wallet, mobile: '09171234567' }]));
  });

  it('stores an empty list as []', async () => {
    const res = await call('PATCH', { payMethods: [] });
    expect(res.statusCode).toBe(200);
    expect(sent('update users')[0].values).toContain('[]');
  });

  it('is a 400 Malformed profile when the body has any other key', async () => {
    const res = await call('PATCH', { payMethods: [], displayName: 'Ana' });
    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({ error: 'Malformed profile.' });
    expect(db.statements).toHaveLength(0);
  });

  it('is a 400 invalid_method for four methods or a bad method', async () => {
    const four = [1, 2, 3, 4].map((n) => ({ ...wallet, id: `pm_${n}` }));
    for (const payMethods of [four, [{ ...wallet, mobile: '12' }], 'x', [wallet, wallet]]) {
      const res = await call('PATCH', { payMethods });
      expect(res.statusCode).toBe(400);
      expect(res.body).toEqual({ error: 'Malformed payment details.', code: 'invalid_method' });
    }
    expect(sent('update users')).toHaveLength(0);
  });

  it('is a 400 invalid_qr for a QR that is not a payment code', async () => {
    const res = await call('PATCH', {
      payMethods: [{ id: 'pm_q', type: 'qr', label: 'X', accountName: 'Y', qr: 'https://x.y' }],
    });
    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({ error: "This isn't a payment QR.", code: 'invalid_qr' });
  });

  it('leaves the names branch as it was', async () => {
    db.row = { display_name: null, nicknames: [] };
    const res = await call('PATCH', { displayName: 'ana' });
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ displayName: 'Ana', nicknames: [] });
  });

  it('is a 401 without a user', async () => {
    db.userId = null;
    expect((await call('PATCH', { payMethods: [] })).statusCode).toBe(401);
  });
});
