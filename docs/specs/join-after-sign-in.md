# Join after sign-in: keep the invite link until its flow ends

Bug fix. Branch `fix-join-after-sign-in`, from `origin/main` at 82c93ed. Expected bump: **PATCH**.

## 1. Summary

A member who opens an invite link (`/?join=<token>`, or the SOA's QR) while signed out, then signs
in or creates an account, lands in Hati with no "Checking the invite link…", no join dialog and no
Collection card. Opening the link again once signed in works. AC-5.2 in
`docs/specs/joined-sessions-requirements.md` requires the first try to work, for returning and new
accounts.

`src/App.tsx` removes the stashed link (`clearJoin`) the moment the flow **starts**. Anything that
ends the page between that moment and the flow's end (Clerk's post-sign-in redirect, a reload, a
closed tab, an App remount) loses the link for good. The fix moves the removal to the flow's **end**,
in `closeJoin`, which every outcome already goes through. An interrupted flow then resumes on the
next load, within the existing one-hour window.

Owner decisions (2026-12-06, final): the join flow still goes before the welcome, tour and What's
new (BR-G1, BR-G2). The stash is cleared only when the flow really ends. AC-5.3 is amended (done in
`docs/specs/joined-sessions-requirements.md`, see 13). PATCH.

### 1.1 Cause: likely, not confirmed by a sign-in

I couldn't complete a sign-in under the rules this work runs under. The only ways to get a test
account were Clerk's hosted sign-up page on `accounts.dev` or Google, both third-party hosts.
What I did confirm on `npm run dev:full`, in Chrome on `127.0.0.1:3000`, a separate origin so the
owner's signed-in `localhost` session was untouched:

- Signed out, `/?join=<token>` stashes `hati:join` and strips `?join` before Clerk renders. The
  invited line shows.
- ClerkProvider has no `routerPush` or `routerReplace`, so Clerk leaves the app after sign-in with a
  full browser navigation. From `/#/factor-one` to `/` that is a page **load**, not a hash change.
  Clerk's documented default for `fallbackRedirectUrl` is `/`, so this load happened before PR #202
  too. PR #202 only changed where it goes.
- The loaded clerk-js `setActive` checks whether the page is unloading after it navigates. That
  suggests Clerk may hold back the signed-in state when the redirect unloads the page. If so, App
  never mounts before the reload, and the link should survive. Whether App mounts first, and whether
  `/api/sessions` and `/api/user` answer before the old page dies, is a race this code reading
  can't settle.
- **"Sign up" leaves the app** for Clerk's hosted page (`viable-alpaca-8498.accounts.dev/sign-up`),
  with no `redirect_url`. After sign-up it returns to the origin's root (`afterSignUpUrl` is the
  dev-browser origin, so the same origin). That return is a fresh page load with the stash intact,
  and doesn't go through the in-page redirect at all. **The diagnosed mechanism doesn't explain a
  new account made on the hosted page.** It does explain one made through "Continue with Google"
  on the sign-in screen, which completes in the app.

By elimination the symptom (no flow after sign-in, the link works when opened again) means the
stash was gone when the final App mounted. The only code that removes it is the start-time
`clearJoin`, so an App that started the flow and then died before it ended is the only in-code
explanation. The fix covers every way that can happen (reload, redirect, remount, closed tab).
What it can't cover is a stash that never reached this origin or browser. **Gate:** task T0 below
confirms the cause before the change goes in. If T0 shows the stash still present after landing
with no dialog, or the hosted sign-up path still fails after the fix, stop and report back.

## 2. Layers touched

| Layer | File | Change |
|---|---|---|
| Client logic | `src/lib/joinLink.ts` | `clearJoin(storage, raw)` removes the stash only while it holds `raw`. |
| Client state | `src/App.tsx` | `join` state gains `stashed`. The start effect stops clearing. `closeJoin` clears a stashed flow's link. Comments updated. |
| Tests | `src/lib/joinLink.test.ts` | `clearJoin` cases, and static checks on `App.tsx` (section 8). |
| Docs | `docs/specs/joined-sessions-requirements.md` | AC-5.3 amended (already done in this branch). |

