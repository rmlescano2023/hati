# Finish downloads the SOA: technical spec

Branch: `finish-downloads-soa` (from `origin/main` 47f50b4). Requirements:
[`finish-downloads-soa-requirements.md`](./finish-downloads-soa-requirements.md) (AC-1.1 to AC-5.10,
BR-1 to BR-10, A1 to A26), with the owner's answers of 2026-12-01: no What's new entry, the Summary
button stays "Finish Session", A11 (navigate first) confirmed, and the A17 row order.

## 1. Summary

Five owner requests, built as one change:

1. Summary loses its own Download SOA. Finish Session's dialog becomes "Finish Session and Download
   SOA?", and confirming always downloads the SOA.
2. Finishing mints the invite link once the close has saved, so that SOA carries the QR. The
   download runs in a small background job outside Summary, which outlives the move to Collection,
   and the landing screen shows its progress.
3. An open Collection card's actions share one row: Mark all as paid, View details, ↓ Download SOA,
   Share with members. Each button is a quarter of the row on desktop, and the grid has two columns
   on a phone.
4. History detail's Delete session gets a visible button surface.
5. Share with members gets Save QR: a canvas PNG of the QR with the session title under it. It
   opens the share sheet on touch phones that can share files, and downloads the PNG elsewhere.

No schema, API, money or dependency change.

### Spec assumptions (settled here, none needs an answer)

- **S1 Row order.** A17 (the owner's order) governs. AC-3.1 and AC-3.5 still list the old order in
  their text. Read them as: desktop is Mark all, View details, Download SOA, Share. A 4-button phone
  grid is Mark all and View details in row 1, then Download SOA and Share in row 2. Every other
  condition in those ACs stands.
- **S2 Finish file name.** The finish SOA's suffix is `new Date().toISOString().slice(0, 10)`, taken
  at Confirm. `closeSession` stamps `closedAt` with `new Date().toISOString()` in the same tick, so
  this is the same UTC date that the card's Download SOA uses (`closedAt.slice(0, 10)`, A15). The
  only exception is a confirm that lands within a millisecond of UTC midnight, which is accepted.
- **S3 Where outcomes show.** A finish outcome (no QR, or PDF failed) shows only while a screen
  that displays it is mounted. If the job ends while nobody is looking (AC-1.8), the outcome is
  dropped silently. This is how A16's "until the user leaves that screen" is implemented.
- **S4 Lone buttons.** A row that holds only Mark all keeps today's markup and look exactly (the
  practice card, AC-3.10). Any row with at least one of View details, Download SOA or Share uses the
  new grid. A row with only Share appears only when `onViewDetails` is absent, which happens in
  tests, never in the app. It is laid out by the same rule, as one quarter-width button centred.
- **S5 Delete style.** It uses `variant="danger"`, whose faint border and text colour are exactly
  A9's, plus a `--surface2` background override. That is less CSS than restyling a ghost button.
- **S6 Save QR readiness.** The PNG is drawn as soon as the link loads, so the tap can call
  `navigator.share` straight away (iOS needs the call inside the tap). Save QR is disabled only
  while the link is updating (A24). A tap in the few milliseconds before the PNG exists downloads
  instead of sharing.

## 2. Layers touched

| Layer | File | Change |
|---|---|---|
| Client state | `src/context/SessionsStoreContext.tsx` | `closeSession(sessionId, me, onSettled?)`: passes `onSettled` through to `updateSession` (which already forwards it to `mutateSession`). Update the type's doc comment. |
| Client state | `src/context/AppDataContext.tsx` | `closeSession: (me, onSettled?) => void`, forwarded to the store. Remove `name` from `AppDataValue` and from the provider value: Summary's export was its only reader (an orphan this change creates). |
| Lib (new) | `src/lib/finishSoa.ts` (+ `finishSoa.test.ts`) | `runFinishSoa` (the sequencing) and `createFinishSoaJobs` (a tiny per-session status store). Pure: no React, no DOM, no fetch. |
| Hook (new) | `src/hooks/useFinishSoa.ts` | The app's one `finishSoaJobs` instance and `useFinishSoa(sessionId)`, built on `useSyncExternalStore`. |
| Lib (new) | `src/lib/qrImage.ts` (+ `qrImage.test.ts`) | Pure layout helpers for the QR PNG: `qrImageScale`, `wrapTitle`. |
| Lib | `src/lib/soaName.ts` (+ `soaName.test.ts`) | Extract the cleaning in `soaFileName` into `fileSafeName(name)`, and add `qrFileName(name, date)`. `soaFileName`'s output is unchanged. (Round 10 later dropped the date from named files; see `join-from-collection.md` section 15g.) |
| Lib (new) | `src/lib/downloadBlob.ts` | `downloadBlob(blob, fileName)`: the temporary `<a download>` click and the delayed revoke, moved out of `downloadSoa` so Save QR reuses them. |
| PDF | `src/pdf/downloadSoa.ts` | Call `downloadBlob(blob, soaFileName(...))` in place of its inline anchor code. Fix the `inviteUrl` doc comment ("only History passes it" is stale). |
| App | `src/App.tsx` | `startFinishSoa(session, closeSaved)` next to `inviteUrlFor`. `SessionWorkspace`'s `onClosed` receives `closeSaved` and starts the job before `setScreen`. |
| UI | `src/components/layout/SessionWorkspace.tsx` | `onClosed: (closeSaved: Promise<boolean>) => void` (type only; it is passed straight through). `PracticeExpenses`'s `() => {}` still type-checks. |
| UI | `src/pages/SummaryPage.tsx` | Remove `ExportSoaButton` (import and element) and `name` from the `useAppData()` destructuring. Retype `onClosed`. |
| UI | `src/components/summary/CloseSessionButton.tsx` | New hint, a double-confirm guard, `closeSaved` promise, `onClosed(closeSaved)`. Replace the stale "Not awaited" comment. |
| UI | `src/components/summary/FinishSessionDialog.tsx` | New title, body and confirm label (A12). |
| UI | `src/components/summary/ExportSoaButton.tsx` + `.module.css` | Remove the `'block'` layout, its `hint` prop and its CSS (orphans). `'card'` renders the button and its messages as siblings, with no wrapper. Add a `sessionId` prop to follow a finish job. |
| UI | `src/components/collection/CollectionCard.tsx` + `.module.css` | The merged actions row, plus `FinishSoaLine` on a Needs setup card. Remove `.withShare`, `.share`, `.shareRow` and the sibling divider rules. |
| UI | `src/pages/HistoryDetailPage.tsx` + `.module.css` | Delete: `variant="danger"` plus the surface override. Pass `sessionId` to its `ExportSoaButton`. |
| UI | `src/components/collection/InviteMembersDialog.tsx` + `.module.css` | The line above the QR, then one centred row of Save QR and Copy invite link at one width, no visible link text unless copying fails, and an accent flash on Copied (owner feedback round 2, 2026-12-01; round 1 put them under the caption and the link text). |
| UI (new) | `src/components/collection/saveQr.ts` | DOM side of the QR PNG: `makeQrPng`, `canShareFile`. |
| Tour | `src/components/onboarding/steps.ts` | The `tab-summary` step's `content` (A12). Its target is unchanged. |
| Tests | see section 8 | |

