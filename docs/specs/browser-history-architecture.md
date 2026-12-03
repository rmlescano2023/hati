# Architect brief: browser Back/Forward and addressable screens (2026-12-02)

## Owner intake decisions (settled)
1. Every screen and tab change is a Back step: the top tabs, opening a session, the session's inner
   tabs, History detail, and opening a Collection card. Forward works.
2. Clean-path URLs:
   - `/` Home
   - `/collection` and `/collection/<id>` (card open)
   - `/history` and `/history/<id>` (detail)
   - `/session/<id>/<expenses|breakdown|summary>`
3. Browser Back or Forward with unsaved Expenses work asks "Leave without saving?". Stay keeps the
   user there with the address restored. Discard goes where Back was heading.

## Owner answers to the architect's questions (settled)
- Q1: closing an open Collection card is its own Back step (Back reopens it).
- Q2, Q3, Q6, "never show a finished session as editable":
  - The Finish arrival on Collection **replaces** Summary, so Back goes to wherever the user was
    before opening the session.
  - Back/Forward silently skips entries for sessions now finished or deleted, in the direction of
    travel.
  - A link or refresh to `/session/<id>/...` for a finished session is replaced with
    `/collection/<id>` as an 'open' arrival (settled cards go on to History detail, no notice).
  - `/history/<id>` for a draft is replaced with its session.
- Q4: unknown paths (`/foo`) get Vercel's 404 page (an allow-list rewrite, not a catch-all).
- Q5: Back during the first-run tour or a guide ends it as Skip does. Starting either pushes one
  entry, which is used up however it ends.
- Q7: Back lands at the top of the screen (`scrollRestoration = 'manual'`). Scroll restore is
  later work.

## Recommended design (Option A: hand-rolled, no router, no dependency)

### a. Route helpers (`src/lib/route.ts`, pure, tested)
- `screenToPath(RealScreen)` and `parsePath(pathname)`, which returns null for anything unknown.
- Ids must match the id shape (`session_…`, `src/lib/id.ts`) and must not be `practice_` ids.
- A trailing slash, a bad tab name or `/session/<id>` with no tab is turned into the canonical path
  with a replace.
- `arrival`, `notice` and `previewSettled` never go in the URL or the stored state.

### b. One `navigate(next, mode)` in App, not an effect
- Every one of the ~25 `setScreen` call sites declares push or replace.
- `history.state` is `{ hati: 1, idx, screen }`:
  - `idx` gives the direction of travel and lets a pop be undone exactly.
  - `screen` keeps what the path can't, such as History detail's `back`. A reload keeps it, and a
    new tab or shared link defaults `back` to 'history'.
- Set `history.scrollRestoration = 'manual'`.

### c. Push, replace, or no history
- **Push:**
  - NavTabs; opening a session (Home card or new); inner tabs, including Breakdown's Edit item and
    the return to Breakdown when an edit ends.
  - Opening History detail, and its in-app Back.
  - Opening and closing a Collection card; "Open in Collection"; "View details".
  - The closeJoin landing; in-app "← Back to Home"; the not-found buttons; onDeleted; onLeft.
  - In-app Back buttons push; they don't call `history.back()`.
- **Replace:**
  - The Finish arrival; the `onArriveSettled` redirect; a session dropped after its create failed.
  - Canonicalising a bad or stale path on load.
  - The initial load: it sets `idx` and the state, keeps `location.search`, and drops any leftover
    Clerk hash.
- **No history:** the tour's `tourNavigate`, and practice screen changes inside a guide.
- Chrome may skip entries pushed without a user action, so only pushes that follow a click are
  allowed.

### d. popstate, through one pure decision function (static tests)
1. **No Hati state:** parse the path.
2. **Guide running:** the guide owns one entry, pushed at `launch` with the same URL as its origin.
   - Back pops it and runs `endGuide('origin')`, so the `focusHelp` return to "?" still works.
   - Ending at the origin by Skip or Done uses up the entry with `history.back()`. Back to Home
     replaces it with `/`.
   - Restarting a guide from inside one adds no entry.
3. **First-run tour running:** the same pattern. Take the tour and `previewTour` push one entry,
   and Back runs `endTour(false)`. Every way the tour ends uses up the entry and leaves the
   address at `/`.
