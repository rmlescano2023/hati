import { describe, expect, it } from 'vitest';
import type { NotificationItem } from '../types';
import {
  badgeText,
  bellLabel,
  notificationTarget,
  notificationText,
  notificationTime,
  requestLine,
} from './notifications';

const base = { id: 'ntf_1', createdAt: '2026-12-07T10:00:00.000Z', read: false };
const claim = (over: Record<string, unknown> = {}) =>
  ({
    ...base,
    type: 'claim_received',
    sessionId: 's1',
    title: 'Dec 3',
    debtor: 'Ben',
    creditor: 'Ana',
    amountCents: 125000,
    count: 1,
    toYou: true,
    ...over,
  }) as NotificationItem;
const request = (over: Record<string, unknown> = {}) =>
  ({
    ...base,
    type: 'friend_request',
    friendshipId: 'fr_1',
    actorName: 'Carla',
    requestStatus: 'pending',
    ...over,
  }) as Extract<NotificationItem, { type: 'friend_request' }>;

describe('notificationText (requirements 6.3)', () => {
  it('reads a claim on the recipient own line as "paid you"', () => {
    expect(notificationText(claim())).toBe('Ben says they paid you ₱1,250.00 for “Dec 3”.');
  });

  it('names the creditor when the recipient is the organizer for someone off Hati', () => {
    expect(notificationText(claim({ toYou: false, creditor: 'Dan' }))).toBe(
      'Ben says they paid Dan ₱1,250.00 for “Dec 3”.',
    );
  });

  it('counts the people when one send covered several', () => {
    expect(notificationText(claim({ count: 3, toYou: false }))).toBe(
      'Ben says they paid 3 people ₱1,250.00 for “Dec 3”.',
    );
  });

  it('reads a confirmation and a decline', () => {
    const decided = { ...base, sessionId: 's1', title: 'Trip', creditor: 'Ana', amountCents: 50000 };
    expect(notificationText({ ...decided, type: 'claim_confirmed' })).toBe(
      'Your ₱500.00 to Ana for “Trip” was confirmed.',
    );
    expect(notificationText({ ...decided, type: 'claim_declined' })).toBe(
      "Your ₱500.00 to Ana for “Trip” wasn't confirmed. Talk to Ana, then send it again.",
    );
  });

  it('reads the friend, invite and join types, with "A Hati user" for no name', () => {
    expect(notificationText(request())).toBe('Carla wants to be friends on Hati.');
    expect(notificationText(request({ actorName: null }))).toBe(
      'A Hati user wants to be friends on Hati.',
    );
    expect(
      notificationText({ ...base, type: 'friend_accepted', friendshipId: 'fr_1', actorName: 'Carla' }),
    ).toBe('Carla accepted your friend request.');
    expect(
      notificationText({
        ...base,
        type: 'session_invite',
        title: 'Trip',
        member: 'Ben',
        token: 'tok',
        actorName: 'Ana',
      }),
    ).toBe('Ana sent you “Trip”. Join as Ben.');
    expect(
      notificationText({
        ...base,
        type: 'member_joined',
        sessionId: 's1',
        title: 'Trip',
        member: 'Ben',
        actorName: null,
      }),
    ).toBe('A Hati user joined “Trip” as Ben.');
  });
});

describe('requestLine (AC-F2.19 to AC-F2.21)', () => {
  it('is null while pending, and says the answer otherwise', () => {
    expect(requestLine(request())).toBeNull();
    expect(requestLine(request({ requestStatus: 'accepted' }))).toBe("You're now friends with Carla.");
    expect(requestLine(request({ requestStatus: 'declined' }))).toBe('Request declined.');
    expect(requestLine(request({ requestStatus: null }))).toBe('This request is no longer available.');
  });
});

describe('notificationTime (AC-F2.12)', () => {
  const now = new Date(2026, 11, 7, 12, 0, 0);
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
  const MIN = 60_000;
  const HOUR = 60 * MIN;

  it('says Just now under a minute, and for a time in the future', () => {
    expect(notificationTime(ago(59_000), now)).toBe('Just now');
    expect(notificationTime(ago(-5 * MIN), now)).toBe('Just now');
  });

  it('counts minutes then hours', () => {
    expect(notificationTime(ago(MIN), now)).toBe('1 min ago');
    expect(notificationTime(ago(59 * MIN), now)).toBe('59 min ago');
    expect(notificationTime(ago(HOUR), now)).toBe('1 h ago');
    expect(notificationTime(ago(23 * HOUR), now)).toBe('23 h ago');
  });

  it('says Yesterday for yesterday, and the date after that', () => {
    expect(notificationTime(ago(25 * HOUR), now)).toBe('Yesterday');
    expect(notificationTime(new Date(2026, 11, 4, 9).toISOString(), now)).toBe('Dec 4');
  });
});

describe('badgeText and bellLabel', () => {
  it('shows nothing for none, the number to nine, and 9+ above', () => {
    expect([0, 1, 9, 10, 120].map(badgeText)).toEqual(['', '1', '9', '9+', '9+']);
  });

  it('names the real count, and drops it when inert', () => {
    expect(bellLabel(0, false)).toBe('Notifications');
    expect(bellLabel(3, false)).toBe('Notifications, 3 unread');
    expect(bellLabel(120, false)).toBe('Notifications, 120 unread');
    expect(bellLabel(3, true)).toBe('Notifications');
  });
});

describe('notificationTarget', () => {
  it('sends claims and joins to the session, friends to Friends, an invite to the join flow', () => {
    expect(notificationTarget(claim())).toEqual({ kind: 'session', sessionId: 's1', title: 'Dec 3' });
    expect(notificationTarget(request())).toEqual({ kind: 'friends' });
    expect(
      notificationTarget({
        ...base,
        type: 'session_invite',
        title: 'Trip',
        member: 'Ben',
        token: 'tok',
        actorName: null,
      }),
    ).toEqual({ kind: 'join', token: 'tok', member: 'Ben' });
    expect(
      notificationTarget({
        ...base,
        type: 'member_joined',
        sessionId: 's2',
        title: 'T',
        member: 'B',
        actorName: null,
      }),
    ).toEqual({ kind: 'session', sessionId: 's2', title: 'T' });
  });
});
