# Spec: In-app notifications (Track B, 0.14.0)

Tech-lead, 2026-12-07. Code read at `origin/main` 9dd03d0 (0.13.3).

Requirements: [`payments-notifications-friends-requirements.md`](payments-notifications-friends-requirements.md),
section 6 (US-F2.1 to US-F2.5, AC-F2.1 to AC-F2.24) and BR-NT1 to BR-NT10.

- **Built on:** [`payments-notifications-friends-foundation.md`](payments-notifications-friends-foundation.md)
  (the `notifications` table, the `NotificationItem` types, and section 9's file ownership).
- **Branch:** `feature-notifications`.
- **Runs alongside:** Track A ([`payment-details.md`](payment-details.md)).
- **Merged later by:** Track C ([`friends.md`](friends.md)), which writes the friend and
  session-sent notifications and adds the friend rows' Accept and Decline. This track already
  renders the text of all seven types.

## 1. Summary

A bell in the header, just before the account icon, on every signed-in screen.
- **The badge:** shows the unread count, carried on the existing 15-second change check. A new
  notification never reloads the sessions.
- **The panel:** tapping the bell lists the 50 newest notifications and marks what it shows as read.
  Tapping a claim or join row opens that session's Collection card.

Notifications are written by the server in the same transaction as the action that causes them:
- an "I've paid" claim (to the creditor, or the organizer);
- a confirm or decline (to the person who claimed);
- someone joining a session (to the organizer).

There is no push, no email and no new dependency (BR-NT1).

During the first-run tour and the guides, the bell is inert (BR-NT10). It carries the new
`notifications-bell` target, which Track C's guide step uses.

## 2. Layers touched

| Layer | File | Change | Reuse |
|---|---|---|---|
| API helper | `api/_notify.ts` **(new; `_` means not a function)** | `notify(db, n)`, `notificationTitle(db, sessionId)` and `toItem(row)` | `createId` (`src/lib/id.ts`), `sessionDisplayTitle` (`src/lib/sessionLabel.ts`) |
| API | `api/notifications.ts` **(new function)** | GET (with cleanup) and PATCH (mark read) | `getUserId`, `pool` |
| API | `api/claims.ts` | `claim_received` in POST; `claim_confirmed` and `claim_declined` in PATCH; `claimed_by` added to the PATCH select | `organizerMember` (`joinedSessions.ts`), `sessionDisplayTitle` |
| API | `api/invites.ts` | `member_joined` in the join transaction only | `outcome.preview.title` |
| API | `api/sessions/index.ts` | The check answers `{ state, unread }`; a full load sets `X-Hati-Unread` | |
| API | `api/_validate.ts` (insert directly after `parseSessionIdQuery`) | `parseNotificationsRead` | |
| Lib | `src/lib/notifications.ts` **(new, DOM-free)** | `notificationText`, `notificationTime`, `notificationTarget`, and `badgeText` | `formatCents` (`collection.ts`) |
| Lib | `src/lib/unreadCount.ts` **(new, DOM-free)** | The unread count store | The `createFinishSoaJobs` pattern (`src/lib/finishSoa.ts`) |
| Client state | `src/hooks/useServerSessions.ts` | Publish `unread` from the check and the full load | `checkForChanges`, the load effect |
| Client state | `src/hooks/useNotifications.ts` **(new)** | `useUnreadCount()`, and `useNotifications()` for the list and mark-read | `authorisedFetch`, `withDeadline`, `useSyncExternalStore` as `useFinishSoa` does |
| UI | `src/components/notifications/NotificationBell.tsx` **(new)** + `.module.css` | `BellButton` (pure), `NotificationBell` (button plus panel), `NotificationPanel` | The `PlusMenu` backdrop and focus pattern |
| UI | `src/components/shared/icons.tsx` | `BellIcon`, directly after `TutorialsIcon` | The `Icon` base |
| UI | `src/components/layout/Header.tsx` + `.module.css` | A `bell?: ReactNode` slot before `UserButton`; `.header` gets `position: relative` | |
| UI | `src/App.tsx` | The `bell` prop on the main `<Header>` only, and `openFromNotification` | `navigate`, `setCollectionMount`, `pendingLeave` |
| Tests | Section 8 | | |

## 3. Data model

Foundation only. This track writes these columns of `notifications`:
- `id`;
- `user_id`;
- `type`;
- `actor_id`;
- `session_id`;
- `data`;
- `created_at`;
- `read_at`.

The JSON in `data`, per type, fixed when the notification is made (BR-NT8):

| type | `session_id` | `data` | Written by |
|---|---|---|---|
| `claim_received` | the session | `{ title, debtor, creditor, amountCents, count, toYou }` | B |
| `claim_confirmed`, `claim_declined` | the session | `{ title, creditor, amountCents }` | B |
| `member_joined` | the session | `{ title, member }` | B |
| `friend_request` | null | `{ friendshipId, via: 'suggestion' \| 'link' }` | C |
| `friend_accepted` | null | `{ friendshipId }` | C |
| `session_invite` | the session | `{ title, member, token }` | C |

## 4. API contract

### 4.1 `api/_notify.ts`

```ts
/** Either the pool or a transaction's client. */
type Db = Pick<typeof pool, 'sql'>;

/**
 * Writes one notification on the caller's own client, inside its open transaction, so it commits
 * or rolls back with the action (BR-NT2). Nothing is written when the recipient is the actor
 * (BR-NT4).
 */
export async function notify(db: Db, n: {
  userId: string;            // the recipient
  type: NotificationType;
  actorId: string | null;
  sessionId: string | null;
  data: Record<string, unknown>;
}): Promise<void>;
```

- It does nothing when `n.userId === n.actorId`.
- Otherwise:

  ```sql
  insert into notifications (id, user_id, type, actor_id, session_id, data, created_at)
  values (${createId('ntf')}, ${n.userId}, ${n.type}, ${n.actorId}, ${n.sessionId},
          ${JSON.stringify(n.data)}::jsonb, clock_timestamp())
  ```

  `clock_timestamp()`, not the column default `now()`: `now()` is the transaction's start, and the
  time the row is written is closer to when it becomes visible (section 11).

`notificationTitle(db, sessionId): Promise<string>` is the session's title as Collection shows it:
- it selects `name`, `created_at`, `closed_at` and the record dates (`date::text`) for the session;
- it returns `sessionDisplayTitle({ name, status: 'closed', closedAt, createdAt, records })`;
- this is the computation `outcomeFor` in `api/invites.ts` already does, which stays as it is;
- used only where no `Session` is to hand (the claims PATCH, and Track C's send).

`toItem(row): NotificationItem` maps a row of section 4.2's select to the wire shape:
- `{ id, type, createdAt: iso(created_at), read: read_at !== null, ...data }`;
- plus `sessionId` for the claim types and `member_joined`;
- plus `actorName` for the friend types, `session_invite` and `member_joined`;
- plus `requestStatus` for `friend_request`;
- `friendshipId` comes from `data`;
- `data.via` is dropped; account ids never leave (BR-NT9).

### 4.2 `GET /api/notifications`

- **Auth:** 401 without a user; 500 when Clerk throws.
- **Allow:** `GET, PATCH`. Any other method is 405.

Steps:
1. **Cleanup** (BR-NT7, no cron):

   ```sql
   delete from notifications
   where user_id = ${userId}
     and ((read_at is not null and created_at < now() - interval '30 days')
          or created_at < now() - interval '90 days')
   ```

2. **The list:**

   ```sql
   select n.id, n.type, n.session_id, n.data, n.created_at, n.read_at,
          u.display_name as actor_name, f.status as request_status
   from notifications n
   left join users u on u.id = n.actor_id
   left join friendships f on n.type = 'friend_request' and f.id = n.data->>'friendshipId'
   where n.user_id = ${userId}
   order by n.created_at desc, n.id desc
   limit 50
   ```

   - `actor_name` is null for an account with no name, or a deleted one (`on delete set null`). The
     client shows "A Hati user".
   - `request_status` is null when the friendship row is gone: removed, deleted, or reopened under
     a new notification (AC-F2.21, AC-F4.38).
3. **The count:**
   `select count(*)::int as unread from notifications where user_id = ${userId} and read_at is null`.
4. **200** `{ unread, items: rows.map(toItem) }`. This is `NotificationsList`.

### 4.3 `PATCH /api/notifications`

- **Body:** `{ upTo: 'ntf_…' }`, the id of the newest notification the panel showed.
- **Validation** (`parseNotificationsRead`): a plain object whose only key is `upTo`, matching
  `/^ntf_[A-Za-z0-9]{1,64}$/`. Anything else is 400 `{ error: 'Malformed request.' }`.
- **Write:**

  ```sql
  update notifications set read_at = now()
  where user_id = ${userId} and read_at is null
    and created_at <= (select created_at from notifications where id = ${upTo} and user_id = ${userId})
  ```

  - An id that isn't the caller's, or is gone, makes the subquery null, so nothing is updated. That
    is not an error: the answer doesn't say whether the id exists.
  - Anything newer than what was shown stays unread (AC-F2.9, BR-NT6).
- **200** `{ unread }`: the count after the update, as in 4.2 step 3.

Why an id and not a time: a browser time has milliseconds, while `created_at` has microseconds. A
time read off the newest row would come back truncated, and that row would never be marked read.

### 4.4 `api/claims.ts`

**POST.** After the insert loop and before `commit`, only when `fresh.length > 0`:

1. Read who's who, on the same client, after the lock:

   ```sql
   select s.user_id, s.me, u.display_name, u.nicknames
   from expense_sessions s join users u on u.id = s.user_id where s.id = ${sessionId}
   ```

   and `select user_id, member from session_participants where session_id = ${sessionId}`.
2. `organizer = organizerMember({ me: row.me, members: session.members }, joined.map((j) => j.member),
   { displayName: row.display_name, nicknames: row.nicknames ?? [] })`.
3. Each fresh claim's recipient (BR-NT3): `joined.find((j) => j.member === c.creditor)?.user_id ??
   row.user_id`.
4. Group the fresh claims by recipient. For each group:
   - `creditors` = its distinct creditors, in claim order;
   - send:

     ```ts
     notify(client, {
       userId: recipient, type: 'claim_received', actorId: userId, sessionId,
       data: {
         title: sessionDisplayTitle(session), debtor: access.member, creditor: creditors[0],
         amountCents: sum of the group's amountCents, count: creditors.length,
         // N3: the recipient's own line, so the text says "paid you".
         toYou: recipient !== row.user_id || creditors[0] === organizer,
       },
     })
     ```

Mark all sends one request, so it makes one notification per recipient, not one per line. A
retried request that finds every claim stored (`fresh.length === 0`) sends nothing again.

`session` is the one `loadSessions(userId, sessionId, true)` already returns above. No new
statement reads the ledger.

**PATCH.**
- Add `claimed_by` to the claim select. Its row type gains `claimed_by: string`.
- **Decline:** after the `update … status = 'declined'` and before `commit`:

  ```ts
  await notify(client, { userId: claim.claimed_by, type: 'claim_declined', actorId: userId, sessionId,
    data: { title: await notificationTitle(client, sessionId), creditor: claim.creditor,
            amountCents: claim.amount_cents } });
  ```

- **Confirm:** the same, with `claim_confirmed`, after `delete from payment_claims` and before
  `commit`. `sessionDisplayTitle(session)` can stand in for `notificationTitle`, because `session` is
  loaded on that path.
- **No notification:**
  - the "someone else confirmed it first" replay (already committed);
  - any 4xx;
  - DELETE (withdraw or dismiss, AC-F2.23).

**Status codes** are unchanged for POST, PATCH and DELETE. A failed `notify` throws, which rolls back
the claim write and answers 500, as any database error does today (BR-NT2).

### 4.5 `api/invites.ts` (join path only)

After the `insert into session_participants` and before `commit`:

```ts
await notify(client, { userId: rows[0].user_id, type: 'member_joined', actorId: userId,
  sessionId: rows[0].id, data: { title: outcome.preview.title, member: input.member } });
```

The organizer can never reach this path (`outcomeFor` answers `own`), and `notify` skips
self-notifications anyway. Nothing else in `invites.ts` changes in this track.

### 4.6 `GET /api/sessions` (`api/sessions/index.ts`)

- Add `const unread = await unreadCount(userId)`, a small local helper running the count from 4.2
  step 3.
- `?check=1` answers `{ state, unread }`.
- A full load sets `X-Hati-Unread: String(unread)` beside `X-Hati-State`.
- `state` doesn't change: notifications never reach `sessionsState`, so a new notification never
  makes the sessions reload (AC-F2.3, BR-NT5).

## 5. Business logic (`src/lib/notifications.ts`, DOM-free)

### 5.1 Text (section 6.3, verbatim)

**`notificationText(item): string`**, with:
- `{amount}` = `formatCents(amountCents)`;
- `{name}` = `item.actorName ?? 'A Hati user'`;
- the title wrapped in `“ ”`.

| type | Text |
|---|---|
| `claim_received`, `count` 1, `toYou` | `{debtor} says they paid you {amount} for “{title}”.` |
| `claim_received`, `count` 1, not `toYou` | `{debtor} says they paid {creditor} {amount} for “{title}”.` |
| `claim_received`, `count` > 1 | `{debtor} says they paid {count} people {amount} for “{title}”.` |
| `claim_confirmed` | `Your {amount} to {creditor} for “{title}” was confirmed.` |
| `claim_declined` | `Your {amount} to {creditor} for “{title}” wasn't confirmed. Talk to {creditor}, then send it again.` |
| `friend_request` | `{name} wants to be friends on Hati.` |
| `friend_accepted` | `{name} accepted your friend request.` |
| `session_invite` | `{name} sent you “{title}”. Join as {member}.` |
| `member_joined` | `{name} joined “{title}” as {member}.` |

**`requestLine(item)`**, the friend-request status line under the text (AC-F2.19 to AC-F2.21):
- `null` when `requestStatus` is `'pending'`, which means the buttons show;
- `'accepted'`: `You're now friends with {name}.`;
- `'declined'`: `Request declined.`;
- `null` status: `This request is no longer available.`

### 5.2 Time (AC-F2.12)

`notificationTime(createdAt, now: Date): string`:
- `diff = now - createdAt`;
- under 60 s: `Just now`;
- under 60 min: `{n} min ago`, with `n = floor(minutes)`;
- under 24 h: `{n} h ago`, with `n = floor(hours)`;
- otherwise, if the local calendar date is yesterday: `Yesterday`;
- else `MMM d`, from `toLocaleDateString('en-US', { month: 'short', day: 'numeric' })`, for
  example `Dec 3`;
- a future time (clock skew) counts as `Just now`.

### 5.3 Target (where a tap goes)

```ts
export type NotificationTarget =
  | { kind: 'session'; sessionId: string; title: string }
  | { kind: 'friends' }
  | { kind: 'join'; token: string; member: string };
```

- claim types and `member_joined` go to `session`;
- `friend_request` and `friend_accepted` go to `friends`;
- `session_invite` goes to `join`.

### 5.4 Badge

`badgeText(n)`:
- `''` for 0;
- `'9+'` above 9;
- otherwise `String(n)`.

`bellLabel(n, inert)`:
- `'Notifications'` when inert or for 0;
- otherwise `Notifications, {n} unread`, with the real number even above 9.

### 5.5 Unread store (`src/lib/unreadCount.ts`)

```ts
export function createUnreadCount(now = () => Date.now()) {
  // get(), subscribe(listener) => unsubscribe,
  // fromServer(n, sentAt): ignored when sentAt < readingSince, so a check sent before a read
  //   can't put back a count the read already cleared;
  // beginRead(): readingSince = now(); sets 0 (the badge clears at once, AC-F2.8);
  // fromRead(n): sets n.
}
export const unreadCount = createUnreadCount();
```

`n` that isn't a non-negative integer is ignored.

## 6. Client

### 6.1 `useServerSessions.ts`

- **The load:** in the `withDeadline` body, also read `res.headers.get('X-Hati-Unread')`. After
  `if (cancelled) return;`, call `unreadCount.fromServer(Number(value), sentAt)`. `sentAt` is the
  `Date.now()` taken just before the fetch. A missing header (an older server) is ignored.
- **`checkForChanges`:** take `sentAt` before the fetch. Widen the parsed type to
  `{ state?: unknown; unread?: unknown }`. When `typeof unread === 'number'`, call
  `unreadCount.fromServer(unread, sentAt)`. The state logic is unchanged.
- **When checks run:** the existing rules (visible, input within 5 minutes, loaded, no failures)
  decide it, so a hidden or idle tab asks nothing and catches up at the next check (AC-F2.4).
  Reading on another device lowers this badge at the next check (AC-F2.13).

`useMemorySessions` (practice) is unchanged, so practice never touches the store.

### 6.2 `useNotifications.ts`

**`useUnreadCount(): number`** is `useSyncExternalStore(unreadCount.subscribe, unreadCount.get,
unreadCount.get)`.

**`useNotifications()`** returns:
- `state`: `'idle'`, `'loading'`, `{ items, wasUnread: Set<string> }` or `'error'`;
- `open()`;
- `close()`.

**`open()`:**
1. Sets `loading`.
2. GETs `/api/notifications` (`withDeadline(WRITE_TIMEOUT_MS)`).
3. On failure, sets `error`. Nothing is marked read (AC-F2.11).
4. On success, stores the items, and `wasUnread` = the ids with `read === false`.
5. If there are any:
   - `unreadCount.beginRead()`;
   - PATCH `{ upTo: items[0].id }`;
   - on 200, `unreadCount.fromRead(body.unread)`;
   - a failed PATCH is silent, and the next check restores the true count.

`wasUnread` keeps the unread dot and bold on those rows for as long as this panel is open
(AC-F2.8). `close()` resets to `idle`. Every open loads afresh.

### 6.3 Bell and panel (`src/components/notifications/NotificationBell.tsx`)

**`BellButton`** is pure, has no hooks, and is exported for the static test:
- props: `{ count: number; inert: boolean; expanded: boolean; onClick: () => void; id: string }`;
- markup:

  ```tsx
  <button type="button" id={id} className={styles.bell} data-tour="notifications-bell"
    aria-label={bellLabel(count, inert)} aria-haspopup="dialog" aria-expanded={expanded}
    aria-disabled={inert || undefined} onClick={inert ? undefined : onClick}>
    <BellIcon className={styles.icon} />
    {!inert && count > 0 && <span className={styles.badge} aria-hidden="true">{badgeText(count)}</span>}
  </button>
  ```

**`NotificationBell`:**
- props: `{ inert: boolean; onOpen: (item: NotificationItem) => boolean }`;
- it renders `BellButton` and, when open, the panel. Opening calls `useNotifications().open()`;
- while the panel is open the badge is hidden, and it shows the live count again once the panel
  closes (AC-F2.9);
- **closing:** tapping the bell again, Escape, a tap on the backdrop, or focus leaving the panel
  all close it;
- **focus:** returns to the bell on every close except a successful navigation (AC-F2.7);
- **`inert` turns true while open** (a guide started): the panel closes;
- the wrapper is `<div className={styles.wrap}>`.

**`NotificationPanel`:**
- `<div role="dialog" aria-label="Notifications" tabIndex={-1}>`, which takes focus on open;
- a transparent fixed backdrop (the `PlusMenu` pattern, z-index 20, panel 21);
- heading "Notifications" (`h2`, visually the size of a section heading);
- **states:**
  - loading: "Loading notifications…" (`role="status"`);
  - error: "Couldn't load notifications." and a "Try again" button, which calls `open()` again
    (AC-F2.11);
  - empty: the AC-F2.10 text, verbatim;
- **the list:** a `<ul>`, one `<li>` per item, holding:
  - a full-width `<button className={styles.row}>` with:
    - an unread dot (`aria-hidden`), only when `wasUnread.has(id)`;
    - the text (bold when it was unread), prefixed with visually hidden "Unread: " when it was;
    - the time, from `notificationTime`, with `now` taken once per render;
  - for `friend_request` only, `requestLine(item)` under the text. Track C adds the Accept and
    Decline buttons as siblings after the row button, never inside it, because buttons can't nest;
  - **a tap:** `onOpen(item)`. `true` closes the panel. `false` keeps it open and shows, under that
    row (`role="alert"`), `“{title}” isn't in your Collection or History any more.` (AC-F2.15, N4).

**Layout:**

| | Desktop | Phone (`@media (max-width: 640px)`) |
|---|---|---|
| Bell | 36×36 round icon button, `--text2` icon, hover `--surface2`. Badge: absolute top −2px, right −2px, min-width 18px, height 18px, pill, `--danger` background, `#fff` 11px semibold text | The same |
| Panel | `position: absolute` on `.wrap` (`position: relative`), `top: calc(100% + 8px)`, `right: 0`, `width: 360px`, `max-height: min(480px, 70vh)`, list scrolls, `--surface` background, `--border`, `--radius`, `--shadow-md` | `.wrap` becomes `position: static`, so the panel is placed against `.header` (`position: relative`): `left: 0; right: 0; width: auto; max-height: 70dvh` (AC-F2.7, full width) |
| Rows | 12px padding, 14px text, time 12px `--text3`, long names wrap (`overflow-wrap: anywhere`) | The same, at 16px row text so iOS doesn't zoom any field later |

`.header { position: relative; }` is the only change to the desktop header rules. It doesn't move
anything.

### 6.4 Header and App

**`Header`** gains `bell?: ReactNode`, rendered between `.titles` and `UserButton`. The loading
screen's `<Header />` passes none, so no bell shows there (AC-F2.5). `SignedOutScreen` and
`ConfigError` don't use `Header`.

**`App.tsx`** (this track's two edits):

1. On the main `<Header>`:

   ```tsx
   bell={<NotificationBell inert={phase === 'running' || screen.kind === 'practice'}
                           onOpen={openFromNotification} />}
   ```

2. `openFromNotification(item): boolean`, beside `closeJoin`:

   ```ts
   const target = notificationTarget(item);
   switch (target.kind) {
     case 'session': {
       // A session that has gone keeps the panel open with a message (AC-F2.15).
       if (!sessions.some((s) => s.id === target.sessionId)) return false;
       const to: RealScreen = { kind: 'collection', openSessionId: target.sessionId, arrival: 'open' };
       if (screen.kind === 'session' && unsavedNote !== null) {
         setPendingLeave({ kind: 'screen', to });
       } else goTo(to);
       return true;
     }
     default:
       return true; // Track C replaces this with the 'friends' and 'join' cases.
   }
   ```

   `goTo(to)` does what `closeJoin` does when it lands:
   - `window.scrollTo(0, 0)`;
   - `navigate(to, 'push')`;
   - `setCollectionMount((m) => m + 1)`, so a tap while Collection is already up lands on the card.

   The existing arrival rules open History detail for a settled card (AC-F2.14). A withdrawn claim
   just opens the card as it is (AC-F2.24).

   **Unsaved work:**
   - `pendingLeave` gains `{ kind: 'screen'; to: RealScreen }`;
   - the "Leave without saving?" `onConfirm` handles it with `goTo(pending.to)`;
   - Stay changes nothing.

   This follows the tutorial precedent: unsaved Expenses work is asked about first.

`inert` keeps the bell inert for the whole first-run tour and every guide (AC-F2.6, BR-NT10). The
count comes back once they end, because the store kept updating.

## 7. Onboarding tour impact

- **New target:** `notifications-bell` on `BellButton`.
  - One instance, in the header, on every signed-in screen, including the practice screen, which
    keeps the real header.
  - Nothing existing moves, is renamed or is duplicated.
- **The first-run tour doesn't use it.** Track C's guide step 7 does.
- **Static target tests:** `targets.test.ts` finds the plain `data-tour="notifications-bell"`
  literal. Until Track C adds the step, it is a declared target with no step, which the test
  already allows: it checks only that every step's target is declared, and that guide targets are
  declared exactly once.
- Run `steps.test.ts`, `targets.test.ts` and `guides/guides.test.ts`.

## 8. Test plan

| AC / rule | Test |
|---|---|
| AC-F2.12, section 6.3 texts, AC-F2.21 lines | `src/lib/notifications.test.ts` **(new)**: every row of the 5.1 table verbatim, including `count` > 1 and `toYou` true/false; `actorName` null → "A Hati user"; `requestLine` for all four states; `notificationTime` at 59 s, 1 min, 59 min, 1 h, 23 h, yesterday 25 h, 3 days, and future; `badgeText` 0/1/9/10/120; `bellLabel`; `notificationTarget` per type |
| AC-F2.8, AC-F2.9 | `src/lib/unreadCount.test.ts` **(new)**: `beginRead` clears to 0; a `fromServer` sent before `beginRead` is ignored and one sent after is applied; `fromRead` sets; listeners fire; bad numbers ignored |
| AC-F2.7 to AC-F2.11, AC-F2.13, BR-NT6, BR-NT7, BR-NT9 | `src/lib/notificationsApi.test.ts` **(new**, the faked-DB pattern of `participantsApi.test.ts`): 401; 405 with `Allow`; GET runs the cleanup first with `user_id`, then the select limited to 50 with `user_id`; items never carry `actor_id` or `user_id`; `toItem` per type; PATCH 400 for extra keys or a bad id; PATCH update has `user_id` and the `upTo` subquery; answers `{ unread }` |
| AC-F2.3, BR-NT2, BR-NT3, N3 | `src/lib/claimsApi.test.ts`: a participant's claim to a joined creditor notifies that account with `toYou: true`; to a creditor with no account notifies the organizer with `toYou: false`; to the organizer's own member notifies the organizer with `toYou: true`; Mark all over two creditors with no account → one notification, `count: 2`, summed amount; a fully retried request → none; the insert comes before `commit` on the same client; a 409 path → none |
| AC-F2.3 (confirm and decline) | same file: confirm and decline notify `claimed_by` with the claim's creditor and amount; the already-confirmed replay → none; DELETE → none (AC-F2.23) |
| AC-F2.3 (join), AC-F2.23 | `src/lib/invitesApi.test.ts`: a join notifies the organizer with title and member before `commit`; a `taken` or `own` outcome → none |
| BR-NT4 | `src/lib/notifyHelper.test.ts` **(new)**: `notify` with `userId === actorId` sends no statement; otherwise one insert with `clock_timestamp()` |
| AC-F2.3, BR-NT5 | `src/lib/sessionsListApi.test.ts`: `?check=1` answers `{ state, unread }` and `state` is unchanged by notifications; a full load sets `X-Hati-Unread` |
| AC-F2.1, AC-F2.2, AC-F2.6, target | `src/components/notifications/NotificationBell.test.ts` **(new**, `renderToStaticMarkup` of `BellButton`): `data-tour="notifications-bell"` exactly once; labels; "9+"; no badge at 0 or when inert; `aria-disabled` when inert |
| Imports | `apiImports.test.ts` passes (`.js` suffixes in `_notify.ts` and `notifications.ts`) |

**Checks for the ui-ux-tester** (phone 375px and desktop, two `+clerk_test` accounts on separate
origins, `npm run dev:full`):

| AC | Check |
|---|---|
| AC-F2.1, AC-F2.5 | The bell is before the account icon on Home, a session, Collection and History; there is no bell on the loading screen |
| AC-F2.2, AC-F2.3, AC-F2.4 | B claims → A's badge within about 15 s with no reload and no spinner; hide A's tab, claim again, return → the badge catches up |
| AC-F2.6 | During the tour and the Collection guide the bell has no badge and does nothing |
| AC-F2.7 to AC-F2.11 | The panel on desktop (dropdown) and phone (full width); Escape, the bell, and outside each close it with focus on the bell; the badge clears on open; dots stay while open; a claim during an open panel shows after closing; the empty text; the forced-offline error and "Try again" |
| AC-F2.13 | Read on desktop → the phone badge drops at its next check |
| AC-F2.14, AC-F2.15, AC-F2.24 | Tap a claim → the card opens and scrolls; a settled one → History detail; after B stops tracking, A taps an old join → the message under the row; a withdrawn claim → the card as it is |
| AC-F2.23 | Withdraw, a direct payment, Mark all by the organizer, Undo, Remove, Reset link → no notification |
| Unsaved | With an expense half-typed, tap a claim notification → "Leave without saving?" |

Test rows on Neon `main` are cleaned up by exact id afterwards: the tester's sessions, claims,
participants and notifications.

## 9. Documentation impact

For the documentation-engineer:
- **API reference:**
  - `/api/notifications` (GET and PATCH);
  - the `unread` field and `X-Hati-Unread`;
  - the notifications written by claims and invites.
- **Architecture:** the notification-in-transaction rule and the cleanup on read.
- **User docs:** the bell.
- `docs/mobile-breakpoints.md`: the phone panel.

## 10. Tasks (in order)

1. **Lib:** `src/lib/notifications.ts` and `src/lib/unreadCount.ts`, with their tests (section 5).
2. **API:** `api/_notify.ts`, `parseNotificationsRead` (after `parseSessionIdQuery`),
   `api/notifications.ts`, and their tests.
3. **API:**
   - the `claims.ts` POST and PATCH notifications;
   - the `invites.ts` `member_joined`;
   - the `sessions/index.ts` `unread`;
   - their tests.
   - Verify: `npm test`, `apiImports.test.ts`.
4. **Client state:** `useServerSessions.ts` (load and check), and `useNotifications.ts`.
5. **UI:** `BellIcon`, `NotificationBell.tsx` and its css, and the bell test.
6. **Wiring:**
   - the `Header` `bell` slot and `position: relative`;
   - `App.tsx`: the `bell` prop, `openFromNotification`, `goTo`, and `pendingLeave` `'screen'`.
7. **Tour tests:** run the three tour tests.
8. **Final checks:** `npm run lint`, `npx tsc -b`, `npm test` and `npm run build`, with the real
   results. Then the local URL (port 3000) and the branch for the owner's check.

## 11. Risks and effort

| Risk | Guard |
|---|---|
| **A notification write fails and takes the claim or join with it.** | Intended (BR-NT2): a 500 as for any database error; the insert is tiny and has no constraints beyond foreign keys that the action already satisfied |
| **A row committed just after the panel's GET, with a `created_at` at or before the newest shown, is marked read unseen.** | `clock_timestamp()` narrows it to the gap between a statement and its commit (milliseconds); accepted |
| **A stale check after opening the panel puts the badge back.** | `beginRead` and `sentAt` drop checks sent before the read |
| **The check gets one more query.** | One indexed count on a partial index; the same 15-second cadence |
| **A guide or the tour marks real notifications read.** | The bell is inert in both; the test asserts it |
| **The header layout on a 320px phone with the bell added.** | 36px button; the titles already shrink (`min-width: 0`); the tester checks 320px |

Size: **medium**.

## 12. Release impact

Part of **0.14.0**, a MINOR bump (new features). It is applied once by the devops-engineer at the
uat ship. This track doesn't touch `package.json`.

## 13. Decisions for the user

None for this track. Its assumptions are S3, S8, S9 and S10 in the report.
