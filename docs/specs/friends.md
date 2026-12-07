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
   - "{name} wants to be friends" ("A Hati user" only for a sender who has since removed their
     name: every request is sent with one, section 14, owner answer 5);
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

## 14. Addendum (2026-12-07): Add friend by paste or upload, and a name for every request

Tech-lead, 2026-12-07, specified against `feature-friends` at 9a6db31 (Track C built in `cb4538a`,
What's new copy in `fb0c20d`).

Requirements:
- US-F4.8 (AC-F4.44 to AC-F4.60), BR-FR12, A19 to A24 and N7 (owner answer 4);
- owner answer 5: a profile name for every friend request (AC-F4.61 to AC-F4.66, BR-FR13).

### 14.1 Summary

- **Add friend.** A primary "Add friend" button at the top of the Friends page opens a paste-or-upload
  dialog built from the same component as Collection's "New Collection" dialog. What it reads goes on
  to an existing flow, and the dialog itself never calls the server:
  - an add-me link or a bare token goes to `AddMeFlow`, opened over the Friends page;
  - a session invite link goes to the ordinary join flow, with Friends closed.
- **A name for every request.** Sending a request needs a profile name, whichever way it is sent. The
  client shows a "Set your name first" step with Open Profile, and `api/friends.ts` refuses with 409
  `no_name`, matching the existing `link` refusal. Answering a request never needs a name: I see no
  reason it should, because a request only ever reaches an account the sender already knows by name
  (a suggestion is named, and a link's owner needed a name to make it).

No schema change, no new route, no new dependency, no new `data-tour` target.

### 14.2 Files touched

| File | Change | Reuse |
|---|---|---|
| `src/lib/joinLink.ts` | Extract `tokenAfterParam(text, param)` from `inviteTokenFrom`; `inviteTokenFrom` calls it, with no change in behaviour | the existing `join=` search, decode and trailing-punctuation trim |
| `src/lib/friendLink.ts` | `addFriendInputFrom(text)` (14.3) | `tokenAfterParam`, `isInviteToken` |
| `src/lib/joinInput.ts` | `ADD_FRIEND_MESSAGES`, beside `JOIN_INPUT_MESSAGES` | the picture messages, word for word (A19) |
| `src/components/join/PasteLinkDialog.tsx` **(new)** | The body of `JoinSessionDialog`, moved here and given props (14.4) | everything `JoinSessionDialog` does today |
| `src/components/join/JoinSessionDialog.tsx` | Becomes a thin wrapper round `PasteLinkDialog` with today's copy, ids and `inviteTokenFrom`; its markup doesn't change | `JoinSessionDialog.module.css` stays where it is, imported by `PasteLinkDialog` |
| `src/components/friends/AddFriendDialog.tsx` **(new)** + `.module.css` | The name step, or `PasteLinkDialog` with the Add friend copy | `PasteLinkDialog`, `useProfile` |
| `src/components/friends/NameFirstStep.tsx` **(new, pure)** | The "Set your name first" dialog body, shared by `AddFriendDialog` and `AddMeFlow` | `ModalDialog`, the confirm styles |
| `src/components/friends/AddMeFlow.tsx` | A `from` prop (Close only on `own` and `friends` from Add friend, A21); a `no_name` stage; `onClose` can ask for Profile | the existing stages and texts |
| `src/components/friends/FriendsDialog.tsx` (+ css) | The Add friend button; the paste dialog and `AddMeFlow` as siblings; reload after the flow; new props `canAdd`, `onInvite` | `FriendsOnHati` remounted by `key` |
| `src/components/friends/FriendsOnHati.tsx` | An `announce` prop seeding its status line; the no-name note on People you may know; a `no_name` answer handled | the existing `note`, row errors and `.touch` |
| `src/App.tsx` | `FriendsDialog` gets `canAdd` and `onInvite`; `closeAddMe` handles `openProfile` | `setJoin`, as the paste dialog's `onInvite` does |
| `api/friends.ts` | The name check in `request` (14.6) | the `link` refusal's text and code |
| `api/_validate.ts` | **No change.** The check is on the stored account, not on the request body, so it belongs in the handler, as `link`'s does. | |

### 14.3 Reading pasted or decoded text (BR-FR12, AC-F4.47, AC-F4.48, AC-F4.53, AC-F4.54)

In `src/lib/joinLink.ts`:

```ts
/**
 * The token in the first `{param}=` that follows `?` or `&`, anywhere in the text and on any host,
 * with punctuation straight after the link trimmed; null when there is none or it isn't
 * token-shaped. Shared by the invite and the add-me readers.
 */
export function tokenAfterParam(text: string, param: 'join' | 'friend'): string | null;

export function inviteTokenFrom(text: string): string | null {
  const trimmed = text.trim();
  if (isInviteToken(trimmed)) return trimmed;
  return tokenAfterParam(trimmed, 'join');
}
```

`tokenAfterParam` is today's body of `inviteTokenFrom` after its bare-token line, with `join` made a
parameter:
- the regex is `new RegExp(`[?&]${param}=([^&#\\s]*)`)`;
- `decodeURIComponent`, where a throw gives null;
- the same `/[.,;:!?)\]}'"’”]+$/u` trim;
- then `isInviteToken`.

`joinLink.test.ts` passes unchanged, which shows `inviteTokenFrom` kept its behaviour.

In `src/lib/friendLink.ts`:

```ts
export type AddFriendInput = { kind: 'friend'; token: string } | { kind: 'invite'; token: string };

/** What the Add friend dialog does with a pasted text or a QR's text (BR-FR12), or null. */
export function addFriendInputFrom(text: string): AddFriendInput | null {
  const trimmed = text.trim();
  const friend = tokenAfterParam(trimmed, 'friend');            // 1. an add-me link
  if (friend !== null) return { kind: 'friend', token: friend };
  const invite = tokenAfterParam(trimmed, 'join');              // 2. a session invite link
  if (invite !== null) return { kind: 'invite', token: invite };
  if (isInviteToken(trimmed)) return { kind: 'friend', token: trimmed }; // 3. a bare token (A20)
  return null;                                                  // 4. not a Hati link
}
```

- Text holding both a `friend=` link and a `join=` link gives the add-me link (AC-F4.54), because
  rule 1 runs first.
- `?befriend=` or `#friend=` isn't a match, because the name must follow `?` or `&`.
- A `friend=` value that can't be decoded or isn't token-shaped falls through to rules 2 to 4, the
  same as `inviteTokenFrom` treats a bad `join=` value.

### 14.4 The shared paste dialog (`PasteLinkDialog`)

Move all of `JoinSessionDialog`'s state, effects, handlers and markup into
`src/components/join/PasteLinkDialog.tsx`, generic over what it reads:

```ts
type Props<T> = {
  /** Prefix of the three ids: `${idPrefix}-title`, `${idPrefix}-link`, `${idPrefix}-message`. */
  idPrefix: string;
  title: string;
  /** Shown under the title when given ("Track a shared bill"). */
  subtitle?: string;
  /** The line above the field. */
  hint: string;
  fieldLabel: string;
  /** Reads pasted text or a QR's text; null means it isn't a link this dialog takes. */
  read: (text: string) => T | null;
  /** The texts for each message key; `notInviteLink` and `notInviteQr` are this dialog's own. */
  messages: Record<JoinInputMessage, string>;
  onFound: (value: T) => void;
  onCancel: () => void;
  /** Added to Upload QR code and Continue; Add friend uses it for its 44px phone height. */
  buttonClassName?: string;
};
```

Behaviour is today's:
- Continue is disabled while the text is empty or blank, or while reading.
- A failed `read` on submit sets `notInviteLink`; on a QR it sets `notInviteQr`.
- A found QR goes straight on (AC-F4.51).
- `tooLarge` and `reading` work as now, and so do the reset of the file input value (AC-F4.49) and
  the dropped result after close.
- Focus goes to the title on a phone and to the field on a desktop (AC-F4.58).
- The message line is always rendered with `role="status"` (AC-F4.59).
- The field turns off autocorrect, autocapitalise and spellcheck, and uses `inputMode="url"`
  (AC-F4.59).
- `aria-invalid` is set only for `notInviteLink`.

`JoinSessionDialog` becomes:

```tsx
<PasteLinkDialog idPrefix="join-session" title="New Collection" subtitle="Track a shared bill"
  hint="Paste the invite link you were sent, or upload the QR code." fieldLabel="Invite link"
  read={inviteTokenFrom} messages={JOIN_INPUT_MESSAGES} onFound={onInvite} onCancel={onCancel} />
```

`JoinSessionDialog.test.ts` must pass with no change. It is the guard that the extraction left
Collection's dialog exactly as it was.

`ADD_FRIEND_MESSAGES` in `joinInput.ts`:

```ts
/** The Add friend dialog's texts: the picture messages are the Join dialog's, word for word (A19). */
export const ADD_FRIEND_MESSAGES: Record<JoinInputMessage, string> = {
  ...JOIN_INPUT_MESSAGES,
  notInviteLink: "That isn't a Hati add-me link. Paste the whole link, or upload the QR code.",
  notInviteQr: "That QR code isn't a Hati add-me link.",
};
```

The key names stay as they are, so the message type isn't widened. Their meaning, "not a link this
dialog takes", is said once in `PasteLinkDialog`'s comment.

### 14.5 The Add friend dialog and the hand-offs

**`NameFirstStep`** (pure; props `idPrefix`, `title`, `onCancel`, `onOpenProfile`):
- a `ModalDialog` labelled by its title;
- the message *"Set your name in Profile first, so people can see who's asking to be friends."*;
- buttons Cancel and **Open Profile** (primary).

**`AddFriendDialog`** (props `onAddMe(token)`, `onInvite(token)`, `onCancel`, `onOpenProfile`):
- **no name** (`profile.status === 'ready' && profile.displayName === null`): `<NameFirstStep
  idPrefix="add-friend" title="Add friend" …/>`, with no field and no upload (AC-F4.55, AC-F4.64);
- **otherwise:**

  ```tsx
  <PasteLinkDialog idPrefix="add-friend" title="Add friend"
    hint="Paste the add-me link a friend sent you, or upload their QR code." fieldLabel="Add-me link"
    read={addFriendInputFrom} messages={ADD_FRIEND_MESSAGES}
    onFound={(v) => (v.kind === 'friend' ? onAddMe(v.token) : onInvite(v.token))}
    onCancel={onCancel} />
  ```

  It is mounted only while open, so each opening starts empty (AC-F4.45).

**`FriendsDialog`** gains:
- **Props:**
  - `canAdd: boolean`. App passes `phase === 'off' && screen.kind !== 'practice'`, so the button is
    hidden, not inert, during the tour or a guide (AC-F4.57, A22).
  - `onInvite(token)`.
- **State:**
  - `adding: null | 'paste' | { token: string }`;
  - `listKey: number`;
  - `note: string`.
- **The button:** when `canAdd`, a primary `Button` "Add friend" (`ref` kept) as the first child of
  `.scroll`, above `FriendsOnHati` (AC-F4.44). It sets `adding = 'paste'`.
- **The paste dialog:** `adding === 'paste'` renders `AddFriendDialog` as a **sibling** of the
  Friends `ModalDialog`, in the component's fragment, so its clicks and Escape never reach Friends.
  - `onCancel` sets `adding = null` and focuses the Add friend button (AC-F4.59).
  - `onAddMe(token)` sets `adding = { token }`. The paste dialog unmounts, and `AddMeFlow` mounts in
    its place (AC-F4.51).
  - `onInvite(token)` calls the prop. App closes Friends and starts the join flow (14.5, App).
  - `onOpenProfile` calls the existing `onOpenProfile`, which closes Friends and opens Profile.
- **The add-me flow:** `adding` holding a token renders `<AddMeFlow raw={token} from="friends"
  onClose={end} />`, also a sibling. `end(result)`:
  - `result?.openProfile` calls `onOpenProfile`;
  - otherwise it sets `adding = null` and `note = result?.announce ?? ''`, bumps `listKey`, and
    focuses Add friend.
  - `FriendsOnHati` gets `key={listKey}` and `announce={note}`, so it remounts, reloads its lists,
    and shows the announcement in its own status line (AC-F4.52, A24, S31). The pasted text isn't
    kept anywhere.

**`AddMeFlow`** changes:
- **`from?: 'link' | 'friends'`**, default `'link'`. With `'friends'`, the `own` and `friends`
  stages show **Close** only, as the primary button (AC-F4.51, A21). Every other stage is as today.
- **A `no_name` stage**, rendered with `NameFirstStep` (`idPrefix="add-me"`, title "Set your name
  first"):
  - after the preview, an `open` outcome becomes `no_name` when `profile.status === 'ready' &&
    profile.displayName === null` (AC-F4.61);
  - every other outcome is unchanged, so `asked_you`'s Accept still works with no name (AC-F4.62);
  - in `send`, a 409 `no_name` also goes to this stage (AC-F4.66).
- **`onClose`'s result** gains `openProfile?: true`, which Open Profile sends.
- Export the pure `stageAfterPreview(outcome: FriendLinkOutcome, named: boolean): Stage` and
  `closeOnly(stage: Stage, from: 'link' | 'friends'): boolean`, so 14.8 can test them statically.

**`FriendsOnHati`** changes:
- **`announce?: string`** seeds `note` (`useState(announce ?? '')`).
- **No name** (`useProfile()` is ready and `displayName` is null):
  - People you may know shows, above its list, a `p` with the AC-F4.63 text and an **Open Profile**
    button (`className={styles.touch}`), which calls `onOpenProfile`;
  - the suggestions' "Add friend" buttons aren't rendered (AC-F4.63, S28);
  - Requests' Accept and Decline are unaffected.
- **In `addFriend`,** a 409 `no_name` sets the row's error to the AC-F4.63 text and shows an Open
  Profile button under it (AC-F4.66).

**`App.tsx`:**

```tsx
<FriendsDialog
  canAdd={phase === 'off' && screen.kind !== 'practice'}
  onInvite={(token) => {
    // Friends closes and the ordinary join flow opens on the link, as New Collection's does
    // (AC-F4.53, A23). There is no stash, and nothing about friends is said.
    setFriendsOpen(false);
    setJoin({ raw: token, started: true, stashed: false });
  }}
  …existing props…
/>
```

`closeAddMe` (the link path) adds `if (result?.openProfile) setProfileOpen(true);`. The stash is
cleared as for any other ending, so a person who sets their name opens the link again (S27).

### 14.6 Server: a name for every request (`api/friends.ts`)

Add a helper beside `atCap`:

```ts
/** Whether the caller has a profile name; a request is never sent without one (BR-FR13). */
async function named(db: Db, me: string): Promise<boolean> {
  const { rows } = await db.sql<{ display_name: string | null }>`
    select display_name from users where id = ${me}`;
  const name = rows[0]?.display_name;
  return typeof name === 'string' && name.trim() !== '';
}

const NO_NAME = { error: 'Set your name in Profile first.', code: 'no_name' } as const;
```

`link` uses `named` in place of its own three lines. Its answer (409 with the same text and code)
doesn't change.

In `request`, inside the transaction, check `if (!(await named(client, me))) return answer(409,
NO_NAME);` in exactly two places, each **before** `atCap`:
1. the no-row branch, before the insert (a new request);
2. the declined-and-token branch, before the reopening `update` (a reopened request).

The other branches don't check, and answer as today (AC-F4.65, S29):
- `accepted` is 409 `already_friends`;
- pending and mine is 200, a repeat;
- pending and theirs accepts, because answering needs no name;
- declined with a ref is 200 or 404.

`accept` and `decline` never check.

Codes for `POST /api/friends` `request` after the change:
- 201 `pending` or `accepted`;
- 200 `pending`;
- 404 `not_found` or `dead_link`;
- 409 `own_link`, `already_friends`, `too_many_requests` or **`no_name`**;
- 400, 401, 405 and 500 as before.

### 14.7 Phone and desktop

| | Desktop | Phone (`@media (max-width: 640px)`) |
|---|---|---|
| Add friend button | normal size, at the start of the row above Friends on Hati | `width: 100%; min-height: 44px` (AC-F4.44, AC-F4.59) |
| Paste dialog | the Join dialog's layout; focus on the field (AC-F4.58) | the Join dialog's layout; focus on the title. Upload QR code and Continue get `min-height: 44px` through `PasteLinkDialog`'s optional `buttonClassName` prop, set only by `AddFriendDialog` (from its own `AddFriendDialog.module.css`, rule inside the phone block). New Collection passes none and doesn't change |
| Upload | the file picker | the phone's own picker (`accept="image/*"`, no `capture`), so photo library or files and no live camera (AC-F4.58) |
| Name step, add-me flow | the confirm dialog layout | the confirm dialog layout |
| Open Profile on People you may know | small button | `.touch` (44px) |

### 14.8 Test plan

| AC / rule | Test |
|---|---|
| BR-FR12, AC-F4.47, AC-F4.48, AC-F4.53, AC-F4.54, A20 | `src/lib/friendLink.test.ts`: `addFriendInputFrom` on a `friend=` link from any host; with `.`, `)` and `”` after it; inside a sentence; `&friend=` after other parameters; a `join=` link → invite; both in one text → friend; a bare token → friend; "hello", `https://example.com`, `?befriend=` and an undecodable `%` → null |
| `inviteTokenFrom` unchanged | `src/lib/joinLink.test.ts` passes unchanged; add `tokenAfterParam` cases for both params |
| AC-F4.45, AC-F4.46, AC-F4.58, AC-F4.59 (markup) | `src/components/friends/AddFriendDialog.test.ts` **(new**, `renderToStaticMarkup` of `PasteLinkDialog` with the Add friend props): the title "Add friend", the hint and "Add-me link" verbatim; ids `add-friend-title`, `-link` and `-message`; `aria-describedby`; `role="status"`; `inputmode="url"`; autocorrect and autocapitalize off and spellcheck false; Continue disabled; Upload QR code before Cancel and Continue; no `data-tour` (AC-F4.60) |
| AC-F4.47, AC-F4.49, AC-F4.50 (texts), A19 | same file: `ADD_FRIEND_MESSAGES` verbatim, and its picture messages identical to `JOIN_INPUT_MESSAGES` |
| AC-F4.55, AC-F4.61, AC-F4.63 (name step) | same file: `NameFirstStep` markup has the message verbatim, Cancel and Open Profile, and no `input` |
| New Collection unchanged | `src/components/join/JoinSessionDialog.test.ts` passes **unchanged** |
| AC-F4.51, A21, AC-F4.61, AC-F4.62 | `src/components/friends/AddMeFlow.test.ts` **(new)**: `stageAfterPreview('open', false)` is `no_name`; `('open', true)` is `open`; `asked_you`, `requested`, `friends` and `own` unchanged when unnamed; `closeOnly('own' \| 'friends', 'friends')` true, and false from `'link'` |
| AC-F4.65 | `src/lib/friendsApi.test.ts`: an unnamed account (null, and only spaces) asking a new person → 409 `no_name`, no insert, no notification, checked before the cap; reopening a declined row by link → 409 `no_name`, no update; the other person's request waiting → 201 `accepted` with no name; its own pending request → 200; `accept` and `decline` with no name → 200; `link` with no name → 409 `no_name`, the same as before |
| AC-F4.60 | `targets.test.ts`, `steps.test.ts` and `guides/guides.test.ts` pass with no change |

**Checks for the ui-ux-tester** (phone 375 and 320px, desktop; two `+clerk_test` accounts on
separate origins):

| AC | Check |
|---|---|
| AC-F4.44, AC-F4.57 | The button is at the top with any lists, and in the empty state; full width and 44px on phone; hidden while the tour or the Collection guide runs, back after |
| AC-F4.45 to AC-F4.48 | Opens empty; blank text keeps Continue off and Enter does nothing; "hello" → the message and `aria-invalid`, cleared by typing; a message with the link and a full stop → the flow |
| AC-F4.49, AC-F4.50 | Upload: "Reading the QR…" and the button off; a photo with no QR; a payment QR → "That QR code isn't a Hati add-me link."; the same file again after a failure; a 25 MB file |
| AC-F4.51, AC-F4.52 | B's add-me QR from a phone screenshot → "Add Ben as a friend?" → Send → back on Friends with Ben under Sent requests and the status line; the own link → Close only; already friends → Close only; requested; asked_you → Accept; a reset link → dead |
| AC-F4.53, AC-F4.54 | An invite link pasted → Friends closes and "Checking the invite link…" opens; its QR the same; a text with both → the add-me flow |
| AC-F4.55, AC-F4.61 to AC-F4.66 | With no name: Add friend shows the step; opening B's link → "Set your name first" → Open Profile opens Profile; B had asked first → Accept works; People you may know has the note and no buttons; remove the name on another tab, then Add friend on a stale page → the step |
| AC-F4.58, AC-F4.59 | Focus on the title on a phone and on the field on a desktop; Escape and Cancel return focus to Add friend; VoiceOver reads each message |

### 14.9 Tasks (in order)

1. **Lib:**
   - `tokenAfterParam` in `joinLink.ts`, with `inviteTokenFrom` calling it;
   - `addFriendInputFrom` in `friendLink.ts`;
   - `ADD_FRIEND_MESSAGES`;
   - their tests.
   - Verify: `joinLink.test.ts` passes unchanged.
2. **API:** `named` and `NO_NAME` in `api/friends.ts`; `link` uses them; the two checks in
   `request`; the `friendsApi.test.ts` cases.
3. **Extract:** `PasteLinkDialog`, and slim `JoinSessionDialog` to the wrapper.
   - Verify: `JoinSessionDialog.test.ts` passes unchanged.
4. **UI:** `NameFirstStep` and `AddFriendDialog`, with `AddFriendDialog.test.ts`.
5. **Flow:** `AddMeFlow`'s `from`, `no_name` stage, `openProfile`, and the two pure helpers, with
   `AddMeFlow.test.ts`.
6. **Friends page:**
   - `FriendsDialog`'s button, siblings, `canAdd`, `onInvite`, reload and focus;
   - `FriendsOnHati`'s `announce`, the no-name note and the `no_name` answer;
   - the phone CSS.
7. **App:** `canAdd` and `onInvite` on `FriendsDialog`; `openProfile` in `closeAddMe`.
8. **Final checks:**
   - `npm run lint`, `npx tsc -b`, `npm test` and `npm run build`, with real results;
   - the three tour tests;
   - then the local URL (port 3000) and the branch for the owner's check.

### 14.10 Risks and effort

| Risk | Guard |
|---|---|
| **Extracting `PasteLinkDialog` changes New Collection.** | Its markup test passes unchanged; the tester opens New Collection once |
| **A stale page lets a no-name account send.** | The server refuses (`no_name`), and the client shows the step on that answer |
| **Two dialogs over Friends (paste, then the flow) mishandle Escape or focus.** | They are siblings, never nested; only one is mounted at a time; focus goes back to Add friend explicitly |
| **A bare invite token pasted into Add friend reads as an add-me token.** | Accepted (A20); it ends on "This link doesn't work any more"; full invite links are recognised |

Size: **small to medium**. No schema, no route, and one small server change; most of the work is the
extraction and the Friends page wiring.

### 14.11 Release impact

Still part of **0.14.0** (MINOR). The devops-engineer applies it at the uat ship; `package.json`
isn't touched here.

### 14.12 Decisions for the user

None. Owner answers 4 and 5 settle both parts. Assumptions S26 to S31 are in the report.
