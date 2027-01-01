import { describe, expect, it, vi } from 'vitest';
import { notify, toItem, type NotificationRow } from '../../api/_notify';

/** `notify` and `toItem` from `api/_notify.ts`, against a recording `sql`. */

vi.mock('../../api/_shared.js', () => ({
  iso: (v: Date | string) => (v instanceof Date ? v.toISOString() : String(v)),
}));

function recorder() {
  const statements: { text: string; values: unknown[] }[] = [];
  const sql = (strings: TemplateStringsArray, ...values: unknown[]) => {
    statements.push({ text: strings.join('?').replace(/\s+/g, ' ').trim(), values });
    return Promise.resolve({ rows: [], rowCount: 0 });
  };
  return { db: { sql } as never, statements };
}

describe('notify (BR-NT4)', () => {
  it('sends no statement when the recipient is the actor', async () => {
    const { db, statements } = recorder();
    await notify(db, { userId: 'u1', type: 'member_joined', actorId: 'u1', sessionId: 's', data: {} });
    expect(statements).toHaveLength(0);
  });

  it('inserts one row with clock_timestamp() otherwise', async () => {
    const { db, statements } = recorder();
    await notify(db, {
      userId: 'u1',
      type: 'member_joined',
      actorId: 'u2',
      sessionId: 's',
      data: { title: 'T', member: 'Ben' },
    });
    expect(statements).toHaveLength(1);
    expect(statements[0].text).toMatch(/^insert into notifications/);
    expect(statements[0].text).toContain('clock_timestamp()');
    expect(statements[0].values[0]).toMatch(/^ntf_[A-Za-z0-9]+$/);
    expect(statements[0].values.slice(1)).toEqual([
      'u1',
      'member_joined',
      'u2',
      's',
      '{"title":"T","member":"Ben"}',
    ]);
  });
});

describe('toItem (BR-NT9)', () => {
  const row = (over: Partial<NotificationRow>): NotificationRow => ({
    id: 'ntf_1',
    type: 'claim_received',
    session_id: 's1',
    data: {},
    created_at: new Date('2026-12-07T10:00:00.000Z'),
    read_at: null,
    actor_name: null,
    request_status: null,
    ...over,
  });

  it('maps a claim, with the session and the read flag, and nothing else from data', () => {
    const item = toItem(
      row({
        data: { title: 'T', debtor: 'Ben', creditor: 'Ana', amountCents: 500, count: 2, toYou: false, secret: 'x' },
        read_at: new Date(),
      }),
    );
    expect(item).toEqual({
      id: 'ntf_1',
      type: 'claim_received',
      createdAt: '2026-12-07T10:00:00.000Z',
      read: true,
      sessionId: 's1',
      title: 'T',
      debtor: 'Ben',
      creditor: 'Ana',
      amountCents: 500,
      count: 2,
      toYou: false,
    });
  });

  it('maps a decision', () => {
    expect(
      toItem(row({ type: 'claim_declined', data: { title: 'T', creditor: 'Ana', amountCents: 5 } })),
    ).toMatchObject({ type: 'claim_declined', sessionId: 's1', creditor: 'Ana', amountCents: 5 });
  });

  it('maps a join with the actor name, and a friend request without its via', () => {
    expect(
      toItem(row({ type: 'member_joined', data: { title: 'T', member: 'Ben' }, actor_name: 'Ana' })),
    ).toMatchObject({ type: 'member_joined', member: 'Ben', actorName: 'Ana' });
    const request = toItem(
      row({
        type: 'friend_request',
        session_id: null,
        data: { friendshipId: 'fr_1', via: 'link' },
        actor_name: null,
        request_status: 'pending',
      }),
    );
    expect(request).toMatchObject({ friendshipId: 'fr_1', actorName: null, requestStatus: 'pending' });
    expect(JSON.stringify(request)).not.toContain('via');
  });

  it('maps an invite, and leaves out a type it does not know', () => {
    expect(
      toItem(
        row({ type: 'session_invite', data: { title: 'T', member: 'Ben', token: 'tok' }, actor_name: 'Ana' }),
      ),
    ).toMatchObject({ type: 'session_invite', token: 'tok', member: 'Ben' });
    expect(toItem(row({ type: 'mystery' }))).toBeNull();
  });
});