Existing code to reuse, by name: `mutateSession`'s `onSettled` (`src/hooks/useServerSessions.ts`,
`createSaveConfirmations` in `src/lib/writeQueue.ts`), `WRITE_TIMEOUT_MS` (`src/lib/writeQueue.ts`),
App's `inviteUrlFor`, `downloadSoa`, `soaFileName`, `everyLinePaid` (`src/lib/collection.ts`),
`isPracticeId` (`src/lib/practiceId.ts`), `sortNames` (`src/lib/format.ts`), `encodeQr` and `qrPath`
(`src/lib/qr.ts`), `sessionDisplayTitle` (`src/lib/sessionLabel.ts`), `Button` variants, and the
`.markAll` divider class.

## 3. Data model

None. No schema change, and no stored field is added or changed.

## 4. API contract

None. `POST /api/invites { sessionId, reset: false }` is used exactly as `inviteUrlFor` uses it
today. The only change is when it is called (section 5.1).

## 5. Business logic

### 5.1 The finish flow, end to end

```
Confirm ─► CloseSessionButton
             closeSaved = new Promise(resolve => closeSession(me, resolve))
             profile.remember(...)            (unchanged)
             onClosed(closeSaved)
        ─► App.onClosed(closeSaved)
             startFinishSoa(sessionSnapshot, closeSaved)   ← job starts, status 'preparing'
             scrollTo(0,0); setScreen(collection, arrival 'finish')   ← navigates at once (A11)
        ─► job (runs outside React, survives Summary unmounting):
             needsLink?  ── no ──────────────────────────────┐
                 │ yes                                       │
             wait closeSaved, capped at WRITE_TIMEOUT_MS      │
                 │ true            │ false / 30 s            │
             inviteUrlFor(id)      │ (no invite request)     │
                 │                 │                         │
             downloadSoa({ …, inviteUrl })  ◄────────────────┘
             outcome: withQr | noQr | noLinkNeeded | failed
```

**`closeSaved`.** `closeSession`'s `onSettled` comes from `mutateSession`. It hears true once the
server has accepted a save that carries the close, and false on a reported failure or a no-op. The
wait is registered before the save is queued, so it always joins the save that carries the close,
even when an earlier save is still in flight. That ordering is what AC-2.3 needs: the server's row
is `closed` before `POST /api/invites` is sent. `queue.settled()` isn't used, because it resolves
on failure too and can't tell the two apart.

**`src/lib/finishSoa.ts`**:

```ts
export type FinishSoaOutcome = 'withQr' | 'noQr' | 'noLinkNeeded' | 'failed';
export type FinishSoaStatus = 'preparing' | FinishSoaOutcome;

/** Never rejects. */
export async function runFinishSoa(args: {
  /** False for a session with nothing to collect (BR-4) or a practice session (A5). */
  needsLink: boolean;
  /** Resolves true once the server has accepted the save that closes the session. */
  closeSaved: Promise<boolean>;
  /** Resolves the invite URL, or null when it can't be had. */
  getInviteUrl: () => Promise<string | null>;
  /** Builds and downloads the PDF; rejects when the PDF can't be made. */
  download: (inviteUrl: string | undefined) => Promise<void>;
  /** How long to wait for `closeSaved`; WRITE_TIMEOUT_MS by default (A13). */
  closeWaitMs?: number;
}): Promise<FinishSoaOutcome>;
```

The rules, in order:

1. If `needsLink` is false, skip to step 4 with no URL, and the outcome is `noLinkNeeded`.
2. Race `closeSaved` against a `closeWaitMs` timer that resolves false. Clear the timer once the race
   settles. On false, there is no URL and no invite request is made (AC-2.4).
3. On true, `await getInviteUrl()`. A rejection counts as null. `useInvites` already applies its own
   30 s deadline to the request.
4. `await download(url ?? undefined)`. A rejection gives `failed`, whatever happened to the link.
5. Otherwise the outcome is `noLinkNeeded` when no link was needed, `withQr` when there's a URL, and
   `noQr` when there isn't.

`createFinishSoaJobs()` returns:

