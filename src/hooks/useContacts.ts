import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth } from '@clerk/clerk-react';
import { WRITE_TIMEOUT_MS, authorisedFetch, withDeadline } from '../lib/writeQueue';
import type { Contact } from '../types';

const ENDPOINT = '/api/contacts';

/**
 * Set by the practice provider (BR-TG3, BR-TG19): a guide's practice session never reads or writes
 * the account, so its contacts are always none and a save does nothing.
 */
export const PracticeContactsContext = createContext(false);

export type ContactsSave = { ok: true } | { ok: false; code?: string };

/**
 * The account's saved contacts. It isn't optimistic: `contacts` is replaced from the server's
 * answer to a save, and a removal takes the contact off once the server has confirmed it.
 * Every request resolves rather than rejects, so a caller reads the outcome.
 */
export function useContacts() {
  const { getToken } = useAuth();
  const practice = useContext(PracticeContactsContext);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    practice ? 'ready' : 'loading',
  );
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [reloads, setReloads] = useState(0);

  const send = useCallback(
    (init: RequestInit, signal: AbortSignal, query = '') =>
      authorisedFetch(() => getToken(), fetch, `${ENDPOINT}${query}`, init, signal),
    [getToken],
  );

  useEffect(() => {
    if (practice) return;
    let cancelled = false;
    (async () => {
      setStatus('loading');
      try {
        const list = await withDeadline(WRITE_TIMEOUT_MS, async (signal) => {
          const res = await send({ method: 'GET' }, signal);
          if (!res.ok) throw new Error(`Could not load your contacts (${res.status}).`);
          return ((await res.json()) as { contacts: Contact[] }).contacts;
        });
        if (cancelled) return;
        setContacts(list);
        setStatus('ready');
      } catch (err) {
        if (cancelled) return;
        if (import.meta.env.DEV) console.warn('contacts: could not load', err);
        setStatus('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [practice, reloads, send]);

  const reload = useCallback(() => setReloads((n) => n + 1), []);

  const save = useCallback(
    async (list: Contact[]): Promise<ContactsSave> => {
      if (practice) return { ok: true };
      try {
        return await withDeadline(WRITE_TIMEOUT_MS, async (signal): Promise<ContactsSave> => {
          const res = await send(
            {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ contacts: list }),
            },
            signal,
          );
          const body = (await res.json().catch(() => null)) as {
            contacts?: Contact[];
            code?: unknown;
          } | null;
          if (!res.ok || !Array.isArray(body?.contacts)) {
            return { ok: false, code: typeof body?.code === 'string' ? body.code : undefined };
          }
          setContacts(body.contacts);
          return { ok: true };
        });
      } catch {
        return { ok: false };
      }
    },
    [practice, send],
  );

  const remove = useCallback(
    async (id: string): Promise<boolean> => {
      if (practice) return true;
      try {
        return await withDeadline(WRITE_TIMEOUT_MS, async (signal) => {
          const res = await send({ method: 'DELETE' }, signal, `?id=${encodeURIComponent(id)}`);
          if (!res.ok) return false;
          setContacts((list) => list.filter((c) => c.id !== id));
          return true;
        });
      } catch {
        return false;
      }
    },
    [practice, send],
  );

  return { status, contacts, reload, save, remove };
}
