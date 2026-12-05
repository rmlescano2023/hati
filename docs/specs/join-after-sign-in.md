# Join after sign-in: keep the invite link until its flow ends, and show it at once

Bug fix. Branch `fix-join-after-sign-in`, from `origin/main` at 82c93ed. Expected bump: **PATCH**
(section 12).

## 1. Summary

A member opened an invite link from a uat SOA while signed out and signed in with Google. Hati
loaded with no "Checking the invite link…" and no card. The second tap worked. AC-5.2 in
`docs/specs/joined-sessions-requirements.md` requires the first try to work.

Two changes, both decided by the owner on 2026-12-06:

1. **The link is kept until its flow ends.** `src/App.tsx` removes the stashed link (`clearJoin`)
   when the flow *starts*. Anything that ends the page before the flow ends loses the link for
   good: a reload, a backgrounded phone browser dropping the page, a closed tab or an App remount.
   The removal moves to `closeJoin`, which every outcome goes through. An interrupted flow then
   comes back on the next load within the existing hour. AC-5.3 is amended.
2. **"Checking the invite link…" shows at once.** Today the flow waits for the sessions and the
   profile, then checks the link, so a member looks at a plain Home screen for about 5 s with no
   sign of the invite. Now the flow mounts as soon as the signed-in app appears. Its check runs
   alongside the first load, and the outcome waits behind "Checking…" until the sessions and the
   profile are in. BR-G1 is amended.

Owner addition, 2026-12-06 (after the build check): with an invite waiting, the sign-in screen's
subtitle drops "Sign in to reach your sessions from any device." (`SignedOutScreen.tsx`), because
the invited line below it says the same. AC-5.1 is amended to match. Without an invite nothing
changes.

Both amendments are written into `docs/specs/joined-sessions-requirements.md` itself (section 13).

### 1.1 What the cause checks showed

The bug could not be reproduced, and the first diagnosis is **not confirmed**:

- **The first diagnosis.** Clerk's post-sign-in reload kills a flow that has already started,
  after the stash was cleared.
- **Run 1** (localhost, Incognito, returning account, email code as a second factor). The
  instrumentation logged one `beforeunload` at `/#/factor-two` and **no** removal of the stash
  before it. The stash was gone after landing, so it was removed in the landed page, where the flow
  started normally. The flow does not start before Clerk's reload. This contradicts the first
  diagnosis. It matches the loaded clerk-js, whose `setActive` checks whether the page is unloading
  before it shows the signed-in state.
- **Run 2** (same setup, with the Network panel). It worked: one document load after sign-in, the
  `invites` preview (about 2.6 s, sent twice by StrictMode in development), and the join dialog
  **about 5 s after landing** on a plain Home screen.
