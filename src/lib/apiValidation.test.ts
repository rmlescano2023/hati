import { describe, expect, it } from 'vitest';
import {
  carriesDueDate,
  carriesPayMethods,
  finishDueDate,
  finishPayTo,
  isPracticeSessionId,
  parseClaimDecision,
  parseClaimIdQuery,
  parseClaimsInput,
  parseContactIdQuery,
  parseContactsInput,
  parsePayMethodsUpdate,
  parseFriendsInput,
  parseInviteInput,
  parseCheckFlag,
  parseJoinedFlag,
  parseParticipantQuery,
  parsePaymentsInput,
  parseProfileInput,
  parseSessionIdQuery,
  parseSessionInput,
  parseUserMark,
} from '../../api/_validate';
import { exampleB } from './billExamples';
import { NICKNAMES_MAX } from './profileName';

const entry = (over: Record<string, unknown> = {}) => ({
  id: 'pay_abc123',
  debtor: 'Ana',
  creditor: 'Renmar',
  amountCents: 10000,
  ...over,
});

const body = (payments: unknown, over: Record<string, unknown> = {}) => ({
  sessionId: 'session_1',
  payments,
  ...over,
});

describe('parsePaymentsInput', () => {
  it('parses one payment', () => {
    expect(parsePaymentsInput(body([entry()]))).toEqual({
      sessionId: 'session_1',
      payments: [entry()],
    });
  });

  it('parses a batch of three', () => {
    const batch = [
      entry({ id: 'pay_1' }),
      entry({ id: 'pay_2', debtor: 'Cara' }),
      entry({ id: 'pay_3', debtor: 'Renmar', creditor: 'Ben' }),
    ];
    expect(parsePaymentsInput(body(batch))?.payments).toEqual(batch);
  });

  it('rejects a body that is not an object, or has no session id', () => {
    expect(parsePaymentsInput(null)).toBeNull();
    expect(parsePaymentsInput([entry()])).toBeNull();
    expect(parsePaymentsInput({ payments: [entry()] })).toBeNull();
  });

  it('rejects an empty list and one over 200, and takes exactly 200', () => {
    expect(parsePaymentsInput(body([]))).toBeNull();
    const list = (n: number) =>
      Array.from({ length: n }, (_, i) => entry({ id: `pay_${i}`, debtor: `D${i}` }));
    expect(parsePaymentsInput(body(list(200)))?.payments).toHaveLength(200);
    expect(parsePaymentsInput(body(list(201)))).toBeNull();
  });

  it('rejects a bad id', () => {
    for (const id of ['x', 'pay_', 'pay_a-b']) {
      expect(parsePaymentsInput(body([entry({ id })]))).toBeNull();
    }
  });

  it('rejects a debtor equal to the creditor, or an empty one', () => {
    expect(parsePaymentsInput(body([entry({ debtor: 'Renmar' })]))).toBeNull();
    expect(parsePaymentsInput(body([entry({ debtor: '' })]))).toBeNull();
  });

  it('rejects an amount that is not a whole number of centavos in range', () => {
    for (const amountCents of [0, -1, 1.5, '100', 2_147_483_648]) {
      expect(parsePaymentsInput(body([entry({ amountCents })]))).toBeNull();
    }
  });

  it('rejects a repeated id or a repeated pair', () => {
    expect(parsePaymentsInput(body([entry(), entry({ debtor: 'Cara' })]))).toBeNull();
    expect(parsePaymentsInput(body([entry({ id: 'pay_1' }), entry({ id: 'pay_2' })]))).toBeNull();
  });
});

