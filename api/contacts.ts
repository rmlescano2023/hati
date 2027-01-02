import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { Contact } from '../src/types';
import { ensureUser, getUserId, pool } from './_shared.js';
import { CONTACTS_PER_ACCOUNT_MAX, parseContactIdQuery, parseContactsInput } from './_validate.js';

type ContactRow = {
  id: string;
  name: string;
  nicknames: string[] | null;
  methods: Contact['methods'] | null;
};

const toContact = (r: ContactRow): Contact => ({
  id: r.id,
  name: r.name,
  nicknames: r.nicknames ?? [],
  methods: r.methods ?? [],
});

/**
 * The caller's own saved contacts (F3): people who aren't on Hati, with their payment details.
 * `GET` lists them, `PUT` saves one or more, `DELETE` removes one. Every statement is scoped to
 * the caller's account, so no other account can read or change a contact (AC-F3.18).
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

  const list = async (): Promise<Contact[]> => {
    const { rows } = await pool.sql<ContactRow>`
      select id, name, nicknames, methods from contacts
      where user_id = ${userId} order by lower(name), id`;
    return rows.map(toContact);
  };

  if (req.method === 'GET') {
    await ensureUser(userId);
    return res.status(200).json({ contacts: await list() });
  }

  if (req.method === 'PUT') {
    const raw = typeof req.body === 'string' ? JSON.parse(req.body || 'null') : req.body;
    const input = parseContactsInput(raw);
    if (!input.ok) {
      return input.code === 'invalid_method'
        ? res.status(400).json({ error: 'Malformed payment details.', code: 'invalid_method' })
        : res.status(400).json({ error: 'Malformed contacts.' });
    }

    await ensureUser(userId);
    const client = await pool.connect();
    let writing = '';
    try {
      await client.sql`begin`;
      for (const c of input.contacts) {
        writing = c.name;
        // The driver sends a JS array as a Postgres array literal, but the template's types only
        // list primitives, hence the cast on the value (as in api/user.ts).
        const nicknames = c.nicknames as unknown as string;
        const { rows } = await client.sql`
          insert into contacts (id, user_id, name, nicknames, methods)
          values (${c.id}, ${userId}, ${c.name}, ${nicknames}::text[],
                  ${JSON.stringify(c.methods)}::jsonb)
          on conflict (id) do update
            set name = excluded.name, nicknames = excluded.nicknames,
                methods = excluded.methods, updated_at = now()
            where contacts.user_id = ${userId}
          returning id`;
        if (rows.length === 0) {
          // The id is another account's: it looks no different from one that doesn't exist.
          await client.sql`rollback`;
          return res.status(404).json({ error: 'No such contact.', code: 'not_found' });
        }
      }
      const { rows: counted } = await client.sql<{ n: number }>`
        select count(*)::int as n from contacts where user_id = ${userId}`;
      if (counted[0].n > CONTACTS_PER_ACCOUNT_MAX) {
        await client.sql`rollback`;
        return res.status(409).json({
          error: `You can save up to ${CONTACTS_PER_ACCOUNT_MAX} contacts.`,
          code: 'too_many_contacts',
        });
      }
      await client.sql`commit`;
    } catch (err) {
      await client.sql`rollback`;
      // The only database error that becomes a 4xx: one contact per name per account (AC-F3.15).
      if ((err as { code?: string }).code === '23505') {
        return res.status(409).json({
          error: `You already have a contact named ${writing}.`,
          code: 'name_taken',
          name: writing,
        });
      }
      throw err;
    } finally {
      client.release();
    }
    return res.status(200).json({ contacts: await list() });
  }

  if (req.method === 'DELETE') {
    const id = parseContactIdQuery(req.query.id);
    if (id === null) return res.status(400).json({ error: 'A contact id is required.' });
    await pool.sql`delete from contacts where id = ${id} and user_id = ${userId}`;
    return res.status(204).end();
  }

  res.setHeader('Allow', 'GET, PUT, DELETE');
  return res.status(405).json({ error: `${req.method} not allowed.` });
}