```ts
{
  /** Runs `run` unless this session already has a job preparing; returns whether it started. */
  start(sessionId: string, run: () => Promise<FinishSoaOutcome>): boolean;
  status(sessionId: string): FinishSoaStatus | null;
  /** Returns the unsubscribe. */
  subscribe(sessionId: string, listener: () => void): () => void;
  /** Forgets a finished outcome (not a running job), e.g. when Download SOA is tapped. */
  dismiss(sessionId: string): void;
}
```

It keeps two maps: `statuses` (sessionId to status) and `listeners` (sessionId to a Set).

- `start` sets `preparing`, notifies, then calls `run()`. It takes a factory rather than a promise,
  so a refused second start never begins a second download (AC-1.10). When the promise settles
  (a rejection counts as `failed`), it checks for listeners. With none, it deletes the entry (S3).
  Otherwise it stores the outcome. Either way it notifies.
- `subscribe` adds the listener. Its unsubscribe removes it, and when the set is left empty, it
  deletes the set and deletes any status that isn't `preparing`.
- `dismiss` deletes and notifies only when the status is an outcome.

**`src/hooks/useFinishSoa.ts`**:

```ts
export const finishSoaJobs = createFinishSoaJobs();
export function useFinishSoa(sessionId: string | null): FinishSoaStatus | null;
```

The subscribe function is memoised on `sessionId`, and a null id gets a no-op unsubscribe. The
snapshot is `finishSoaJobs.status(id)` (null for a null id). **Pass the same getter as the third
argument (`getServerSnapshot`).** `joinedCards.test.ts` and `guides.test.ts` render these components
with `renderToStaticMarkup`, which throws without it.

**`App.tsx`.** Add this next to `inviteUrlFor`, with a comment saying why it lives here: Summary
unmounts as the app moves on, and the invite request needs Clerk.

```ts
const startFinishSoa = useCallback(
  (session: Session, closeSaved: Promise<boolean>) => {
    finishSoaJobs.start(session.id, () =>
      runFinishSoa({
        needsLink: !isPracticeId(session.id) && !everyLinePaid(session),
        closeSaved,
        getInviteUrl: () => inviteUrlFor(session.id),
        download: (inviteUrl) =>
          downloadSoa({
            members: sortNames(session.members),
            records: session.records,
            name: session.name,
            fileNameSuffix: new Date().toISOString().slice(0, 10), // S2
            inviteUrl,
          }),
      }),
    );
  },
  [inviteUrlFor],
);
```

The `download` closure keeps `ExportSoaButton`'s development warning: it catches, calls
`console.warn('soa: could not create the PDF at finish', err)` under `import.meta.env.DEV`, and
rethrows. In `SessionWorkspace`'s `onClosed`, look up
`sessions.find((s) => s.id === screen.sessionId)` (the pre-close snapshot, whose members, records,
name and empty payments are exactly what the SOA needs). If it's found, call `startFinishSoa`, then
scroll and `setScreen` as today. The job's entry must exist before Collection renders, which is why
it starts first.

**`CloseSessionButton`**:

- Add `const finishing = useRef(false)`. `onConfirm` returns at once if it is set, and sets it
  otherwise. Together with `start`'s guard, this means a double submit gives one close and one
  download (AC-1.10).
- `const closeSaved = new Promise<boolean>((resolve) => closeSession(me, resolve));`
- The `remember` line is unchanged. Then `onClosed(closeSaved)`.
- Replace the "Not awaited" comment with one saying that the session is finished locally at once,
  that the SOA waits for this save in the background (`runFinishSoa`), and that a failed save still
  shows in Collection's alert strip.
- Change the hint to "Locks the numbers, downloads the SOA and starts collecting." The label stays
  "Finish Session" and `data-tour="finish-session"` stays.

**`FinishSessionDialog`**: the title is "Finish Session and Download SOA?". The body is "The numbers
become final and can no longer be edited. The SOA downloads with an invite QR members can scan to
track what they owe. You can track who has paid in Collection, and the session is filed in
History." The submit button reads "Finish & Download SOA". Nothing else changes (the picker,
Remember, Cancel, and the `finish-title` id).

### 5.2 What each landing screen shows

`useFinishSoa(session.id)` drives each of these:

| Landing | `preparing` | `noQr` | `failed` | `withQr` / `noLinkNeeded` |
|---|---|---|---|---|
| Outstanding card (its `ExportSoaButton`, `sessionId` passed) | the button reads "Preparing SOA…", disabled | the existing note | the existing error | nothing |
| Needs setup card (`FinishSoaLine`) | "Preparing SOA…" | "Downloaded without the invite QR, because the link couldn't be loaded. Download it again from View details to include it." | "Couldn't create the SOA. Download it from View details." | nothing |
| History detail (its `ExportSoaButton`, `sessionId` passed) | the button reads "Preparing SOA…", disabled | the existing note | the existing error | nothing |

**`ExportSoaButton`** gets a new optional prop, `sessionId?: string`, documented as: "Follows the
SOA that finishing this session started: its progress and outcome show here." Pull the two existing
strings into module constants (`NO_QR_NOTE` and `PDF_ERROR`). Then:

```ts
const finish = useFinishSoa(sessionId ?? null);
const shownBusy = busy || finish === 'preparing';
const shownNote = note || (finish === 'noQr' ? NO_QR_NOTE : '');
const shownError = error || (finish === 'failed' ? PDF_ERROR : '');
```

`handleClick` first calls `if (sessionId) finishSoaJobs.dismiss(sessionId)`. After that, the
button's own state takes over, and a successful re-download clears the note (AC-2.5). `disabled`
becomes `shownBusy || records.length === 0`, so AC-1.6 holds on both screens.

**`FinishSoaLine`** goes in `CollectionCard.tsx`, as a local function component taking
`{ sessionId }`. It renders `null` when the status is null, `withQr` or `noLinkNeeded`. Otherwise it
renders one `<p role="status">` with the text above. The classes are `styles.detail` while
preparing, `styles.finishNote` for `noQr` and `styles.finishError` for `failed`. It sits in the
Needs setup branch, straight after the `detailsRow` block (or where that block would be). A
practice Needs setup card never has a job, so it renders nothing and the guides' markup is
unchanged.

