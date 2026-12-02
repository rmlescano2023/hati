# Spec: browser Back/Forward and addressable screens

Status: **written 2026-12-02, waiting for the owner's approval.** Branch `browser-history-urls`,
from `origin/main` at `dc67aeb` (PR #198).

## 1. Summary

Today the screen lives only in `App`'s `screen` state and the address is always `/`. Back leaves
Hati, Forward does nothing, a refresh lands on Home, and no screen can be linked. After this change
every screen and tab change the user makes is one browser history entry, the address is a clean path
for the screen on view, and a refresh, a new tab or a shared link opens that screen for an account
allowed to see it.

Sources, all settled by the owner:

- the architect's brief, [`browser-history-architecture.md`](browser-history-architecture.md):
  intake decisions 1 to 3, the answers Q1 to Q7, and **Option A** (hand-rolled, no router, no
  dependency);
- the requirements, [`browser-history-requirements.md`](browser-history-requirements.md): BR-BH1 to
  BR-BH29, US-BH1 to US-BH14, the derived rules in its section 8, and the owner's answers to its
  open questions Q1 to Q5 at the end.

**No schema change, no API change, no new dependency.** The work is two new pure modules in
`src/lib/`, the history glue in `App.tsx`, a controlled open card in `CollectionPage`, two Clerk
props, and a `vercel.json` rewrite.

### 1.1 Assumptions

- **Session ids (BR-BH18), settled without reading data.** `createId('session')` (`src/lib/id.ts`,
  unchanged since 2026-08-19, Phase 2) is the only thing that has ever made a session id, so every
  real id is `session_` plus 12 hex characters or, without `crypto.randomUUID`, a base-36
  timestamp and random part. Rather than check that shape, the address carries the id through
  `encodeURIComponent`, and `parsePath` accepts any segment that decodes, isn't empty, is at most
  200 characters (the server's own limit, `isShortText` in `api/_validate.ts`) and isn't a
  `practice_` id. Every id the server could have stored is reachable (AC-BH7.9), and nothing in
  Neon needs checking.
- Entries in the session history that Hati didn't write (no Hati state) and that are reached by a
  `popstate` are Clerk's leftover sign-in hash entries, which sit **below** Hati's first entry. They
  are numbered `cur - 1` (5.5). A hash typed into the address bar is the only other source, and it
  is rare enough to accept the wrong direction there.
- `history.go(n)` past either end of the stack does nothing and fires no event, so the glue
  tracks the highest index it has written or seen (`top`) and never asks to skip past it (5.5).
- The tester can drive Back and Forward in Chrome with Alt+← / Alt+→ (Cmd+[ / Cmd+] on a Mac) or
  `history.back()` from the console. The Android gesture and iOS edge swipe need a real phone, which
  only the deployed sit has (8.3).

## 2. Layers touched

| Layer | File | Change | Reuses |
|---|---|---|---|
| Types | `src/types/index.ts` | None. | |
| Schema | none | | |
| API | none | No route, request, status or validation changes. A URL id is never sent to the server. | |
| Pure logic | `src/lib/route.ts` (new) | `RealScreen` (moved from `App.tsx`), `screenToPath`, `parsePath`, `storedScreen`, `samePlace`, `screenId`, `HatiEntry`, `entryFor`, `readEntry`. | `isPracticeId` (`src/lib/practiceId.ts`) |
| Pure logic | `src/lib/historyNav.ts` (new) | `fixScreen`, `isStale`, `decidePop`, `releaseBy`. | `route.ts` |
| Client state | `src/context/*` | None. `sync.loaded`, `sessions` and `recordOpen` are used as they are. | |
| App | `src/App.tsx` | History glue (`startEntry`, `writeEntry`), `navigate(next, mode)` at every call site, the tour and guide entries, the `popstate` handler, the pending leave generalised from `pendingTutorial`, load fix-ups, not-found gating, the Collection key. | `ConfirmDialog`, `endTour`, `endGuide`, `launch` |
| UI | `src/pages/CollectionPage.tsx` | The open card becomes controlled (`openSessionId` + new `onOpenChange`). Landing on a card the page didn't open itself; the `sync.loaded` gate; the not-a-card fix-up. | `toggled`, `landingId`, `autoOpenTarget` |
| UI | `src/components/onboarding/guides/PracticeCollection.tsx` | `PracticeCollectionScene` holds its own open card and passes it down. No `data-tour` change. | |
| UI | `src/components/layout/SignedOutScreen.tsx` | `fallbackRedirectUrl` and `signUpFallbackRedirectUrl` on `<SignIn>`. | |
| Hosting | `vercel.json` | The allow-list rewrite. | |
| Entry | `src/main.tsx` | **None.** The `?join=` stripping already keeps `history.state` and the path. `scrollRestoration` is set in `startEntry`, which runs only once signed in. | |
| PDF | none | | |
| Tour | none | No step, target or `data-tour` changes (section 7). | |
| Tests | `src/lib/route.test.ts`, `src/lib/historyNav.test.ts` (new); `src/pages/CollectionPage.test.ts` (updated) | Section 8. | |
| Docs | none in this PR | Section 9 is for the documentation-engineer. | |

## 3. Data model

None. Nothing is stored or migrated. The only new persistent thing is the browser's own
`history.state` for each entry (5.1), which lives in the tab and never reaches the server.

## 4. API contract

None. No route changes. The client still never fetches a session by id from a URL: it renders only
ids already in this account's own list (owned and joined), and the API keeps checking access as it
does (BR-BH14, AB-j).

## 5. Business logic

No money rule changes (BR-BH29). Everything below is navigation.

### 5.1 Addresses and the stored entry (`src/lib/route.ts`)

**`RealScreen`** moves here from `App.tsx` unchanged, with one new transient field on Collection:

```ts
| {
    kind: 'collection';
    openSessionId?: string;
    previewSettled?: boolean;
    arrival?: 'finish' | 'join' | 'open';
    /**
     * Shown as an entry or link recorded it (Back or Forward, or a link to a card that isn't
     * there), so the page opens no card by itself (owner's answers Q4 and Q5).
     */
    restored?: true;
  }
```

`App.tsx` imports it (`import type { RealScreen } from './lib/route'`); its `Screen` union with the
practice screen stays in `App.tsx`. `route.ts` imports `SessionTabId` as a type only from
`components/layout/SessionTabs` (erased at build), so `src/lib` gains no runtime dependency on a
component.

**`screenToPath(screen: RealScreen): string`**, ids through `encodeURIComponent`:

| Screen | Path |
|---|---|
| `home` | `/` |
| `collection` | `/collection`, or `/collection/<id>` with `openSessionId` |
| `history` | `/history` |
| `historyDetail` | `/history/<id>` |
| `session` | `/session/<id>/<tab>` |

**`parsePath(pathname: string): RealScreen | null`**:

1. Drop **one** trailing slash, except on `/` (`/history/` → `/history`).
2. Split into segments after the leading `/`. Section names and tabs match exactly, lowercase.
3. Read an id segment with `readId`: `decodeURIComponent` inside try/catch (null on a bad escape),
   then null if empty, longer than 200 characters, or `isPracticeId`.
4. Match:
   - `[]` (the path `/`) → `{ kind: 'home' }`
   - `['collection']` → `{ kind: 'collection' }`; `['collection', id]` → with `openSessionId: id`
   - `['history']` → `{ kind: 'history' }`; `['history', id]` → `{ kind: 'historyDetail', sessionId: id, back: 'history' }` (BR-BH19)
   - `['session', id]` → tab `expenses`; `['session', id, tab]` → that tab, or `expenses` when the tab isn't one of the three (BR-BH17)
   - anything else, including `/session`, `/collection/<id>/extra`, `/index.html`, `/Collection`, an unreadable id → `null`

`null` always becomes Home. The load replaces the address with the canonical path anyway (5.4), so
there's no separate "canonical" flag: `/session/<id>` and `/session/<id>/foo` become
`/session/<id>/expenses` by that replace (AC-BH7.7, AC-BH7.10).

**`storedScreen(screen)`** rebuilds the screen per kind with a fixed key order and **without**
`arrival`, `notice`, `previewSettled` and `restored`, which never go in the address or the stored
state (AB-a). **`samePlace(a, b)`** compares two screens' `storedScreen`s (by `JSON.stringify`,
safe because the key order is fixed). **`screenId(screen)`** is the session id a screen names, or
null.

**The stored entry** (`history.state`):

```ts
export type HatiEntry = {
  hati: 1;
  /** Position in this tab's Hati entries: the direction of travel, and how a pop is undone. */
  idx: number;
  /** What the path can't hold, such as History detail's `back`. Always `storedScreen`. */
  screen: RealScreen;
  /** Set on the one entry the first-run tour or a guide holds while it runs (5.6). */
  owner?: 'tour' | 'guide';
};
```

Examples: `{ hati: 1, idx: 3, screen: { kind: 'historyDetail', sessionId: 'session_3f9a0c1b2d4e', back: 'collection' } }`
and `{ hati: 1, idx: 4, screen: { kind: 'home' }, owner: 'tour' }`. `owner` is the one addition to
the architect's `{ hati, idx, screen }`: it lets an entry a tutorial has already used up be skipped
later (5.6).

**`entryFor(screen, idx, owner?)`** builds one. **`readEntry(raw: unknown): HatiEntry | null`**
accepts only an object with `hati === 1`, an integer `idx`, an `owner` that is absent, `'tour'` or
`'guide'`, and a `screen` whose kind is one of the five with valid fields: ids that pass `readId`'s
checks, a known tab, `back` of `'history'` or `'collection'`. It returns the screen through
`storedScreen`. Anything else is null and handled as an entry Hati didn't write.

### 5.2 Status fix-ups (`src/lib/historyNav.ts`)

```ts
export type StatusOf = (id: string) => 'draft' | 'closed' | undefined;
export function fixScreen(screen: RealScreen, statusOf: StatusOf, how: 'load' | 'pop'): RealScreen;
```

It returns the same object when nothing changes, so callers can tell (`fixed !== screen`).

| Screen | Draft | Finished (`closed`) | Not in the list |
|---|---|---|---|
| `session` | as is | `{ collection, openSessionId: id, arrival: 'open' }` (OA-Q2/Q3/Q6) | as is: "Session not found" (BR-BH16) |
| `historyDetail` | `{ session, id, tab: 'expenses' }` | as is | as is: "Session not found" |
| `collection` with an id | `{ session, id, tab: 'expenses' }` (BR-BH15) | `load`: adds `arrival: 'open'`; `pop`: as is | `{ collection, restored: true }`: no card, and none opened by itself (owner Q4) |
| anything else | as is | as is | as is |

A finished session's card that is already settled goes on to History detail through Collection's
own landing (5.7), because settling needs the profile: with `arrival: 'open'` that is a replace with
no notice (BR-BH15, AC-BH7.2, AC-BH7.5).

**`isStale(entry, statusOf)`**, used on a pop only, with sessions loaded (BR-BH8):

- `entry.owner` is set: true (only asked when no tutorial is running);
- `session`: `statusOf(id) !== 'draft'` (finished, or gone);
- `historyDetail`, or `collection` with an id: `statusOf(id) === undefined`;
- otherwise false.

### 5.3 `navigate(next, mode)` and every call site (`App.tsx`)

`App` keeps `cur` and `top` refs (the current entry's `idx`, and the highest idx written or seen).

```ts
/**
 * Shows `next` and records it in the browser's history: a new Back step, or in place of the
 * current entry. Nothing the first-run tour does touches the address (BR-BH22).
 */
const navigate = (next: RealScreen, mode: 'push' | 'replace') => {
  setScreen(next);
  if (phase === 'running') return;
  // The state already on screen adds no Back step (BR-BH2).
  const push = mode === 'push' && !samePlace(next, screenRef.current);
  if (push) top.current = cur.current += 1;
  writeEntry(next, cur.current, push ? 'push' : 'replace');
};
```

`screenRef` is `useRef(screen)` assigned `screenRef.current = screen` in the render body (the
pattern `CollectionPage` uses for `latestLists`), so callbacks that outlive a render read the
current screen. For practice the real screen is `screen.back`.

`writeEntry(screen, idx, mode, owner?)` is a module-level function in `App.tsx`: it calls
`pushState` or `replaceState` with `entryFor(storedScreen(screen), idx, owner)` and
`screenToPath(screen)`. Pushes and later replaces carry no query and no `#` (AC-BH5.1).

**Every current `setScreen` call site** (line numbers from `dc67aeb`):

| # | Where (`App.tsx`) | Today | Becomes |
|---|---|---|---|
| 1 | `closeJoin`, ~323 | Collection with the joined card | `navigate(…, 'push')`, and bump `collectionMount` (5.7). |
| 2 | `previewTour`, ~358 | Home | `startTutorialEntry('tour', home)` then `setScreen` (5.6). |
| 3 | `openSession`, ~363 (Home card, new session) | session, Expenses | `navigate(…, 'push')`. During the tour `navigate` writes nothing. |
| 4 | `startSession`'s failed-create callback, ~379 | Home if still on it | `if (screenRef.current` is that session`) navigate(home, 'replace')` (BR-BH4, AC-BH2.7). The `setScreen` updater goes. |
| 5 | `endTour`, ~404 | Home | Unchanged `setScreen`. History is handled by its callers (5.6). |
| 6 | `launch`, ~438 | practice | Unchanged `setScreen` updater, plus `startTutorialEntry('guide', …)` (5.6). |
| 7 | `endGuide`, ~452 | origin or Home | Unchanged `setScreen`; now **returns** the screen it ended on, or null when no guide runs. |
| 8 | `tourNavigate`, ~496, ~500, ~507 | tour screens | Unchanged `setScreen`: no history (BR-BH22). |
| 9 | `NavTabs onChange`, ~569 | `{ kind: tab }` | `navigate({ kind: tab }, 'push')`. On Collection with a card open it's a real change (the card closes); otherwise `samePlace` makes it a no-op replace (AC-BH1.3, AC-BH4.5). |
| 10 | "Take the tour", ~708 | Home | `startTutorialEntry('tour', home)`, then today's lines. |
| 11 | dev "Already settled?", ~838 | Collection, `previewSettled` | `navigate(…, 'push')`. The stored entry drops `previewSettled`. |
| 12 | `onViewDetails`, ~864 | detail, back Collection | `navigate(…, 'push')`. |
| 13 | `onOpenInHistory`, ~867 | detail, back History | `navigate(…, 'push')`. |
| 14 | `onArriveSettled`, ~871 | detail with notice | `navigate(…, 'replace')` (BR-BH4). |
| 15 | `HistoryPage onOpenSession`, ~885 | detail | `navigate(…, 'push')`. |
| 16 | `HistoryDetailPage onBack`, ~896 (also its not-found button) | History or Collection | `navigate(…, 'push')` (BR-BH3). |
| 17 | `onOpenInCollection`, ~903 | Collection with the card | `navigate(…, 'push')`. |
| 18 | `onDeleted`, ~906 | History or Collection | `navigate(…, 'push')`. |
| 19 | `onLeft`, ~910 | History | `navigate(…, 'push')`. |
| 20 | `SessionWorkspace onTabChange`, ~920 (tabs, Edit item, the edit's end, the workspace's own Discard) | tab | `navigate({ ...screen, tab }, 'push')`. The current tab is a no-op through `samePlace`. |
| 21 | `SessionWorkspace onBack`, ~924 (also `AppDataProvider`'s not-found button) | Home | `navigate(home, 'push')`. |
| 22 | `onClosed` (Finish), ~933 | Collection, arrival `finish` | `navigate(…, 'replace')`: Collection replaces Summary (OA-Q2). |
| 23 | **new** `CollectionPage onOpenChange` | | `navigate({ ...screen, openSessionId: id ?? undefined, arrival: undefined }, how === 'tap' ? 'push' : 'replace')` (5.7). |

In-app back buttons push; nothing in the app calls `history.back()` except the tutorial release
in 5.6 (AB-c). The only push not directly after a click is the rare closing of a saved-item edit
whose item was removed elsewhere (`PurchaseItemCard.tsx:508` → `endSavedEdit(true)` → row 20).
Chrome may skip such an entry on Back. That's accepted: the entry is Breakdown either way.

### 5.4 Initial load, `sync.loaded`, and a failed load (`App.tsx`)

**`startEntry()`**, a module-level function called from `useState(startEntry)` (it runs only once
signed in, because `App` mounts under `<SignedIn>`):

```ts
function startEntry(): { screen: RealScreen; idx: number } {
  // Back lands at the top of the screen; restoring the scroll is later work (OA-Q7).
  window.history.scrollRestoration = 'manual';
  const entry = readEntry(window.history.state);
  const path = window.location.pathname;
  // A reload keeps what the path can't (History detail's back), but only for the same address.
  const screen =
    (entry && screenToPath(entry.screen) === path ? entry.screen : null) ??
    parsePath(path) ?? { kind: 'home' };
  const idx = entry?.idx ?? 0;
  // Stamps this entry, writes the canonical path, keeps any query and drops Clerk's leftover hash
  // (BR-BH20). An entry's `owner` is dropped: a reload ends any tutorial.
  window.history.replaceState(entryFor(screen, idx), '', screenToPath(screen) + window.location.search);
  return { screen, idx };
}
```

StrictMode runs the initialiser twice; both runs write the same thing. `screen`'s `useState` starts
from `start.screen`, and `cur` and `top` from `start.idx`.

**Fix-ups once loaded.** `const [settling, setSettling] = useState(screenId(start.screen) !== null)`.
In the render body, before the pages (the same render-time pattern as `hasLoaded`, ~642):

```ts
if (settling && sync.loaded) {
  setSettling(false);
  const fixed = fixScreen(screen, statusOf, 'load');
  if (fixed !== screen) { setScreen(fixed); fixPending.current = true; }
}
```

and an effect on `[screen]` writes `writeEntry(screen, cur.current, 'replace')` when
`fixPending.current` is set, then clears it. React drops the render that set state and renders again
before committing, so a finished session's tab is never drawn as editable (BR-BH10).
`statusOf = (id) => sessions.find((s) => s.id === id)?.status`.

**Not-found and a failed load (BR-BH13, owner's answer Q3, AC-BH6.5).**

- The existing spinner (~652) already holds everything until the first load lands.
- After a failed first load (`sync.status === 'error'`, `sync.loaded === false`), `App` renders
  `SyncBanner` but **not** `SessionWorkspace` or `HistoryDetailPage`:
  `const waiting = !sync.loaded && (screen.kind === 'session' || screen.kind === 'historyDetail')`.
  So neither the session nor "Session not found" shows, and the address stays. "Try again" brings
  back the spinner. When a load succeeds, `settling` applies the load rules.
- Collection with an id stays up and shows its own failed state. Its landing waits for
  `sync.loaded` (5.7), so the address stays.
- Home, Collection and History handle a failed load already and don't change.
- A pop applied while `!sync.loaded` sets `settling` again when the screen names an id (5.5).

### 5.5 `popstate`: one pure decision (`decidePop` in `src/lib/historyNav.ts`)

```ts
export type PopInput = {
  entry: HatiEntry | null;       // readEntry(event.state)
  path: string;                  // location.pathname
  cur: number;
  top: number;
  expecting: number | null;      // the idx a traversal App started is heading to
  leaveOpen: boolean;            // App's "Leave without saving?" is open
  unsaved: boolean;              // unsavedRef.current !== null && !bypass.current
  dialogOpen: boolean;           // document.querySelector('dialog[open]') !== null
  owned: { idx: number; endPath: string } | null;  // a running tour or guide (5.6)
  shownPath: string;             // screenToPath of the real screen on view
  loaded: boolean;               // sync.loaded
  statusOf: StatusOf;
};

export type PopDecision =
  | { type: 'arrived' }                                  // a traversal App started has landed
  | { type: 'none' }
  | { type: 'undo'; delta: number }                      // go(delta) back to cur and ignore it
  | { type: 'ask'; delta: number; target: number }       // undo, then ask; Discard does go(target)
  | { type: 'endTutorial'; landed: number; accept: boolean }
  | { type: 'skip'; landed: number; step: 1 | -1 }
  | { type: 'show'; landed: number; screen: RealScreen; write: boolean };
```

The rules, in order. `L` is `entry.idx`, or `cur - 1` for an entry Hati didn't write (1.1).
`delta = L - cur`. `landedPath` is `screenToPath(entry.screen)`, or the path of
`parsePath(path) ?? home`.

1. `entry` and `L === expecting` → `arrived`.
2. `entry` and `L === cur` → `none`.
3. `leaveOpen` → `undo` with `-delta`. One prompt, its first destination (BR-BH12, AC-BH9.7).
4. `owned` → `endTutorial`, `accept: landedPath === owned.endPath` (5.6, OA-Q5).
5. `unsaved` and `landedPath !== shownPath` → `undo` when `dialogOpen`, else
   `ask { delta: -delta, target: delta }` (D3, BR-BH11). With a dialog already open on Expenses,
   whether the workspace's own "Leave without saving?" (AC-BH9.8) or another, Back is undone and
   no second dialog stacks. The work is kept, and the prompt is never bypassed.
6. No `entry` → `show` the path's screen (`parsePath(path) ?? home`, through
   `fixScreen(…, 'load')` when `loaded`), `write: true`.
7. `loaded` and `isStale(entry)` → `skip` with `step = sign(delta)` when there's somewhere to skip to
   (`step < 0 ? L > 0 : L < top`). Otherwise `show` `fixScreen(entry.screen, statusOf, 'load')`
   with `write: true`, the load rule (BR-BH8, AC-BH8.7). Idx 0 is the first entry Hati wrote in this
   tab, so a stale entry at 0 never sends the user out of Hati.
8. Otherwise `show` `fixScreen(entry.screen, statusOf, 'pop')` (or `entry.screen` as it is when
   not `loaded`), with `write: fixed !== entry.screen`, and `restored: true` added when it's
   Collection (owner Q5).

**Applying it in `App`.** One listener is added in a mount effect. It calls `onPop.current(event)`,
a ref assigned in the render body so it always sees the latest state:

| Decision | App does |
|---|---|
| `arrived` | `cur = L`; if the expectation carries a `then` screen, `writeEntry(then, L, 'replace')`; clear `expecting`. |
| `none` | Nothing. |
| `undo` | `expecting = { idx: cur, then: null }`; `history.go(delta)`. |
| `ask` | As `undo`, then `setPendingLeave({ kind: 'history', delta: target })`. |
| `endTutorial` | 5.6. |
| `skip` | `cur = L`; `top = max(top, L)`; `history.go(step)`. The screen doesn't change while skipping. |
| `show` | `cur = L`; `top = max(top, L)`; `setScreen(screen)`; `setPlusMenu(null)` (AC-BH1.6); `window.scrollTo(0, 0)` (OA-Q7); `bypass = false`; `if (write) writeEntry(screen, L, 'replace')`; `if (!sync.loaded && screenId(screen)) setSettling(true)`. |

Any decision other than `arrived` clears a stale `expecting`, which covers a traversal the user
overtook.

**Side effects, all unchanged code paths (AB-e):** `recordOpen` runs only in `openFromHome`, so
never on a pop or a load (BR-BH7, AC-BH2.4). A pop changes `visitKey`, so it's a new visit and
the guide offers may open under their existing limits (owner Q1). `focusHelp` is set only through
`endGuide`.

### 5.6 The tour's and guides' entries (OA-Q5, BR-BH21 to BR-BH24)

`App` keeps `owned = useRef<{ owner: 'tour' | 'guide'; idx: number; below: string } | null>(null)`,
where `below` is the path of the entry under the tutorial's entry.

**Starting.** `startTutorialEntry(owner, at: RealScreen)`:

- if `owned.current` is set (another tutorial is running), **transfer**: set its `owner`, and
  `writeEntry(at, owned.idx, 'replace', owner)`. No new entry.
- otherwise **push**: `below = screenToPath(real screen on view)`; `top = cur += 1`;
  `writeEntry(at, cur, 'push', owner)`; `owned.current = { owner, idx: cur, below }`.

Called from:

- "Take the tour" and `previewTour` (which `launch('overview')` uses) with `at = home`;
- `launch` for a guide, with `at = phase === 'running' ? home : realShown`. A guide started from the
  tour starts on Home, because `endTour` has just put the app there.

Every call follows a click. A restart from inside a guide transfers, so it adds no entry
(AC-BH10.7).

**Releasing.** `releaseTutorial(end: RealScreen)` uses up the entry after the tutorial has ended at
`end`:

```ts
const o = owned.current;
owned.current = null;
if (!o) return;
if (releaseBy(o.below, end) === 'back') {
  expecting.current = { idx: o.idx - 1, then: null };
  window.history.back();
} else writeEntry(end, o.idx, 'replace');
```

`releaseBy(belowPath, end)` (pure) is `'back'` when `screenToPath(end) === belowPath`, else
`'replace'`. Going back removes the entry when it ends where it started, so a later Back goes to the
screen before (AC-BH10.5). Otherwise the entry becomes the end screen, and Back from it goes to the
starting screen (AC-BH10.2, AC-BH10.6). This refines the brief's "Back to Home replaces it with `/`":
when the guide started on Home, a replace would leave two Home entries and a Back that seems to do
nothing.

**Every ending:**

| Ending | Tour | Guide |
|---|---|---|
| Skip, Done, Escape, the tour finishing or wandering off | `onDone={(c) => { endTour(c); releaseTutorial(home); }}` | `onEnd={(to) => { const end = endGuide(to); if (end) releaseTutorial(end); }}` on both `PracticeExpenses` and `PracticeCollection` |
| "Back to Home" in a guide, or its origin session gone | | the same `onEnd`, where `endGuide` returns Home |
| Browser Back or Forward | `endTutorial`, below | `endTutorial`, below |
| Another tutorial chosen during it (BR-TG27, BR-TG26) | `launch` → `endTour(false)` then transfer | transfer |
| Reload during it | `startEntry` drops `owner`; the entry loads as its plain screen | same |
| Forward later onto an entry already used up | `isStale` (owner set) → skipped, or the load rule at the edge (BR-BH24) | same |

**`endTutorial` from a pop.** Before deciding, `App` works out the end path: `/` for the tour, or
for a guide the path of `endGuide`'s destination (origin, or Home when the origin session has gone).
That logic is pulled into a small `guideEnd(to)` that `endGuide` also uses. Then:

- the tour: `endTour(false)` (as Skip, so no "You're all set!", and the untouched session is cleared
  up as Skip does, AC-BH10.1); a guide: `endGuide('origin')` (focus back on "Need help?",
  AC-BH10.4). `owned.current = null`.
- `accept` (the entry landed on is the end screen, the usual single Back): `cur = L`, `top`
  updated, `window.scrollTo(0, 0)`. The used-up entry is left ahead in Forward, and `isStale`
  skips it (AC-BH10.3).
- otherwise (the tour started off Home, or a long-press jump): `expecting = { idx: o.idx, then: end }`
  and `history.go(o.idx - L)`. On arrival the entry is replaced with the end screen. The user ends
  on Home at `/`, and one Back goes to the screen before the tour (AC-BH10.1, AC-BH10.2, AC-BH10.8).

During the tour the address stays at the tour entry's `/` (AC-BH5.4). A guide's entry has its
origin's path (AC-BH5.3), and practice screens and `practice_` ids never reach the address.

### 5.7 Collection's open card (`CollectionPage.tsx`, `App.tsx`, `PracticeCollection.tsx`)

**Props.** `openSessionId?: string` keeps its name, but it is now **the open card**, controlled by
the parent. New and required:

```ts
/** Opening or closing a card: by a tap, by the page's own auto-open, or to drop a card that isn't here. */
onOpenChange: (id: string | null, how: 'tap' | 'auto' | 'fix') => void;
```

**Inside the page:**

- `const [openId, setOpenId] = useState(…)` (~95) goes. `const openId = openSessionId ?? null`.
- `onToggle` (~377): `toggled.current = true; onOpenChange(openId === id ? null : id, 'tap')`. The
  scroll-correction effect on `[openId]` (~100) is unchanged.
- **Landing on a card opened from outside** (Back/Forward onto `/collection/<id>` while the page is
  up), a render-time check after `landingId`'s `useState`:

  ```ts
  const [lastOpen, setLastOpen] = useState(openId);
  if (openId !== lastOpen) {
    setLastOpen(openId);
    // A card the page didn't open itself is brought into view as an arrival is (BR-BH6).
    if (openId !== null && !toggled.current) setLandingId(openId);
  }
  ```

- **The landing effect** (~193) also waits for `sync.loaded`, and handles a card that isn't on the
  page:

  ```ts
  if (landingId === null || profile.status !== 'ready' || !sync.loaded) return;
  const bucket = cards.get(landingId)?.bucket;
  if (bucket === undefined || bucket === 'settled') {
    if (bucket === 'settled' && arrival !== undefined) onArriveSettled?.(landingId);
    // Back or Forward onto a card that has since settled, or an id that isn't a card: Collection
    // with no card open, the address corrected without a new entry (BR-BH9, owner Q4).
    else if (openId === landingId) onOpenChange(null, 'fix');
    setLandingId(null);
    return;
  }
  ```

  then today's `scrollIntoView` and `setLandingId(null)`.
- **Auto-open** (~208): also waits for `sync.loaded`; calls `onOpenChange(id, 'auto')` in place of
  `setOpenId(id)`; keeps `setLandingId(id)`. `autoOpenTarget(collection, { openSessionId, autoOpen })`
  is unchanged.

**In `App`:** `openSessionId={screen.openSessionId}`, `onOpenChange` as row 23 in 5.3, and
`autoOpen={phase !== 'running' && !screen.restored}`.

**The key.** `key={screen.openSessionId ?? ''}` (~845) would remount the page on every open and
close. It becomes `key={`collection-${collectionMount}`}`, where
`const [collectionMount, setCollectionMount] = useState(0)` is bumped only by `closeJoin`'s landing
(row 1). That's today's one same-screen arrival: a join landing while Collection is up. Every other
move between Collection states keeps the page mounted, so a refused payment form and the page's
state survive (AC-BH4.4). Arriving from another screen mounts the page anyway.

**How `landingId`, `autoOpen` and `arrival` play out:**

| How Collection is reached | Mount? | `openSessionId` | `arrival` | `autoOpen` | Result |
|---|---|---|---|---|---|
| Collection tab from another tab | yes | none | none | on | First claim card opens; address replaced to `/collection/<id>` (owner Q5). |
| Collection tab while a card is open | no | none | none | (already run) | The card closes; one Back step (AC-BH4.5). |
| Load of `/collection` | yes | none | none | on | As the tab (owner Q5). |
| Load of `/collection/<id>`, outstanding or needs setup | yes | id | `open` | off | Opens and scrolls to it. |
| Load of `/collection/<id>`, settled | yes | id | `open` | off | Replaced by History detail, no notice (BR-BH15). |
| Load of `/collection/<id>`, unknown | yes | none (fixed in App, with `restored`) | none | off | `/collection` by replace, no card open (owner Q4). |
| Finish | yes | id | `finish` | off | As today. A settled card goes to History detail with the notice (replace). |
| Join landing | yes (key bump) | id | `join` | off | As today. |
| "Open in Collection", "← Collection" | yes | id | none | off | Opens and scrolls. A settled card: no card, `/collection` by replace (BR-BH9). |
| Tap a card | no | toggled | cleared | | Push. |
| Back/Forward from another screen | yes | from the entry | none | off (`restored`) | The entry as recorded: the card opens and scrolls, or none (owner Q5, BR-BH6). |
| Back/Forward within Collection | no | from the entry | none | | The open card changes; landing scrolls to it, or `fix` if it has settled (BR-BH9, AC-BH8.6). |

**Practice.** `PracticeCollectionScene` (`PracticeCollection.tsx`) gets
`const [open, setOpen] = useState(scene.openSessionId)` and passes
`openSessionId={open} onOpenChange={(id) => setOpen(id ?? undefined)}`. The scene is still keyed by
scene and generation, so K2 still opens with Beach trip expanded, as `guides.test.ts` checks.

### 5.8 "Leave without saving?" generalised (`App.tsx`, ~180 and ~803)

```ts
/** What waits on the "Leave without saving?" answer: a tutorial, or a Back or Forward. */
const [pendingLeave, setPendingLeave] = useState<
  | { kind: 'tutorial'; tutorial: Tutorial; via: 'help' | 'menu'; mark: boolean }
  | { kind: 'history'; delta: number }
  | null
>(null);
const bypass = useRef(false);
```

- `startTutorial` sets `{ kind: 'tutorial', … }` where it set `pendingTutorial`.
- `offerDue`'s `dialogOpen` reads `pendingLeave !== null`.
- The existing `ConfirmDialog` (same title, `unsavedNote` message, "Discard and leave", "Stay")
  opens on `pendingLeave !== null`.
  - **Stay** (`onCancel`): `setPendingLeave(null)`. For a history move the address was already put
    back by the undo, so the user is on Expenses at `/session/<id>/expenses` with the work intact
    (AC-BH9.2).
  - **Discard and leave** (`onConfirm`): a tutorial launches as today. A history move does
    `bypass.current = true; setPendingLeave(null); history.go(delta)`. The pop that follows is
    decided with `unsaved` false. It may skip stale entries, and `show` clears `bypass`. Showing
    the new screen unmounts Expenses, which drops the work as leaving does today. Because this is a
    traversal and not a push, the Forward stack is kept (AC-BH9.3, AC-BH9.5, AC-BH9.6).
- `SessionWorkspace` doesn't change. Its own prompt for tab clicks and "← Back to Home" stays as
  it is.

## 6. UI

No visual change at any width. No CSS, no new component, no copy. Phone and desktop get the same
behaviour:

- **Phone (≤ 640 px).** The Android back gesture and iOS edge swipe fire the same `popstate`
  (AC-BH14.1, AC-BH14.3). With a `<dialog>` open, Android's gesture closes it natively and doesn't
  traverse (AC-BH14.2). `ConfirmDialog`'s `onCancel` already treats that as Stay or Cancel. The
  phone "+" menu closes on any applied pop (AC-BH1.6).
- **Desktop.** Back with an App-level dialog open moves the screen behind it (owner Q2). The two
  limits hold: "Leave without saving?" is never bypassed (5.5 rules 3 and 5), and a page-owned
  dialog unmounts with its page and saves nothing.
- Back lands at the top of the screen (`scrollRestoration = 'manual'` plus `scrollTo(0, 0)`), and
  `/collection/<id>` scrolls to its card (OA-Q7, BR-BH6).
- `document.title` stays "Hati" (out of scope).

**Signed out (`SignedOutScreen.tsx`).** A signed-out deep link renders the sign-in screen at that
path and reveals nothing (AC-BH12.1):

```tsx
// Read once: Clerk's hash steps never change the path. After signing in or up the user lands on
// the address they opened (BR-BH26).
const [returnTo] = useState(() => window.location.pathname);
…
<SignIn routing="hash" fallbackRedirectUrl={returnTo} signUpFallbackRedirectUrl={returnTo} />
```

Both props exist on `SignInProps` in the installed `@clerk/clerk-react` 5.61.10 (checked in
`@clerk/shared/dist/types`). `afterSignOutUrl="/"` in `Header.tsx` stays (BR-BH27). The query isn't
part of `returnTo`: `?join=` was already stashed and stripped by `main.tsx`.

**Hosting (`vercel.json`).** The exact file:

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "ignoreCommand": "bash -c '[[ ! \"$VERCEL_GIT_COMMIT_REF\" =~ ^(main|sit|qat|uat|stg|prod)$ ]]'",
  "rewrites": [
    { "source": "/(collection|history|session)", "destination": "/index.html" },
    { "source": "/(collection|history|session)/(.*)", "destination": "/index.html" }
  ]
}
```

Files and functions match before rewrites, so `/assets/*`, `/fonts/*`, `/favicon.svg` and `/api/*`
are untouched. Every asset URL in `index.html`, `src/pdf/fonts.ts` (`BASE_URL`) and the API clients
is root-absolute, so nothing resolves against a deep path (AC-BH13.4). `/foo` and unknown `/api/…`
get Vercel's 404 (BR-BH28). Plain `npm run dev` already falls back to `index.html`.

## 7. Onboarding tour impact

**No `data-tour` target moves, is renamed or is duplicated.** No change to `steps.ts`,
`OnboardingTour.tsx`, `GuideTour.tsx`, the scenes or the step lists. In detail:

- `NavTabs.tsx` (`nav-*`), `SessionTabs.tsx` (`tab-*`), `SessionWorkspace.tsx` (`workspace-back`)
  and the `new-session` button in `App.tsx` are untouched. Only `onChange` handlers in `App` change.
- `CollectionPage.tsx` keeps `collection-totals`, `collection-unsettled`, `collection-outstanding`
  and `collection-done` on the same elements. Only its open-card state moves to a prop.
- `PracticeCollectionScene` keeps its markup. K2's Beach trip still starts expanded, so the
  expanded-card targets in K2 are present as before.
- Tour steps still navigate with `tourNavigate` (no history), and every step's target is on the
  screen it shows (AC-BH10.9). A tutorial's own entry carries its starting screen's path, never a
  practice screen.

Run after the change: `src/components/onboarding/steps.test.ts`, `targets.test.ts`,
`guides/guides.test.ts` and `dialogs.test.ts`, plus `src/pages/CollectionPage.test.ts`.

## 8. Test plan

### 8.1 Unit tests (Vitest, static, no jsdom)

Write them first. They fail until the modules exist.

**`src/lib/route.test.ts` (new)**

- `screenToPath` for each kind, an id with `/` or `%` encoded, the open card on Collection.
- `parsePath`: `/`, `/collection`, `/collection/<id>`, `/history`, `/history/<id>` (back
  `history`), `/session/<id>/breakdown`; `/history/` → History; `/session/<id>`, `/session/<id>/`,
  `/session/<id>/foo` → Expenses; null for `/session`, `/collection/<id>/extra`, `/index.html`,
  `/foo`, `/Collection`, `/collection/practice_beach`, `/session//expenses`, a bad `%` escape, and
  an id of 201 characters. Accepted: `session_3f9a0c1b2d4e`, a fallback-shape
  `session_l2k3j4abc123x`, and an arbitrary `Ab-9_z` (BR-BH18, AC-BH7.7, AC-BH7.8, AC-BH7.9).
- Round trip: `parsePath(screenToPath(s))` equals `s` for every kind (back `history`).
- `storedScreen` drops `arrival`, `notice`, `previewSettled` and `restored`. `samePlace` is true for
  Collection with and without `arrival` and false for two different open cards.
- `readEntry`: accepts a valid entry with and without `owner`. Rejects null, a string, `hati: 2`,
  `idx: 1.5`, an unknown kind, a `practice_` id, an unknown tab, `back: 'home'`, `owner: 'x'`.
- **The `vercel.json` allow-list**: read `../../vercel.json` and expect exactly the two rewrites of
  section 6 and the unchanged `ignoreCommand`, so the served paths and `parsePath`'s sections can't
  drift apart (AC-BH13.1 to AC-BH13.3, in part).

**`src/lib/historyNav.test.ts` (new)**

- `fixScreen`: every cell of the table in 5.2, for `load` and `pop` (BR-BH15, BR-BH16, owner Q4,
  AC-BH7.1 to AC-BH7.6). The same object comes back when nothing changes.
- `isStale`: a finished session's tab, a missing session, a missing detail, a missing open card,
  an `owner` entry, and not stale for a draft's tab, a finished detail, `/collection`, Home.
- `decidePop`, one case per rule:
  - `arrived` at `expecting`; `none` at `cur`;
  - `leaveOpen` → `undo` with the exact delta, for −1 and −3 (BR-BH12, AC-BH9.7);
  - a running tour landing on `/` → `accept: true`; landing on `/collection` → `accept: false`
    (AC-BH10.1, AC-BH10.8); a guide landing on its origin → accept;
  - unsaved, a different path → `ask { delta: 1, target: -1 }` for Back, and
    `ask { delta: -1, target: 1 }` for Forward (AC-BH9.1, AC-BH9.5); a jump of 3 (AC-BH9.6); with
    `dialogOpen` → `undo` (AC-BH9.8); the same path → no prompt (AC-BH9.9 by construction:
    `unsaved` is false there);
  - no entry → `show` the parsed path with `write: true`, at `cur - 1`;
  - stale going back with `L > 0` → `skip -1`; stale at `L === 0` → `show` the load-fixed screen with
    `write: true` (AC-BH8.4, AC-BH8.7); stale going forward with `L < top` → `skip 1`, at `L === top`
    → load rule (AC-BH8.2);
  - a finished session's tab after Finish: skip, never `show` it (AC-BH8.1, AC-BH8.5, BR-BH10);
  - `/collection/<id>` for a finished session → `show` with `restored: true`, `write: false`;
    `/history/<id>` for a draft → `show` Expenses, `write: true`;
  - not `loaded` → no skip; the entry is shown as stored;
  - an entry holding `owner` with no tutorial running → `skip` (AC-BH10.3, BR-BH24).
- `releaseBy`: `'back'` when the end path equals `below`, `'replace'` when not (AC-BH10.5,
  AC-BH10.6).

**`src/pages/CollectionPage.test.ts` (updated)**

- The `render` helper passes `onOpenChange: noop`.
- New: with K1's sessions, no `openSessionId` renders no `aria-expanded="true"`, and
  `openSessionId` set to the outstanding card renders exactly one. The page is controlled.

### 8.2 Acceptance criteria → where each is checked

Unit = 8.1. M-n = the manual matrix in 8.3.

| AC | Check |
|---|---|
| AC-BH1.1, 1.2 | M1 |
| AC-BH1.3 | Unit (`samePlace`), M1 |
| AC-BH1.4 | M2 |
| AC-BH1.5 | M1 (scroll), phone and desktop |
| AC-BH1.6 | M3 (phone width) |
| AC-BH2.1, 2.2, 2.3 | M4 |
| AC-BH2.4 | M5 |
| AC-BH2.5, 2.6 | M4 |
| AC-BH2.7 | M6 (offline create) |
| AC-BH3.1 to 3.6 | M7; AC-BH3.6 also unit (stale skip) |
| AC-BH4.1 to 4.6 | M8; AC-BH4.4 needs a refused payment (DevTools, block `/api/payments`) |
| AC-BH5.1 to 5.4 | M9 (address on every screen, dialogs, a guide, the tour) |
| AC-BH6.1 to 6.3 | M10 |
| AC-BH6.4 | M11 (two accounts) |
| AC-BH6.5 | M12 (throttled network) |
| AC-BH6.6 | M4 (refresh with staged items) |
| AC-BH7.1 to 7.10 | Unit (`parsePath`, `fixScreen`), M13 |
| AC-BH8.1 to 8.7 | Unit (`decidePop`), M14 |
| AC-BH9.1 to 9.10 | Unit (`decidePop`), M15 |
| AC-BH10.1 to 10.9 | Unit (`decidePop`, `releaseBy`), M16; AC-BH10.9 also the onboarding tests |
| AC-BH11.1 to 11.5 | M17 |
| AC-BH12.1 to 12.6 | Spike S2, M18 |
| AC-BH13.1 to 13.4 | Unit (`vercel.json`), spike S1, M19 on sit |
| AC-BH14.1 to 14.5 | M20 (real phones, on sit) |

### 8.3 Manual Back/Forward matrix (ui-ux-tester, `npm run dev:full` on port 3000, desktop Chrome and phone width 390 px; then the owner on sit)

Back is Alt+← (Cmd+[ on a Mac), Forward is Alt+→. Check the address after every step.

| # | Steps | Expect |
|---|---|---|
| M1 | Open `/` from a new tab. Collection, History; Back, Back; Forward, Forward. Tap Collection twice. Scroll History down, go Home, Back. | `/collection`, `/history`; Back gives `/collection` then `/`; Forward retraces. The second tap adds no step. History shows at the top. |
| M2 | From `about:blank` type the local URL. Back. | The browser leaves Hati. |
| M3 | Phone width: open the "+" menu on Collection, press Back. | The menu closes with the screen change. |
| M4 | Home → open a draft → Breakdown → Summary; Back ×3. Then Breakdown → Edit item → confirm; Cancel; Back. "← Back to Home", Back. Stage an item, refresh. | `/session/<id>/expenses|breakdown|summary`; Back gives Breakdown, Expenses, Home. After the edit: Breakdown, and Back gives Expenses with no edit open. "← Back to Home" then Back returns to the tab. The refresh shows "Leave site?". |
| M5 | Home lists A then B. Tap B, Back, Forward. | B is first on Home once, and Forward doesn't move it again. |
| M6 | DevTools offline. "+ New Session", create. | Home at `/`; Back doesn't show the failed session. |
| M7 | History → detail; Back. Collection card → View details; Back. Detail → "← History", Back. Refresh a detail reached from Collection. Open `/history/<id>` in a new tab. Delete from a detail; Back. | `/history/<id>`; Back to `/history`. Back to `/collection/<id>` with the card open. Back to the detail. "← Collection" kept after the refresh. "← History" in the new tab. The deleted detail is skipped. |
| M8 | Collection: open A, Back; close A, Back; open A then B, Back; with a refused payment on A, Back then Forward; A open, tap Collection, Back; detail → "Open in Collection", Back. | Exactly AC-BH4.1 to AC-BH4.6. Nothing flickers or remounts (the refused amount stays). |
| M9 | Open Profile, Tutorials, What's new (dev preview), New Session, Join, Finish, a payment form; run a guide; run the tour. | The address is the screen behind; never `practice_`; `/` throughout the tour. |
| M10 | Refresh on every screen in the address table; copy Breakdown's and a card's address into new tabs. | The same screen at the same address; the card is open and scrolled to. |
| M11 | Account B opens A's `/session/…`, `/history/…`, `/collection/…`. | "Session not found", "Session not found", Collection with no card at `/collection`; nothing of A's. |
| M12 | DevTools "Slow 3G", refresh `/session/<id>/breakdown`; then offline, refresh. | The spinner, then Breakdown, with no not-found flash. Offline: the error banner only, the address kept; "Try again" once online opens Breakdown. |
| M13 | Links: a finished session's `/session/<id>/summary` (outstanding and settled); a draft's `/history/<id>` and `/collection/<id>`; a settled `/collection/<id>`; a deleted id's `/session/<id>/expenses`; `/session/<id>`, `/session/<id>/`, `/session/<id>/foo`; `/history/`, `/session`, `/collection/<id>/extra`. Back once after each. | As AC-BH7.1 to AC-BH7.8. Back never lands on the uncorrected address (AC-BH7.10). |
| M14 | Home → draft → tabs → Finish; Back; Forward. A settled finish, then refresh. Visit X's tabs, delete X from Home, Back. Card → detail → mark settled → Back. | As AC-BH8.1 to AC-BH8.6. |
| M15 | Stage 2 items; Back → Stay; Back → Discard, Forward. Edit a saved item via Breakdown, Back, Discard. Back to Breakdown, Forward, stage, Forward. Long-press Back three entries. With the prompt open press Back. Open the in-app prompt (tap Summary), press Back. | As AC-BH9.1 to AC-BH9.9. One prompt at a time. |
| M16 | "Take the tour" on Home and on Collection (via Tutorials → App overview); Back mid-tour; Back again; Forward. Skip and finish runs, then Back. Expenses guide from "Need help?"; Back. Guides ended by Skip, Done, Escape, then Back. "Back to Home" from a guide started on Collection, then Back. Restart a guide inside a guide; Back. | As AC-BH10.1 to AC-BH10.7. Focus on "Need help?" after AC-BH10.4. |
| M17 | `/history?join=<token>`: join, Back. A settled joined card. Cancel the join. `/?join=`. | As AC-BH11.1 to AC-BH11.5. |
| M18 | Signed out, open `/collection/<id>`. Sign in (email+password, email code, Google). Sign up new. `/history?join=`. Sign out. A signs out, B signs in on the same tab, Back. | As AC-BH12.1 to AC-BH12.6. |
| M19 | On sit after the merge: refresh each deep path; `/foo`; `/api/does-not-exist`; check the Network tab for assets. | Hati on every deep path; Vercel's 404 for the two others; no asset served as HTML. sit's Deployment Protection returns to the deep path after its login. |
| M20 | On sit, an Android phone (back gesture, also with Profile open) and an iPhone (edge swipe, also with staged items). | AC-BH14.1 to AC-BH14.3; layouts unchanged (AC-BH14.5). |

### 8.4 Spikes: first, before the rest of the build, reported back

**S1. `vercel dev` and the rewrite.** Add the `vercel.json` rewrites, run `npm run dev:full`, and
load each of `/collection`, `/collection/x`, `/history`, `/history/x`, `/session/x/expenses`
directly (signed in; the app itself isn't built yet, so it's Home at a deep path). Check that the
page loads, that the Network tab shows `/src/main.tsx`, `/@vite/client` and
`/node_modules/.vite/...` served as JavaScript (not `index.html`), and that `/api/sessions` still
answers. Note what `/foo` does locally; Vite's own SPA fallback may serve the app there, which is
acceptable locally because the 404 rule is for deployed environments.

- **If it fails:** stop and report before building the rest, with what you saw. Don't add a
  catch-all rewrite, a Vite plugin or a middleware: the owner chose the allow-list (OA-Q4).
  Deployed behaviour can only be confirmed on sit after the owner merges, because `ignoreCommand`
  builds no preview for a feature branch (M19).

**S2. Clerk's post-sign-in redirect.** Add the two `SignIn` props, run `npm run dev:full`, and from a
signed-out `/collection/x`: (a) sign in with email and password, (b) sign up with an email code,
(c) sign in with Google. Expect to land on `/collection/x` each time (Home at that address until
the app is built). Also try `/history?join=<any token>`, expecting `/history` and the stash kept.

- Use a test account the owner knows about, and say which you created. Sign-up creates a user
  row on the shared Neon `main`. Never delete it or anything else there. If you can't complete
  Google sign-in yourself, leave row (c) to the owner and say so.
- **If (a) or (b) lands on `/`:** try `forceRedirectUrl` and `signUpForceRedirectUrl` with the same
  value (also on `SignInProps`, no new dependency), and say which worked.
- **If (c) loses the path,** or nothing works: build the rest anyway, since the redirect is
  isolated in `SignedOutScreen`, and report it as an open item for the owner with what Clerk did.
  Don't change `routing="hash"`, ClerkProvider settings or the Clerk dashboard without the owner.

### 8.5 Done means

`npm run lint`, `npx tsc -b`, `npm test` (including the onboarding tests in section 7) and
`npm run build` pass, with real results reported. The spikes are reported, and M1 to M18 pass
under `npm run dev:full` at desktop and phone width. M19 and M20 follow on sit.

## 9. Documentation impact (for the documentation-engineer, when the owner asks)

- `README.md`: navigation is no longer state-only. Describe the addresses, `src/lib/route.ts` and
  `historyNav.ts`, that `navigate(next, mode)` is the one way to change screen, and the
  `vercel.json` rewrites (and that a new top-level section needs both a `parsePath` case and a
  rewrite).
- The Obsidian user guide: Back and Forward, addresses you can bookmark or share, sign-in returning
  to the link, and Back during the tour or a guide ending it.
- The Obsidian technical docs: the `history.state` shape, the tour and guide entries, and the
  failed-load rule.
- `docs/mobile-breakpoints.md`: no change.

## 10. Tasks (for the fullstack-developer, in order)

0. **Spikes S1 and S2** (8.4): the `vercel.json` rewrite and the two `SignIn` props, then the
   checks. Report the results. Stop only as 8.4 says.
1. **`src/lib/route.ts`.** Write `route.test.ts` first (it fails), then move `RealScreen` (add
   `restored`) and implement 5.1. Check: `route.test.ts` passes, including the `vercel.json` test.
2. **`src/lib/historyNav.ts`.** Write `historyNav.test.ts` first, then `fixScreen`, `isStale`,
   `decidePop` and `releaseBy` (5.2, 5.5, 5.6). Check: it passes.
3. **`CollectionPage` controlled** (5.7), `PracticeCollectionScene`, and the
   `CollectionPage.test.ts` helper and new test. In `App`, pass
   `onOpenChange={(id) => setScreen(…)}` for now, so the build stays green. Check:
   `CollectionPage.test.ts`, `guides.test.ts` and `targets.test.ts` pass.
4. **`App` foundation.** Import `RealScreen`; `startEntry`, `writeEntry`, `cur`, `top`,
   `screenRef`, `navigate`; convert every call site in the 5.3 table; the `collectionMount` key;
   `autoOpen` with `restored`. Check: `tsc -b`; in `dev:full`, M1, M4, M7, M8 work for pushes and
   replaces (Back may still leave Hati until step 6).
5. **Tutorial entries.** `owned`, `startTutorialEntry`, `releaseTutorial`, `guideEnd`,
   `endGuide`'s return value, and the `onDone`/`onEnd` wrappers (5.6).
6. **`popstate`.** The listener, the `onPop` ref, `expecting`, applying each decision (5.5), and
   `endTutorial` (5.6).
7. **Pending leave.** `pendingTutorial` → `pendingLeave`, `bypass`, and Discard's `go` (5.8).
8. **Load fix-ups and gating.** `settling`, `fixPending`, and the `waiting` gate (5.4).
9. **Checks.** `npm run lint`, `npx tsc -b`, `npm test`, `npm run build`; then M1 to M18 under
   `npm run dev:full` at desktop and 390 px. Give the owner the local URL and the branch.

## 11. Risks and effort

| Risk | Guard |
|---|---|
| Async history races: a double Back during the undo, a `go` the user overtakes, a tutorial entry used up twice (AB-R1) | One pure `decidePop` with a case per rule; `expecting` by idx, cleared by any other decision; `owned` cleared before any traversal; M15 and M16 exercise the races. |
| `vercel dev` rewrites (AB-R3) | Spike S1 first; stop on failure. |
| Clerk's redirect after sign-in (AB-R2) | Spike S2 with fallbacks; isolated in `SignedOutScreen`. |
| sit rewrite or Deployment Protection behaves differently from local | M19 straight after the owner merges. If deep paths 404 there, the owner decides between a quick fix and reverting the merge. Nothing goes past sit until M19 passes. |
| Chrome skips entries pushed without a user action (AB-R4) | Every push follows a click, except one rare case accepted in 5.3. Programmatic moves replace. |
| Collection remounting and losing a refused form (AB-R5) | The `collectionMount` key; M8; a unit test that the page is controlled. |
| Not-found flashing during or after a failed first load (AB-R6) | `waiting` gate and `settling`; M12. |
| Entries Hati didn't write that sit above the current one (a hash typed into the address bar) are numbered as if below | Accepted (1.1). The screen is still the path's, and the worst case is a skip direction that's wrong once. |
| Desktop Back with a dialog open on Expenses with unsaved work does nothing | Deliberate (5.5 rule 5): the work is kept and dialogs never stack. |

**Size: large.** About 250 lines across two new `src/lib` modules with roughly 70 test cases, about
200 changed lines in `App.tsx`, about 40 in `CollectionPage.tsx`, and small edits elsewhere. **Risk:
medium.** The logic is new and asynchronous but contained in one pure function. Money and data are
untouched.

## 12. Decisions for the user

None open. Everything above follows the settled intake, the owner's answers and the requirements.
Two refinements of the brief are worth the owner knowing about when approving; neither changes an
owner decision:

1. **Session ids in the address** are carried with `encodeURIComponent` and checked only for being
   readable, at most 200 characters and not `practice_`, instead of matching the `session_` shape.
   This meets BR-BH18 without reading any data on Neon `main`.
2. **Tutorial entries carry `owner`** in `history.state`, and an entry is used up by going back when
   the tutorial ends where it started, or replaced otherwise. That includes "Back to Home" from a
   guide started on Home, where the brief said replace. It avoids two identical Home entries, and
   makes a later Forward skip a used-up tutorial entry instead of showing the same screen again.

## 13. Addendum, 2026-12-03: two fixes after the tester's review

Both are owner-approved and change nothing else. Session ids stay in the address as they are.

**A. No dead Back or Forward presses.** A press never lands on a screen identical to the one it
left (same `storedScreen`, so transient fields such as `arrival` and `restored` don't count).
`decidePop` takes the real screen on view as `shown` (it replaces `shownPath`) and compares each
landed entry with it:

- A stale entry or an entry that only repeats `shown` is skipped in the same direction while
  there's somewhere to skip to (`step < 0 ? L > 0 : L < top`). This covers Home → Home and
  History → History after skipping a deleted session's entries.
- With nothing left to skip to, going back shows the entry as before (idx 0 is the way out of
  Hati). Going forward at the end of the stack the browser is put back with `undo`, so Forward
  never lands on a copy of the screen it left. This also covers a used-up tutorial entry left
  ahead (rule 7's end-of-stack case, 5.6) and the entry a failed create leaves.
- A create that fails from Home no longer replaces the session's entry with a second Home. The
  entry becomes Home and App goes back to the Home entry under it (`failedCreateBy` in
  `historyNav.ts`), with `expecting` set so the pop is recognised. From any other screen it is
  still a replace with Home, as in 5.3 row 4.
- "← History" after a deleted detail needed no change of its own: History, detail, delete and
  "← History" push History again, and Back from it skips the deleted detail (stale) and now
  also the History entry that repeats it.

- `skip` no longer sets `cur` (5.5 said it did). `cur` stays on the entry whose screen is on view
  until a `show`, so an `undo` at the end of a skip chain, or a prompt, measures its way back to
  that entry. Found by hand: with `cur` moved, the put-back returned to the skipped entry and left
  a deleted session's address on screen.

The tests are in `src/lib/historyNav.test.ts` (the new "only repeats the screen on view" group and
`failedCreateBy`).

**B. The address follows a card that leaves Collection while open.** `CollectionPage` has an effect
that calls `onOpenChange(null, 'fix')` when the open card is settled and none of its payments is
in flight, or is no longer in the list (Stop tracking), after the landing has run. `App` turns that
into a replace with Collection and no card open: no new Back step, and nothing changes on screen,
because the card is already gone. A payment's confirmation changes no state that effect watches, so the settled card is also
handled in the existing `confirmedPaid` effect, where the confirmation is already seen. The rule is `openCardGone` in `src/lib/collection.ts`
(tested in `collection.test.ts`). A settled card is not believed while a payment is in flight,
for the reason `announcesSettled` gives: a refusal puts the card back and it must still be the
open one. A Stop tracking that fails brings the card back closed, because it was optimistic.