describe('parseProfileInput', () => {
  it('tidies the name', () => {
    expect(parseProfileInput({ displayName: '  ana ' })).toEqual({ displayName: 'Ana' });
  });

  it('reads null or a blank name as unsetting it', () => {
    expect(parseProfileInput({ displayName: null })).toEqual({ displayName: null });
    expect(parseProfileInput({ displayName: '  ' })).toEqual({ displayName: null });
  });

  it('rejects anything else', () => {
    for (const bad of [{}, { displayName: 5 }, null, []]) {
      expect(parseProfileInput(bad)).toBeNull();
    }
  });

  it('tidies the other names and drops blanks (BR-N6)', () => {
    expect(parseProfileInput({ nicknames: [' pao ', '  '] })).toEqual({ nicknames: ['Pao'] });
  });

  it('takes the name and the other names together', () => {
    expect(parseProfileInput({ displayName: 'paolo', nicknames: [] })).toEqual({
      displayName: 'Paolo',
      nicknames: [],
    });
  });

  it('accepts a list at the limit (AC-R2-3.4)', () => {
    expect(parseProfileInput({ nicknames: ['a', 'b', 'c'] })).toEqual({
      nicknames: ['A', 'B', 'C'],
    });
  });

  it('takes one name to add (BR-N11)', () => {
    expect(parseProfileInput({ addNickname: ' pao ' })).toEqual({ addNickname: 'Pao' });
  });

  it('rejects other names that are not a short list of strings', () => {
    const tooMany = Array.from({ length: NICKNAMES_MAX + 1 }, (_, i) => `n${i}`);
    for (const bad of [{ nicknames: 'Pao' }, { nicknames: [5] }, { nicknames: tooMany }]) {
      expect(parseProfileInput(bad)).toBeNull();
    }
  });

  it('rejects a blank or mistyped name to add, and one mixed with a set', () => {
    for (const bad of [
      { addNickname: '  ' },
      { addNickname: 5 },
      { addNickname: 'Pao', displayName: 'X' },
      { addNickname: 'Pao', nicknames: [] },
    ]) {
      expect(parseProfileInput(bad)).toBeNull();
    }
  });
});

describe('parseUserMark', () => {
  it('reads no body as the onboarding mark, which is what every old client sends', () => {
    expect(parseUserMark(undefined)).toBe('onboarding');
    expect(parseUserMark(null)).toBe('onboarding');
  });

  it('passes the four named marks', () => {
    expect(parseUserMark({ mark: 'whatsNew' })).toBe('whatsNew');
    expect(parseUserMark({ mark: 'alreadySettled' })).toBe('alreadySettled');
    expect(parseUserMark({ mark: 'expensesGuide' })).toBe('expensesGuide');
    expect(parseUserMark({ mark: 'collectionGuide' })).toBe('collectionGuide');
  });

  it('rejects anything else', () => {
    for (const bad of [
      {},
      { mark: 'x' },
      { mark: 'onboarding' },
      { mark: 'expenses' },
      { mark: 'guide' },
      'whatsNew',
      [],
      5,
    ]) {
      expect(parseUserMark(bad)).toBeNull();
    }
  });
});

describe('parseSessionIdQuery', () => {
  it('passes a session id', () => {
    expect(parseSessionIdQuery('session_a')).toBe('session_a');
  });

  it('rejects an empty, missing, repeated or over-long one', () => {
    for (const bad of ['', undefined, ['a', 'b'], 'x'.repeat(201)]) {
      expect(parseSessionIdQuery(bad)).toBeNull();
    }
  });
});

describe('parseSessionInput and a Custom item with a bill', () => {
  const session = (item: unknown) => ({
    members: ['Ana', 'Ben', 'Cy', 'Dan', 'Eve', 'Fay'],
    records: [
      {
        id: 'rec_1',
        date: '2026-11-16',
        payorMode: 'single',
        payors: [{ member: 'Ana', amount: 2401.05 }],
        items: [item],
        createdAt: '2026-11-16T02:00:00.000Z',
      },
    ],
  });

  it('A-1 returns the session with the bill of Example B', () => {
    const b = exampleB();
    const parsed = parseSessionInput('session_1', session(b));
    expect(parsed?.id).toBe('session_1');
    expect(parsed?.records[0].items[0]).toEqual(b);
  });

  it('A-2 never answers a broken bill with a rejection: it drops the bill and keeps the amounts', () => {
    const b = exampleB();
    const parsed = parseSessionInput(
      'session_1',
      session({ ...b, amounts: { ...b.amounts, Dan: 1 } }),
    );
    expect(parsed).not.toBeNull();
    const item = parsed?.records[0].items[0];
    expect(item?.mode === 'custom' && 'bill' in item).toBe(false);
    expect(item?.mode === 'custom' && item.amounts.Dan).toBe(1);
    expect(parseSessionInput('session_1', session({ ...b, bill: 'nope' }))).not.toBeNull();
  });
});

