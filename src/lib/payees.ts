import { matchMember, settlementPairs } from './collection.js';
import { compareNames, sortNames } from './format.js';
import { createId } from './id.js';
import { parsePayTo } from './payMethods.js';
import { normaliseProfileName } from './profileName.js';
import type { Contact, Friend, PayMethod, PayTo, Session } from '../types';

/**
 * Who gets paid, and with which details (F1). Pure and DOM-free: the Finish dialog resolves rows
 * with it, and the API imports `payToFor` to decide what a finishing save keeps, so the first SOA
 * and the stored snapshot can never differ (BR-PD6). Relative imports carry `.js` for that reason.
 */

/**
 * Every member owed on at least one Final Settlement line, in Net Balances order (BR-PD1, N5).
 * This reads the settlement lines, never the net balances: a member who owes more overall than
 * they are owed can still be paid on a line, and then needs details.
 */
export function receiversOf(session: Pick<Session, 'members' | 'records'>): string[] {
  return sortNames([...new Set(settlementPairs(session).map((p) => p.creditor))]);
}

export type PayeeSource =
  | { kind: 'own' }
  | { kind: 'friend'; friendId: string; name: string | null }
  | { kind: 'contact'; contactId: string; name: string };

export type PayeeCandidate = {
  source: PayeeSource;
  methods: PayMethod[];
  /** 'nickname' when only one of the source's other names matched (AC-F1.8). */
  via: 'name' | 'nickname';
  /** The source's own spelling of the name or nickname that matched. */
  matched: string;
};

export type PayeeResolution =
  | { kind: 'found'; candidate: PayeeCandidate }
  | { kind: 'ambiguous'; candidates: PayeeCandidate[] }
  | { kind: 'none' };

type Named = {
  name: string | null;
  nicknames: string[];
  methods: PayMethod[];
  source: PayeeSource;
};

/** What each still-open receiver matched at one level: found, ambiguous, or nothing yet. */
function resolveLevel(open: string[], sources: Named[]): Map<string, PayeeResolution> {
  const hits = new Map<string, PayeeCandidate[]>();
  for (const s of sources) {
    if (s.methods.length === 0) continue;
    const match = matchMember(open, { displayName: s.name, nicknames: s.nicknames });
    if (match === null) continue;
    const via = match.via === 'profile' ? 'name' : 'nickname';
    const matched =
      via === 'name'
        ? (s.name as string)
        : (s.nicknames.find((n) => compareNames(n, match.member) === 0) as string);
    const list = hits.get(match.member) ?? [];
    list.push({ source: s.source, methods: s.methods, via, matched });
    hits.set(match.member, list);
  }

  const out = new Map<string, PayeeResolution>();
  for (const [receiver, candidates] of hits) {
    // A name hit beats a nickname hit; the tier with hits decides, and two hits in it tie.
    const byName = candidates.filter((c) => c.via === 'name');
    const tier = byName.length > 0 ? byName : candidates;
    out.set(
      receiver,
      tier.length === 1
        ? { kind: 'found', candidate: tier[0] }
        : { kind: 'ambiguous', candidates: tier },
    );
  }
  return out;
}

/**
 * The details found for each receiver, from their own Profile first, then a friend, then a saved
 * contact (BR-MT1 to BR-MT5). A receiver settled at one level is never looked at again below it.
 */
export function resolvePayees(args: {
  receivers: string[];
  /** The organizer's own member: the MePicker's selection or the profile-name match; null for none. */
  me: string | null;
  own: PayMethod[];
  /** Accepted friends. */
  friends: Pick<Friend, 'id' | 'name' | 'nicknames' | 'payMethods'>[];
  contacts: Contact[];
}): Record<string, PayeeResolution> {
  const { receivers, me, own, friends, contacts } = args;
  const result: Record<string, PayeeResolution> = {};
  let open = [...receivers];

  if (me !== null && own.length > 0 && open.includes(me)) {
    result[me] = {
      kind: 'found',
      candidate: { source: { kind: 'own' }, methods: own, via: 'name', matched: me },
    };
    open = open.filter((r) => r !== me);
  }

  const levels: Named[][] = [
    friends.map((f) => ({
      name: f.name,
      nicknames: f.nicknames,
      methods: f.payMethods,
      source: { kind: 'friend', friendId: f.id, name: f.name },
    })),
    contacts.map((c) => ({
      name: c.name,
      nicknames: c.nicknames,
      methods: c.methods,
      source: { kind: 'contact', contactId: c.id, name: c.name },
    })),
  ];
  for (const sources of levels) {
    const found = resolveLevel(open, sources);
    for (const [receiver, resolution] of found) result[receiver] = resolution;
    open = open.filter((r) => !found.has(r));
  }

  for (const r of open) result[r] = { kind: 'none' };
  return result;
}

/**
 * What a session stores and prints: the receivers' methods that validate, only for members who are
 * receivers, in Net Balances order, or null when none are left. The server and the browser both
 * call it, which is what keeps the first SOA equal to the stored snapshot (BR-PD6).
 */
export function payToFor(raw: unknown, receivers: string[]): PayTo | null {
  const kept = (parsePayTo(raw) ?? []).filter((e) => receivers.includes(e.member));
  kept.sort((a, b) => compareNames(a.member, b.member));
  return kept.length > 0 ? kept : null;
}

export type SaveRow = {
  member: string;
  methods: PayMethod[];
  edited: boolean;
  save: boolean;
  /** Where the row's details came from when Edit was tapped; null for none or "None of these". */
  source: PayeeSource | null;
};

/**
 * What "Save for next time" writes back (BR-MT6, N2): the organizer's own details to their
 * Profile, and everyone else's to a saved contact. A friend's details are never saved, and a
 * contact that filled the row is updated in place, so it keeps its id, name and nicknames.
 */
export function saveTargets(
  rows: SaveRow[],
  me: string | null,
  contacts: Contact[],
): { profile: PayMethod[] | null; contacts: Contact[] } {
  let profile: PayMethod[] | null = null;
  const saved: Contact[] = [];
  for (const row of rows) {
    if (!row.edited || !row.save || row.methods.length === 0) continue;
    if (me !== null && row.member === me) {
      profile = row.methods;
    } else if (row.source?.kind === 'contact') {
      const { contactId } = row.source;
      const contact = contacts.find((c) => c.id === contactId);
      if (contact) saved.push({ ...contact, methods: row.methods });
    } else if (row.source?.kind === 'friend') {
      continue;
    } else {
      const same = contacts.find((c) => compareNames(c.name, row.member) === 0);
      if (same) {
        saved.push({ ...same, methods: row.methods });
      } else {
        const name = normaliseProfileName(row.member);
        if (name !== null) {
          saved.push({ id: createId('ct'), name, nicknames: [], methods: row.methods });
        }
      }
    }
  }
  return { profile, contacts: saved };
}