Nothing else changes: types, schema and API stay as they are, `JoinFlow.tsx` and its outcomes,
`JoinSessionDialog.tsx`, `main.tsx` and `SignedOutScreen.tsx` too.
`JoinFlow` needs no change because every exit already calls `onClose` (= `closeJoin`): Cancel on
"Checking…", Close and Try again on "Couldn't check", OK on dead and paid, Close or Open on own
and already, OK on everyone joined, Cancel and Escape on the pick (`ModalDialog`'s `onCancel`), and
`joined`.

## 3. Data model

None.

## 4. API contract

None.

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

An unreadable stash is left alone. `peekJoin` already treats it as none, and the next link
overwrites it.

### 5.2 `src/App.tsx`

1. **State type** (around line 225). Add, after `started`:
   ```ts
   /** From the stash, so ending the flow uses the stash up. The paste dialog's flow never touches it. */
   stashed: boolean;
   ```
2. **Initialiser** returns `{ raw, started: false, stashed: true }`. Replace its comment with this
   one: a pure read, so StrictMode's second run is harmless. The stash is cleared when the flow
   ends, not when it starts, so a reload, a sign-in redirect or a closed tab before then brings the
   flow back within the hour (AC-5.3 as amended).
3. **Start effect** (around line 391). Delete `clearJoin(browserStorage());`. Leave
   `setJoin({ ...join, started: true })` and the guards as they are.
4. **`closeJoin`** (around line 411). First line of the body:
   ```ts
   // The flow has ended, whatever it came to, so the link is used up (AC-5.3).
   if (join?.stashed) clearJoin(browserStorage(), join.raw);
   ```
   It runs before `setJoin(null)` and before the `to === null` return, so it covers both staying
   and landing. `join` is read from the current render, which is the one `JoinFlow` was given
   `onClose` from.
5. **Paste path** (`JoinSessionDialog` `onInvite`, around line 1041):
   `setJoin({ raw: token, started: true, stashed: false, returnTo: joinPaste.returnTo })`.

### 5.3 Rules this keeps

- **One flow per page load.** `join.started` still means "its dialog is up in this page load". The
  guard `if (join === null || join.started) return` stops a second start within a mount. A reload
  or remount starts a fresh App with `started: false`, which runs the flow once more. That is the
  intended resume, not a double start. Under StrictMode the effect's second run repeats the same
  `setJoin`, which is harmless, as today.
- **The paste/QR path** (`stashed: false`) neither reads nor clears the stash, so it can't wipe a
  link stashed by another tab. "New Collection" isn't offered while a stashed flow is pending in
  this tab (`joinOffered` requires `!joinOpen`), so the two can't overlap in one tab.
- **A different stashed link** is never wiped. Tab 1 runs link X. The user opens link Y in tab 2,
  which overwrites the stash. Tab 1's X ends: the stash holds Y, not X, so it stays. Tab 2 already
  holds Y in memory, and keeps it in the stash for its own reload. Opening Y in the *same* tab
  means a page load, which replaces X with Y: the user chose the newer link.
- **BR-G1 and BR-G2 after a resume.** `joinActive` is true from App's first render, because `join`
  is initialised synchronously from the stash. So everything that waits on it waits from the first
  render: the welcome (the `firstLogin && !joinActive` effect), What's new (`whatsNewOpen`), guide
  offers (`promptShowing`) and "Already settled?" (`canAsk`). That holds for a brand-new account
  too. `useOnboarding` writes nothing on mount, so an App that died mid-flow has used nothing up,
  and `firstLogin` is still true after the reload. The welcome opens when `closeJoin` sets
  `join` to null, as today.
- **BR-J5.** A resume shows "Checking…" and then the dialog again. Nothing joins without the Join
  tap. If a Join tap's request landed but the page died before the reply, the resume's check
  answers `already`: "You're already tracking this session", with Open.
- **One hour.** Unchanged: `peekJoin` ignores a stash 60 minutes old or more. An expired one stays in
  storage until the next link overwrites it or a matching flow ends, and it's never shown.

## 6. UI

No visual change, at phone or desktop width. The only behaviour change is that the join flow comes
back after a reload or redirect until it has ended.

## 7. Onboarding tour impact

None. No `data-tour` target, step or guide changes. The welcome, tour and What's new keep waiting
on `joinActive` (5.3). Run `steps.test.ts`, `targets.test.ts` and `guides/guides.test.ts` as part
of `npm test`.

## 8. Test plan

### 8.1 Vitest (static, existing style)

In `src/lib/joinLink.test.ts`, inside `describe('the stash')`:

- *"is removed by clearJoin"* becomes `clearJoin(storage, 'tok')`, then `peekJoin` is null.
- **New:** *"keeps a different link's stash"*: stash `'other'`, `clearJoin(storage, 'tok')`, and
  `peekJoin` still returns `'other'`.
- **New:** *"removes this link's stash after the hour too"*: stash `'tok'` at T0, then
  `clearJoin(storage, 'tok')` with no clock involved. The key is gone (`storage.data.has` is
  false).
- **New:** *"leaves an unreadable stash alone"*: `setItem(JOIN_STASH_KEY, 'not json')`, then
  `clearJoin(storage, 'tok')`, and the key is still there.
- *"never throws…"*: the two `clearJoin` calls gain a raw (`clearJoin(throwingStorage, 'tok')`,
  `clearJoin(null, 'tok')`).

New `describe('App.tsx and the stash')`, reading `../App.tsx` with `readFileSync`, as the
`main.tsx` test does:

- **The start doesn't clear:** the source between `if (join === null || join.started) return;` and
  `const closeJoin = (` doesn't contain `clearJoin(`.
- **Only the end clears:** `clearJoin(` occurs exactly once in `App.tsx`, between
  `const closeJoin = (` and `const focusAfterJoin`.
- **Only a stashed flow clears:** `stashed: true` occurs once, in the initialiser, and
  `stashed: false` occurs once, in the paste path's `setJoin`.

Each of these fails on today's code: the first two because of the start-time call, the third
because the field doesn't exist yet.

### 8.2 Acceptance criteria to checks

| AC / rule | Vitest | ui-ux-tester |
|---|---|---|
| AC-5.2, returning account (email and password) | 8.1 App checks | M1 |
| AC-5.2, new account (hosted sign-up with an email code) | — | M2 |
| AC-5.2, Google (returning, and new if the owner can) | — | M3 (owner) |
| AC-5.3 amended: refresh while "Checking…" or the dialog is up | 8.1 App checks | M4, M5 |
| AC-5.3 amended: ended flows don't come back | `clearJoin` tests | M6, M7 |
| One hour | existing `peekJoin` test | M8 |
| BR-G1, BR-G2 after a resume (new account) | — | M2, M5 |
| BR-J5: nothing joins on its own | — | M4, M5 |
| A different stashed link survives | `clearJoin` test | — |
| Paste/QR path unaffected | 8.1 `stashed: false` | M9 |

### 8.3 Checks for the ui-ux-tester

**Setup.** `npm run dev:full` on port 3000. Neon `main` holds real data, so follow
`docs/specs/joined-sessions.md` 8.2: reuse test accounts A (organizer) and B (joiner), make at most
one new account (`…+clerk_test@example.com`, code 424242), and never touch a real user's session.
A has one finished "Test – join after sign-in" session with at least four unclaimed members (M1,
M2, M5 and M9 each claim one), and its invite link from Share with members. Do the signed-out side in a separate origin or profile
(`http://127.0.0.1:3000`, or an Incognito window), so the owner's session stays signed in. Report
every account and session you create, and delete only the session you created, by exact id.

**Instrument before signing in (M1 to M3).** On the signed-out screen, run this in DevTools to log
the stash's removal and any page unload into `sessionStorage`, which survives the reload:

```js
sessionStorage.setItem('jfx', '');
const log = (m) => sessionStorage.setItem('jfx', sessionStorage.getItem('jfx') + `${Math.round(performance.now())} ${location.pathname}${location.hash} ${m}\n`);
const rm = Storage.prototype.removeItem;
Storage.prototype.removeItem = function (k) { if (k === 'hati:join') log('removeItem hati:join'); return rm.call(this, k); };
addEventListener('beforeunload', () => log('beforeunload'));
```

After landing, read `sessionStorage.getItem('jfx')` and `localStorage.getItem('hati:join')`, and
put both in the report.

- **T0, before the change (cause check).** On today's code, M1 signed out with A's link, signed in
  as B: no dialog. Expect the log to show `removeItem hati:join` and then `beforeunload`. That
  confirms the cause. If instead the stash is still there after landing and there's no dialog,
  or the log shows no unload, stop and report back: the cause is different.
- **M1, returning account, email and password.** Signed out, open A's link, sign in as B: "Checking
  the invite link…", then the join dialog, and after Join, B's Collection card. Desktop and 390 px.
- **M2, new account, hosted sign-up.** Signed out, open the link, Sign up (Clerk's hosted page),
  enter the email code: back in Hati, the join flow first, and only after it ends, "Welcome to
  Hati!" and the tour from Home (BR-G2). If this path still shows no dialog after the fix, report it
  with the log and the stash: it's the separate cause flagged in 1.1.
- **M3, Google (owner).** As M1 with "Continue with Google", for a returning account and, if the
  owner can, a new one. Agents don't sign in with Google.
- **M4, refresh during "Checking…".** Throttle the network (DevTools: Slow 3G) so "Checking…" stays
  up, then refresh. "Checking…" and then the dialog come back, and nothing has joined.
- **M5, refresh with the dialog up.** Refresh while the pick dialog is showing: it comes back. For a
  new account, the welcome still hasn't shown (BR-G1). Tap Join, and then the welcome follows.
- **M6, Cancel, then refresh.** Cancel the dialog, then refresh: no dialog. `hati:join` is gone.
- **M7, dead link, then refresh.** Signed out, open `/?join=AAAAAAAAAAAAAAAAAAAAAA`, sign in: "This
  link doesn't work any more". OK, then refresh: no dialog. Repeat with Escape instead of OK.
- **M8, more than an hour.** Signed out, open the link, then in DevTools set `hati:join`'s `at` to
  61 minutes ago, and sign in: Hati opens normally, with no dialog.
- **M9, paste and QR unaffected.** Tab 1 signed in as B, on Collection. In tab 2 of the same
  window, open `/?join=AAAAAAAAAAAAAAAAAAAAAA` and leave its "This link doesn't work any more" dialog
  up, so a stash exists. In tab 1, "Join a session", paste A's link, and Cancel: `hati:join` still
  holds tab 2's token. Paste it again and join: it works as before, and tab 2's stash is still
  there until tab 2's OK.

## 9. Documentation impact

For the documentation-engineer, after this ships:

- `Documentation/System Architecture.md`, Joining: the stash lasts until the join flow ends, and an
  interrupted flow comes back on the next load within the hour.
- `docs/specs/joined-sessions.md` 6.2 (the "Start effect" and the paragraph above it) describes
  clearing at the start. Add a one-line pointer saying this spec supersedes it.
- The release notes for 0.13.2: invite links opened while signed out now work on the first sign-in.

## 10. Tasks

0. **T0, cause check** (8.3), on today's code, before editing. Stop and report if it doesn't
   confirm the cause.
1. `src/lib/joinLink.ts`: the new `clearJoin(storage, raw)` (5.1). Update `joinLink.test.ts`'s
   `clearJoin` cases and add the three new ones. They fail until step 1 is in.
2. Add the `App.tsx` static checks (8.1) and watch them fail.
3. `src/App.tsx`: the `stashed` field, the initialiser and its comment, the start effect, `closeJoin`
   and the paste path (5.2). The tests pass.
4. `npm run lint`, `npx tsc -b`, `npm test`, `npm run build`, with real results.
5. Run M1, M4, M6 and M7 yourself on `dev:full` before handing over. Report any test data.

## 11. Risks and effort

**Size: small.** About 20 lines of code and 40 of tests.

| Risk | Guard |
|---|---|
| The cause isn't the one diagnosed, so the fix leaves the bug. | T0 gate. M2 checks the hosted sign-up path separately (1.1). |
| An interrupted flow now comes back for up to an hour. On a shared browser, the next account to sign in there sees it. | Same as today for a link left on the sign-in screen. The dialog needs the Join tap (BR-J5), and the invite is meant to be shared anyway. |
| With an email link opened in a new tab (AC-5.2), both tabs may show the dialog. | The second Join gets "You're already tracking this session". The stash is cleared by whichever ends first. |
| A refresh during a Join tap. | The check on resume answers `already`, with Open (5.3). |

## 12. Release impact

**PATCH**, 0.13.1 to 0.13.2: a fix to the existing invite flow, with no new feature and nothing
breaking.

## 13. Decisions for the user

The owner settled scope and intent, so nothing blocks approval. The AC-5.3 amendment is written into
`docs/specs/joined-sessions-requirements.md` itself (marked "Amended 2026-12-06", old wording kept
below it), rather than only stated here, so that file stays the single source of truth for the
acceptance criteria.

To note, without needing a decision now:

1. **The cause is unconfirmed** (1.1). The owner can confirm it in two minutes with T0, using the
   snippet in 8.3 and their own test account, before approving. I recommend that.
2. **Separate finding, out of scope:** "Sign up" goes to Clerk's hosted page with no
   `redirect_url`, so `signUpFallbackRedirectUrl` has no effect there. A sign-up started from a deep
   path (`/collection/…`) returns to `/`, not that path (BR-BH26). The join link isn't affected,
   because it lives in the stash, not the path. A follow-up could look at it if the owner wants.