describe('isPracticeSessionId', () => {
  it('is true for a practice id', () => {
    expect(isPracticeSessionId('practice_expenses')).toBe(true);
  });

  it('is false for ordinary ids, a bare prefix word, a different case and nothing', () => {
    for (const id of ['session_ab12', 'practice', 'Practice_x', '']) {
      expect(isPracticeSessionId(id)).toBe(false);
    }
  });
});

describe('parseInviteInput', () => {
  const token = 'abcdefghijklmnopqrstuv';

  it('reads the link form, with reset absent meaning false', () => {
    expect(parseInviteInput({ sessionId: 'session_1' })).toEqual({
      kind: 'link',
      sessionId: 'session_1',
      reset: false,
    });
    expect(parseInviteInput({ sessionId: 'session_1', reset: true })).toEqual({
      kind: 'link',
      sessionId: 'session_1',
      reset: true,
    });
  });

  it('refuses a reset that is not a boolean', () => {
    expect(parseInviteInput({ sessionId: 'session_1', reset: 'yes' })).toBeNull();
  });

  it('reads the preview and the join forms', () => {
    expect(parseInviteInput({ token })).toEqual({ kind: 'preview', token });
    expect(parseInviteInput({ token, member: 'Ben' })).toEqual({
      kind: 'join',
      token,
      member: 'Ben',
    });
  });

  it('refuses anything that mixes the forms or is malformed', () => {
    expect(parseInviteInput({ token: 'short' })).toBeNull();
    expect(parseInviteInput({ sessionId: 'session_1', token })).toBeNull();
    expect(parseInviteInput({ sessionId: 'session_1', member: 'Ben' })).toBeNull();
    expect(parseInviteInput({ member: 'Ben' })).toBeNull();
    expect(parseInviteInput({ token, member: '' })).toBeNull();
    expect(parseInviteInput({ token, member: 'x'.repeat(201) })).toBeNull();
    expect(parseInviteInput({ token, reset: true })).toBeNull();
    expect(parseInviteInput({})).toBeNull();
    expect(parseInviteInput(null)).toBeNull();
    expect(parseInviteInput('text')).toBeNull();
    expect(parseInviteInput([token])).toBeNull();
  });
});

describe('parseInviteInput send form', () => {
  it('reads a session, a friendship and a member', () => {
    expect(
      parseInviteInput({ sessionId: 'session_1', friendId: 'fr_abc123', member: 'Ben' }),
    ).toEqual({ kind: 'send', sessionId: 'session_1', friendId: 'fr_abc123', member: 'Ben' });
  });

  it('refuses a missing or odd part, and a mix with the other forms', () => {
    const ok = { sessionId: 'session_1', friendId: 'fr_abc123', member: 'Ben' };
    expect(parseInviteInput({ ...ok, member: undefined })).toBeNull();
    expect(parseInviteInput({ ...ok, sessionId: undefined })).toBeNull();
    expect(parseInviteInput({ ...ok, friendId: 'abc123' })).toBeNull();
    expect(parseInviteInput({ ...ok, friendId: 'fr_a b' })).toBeNull();
    expect(parseInviteInput({ ...ok, token: 'abcdefghijklmnopqrstuv' })).toBeNull();
    expect(parseInviteInput({ ...ok, reset: true })).toBeNull();
    expect(parseInviteInput({ ...ok, member: '' })).toBeNull();
  });
});

