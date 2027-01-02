# Spec: Foundation for payment details, notifications and friends (0.14.0)

Tech-lead, 2026-12-07. Code read at `origin/main` 9dd03d0 (0.13.3).

Sources:
- the requirements, which are final:
  [`payments-notifications-friends-requirements.md`](payments-notifications-friends-requirements.md)
  (section 13, Foundation row);
- the architect's brief, section 5.1 and the owner's answers in section 11.

The other three specs build on this one:
- [`payment-details.md`](payment-details.md) (Track A: F1 and F3);
- [`notifications.md`](notifications.md) (Track B: F2);
- [`friends.md`](friends.md) (Track C: F4, What's new v4, the guide, and the version).

## 1. Summary

This PR adds every table, column and index the four features need, plus the shared TypeScript types,
and nothing else. It is the only change to `scripts/db/schema.sql` in 0.14.0, so the three tracks can
build in parallel against one data model.

No behaviour changes, so no acceptance criterion is checked here. Merging it to `main` auto-promotes
to sit, which is harmless because nothing reads the new columns yet. The schema is then applied
once to the shared Neon `main` database, which the owner approved on 2026-12-07 (architect Q2).

## 2. Layers touched

| Layer | File | Change |
|---|---|---|
| Schema | `scripts/db/schema.sql` | Append section 3 below, verbatim, after the `payment_claims` block. |
| Types | `src/types/index.ts` | Add section 4's types, plus the `payTo` field on `Session`. |

Nothing else changes: no API, client, UI, PDF, tour or tests.

## 3. Data model

### 3.1 The SQL, appended to `scripts/db/schema.sql`

Every statement is `if not exists`. Nothing existing is altered, rewritten, dropped or backfilled:
- the new columns are nullable;
- the new tables are empty.

The comment style follows the file.

```sql
-- The account's own payment methods (F3): a JSON array of 0 to 3 methods, validated by
-- src/lib/payMethods.ts. The order is the preference, so the first is the preferred one and no
-- flag or constraint is needed to keep exactly one. Methods are always read and replaced as a set,
-- which is why they are a sub-document on the row rather than a table. Null means none, as does [].
alter table users add column if not exists pay_methods jsonb;

-- The account's personal add-me link token (F4): 128 random bits from the server, base64url (22
-- characters), like invite_token. Null until the account first asks for its link; Reset replaces
-- it, so the old link stops working at once.
alter table users add column if not exists friend_token text;

create unique index if not exists users_friend_token_idx
  on users (friend_token) where friend_token is not null;

-- The receivers' payment details as the SOA prints them (F1): a JSON array of
-- { member, methods }, receivers only, in Net Balances order. Only the save that finishes the
-- session writes it, and nothing changes it after, as with due_date. Null means the session was
-- finished before 0.14.0, or finished with no details for anyone; nothing is backfilled.
alter table expense_sessions add column if not exists pay_to jsonb;

-- An account's private saved contacts: people who aren't on Hati, with their payment details (F3).
-- No other account ever reads, matches against or changes them.
create table if not exists contacts (
  id         text primary key,          -- client-minted "ct_xxx", so a retried save is idempotent
  user_id    text not null references users (id) on delete cascade,
  name       text not null,             -- tidied as a profile name is
  nicknames  text[] not null default '{}',
  methods    jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists contacts_user_id_idx on contacts (user_id);

-- One contact per name per account, ignoring case.
create unique index if not exists contacts_user_name_idx on contacts (user_id, lower(name));

-- One row per pair of accounts (F4): a request, then a friendship. Removing a friend deletes the
-- row, so the pair starts again from nothing. The unique index on the unordered pair makes A->B and
-- B->A impossible at once.
create table if not exists friendships (
  id           text primary key,        -- server-minted "fr_xxx"; the only handle a client holds
  requester_id text not null references users (id) on delete cascade,
  addressee_id text not null references users (id) on delete cascade,
  status       text not null default 'pending'
                 check (status in ('pending', 'accepted', 'declined')),
  created_at   timestamptz not null default now(),
  decided_at   timestamptz,
  check (requester_id <> addressee_id)
);

create unique index if not exists friendships_pair_idx
  on friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

create index if not exists friendships_requester_idx on friendships (requester_id);

create index if not exists friendships_addressee_idx on friendships (addressee_id);

-- In-app notifications (F2), written in the same transaction as the action that causes them.
-- `type` has no check constraint, unlike the status columns: adding a type later would mean
-- dropping and re-adding a constraint, which can't be written as `if not exists`. The union in
-- src/types/index.ts is the guard. `data` holds the text the notification needs (member names,
-- amounts, the session's title), fixed when it is made. The actor's account id is never sent to a
-- client; only their profile name is, read live.
create table if not exists notifications (
  id         text primary key,          -- server-minted "ntf_xxx"
  user_id    text not null references users (id) on delete cascade,  -- the recipient
  type       text not null,
  actor_id   text references users (id) on delete set null,
  session_id text references expense_sessions (id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  read_at    timestamptz
);

create index if not exists notifications_user_created_idx
  on notifications (user_id, created_at desc);

create index if not exists notifications_unread_idx
  on notifications (user_id) where read_at is null;

create index if not exists notifications_session_id_idx on notifications (session_id);
```

### 3.2 Existing rows

- `users.pay_methods` and `users.friend_token` are null on every existing account. That reads as
  "no methods" and "no link yet".
- `expense_sessions.pay_to` is null on every existing session. That reads as "finished before
  0.14.0", which shows no "How to pay" anywhere (BR-PD4).
- The new tables start empty.

Nothing is backfilled.

### 3.3 Idempotent and non-destructive

- `scripts/db/apply-schema.ts` runs the whole file, so a second run must be a no-op. Every new
  statement is `add column if not exists`, `create table if not exists` or
  `create [unique] index if not exists`.
- Nothing is dropped, renamed or rewritten, and no `update` or `delete` runs.
- `friendships` has two check constraints, written inline in `create table`. They exist only on the
  run that creates the table, so a re-run never touches them.

## 4. Shared types (`src/types/index.ts`)

Add after the `Claim`, `NewClaim` and `ClaimDecision` block. The comments carry the rules the
tracks rely on.

```ts
/** GCash or Maya; shown as "GCash" and "Maya". */
export type EwalletProvider = 'gcash' | 'maya';

/**
 * One way to pay a person (F1, F3). `id` is client-minted `pm_xxx`. Text fields are stored trimmed;
 * `accountNumber` is digits only and `mobile` is `09XXXXXXXXX`. `qr` is the decoded text of a QR Ph
 * payment code, never an image. Validated by `src/lib/payMethods.ts` in the browser and the API.
 */
export type PayMethod =
  | { id: string; type: 'qr'; label: string; accountName: string; qr: string }
  | { id: string; type: 'bank'; bank: string; accountName: string; accountNumber: string }
  | {
      id: string;
      type: 'ewallet';
      provider: EwalletProvider;
      accountName: string;
      mobile: string;
    };

export type PayMethodType = PayMethod['type'];

/** One receiver's details as fixed onto a session at Finish: 1 to 3 methods, the first preferred. */
export type PayToEntry = { member: string; methods: PayMethod[] };

/** Receivers only, in Net Balances order. Never empty: a session with none has `payTo: null`. */
export type PayTo = PayToEntry[];

/** A saved contact: someone not on Hati, private to the account that keeps it (BR-SD5). */
export type Contact = {
  /** Client-minted `ct_xxx`. */
  id: string;
  /** Tidied as a profile name is (`normaliseProfileName`). */
  name: string;
  nicknames: string[];
  /** 0 to 3, the first preferred. */
  methods: PayMethod[];
};

/** An accepted friend, as `GET /api/friends` returns them. `id` is the friendship's `fr_xxx`. */
export type Friend = {
  id: string;
  /** Their profile name, or null when they haven't set one ("No name set", AC-F4.4). */
  name: string | null;
  nicknames: string[];
  payMethods: PayMethod[];
  /** ISO time the request was accepted. */
  since: string;
};

/** A pending request, incoming or sent: a name only (BR-SD6). `id` is the friendship's. */
export type FriendRequest = { id: string; name: string | null; createdAt: string };

/** Someone you may know (BR-FR3). `ref` is opaque; it is never an account id. */
export type FriendSuggestion = { ref: string; name: string };

/** The body of `GET /api/friends`. */
export type FriendsList = {
  friends: Friend[];
  incoming: FriendRequest[];
  /** Your requests still pending, and ones declined, which the sender keeps seeing as "Requested". */
  outgoing: FriendRequest[];
  suggestions: FriendSuggestion[];
};

/** What an add-me link is to the person who opened it (US-F4.4). */
export type FriendLinkOutcome = 'own' | 'friends' | 'requested' | 'asked_you' | 'open';

export type NotificationType =
  | 'claim_received'
  | 'claim_confirmed'
  | 'claim_declined'
  | 'friend_request'
  | 'friend_accepted'
  | 'session_invite'
  | 'member_joined';

type NotificationBase = {
  /** Server-minted `ntf_xxx`. */
  id: string;
  /** ISO time it was made. */
  createdAt: string;
  read: boolean;
};

/**
 * One notification as its recipient is sent it (`GET /api/notifications`). Member names, amounts
 * and the title are as they were when it was made (BR-NT8). `actorName` is the other account's
 * profile name, read live, or null for an account with no name or one that no longer exists, shown
 * as "A Hati user". No account id is ever sent (BR-NT9).
 */
export type NotificationItem =
  | (NotificationBase & {
      type: 'claim_received';
      sessionId: string;
      title: string;
      debtor: string;
      /** The one creditor when `count` is 1. */
      creditor: string;
      /** The sum of the claims in this send. */
      amountCents: number;
      count: number;
      /** The recipient is the creditor's own account, so the text says "paid you" (N3). */
      toYou: boolean;
    })
  | (NotificationBase & {
      type: 'claim_confirmed' | 'claim_declined';
      sessionId: string;
      title: string;
      creditor: string;
      amountCents: number;
    })
  | (NotificationBase & {
      type: 'friend_request';
      friendshipId: string;
      actorName: string | null;
      /** The request as it stands now; null when it is no longer there (AC-F2.21, AC-F4.38). */
      requestStatus: 'pending' | 'accepted' | 'declined' | null;
    })
  | (NotificationBase & { type: 'friend_accepted'; friendshipId: string; actorName: string | null })
  | (NotificationBase & {
      type: 'session_invite';
      title: string;
      member: string;
      /** The session's invite token when it was sent; a reset makes it a dead link (AC-F4.30). */
      token: string;
      actorName: string | null;
    })
  | (NotificationBase & {
      type: 'member_joined';
      sessionId: string;
      title: string;
      member: string;
      actorName: string | null;
    });

/** The body of `GET /api/notifications`. */
export type NotificationsList = { unread: number; items: NotificationItem[] };
```

In `Session`, add after `dueDate`:

```ts
  /**
   * The receivers' payment details fixed at Finish (F1, BR-PD3); absent or null for none, which is
   * what every session finished before 0.14.0 has. Only the finishing save sets it, and a joined
   * member sees it as the organizer does (BR-PD7).
   */
  payTo?: PayTo | null;
```

`payTo` is optional so every existing literal `Session` (tests, practice scenes, `migrateV1`) still
compiles without change.

## 5. API contract, business logic, UI, PDF

None in this PR.

## 6. Onboarding tour impact

None. No `data-tour` target or step changes.

## 7. Test plan

No acceptance criterion is checked here; the tracks check them.

| Check | How |
|---|---|
| Types compile and nothing else changed | `npx tsc -b`, `npm run lint`, `npm test`, `npm run build`, with real results reported |
| The SQL runs, twice | After the PR merges, `npx tsx scripts/db/apply-schema.ts` against Neon `main`. Its `tables:` line lists `contacts`, `friendships` and `notifications`. A second run straight after succeeds with the same output, which proves it idempotent. |
| Nothing existing changed | Before and after the run, `select count(*)` on `users`, `expense_sessions`, `purchase_records`, `session_payments`, `session_participants` and `payment_claims` returns the same numbers. |

The SQL runs only on Neon `main`, the one database every environment below stg shares. There is no
scratch database. It runs once, only after the merge, with the approval the owner already gave
(Q2, 2026-12-07). The devops-engineer runs it.

## 8. Documentation impact

For the documentation-engineer, once 0.14.0 ships:
- **Data model guide:**
  - the three tables;
  - the four columns;
  - the JSON shapes of `pay_methods`, `pay_to` and `contacts.methods`;
  - the note that notification `type` is checked in code, not by a constraint.
- **Decision records** (architect section 6):
  - the payment snapshot, fixed at Finish;
  - notifications written in the triggering transaction, with the unread count carried on the
    change check;
  - the Vercel Hobby function budget: 11 of 12 used, and future routes go into existing files.

## 9. Track ownership (all four specs)

The tracks build in parallel worktrees. This table says who may edit what, so they don't clash in
shared files. "Owns" means only that track edits the file, apart from what the Notes column allows.
Track C merges A and B before it finishes and resolves the small merges it is listed for.

| File | F | A | B | C | Notes |
|---|---|---|---|---|---|
| `scripts/db/schema.sql` | owns | | | | No track touches it. A track that needs more schema stops and asks for a foundation follow-up. |
| `src/types/index.ts` | owns | | | | As above |
| `api/_validate.ts` | | ✓ | ✓ | ✓ | A appends at the end of the file. B inserts directly after `parseSessionIdQuery`. C edits `parseInviteInput` in place and adds its parsers directly after it. Three separate regions, so git merges them. |
| `api/_shared.ts` | | owns | | | `pay_to` in the two selects and `base()` |
| `api/user.ts`, `api/sessions/[id].ts`, `api/contacts.ts` (new) | | owns | | | |
| `api/sessions/index.ts`, `api/claims.ts`, `api/_notify.ts` (new), `api/notifications.ts` (new) | | | owns | | |
| `api/invites.ts` | | | ✓ | ✓ | B: `member_joined` in the join transaction. C: the send form, and deleting unread `session_invite` rows in the join. |
| `api/friends.ts` (new) | | | | owns | |
| `src/lib/payMethods.ts`, `payees.ts` (new); `qr.ts`, `qr.fixtures.ts`, `qr.test.ts`, `storage.ts` | | owns | | | `payees.ts` takes a `friends` argument from the start; C passes real friends and doesn't edit the file. |
| `src/lib/soaName.ts` | | ✓ | | ✓ | A appends `payQrFileName` at the end. C adds `addMeQrFileName` directly after `qrFileName`. |
| `src/lib/notifications.ts`, `unreadCount.ts` (new) | | | owns | | B writes the text and target of all seven types. |
| `src/lib/friendLink.ts` (new), `joinLink.ts`, `whatsNew.ts` | | | | owns | |
| `src/hooks/useServerSessions.ts` | | | owns | | Only B |
| `src/hooks/useContacts.ts` (new) | | owns | | | |
| `src/hooks/useNotifications.ts` (new) | | | owns | | |
| `src/hooks/useFriends.ts` (new) | | | | owns | |
| `src/context/ProfileContext.tsx`, `SessionsStoreContext.tsx`, `AppDataContext.tsx` | | owns | | | |
| `src/App.tsx` | | ✓ | ✓ | ✓ | A: `startFinishSoa` and the `onClosed` handler only. B: the `bell` prop on the main `<Header>` and `openFromNotification`. C: `onOpenFriends`, the Friends dialog, the add-me flow, and the `friends` and `join` notification targets. |
| `src/main.tsx` | | | | owns | |
| `src/components/layout/Header.tsx` (+ css) | | | ✓ | ✓ | B adds the `bell` slot; C adds the Friends menu item. C resolves. |
| `src/components/shared/icons.tsx` | | | ✓ | ✓ | B adds `BellIcon` directly after `TutorialsIcon`. C adds `FriendsIcon` directly after `ProfileIcon`. |
| `src/components/shared/ModalDialog.tsx` | | ✓ | | ✓ | A: `stopPropagation` in `onCancel`. C: optional `className`. |
| `src/components/payments/*` (new) | | owns | | | |
| `src/components/profile/*`, `summary/FinishSessionDialog.tsx`, `CloseSessionButton.tsx`, `ExportSoaButton.tsx`, `collection/LineRow.tsx`, `CollectionCard.tsx`, `HowToPayDialog.tsx` (new), `saveQr.ts`, `pages/HistoryDetailPage.tsx`, `src/pdf/*` | | owns | | ✓ | C changes one line in `FinishSessionDialog.tsx`: the friends source. |
| `src/components/friends/ContactsSection.tsx` (new) | | owns | | | C mounts it. |
| `src/components/friends/*` (everything else) | | | | owns | |
| `src/components/notifications/*` (new) | | | owns | ✓ | C adds the friend rows' Accept and Decline. |
| `src/components/collection/InviteMembersDialog.tsx`, `join/JoinFlow.tsx`, `join/JoinPick.tsx` | | | | owns | |
| `src/components/onboarding/targets.test.ts` | | owns | | | |
| `src/components/onboarding/guides/*` | | | | owns | |
| `package.json` | | | | | Nobody. The devops-engineer sets 0.14.0 at the uat ship. |

**Branches.**
- **Foundation:** this PR is built on `feature-pnf-foundation`, the branch that already carries the
  requirements and the four specs. It replaces the architect's suggested `feature-0-14-schema`.
- **Tracks:** each branches from `feature-pnf-foundation` once this PR's code commit is pushed, or
  from `main` once it has merged:
  - A: `feature-payment-details`;
  - B: `feature-notifications`;
  - C: `feature-friends`, which merges A and B before it finishes.

## 10. Tasks

1. On `feature-pnf-foundation`, append section 3.1 to `scripts/db/schema.sql`.
   - Verify: the file's diff is append-only.
2. Add section 4's types to `src/types/index.ts`, and `payTo?` to `Session`.
   - Verify: `npx tsc -b`.
3. Run `npm run lint`, `npx tsc -b`, `npm test` and `npm run build`, and report the real results.
4. Hand over for review and the PR. After the merge, the devops-engineer applies the schema to Neon
   `main` twice (section 7) and reports the `tables:` line.

## 11. Risks and effort

- **Running SQL on the shared database with real data.** The SQL is append-only and every statement
  is `if not exists`. The row counts are checked before and after.
- **A mistyped index or constraint can't be fixed by editing the file,** because `if not exists`
  skips it on re-run. Review the SQL before it is applied; any fix would be a new statement in a
  follow-up.
- **Types unused until the tracks land.** Unused exported types don't fail `tsc` or lint.

Size: **small**.

## 12. Release impact

No bump of its own. It is part of 0.14.0, a MINOR bump for new features. The devops-engineer applies
it at the uat ship; this PR doesn't touch `package.json`.

## 13. Decisions for the user

None. The schema run on Neon `main` was approved on 2026-12-07 (architect Q2).
