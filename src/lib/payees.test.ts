import { describe, expect, it } from 'vitest';
import { payToFor, receiversOf, resolvePayees, saveTargets, type SaveRow } from './payees';
import type { Contact, PayMethod, PurchaseRecord } from '../types';

const purchase = (id: string, payor: string, total: number, owners: string[]): PurchaseRecord => ({
  id,
  date: '2026-11-01',
  payorMode: 'single',
  payors: [{ member: payor, amount: 0 }],
  items: [{ id: `itm_${id}`, mode: 'equal', name: 'Item', totalPrice: total, owners }],
  createdAt: '2026-11-01T02:00:00.000Z',
});

const wallet = (id: string, mobile = '09171234567'): PayMethod => ({
  id,
  type: 'ewallet',
  provider: 'gcash',
  accountName: 'Someone',
  mobile,
});

const contact = (id: string, name: string, nicknames: string[] = [], n = 1): Contact => ({
  id,
  name,
  nicknames,
  methods: Array.from({ length: n }, (_, i) => wallet(`pm_${id}${i}`)),
});

const friend = (id: string, name: string | null, nicknames: string[] = [], n = 1) => ({
  id,
  name,
  nicknames,
  payMethods: Array.from({ length: n }, (_, i) => wallet(`pm_${id}${i}`)),
});

describe('receiversOf (BR-PD1)', () => {
  it('lists the members owed on a line, in order', () => {
    // Beach trip: Ana and Dino each paid for the whole group of four.
    const members = ['Ana', 'Ben', 'Cara', 'Dino'];
    const records = [purchase('r1', 'Dino', 1200, members), purchase('r2', 'Ana', 400, members)];
    expect(receiversOf({ members, records })).toEqual(['Ana', 'Dino']);
  });

  it('keeps a creditor whose net balance is negative and leaves out a plain debtor (AC-F1.1a)', () => {
    const members = ['Ana', 'Ben', 'Carla'];
    const records = [
      purchase('r1', 'Ben', 200, ['Ana', 'Ben']),
      purchase('r2', 'Carla', 600, ['Ben', 'Carla']),
    ];
    expect(receiversOf({ members, records })).toEqual(['Ben', 'Carla']);
  });

  it('is empty for one member, no records, or exact shares (AC-F1.2)', () => {
    expect(receiversOf({ members: ['Ana'], records: [] })).toEqual([]);
    expect(receiversOf({ members: ['Ana', 'Ben'], records: [] })).toEqual([]);
    expect(
      receiversOf({
        members: ['Ana', 'Ben'],
        records: [purchase('r1', 'Ana', 100, ['Ana']), purchase('r2', 'Ben', 100, ['Ben'])],
      }),
    ).toEqual([]);
  });
});

describe('resolvePayees', () => {
  const base = {
    receivers: ['Ana', 'Dino'],
    me: null,
    own: [] as PayMethod[],
    friends: [],
    contacts: [],
  };

  it('resolves nobody to none', () => {
    expect(resolvePayees(base)).toEqual({ Ana: { kind: 'none' }, Dino: { kind: 'none' } });
  });

  it('finds the organizer own details on their member (AC-F1.3)', () => {
    const own = [wallet('pm_own')];
    const r = resolvePayees({ ...base, me: 'Ana', own });
    expect(r.Ana).toEqual({
      kind: 'found',
      candidate: { source: { kind: 'own' }, methods: own, via: 'name', matched: 'Ana' },
    });
    expect(r.Dino.kind).toBe('none');
  });

  it('moves own details when the pick moves (AC-F1.4)', () => {
    const own = [wallet('pm_own')];
    const r = resolvePayees({ ...base, me: 'Dino', own });
    expect(r.Ana.kind).toBe('none');
    expect(r.Dino.kind).toBe('found');
  });

  it('lets a receiver fall through when own has no methods', () => {
    const r = resolvePayees({ ...base, me: 'Ana', own: [], contacts: [contact('ct_1', 'Ana')] });
    expect(r.Ana).toMatchObject({ kind: 'found', candidate: { source: { kind: 'contact' } } });
  });

  it('keeps me out of the friend and contact levels once own found them (BR-MT3)', () => {
    const r = resolvePayees({
      ...base,
      me: 'Ana',
      own: [wallet('pm_own')],
      contacts: [contact('ct_1', 'Ana')],
    });
    expect(r.Ana).toMatchObject({ kind: 'found', candidate: { source: { kind: 'own' } } });
  });

  it('prefers a friend over a contact (AC-F1.7)', () => {
    const r = resolvePayees({
      ...base,
      friends: [friend('fr_1', 'Dino')],
      contacts: [contact('ct_1', 'Dino')],
    });
    expect(r.Dino).toMatchObject({
      kind: 'found',
      candidate: { source: { kind: 'friend', friendId: 'fr_1' } },
    });
  });

  it('matches by nickname and says which (AC-F1.8)', () => {
    const r = resolvePayees({ ...base, contacts: [contact('ct_1', 'Dindin', ['Dino'])] });
    expect(r.Dino).toMatchObject({
      kind: 'found',
      candidate: { via: 'nickname', matched: 'Dino', source: { kind: 'contact', name: 'Dindin' } },
    });
  });

  it('is ambiguous when two friends tie', () => {
    const r = resolvePayees({
      ...base,
      friends: [friend('fr_1', 'Dino'), friend('fr_2', 'dino')],
    });
    expect(r.Dino.kind).toBe('ambiguous');
    expect(r.Dino.kind === 'ambiguous' && r.Dino.candidates).toHaveLength(2);
  });

  it('lets a name hit beat a nickname hit at one level', () => {
    const r = resolvePayees({
      ...base,
      contacts: [contact('ct_1', 'Dino'), contact('ct_2', 'Dindin', ['Dino'])],
    });
    expect(r.Dino).toMatchObject({ kind: 'found', candidate: { source: { contactId: 'ct_1' } } });
  });

  it('skips a source with no methods', () => {
    const r = resolvePayees({ ...base, contacts: [contact('ct_1', 'Dino', [], 0)] });
    expect(r.Dino.kind).toBe('none');
  });

  it('never looks below the level that settled a receiver (BR-MT5)', () => {
    const r = resolvePayees({
      ...base,
      friends: [friend('fr_1', 'Dino'), friend('fr_2', 'Dino')],
      contacts: [contact('ct_1', 'Dino')],
    });
    expect(r.Dino.kind).toBe('ambiguous');
  });

  it('folds case and accents', () => {
    const r = resolvePayees({
      receivers: ['José'],
      me: null,
      own: [],
      friends: [],
      contacts: [contact('ct_1', 'JOSE')],
    });
    expect(r['José'].kind).toBe('found');
  });

  it('uses a friend with no name only through nicknames', () => {
    const r = resolvePayees({ ...base, friends: [friend('fr_1', null, ['Dino'])] });
    expect(r.Dino).toMatchObject({ kind: 'found', candidate: { via: 'nickname' } });
  });
});

