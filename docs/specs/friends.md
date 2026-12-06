# Spec: Friends, What's new v4, the guide update and the release (Track C, 0.14.0)

Tech-lead, 2026-12-07. Code read at `origin/main` 9dd03d0 (0.13.3).

Requirements: [`payments-notifications-friends-requirements.md`](payments-notifications-friends-requirements.md).
This track covers:
- section 7 (US-F4.1 to US-F4.7, AC-F4.1 to AC-F4.43);
- the friend parts of section 6 (AC-F2.16 to AC-F2.22);
- the friend source at Finish (AC-F1.5, AC-F1.7, AC-F1.9, AC-F1.16);
- section 8 (AC-X1 to AC-X5);
- BR-FR1 to BR-FR11.

- **Built on:** [`payments-notifications-friends-foundation.md`](payments-notifications-friends-foundation.md)
  (the `friendships` table, `users.friend_token`, the types, and section 9's file ownership).
- **Merges:** Track A ([`payment-details.md`](payment-details.md)) and Track B
  ([`notifications.md`](notifications.md)) at the merge point in section 10, and resolves the small
  merges in `App.tsx`, `Header.tsx` and `icons.tsx`.
- **Branch:** `feature-friends`.

## 1. Summary

**Friends:** accounts on Hati that both agreed to be friends.
- **How you ask:** from "People you may know" (accounts you already share a joined session with), or
  by opening someone's personal add-me link or QR.
- **What a link does:** it always sends a request. It never makes people friends on its own
  (owner answer 3).
- **Answering:** Accept or Decline on the Friends page or in the bell. A decline is silent.
- **What friends see:** each other's name, nicknames and own payment details, read-only. Hati fills
  a friend's row at Finish from them.
- **Removing:** either friend can remove the other, after a confirmation, quietly (owner answer 2).

**Sending a session:** an organizer can send a finished session straight to a friend as a member.
The friend's bell offers the ordinary join flow with that member preselected.

**This track also:**
- mounts Track A's Saved contacts on the Friends page;
- adds What's new v4;
- adds two "Tracking payments" guide steps, "How to pay" and "Notifications";
- names the release: **0.14.0**.

**Owner overrides carried through:**
- payment numbers on the Friends page are masked until Show is tapped (owner answer 3, AC-M1 to
  AC-M8). Track A owns the helpers, Saved contacts and `MethodDetails`' `masked` mode; this track
  turns it on for Friends on Hati. It is display only, not access control (section 5.2);
- add-me links send a request;
- remove friend is in scope (N6);
- `asked_you` is a sixth preview outcome (N1);
- Vercel Hobby: `friends.ts` is the 11th and last new function, and remove friend is an action
  inside it.

## 2. Layers touched

| Layer | File | Change | Reuse |
|---|---|---|---|
| API | `api/friends.ts` **(new function, 11th of 12)** | GET; POST actions `request`, `accept`, `decline`, `link`, `preview` and `remove` | `getUserId`, `ensureUser`, `pool`, `notify` (B), `createId` |
| API | `api/invites.ts` | A fourth body form, **send**; the join path deletes the joiner's unread `session_invite` rows | `outcomeFor`'s organizer and claimable logic, `readLedger`, `everyLinePaid`, `notificationTitle` (B) |
| API | `api/_validate.ts` | `parseInviteInput` gains the send form, in place; `parseFriendsInput` directly after it | `isInviteToken`, `isShortText`, `isPlainObject` |
| Lib | `src/lib/friendLink.ts` **(new)** | `?friend=` read, stash, peek, clear, and `friendUrl` | Mirrors `src/lib/joinLink.ts` |
| Lib | `src/lib/soaName.ts` | `addMeQrFileName(name)`, directly after `qrFileName` | `fileSafeName` |
| Lib | `src/lib/whatsNew.ts` | `WHATS_NEW_VERSION = 4`, and three notes at the top | |
| Entry | `src/main.tsx` | Stash `?friend=` and strip it; a `?join=` in the same visit drops it | `stashJoin` pattern |
| Client state | `src/hooks/useFriends.ts` **(new)** | `useFriends()` (the list) and `useFriendActions()` (the POSTs) | `authorisedFetch`, `withDeadline` |
| Client state | `src/hooks/useInvites.ts` | `send(sessionId, friendId, member)` | `post` |
| UI | `src/components/friends/` **(new)**: `FriendsDialog.tsx`, `FriendsOnHati.tsx`, `AddMeBlock.tsx`, `AddMeFlow.tsx`, `RequestActions.tsx` (+ `.module.css`) | The Friends page, the add-me link and QR, the add-me dialog, and Accept/Decline (shared by the page and the bell) | `ModalDialog`, `ConfirmDialog`, `QrCode`, `MethodDetails` (A), `ContactsSection` (A), `saveQrFile` (A) |
| UI | `src/components/shared/ModalDialog.tsx` | An optional `className` prop, appended last | |
| UI | `src/components/shared/icons.tsx` | `FriendsIcon`, directly after `ProfileIcon` | `Icon` base |
| UI | `src/components/layout/Header.tsx` | `onOpenFriends?`; a Friends `UserButton.Action` between Profile and Tutorials | |
| UI | `src/components/notifications/NotificationBell.tsx` | Friend-request rows get `RequestActions` | |
| UI | `src/components/collection/InviteMembersDialog.tsx` (+ css) | The "Send to a friend" block | `organizerMember`, `matchMember`, `claimedMembers` |
| UI | `src/components/join/JoinFlow.tsx`, `JoinPick.tsx` | An optional `member` preselect | `claimableMembers`, `joinMatch` |
| UI | `src/components/summary/FinishSessionDialog.tsx` | `friends: []` becomes `useFriends().friends`; the loading line also waits on friends | |
| App | `src/App.tsx` | `friendsOpen` and `FriendsDialog`; the add-me flow state; the `'friends'` and `'join'` notification targets; `onOpenFriends` | `join` state, `joinFlowStarts`, `dialogOpen` |
| Guide | `src/components/onboarding/guides/collectionScenes.ts`, `collectionSteps.ts`, `guides.test.ts` | Beach trip `payTo`; steps 6 and 7; the tests | |
| Tests | Section 8 | | |

## 3. Data model

Foundation only.

**`friendships`:**
- **States:** pending, accepted, declined. A removal deletes the row (BR-FR1, BR-FR9).
- **Pair index:** one row per unordered pair, enforced by `friendships_pair_idx`.

**`users.friend_token`:** null until first asked for; Reset replaces it.

## 4. API contract

All routes:
- authenticate with `getUserId` (401, or 500 on a Clerk error);
- answer a wrong method with 405 and `Allow`;
- use `pool.sql` or `client.sql`.

`api/friends.ts` allows `GET, POST`.

Account ids never reach the browser (BR-NT9). The client holds only `fr_` ids, opaque suggestion
`ref`s and tokens.

### 4.1 `GET /api/friends`

Runs `ensureUser(userId)`, then four reads.

**`friends`** (accepted only; the only place another account's nicknames and methods are read,
which is the privacy filter of architect 5.4):

```sql
select f.id, f.decided_at, u.display_name, u.nicknames, u.pay_methods
from friendships f
join users u on u.id = case when f.requester_id = ${me} then f.addressee_id else f.requester_id end
where f.status = 'accepted' and (f.requester_id = ${me} or f.addressee_id = ${me})
```

- Each row maps to `{ id, name: display_name, nicknames: nicknames ?? [], payMethods: pay_methods
  ?? [], since: iso(decided_at) }`.
- Sort with `compareNames`; null names go last.

**`incoming`:** the same join to the requester, `where f.addressee_id = ${me} and f.status =
'pending'`. Each maps to `{ id, name, createdAt }`, newest first.

**`outgoing`:** the same join to the addressee, `where f.requester_id = ${me} and f.status in
('pending', 'declined')`. Each maps to `{ id, name, createdAt }`, newest first. A declined request
looks exactly like a pending one (BR-FR8).

**`suggestions`** (BR-FR3, AC-F4.7, AC-F4.8):

```sql
select p.session_id, p.member, p.user_id as account, u.display_name
from session_participants p
join expense_sessions s on s.id = p.session_id
join users u on u.id = p.user_id
where s.user_id = ${me} and p.user_id <> ${me}
union all
select s.id, null, s.user_id, u.display_name
from session_participants p
join expense_sessions s on s.id = p.session_id
join users u on u.id = s.user_id
where p.user_id = ${me} and s.user_id <> ${me} and s.status = 'closed'
```

Then, in code:
- drop rows whose `display_name` is null or blank;
- drop rows whose account is in any friendship row with `me`, whatever its state;
- keep the first row per account;
- map each to `{ ref: encodeRef({ s: session_id, m: member ?? undefined }), name }`, alphabetical by
  `compareNames`.

The second query is the participant side. It never selects co-participants (AC-F4.8).

`encodeRef` is `Buffer.from(JSON.stringify(x)).toString('base64url')`. `decodeRef` reverses it and
returns null for anything that isn't `{ s: short text, m?: short text }`.

**200** `FriendsList`. The list is uncapped (S22).

### 4.2 `POST /api/friends`

`parseFriendsInput(raw)` accepts exactly one of these shapes, with no other keys. Anything else is
400 `{ error: 'Malformed request.' }`.

| Shape | Rules |
|---|---|
| `{ action: 'request', ref }` | `ref`: a string of 1 to 512 characters, `/^[A-Za-z0-9_-]+$/` |
| `{ action: 'request', token }` | `isInviteToken(token)` (the same 22-character base64url shape) |
| `{ action: 'accept' \| 'decline' \| 'remove', id }` | `id`: `/^fr_[A-Za-z0-9]{1,64}$/` |
| `{ action: 'link', reset? }` | `reset`: a boolean when present |
| `{ action: 'preview', token }` | `isInviteToken(token)` |

`transaction(run)` is the same helper `claims.ts` has. Copy it into `friends.ts`, as each function
file keeps its own.

#### `request`

1. `ensureUser(me)`, outside the transaction (a brand-new account opening a link).
2. **Who it's to:**
   - **`token`:** `select id, display_name from users where friend_token = ${token}`.
     - None: 404 `{ error: "This link doesn't work any more.", code: 'dead_link' }`.
     - The id is `me`: 409 `{ error: 'This is your own add-me link.', code: 'own_link' }`.
   - **`ref`:** `decodeRef`, then re-verify the relationship (AC-F4.11):
     - with `m`: `select p.user_id from session_participants p join expense_sessions s on s.id =
       p.session_id where s.id = ${s} and s.user_id = ${me} and p.member = ${m}`;
     - without `m`: `select s.user_id from expense_sessions s join session_participants p on
       p.session_id = s.id where s.id = ${s} and p.user_id = ${me} and s.user_id <> ${me} and
       s.status = 'closed'`.

     No row, or a target of `me`: 404 `{ error: "{name} can't be added from here any more.",
     code: 'not_found' }`. The client writes its own message, so `{name}` isn't sent.
3. **In a transaction**, the pair is `a = least(me, target)` and `b = greatest(me, target)`:
   1. `select * from friendships where least(requester_id, addressee_id) = ${a} and
      greatest(requester_id, addressee_id) = ${b} for update`.
   2. **No row:**
      - `pendingOut` = `select count(*)::int from friendships where requester_id = ${me} and status =
        'pending'`. At 50 or more: 409 `{ code: 'too_many_requests' }` (BR-FR7, AC-F4.12).
      - `insert into friendships (id, requester_id, addressee_id) values (${createId('fr')}, ${me},
        ${target}) on conflict do nothing returning id`.
      - No row returned means a crossed request committed first: go back to step 3.1, once.
      - Otherwise `notify(client, { userId: target, type: 'friend_request', actorId: me, sessionId:
        null, data: { friendshipId: id, via: token ? 'link' : 'suggestion' } })`.
      - Commit; **201** `{ id, status: 'pending' }`.
   3. **Row accepted:** 409 `{ code: 'already_friends' }`.
   4. **Row pending, requester `me`:** nothing changes. **200** `{ id, status: 'pending' }`.
   5. **Row pending, requester target** (they asked first, BR-FR4, AC-F4.10, AC-F4.18):
      - `update friendships set status = 'accepted', decided_at = now() where id = ${id}`;
      - `notify(client, { userId: target, type: 'friend_accepted', actorId: me, sessionId: null,
        data: { friendshipId: id } })`;
      - **201** `{ id, status: 'accepted' }`.
   6. **Row declined:**
      - **with `token`:** this reopens it, through the decliner's own link or a link they were
        handed (BR-FR6, AC-F4.22).
        - Run the cap check as in step 3.2.
        - Then:

          ```sql
          update friendships set requester_id = ${me}, addressee_id = ${target}, status = 'pending',
                 created_at = now(), decided_at = null where id = ${id}
          ```

        - `delete from notifications where type = 'friend_request' and data->>'friendshipId' =
          ${id}`. The old request rows go, so the new one is the only live one.
        - `notify` `friend_request` (`via: 'link'`).
        - **201** `{ id, status: 'pending' }`.
      - **with `ref`, requester `me`:** silent. **200** `{ id, status: 'pending' }` (BR-FR8).
      - **with `ref`, requester target:** 404 `not_found`. A suggestion never reopens a declined
        row, and none can be listed (BR-FR3).

#### `accept` and `decline` (AC-F2.19 to AC-F2.22, AC-F4.2)

In a transaction:
1. `select * from friendships where id = ${id} and (requester_id = ${me} or addressee_id = ${me})
   for update`.
2. Check:
   - **None:** 404 `{ error: 'This request is no longer available.', code: 'not_found' }`.
   - **`requester_id = me`:** 403 `{ code: 'not_addressee' }`.
   - **Status not pending:** 409 `{ code: 'not_pending', status }`, so the row can show the answer
     given elsewhere.
3. **Accept:**
   - `update … set status = 'accepted', decided_at = now()`;
   - `notify` `friend_accepted` to the requester.
4. **Decline:** `update … set status = 'declined', decided_at = now()`, with no notification
   (BR-FR8).
5. **200** `{ id, status }`.

#### `link` (AC-F4.13 to AC-F4.15)

1. `ensureUser(me)`.
2. `select display_name from users where id = ${me}`. Null or blank: 409 `{ code: 'no_name' }`
   (S19).
3. `fresh = randomBytes(16).toString('base64url')`, then:

   ```sql
   update users set friend_token = case when ${reset}::boolean then ${fresh}
                                        else coalesce(friend_token, ${fresh}) end
   where id = ${me} returning friend_token
   ```

4. **200** `{ token }`.

Reset removes no friendship and withdraws no request (BR-FR5).

#### `preview` (US-F4.4, N1)

1. `select id, display_name from users where friend_token = ${token}`. None: 404 `dead_link`.
2. The outcome:
   - the owner is `me`: `own`;
   - otherwise read the pair's row:
     - accepted: `friends`;
     - pending and requester `me`: `requested`;
     - pending and requester the owner: `asked_you`;
     - anything else (none, or declined either way): `open`.
3. **200** `{ outcome, name: display_name }`. `name` is null when unset; the client shows "A Hati
   user".

#### `remove` (US-F4.7, N6)

In a transaction:
1. `select * from friendships where id = ${id} for update`.
2. Check:
   - **None:** commit; **200** `{ id, removed: true }`. A gone row and one that never existed can't
     be told apart, and the one a person can reach is their own friend removed meanwhile (AC-F4.41,
     S5).
   - **Neither party is `me`:** 404 `{ code: 'not_found' }`.
   - **Status not accepted:** 409 `{ error: "You aren't friends.", code: 'not_friends' }`.
3. `delete from friendships where id = ${id}`.
4. In the same transaction, delete every "Session sent to you" between the two, either way round,
   read or unread (AC-F4.37):

   ```sql
   delete from notifications where type = 'session_invite'
     and ((user_id = ${a} and actor_id = ${b}) or (user_id = ${b} and actor_id = ${a}))
   ```

   `a` and `b` are the row's two accounts.
5. No notification of any kind (AC-F4.33). Commit; **200** `{ id, removed: true }`.

The other friend's past `friend_request` and `friend_accepted` rows stay. Their `requestStatus`
becomes null, so the line reads "This request is no longer available." (AC-F4.38). Sessions,
participants and invite links don't change.

### 4.3 `POST /api/invites`: the send form (US-F4.5)

**`parseInviteInput` change, in place:**
- a body with `friendId` is the send form: `{ sessionId, friendId, member }`;
  - `sessionId` and `member` pass `isShortText`;
  - `friendId` matches `/^fr_[A-Za-z0-9]{1,64}$/`;
  - no `token` or `reset`;
  - it returns `{ kind: 'send', sessionId, friendId, member }`;
- every other body parses exactly as today.

**Handler**, a new branch before the join:
1. `await client.sql\`begin\``, then lock and read the owned, finished session:

   ```sql
   select s.id, s.user_id, s.name, s.created_at, s.closed_at, s.members, s.me,
          u.display_name as organizer_name, u.nicknames as organizer_nicknames
   from expense_sessions s join users u on u.id = s.user_id
   where s.id = ${sessionId} and s.user_id = ${me} and s.status = 'closed'
   for update of s
   ```

   None (not the owner, a draft or gone): 404 `{ error: 'No such session.' }` (AC-F4.28).
2. **The friend:**

   ```sql
   select case when requester_id = ${me} then addressee_id else requester_id end as friend
   from friendships
   where id = ${friendId} and status = 'accepted' and ${me} in (requester_id, addressee_id)
   ```

   None: 404 `{ error: 'Not a friend.', code: 'not_friend' }` (AC-F4.35).
3. `everyLinePaid({ members, ...(await readLedger(client, row)) })`: 409 `{ code: 'all_paid' }`.
4. `joined` = `select user_id, member from session_participants where session_id = …`. The friend
   is in it: 409 `{ code: 'already_joined' }`.
5. `organizer = organizerMember(…)`, as `outcomeFor` computes it. `claimable = members` minus
   `organizer` minus the joined members.
   - `member` isn't claimable: roll back, then 409 `{ code: 'taken', participants }`.
   - `participants` is `(await loadSessions(me, sessionId))[0].participants`, the list the link
     form already returns, so the dialog refreshes "As" and "Tracking on Hati" (S11, AC-F4.26,
     AC-F4.29).
6. Mint the token if needed:

   ```sql
   update expense_sessions set invite_token = coalesce(invite_token, ${fresh})
   where id = ${sessionId} returning invite_token
   ```

7. Replace the friend's unread invite for this session (AC-F4.25): `delete from notifications where
   user_id = ${friend} and type = 'session_invite' and session_id = ${sessionId} and read_at is
   null`.
8. `notify(client, { userId: friend, type: 'session_invite', actorId: me, sessionId, data: { title:
   await notificationTitle(client, sessionId), member, token } })`.
9. Commit; **201** `{ sent: true }`.

Sending holds nothing (BR-FR10). The friend's tap runs the unchanged preview and join, so the first
to join wins (AC-F4.29). A later Reset makes the stored token dead (AC-F4.30).

**Join path addition** (AC-F2.17): after B's `member_joined` and before `commit`:
`delete from notifications where user_id = ${me} and type = 'session_invite' and session_id =
${rows[0].id} and read_at is null`.

## 5. Business logic

### 5.1 Add-me links (`src/lib/friendLink.ts`)

The same shape as `joinLink.ts`, browser-only:
- `FRIEND_STASH_KEY = 'hati:friend'`;
- `FRIEND_STASH_MS = 60 * 60 * 1000`;
- `readFriendParam(search)`, cut to `JOIN_RAW_MAX`;
- `withoutFriendParam(href)`;
- `stashFriend`, `peekFriend` and `clearFriend` over `JoinStorage`;
- `friendUrl(origin, token)` is `` `${origin}/?friend=${token}` ``.

In `main.tsx`:
- strip `?friend=` from the address whenever it is present;
- stash it **only when there is no `?join=`** (A13, AC-F4.21);
- when both arrive, also strip `friend` with the same `replaceState`.

### 5.2 Who appears where (privacy)

| Data | Reaches | Enforced by |
|---|---|---|
| A friend's nicknames and methods | the other friend only, while the row is accepted | 4.1's `status = 'accepted'` |
| A requester's or suggestion's name | the other side only; no nicknames or methods | 4.1's select lists |
| Account ids | nobody | response shapes |
| After a removal | nothing new loads (AC-F4.34, AC-F4.35) | the row is gone, so every query above misses it; `send` answers 404 `not_friend` |

**Masking is not in this table on purpose.** The numbers masked on the Friends page (owner answer 3)
are still sent in full to the friend's browser by `GET /api/friends`, exactly as before; masking
only changes what is drawn until Show is tapped. Nobody should treat it as access control. The
server's filter above is the only control, and it is unchanged.

### 5.3 The friend source at Finish

Track A's `resolvePayees` already takes `friends` and puts them before contacts (BR-MT2, BR-MT5).
This track only:
- passes `useFriends().friends` (the accepted list);
- shows "From {name} on Hati" ("From a friend on Hati" for a null name);
- hides the save checkbox on friend-based edits (AC-F1.16).

The last two are already in A's row rendering, keyed on `source.kind === 'friend'`.

A Finish that loaded a friend's details before a removal may still print them (A17).

## 6. UI

Phone-only rules sit inside `@media (max-width: 640px)`. Desktop gains the new controls only. Long
names wrap with `overflow-wrap: anywhere` in every new row.

### 6.1 Menu and dialog (AC-F4.1, AC-F4.2)

**`Header`:**
- `onOpenFriends?: () => void`;
- the menu renders when all three handlers are given;
- the new item is `<UserButton.Action label="Friends" labelIcon={<FriendsIcon
  className={styles.menuIcon} />} onClick={onOpenFriends} />`, between Profile and Tutorials;
- `FriendsIcon` is two hand-drawn heads and shoulders on the `Icon` base, stroke `currentColor`.

**`App.tsx`:**
- `friendsOpen` state;
- `onOpenFriends={() => setFriendsOpen(true)}`;
- `<FriendsDialog onClose={() => setFriendsOpen(false)} onOpenProfile={() => { setFriendsOpen(false);
  setProfileOpen(true); }} />` while open;
- add `friendsOpen` to the `dialogOpen` list that the history guard reads.

**`FriendsDialog`:**
- `ModalDialog` with `className={styles.dialog}` and `labelledBy="friends-title"`;
- title "Friends" (`h2`);
- a text "Close" button (`Button variant="ghost"`) in the footer, as `TutorialsDialog` has;
- the body scrolls; Escape closes;
- **sections:**
  1. `<FriendsOnHati />` under the heading "Friends on Hati" (`h3`);
  2. `<ContactsSection />` (Track A's), under its own heading;
- the remove confirmation is a sibling inside the dialog's fragment.

**Sizes:**
- desktop: `.dialog { width: min(720px, calc(100vw - 2rem)); max-height: calc(100dvh - 4rem); }`;
- phone:

  ```css
  .dialog { width: 100vw; max-width: 100vw; height: var(--visible-height, 100dvh);
            max-height: none; top: var(--visible-top, 0); margin: 0; border-radius: 0; }
  ```

The `className` comes last in `ModalDialog`, so these win over the sheet rules. The tester confirms
it at 320 and 375px.

### 6.2 Friends on Hati (`FriendsOnHati.tsx`)

It uses `useFriends()`, which loads on mount.

**States:**
- loading: "Loading your friends…";
- error: "Couldn't load your friends." with "Try again" (AC-F4.5). Saved contacts loads on its own.

**Parts, in order** (each shown only with something in it, except the add-me block):
1. **Requests** (`h4`). Each row:
   - "{name} wants to be friends" (a null name is "A Hati user");
   - `RequestActions`.
2. **Your friends.** Each `li` holds:
   - the name, or "No name set" (AC-F4.4);
   - "Also goes by {joinNames(nicknames)}" when there are any;
   - "Friends since {formatLocalDate(since)}";
   - a toggle button "Show payment details" / "Hide payment details" (`aria-expanded`), revealing
     `MethodDetails` (Track A) with `preferredTag`, `masked`, `member={name ?? 'this friend'}` and
     no actions. With no methods: "No payment details yet." and no toggle (AC-F4.6);
   - inside it, numbers are masked (`•••• •••• 9012`, `0917 ••• 4567`) behind one per-friend
     toggle, "Show" / "Hide" with `aria-label="Show {name}'s numbers"` and `aria-pressed`; each QR
     shows its label and account name, with its image behind "Show QR" (AC-M1 to AC-M4, AC-M8,
     S25). The account name, bank and provider are never masked. All of it is local state, so the
     whole page is masked again whenever Friends reopens (AC-M5);
   - `Remove friend`: `Button variant="ghost" size="sm"`, `aria-label="Remove {name} from your
     friends"` (AC-F4.31).
3. **Sent requests.** Each: the name and a "Requested" chip.
4. **People you may know.** Each: the name and an "Add friend" button.
5. **Your add-me link:** `<AddMeBlock />`.

**Empty** (no friends, requests or suggestions): AC-F4.3's text, verbatim, above the add-me block.

**Add friend** (AC-F4.9 to AC-F4.12) calls `actions.request({ ref })`, and the button reads
"Sending…":

| Answer | Announced or shown | List |
|---|---|---|
| 201 or 200 `pending` | "Friend request sent to {name}." (status region) | reload |
| 201 `accepted` | "You're now friends with {name}." | reload |
| 404 `not_found` | "{name} can't be added from here any more. Ask for their add-me link." under where the row was | remove that suggestion locally, then reload |
| 409 `too_many_requests` | AC-F4.12's text, verbatim, under the row | none |
| 409 `already_friends` | none | reload |
| other or network | "Couldn't send the request. Check your connection and try again." (S20) | none |

**Remove friend** (AC-F4.32 to AC-F4.42) opens a `ConfirmDialog` with:
- `destructive`;
- title `Remove {name}?`;
- AC-F4.32's message, verbatim, with `{name}` being the friend's name, or "this friend" when
  they have none;
- `confirmLabel="Remove"`;
- Cancel focused.

Cancel and Escape return focus to the button. On confirm, `actions.remove(id)`:
- **200:** reload the list and announce "{name} removed from your friends.";
- **anything else:** the row stays, with "Couldn't remove {name}. Try again." under it
  (`role="alert"`).

**`RequestActions`** (`src/components/friends/RequestActions.tsx`):
- props: `{ id, name, initial: 'pending' | 'accepted' | 'declined' | null, onAnswered?() }`;
- used by the Requests part and by the bell's `friend_request` rows;
- **Accept and Decline** (no confirmation, A12) call `actions.answer(id, action)`:
  - 200 accept: the line "You're now friends with {name}.", then `onAnswered()`, which reloads
    Friends;
  - 200 decline: "Request declined.";
  - 409 `not_pending`: the line for the returned `status`;
  - 404: "This request is no longer available.";
  - failure: the buttons stay, plus "Couldn't answer the request. Try again." (AC-F2.22).
- **When `initial` isn't pending,** it renders only Track B's `requestLine` text.

### 6.3 Add-me block (`AddMeBlock.tsx`, AC-F4.13 to AC-F4.15)

- **No profile name** (`useProfile().displayName` null): AC-F4.13's text and an "Open Profile"
  button, which calls `onOpenProfile`. No request is made.
- **Otherwise,** a "Show my add-me link" button. Tapping it calls `actions.link(false)` and shows:
  - `QrCode` of `friendUrl(location.origin, token)`, labelled "QR code for your add-me link";
  - the link in mono;
  - **Save QR:** Track A's `saveQrFile(url, 'Add me on Hati', addMeQrFileName(displayName))`;
  - **Copy link:** the `InviteMembersDialog` copy pattern, "Copied" for 2 s, with the
    select-and-message fallback;
  - **Reset link;**
  - the AC-F4.14 line, verbatim.
- **A failed link call:** "Couldn't load your add-me link. Try again." with Try again.
- **Reset:** a `ConfirmDialog` (not destructive in style, since nothing is deleted) with AC-F4.15's
  text, verbatim, and buttons Cancel and "Reset link". On confirm, `actions.link(true)`; the new
  QR and link replace the old, and "Add-me link reset." is announced.

`addMeQrFileName(name)` is `` `Hati-add-me-${fileSafeName(name) || 'link'}.png` ``.

### 6.4 Opening an add-me link (`AddMeFlow.tsx`, US-F4.4)

**App state:** `addMe: { raw: string; started: boolean } | null`, initialised from
`peekFriend(browserStorage(), Date.now())`.

**When it starts:** when `join === null && joinPaste === null` and `joinFlowStarts({ pending: true,
phase, practice: screen.kind === 'practice' })` holds. So it waits for the tour, a guide and the
join flow (AC-F4.20, AC-F4.21).

**It is the visit's one prompt** like the join flow: `joinActive` also counts `addMe !== null`, so
the welcome, What's new and guide offers wait for it (S21).

**When it ends:** `clearFriend(browserStorage(), raw)` runs and the state is set to null.

**`AddMeFlow`:**
- one `ModalDialog` (`role` from the existing confirm styles);
- on mount it calls `actions.preview(raw)`;
- **a raw value that isn't token-shaped** goes straight to `dead_link`, with no request;
- **stages,** verbatim from the US-F4.4 table:
  - `checking`, with Cancel;
  - `failed`: Close · **Try again**, which previews again;
  - `own`, `friends`, `requested`, `asked_you`, `open` and `dead_link`;
- **the primary button** is the bold one in the table;
- **Open Friends** ends the flow and opens Friends.

**Send friend request (`open`) and Accept (`asked_you`)** both call `actions.request({ token: raw
})`. The server accepts when the owner had already asked.

| Answer | Then |
|---|---|
| `pending` | close; announce "Friend request sent to {name}." |
| `accepted` | close; announce "You're now friends with {name}." |
| 404 `dead_link` | switch to `dead_link` |
| 409 `own_link` | `own` |
| 409 `already_friends` | `friends` |
| 409 `too_many_requests` | AC-F4.12's text under the message; the buttons stay |
| network | "Couldn't send the request. Check your connection and try again." under the message |

"Not now" (on `asked_you`) closes and leaves the request pending (AC-F4.18). Signed-out openers get
the dialog after sign-in through the stash (AC-F4.19).

### 6.5 Send to a friend (`InviteMembersDialog.tsx`, AC-F4.23 to AC-F4.30)

**Where:** a `section` between the link block and "Tracking on Hati", headed "Send to a friend".

**`asList`** = `session.members` without:
- the members in `list` (the participants state the dialog already keeps);
- `organizerMember({ me: session.me, members: session.members }, joinedMembers, profile)`.

It is the same rule the server applies, in Net Balances order.

**Hidden** when `asList` is empty (AC-F4.27, second part).

**`useFriends()`:**
- loads when the dialog opens;
- `named` = the friends with a non-null name (A10), alphabetical;
- while loading: "Loading your friends…";
- none: AC-F4.27's text, verbatim;
- a load error: "Couldn't load your friends." with Try again.

**The controls:**
- **Friend:** a `<select>` with an empty first option "Choose a friend", then each friend by name.
- **As:** a `<select>` with an empty first option "Choose a member", then `asList`.
- **Picking a friend** sets As to `matchMember(asList, { displayName: f.name, nicknames: f.nicknames
  })?.member ?? ''` (AC-F4.23). It stays empty when nothing, or more than one, matches.
- **Send** (primary, `size="sm"`) is disabled until both are chosen, and while sending
  ("Sending…").

**`useInvites().send(sessionId, friendId, member)`** maps the answers to the messages of AC-F4.26,
verbatim:

| Answer | Message | Then |
|---|---|---|
| 201 | "Sent to {friend}. They'll join as {member} once they confirm." (`role="status"`) | reset both selects (AC-F4.24) |
| 409 `already_joined` | "{friend} has already joined this session." | |
| 409 `taken` | "Someone has already joined as {member}. Pick another member." | `setList(body.participants)`, which refreshes As |
| 409 `all_paid` | "Everyone has paid, so there's nothing left to share." | |
| 404, `not_friend` or not | "Couldn't send. Close this and try again." | |
| network | "Couldn't send. Check your connection and try again." | |

**Layout:**
- desktop: the two selects and Send on one row (`grid-template-columns: 1fr 1fr auto`);
- phone: stacked, full width, with Send full width under them.

### 6.6 The join flow's member preselect (AC-F2.16)

- **App's `join` state** gains `member?: string`. `JoinFlow` gains `member?: string` and passes it
  to `JoinPick`.
- **In `JoinPick`:**

  ```ts
  const sent = member !== undefined && claimableMembers(preview).includes(member) ? member : null;
  const match = sent ?? (profile.status === 'ready' ? joinMatch(preview, profile) : null);
  ```

  So the confirm view reads "Join “{title}” as {member}?", with "Not you?" as today. A member
  that's no longer claimable falls back to today's behaviour, and every existing outcome (`already`,
  `taken`, `dead`, `paid`) is unchanged.

### 6.7 Bell rows and targets (merging Track B)

**In `NotificationPanel`:**
- a `friend_request` row whose `requestStatus` is `'pending'` gets `<RequestActions id={friendshipId}
  name={actorName ?? 'A Hati user'} initial="pending" />` as a sibling after the row button;
- other statuses show B's `requestLine`.

**In `App.openFromNotification`,** replace Track B's `default` with:

```ts
case 'friends':
  setFriendsOpen(true);
  return true;
case 'join':
  setJoin({ raw: target.token, started: true, stashed: false, member: target.member });
  return true;
```

## 7. What's new and the guide

### 7.1 What's new v4 (AC-X1)

- `WHATS_NEW_VERSION = 4`.
- Three notes at the top of `WHATS_NEW_NOTES`, in this order, `version: 4`, none with `showMeHow`;
  titles and bodies verbatim from section 8.1:
  - "How to pay.";
  - "Notifications.";
  - "Friends.".
- No other change: "Latest" and "Earlier" already come from the version filter.

### 7.2 Scene data (`collectionScenes.ts`, AC-X2, AC-X4)

Beach trip only. `const beach = { ...finished(…unchanged…), payTo: BEACH_PAY_TO };` K3's `{ ...beach,
payments }` keeps it.

```ts
// Fictional details for the guide's "How to pay" step (requirements 8.2, A7). No QR, so nothing in
// a practice can be scanned and paid. Movie night and Karaoke night have none, as a session
// finished before 0.14.0 has none.
const BEACH_PAY_TO: PayTo = [
  { member: 'Ana', methods: [
    { id: 'pm_practiceAna', type: 'ewallet', provider: 'gcash', accountName: 'Ana Cruz',
      mobile: '09000000001' } ] },
  { member: 'Dino', methods: [
    { id: 'pm_practiceDino1', type: 'ewallet', provider: 'gcash', accountName: 'Dino Reyes',
      mobile: '09000000002' },
    { id: 'pm_practiceDino2', type: 'bank', bank: 'Sample Bank', accountName: 'Dino Reyes',
      accountNumber: '000012345678' } ] },
];
```

Ana and Dino are the Beach trip's two receivers: `receiversOf(beach)` is `['Ana', 'Dino']`, and the
test asserts it.

### 7.3 Steps (`collectionSteps.ts`, AC-X5)

Insert two steps after "Fix a mistake" and before "Everyone paid at once?". The file comment says
9 steps.

```ts
{ target: 'collection-you-owe', title: 'How to pay', place: 'K2',
  content: "You owe Dino ₱150.00. Tap How to pay to see the details added for him when the session was finished, and copy his GCash or bank number. A QR can be saved and uploaded in your bank app. It shows only when the person's details were added at Finish." },
{ target: 'notifications-bell', title: 'Notifications', place: 'K2',
  content: 'The bell tells you when someone says they\'ve paid you, when your own payment is confirmed or declined, when someone joins your session, and when you get a friend request. Tap one to go straight to it. It stays quiet while you practise.' },