describe('parseFriendsInput', () => {
  const token = 'abcdefghijklmnopqrstuv';

  it('reads each shape', () => {
    expect(parseFriendsInput({ action: 'request', ref: 'eyJzIjoiMSJ9' })).toEqual({
      action: 'request',
      ref: 'eyJzIjoiMSJ9',
    });
    expect(parseFriendsInput({ action: 'request', token })).toEqual({ action: 'request', token });
    for (const action of ['accept', 'decline', 'remove'] as const) {
      expect(parseFriendsInput({ action, id: 'fr_abc123' })).toEqual({ action, id: 'fr_abc123' });
    }
    expect(parseFriendsInput({ action: 'link' })).toEqual({ action: 'link', reset: false });
    expect(parseFriendsInput({ action: 'link', reset: true })).toEqual({
      action: 'link',
      reset: true,
    });
    expect(parseFriendsInput({ action: 'preview', token })).toEqual({ action: 'preview', token });
  });

  it('refuses extra keys, both a ref and a token, and a bad id, ref or token', () => {
    expect(parseFriendsInput({ action: 'request', ref: 'abc', token })).toBeNull();
    expect(parseFriendsInput({ action: 'request' })).toBeNull();
    expect(parseFriendsInput({ action: 'request', ref: 'a b' })).toBeNull();
    expect(parseFriendsInput({ action: 'request', ref: 'a'.repeat(513) })).toBeNull();
    expect(parseFriendsInput({ action: 'request', token: 'short' })).toBeNull();
    expect(parseFriendsInput({ action: 'accept', id: 'fr_abc', extra: 1 })).toBeNull();
    expect(parseFriendsInput({ action: 'accept', id: 'abc' })).toBeNull();
    expect(parseFriendsInput({ action: 'remove', id: 'fr_' })).toBeNull();
    expect(parseFriendsInput({ action: 'link', reset: 'yes' })).toBeNull();
    expect(parseFriendsInput({ action: 'link', other: 1 })).toBeNull();
    expect(parseFriendsInput({ action: 'preview', token: 'short' })).toBeNull();
    expect(parseFriendsInput({ action: 'preview', token, id: 'fr_a' })).toBeNull();
    expect(parseFriendsInput({ action: 'nope' })).toBeNull();
    expect(parseFriendsInput({})).toBeNull();
    expect(parseFriendsInput(null)).toBeNull();
    expect(parseFriendsInput([token])).toBeNull();
  });
});

describe('parseParticipantQuery', () => {
  it('needs both a session and a member', () => {
    expect(parseParticipantQuery('session_1', 'Ben')).toEqual({
      sessionId: 'session_1',
      member: 'Ben',
    });
    expect(parseParticipantQuery('', 'Ben')).toBeNull();
    expect(parseParticipantQuery('session_1', '')).toBeNull();
    expect(parseParticipantQuery(undefined, 'Ben')).toBeNull();
    expect(parseParticipantQuery(['session_1'], 'Ben')).toBeNull();
    expect(parseParticipantQuery('session_1', ['Ben', 'Ana'])).toBeNull();
  });
});

describe('parseJoinedFlag', () => {
  it('is true only for the exact value 1', () => {
    expect(parseJoinedFlag('1')).toBe(true);
    for (const other of [undefined, '', '0', 'true', 1, ['1']]) {
      expect(parseJoinedFlag(other)).toBe(false);
    }
  });
});

describe('parseClaimsInput', () => {
  const claim = (over: Record<string, unknown> = {}) => ({
    id: 'pay_abc123',
    debtor: 'Ben',
    creditor: 'Ana',
    amountCents: 20000,
    ...over,
  });

  it('parses one claim, and a batch', () => {
    expect(parseClaimsInput({ sessionId: 'session_1', claims: [claim()] })).toEqual({
      sessionId: 'session_1',
      claims: [claim()],
    });
    const two = [claim(), claim({ id: 'pay_def456', creditor: 'Carla' })];
    expect(parseClaimsInput({ sessionId: 'session_1', claims: two })?.claims).toHaveLength(2);
  });

  it('refuses what payments refuse', () => {
    const body = (claims: unknown) => ({ sessionId: 'session_1', claims });
    expect(parseClaimsInput(null)).toBeNull();
    expect(parseClaimsInput({ claims: [claim()] })).toBeNull();
    expect(parseClaimsInput(body([]))).toBeNull();
    expect(parseClaimsInput(body([claim({ amountCents: 0 })]))).toBeNull();
    expect(parseClaimsInput(body([claim({ debtor: 'Ana' })]))).toBeNull();
    expect(parseClaimsInput(body([claim({ id: 'x' })]))).toBeNull();
    expect(parseClaimsInput(body([claim(), claim({ id: 'pay_zzz999' })]))).toBeNull();
    expect(parseClaimsInput(body([claim(), claim()]))).toBeNull();
    const many = Array.from({ length: 201 }, (_, i) =>
      claim({ id: `pay_${i}`, creditor: `C${i}` }),
    );
    expect(parseClaimsInput(body(many))).toBeNull();
  });

  it('does not read the payments field', () => {
    expect(parseClaimsInput({ sessionId: 'session_1', payments: [claim()] })).toBeNull();
  });
});

