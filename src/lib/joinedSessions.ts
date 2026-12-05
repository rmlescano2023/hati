import {
  NOT_IN_SESSION,
  formatCents,
  markAllText,
  matchMember,
  resolveMe,
  type KnownNames,
} from './collection.js';
import { formatLocalDate, formatLocalDateTime } from './format.js';
import type { Claim, InvitePreview, JoinAnswer, Participant, Payment, Session } from '../types';

/**
 * The rules of joined sessions that the server and the app must agree on. It is DOM-free and
 * imported by `api/`, so the server's view of a session and the app's reading of it can't drift.
 * It imports only `collection.ts` and `format.ts`: `collection.ts` imports `sessionLabel.ts`, so
 * neither of those may import this file.
 */

/** 128 random bits as base64url: 22 characters, no padding. */
const INVITE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{22}$/;

/** Whether a value has the shape of an invite token. A shape check only: it says nothing about whether the link works. */
export const isInviteToken = (raw: unknown): raw is string =>
  typeof raw === 'string' && INVITE_TOKEN_PATTERN.test(raw);

/** A claim as the server stores it: the sender's account is known here and goes no further. */
export type ClaimRow = Omit<Claim, 'mine'> & { claimedBy: string };

/**
 * The payments and claims a caller may see of one session, and the one place that rule lives: the
 * session GET and every 409 body that carries a ledger both go through it (D1, BR-C8).
 *
 * The organizer sees every payment and the pending claims, never a declined one. A participant
 * sees the payments on their own lines, and the claims that are theirs: ones they sent as the
 * debtor, pending or declined, and pending ones waiting on them as the creditor. `claimedBy` is
 * stripped and `mine` is set from `userId`, so no account id reaches a client.
 */
export function visibleLedger(
  access: { role: 'owner' } | { role: 'participant'; member: string },
  payments: Payment[],
  claims: ClaimRow[],
  userId: string,
): { payments: Payment[]; claims: Claim[] } {
  const shown =
    access.role === 'owner'
      ? { payments, claims: claims.filter((c) => c.status === 'pending') }
      : {
          payments: payments.filter(
            (p) => p.debtor === access.member || p.creditor === access.member,
          ),
          claims: claims.filter(
            (c) =>
              (c.debtor === access.member && c.claimedBy === userId) ||
              (c.creditor === access.member && c.status === 'pending'),
          ),
        };
  return {
    payments: shown.payments,
    claims: shown.claims.map(({ claimedBy, ...claim }) => ({
      ...claim,
      mine: claimedBy === userId,
    })),
  };
}

/**
 * What a participant is allowed to see of a session (D1): everything about it, but only the
 * payments on their own lines, and never the organizer's pick or who else joined. The claims it is
 * given have already been through `visibleLedger`, so that rule isn't repeated here. `withAccount`
 * is which members have an account on it, which only decides whose name a claim waits on.
 */
export function participantView(
  session: Session,
  member: string,
  organizerName: string | null,
  withAccount: string[],
): Session {
  return {
    ...session,
    me: member,
    role: 'participant',
    organizerName,
    participants: [],
    withAccount,
    payments: session.payments.filter((p) => p.debtor === member || p.creditor === member),
  };
}

/**
 * What the "anything changed?" check compares: each session as the viewer is sent it, with the
 * activity time left out. It is taken over exactly the array a full load would send, so it covers
 * every insert, deletion and edit the viewer could see, and nothing they can't: a participant's
 * sessions have already been through `participantView`. The activity time is left out so that
 * opening a session on another device doesn't cause a reload.
 */
export const stateText = (sessions: Session[]): string =>
  JSON.stringify(sessions.map((s) => ({ ...s, activityAt: null })));

/**
 * The `me` a save of a finished session stores. Only the pick can change on a finished session,
 * and never to a member someone has already joined as, so the organizer and a participant are
 * never the same person (BR-R1). Anything that isn't a valid change keeps what is stored.
 */
export function closedSessionMe(
  stored: string | null,
  incoming: string | null,
  members: string[],
  claimed: string[],
): string | null {
  if (incoming === null) return stored;
  if (incoming === NOT_IN_SESSION) return NOT_IN_SESSION;
  return members.includes(incoming) && !claimed.includes(incoming) ? incoming : stored;
}

/** The members already on Hati: the ones an account has joined as. Only these are labelled so. */
export const onHatiMembers = (members: string[], claimed: string[]): string[] =>
  members.filter((m) => claimed.includes(m));