```

**Step 6:**
- The You owe group on the open Beach card in K2 is the one `collection-you-owe` instance there.
- Its "How to pay" link opens `HowToPayDialog` with Dino's practice details (AC-X2).
- Copy works; there is nothing to save and no request.

**Step 7:**
- The bell is in the real header, which the practice screen keeps.
- Joyride scrolls the target into view (AC-X3).
- Track B's `inert` makes a tap do nothing.

## 8. Onboarding tour impact

- **Targets used:** `collection-you-owe` (added by Track A, on the You owe group container) and
  `notifications-bell` (added by Track B, on the one bell). Neither moves, is renamed or is
  duplicated. Every existing target is untouched.
- **Rules held:**
  - Both steps target elements on the screen the reader is on: the practice Collection and its
    header.
  - `collection-you-owe` appears only with data, and the guide seeds that data in scene K2, which is
    in memory and never saved; the step names K2.
  - Both targets are a container or a single element.
- **The first-run tour** is unchanged.
- **Tests:**
  - `guides.test.ts`, "each Collection scene shows its targets exactly once": exempt targets that
    live outside the practice markup:

    ```ts
    /** Targets in the app's own header, which the practice keeps; checked with `BellButton` below. */
    const HEADER_TARGETS = new Set(['notifications-bell']);
    ```

    Add `it('the bell carries notifications-bell exactly once', …)`, which renders Track B's pure
    `BellButton` with `renderToStaticMarkup` and counts it.
  - Run `steps.test.ts`, `targets.test.ts` and `guides/guides.test.ts`.

## 9. Test plan

| AC / rule | Test |
|---|---|
| AC-F4.7, AC-F4.8, BR-FR3, BR-NT9 | `src/lib/friendsApi.test.ts` **(new**, faked DB as `participantsApi.test.ts`): suggestions come from the two relationship queries only; rows with a friendship of any state, a null name, or `me` are dropped; one per account; the `ref` decodes to `{ s, m }`; no `user_id` in any response |
| AC-F4.2, AC-F4.4, AC-F4.6, privacy | same file: only accepted rows select `nicknames` and `pay_methods`; incoming and outgoing carry a name only; declined outgoing is listed |
| AC-F4.9, AC-F4.10, AC-F4.12, AC-F4.17, AC-F4.18, AC-F4.22, BR-FR4, BR-FR6, BR-FR7 | same file, `request`: new → 201 pending and one `friend_request` notify; already pending by me → 200 and no notify; pending by them → 201 accepted and a `friend_accepted` notify; declined plus token → the row updated in place, old `friend_request` notifications deleted, a new notify; declined plus ref → 200 silent or 404; 50 pending → 409; unknown token → 404 `dead_link`; own token → 409 `own_link`; a stale ref → 404 `not_found` |
| AC-F2.19 to AC-F2.22 (API) | same file, `accept` and `decline`: the addressee only (403 for the requester); 404 with no relation; 409 `not_pending` with `status`; accept notifies, decline doesn't |
| AC-F4.13 to AC-F4.15 (API) | same file, `link`: 409 `no_name`; coalesce vs reset |
| US-F4.4, N1 | same file, `preview`: the five outcomes and `dead_link` |
| AC-F4.31 to AC-F4.43, N6 | same file, `remove`: accepted → the row deleted, and `session_invite` rows both ways deleted in the same transaction; no notify; an unknown id → 200; someone else's id → 404; pending or declined → 409 `not_friends` |
| AC-F4.23 to AC-F4.30 (API), AC-F2.17 | `src/lib/invitesApi.test.ts`: send → 201 with the coalesced token, the unread invite replaced, one `session_invite`; not owner or draft → 404; not friends or removed → 404 `not_friend`; all paid, already joined, and taken with `participants` → 409; join deletes the joiner's unread `session_invite` for that session |
| Validation | `src/lib/apiValidation.test.ts`: `parseFriendsInput` (each shape, extra keys, both `ref` and `token`, a bad id or token) and `parseInviteInput` (the send form; the three old forms unchanged) |
| AC-F4.19, AC-F4.21 | `src/lib/friendLink.test.ts` **(new)**: read, cut, strip, stash, expiry, clear; `friendUrl` |
| `addMeQrFileName` | `src/lib/soaName.test.ts` |
| AC-X1 | `src/lib/whatsNew.test.ts`: the version is 4; a version-3 account sees the three notes under Latest and nothing under Earlier; version 2 sees v3 under Earlier |
| AC-X2 to AC-X5 | `guides/guides.test.ts`: 9 steps in the approved order and places; `receiversOf(beach)` is `['Ana', 'Dino']`; every scene's `payTo` passes `parsePayTo` unchanged and holds no `qr`; Movie and Karaoke have none; K2 markup has `collection-you-owe` once and a "How to pay" button; the header exemption plus the `BellButton` test; practice isolation unchanged |
| Targets | `targets.test.ts` and `steps.test.ts` pass |
| AC-M1 to AC-M4, AC-M8 (first render) | Track A's `src/components/payments/MethodDetails.test.ts` covers `masked`; this track adds nothing beyond passing the prop |

**Checks for the ui-ux-tester** (phone 375 and 320px, desktop; two `+clerk_test` accounts on
separate origins):

| AC | Check |
|---|---|
| AC-F4.1 to AC-F4.6 | The menu order and icon; Friends full screen on phone, a large dialog on desktop; empty state; "No name set"; Show payment details; the error and Try again |
| AC-F4.7 to AC-F4.12 | A suggestion after a join; Add friend → Sent; the other's bell; crossed requests; a co-participant never suggested |
| AC-F4.13 to AC-F4.22 | The add-me block with and without a name; QR scan on a phone; Copy; Reset invalidates the old link; every US-F4.4 state; signed-out open, sign in, then the dialog; invite plus add-me in one URL |
| AC-F2.16 to AC-F2.22 | Accept and Decline from the bell; answered elsewhere; Session sent to you → the join flow with the member preselected; join → the unread invite gone |
| AC-F4.23 to AC-F4.30 | Send to a friend: the preselect, the success text, every error, a re-send replacing, Reset then the friend's tap → dead link |
| AC-M1 to AC-M5, AC-M8 (Friends on Hati) | A friend with a bank, a GCash and a QR: masked numbers, the name, bank and provider in full; one Show reveals and hides all their numbers; Show QR per QR; close and reopen Friends → masked again; toggles 44px at 375px; VoiceOver reads "Show Ben's numbers" and the pressed state |
| AC-F4.31 to AC-F4.43 | Remove: the confirmation, the quiet result, both sides' Friends lists, Finish falls back to a contact, past SOAs unchanged, the invite notifications gone, the suggestion back, re-add through the link |
| AC-F1.5, AC-F1.7, AC-F1.9, AC-F1.16 | Finish with a friend: "From {name} on Hati"; friend beats contact; ambiguous; an edit for this session only |
| AC-X1 to AC-X4 | What's new v4; the guide's steps 6 and 7 on phone and desktop; nothing saved or requested (Network panel shows no `/api/*` calls during the guide beyond the app's normal checks) |

Test rows on Neon `main` are deleted afterwards by exact id: friendships, notifications, contacts,
the test accounts' `friend_token` and `pay_methods`, and their sessions.

## 10. Tasks (in order)

1. **API, friends-only:**
   - `parseFriendsInput` and the `parseInviteInput` send form, with tests;
   - `friendLink.ts` and its test;
   - `addMeQrFileName`.
2. **Merge point:** merge `feature-payment-details` and `feature-notifications` into
   `feature-friends`. Resolve:
   - `App.tsx` (B's `bell` prop and `openFromNotification`; A's finish wiring);
   - `Header.tsx` (B's slot);
   - `icons.tsx`.

   Verify: `npm test` and `npx tsc -b` on the merge before going on.
3. **API:** `api/friends.ts`, the `invites.ts` send form and join deletion, and their tests.
   - Verify: `apiImports.test.ts`.
4. **Client state:**
   - `useFriends.ts`;
   - `useInvites.send`;
   - `main.tsx`;
   - the App add-me state, and `joinActive`.
5. **UI:**
   - `FriendsIcon`;
   - the `ModalDialog` `className`;
   - `RequestActions`, `AddMeBlock`, `FriendsOnHati` and `FriendsDialog` (mounting `ContactsSection`);
   - `AddMeFlow`;
   - the Header menu item;
   - App's `friendsOpen` and the `'friends'` and `'join'` targets.
6. **Integrations:**
   - the bell's `RequestActions`;
   - the `InviteMembersDialog` send block;
   - the `JoinFlow` and `JoinPick` member;
   - the Finish friends source.
7. **Extras:**
   - What's new v4;
   - scenes, steps and guide tests.
   - Verify: the three tour tests.
8. **Final checks:** `npm run lint`, `npx tsc -b`, `npm test`, `npm run build` and `npx tsx
   scripts/render-soa-check.tsx`, with the real results. Then the local URL (port 3000) and branch
   for the owner's check of the whole 0.14.0.

## 11. Risks and effort

| Risk | Guard |
|---|---|
| **Crossed or racing requests create two rows or a deadlock.** | The unordered-pair unique index; `on conflict do nothing` then a re-select `for update`; one row lock per pair |
| **Payment details leak to a non-friend.** | One `accepted`-only query reads them; tests assert no other select names `pay_methods` or `nicknames`; removal deletes the row, so access ends at once |
| **An add-me link spreads beyond its owner.** | It only sends requests (owner answer 3); Reset kills it; the 50-pending cap |
| **The three-way merge of `App.tsx` and `Header.tsx`.** | Each track's edits are in named, separate places (foundation section 9); C merges at step 2 before its own UI |
| **The Friends dialog full-screen override fights the sheet styles on phone.** | `className` last in the cascade; the tester checks 320px with the keyboard up |
| **A removed friend's details used by an already open Finish.** | Accepted residual (A17) |

Size: **large**. It spans a new API with six actions, the send form, five components, the link
flow, the merges, and the guide.

## 12. Release impact

**0.14.0, a MINOR bump** under CLAUDE.md Versioning: new features (payment details, saved details,
notifications, friends). Nothing is breaking, and MAJOR stays 0. The four PRs ship together. The
devops-engineer sets `package.json` `version` to `0.14.0` once, when shipping to uat; no track
changes it.

**Before stg or prod** (not part of 0.14.0's uat ship): run `apply-schema` there, as the architect
noted.

## 13. Decisions for the user

None for this track. Its assumptions are S5, S11, S17, S19 to S23 and S25 in the report.

S25: a friend's details stay collapsed behind "Show payment details" (AC-F4.2, unchanged), and once
expanded their numbers are masked behind the per-friend Show (owner answer 3). Two taps to a full
number; the requirements ask for both and neither replaces the other.