describe('parseClaimDecision', () => {
  it('reads a confirm and a decline', () => {
    expect(parseClaimDecision({ id: 'pay_abc1', decision: 'confirm' })).toEqual({
      id: 'pay_abc1',
      decision: 'confirm',
    });
    expect(parseClaimDecision({ id: 'pay_abc1', decision: 'decline' })?.decision).toBe('decline');
  });

  it('refuses a bad id, a missing decision and anything else', () => {
    expect(parseClaimDecision({ id: 'abc', decision: 'confirm' })).toBeNull();
    expect(parseClaimDecision({ id: 'pay_abc1' })).toBeNull();
    expect(parseClaimDecision({ id: 'pay_abc1', decision: 'accept' })).toBeNull();
    expect(parseClaimDecision('confirm')).toBeNull();
  });
});

describe('parseClaimIdQuery', () => {
  it('takes one claim id and nothing else', () => {
    expect(parseClaimIdQuery('pay_abc1')).toBe('pay_abc1');
    expect(parseClaimIdQuery(['pay_abc1'])).toBeNull();
    expect(parseClaimIdQuery('abc')).toBeNull();
    expect(parseClaimIdQuery('')).toBeNull();
    expect(parseClaimIdQuery(undefined)).toBeNull();
  });
});

describe('parseCheckFlag', () => {
  it('is true only for the exact value 1', () => {
    expect(parseCheckFlag('1')).toBe(true);
    for (const other of [undefined, '', '0', 'true', 1, ['1']]) {
      expect(parseCheckFlag(other)).toBe(false);
    }
  });
});

describe('the due date on a write', () => {
  const now = Date.UTC(2026, 11, 1, 12);

  it('spots a body that carries a due date, whatever its value', () => {
    expect(carriesDueDate({ dueDate: '2026-12-15' })).toBe(true);
    expect(carriesDueDate({ dueDate: null })).toBe(true);
    expect(carriesDueDate({ dueDate: 5 })).toBe(true);
    expect(carriesDueDate({ dueDate: 'x', activityAt: '2026-12-01T00:00:00.000Z' })).toBe(true);
  });

  it('is false for an activity body and for anything that is not a plain object', () => {
    expect(carriesDueDate({ activityAt: '2026-12-01T00:00:00.000Z' })).toBe(false);
    expect(carriesDueDate(null)).toBe(false);
    expect(carriesDueDate([])).toBe(false);
    expect(carriesDueDate('dueDate')).toBe(false);
    expect(carriesDueDate(Object.create({ dueDate: 1 }))).toBe(false);
  });

  it('turns a bad date on a finishing save into none instead of failing', () => {
    expect(finishDueDate('2026-12-15', now)).toBe('2026-12-15');
    expect(finishDueDate('2030-01-01', now)).toBeNull();
    expect(finishDueDate('2026-02-30', now)).toBeNull();
    expect(finishDueDate(undefined, now)).toBeNull();
    expect(finishDueDate(null, now)).toBeNull();
  });
});

const wallet = {
  id: 'pm_1',
  type: 'ewallet',
  provider: 'gcash',
  accountName: 'Dino',
  mobile: '0917 123 4567',
};

describe('finishPayTo (BR-PD6, AC-F1.36a)', () => {
  const purchase = (id: string, payor: string, total: number, owners: string[]) => ({
    id,
    date: '2026-11-01',
    payorMode: 'single' as const,
    payors: [{ member: payor, amount: 0 }],
    items: [{ id: `itm_${id}`, mode: 'equal' as const, name: 'Item', totalPrice: total, owners }],
    createdAt: '2026-11-01T02:00:00.000Z',
  });
  const session = {
    members: ['Ana', 'Ben', 'Carla'],
    records: [
      purchase('r1', 'Ben', 200, ['Ana', 'Ben']),
      purchase('r2', 'Carla', 600, ['Ben', 'Carla']),
    ],
  };
  const entry = (member: string) => ({ member, methods: [{ ...wallet, mobile: '09171234567' }] });

  it('keeps the creditors of a line, even one with a negative net balance, and drops the rest', () => {
    expect(finishPayTo([entry('Ana'), entry('Carla'), entry('Ben')], session)).toEqual([
      entry('Ben'),
      entry('Carla'),
    ]);
  });

  it('is null when no receiver is left', () => {
    expect(finishPayTo([entry('Ana')], session)).toBeNull();
    expect(finishPayTo(undefined, session)).toBeNull();
  });
});