- **Run 3** (iPhone, uat, Messenger's PDF preview, opened in Chrome, Google sign-in). "Checking…"
  appeared within 5 s, and it worked.
- **Run 4** (iPhone Safari, Private tab, uat, Google sign-in, an account other than the organizer's).
  "Checking the invite link…" appeared immediately, and it worked.

The recipient is also on iPhone, most likely on Safari, or on Messenger's "Leave Messenger?" route
to the default browser. Every route she could have taken worked in testing, so her case is treated
as **unreproduced**. The likeliest explanations are (a) and (b), and the decided changes cover both:

- **(a) The page was interrupted after the flow started**, for example by the phone backgrounding
  or reloading it. Today the link is already gone by then. Change 1 fixes that.
- **(b) She saw nothing during the blank wait** and moved on or closed it. Change 2 makes the invite
  visible at once, and change 1 brings it back if she leaves.
- **(c) An in-app browser that hands sign-in to another browser** would lose the stash, and neither
  change could fix that. It doesn't fit an iPhone that leaves Messenger for the default browser
  before loading the page, as runs 3 and 4 did, so it is noted, not pursued.

The old "Sign up" finding still stands. Clerk's hosted sign-up page returns to the origin's root
with a fresh load and the stash intact, so a new account follows the same path as a reload.

## 2. Layers touched

| Layer | File | Change |
|---|---|---|
| Pure logic | `src/lib/joinLink.ts` | `clearJoin(storage, raw)` removes the stash only while it holds `raw`. |
| Pure logic | `src/lib/joinedSessions.ts` | New `joinFlowStarts`. `joinFlowReady` narrowed to the data the outcome needs. |
| Client state | `src/App.tsx` | `join.stashed`. Start without waiting for the load. Clear in `closeJoin`. One keyed `joinFlow` element, rendered in both the loading return and the main return. Hidden after a failed first load. |
| UI | `src/components/join/JoinFlow.tsx` | New `ready` prop, latched. The outcome waits behind "Checking…" until ready. |
| Tests | `src/lib/joinLink.test.ts`, `src/lib/joinedSessions.test.ts`, new `src/components/join/JoinFlow.test.ts` | Section 8. |
| Docs | `docs/specs/joined-sessions-requirements.md` | AC-5.3 and BR-G1 amended (already done on this branch). |

Unchanged: types, schema, API, `main.tsx`, `SignedOutScreen.tsx`, `JoinSessionDialog.tsx` and
`JoinPick.tsx`, as well as `joinOffered` and the welcome, What's new, offer and "Already settled?"
conditions.

## 3. Data model

None.

## 4. API contract

None. The preview (`POST /api/invites`, `kind: 'preview'`) only reads, and needs no user row. The
row is made by the first load's `ensureUser`, and joining is only possible after that load
(section 5.4).

## 5. Business logic

### 5.1 `src/lib/joinLink.ts`

Replace `clearJoin` with:

```ts
/**
 * Removes the stash, but only while it still holds `raw`: a link opened in another tab since has
 * replaced it, and is that tab's to use up. Its age doesn't matter, so an expired copy goes too.
 */
export function clearJoin(storage: JoinStorage | null, raw: string): void {
  try {
    const text = storage?.getItem(JOIN_STASH_KEY);
    if (!text) return;
    const stash: unknown = JSON.parse(text);
    if (typeof stash === 'object' && stash !== null && (stash as { raw?: unknown }).raw === raw) {
      storage?.removeItem(JOIN_STASH_KEY);
    }
  } catch {
    // Nothing to clear if the storage can't be reached or the stash can't be read.
  }
}
```

An unreadable stash is left alone. `peekJoin` already treats it as none.

### 5.2 `src/lib/joinedSessions.ts`

Replace `joinFlowReady` and its comment with two functions:

```ts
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
```

`joinOffered`'s comment ("stricter than `joinFlowReady`, which lets a failed profile through") stays
true.

### 5.3 `src/App.tsx`

1. **State type** (around line 225). Add after `started`:
   ```ts
   /** From the stash, so ending the flow uses the stash up. The paste dialog's flow never touches it. */
   stashed: boolean;
   ```
   Change `started`'s doc comment to "once its flow is on screen".
2. **Initialiser:** it returns `{ raw, started: false, stashed: true }`. Its comment now says: a
   pure read, so StrictMode's second run is harmless. The stash is cleared when the flow ends, not
   when it starts, so a reload, a sign-in redirect or a closed tab before then brings the flow back
   within the hour (AC-5.3 as amended).
3. **Start effect** (around line 390). Its comment becomes "The join flow starts as soon as the
   signed-in app is up and nothing else is open. Its outcome waits for the first load inside
   `JoinFlow` (BR-G1)." Then:
   ```ts
   useEffect(() => {
     if (join === null || join.started) return;
     if (joinFlowStarts({ pending: true, phase, practice: screen.kind === 'practice' })) {
       setJoin({ ...join, started: true });
     }
   }, [join, phase, screen.kind]);
   ```
   The import changes from `joinFlowReady` to `joinFlowStarts, joinFlowReady`. There is no
   `clearJoin` here any more.
4. **`closeJoin`** (around line 411). First line of the body:
   ```ts
   // The flow has ended, whatever it came to, so the link is used up (AC-5.3).
   if (join?.stashed) clearJoin(browserStorage(), join.raw);
   ```
5. **Paste path** (`JoinSessionDialog`'s `onInvite`):
   `setJoin({ raw: token, started: true, stashed: false, returnTo: joinPaste.returnTo })`.
6. **One flow element for both returns.** Just before the `// Nothing can be shown until the first
   load lands` block (around line 896), define:
   ```ts
   // The invite's flow is drawn over "Loading your sessions…" too, so "Checking…" shows as soon as
   // the app is up (BR-G1). It's one keyed element in `<main>` in both returns, so React keeps the
   // same flow when the load lands, and the link isn't checked twice. A failed first load puts the
   // flow aside until a load succeeds, because the modal would cover the banner's "Try again".
   const joinFlow =
     join?.started && !(sync.status === 'error' && !sync.loaded) ? (
       <JoinFlow
         key="join-flow"
         raw={join.raw}
         ready={joinFlowReady({ loaded: sync.loaded, profileStatus: profile.status })}
         onClose={closeJoin}
       />
     ) : null;
   ```
   - In the loading return, add `{joinFlow}` after the `Loading your sessions…` `<div>`, inside
     `PageShell`.
   - In the main return, replace `{join?.started && <JoinFlow raw={join.raw} onClose={closeJoin} />}`
     with `{joinFlow}`, in the same place.

   **Why this works.** Both returns render `PageShell`, which always puts `children` in the same
   `<main>`. React matches a keyed child by key among its siblings, so when the load lands the flow
   keeps its state and its request in flight. Without the key, its index would change and the flow
   would remount: the link would be checked a second time and "Checking…" would flash. Don't wrap
   either return in a fragment instead. It would re-indent the whole main return for no gain.

### 5.4 `src/components/join/JoinFlow.tsx`

1. **Props:** add
   ```ts
   /** The sessions and the profile have loaded, so what the link came to can be shown. */
   ready: boolean;
   ```
2. **Latch**, after the existing state:
   ```ts
   // The link is checked from the moment the app is up, but what it came to waits for the sessions
   // and the profile (BR-G1). Latched, so a later profile reload can't put "Checking…" back over a
   // dialog being answered.
   const [shown, setShown] = useState(ready);
   if (ready && !shown) setShown(true);
   ```
3. **Gate:** the first branch becomes `if (stage === 'checking' || !shown) {` and still returns the
   same `simple('checking', …)` dialog, so it stays mounted (same key) when either reason ends. Its
   Cancel is `stay`, as today.
4. Nothing else changes. The preview request is still sent from the mount effect, which now runs as
   soon as the app is up. "Try again", a late answer after Cancel (`closed`) and every outcome work
   as they do today. Every outcome, Join included, is now reachable only once `shown` is true, which
   means after the first load. So `addJoinedSession` and `navigate` never run against an unloaded
   store.

### 5.5 Decision: send the check early, not just draw "Checking…" early

**Recommended: early.** The check is sent as soon as the flow mounts, alongside the first load.

- It costs nothing. `JoinFlow` already sends the check on mount, so mounting it early sends it early.
  Holding the check back would need new code to delay a request that has no reason to wait.
- The wait goes from the load *plus* the check (about 5 s in run 2) to the longer of the two (about
  2.6 s).
- The check only needs the Clerk token: it reads, needs no user row, and answers the same before or
  after the load.
- **Cost:** a check that turns out unneeded when the member cancels during loading. That's one small
  read.

### 5.6 Rules this keeps

- **BR-G1 and BR-G2: everything else still waits.** `joinActive` is `join !== null`, which is true
  from App's first render, because `join` comes synchronously from the stash. So the welcome (the
  `firstLogin && !joinActive` effect), What's new (`whatsNewOpen`), guide offers (`promptShowing`)
  and "Already settled?" (`canAsk`) all wait. That holds during the early "Checking…", while it's put
  aside after a failed load, and after a resume. It holds for a new account too. `useOnboarding`
  writes nothing on mount, and `phase` stays `'off'` until `closeJoin` sets `join` to null. Cancel
  during the early "Checking…" ends the flow, clears the stash, and lets the welcome or What's new
  open once their own reads arrive.
- **The tour's `phase`.** It's `'off'` whenever a stashed link is waiting: the welcome is held, and
  nothing else can start the tour behind a modal. `joinFlowStarts` keeps the guard anyway.
- **Practice.** A practice id never reaches an address (BR-BH18), so the app never opens into one,
  and a modal can't be left to start one. `joinFlowStarts` keeps the guard.
- **`settling` and deep paths.** A deep path (`/collection/…`, `/history/…`, `/session/…`) keeps its
  path through `main.tsx` and sign-in. While the first load is in flight, the loading return shows,
  with "Checking…" over it. `settling` resolves during the render in which `sync.loaded` turns true.
  That's the same render in which `ready` turns true, so the screen is already fixed before any
  outcome can show. Landing calls `navigate`, which sets `settling` false as today. Cancel leaves the
  user on the deep path's screen. After a failed first load on a deep path (`waiting`, the banner),
  the flow is put aside, as everywhere else.
- **`joinOffered`** is unchanged. "New Collection" needs the load, the profile and `!joinOpen`, so it
  can't overlap a stashed flow.
- **One flow per page load.** The guard `join.started` stays. A reload or remount starts a fresh App
  with `started: false`, which is the intended resume.
- **The paste and QR path** (`stashed: false`) neither reads nor clears the stash, and starts
  `started: true` after the load, as today. It gets `ready` true at once.
- **A different stashed link is never wiped** (`clearJoin` matches `raw`). If tab 1 runs link X and
  link Y is opened in tab 2, tab 1 ending X leaves Y alone. Opening Y in the same tab is a page load
  that replaces X: the newer link wins.
- **BR-J5.** Nothing joins without the Join tap. A Join whose request landed before the page died
  resumes as "You're already tracking this session", with Open.
- **One hour.** Unchanged (`peekJoin`). An expired stash is never shown, and stays until a link
  overwrites it or its own flow ends.

## 6. UI

No new screen, text or style. "Checking the invite link…" is the existing `ModalDialog`, now also
drawn over "Loading your sessions…", the same way at phone and desktop width. Desktop layout is
unchanged.

## 7. Onboarding tour impact

None. No `data-tour` target, step or guide changes. The tour can't run while a stashed link is
waiting (5.6). `steps.test.ts`, `targets.test.ts` and `guides/guides.test.ts` run in `npm test`.

## 8. Test plan

### 8.1 Vitest (static, existing style)

`src/lib/joinLink.test.ts`, in `describe('the stash')`:
- *"is removed by clearJoin"* becomes `clearJoin(storage, 'tok')`.
- **New** *"keeps a different link's stash"*: stash `'other'`, then `clearJoin(storage, 'tok')`.
  `peekJoin` still gives `'other'`.
- **New** *"removes this link's stash after the hour too"*: stash `'tok'` at T0, then `clearJoin`.
  The key is gone.
- **New** *"leaves an unreadable stash alone"*: write `'not json'`, then `clearJoin`. The key is
  still there.
- *"never throws…"*: the `clearJoin` calls gain `'tok'`.

`src/lib/joinedSessions.test.ts`:
- **Replace** `describe('joinFlowReady')`. *"is true once the sessions and the profile have loaded,
  even with a failed profile"*, and *"waits for the sessions and the profile"* (`loaded: false`,
  `profileStatus: 'loading'`).
- **New** `describe('joinFlowStarts')`. *"starts without waiting for the load"*: `{ pending: true,
  phase: 'off', practice: false }` is true. *"not with nothing waiting, over the welcome or tour, or
  in a practice"*: `pending: false`, `phase: 'intro'`, `'running'`, `'done'`, and `practice: true`
  are each false.

New `describe('App.tsx and the join flow')` in `src/lib/joinLink.test.ts`, reading `../App.tsx`
with `readFileSync` as the `main.tsx` test does:
- **The start neither clears nor waits:** the source between `if (join === null || join.started)
  return;` and `const closeJoin = (` contains neither `clearJoin(` nor `sync.loaded`.
- **Only the end clears:** `clearJoin(` occurs once, between `const closeJoin = (` and
  `const focusAfterJoin`.
- **Only a stashed flow clears:** `stashed: true` and `stashed: false` occur once each.
- **One flow in both returns:** `<JoinFlow` occurs once, with `key="join-flow"`. `{joinFlow}` occurs
  twice, and the first occurrence comes after `Loading your sessions…` and before the main
  `return (`. That's the last `return (` in the file.

New `src/components/join/JoinFlow.test.ts`, reading `JoinFlow.tsx` like `JoinPick.test.ts` reads its
sources:
- **The outcome waits behind Checking:** contains `stage === 'checking' || !shown`, and
  `if (ready && !shown) setShown(true)`.

Each new App and JoinFlow check fails on today's code.

### 8.2 Acceptance criteria to checks

| AC / rule | Vitest | ui-ux-tester |
|---|---|---|
| AC-5.2, returning account (email) | App checks | M1 |
| AC-5.2, new account (hosted sign-up) | App checks | M2 |
| AC-5.2, Google | — | M3 (owner) |
| BR-G1 amended: "Checking…" at once | `joinFlowStarts`, App checks | M4 |
| BR-G1 amended: the outcome waits for the load | `joinFlowReady`, JoinFlow check | M4 |
| BR-G1 amended: a failed first load puts the flow aside | — | M11 |
| Cancel during the early check | — | M5 |
| BR-G1/G2: new account, welcome after the flow | — | M2, M6 |
| AC-5.3 amended: refresh during the early check and the dialog | App checks | M6, M7 |
| AC-5.3 amended: ended flows don't come back | `clearJoin` tests | M5, M8 |
| Deep path | — | M9 |
| One hour | existing `peekJoin` test | M10 |
| BR-J5 | — | M6, M7 |
| Paste and QR unaffected, and a different stash survives | `clearJoin` test, App checks | M12 |
| No second check when the load lands (keyed element) | App checks | M4 |

### 8.3 Checks for the ui-ux-tester

**Setup.** `npm run dev:full`, port 3000. Neon `main` holds real data, so follow
`docs/specs/joined-sessions.md` 8.2: reuse test accounts A (organizer) and B (joiner), make at most
one new account (`…+clerk_test@example.com`, code 424242), and never touch a real user's session.

- A finishes one "Test – join after sign-in" session with at least five unclaimed members, and
  copies its link from Share with members.
- Do the signed-out side in Incognito or on `http://127.0.0.1:3000`, so the owner's session stays
  signed in.
- Report every account and session you create. Delete only your session, by exact id.
- **Throttling:** DevTools Network "Slow 3G" from just before the sign-in button, so the load
  takes several seconds.
- **Expected in development:** StrictMode sends the check twice per mount. Count checks per mount:
  more than two means the flow remounted.

Desktop and 390 px wide for M1, M4 and M5. Desktop alone is enough for the rest.

- **M1, returning account, email.** Signed out, open A's link, sign in as B: "Checking the invite
  link…", then the join dialog. Join: the card is in Collection.
- **M2, new account, hosted sign-up.** Signed out, open the link, Sign up on Clerk's page with the
  email code. Back in Hati: "Checking…" at once, then the dialog. Join, and only then "Welcome to
  Hati!" and the tour from Home (BR-G2).
- **M3, Google (owner).** As M1 with "Continue with Google", returning and, if possible, new. Also
  on a phone, from the SOA PDF opened in Messenger.
- **M4, "Checking…" at once, throttled.** As M1, throttled. "Checking the invite link…" is on screen
  within about 1 s of the signed-in app appearing, over "Loading your sessions…". The dialog follows
  once the load lands. The Network panel shows the `invites` check starting before `/api/sessions`
  returns. It's not sent again when the loading screen gives way (two at most in development).
- **M5, Cancel during the early check.** Throttled. Cancel while "Loading your sessions…" is behind
  it: the dialog closes, `hati:join` is gone, the app finishes loading normally, and a refresh shows
  no dialog. For a returning account with What's new due, What's new opens after the load.
- **M6, new account, refresh during the early check.** Before Join in M2, or with another new
  account, throttled: refresh while "Checking…" is over the loading screen. "Checking…" comes back,
  then the dialog. No welcome until the flow ends, and nothing joined.
- **M7, refresh with the dialog up.** The pick dialog shows, refresh: "Checking…", then the dialog
  again. Nothing joined.
- **M8, dead link.** Signed out, open `/?join=AAAAAAAAAAAAAAAAAAAAAA`, sign in: "Checking…", then
  "This link doesn't work any more". OK, then refresh: no dialog. Again with Escape.
- **M9, deep path.** Signed out, open `/history?join=<A's token>` (and once
  `/session/<an id B can't see>?join=<token>`), sign in. "Checking…" over the loading screen. After
  the load, the screen is the one the path names, or what it settles to ("Session not found" or
  the like), behind the dialog. Join lands on Collection with the card. Cancel instead stays on that
  screen. Back and Forward behave as in `docs/specs/browser-history.md`.
- **M10, more than an hour.** Signed out, open the link, set `hati:join`'s `at` to 61 minutes ago in
  DevTools, and sign in: no dialog.
- **M11, failed first load.** Signed out, open the link, and in DevTools block `/api/sessions`
  (Network request blocking) before signing in. "Checking…" shows, then gives way to the load-error
  banner. Unblock and tap "Try again": "Checking…", then the dialog.
- **M12, paste unaffected, another stash kept.** Tab 1 signed in as B on Collection. In tab 2, open
  the dead link from M8 and leave its dialog up. In tab 1, "Join a session", paste A's link, and
  Cancel: `hati:join` still holds tab 2's token. Paste again and go on: it works as before. Tab 2's
  stash goes only at tab 2's OK.

## 9. Documentation impact

For the documentation-engineer, after this ships:

- **`Documentation/System Architecture.md`, Joining:**
  - The stash lasts until the join flow ends.
  - An interrupted flow comes back on the next load within the hour.
  - "Checking…" shows as soon as the signed-in app appears, and the check runs alongside the
    first load.
- **`docs/specs/joined-sessions.md` 6.2** (the start effect and the paragraph above it): a one-line
  pointer saying this spec supersedes it.
- **Release notes for 0.13.2:** an invite link opened while signed out shows "Checking the invite
  link…" straight after sign-in, and survives a reload until it's answered.

## 10. Tasks

1. `src/lib/joinLink.ts`: `clearJoin(storage, raw)` (5.1). Update the `clearJoin` tests and add the
   three new ones.
2. `src/lib/joinedSessions.ts`: `joinFlowStarts`, and the narrowed `joinFlowReady` (5.2), with their
   tests.
3. Add the App and JoinFlow static checks (8.1) and watch them fail.
4. `src/components/join/JoinFlow.tsx`: the `ready` prop, the latch and the gate (5.4).
5. `src/App.tsx`: `stashed`, the initialiser, the start effect, `closeJoin`, the paste path, and the
   `joinFlow` element in both returns (5.3). Every test passes.
6. `npm run lint`, `npx tsc -b`, `npm test`, `npm run build`, with real results.
7. On `dev:full`, run M1, M4, M5 and M8 before handing over, and report any test data.

## 11. Risks and effort

**Size: small**, about 45 lines of code and 70 of tests.

| Risk | Guard |
|---|---|
| The flow remounts when the load lands: two checks and a flash. | The keyed element in `<main>` in both returns (5.3), a static check, and M4's request count. |
| The modal covers the load-error banner's "Try again". | The flow is put aside after a failed first load (5.3), and M11. |
| A profile reload puts "Checking…" back over an open dialog. | `shown` is latched (5.4). |
| An outcome acts before the store has loaded. | Every outcome waits for `shown`, which needs `sync.loaded` (5.4). |
| An unfinished flow comes back for up to an hour, including for the next account on a shared browser. | The owner accepted it (decision 2). It needs the Join tap (BR-J5). |
| With an email link opened in a new tab, both tabs may show the dialog. | The second Join gets "You're already tracking this session". |
| The original case was never reproduced, so its cause isn't certain. | Every route the recipient could have taken worked (1.1). The changes cover the likeliest causes, an interruption and an unnoticed wait. M3 repeats the phone route from Messenger. |

## 12. Release impact

**PATCH**, 0.13.1 to 0.13.2. Both changes fix the existing invite flow so it works on the first try
and shows the existing "Checking…" state when it should. The timing change adds no capability, no
screen and no text, so it isn't a feature.

## 13. Decisions for the user

Settled by the owner and written in: the clear-at-end fix, "Checking…" at once, and PATCH. The
AC-5.3 and BR-G1 amendments are in `docs/specs/joined-sessions-requirements.md` itself. Each is
marked "Amended 2026-12-06" with its old wording kept below it.

Recommendation made in this spec: send the check early (5.5).

Genuinely open, and it doesn't block approval:

1. **Hosted sign-up and deep paths (out of scope, found earlier).** Clerk's hosted sign-up gets no
   `redirect_url`, so a sign-up started from a deep path returns to `/` (BR-BH26). Join links are
   unaffected. Is a follow-up wanted?