/**
 * The member the organizer is, worked out exactly as Collection places them: the stored pick when
 * it is a member, nobody when they said they aren't in the session, otherwise their profile name's
 * match. A nickname-only match is only a suggestion there, so it doesn't count here. Members
 * someone has joined as are skipped, as Collection skips them (AC-14.2). The join uses this, so a
 * joiner is never offered the member who is already the organizer, whether or not they ever picked
 * (BR-J4).
 */
export function organizerMember(
  session: { me: string | null; members: string[] },
  claimed: string[],
  names: KnownNames,
): string | null {
  const me = resolveMe(
    {
      me: session.me,
      members: session.members,
      participants: claimed.map((member) => ({ member, name: null, joinedAt: '' })),
    },
    names,
  );
  return me.kind === 'member' ? me.name : null;
}

/** The members a joiner can still be: listed, and not already joined as. */
export const claimableMembers = (preview: Pick<InvitePreview, 'members' | 'onHati'>): string[] =>
  preview.members.filter((m) => !preview.onHati.includes(m));

/**
 * Who the join dialog starts on: a profile-name hit among the claimable members is preselected, a
 * nickname hit is only suggested, and anything else leaves the choice to the user. It is the
 * same matching Collection uses, so a member already on Hati can never be picked by it.
 */
export function joinPreselect(
  preview: Pick<InvitePreview, 'members' | 'onHati'>,
  names: KnownNames,
): { value: string | null; suggested: string | null } {
  const match = matchMember(claimableMembers(preview), names);
  if (match === null) return { value: null, suggested: null };
  return match.via === 'profile'
    ? { value: match.member, suggested: null }
    : { value: null, suggested: match.member };
}

const OUTCOMES = new Set(['own', 'already', 'open', 'paid', 'joined']);

/**
 * What a preview or join request's answer means to the app. Only a status and a body the server
 * is known to send count as an answer; anything else, including no answer at all, is a failure to
 * check, which is not the same as a dead link.
 */
export function joinAnswerFrom(status: number | null, body: unknown): JoinAnswer {
  const record =
    typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : null;
  if ((status === 200 || status === 201) && record && OUTCOMES.has(String(record.outcome))) {
    return record as unknown as JoinAnswer;
  }
  if (
    status === 409 &&
    record?.code === 'taken' &&
    typeof record.preview === 'object' &&
    record.preview
  ) {
    return { outcome: 'taken', preview: record.preview as InvitePreview };
  }
  if (status === 400 || status === 404) return { outcome: 'dead' };
  return { outcome: 'failed' };
}

/**
 * The one claimable member the joiner's names point at, or null. A profile-name hit counts, and
 * failing that a nickname hit, each only when it is exactly one member (`matchMember`'s rule), so
 * an ambiguous name, the organizer's member and a member already joined never match.
 */
export const joinMatch = (
  preview: Pick<InvitePreview, 'members' | 'onHati'>,
  names: KnownNames,
): string | null => {
  const pre = joinPreselect(preview, names);
  return pre.value ?? pre.suggested;
};

/** Which view the join prompt opens on: a confirm for one match, otherwise the list. */
export const joinPromptView = (match: string | null, wantsList: boolean): 'confirm' | 'list' =>
  match !== null && !wantsList ? 'confirm' : 'list';

export type JoinStage = 'own' | 'already' | 'dead' | 'failed' | 'full' | 'paid' | 'pick' | 'joined';

/** The dialog an answer calls for. A session with nobody left to be is "full", not a picker with nothing to pick. */
export function joinStage(answer: JoinAnswer): JoinStage {
  switch (answer.outcome) {
    case 'own':
    case 'already':
    case 'dead':
    case 'failed':
    case 'paid':
    case 'joined':
      return answer.outcome;
    case 'open':
    case 'taken':
      return claimableMembers(answer.preview).length === 0 ? 'full' : 'pick';
  }
}

/**
 * Whether an invite link's flow may start: one is waiting, no welcome, tour or sign-off is up, and
 * the user isn't in a practice. It doesn't wait for the first load: "Checking…" shows at once and
 * the link is checked meanwhile (BR-G1 as amended).
 */
export const joinFlowStarts = (s: { pending: boolean; phase: string; practice: boolean }): boolean =>
  s.pending && s.phase === 'off' && !s.practice;

/**
 * Whether the flow may show what the link came to: the sessions and the profile have loaded,
 * because the preselect, "own" and "already" read them. A profile that failed to load still lets it
 * through, without a preselect.
 */
export const joinFlowReady = (s: { loaded: boolean; profileStatus: string }): boolean =>
  s.loaded && s.profileStatus !== 'loading';

/**
 * Whether "New Collection" is offered now: the sessions have loaded, the profile is ready
 * (stricter than `joinFlowReady`, which lets a failed profile through for an opened link), no
 * welcome, tour or sign-off is showing, the user isn't in a practice, and no invite link's flow is
 * open.
 */