4. **Unsaved Expenses work** (`unsavedRef.current !== null`) and the target is a different screen:
   - Undo the pop with `history.go(-delta)` and ignore the popstate that follows.
   - Open App's existing "Leave without saving?" dialog, generalised from `pendingTutorial` to a
     pending leave (a tutorial or a history move).
   - Stay: nothing more to do. Discard: `history.go(delta)` with the guard bypassed, which keeps
     the Forward stack intact.
   - `SessionWorkspace` doesn't change.
5. **Stale entry** (a `/session/...` entry for a non-draft session, or any missing id): skip it
   with another `go` in the same direction. With nothing to skip to, use the load rule.
6. **Otherwise:** `setScreen` with the entry's screen (no history write) and scroll to the top. For
   `/collection/<id>`, open the card and scroll to it.

### e. Side effects
- `recordOpen` never runs on a pop or a deep load.
- A pop is a new visit: `visitKey` counting applies and guide offers may open. The BA should
  confirm.
- `plusMenu` closes by its derived rule. `focusHelp` is set only through `endGuide`.
- The join flow is unchanged and pushes its Collection landing from any path.

### f. Initial load
- `useState` initialiser: use the screen from `history.state` if it's a Hati one, otherwise
  `parsePath(location.pathname)`. Then replace once to the canonical path.
- The `?join=` stripping in `main.tsx` is unchanged.
- The spinner already holds rendering until the first load (App ~652–664). After it:
  - Fix the screen up by session status (see the owner's answers).
  - Unknown ids show the existing not-found screens (`AppDataContext.tsx:84`,
    `HistoryDetailPage.tsx:91`).
  - Not-found must wait for `sync.loaded`, and a failed load is left to SyncBanner.

### g. Collection
- `openId` becomes controlled: App passes it down and `CollectionPage` reports `onOpenChange`.
- The page's `key` must no longer change when the open card toggles, so failed payment forms and
  landing state survive. It remounts only on a real arrival. Check against `landingId`, `autoOpen`
  and `arrival`.

### h. `vercel.json`
Keep `ignoreCommand` and add an allow-list rewrite:
```json
"rewrites": [
  { "source": "/(collection|history|session)", "destination": "/index.html" },
  { "source": "/(collection|history|session)/(.*)", "destination": "/index.html" }
]
```
- The filesystem and functions take precedence over rewrites.
- The allow-list avoids catching Vite dev modules under `vercel dev`, and keeps unknown `/api/*`
  as real 404s.
- Verify with a spike under `npm run dev:full` (refresh on each path) and on sit after merging.
- Plain `npm run dev` already falls back to `index.html`.

### i. Clerk
- A signed-out deep link renders `SignedOutScreen` at that path.
- After sign-in, Clerk's inline `SignIn` probably redirects to `/` and loses the path. Fix: pass
  `fallbackRedirectUrl` and `signUpFallbackRedirectUrl` set to `location.pathname` in
  `SignedOutScreen.tsx`.
- Spike with email/password, email-code sign-up and Google OAuth.
- `afterSignOutUrl="/"` stays.

### j. Access
- A URL grants nothing. The client renders only ids from this account's own list (owned and
  joined) and never fetches by a URL id, and the API still checks ownership.
- A missing session and an inaccessible one look the same ("Session not found").

## Risks
1. Async history races: double Back during the unsaved undo, a programmatic `go` after a user pop,
   a guide or tour entry used up twice. Keep one pure decision function, test it, and give the
   tester a Back/Forward matrix.
2. Clerk's post-sign-in redirect (needs a spike).
3. `vercel dev` rewrite behaviour (needs a spike).
4. Chrome's history intervention: push only after a click.
5. Collection remounting if the `key` stays tied to `openSessionId`.
6. A failed first load on a deep link must not show not-found.
7. On desktop, Back with an App-level dialog open (Profile, Tutorials, join, What's new) moves the
   screen behind it. The architect recommends accepting this; the BA should confirm. Android's back
   gesture closes `<dialog>`s natively.
8. Scroll lands at the top (accepted).

## Scope
- **In:** everything above.
- **Out:** dialogs, practice screens, `arrival`/`notice`/`previewSettled` in the URL; per-screen
  `document.title`; scroll restore; a custom 404 page; server and `inviteUrl` changes (stays
  `/?join=`).
- **Environments:** stg/prod wait for the larger accounts release. sit and qat Deployment
  Protection should return to the deep path after the Vercel login (verify).