### 5.3 Money

None. The finish SOA is built from exactly the inputs the card export uses (BR-6). No calculation
changes.

## 6. UI

### 6.1 Summary (phone and desktop)

The page ends with Finish Session and its new hint. There's no Download SOA (AC-1.1). The empty
state is unchanged (AC-1.2).

### 6.2 The open card's actions row

**Markup.** In `CollectionCardBody`, after `markAllShown`, add:

```tsx
const showDetails =
  !inHistory && card.bucket === 'outstanding' && onViewDetails !== undefined && !isPracticeId(session.id);
// Everything after Mark all, in the owner's order (A17): Share, the row's one primary, comes last.
const actions =
  !inHistory && (showDetails || share !== null) ? (
    <>
      {showDetails && (
        <>
          <Button aria-label={`View details of ${title}`} onClick={() => onViewDetails(session.id)}>
            View details
          </Button>
          <ExportSoaButton layout="card" sessionId={session.id} … the props it has today … />
        </>
      )}
      {share}
    </>
  ) : null;
```

The render order becomes:

1. `{!inHistory && markAllShown && <MarkAll … extra={actions} />}`, where `extra={joined ? null :
   share}` is replaced by `actions`. `share` is already null on a joined card.
2. The `UndoSettled` line, unchanged and in the same place.
3. `{!inHistory && !markAllShown && actions !== null && <div className={`${styles.markAll}
   ${styles.actionsRow}`}>{actions}</div>}`. This reuses Mark all's divider. It has no `data-tour`.
4. `{!inHistory && inviteDialog}`, unchanged.

The old `shareRow` block and the Outstanding `detailsRow` block are deleted.

**`MarkAll`.** The row element keeps its `ref`, its `data-tour="collection-mark-all"` and its
`ConfirmDialog` child, unmoved. Only the class changes: it becomes
`${styles.markAll} ${extra ? styles.actionsRow : ''}`, in place of `withShare`. Update the `extra`
doc comment to: "View details, Download SOA and Share, whichever the card offers: after Mark all,
which stays the row's first button." Focus still returns to `row.current?.querySelector('button')`,
which is Mark all (AC-3.13). `ConfirmDialog` returns null while closed, and when open it's a modal
`<dialog>` in the top layer, so it's never a flex item. Remove `className={styles.share}` from
CollectionCard's Share button.

**`ExportSoaButton` `layout="card"`** returns a fragment, with no wrapper `<div>`:

```tsx
<>
  <Button onClick={handleClick} disabled={disabled}>{shownBusy ? 'Preparing SOA…' : '↓ Download SOA'}</Button>
  {shownNote && <p role="status" className={`${styles.note} ${styles.rowMessage}`}>{shownNote}</p>}
  {shownError && <p className={`${styles.error} ${styles.rowMessage}`}>{shownError}</p>}
</>
```

This puts the button straight into the row as a flex item, and the messages drop under the whole
row (A19, AC-3.7). It also means the row element contains no nested `</div>`, which the existing
row-slicing tests rely on.