describe('payToFor (BR-PD6)', () => {
  const entry = (member: string, methods: unknown[]) => ({ member, methods });

  it('keeps only receivers, drops bad methods, sorts, and is null when empty', () => {
    const raw = [
      entry('Dino', [wallet('pm_1'), { junk: true }]),
      entry('Ben', [wallet('pm_2')]),
      entry('Ana', [wallet('pm_3')]),
      entry('Zed', [{ junk: true }]),
    ];
    expect(payToFor(raw, ['Dino', 'Ben'])).toEqual([
      { member: 'Ben', methods: [wallet('pm_2')] },
      { member: 'Dino', methods: [wallet('pm_1')] },
    ]);
    expect(payToFor(raw, ['Nobody'])).toBeNull();
    expect(payToFor(null, ['Dino'])).toBeNull();
  });
});

describe('saveTargets (BR-MT6, N2)', () => {
  const ms = [wallet('pm_new')];
  const row = (over: Partial<SaveRow>): SaveRow => ({
    member: 'Dino',
    methods: ms,
    edited: true,
    save: true,
    source: null,
    ...over,
  });

  it('saves the organizer own details to the Profile, whatever the source', () => {
    const r = saveTargets(
      [row({ member: 'Ana', source: { kind: 'contact', contactId: 'ct_9', name: 'Ana' } })],
      'Ana',
      [],
    );
    expect(r).toEqual({ profile: ms, contacts: [] });
  });

  it('updates the matched contact in place (AC-F1.18)', () => {
    const c = contact('ct_1', 'Dindin', ['Dino']);
    const r = saveTargets(
      [row({ source: { kind: 'contact', contactId: 'ct_1', name: 'Dindin' } })],
      null,
      [c],
    );
    expect(r.contacts).toEqual([{ ...c, methods: ms }]);
  });

  it('never saves a friend row (AC-F1.16)', () => {
    const r = saveTargets(
      [row({ source: { kind: 'friend', friendId: 'fr_1', name: 'Dino' } })],
      null,
      [],
    );
    expect(r).toEqual({ profile: null, contacts: [] });
  });

  it('updates an existing same-name contact for a None row (AC-F1.19)', () => {
    const c = contact('ct_1', 'dino');
    const r = saveTargets([row({})], null, [c]);
    expect(r.contacts).toEqual([{ ...c, methods: ms }]);
  });

  it('makes a new contact when none matches', () => {
    const r = saveTargets([row({})], null, []);
    expect(r.contacts).toHaveLength(1);
    expect(r.contacts[0]).toMatchObject({ name: 'Dino', nicknames: [], methods: ms });
    expect(r.contacts[0].id).toMatch(/^ct_[A-Za-z0-9]+$/);
  });

  it('saves nothing when unticked, unedited or empty', () => {
    expect(saveTargets([row({ save: false })], null, [])).toEqual({ profile: null, contacts: [] });
    expect(saveTargets([row({ edited: false })], null, [])).toEqual({
      profile: null,
      contacts: [],
    });
    expect(saveTargets([row({ methods: [] })], null, [])).toEqual({ profile: null, contacts: [] });
  });
});