describe('parsePayMethodsUpdate', () => {
  it('normalises a valid body', () => {
    expect(parsePayMethodsUpdate({ payMethods: [wallet] })).toEqual({
      ok: true,
      payMethods: [{ ...wallet, mobile: '09171234567' }],
    });
    expect(parsePayMethodsUpdate({ payMethods: [] })).toEqual({ ok: true, payMethods: [] });
  });

  it('is null for a body with another key, or not an object', () => {
    expect(parsePayMethodsUpdate({ payMethods: [], displayName: 'x' })).toBeNull();
    expect(parsePayMethodsUpdate([])).toBeNull();
  });

  it('refuses 4 methods, repeated ids and bad methods as invalid_method', () => {
    const four = [1, 2, 3, 4].map((n) => ({ ...wallet, id: `pm_${n}` }));
    for (const payMethods of [four, [wallet, wallet], [{ ...wallet, mobile: 'x' }], undefined]) {
      expect(parsePayMethodsUpdate({ payMethods })).toEqual({ ok: false, code: 'invalid_method' });
    }
  });

  it('refuses a QR that is not a payment as invalid_qr', () => {
    const qr = { id: 'pm_q', type: 'qr', label: 'L', accountName: 'A', qr: 'hello' };
    expect(parsePayMethodsUpdate({ payMethods: [qr] })).toEqual({ ok: false, code: 'invalid_qr' });
  });

  it('knows a payMethods body by its key', () => {
    expect(carriesPayMethods({ payMethods: null })).toBe(true);
    expect(carriesPayMethods({ displayName: 'x' })).toBe(false);
    expect(carriesPayMethods(null)).toBe(false);
  });
});

describe('parseContactsInput', () => {
  const contact = (over: Record<string, unknown> = {}) => ({
    id: 'ct_1',
    name: 'dino',
    nicknames: ['Dindin'],
    methods: [wallet],
    ...over,
  });

  it('tidies the name, cleans the other names and normalises the methods', () => {
    expect(
      parseContactsInput({ contacts: [contact({ nicknames: ['dino', 'dindin', ''] })] }),
    ).toEqual({
      ok: true,
      contacts: [
        {
          id: 'ct_1',
          name: 'Dino',
          nicknames: ['Dindin'],
          methods: [{ ...wallet, mobile: '09171234567' }],
        },
      ],
    });
  });

  it.each([
    ['no entries', { contacts: [] }],
    ['not an array', { contacts: 'x' }],
    [
      '51 entries',
      { contacts: Array.from({ length: 51 }, (_, i) => contact({ id: `ct_${i}`, name: `N${i}` })) },
    ],
    ['a bad id', { contacts: [contact({ id: 'x1' })] }],
    ['a blank name', { contacts: [contact({ name: '  ' })] }],
    ['four other names', { contacts: [contact({ nicknames: ['A', 'B', 'C', 'D'] })] }],
    ['a repeated id', { contacts: [contact(), contact({ name: 'Other' })] }],
    ['a repeated name', { contacts: [contact(), contact({ id: 'ct_2', name: 'DINO' })] }],
  ])('is malformed for %s', (_, raw) => {
    expect(parseContactsInput(raw)).toEqual({ ok: false, code: 'malformed' });
  });

  it('names a method failure', () => {
    expect(
      parseContactsInput({ contacts: [contact({ methods: [{ ...wallet, mobile: '1' }] })] }),
    ).toEqual({
      ok: false,
      code: 'invalid_method',
    });
  });

  it('reads a contact id query', () => {
    expect(parseContactIdQuery('ct_abc')).toBe('ct_abc');
    expect(parseContactIdQuery('abc')).toBeNull();
    expect(parseContactIdQuery(['ct_abc'])).toBeNull();
  });
});