**CSS, in `CollectionCard.module.css`.** Replace the `.withShare` block (and its "Mark all on the
left and Share on the right" comment), `.share`, `.shareRow`, `.markAll + .shareRow`,
`.markAll + .detailsRow, .shareRow + .detailsRow`, and the phone rules for
`.withShare > button, .shareRow > button` and `.share`, with:

```css
/* An open card's actions in one row: Mark all as paid, View details, Download SOA and Share with
   members, each a quarter of the row. Fewer buttons keep that width and are centred as a group.
   A message from Download SOA takes a line of its own under them (finish-downloads-soa item 3). */
.actionsRow {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
}

.actionsRow > button {
  flex: 0 0 calc((100% - 3 * 8px) / 4);
  min-width: 0;
  /* Button keeps a label on one line everywhere else. Here the width is fixed, so a long label
     wraps inside it rather than overflowing (A20). */
  white-space: normal;
  line-height: 1.25;
  text-align: center;
}

/* What became of the SOA finishing started, on a Needs setup card (A16). */
.finishNote {
  font-size: 12px;
  line-height: 1.4;
  color: var(--warn-text);
  overflow-wrap: anywhere;
}

.finishError {
  font-size: 12px;
  color: var(--danger-text);
}
```

Inside the existing `@media (max-width: 640px)` block that held the `.withShare` rule:

```css
  /* Two equal columns: 2×2 for four, 2 + 1 centred for three, one row of two for two. */
  .actionsRow > button {
    flex-basis: calc((100% - 8px) / 2);
    min-height: 44px;
  }
```

In `ExportSoaButton.module.css`, remove `.wrap`, `.wrap > button` (both copies), `.hint`, `.card`
and `.card > .note, .card > .error`. Add:

```css
/* A message from the card's Download SOA: a full line of its own, under every button in the row. */
.rowMessage {
  flex: 0 0 100%;
  order: 1;
}
```

Keep `.detailsRow` and its phone rules: the Needs setup card still uses them for View details
alone (AC-3.11). Its comment becomes "View details on a Needs setup card, in a row of its own", and
the phone comment becomes "Full width on a phone".

**What this gives:**

| Buttons | Desktop (641 px and up) | Phone (640 px and below) |
|---|---|---|
| 4 (own, something open) | one row, four quarters, spanning the body | 2×2: Mark all and View details, then Download SOA and Share |
| 3 (own, no Mark all) | View details, Download SOA, Share: quarters, centred | View details and Download SOA, then Share, half-width and centred |
| 3 (joined, something open) | Mark all, View details, Download SOA: quarters, centred | Mark all and View details, then Download SOA, centred |
| 2 (joined, nothing of mine open) | View details and Download SOA: quarters, centred | one row of two halves |
| 1 (practice, Mark all only) | today's `.markAll` row, unchanged | unchanged |

Equal heights within a line come from flex's default `align-items: stretch` (AC-3.6). A busy label
can't change a button's width, because the basis is fixed and the label wraps (AC-3.8). The only
primary in the row is Share. Tab order is the DOM order, which matches the visual order (AC-3.13).

### 6.3 History detail

- **Delete session**: `variant="ghost"` becomes `variant="danger"`. `size="lg"`, `className`,
  `aria-label` and the confirm flow are unchanged. In the CSS, replace `.delete { color: … }` and its
  comment with:

  ```css
  /* Delete is the destructive action beside the others: the default button surface, so its shape
     shows against the page, with Button's danger text and faint danger edge. `.header` lifts these
     over Button's own `.danger` and hover rules (finish-downloads-soa item 4). */
  .header .delete {
    background: var(--surface2);
  }

  .header .delete:hover:not(:disabled) {
    background: var(--danger-bg);
    border-color: var(--danger);
  }
  ```

  The contrast of `--danger-text` (#f09287) is about 6.5:1 on `--surface2` and about 7:1 on
  `--danger-bg` (AC-4.2). The width (`.secondary`) and the phone rule `.header .actions button` are
  unchanged (AC-4.4).
- Its `ExportSoaButton` gets `sessionId={session.id}` (section 5.2).

### 6.4 Share with members: Save QR (`InviteMembersDialog`, used by both the card and History detail)

**Pure helpers, `src/lib/qrImage.ts`:**

- `QR_IMAGE_MIN_PX = 720`.
- `qrImageScale(moduleCount: number, quiet = 4): number` returns
  `Math.ceil(QR_IMAGE_MIN_PX / (moduleCount + 2 * quiet))`, a whole number of pixels per module
  (A22).
- `wrapTitle(text, maxWidth, measure: (s: string) => number, maxLines = 2): string[]` splits on
  whitespace and fills lines greedily. A single word wider than `maxWidth` is broken by code point.
  When more than `maxLines` lines would be needed, it keeps the first `maxLines` and trims the last
  one, by code points, until `measure(line + '…') <= maxWidth`, then appends `…`. An empty text
  returns `[]`.

**`src/lib/soaName.ts`:**

- `fileSafeName(name: string | null): string` is the existing cleaning, moved out of
  `soaFileName`: NFC, then runs of characters other than letters, numbers, marks and underscores
  become one hyphen, then leading marks are stripped, hyphens trimmed, and the result cut to 40
  code points. It returns `''` when nothing usable is left.
- `soaFileName` becomes `const s = fileSafeName(name); return s ? `Hati-SOA-${s}-${suffix}.pdf` :
  `Hati-SOA-${suffix}.pdf``, with exactly the same output as before. (Superseded in owner feedback
  round 10: a named file is now `Hati-SOA-<name>.pdf`, with no date; see `join-from-collection.md`
  section 15g.)
- `qrFileName(name: string | null, date: string): string` returns `Hati-QR-<clean>.png`, or
  `Hati-QR-<date>.png` when the cleaned name is empty (A22).

**DOM side, `src/components/collection/saveQr.ts`:**

```ts
/** The invite QR with the session's title under it, as a PNG file (A22). */
export async function makeQrPng(text: string, title: string, fileName: string): Promise<File>;
/** A touch-first device whose browser can share this file (A21). */
export function canShareFile(file: File): boolean;
```

`makeQrPng`:

1. `matrix = encodeQr(text)`, `size = matrix.length + 8`, `scale = qrImageScale(matrix.length)`,
   `qrPx = size * scale`, `quietPx = 4 * scale`.
2. Measure on a throwaway 2D context with
   `font = "600 40px 'DM Sans', system-ui, -apple-system, sans-serif"`. Then
   `lines = wrapTitle(title, qrPx - 2 * quietPx, (s) => ctx.measureText(s).width)`.
3. The canvas is `qrPx` wide and `qrPx + lines.length * 52 + quietPx` tall. Fill it white. With
   `ctx.scale(scale, scale)`, `ctx.fill(new Path2D(qrPath(matrix)))` in `#000` (this reuses
   `qrPath`, quiet zone included). Reset the transform. Draw each line in `#111111`, `textAlign =
   'center'`, `textBaseline = 'top'`, at `x = qrPx / 2`, `y = qrPx + i * 52`. The text sits below
   the QR's own quiet zone, so it never eats into it.
4. `canvas.toBlob(…, 'image/png')`, wrapped in a promise that rejects on a null blob. Return
   `new File([blob], fileName, { type: 'image/png' })`.

`canShareFile` returns `window.matchMedia('(pointer: coarse)').matches && typeof
navigator.canShare === 'function' && navigator.canShare({ files: [file] })`.

**In `InviteMembersDialog`:**

- `fileName = qrFileName(session.name, (session.closedAt ?? session.createdAt).slice(0, 10))`.
- State: `const [qr, setQr] = useState<{ link: string; file: File } | null>(null)`, then
  `const qrFile = qr !== null && qr.link === link ? qr.file : null`. Deriving it from the current
  link means a reset can never save the old QR (AC-5.7). Add `const [saveError, setSaveError] =
  useState<string | null>(null)`.
- Effect on `[link, title, fileName]`: when `link !== null`, call `makeQrPng(link, title, fileName)`.
  On success, `setQr({ link, file })` if the effect is still current (a local `live` flag cleared in
  the cleanup) and `alive.current` is true. A failure is ignored here, and the tap retries.
- The handler (the `async` function's first await is `navigator.share`, so the call happens inside
  the tap):

  ```ts
  const saveQr = async () => {
    if (link === null) return;
    setSaveError(null);
    if (qrFile !== null && canShareFile(qrFile)) {
      try {
        await navigator.share({ files: [qrFile], title }); // A23: file and title only
        return;
      } catch (err) {
        // Dismissing the sheet is a choice, not a failure (AC-5.3). Anything else falls back.
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }
    try {
      downloadBlob(qrFile ?? (await makeQrPng(link, title, fileName)), fileName);
      setNote('QR image downloaded');
    } catch {
      setSaveError("Couldn't save the QR. Try again.");
    }
  };
  ```

- Markup (owner feedback round 2, 2026-12-01, replacing round 1's): inside `link !== null &&
  !loading`, the `<figure>` holds the `<figcaption>` first, "Scan this QR code to join the session." (owner feedback round 5, 2026-12-01), then the `<QrCode>`.
  After the figure comes a centred `<p className={styles.qrCaption}>` (the figcaption's style),
  "Not together? Send the QR or the invite link instead.", so the two lines sit around the QR
  (owner feedback round 4, 2026-12-01, splitting round 3's single line). After the paragraph comes
  `<div className={styles.buttonRow}>` with Save QR on the left and Copy on the right, both
  `className={styles.rowButton}` and `disabled={updating}`; Copy reads `copied ? 'Copied' : 'Copy
  invite link'` and adds `styles.copied` while `copied`. `{saveError}` and `{copyError}` follow the
  row, centred (`.actionError`). The link `<p ref={linkEl} className={styles.link}>` is no longer
  always rendered: it shows only when `copyError !== null`, under the error. Since it isn't mounted
  when the copy fails, a `useEffect` on `copyError` selects it with `selectAllChildren` once it
  renders. The error reads "Couldn't copy. Select the link below and copy it yourself." The
  `.updating` dimming on `.linkBlock` still covers the figure, the row and the errors, and the
  `note` live region still announces "Link copied" and "QR image downloaded".
- CSS: `.buttonRow { display: flex; justify-content: center; gap: 8px; }` and `.rowButton { flex:
  0 1 9.5rem; min-width: 0; padding-inline: 8px; }`. 9.5rem (152px) fits "Copy invite link" and
  "Copied" without resizing, and at 360px the two shrink to half the row each, staying on one
  line. `.copied` runs `@keyframes copiedFlash` for 0.5s (`from` the accent state, `--accent-bg`,
  `--accent` and `--accent-text`, to the button's own colours). Under `prefers-reduced-motion:
  reduce`, `.copied` has `animation: none` and holds the accent colours, with the hover state
  spelled out so the button's hover colour can't override it. Round 1's `.actionButton` is
  replaced by `.rowButton`; `.actionError` stays, for the centred errors.

`navigator.share` and `navigator.canShare` with `files` are in TypeScript's DOM lib, so no type
shims are needed.

## 7. Onboarding tour impact

- **First-run tour.** The `tab-summary` step's `content` becomes "Summary works out who pays whom,
  cancelling debts that run both ways. When the numbers are final, finish the session: it downloads
  the statement as a PDF and starts collecting." The target and screen are unchanged (AC-1.11).
- **`data-tour="finish-session"`** stays on Finish Session.
- **`data-tour="collection-mark-all"`** stays on `MarkAll`'s row `<div>`, the same element in the
  same place in the source. View details, Download SOA and Share become children of that element on
  a real card. AC-H4.1 of joined-sessions-4 ("never inside the target") is superseded on purpose
  (A7). The target is still declared once in `CollectionCard.tsx`, and that file still has exactly
  two `data-tour` attributes. The non-Mark-all row has none.
- **The Collection guide's practice card** has Mark all only: `share` is null for a practice id,
  and `showDetails` is false for a practice id (and the guide passes no `onViewDetails`). So
  `extra` is null, the row has no `.actionsRow`, and its markup, size and highlight box are exactly
  today's (AC-3.10). `FinishSoaLine` renders nothing on practice cards. The Expenses guide never
  shows Summary.
- Run `steps.test.ts`, `targets.test.ts` and `guides/guides.test.ts`.

## 8. Test plan

Static tests only, run by Vitest in a node environment, with no jsdom. Where a rule can be tested
before it's built, write the test first.

### New

| File | Tests | Covers |
|---|---|---|
| `src/lib/finishSoa.test.ts` | `runFinishSoa`: (a) `getInviteUrl` isn't called until `closeSaved` resolves true (use deferred promises and assert the call order), then `download` gets the URL and the outcome is `withQr`; (b) `closeSaved` false gives no `getInviteUrl` call, `download(undefined)` and `noQr`; (c) with `vi.useFakeTimers()`, a `closeSaved` that never resolves gives, after `WRITE_TIMEOUT_MS`, no `getInviteUrl` call, `download(undefined)` and `noQr`; (d) `getInviteUrl` resolving null, or rejecting, gives `noQr`; (e) `needsLink` false gives neither a wait nor a `getInviteUrl` call, and `noLinkNeeded`; (f) `download` rejecting gives `failed`. `createFinishSoaJobs`: `start` sets `preparing` and notifies; a second `start` while preparing returns false and never calls its `run`; an outcome is kept while subscribed and dropped when nobody is subscribed; the last unsubscribe drops an outcome but keeps `preparing`; `dismiss` drops an outcome but not `preparing`; a rejected `run` gives `failed`. | AC-1.5, AC-1.8, AC-1.10, AC-2.3 (ordering), AC-2.4, AC-2.5, AC-2.7, BR-2, BR-3, BR-4, A13, S3 |
| `src/lib/qrImage.test.ts` | `qrImageScale`: a whole number, with `(n + 8) * scale >= 720`, for the module counts of versions 1 to 10. `wrapTitle` with `measure = (s) => [...s].length * 10`: one line; two lines; three lines' worth gives two lines, the second ending in `…` and fitting; an unbroken long word is broken; empty text gives `[]`. | A22, AC-5.6 |
| `src/components/summary/finishSession.test.ts` | Render `FinishSessionDialog` inside `PracticeProfileProvider` with `renderToStaticMarkup`: it has the A12 title and body, "Finish &amp; Download SOA" (escaped in markup), and Cancel. Source checks: `SummaryPage.tsx` has no `ExportSoaButton`; `CloseSessionButton.tsx` has the new hint and `closeSession(me, resolve)`; `ExportSoaButton.tsx` has no `'block'` layout. | AC-1.1, AC-1.3, AC-1.11 (copy part), A3 |

### Changed

- `src/lib/soaName.test.ts`: add `qrFileName` cases (named, unnamed, nothing usable left, which
  gives the dated form). The existing `soaFileName` cases must pass unchanged, which proves the
  extraction changed nothing. (Round 10 changed the named cases to drop the date.)
- `src/components/onboarding/steps.test.ts`: add one test that the `tab-summary` step's `content` is
  the A12 sentence and its target is still `tab-summary` (AC-1.11).
- `src/components/collection/joinedCards.test.ts`:
  - **"puts View details and Download SOA after Mark all's row, outside the tour target
    (AC-H4.1)"** is replaced, because AC-H4.1 is superseded by A7. The new test, "puts View details,
    Download SOA and Share inside Mark all's row, in the owner's order (A17, AC-3.1, AC-3.9)",
    renders `open(finished('session_own'))`. It asserts that the target appears once, and that the
    slice from the target to the first `</div>` contains, in index order, `Mark all as paid`,
    `View details of Bali Trip`, `↓ Download SOA`, `Share with members`. The row's opening tag
    contains `actionsRow`, and `↓ Download SOA` appears once on the page.
  - **"gives View details and the card export no target of their own"** is replaced, because its
    slice at `styles.detailsRow` now only finds the Needs setup row. It becomes a rendered check:
    an open owned 4-button card's markup has exactly two `data-tour=` attributes (`collection-owed`
    and `collection-mark-all`). The source check `card.match(/data-tour/g)` of length 2 stays.
  - **"leaves the card details row with default buttons beside no primary"** is replaced, for the
    same slice reason. The new test, "keeps Share the row's one primary (A17)", takes the rendered
    4-button row and asserts that it contains `primary` exactly once, inside the Share button's tag.
  - **The 44px phone test**: its `CollectionCard.module.css` selectors become
    `['.otherActions > button', '.actionsRow > button', '.detailsRow button']`, because
    `.withShare` is gone. The "nothing outside the phone blocks asks for 44px" half stays.
  - **New**: "lays out three actions without Mark all (AC-3.2)". Use the US-23 `organizer()`
    fixture, with a full payment from Ben to Ana (so Ana's own lines are paid while Carla's claim
    is waiting), rendered with `page(…, { openSessionId, onViewDetails })`. First assert that
    `buildCard` puts it in `outstanding` with no Mark all, and adjust the fixture if it doesn't.
    There's no
    `collection-mark-all`. One element whose class contains `actionsRow` holds View details,
    Download SOA and Share in that order, and has no `data-tour`.
  - **New**: "gives a joined card Mark all, View details and Download SOA in one row (AC-3.3)".
    Use `open(joined())`: the target's row holds the three in that order, with no Share.
  - **New**: "keeps the practice Mark all row free of the grid (AC-3.10)". Extend the existing
    practice test: the row's opening tag doesn't contain `actionsRow`.
  - **New**: "makes History detail's Delete a danger button on the default surface (AC-4.1)". In
    the rendered History detail, the Delete button's tag contains `danger` and not `ghost`, and
    `HistoryDetailPage.module.css` has `.header .delete` with `background: var(--surface2)`.
  - **New, source checks on `InviteMembersDialog.tsx`**: it contains `Save QR`,
    `navigator.share({ files: [qrFile], title })`, `'AbortError'`, `'QR image downloaded'`,
    `"Couldn't save the QR. Try again."`, and the Save QR button's `disabled={updating}`.
  - **Unchanged and expected to pass**: "puts Share on the right of Mark all's row…" (Share is
    still in the row, after Mark all), "leaves CollectionCard with exactly its two targets", the
    Needs setup and practice tests, and every History detail test.

### Checks for the ui-ux-tester (once the owner says go)

| AC | Check |
|---|---|
| AC-1.4 to AC-1.6, AC-1.8 to AC-1.10, AC-1.12 | Finish a real session (Cancel, Escape, a double click, leaving mid-prepare, offline), watching for one download and "Preparing SOA…" on each landing. |
| AC-1.7, AC-2.1, AC-2.2, AC-2.6, AC-2.7 | Compare the PDF's pages with the card's Download SOA, check the QR and the printed link against Share's link, and check the Needs setup and nothing-to-collect landings. |
| AC-2.3, AC-2.4, AC-2.5 | Network log: the `PUT /api/sessions/{id}` finishes before `POST /api/invites` starts, which answers 200, once. Offline, or with a throttled save: no invite request, and the note shows. |
| AC-3.1 to AC-3.8, AC-3.11 to AC-3.13 | The row at 1280 px and at 360 px, with 4, 3 (own), 3 (joined) and 2 buttons: equal widths and heights, centring, wrapped labels, no sideways scroll, the note under the row, tab order, and Mark all's Cancel returning focus. |
| AC-3.10 | The Collection guide's Mark all step: the highlight is unchanged. |
| AC-4.1 to AC-4.6 | Delete on desktop and on a phone: the surface, the border, hover, focus ring, width and the confirm flow. |
| AC-5.1 to AC-5.9 | Save QR on an iPhone (share sheet on the first tap, Save Image), on Android Chrome, and on desktop (a PNG named as in A22, read out "QR image downloaded"); scan it; dismiss the sheet; reset then save; check History detail's dialog. |

## 9. Documentation impact

For the documentation-engineer, once this ships:

- **`README.md`.** The Finish Session paragraph (around line 93) must say that finishing downloads
  the SOA with the invite QR. The SOA export section (around lines 109 to 116) needs the "Summary
  tab exports that session" bullet replaced by the finish download. Add Save QR wherever Share with
  members is described.
- **`docs/mobile-breakpoints.md`.** Only if it lists per-component phone rules: the card's actions
  row (a two-column grid, 44 px).
- **The Obsidian user and technical docs.** Summary, the Finish dialog, the Collection card row,
  Save QR, and History detail's Delete (screenshots at 360 px and at desktop width).
- **What's new.** None, by the owner's decision (Q1).

## 10. Tasks

1. **Lib, tests first.** Write `src/lib/finishSoa.test.ts`, `src/lib/qrImage.test.ts` and the
   `qrFileName` cases. Then build `src/lib/finishSoa.ts`, `src/lib/qrImage.ts`, `fileSafeName` and
   `qrFileName` in `soaName.ts`, and `src/lib/downloadBlob.ts`. Switch `downloadSoa.ts` to
   `downloadBlob`. Verify with `npx vitest run src/lib`.
2. **The hook.** Add `src/hooks/useFinishSoa.ts` (the singleton, plus `useSyncExternalStore` with
   `getServerSnapshot`).
3. **Client state.** Pass `onSettled` through `closeSession` in `SessionsStoreContext.tsx` and
   `AppDataContext.tsx`, and remove `name` from `AppDataValue`.
4. **The finish wiring.** `CloseSessionButton` (the guard, `closeSaved`, the hint, the comment),
   `FinishSessionDialog` (the copy), `SummaryPage` (no export), the `onClosed` types in
   `SessionWorkspace` and `SummaryPage`, and `startFinishSoa` plus the `onClosed` call in
   `App.tsx`.
5. **`ExportSoaButton`.** Remove `'block'`, `hint` and their CSS. Add the `'card'` fragment,
   `.rowMessage` and the `sessionId` prop with `useFinishSoa`, and dismiss on click.
6. **The card row.** In `CollectionCard.tsx`, add `actions`, update `MarkAll`'s class and doc, add
   the non-Mark-all row, delete the old share and details rows, remove `styles.share`, and add
   `FinishSoaLine`. Update the CSS as in section 6.2.
7. **History detail.** The Delete variant and CSS, and `sessionId` on its export.
8. **Save QR.** Add `saveQr.ts`, then the `InviteMembersDialog` state, effect, handler, markup and
   `.linkActions`.
9. **The tour.** Change the `steps.ts` copy.
10. **Tests.** Write `finishSession.test.ts`, the `steps.test.ts` addition and the
    `joinedCards.test.ts` changes in section 8.
11. **Checks.** Run `npm run lint`, `npx tsc -b`, `npm test` (including `steps.test.ts`,
    `targets.test.ts` and `guides/guides.test.ts`) and `npm run build`, and report the real
    results. Then smoke-test on `npm run dev:full` (port 3000): a finish with the network panel
    open, the card at 1280 px and 360 px, Save QR on desktop, and Delete.

## 11. Risks and effort

| Risk | Guard |
|---|---|
| The invite request beats the close save (404, no QR) | The job waits on `mutateSession`'s `onSettled`, which is registered before the enqueue and joins the save that carries the close. This is unit-tested for ordering, and the network order is checked by hand (AC-2.3). |
| The job dies with Summary, or the download runs twice | The job lives in a module-level store started from App. `start` takes a factory and refuses a second start, and `CloseSessionButton` has a ref guard. |
| iOS Safari blocks or prompts the automatic download that follows an async wait | No code can fully guard this. The card's Download SOA is the manual fallback, and the owner checks on a real iPhone (requirements, "Morning checks"). |
| `navigator.share` loses the tap's activation on iOS | The PNG is made before the tap, and `share` is the handler's first await. A late tap falls back to a download (S6). |
| `renderToStaticMarkup` throws on `useSyncExternalStore` | `getServerSnapshot` is passed (section 5.1). Any test that renders a card or History detail fails at once without it. |
| Sub-pixel rounding wraps the fourth quarter-width button onto a second line on desktop | The basis is `calc((100% - 24px) / 4)` with `gap: 8px`, which sums to exactly 100%. The tester checks at several widths. If a browser wraps it, subtract `0.1px` from the basis (a one-line fix, recorded in review). |
| A wrapped label makes one row taller | Flex `align-items: stretch` keeps the line equal (AC-3.6), and the extra height is by design (A20). |
| The tour highlight moves on the practice card | The 1-button row is unchanged in markup and class. A test asserts there's no `actionsRow` there, and the guide target tests run. |
| The CSS order between `Button.module.css` and `HistoryDetailPage.module.css` | The Delete rules use `.header .delete` (0,2,0) and `.header .delete:hover:not(:disabled)` (0,4,0), so they win however the CSS is ordered. |

**Effort: medium.** It's about 15 source files, but every change is local: the finish job is about
80 lines of lib code plus a 15-line hook, and the rest is markup, CSS and copy. **Risk: medium**,
mostly in the iOS download and share behaviour, which only a device can confirm.

## 12. Decisions for the user

None blocks the build. Assumptions S1 to S6 are recorded above. If any of them is wrong, it is a
local change. One check stays with the owner, as the requirements already say: on a real iPhone, the
automatic download after Finish, and Save QR's share sheet on the first tap.
