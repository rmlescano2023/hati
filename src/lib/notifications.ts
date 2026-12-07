import type { NotificationItem } from '../types';
import { formatCents } from './collection';

/** Where a tap on a notification goes. The friend and join kinds are acted on by Track C. */
export type NotificationTarget =
  | { kind: 'session'; sessionId: string; title: string }
  | { kind: 'friends' }
  | { kind: 'join'; token: string; member: string };

/** The other account's name as a notification shows it; an account with no name is still someone. */
const nameOf = (item: { actorName: string | null }): string => item.actorName ?? 'A Hati user';

/** The title in curly quotes, as every session-bearing notification shows it. */
const quoted = (title: string): string => `“${title}”`;

/** The sentence a notification reads as (requirements 6.3). */
export function notificationText(item: NotificationItem): string {
  switch (item.type) {
    case 'claim_received': {
      const amount = formatCents(item.amountCents);
      if (item.count > 1) {
        return `${item.debtor} says they paid ${item.count} people ${amount} for ${quoted(item.title)}.`;
      }
      const who = item.toYou ? 'you' : item.creditor;
      return `${item.debtor} says they paid ${who} ${amount} for ${quoted(item.title)}.`;
    }
    case 'claim_confirmed':
      return `Your ${formatCents(item.amountCents)} to ${item.creditor} for ${quoted(item.title)} was confirmed.`;
    case 'claim_declined':
      return `Your ${formatCents(item.amountCents)} to ${item.creditor} for ${quoted(item.title)} wasn't confirmed. Talk to ${item.creditor}, then send it again.`;
    case 'friend_request':
      return `${nameOf(item)} wants to be friends on Hati.`;
    case 'friend_accepted':
      return `${nameOf(item)} accepted your friend request.`;
    case 'session_invite':
      return `${nameOf(item)} sent you ${quoted(item.title)}. Join as ${item.member}.`;
    case 'member_joined':
      return `${nameOf(item)} joined ${quoted(item.title)} as ${item.member}.`;
  }
}

/**
 * The line under a friend request once it is answered, or null while it is pending, which is when
 * the buttons show (AC-F2.19 to AC-F2.21).
 */
export function requestLine(item: Extract<NotificationItem, { type: 'friend_request' }>): string | null {
  if (item.requestStatus === 'pending') return null;
  if (item.requestStatus === 'accepted') return `You're now friends with ${nameOf(item)}.`;
  if (item.requestStatus === 'declined') return 'Request declined.';
  return 'This request is no longer available.';
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const sameLocalDay = (a: Date, b: Date): boolean =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** A short relative time (AC-F2.12). A time in the future, from clock skew, counts as just now. */
export function notificationTime(createdAt: string, now: Date): string {
  const then = new Date(createdAt);
  const diff = now.getTime() - then.getTime();
  if (diff < MINUTE) return 'Just now';
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)} min ago`;
  if (diff < DAY) return `${Math.floor(diff / HOUR)} h ago`;
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (sameLocalDay(then, yesterday)) return 'Yesterday';
  return then.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** Where a tap on this notification goes. */
export function notificationTarget(item: NotificationItem): NotificationTarget {
  switch (item.type) {
    case 'claim_received':
    case 'claim_confirmed':
    case 'claim_declined':
    case 'member_joined':
      return { kind: 'session', sessionId: item.sessionId, title: item.title };
    case 'friend_request':
    case 'friend_accepted':
      return { kind: 'friends' };
    case 'session_invite':
      return { kind: 'join', token: item.token, member: item.member };
  }
}

/** The badge's text: nothing for none, and "9+" above nine. */
export function badgeText(n: number): string {
  if (n <= 0) return '';
  return n > 9 ? '9+' : String(n);
}

/** The bell's accessible name; inert it reads as plain "Notifications", with no count. */
export function bellLabel(n: number, inert: boolean): string {
  return inert || n <= 0 ? 'Notifications' : `Notifications, ${n} unread`;
}