export const joinOffered = (s: {
  loaded: boolean;
  profileStatus: string;
  phase: string;
  practice: boolean;
  joinOpen: boolean;
}): boolean =>
  s.loaded && s.profileStatus === 'ready' && s.phase === 'off' && !s.practice && !s.joinOpen;

const org = (name: string | null, capital: boolean): string =>
  name ?? (capital ? 'The organizer' : 'the organizer');

export const sharedByLine = (name: string | null): string =>
  name === null ? 'Shared with you' : `Shared by ${name}`;

/** The second line of a member's row in Share with members: just when they joined (round 5). */
export const joinedRowLine = (p: Participant): string => `Joined ${formatLocalDate(p.joinedAt)}`;

/**
 * What follows the organizer's name in the join prompt's first line. The prompt sets the name apart
 * in the accent colour, so the line is built from the name and this tail rather than as one string.
 */
export const JOIN_SHARED_REST =
  ' shared this session. Pick who you are, and your share of it shows up in your Collection.';

export const joinSharedLine = (name: string | null): string =>
  name === null
    ? "You've been invited to this session. Pick who you are, and your share of it shows up in your Collection."
    : `${name}${JOIN_SHARED_REST}`;

/**
 * The confirm view's version of the line above: the joiner is asked to confirm a member rather than
 * pick one. The list view keeps `joinSharedLine`.
 */
export const JOIN_CONFIRM_REST =
  " shared this session. Confirm it's you, and your share of it shows up in your Collection.";

export const joinConfirmLine = (name: string | null): string =>
  name === null
    ? "You've been invited to this session. Confirm it's you, and your share of it shows up in your Collection."
    : `${name}${JOIN_CONFIRM_REST}`;

export const joinReadOnlyLine = (name: string | null): string =>
  `You can see the whole session, but only ${org(name, false)} can change it. ${org(name, true)} will see your Hati name and when you joined.`;

export const nameTakenLine = (name: string | null): string =>
  `Is your name taken? Ask ${org(name, false)} to remove it, then open the link again.`;

export const takenMessage = (member: string): string =>
  `Someone else just joined as ${member}. Pick who you are again.`;

/** `place` is where the session is for this viewer, so the sentence agrees with the dialog's button. */
export const alreadyMessage = (
  title: string,
  member: string,
  place: 'collection' | 'history' = 'collection',
): string =>
  `“${title}” is in your ${place === 'history' ? 'History' : 'Collection'}. You joined as ${member}.`;

/**
 * Said to the organizer opening their own link. In Collection they can still share it, so it says
 * so; once the session has settled for them it is in History and the sharing line goes.
 */
export const ownMessage = (
  title: string,
  place: 'collection' | 'history' = 'collection',
): string =>
  place === 'history'
    ? `You're the organizer of “${title}”, so it's already in your History.`
    : `You're the organizer of “${title}”, so it's already in your Collection. Share this link with the others so they can track their own payments.`;

export const everyoneJoinedMessage = (title: string, name: string | null): string =>
  `Every member of “${title}” is already on Hati. If one of them is you, ask ${org(name, false)} to remove that member, then open the link again.`;

export const inviteIntro = (title: string): string =>
  `Anyone with this link can sign in to Hati, pick who they are in “${title}”, and track their own payments. They can see the whole session but can't change it.`;

export const removeMessage = (p: Participant, title: string, hasPending = false): string =>
  `${p.name ?? 'This account'} joined “${title}” as ${p.member}. Removing them takes the session out of their Collection and History. Payments already recorded stay. They can join again with the invite link unless you reset it.${hasPending ? " Any payment they've said they made that's still waiting is withdrawn." : ''}`;

export const stopTrackingMessage = (name: string | null, hasPending = false): string =>
  `It leaves your Collection and History. ${org(name, true)} keeps the session, and payments already recorded stay. You can join again with the invite link if it still works.${hasPending ? " Any payment you've said you made that's still waiting for confirmation is withdrawn." : ''}`;

/**
 * The name a claim waits on: the creditor when they have an account on the session, otherwise the
 * organizer, who decides for everyone without one (BR-C19). Lower case mid-sentence.
 */
export const deciderName = (
  creditor: string,
  withAccount: string[],
  organizerName: string | null,
): string => (withAccount.includes(creditor) ? creditor : (organizerName ?? 'the organizer'));

export const waitingLine = (cents: number, decider: string): string =>
  `${formatCents(cents)} waiting for ${decider} to confirm`;

export const toConfirmLine = (cents: number): string =>
  `${formatCents(cents)} waiting for you to confirm`;

export const youSaidLine = (cents: number): string => `You said you paid ${formatCents(cents)}`;

export const waitingForLine = (decider: string): string => `Waiting for ${decider} to confirm`;

export const saysTheyPaidLine = (debtor: string, cents: number): string =>
  `${debtor} says they paid ${formatCents(cents)}`;

export const saysTheyPaidOtherLine = (debtor: string, creditor: string, cents: number): string =>
  `${debtor} says they paid ${creditor} ${formatCents(cents)}`;

export const notConfirmedLine = (cents: number, at: string): string =>
  `Not confirmed: the ${formatCents(cents)} you said you paid on ${formatLocalDateTime(at)}`;

export const talkToLine = (creditor: string): string =>
  `If you did pay, talk to ${creditor}, then send it again.`;

export const notOnHatiLine = (creditor: string): string =>
  `${creditor} isn't on Hati, so you confirm it.`;

export const toConfirmCountLine = (n: number): string =>
  n === 1 ? '1 payment to confirm' : `${n} payments to confirm`;

export const waitingSummaryLine = (cents: number): string =>
  `${formatCents(cents)} waiting for confirmation`;

/** `own` is a claim on the decider's own line, "paid you"; otherwise it names the creditor. */
export const declineMessage = (
  debtor: string,
  creditor: string,
  cents: number,
  at: string,
  own: boolean,
): string =>
  `${debtor} said they paid ${own ? 'you' : creditor} ${formatCents(cents)} on ${formatLocalDateTime(at)}. Declining records nothing, and ${debtor} will see that it wasn't confirmed.`;

export const confirmOthersMessage = (
  debtor: string,
  creditor: string,
  cents: number,
  title: string,
): string => `This records ${formatCents(cents)} paid by ${debtor} to ${creditor} on “${title}”.`;

export const withdrawMessage = (creditor: string, cents: number, at: string): string =>
  `This takes back the ${formatCents(cents)} you said you paid ${creditor} on ${formatLocalDateTime(at)}. Nothing was recorded yet.`;

/** What Mark all as paid confirms on a joined card, by which sides have something open. */
export function joinedMarkAllMessage(title: string, owedCents: number, oweCents: number): string {
  if (owedCents > 0 && oweCents > 0) {
    return `This records the ${formatCents(owedCents)} still owed to you as received, and tells the people you owe that you've paid them ${formatCents(oweCents)}. What you've paid counts once it's confirmed.`;
  }
  if (oweCents > 0) {
    return `This tells the people you owe on “${title}” that you've paid them ${formatCents(oweCents)}, one payment per person. Each counts once it's confirmed, and you can withdraw any of them until then.`;
  }
  return markAllText(title, owedCents, 0);
}

/**
 * Why a payment or claim over the cap is refused (A3). `remaining` is what is left on the line and
 * `open` is that minus what is pending, so a line fully covered by pending claims says so rather
 * than quoting a figure the user can't use.
 */
export function overCapMessage(remainingCents: number, openCents: number): string {
  if (remainingCents === 0) return 'This line is already paid in full.';
  if (openCents === 0) return "What's left on this line is already waiting for confirmation.";
  return `Only ${formatCents(openCents)} is left on this line.`;
}

/** Why a confirm is refused when less is left than the claim (AC-21.5, A3). */
export function overConfirmMessage(remainingCents: number, debtor: string): string {
  if (remainingCents === 0) {
    return "This line is already paid in full, so this can't be confirmed. Decline it.";
  }
  return `Only ${formatCents(remainingCents)} is left on this line, so this can't be confirmed. Decline it, or ask ${debtor} to withdraw it and send what's left.`;
}

/** Said when the viewer's own action settles a session: it has left Collection for History (AC-H8.1). */
export const movedToHistoryLine = (title: string): string =>
  `“${title}” is paid in full and has moved to History.`;

/** The same, for several at once (AC-H8.2). */
export const movedManyLine = (n: number): string =>
  `${n} sessions are settled and have moved to History.`;

/** Said on History detail when an undo or a changed pick brings the session back (AC-H6.1, AC-H6.6, AC-H6.7). */
export const backInCollectionLine = (title: string, why: 'undo' | 'change'): string =>
  why === 'undo'
    ? `“${title}” is back in Collection, because a payment was undone.`
    : `“${title}” is back in Collection, because you changed who you are in it.`;

/** Said when an arrival lands on a session that is already in History for the viewer (AC-H9.2, AC-H9.4). */
export const nothingToDoLine = (title: string): string =>
  `There's nothing for you to collect or pay in “${title}”, so it's in History.`;
