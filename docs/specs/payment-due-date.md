# Spec: Payment due date

Status: **waiting for the owner's approval.** Branch `payment-due-date`, made from
`join-from-collection` at `76d971e`. Size: **medium**. One additive column, one new request body on
an existing route, no new dependency, no tour target touched.

**Before the owner's check on :3000, the SQL in section 3 has to be applied to Neon `main`, and only
with the owner's explicit OK at that time.** Local development, sit, qat and uat share that
database, and the new code selects the column, so :3000 can't load sessions until it exists.

## 1. Summary

An organizer can set a payment due date when finishing a session, using one of three quick picks or a
native date input. The SOA prints it under GRAND TOTAL. The Collection card (the organizer's and a
joined member's) and History detail show "Due Dec 15", which turns red as "Overdue since Dec 15" once
the date has passed and something is still unpaid for that viewer. Afterwards only the organizer can
add, change or remove the date, through a small dialog on the open card and in History detail. That
edit is its own narrow `PATCH`, so no other save can change or restore the date. No amount or
calculation changes.

Source: [`payment-due-date-requirements.md`](payment-due-date-requirements.md), which has 66 ACs,
BR-D1 to BR-D13, A1 to A23, and the owner's answers to Q1 to Q4 (2026-12-01, section 9 there):

- **Q1:** yes, the 5th v3 note;
- **Q2:** a neutral line once everything is paid, with no edit button;
- **Q3:** pending claims that cover a line keep it from being overdue;
- **Q4:** History detail's "Finished" date shows the local day.

The analyst's "(!)" notes in section 2 are settled and this spec builds on them: the separate narrow
write, `lockSessionRole` for 403 `organizer_only`, `due_date::text`, `parseSession`, the pre-close
snapshot in `startFinishSoa`, and the edit control in the card body.

### Spec assumptions (defaults chosen here)

- **S1 The narrow write is `PATCH /api/sessions/:id` with `{ dueDate }`.** That route's `PATCH`
  already takes `{ activityAt }` (recording an open). The two bodies are told apart by whether
  `dueDate` is a key. No new function file is added.
- **S2 `Session.dueDate` is optional (`dueDate?: string | null`).** Absent and null both mean none.
  Sessions the client builds (new drafts, practice seeds, demo data, test fixtures) don't need
  touching. `parseSession` adds the key only when it holds a real date, so every guide seed still
  round-trips unchanged (`guides.test.ts` asserts `parseSession(seed)` equals the seed).
- **S3 The server always sends `dueDate`** (a string or `null`) on every session. Every open tab's
  `X-Hati-State` changes once after the deploy and it reloads quietly once. A22 accepts this.
- **S4 The draft path of `PUT` stores a due date only from a closing save.** A body that closes the
  session stores its date after the BR-D3 server range check, or null if it fails that check. Any
  other draft save writes null, which changes nothing because drafts never have a date. The
  closed-session path never mentions `due_date`.
- **S5 An edit waits for the session's queued saves** (`queue.settled`). An edit made seconds after
  Finish then follows the close, instead of reaching a stored draft and getting a 409.
- **S6 Where the edit row goes.**
  - Outstanding card: directly after the "You are …" slot. "To confirm for others" stays above it,
    as it is above "You are …" today.
  - Needs setup card: after "To confirm for others" and before the "Which one are you?" question.
- **S7 History detail's button** is on its own row directly under the "Finished … · Due … · names"
  line, with or without a date. A `<dialog>` can't sit inside the `<p>` of that line.
- **S8 The "Due Fri, Dec 4" confirmation line** shows only for a valid date. An invalid one shows
  its error instead.
- **S9 "Remove due date"** is a default-style button at the left of the actions row. On a phone it
  takes its own row above Cancel and Save.
- **S10 Escape and the backdrop** still close the edit dialog while it is saving. The request isn't
  cancelled, and if it lands the screen updates as usual. `ModalDialog` closes the native dialog
  before calling `onCancel`, so blocking Escape would leave a closed `<dialog>` still mounted.
- **S11 "Today"** is fixed when a dialog opens (`useState(todayIso)`). For the due and overdue
  display it is read at render time (A17).
- **S12 Enter in the date input submits the form only when the date is valid,** because the submit
  button is disabled otherwise and implicit submission then does nothing. That is normal form
  behaviour. Enter or Space on a chip never submits, because chips are `type="button"`.

## 2. Layers touched

| Layer | File | Change | Reuse |
| --- | --- | --- | --- |
| Schema | `scripts/db/schema.sql` | One `alter table … add column if not exists due_date date` (section 3) | existing `expense_sessions` alters |
| Types | `src/types/index.ts` | `Session.dueDate?: string \| null` | |
| Lib (new) | `src/lib/dueDate.ts` | Parsing, date maths, ranges, chips, the overdue rule, display text, who may edit (section 5) | `settlementPairs`, `everyLinePaid`, `isJoined` (`collection.ts`), `isPracticeId` (`practiceId.ts`), `formatLongDate` (`format.ts`) |
| Lib | `src/lib/format.ts` | `formatShortDate`, `formatWeekdayDate` (UTC-parsed, as `formatLongDate` is) | `todayIso` |
| Lib | `src/lib/storage.ts` | `parseSession` keeps a valid `dueDate` (S2) | `parseDueDate` |
| Lib | `src/lib/whatsNew.ts` | 5th v3 note | |
| API | `api/_validate.ts` | `isDueDateRequest`, `parseDueDateInput`, `finishDueDate` | `isPlainObject`, `parseDueDate`, `inServerDueRange` |
| API | `api/sessions/[id].ts` | New `PATCH { dueDate }` branch; the draft path of `PUT` writes `due_date` (S4) | `lockSessionRole`, the payments route's 403 and 409 bodies |
| API | `api/_shared.ts` | `loadSessions` selects `due_date::text`; `base()` sets `dueDate` | `participantView` passes it through as it is |
| Client state | `src/hooks/useServerSessions.ts` | `setDueDate` on `SessionsBackend` (awaited, not optimistic) | `removeParticipant`'s shape, `withDeadline`, `queue.settled`, `settledDuringLoad` |
| Client state | `src/hooks/useMemorySessions.ts` | `setDueDate: () => Promise.resolve(false)` | the `removeParticipant` no-op |
| Client state | `src/context/SessionsStoreContext.tsx` | `closeSession(sessionId, me, dueDate, onSettled?)`; `setDueDate` passed through | |
| Client state | `src/context/AppDataContext.tsx` | `closeSession(me, dueDate, onSettled?)` | |
| UI (new) | `src/components/collection/DueDatePicker.tsx` + `.module.css` | Chips, date input, confirmation and error | `Button` (sm: 38px on a phone already), global `input[type='date']` |
| UI (new) | `src/components/collection/DueDateDialog.tsx` + `.module.css` | Edit dialog and `DueDateButton` (link button, dialog, live region) | `ModalDialog`, `ConfirmDialog.module.css`, `link-action` |
| UI | `src/components/summary/FinishSessionDialog.tsx` + `.module.css` | Payment due group; `offerDueDate` prop; `onConfirm(me, remember, dueDate)` | `DueDatePicker` |
| UI | `src/components/summary/CloseSessionButton.tsx` | Works out `offerDueDate`, passes the date to `closeSession` and `onClosed` | `settlementPairs` |
| UI | `src/pages/SummaryPage.tsx`, `src/components/layout/SessionWorkspace.tsx` | `onClosed` type gains `dueDate: string \| null` | |
| UI | `src/App.tsx` | `onClosed(closeSaved, dueDate)` → `startFinishSoa(finished, closeSaved, dueDate)` | |
| UI | `src/components/collection/CollectionCard.tsx` + `.module.css` | Due line in the header; `DueDateButton` in both bodies; `dueDate` passed to the card's `ExportSoaButton` | `.meta` |
| UI | `src/pages/HistoryDetailPage.tsx` + `.module.css` | Due part of the meta line, local "Finished" date (Q4), `DueDateButton` row, `dueDate` passed to `ExportSoaButton` | `formatLocalDate` |
| UI | `src/components/summary/ExportSoaButton.tsx` | `dueDate?: string \| null` prop, passed to `downloadSoa` | |
| PDF | `src/pdf/downloadSoa.ts`, `src/pdf/SoaDocument.tsx` | `dueDate` arg and prop; PAYMENT DUE in `DocHeader` | `styles.headerLabel`, `styles.headerValue` |
| Tests | see section 8 | | |
| Tour | none | No `data-tour` added, moved, renamed or duplicated | |

`PracticeExpenses.tsx` passes `onClosed={() => {}}`, which still type-checks with the extra
parameter, so it doesn't change.

## 3. Data model

Add this to `scripts/db/schema.sql` directly after the `invite_token` alter and its index (before
`create table if not exists purchase_records`):

```sql
-- The date the organizer asked everyone to pay by: a calendar day with no time or time zone, so
-- every screen shows the same day wherever it is read. Null means none, which is what every
-- existing session has. Only the save that finishes the session and the organizer's due-date
-- PATCH write it; every other save leaves it as stored.
alter table expense_sessions add column if not exists due_date date;
```

- **Idempotent:** `if not exists`, so running `apply-schema.ts` again is a no-op.
- **Non-destructive and additive:** nullable, no default, no constraint, no backfill. Existing rows
  read as null, meaning no due date. Nothing is dropped, rewritten or migrated.
- **Older code** on sit, qat and uat never selects or writes the column, so it keeps working once the
  column exists (AC-7.8).
- **Applying it:** `npx tsx scripts/db/apply-schema.ts` against `HATI_DATABASE_URL`, which is
  `main`. **Only with the owner's explicit OK, given at that time, before the owner's local check.**
  The developer stops and asks rather than running it. stg and prod get it when they are first
  deployed to, as with earlier columns.

## 4. API contract

### `PATCH /api/sessions/:id` with `{ dueDate }` (new body on an existing method)

Sets or removes a finished session's due date. It is the only write besides the finishing `PUT` that
touches `due_date` (BR-D5).

| | |
| --- | --- |
| Auth | `getUserId`. No user gives **401** `{ error: 'Not signed in.' }` (existing top of the handler). |
| Path | A practice id gives **400** `{ error: 'Practice sessions are never saved.' }` (existing). |
| Body | Exactly `{ "dueDate": "YYYY-MM-DD" }` to set it, or `{ "dueDate": null }` to remove it. |
| Form | `isDueDateRequest(raw)` (`api/_validate.ts`): `raw` is a plain object that has its own `dueDate` key. If it does, the due-date branch runs; otherwise the existing `{ activityAt }` branch runs, unchanged. |
| Validation | `parseDueDateInput(raw, Date.now())` returns `{ dueDate: string \| null }` or `null`. `null` gives **400** `{ error: "That due date isn't valid." }` before any database work. Rules: `dueDate` is the only key; the value is `null`, or a string that `parseDueDate` accepts (`/^\d{4}-\d{2}-\d{2}$/` and a real calendar day, so `2026-02-30` fails) **and** is within `inServerDueRange`: from the server's UTC date − 1 day to the UTC date + 366 days, both included (BR-D3). Numbers, objects, `"Dec 15"`, `"20261215"` and `""` all fail. |
| Access | In one transaction: `begin`, then `lockSessionRole(client, userId, sessionId)`. `null` gives **404** `{ error: 'No such session.' }` (a stranger, or a deleted session). `participant` gives **403** `{ error: 'Only the organizer can change the due date.', code: 'organizer_only' }`. |
| State | `select status from expense_sessions where id = ${sessionId}`. Anything other than `'closed'` gives **409** `{ error: "This session isn't finished yet.", code: 'not_finished' }`. |
| Write | `update expense_sessions set due_date = ${dueDate}::date where id = ${sessionId} and user_id = ${userId}`, then `commit`. `activity_at` isn't touched. |
| Success | **200** `{ dueDate: string \| null }`, the stored value. Setting the same date again is the same 200, so a retry is idempotent. |
| Errors | Every early exit after `begin` runs `rollback`. A thrown error runs `rollback` and rethrows; `client.release()` in `finally`, as in `api/payments/index.ts`. |
| `Allow` | Unchanged: `PUT, PATCH, DELETE`. |

Shape of the branch, inside the existing `if (req.method === 'PATCH')`, before the open's
`parseActivityInput`:

```ts
const raw = typeof req.body === 'string' ? JSON.parse(req.body || 'null') : req.body;
if (isDueDateRequest(raw)) {
  const input = parseDueDateInput(raw, Date.now());
  if (!input) return res.status(400).json({ error: "That due date isn't valid." });
  const client = await pool.connect();
  try {
    await client.sql`begin`;
    const access = await lockSessionRole(client, userId, sessionId);
    // … 404 / 403 / 409 as in the table, each after a rollback …
    await client.sql`
      update expense_sessions set due_date = ${input.dueDate}::date
      where id = ${sessionId} and user_id = ${userId}`;
    await client.sql`commit`;
    return res.status(200).json({ dueDate: input.dueDate });
  } catch (err) {
    await client.sql`rollback`;
    throw err;
  } finally {
    client.release();
  }
}
```

The file's top comment changes from "`PATCH` records that it was opened" to "`PATCH` records that it
was opened, or sets the due date of a finished session".

### `PUT /api/sessions/:id` (changed draft path only)

- **Stored draft (the draft path, which includes Finish):** before the update, set
  `const dueDate = session.status === 'closed' ? finishDueDate(session.dueDate, Date.now()) : null;`
  and add `due_date = ${dueDate}::date` to the existing `update expense_sessions set …`.
  `finishDueDate` returns the date when `inServerDueRange` holds, otherwise null. A bad value never
  fails the finish (BR-D4, AC-7.5). Comment it as S4 explains.
- **Stored closed session (the closed path):** unchanged. The update never mentions `due_date`,
  whatever the body says (BR-D5, AC-7.3, AC-7.4).
- Status codes and response unchanged.

### `GET /api/sessions` (read path, `api/_shared.ts`)

- `SessionRow` gains `/** Always text, as the record date is: see the cast in the query. */ due_date: string | null;`.
  `JoinedRow` gets it through `Omit<SessionRow, 'me'>`.
- The owned query selects `…, finished_with_collection, due_date::text as due_date`. The joined
  query selects `…, s.finished_with_collection, s.due_date::text as due_date, p.member, …`. The cast
  is the same as `r.date::text`, and for the same reason: no day shift east of UTC (AC-7.2). The
  query's comment points at the purchase-date comment instead of repeating it.
- `base()` adds `dueDate: s.due_date`. Owned sessions get it as stored. Joined sessions pass through
  `participantView`, whose `...session` keeps it. It is the one new field a participant receives
  (AC-5.6, BR-D11).
- `stateText` hashes each session as sent, so the change check covers the date for the organizer's
  devices and every participant with no new rule (AC-7.7). The invite and claims routes that call
  `loadSessions` return it too, which is harmless.

## 5. Business logic

No money changes. All the rules live in a new **`src/lib/dueDate.ts`**. The API imports it through
`storage.ts` and `_validate.ts`, so every relative import in it ends in `.js`, as
`apiImports.test.ts` requires. It has no React and no DOM.

```ts
/** The furthest ahead a due date can be picked in the app: today + 365 days (A9). */
export const DUE_DATE_MAX_DAYS = 365;

/** A real calendar day written YYYY-MM-DD, or null. "2026-02-30" is null. */
export function parseDueDate(raw: unknown): string | null;

/** `ymd` plus `days` calendar days, in UTC arithmetic so a DST change never moves it. */
export function addDays(ymd: string, days: number): string;

/** The server's date for BR-D3: `new Date(nowMs).toISOString().slice(0, 10)`. */
export function utcToday(nowMs: number): string;

/** BR-D3's server range: utcToday − 1 day to utcToday + 366 days, both included. */
export function inServerDueRange(ymd: string, nowMs: number): boolean;

export type DueProblem = 'early' | 'late';
/** BR-D3 in the app: before `today` is early, after today + 365 is late. Plain string comparison. */
export function dueDateProblem(ymd: string, today: string): DueProblem | null;
export const DUE_PROBLEM_TEXT: Record<DueProblem, string> = {
  early: 'Pick today or a later date.',
  late: 'Pick a date within the next year.',
};

export type DueChip = 'days3' | 'week1' | 'weeks2' | 'pick';
/** In this order (AC-1.1). `days` is BR-D6's offset; "Pick a date" has none. */
export const DUE_CHIPS: readonly { chip: DueChip; label: string; days?: number }[] = [
  { chip: 'days3', label: 'In 3 days', days: 3 },
  { chip: 'week1', label: 'In 1 week', days: 7 },
  { chip: 'weeks2', label: 'In 2 weeks', days: 14 },
  { chip: 'pick', label: 'Pick a date' },
];

/** What the picker holds: the pressed chip (or none) and its date ('' for none yet). */
export type DueChoice = { chip: DueChip | null; date: string };
export const NO_DUE_CHOICE: DueChoice = { chip: null, date: '' };
/** The edit dialog's start: a stored date shows under "Pick a date" (AC-4.2); none presses nothing. */
export function choiceFor(stored: string | null): DueChoice;
/**
 * A tap on a chip (A11, BR-D6). The pressed chip releases to NO_DUE_CHOICE (AC-1.4). "Pick a date"
 * starts empty, so releasing or leaving it forgets what was typed (AC-1.5). A quick pick is
 * today + its days, worked out at the tap.
 */
export function toggleDueChip(prev: DueChoice, chip: DueChip, today: string): DueChoice;
/** The chosen date, or null when there is none ('' included). */
export function dueChoiceDate(choice: DueChoice): string | null;

/**
 * Whether anything is unpaid for this viewer, for the overdue check only (BR-D7 with Q3). The
 * organizer counts every settlement line; a joined member only lines where they are the debtor or
 * the creditor (`session.me` is their member). A line is unpaid when its amount, less its confirmed
 * payments, less its pending claims, is above 0. A line fully covered by pending claims is not
 * unpaid here (Q3), unlike everywhere else in Collection.
 */
export function hasUnpaidForOverdue(
  session: Pick<Session, 'role' | 'me' | 'members' | 'records' | 'payments' | 'claims'>,
): boolean;

export type DueDisplay = { text: string; overdue: boolean };
/**
 * The due line, or null when the session has no date (BR-D9, A1). Overdue only when `today` is
 * after the date (never on it, AC-3.3) and `hasUnpaidForOverdue` holds (BR-D8). Once nothing is
 * unpaid it stays as a neutral "Due …" (Q2). 'short' is the card's ("Due Dec 15",
 * "Overdue since Dec 15", with the year added when it isn't today's year, AC-3.4); 'long' is History
 * detail's ("Due December 15, 2026", via formatLongDate).
 */
export function dueDisplay(
  session: Pick<Session, 'dueDate' | 'role' | 'me' | 'members' | 'records' | 'payments' | 'claims'>,
  today: string,
  style: 'short' | 'long',
): DueDisplay | null;

/**
 * Whether this viewer is offered "Change due date" or "Add a due date": the organizer of a finished,
 * non-practice session with at least one line still unpaid by confirmed payments (A3, A8, A10,
 * AC-4.13 with Q2). `everyLinePaid` is true for a session with no lines, so A10 is covered. An Undo
 * that leaves a line unpaid brings it back.
 */
export function canEditDueDate(
  session: Pick<Session, 'id' | 'status' | 'role' | 'members' | 'records' | 'payments'>,
): boolean;
// = !isJoined(session) && !isPracticeId(session.id) && session.status === 'closed' && !everyLinePaid(session)

/** The announcement after an edit: "Payment due date set to Dec 22." or "Payment due date removed." */
export function dueSavedText(dueDate: string | null, today: string): string;
```

`src/lib/format.ts` gains two formatters, both with `timeZone: 'UTC'` and parsing `${iso}T00:00:00Z`,
as `formatLongDate` does, so no device time zone can move the day (AC-7.2). Like `formatLongDate`,
they return unreadable input unchanged.

- `formatShortDate(iso, today)` gives "Dec 15", or "Jan 5, 2027" when `iso`'s year isn't `today`'s.
- `formatWeekdayDate(iso, today)` gives "Fri, Dec 4", or "Tue, Jan 5, 2027" with the same year rule.

`parseSession` (`src/lib/storage.ts`) gets
`const dueDate = parseDueDate(raw.dueDate);` and `...(dueDate !== null && { dueDate })` at the end of
the returned object. The comment says the key is left out when there is none, so a body without one
parses exactly as before (S2). It does no range or status check: the server's `PUT` and `PATCH`
handle those.

Rules in one place:

| Rule | Where |
| --- | --- |
| Stored form `YYYY-MM-DD` or null (BR-D1) | column type `date`, `parseDueDate`, `::text` reads |
| Organizer only, 403 / 404 / 409 (BR-D2) | `PATCH` branch; UI by `canEditDueDate` |
| App range today to today + 365; server range UTC − 1 to UTC + 366; only on a write that sets it; removal always allowed (BR-D3) | `dueDateProblem`, `inServerDueRange`, `parseDueDateInput`, `finishDueDate` |
| Finish: same save, never fails, offered only with lines (BR-D4) | `closeSession`, `finishDueDate`, `offerDueDate` |
| Only the finish save and the `PATCH` change it (BR-D5) | closed path of `PUT` untouched; draft path per S4 |
| Chips +3, +7, +14 at the tap (BR-D6) | `toggleDueChip` |
| Unpaid and overdue (BR-D7, BR-D8, Q3) | `hasUnpaidForOverdue`, `dueDisplay` |
| Display and Q2 (BR-D9) | `dueDisplay`, `canEditDueDate` |
| SOA prints it, never overdue (BR-D10) | `DocHeader` |
| Edit shows only once accepted (BR-D12) | `setDueDate` commits after `res.ok` |

## 6. UI

### 6.1 Client state

**`useServerSessions.ts`:** add to `SessionsBackend`:

```ts
/**
 * Sets or removes a finished session's due date. Not optimistic: it resolves true once the server
 * has accepted it, and only then is the date on screen, because members see it too (A14). False on
 * any failure, refusal or timeout, which the dialog reports itself.
 */
setDueDate: (sessionId: string, dueDate: string | null) => Promise<boolean>;
```

Implementation, modelled on `removeParticipant`:

1. `await queue.settled(sessionId)`, untimed and with a comment saying why (S5).
2. `withDeadline(WRITE_TIMEOUT_MS, …)` around
   `authedFetch(`${ENDPOINT}/${encodeURIComponent(sessionId)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dueDate }) }, signal)`,
   returning `res.ok`.
3. On `true`: `commit(sessionsRef.current.map((s) => (s.id === sessionId ? { ...s, dueDate } : s)))`
   and `settledDuringLoad.current.add(sessionId)`, so a load that read the list before the write
   landed doesn't put the old date back. That is the same guard `addJoinedSession` uses.
4. `catch` returns false.

It never touches `failures`, `pending`, `confirmations` or the leave prompt. Its dependencies are
`[authedFetch, commit, queue]`. Add it to the returned object.

**`useMemorySessions.ts`:** `setDueDate: () => Promise.resolve(false)`, under the existing practice
no-op comment, extended with "and has no due date to set (A6)".

**`SessionsStoreContext.tsx`:**
- Add `setDueDate` to `SessionsStoreValue`, with the doc line "Sets or removes a finished session's
  due date; see `useServerSessions`". Pass the backend's straight through, as `removeParticipant` is,
  and add it to the destructure, the value and the dependency list.
- `closeSession` becomes `(sessionId, me, dueDate: string | null, onSettled?)`. The closing object
  adds `dueDate`, in the same save as the close (A15, AC-1.8). Update the doc comment.

**`AppDataContext.tsx`:** `closeSession: (me, dueDate, onSettled?) => store.closeSession(sessionId, me, dueDate, onSettled)`,
with the type and comment updated.

### 6.2 `DueDatePicker` (new, shared by both dialogs)

`src/components/collection/DueDatePicker.tsx`, controlled:

```ts
type Props = {
  choice: DueChoice;
  onChange: (next: DueChoice) => void;
  /** The viewer's date, fixed when the dialog opened (S11). */
  today: string;
  /** The id of the element that names the group. With `label`, the picker renders that element. */
  labelId: string;
  label?: string;
  disabled?: boolean;
};
```

Markup, in order:

```tsx
<div className={styles.picker}>
  {label !== undefined && <span id={labelId} className={styles.label}>{label}</span>}
  <div role="group" aria-labelledby={labelId} className={styles.chips}>
    {DUE_CHIPS.map(({ chip, label }) => (
      <Button key={chip} size="sm" aria-pressed={choice.chip === chip}
        className={choice.chip === chip ? styles.on : undefined} disabled={disabled}
        onClick={() => onChange(toggleDueChip(choice, chip, today))}>{label}</Button>
    ))}
  </div>
  {choice.chip === 'pick' && (
    <div className={styles.field}>
      <label htmlFor={inputId} className={styles.label}>Due date</label>
      <input id={inputId} type="date" min={today} max={addDays(today, DUE_DATE_MAX_DAYS)}
        value={choice.date} disabled={disabled} aria-invalid={problem !== null}
        aria-describedby={problem !== null ? errorId : undefined}
        onChange={(e) => onChange({ chip: 'pick', date: e.target.value })} />
      {problem !== null && <p id={errorId} role="alert" className={styles.error}>{DUE_PROBLEM_TEXT[problem]}</p>}
    </div>
  )}
  <p aria-live="polite" className={styles.confirm}>
    {date !== null && problem === null ? `Due ${formatWeekdayDate(date, today)}` : ''}
  </p>
</div>
```

- `inputId` and `errorId` come from `useId()`.
- `date = dueChoiceDate(choice)` and `problem = date === null ? null : dueDateProblem(date, today)`.
- The live paragraph is always mounted, so changes are announced politely (AC-1.13).
- `Button` defaults to `type="button"`, so a chip never submits the form (AC-1.13).

`DueDatePicker.module.css`:

```css
.picker { display: flex; flex-direction: column; gap: 6px; }
/* As MePicker's legend. */
.label { font-size: 12px; font-weight: 500; color: var(--text2); }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
/* A pressed chip, as ModeToggle's active option. */
.on, .on:hover:not(:disabled) { background: var(--accent); border-color: var(--accent); color: #0d1512; font-weight: 600; }
.field { display: flex; flex-direction: column; gap: 4px; }
.error { font-size: 12px; color: var(--danger-text); }
.confirm { font-size: 13px; color: var(--text); }
.confirm:empty { display: none; }

@media (max-width: 640px) {
  /* Two chips to a row on a phone, each at least 38px tall through Button's phone rule (AC-1.12). */
  .chips > button { flex: 1 1 calc(50% - 3px); }
}
```

On desktop the four chips sit on one row inside the 26rem dialog and wrap only if a font forces it.
The date input takes the global `input[type='date']` style (38px, full width), and a phone opens its
own picker on tap (AC-1.12, AC-4.11).

### 6.3 Finish Session dialog

`FinishSessionDialog.tsx`:

- **Props:** add `offerDueDate: boolean` ("whether the session has a settlement line, so a due date
  means something (A10)"). `onConfirm` becomes
  `(me: string | null, remember: RememberOffer | null, dueDate: string | null) => void`.
- **State:** `const [today] = useState(todayIso);`, `const [due, setDue] = useState(NO_DUE_CHOICE);`,
  and `const dueId = useId();`. Derive `dueDate = offerDueDate ? dueChoiceDate(due) : null` and
  `dueProblem = dueDate === null ? null : dueDateProblem(dueDate, today)`.
- **Markup:** after the message `<p>` and before the `picking` block, add
  `{offerDueDate && <div className={styles.due}><DueDatePicker choice={due} onChange={setDue} today={today} labelId={dueId} label="Payment due (optional)" /></div>}`.
  The tab order is then chips, input, the MePicker, Cancel, Finish (AC-1.14).
- **Submit:** "Finish & Download SOA" gets `disabled={dueProblem !== null}` (AC-1.6). `onSubmit`
  returns early while `dueProblem !== null`, and passes `dueDate` as the third argument on both of
  its existing `onConfirm` calls. An empty "Pick a date" is `null` (AC-1.7).
- **Cancel, Escape and the backdrop** unmount the dialog, so reopening starts with nothing pressed
  (AC-1.10). No code is needed for that.
- **`FinishSessionDialog.module.css`:** add `.due { margin-top: 6px; }`, as `.picker` has. There is
  no phone rule: the picker carries its own.

`CloseSessionButton.tsx`:
- `const offerDueDate = settlementPairs({ members, records }).length > 0;`, imported from
  `../../lib/collection`.
- Pass `offerDueDate` to the dialog.
- `onConfirm={(me, remember, dueDate) => { … }}` calls `closeSession(me, dueDate, resolve)` and
  `onClosed(closeSaved, dueDate)`.
- The prop type becomes `onClosed: (closeSaved: Promise<boolean>, dueDate: string | null) => void`,
  with the doc line adding "`dueDate` is the date chosen in the dialog, for the finish SOA (A15)".

`SummaryPage.tsx` and `SessionWorkspace.tsx`: the same `onClosed` type change, passed through.

`App.tsx`:
- `startFinishSoa(session, closeSaved, dueDate: string | null)` passes `dueDate` to `downloadSoa`,
  with a comment that it comes from the dialog because `session` is the copy from before the close
  (section 2's "(!)").
- `onClosed={(closeSaved, dueDate) => { … startFinishSoa(finished, closeSaved, dueDate) … }}`.
- `runFinishSoa` doesn't change. It always downloads, so the date is on the PDF whether the close
  saves at once, slowly or not at all (AC-1.9).

### 6.4 The SOA

- **`downloadSoa.ts`:** `Args` gains
  `/** The session's payment due date, printed under the grand total; null or absent for none. */ dueDate?: string | null;`.
  Pass `dueDate: dueDate ?? null` into `createElement(SoaDocument, …)`.
- **`SoaDocument.tsx`:** `SoaProps` gains the same `dueDate?: string | null`. `SoaDocument` passes
  `dueDate={dueDate ?? null}` to `DocHeader`, whose props gain `dueDate: string | null`. After the
  `grandTotal` `<Text>`:

  ```tsx
  {dueDate !== null && (
    <>
      <Text style={[styles.headerLabel, { marginTop: 8 }]}>Payment Due</Text>
      <Text style={styles.headerValue}>{formatLongDate(dueDate)}</Text>
    </>
  )}
  ```

  `headerLabel` prints it as "PAYMENT DUE" in 7pt bold `text3`, with the same 8pt gap as "GRAND
  TOTAL". `headerValue` is 9pt `text2`, right-aligned (AC-2.1). No overdue and no red, for any viewer
  (AC-2.3). Without a date the tree is exactly as today (AC-2.2). The file name, document title and
  pages 2 onwards are untouched (AC-2.6). `styles.ts` doesn't change.
- **`ExportSoaButton.tsx`:** add prop
  `/** The session's payment due date, for the SOA header. */ dueDate?: string | null;` and pass it
  to `downloadSoa`. Both callers pass `dueDate={session.dueDate ?? null}`: the card's (organizer and
  joined member, AC-5.4) and History detail's.

### 6.5 Collection card

`CollectionCard.tsx`:

- **Header:** in `summary`, directly after the
  `{joined && <span className={styles.meta}>{sharedByLine(…)}</span>}` line, add the due line:

  ```tsx
  {due !== null && (
    <span className={`${styles.meta} ${styles.due} ${due.overdue ? styles.overdue : ''}`}>{due.text}</span>
  )}
  ```

  with `const due = dueDisplay(session, todayIso(), 'short');` worked out at render (A17).
  - It sits under "Finished …" on an organizer's card (AC-3.1) and under "Shared by …" on a joined
    card (AC-5.1).
  - It is in the header button's content, so the button's accessible name includes it (AC-3.8).
  - The word "Overdue" says it, so colour is never the only cue.
  - It shows whether the card is open or closed. On a Needs setup card it is the same (AC-3.6).
- **Outstanding body (`CollectionCardBody`):** directly after the `{joined ? … : hasLine && <YouAre … />}`
  block, add `{!inHistory && canEditDueDate(session) && <DueDateButton session={session} title={title} />}`.
  It is never inside `collection-owed` or the Mark all row (AC-4.1, A13). On History detail the body
  doesn't show it, because the header has its own (6.7).
- **Needs setup body:** directly after `<ForOthers …/>`, add
  `{canEditDueDate(session) && <DueDateButton session={session} title={title} />}` (S6).
- **Card export:** pass `dueDate={session.dueDate ?? null}` to `ExportSoaButton`.
- **Practice:** `canEditDueDate` is false for a practice id, and practice seeds carry no date, so the
  guide's cards are unchanged (AC-8.1, AC-8.4).
- **Imports:** `canEditDueDate` and `dueDisplay` from `../../lib/dueDate`, `todayIso` added to the
  `format` import, and `DueDateButton` from `./DueDateDialog`.

`CollectionCard.module.css`, after `.meta`:

```css
/* The due line stays on one line at any width (AC-3.7); it is short. */
.due {
  white-space: nowrap;
}

/* "Overdue since …": #f09287 on --surface is about 7:1 (AC-3.9). */
.overdue {
  color: var(--danger-text);
}
```

No phone rule is needed. Desktop is unchanged for a session without a date.

### 6.6 Edit dialog and `DueDateButton`

`src/components/collection/DueDateDialog.tsx` exports two components.

**`DueDateButton({ session, title })`:** the row on the card and in History detail.

```tsx
<div ref={row} className={styles.row}>
  <Button variant="ghost" size="sm" className="link-action" data-due-date-edit=""
    aria-label={has ? `Change the payment due date of ${title}` : `Add a payment due date to ${title}`}
    onClick={() => setEditing(true)}>
    {has ? 'Change due date' : 'Add a due date'}
  </Button>
  <span role="status" className="visually-hidden">{said}</span>
  {editing && (
    <DueDateDialog session={session} onClose={() => setEditing(false)}
      onSaved={(next) => { refocus.current = true; setSaid(dueSavedText(next, todayIso())); setEditing(false); }} />
  )}
</div>
```

- `has = session.dueDate != null`.
- `useEffect(() => { if (!editing && refocus.current) { refocus.current = false; row.current?.querySelector<HTMLButtonElement>('[data-due-date-edit]')?.focus(); } }, [editing]);`
  returns focus to the button once the modal is gone (AC-4.4). A modal `<dialog>` makes the rest of
  the page inert, so focusing it any earlier does nothing.
- Cancel, Escape and the backdrop go through `ModalDialog`'s `close()`, which already hands focus
  back (AC-4.9).
- The live region is the row's own, so the card and History detail announce the same way without
  extra wiring. A due-date edit never moves the card (AC-4.4, AC-4.5).

**`DueDateDialog({ session, onClose, onSaved })`:**

- **State:**
  - `const { setDueDate } = useSessionsStore();`
  - `const [today] = useState(todayIso);`
  - `const stored = session.dueDate ?? null;`
  - `const [choice, setChoice] = useState(() => choiceFor(stored));`
  - `const [saving, setSaving] = useState(false);`
  - `const [failed, setFailed] = useState(false);`
- **Derived:** `date`, `problem` (as in 6.2) and
  `canSave = !saving && date !== null && problem === null && date !== stored` (AC-4.3, AC-4.7).
- **`save(next)`:** `setSaving(true); setFailed(false); const ok = await setDueDate(session.id, next);`.
  If `ok`, call `onSaved(next)`. Otherwise `setSaving(false); setFailed(true);`. The choice is kept
  (AC-4.6), and Save sends the same request again.
- **Markup:**

  ```tsx
  <ModalDialog labelledBy="due-date-title" onCancel={onClose}>
    <form className={confirmStyles.body} onSubmit={(e) => { e.preventDefault(); if (canSave) void save(date); }}>
      <h2 id="due-date-title" className={confirmStyles.title}>Payment due date</h2>
      <p className={confirmStyles.message}>Shows in Collection and on the SOA. An SOA you've already sent keeps the date it had.</p>
      <DueDatePicker choice={choice} onChange={setChoice} today={today} labelId="due-date-title" disabled={saving} />
      {failed && <p role="alert" className={styles.error}>Couldn't save the due date. Check your connection and try again.</p>}
      <div className={`${confirmStyles.actions} ${styles.actions}`}>
        {stored !== null && <Button className={styles.remove} disabled={saving} onClick={() => void save(null)}>Remove due date</Button>}
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={!canSave}>{saving ? 'Saving…' : 'Save'}</Button>
      </div>
    </form>
  </ModalDialog>
  ```

  - The group is named by the dialog title.
  - With a stored date, "Pick a date" starts pressed with the date in the input. A stored date that
    has passed shows "Pick today or a later date." at once (AC-4.2, AC-4.7).
  - "Remove due date" asks for no confirmation (AC-4.5).
  - While saving, every control is disabled (AC-4.4) and S10 applies.
  - Nothing here touches `finishSoaJobs` or downloads anything (AC-4.12, A20).

`DueDateDialog.module.css`:

```css
.row {
  display: flex;
  align-items: center;
}

.error {
  font-size: 12px;
  color: var(--danger-text);
}

/* Remove sits at the start of the actions row, apart from Cancel and Save. */
.remove {
  margin-right: auto;
}

@media (max-width: 640px) {
  /* On a phone Remove takes its own row above Cancel and Save, so three buttons never squeeze
     into a 360px screen's dialog. */
  .actions {
    flex-wrap: wrap;
  }

  .remove {
    flex-basis: 100%;
  }
}
```

The link button is `Button` ghost sm, which is 38px tall on a phone, the same as "Change" in "You are
…" (AC-6.4). The dialog keeps `ConfirmDialog`'s `min(26rem, calc(100vw - 2rem))`, so it has no
horizontal scroll at 360px (AC-4.11).

### 6.7 History detail

`HistoryDetailPage.tsx`:

- **Meta line:** keep `closedOn` for `fileNameSuffix` only, so the SOA file name is unchanged (Q4).
  The meta line becomes:

  ```tsx
  <p className={styles.meta}>
    Finished {formatLocalDate(session.closedAt ?? session.createdAt)}
    {due !== null && (<> · <span className={due.overdue ? styles.overdue : undefined}>{due.text}</span></>)}
    {members.length > 0 && <> · {joinNames(members)}</>}
  </p>
  {canEditDueDate(session) && <DueDateButton session={session} title={title} />}
  ```

  - `const due = dueDisplay(session, todayIso(), 'long');`
  - "Finished" now uses the local day, as the card does (Q4, display only). Only the red part is
    wrapped (AC-6.1).
  - With no date the line is as today apart from the Q4 change (AC-6.2). Once everything is paid it
    is neutral and has no button (AC-6.3, Q2).
  - Each item is separated by " · ", so a phone wraps between words (AC-6.4).
  - A joined member gets the same line with no button, and "Shared by X · You joined as Y" stays as
    it is (AC-6.5).
- **Imports:** replace `formatLongDate` with `formatLocalDate` and `todayIso` in the `format` import.
  `formatLongDate` has no other use in this file, so the import is dropped.
- **Export:** pass `dueDate={session.dueDate ?? null}` to `ExportSoaButton`.
- **`HistoryDetailPage.module.css`:** add `.overdue { color: var(--danger-text); }` (about 8:1 on
  `--bg`). No phone rule.

Both the card and History detail read the same store entry, so a save shows on both at once
(AC-4.8). Joined members pick it up through the existing 15-second check, or on return to the tab
(AC-5.2, AC-5.3).

### 6.8 What's new

`src/lib/whatsNew.ts`: append a 5th v3 note after "New Collection." and leave `WHATS_NEW_VERSION` at
3 (Q1):

```ts
{
  version: 3,
  title: 'Payment due dates.',
  body: 'When you finish a session, you can set the date everyone should pay by. It shows on the SOA and on the Collection card, and turns red once it has passed. Change it any time from the card.',
},
```

**Ship check:** if v3 has reached uat before this branch ships, move the note to the top as
`version: 4` and set `WHATS_NEW_VERSION = 4` instead, updating the same tests. Whoever ships to uat
checks this.

## 7. Onboarding tour impact

**None.**

- No `data-tour` attribute is added, moved, renamed or duplicated. `finish-session` stays on the
  Finish button, not the dialog.
- `collection-owed` and `collection-mark-all` stay where they are. The new row sits outside both.
- Practice cards never show the due line or the button (`canEditDueDate` and the seeds), so every
  Collection guide scene is as before (AC-8.1).
- The first-run tour's session is a real one. Finishing it shows the Payment due group like any
  finish, and the tour's steps don't change (AC-8.3).
- Run `steps.test.ts`, `targets.test.ts` and `guides/guides.test.ts`. They must pass unchanged
  (AC-8.2).
- `joinedCards.test.ts` asserts `CollectionCard.tsx` has exactly two `data-tour` occurrences, which
  stays true.

## 8. Test plan

Static and pure tests only, with no jsdom or testing-library. API handlers are tested as
`sessionSaveApi.test.ts` and `paymentsApi.test.ts` already are: the handler is imported, the
`../../api/_shared.js` module is mocked with a recording `sql`, and the tests live under `src/lib/`.
UI is tested with `renderToStaticMarkup` through `PracticeSessionsProvider` and
`PracticeProfileProvider`, as in `joinedCards.test.ts`. Where "today" matters, use
`vi.useFakeTimers({ toFake: ['Date'] })` and `vi.setSystemTime(new Date(2026, 11, 1, 12))`, or pass
`today` straight to the pure functions. Write the tests first and see them fail.

### New and changed test files

| File | Covers |
| --- | --- |
| `src/lib/dueDate.test.ts` (new) | `parseDueDate`: real dates, "2026-02-30", "Dec 15", "20261215", numbers, null, "". `addDays` across month, year and Feb 29. `utcToday`. `inServerDueRange` at UTC − 2, − 1, + 366 and + 367. `dueDateProblem` for yesterday, today, + 365 and + 366. `toggleDueChip` gives +3, +7 and +14 from Dec 1 (Dec 4, 8, 15), releases on a second tap, moves between chips, and "Pick a date" starts empty and forgets on release. `choiceFor`. `dueChoiceDate('')` is null. `hasUnpaidForOverdue`: organizer with one line unpaid; all paid; a line fully covered by a pending claim (Q3, false); a partly covered one (true); a joined member with only someone else's line unpaid (false). `dueDisplay`: none, Dec 1 to Dec 15 is "Due Dec 15", Dec 15 not red, Dec 16 unpaid is "Overdue since Dec 15", Dec 16 all paid is neutral (Q2), year rule both ways, the 'long' form. `canEditDueDate`: joined, practice, draft, no lines, all paid (false); unpaid (true); paid then a payment removed (true again). `dueSavedText`. |
| `src/lib/format.test.ts` | `formatShortDate` and `formatWeekdayDate`, with and without the year. |
| `src/lib/sessionValidation.test.ts` | `parseSession` keeps `dueDate: '2026-12-15'`, leaves the key out for a missing, null or malformed value, and drafts parse the same way (the server decides). |
| `src/lib/apiValidation.test.ts` | `isDueDateRequest` (own key only, not arrays or null). `parseDueDateInput`: set, null, an extra key, malformed values, out of range, both edges (fixed `nowMs`). `finishDueDate`: in range, out of range, malformed and undefined. |
| `src/lib/sessionSaveApi.test.ts` | Extend the `_shared.js` mock with `lockSessionRole` (scripted `db.access`) and answer `select status from expense_sessions` with `db.status`. **PATCH `{ dueDate }`:** owner and closed gives 200 `{ dueDate }` and one `update expense_sessions set due_date = ?::date …` whose values include the date, `s1` and `user_a`, then commit. `null` removes. A participant gets 403 `organizer_only` with no update and a rollback. A stranger gets 404 with no update. A draft gets 409 `not_finished` with no update. Malformed or out-of-range values get 400 with no `connect`. No user gets 401. A practice id gets 400. `{ activityAt }` still takes the open path (no `lockSessionRole`). **PUT:** the closed path's update has no `due_date` even when the body has one. Draft to closed with an in-range date writes it; with an out-of-range or malformed one it writes null and still returns 200. Draft to draft with a date writes null. |
| `src/lib/loadSessions.test.ts` | The owned and joined queries contain `due_date::text as due_date`. `due_date: '2026-12-15'` comes out as `dueDate: '2026-12-15'`, and null as null, on owned and joined sessions. A joined session keeps `dueDate` through `participantView`, while `participants` stays empty and `me` is the member. `sessionsState` changes when the due date changes, for the owner and a participant, and an unrelated account's list hashes the same. |
| `src/components/summary/finishSession.test.ts` | Render with `offerDueDate: true`: "Payment due (optional)", four chips in order with `aria-pressed="false"`, no date input, and the group before "Which one are you?". With `false`: no "Payment due". Update the source checks to `closeSession(me, dueDate, resolve)` and `onClosed(closeSaved, dueDate)`, and assert `settlementPairs` decides `offerDueDate`. |
| `src/components/collection/dueDate.test.ts` (new) | `DueDatePicker` with `today="2026-12-01"`: `week1` pressed shows "Due Tue, Dec 8" with that chip `aria-pressed="true"`; `pick` with "2026-11-30" shows the early error, `aria-invalid="true"` and `aria-describedby`, and no Due line; `min` and `max` are "2026-12-01" and "2027-12-01". `DueDateDialog` with a stored date: title, line, "Pick a date" pressed, input value, "Remove due date", and Save disabled (same as stored). Without a date: no Remove. **Card** (fixed date Dec 1): an organizer's card due Dec 15 shows "Due Dec 15" after "Finished …" in the header button; on Dec 16 unpaid it has the `overdue` class and "Overdue since Dec 15"; the open card has "Change due date" with its aria-label; without a date it has "Add a due date"; all paid has no button; a practice id has neither; a Needs setup card has the line and the button; a joined card has the line after "Shared by" and no button. **History detail:** the meta line reads "Finished … · Due December 15, 2026 · Ana, Ben and Carla"; overdue wraps only that part; the organizer gets the button and a joined member doesn't. **Source checks:** the new `.module.css` phone rules sit inside `@media (max-width: 640px)`, and `CollectionCard.module.css` has no new phone rule. |
| `src/pdf/SoaDocument.test.ts` | With `dueDate: '2026-12-15'`, page 1's header has a "Payment Due" cell in `headerLabel` with `marginTop: 8`, then "December 15, 2026" in `headerValue`, after the grand total. Without it, no "Payment Due" anywhere. Page 2 is the same with or without. |
| `src/lib/whatsNew.test.ts`, `src/components/onboarding/dialogs.test.ts` | Add the 5th v3 note to the exact list and to the `latest` and `v3` arrays. Update test names that say "eight" or "four" notes to nine and five. |
| `steps.test.ts`, `targets.test.ts`, `guides/guides.test.ts` | Unchanged, and must pass. |

Existing `joinedCards.test.ts` cases that render an open, unpaid organizer card now also contain "Add
a due date". If one asserts what a row holds exactly, that assertion is widened for the new row only,
and the change is listed in the developer's report.

### Acceptance criteria mapping

"T" means the ui-ux-tester checks it on :3000 at 360 x 740 and 1280 x 800.

| AC | Verified by |
| --- | --- |
| 1.1, 1.3, 1.4, 1.5, 1.6, 1.7, 1.11 | `finishSession.test.ts`, `dueDate.test.ts` (both files); T |
| 1.2, 1.8 | `sessionSaveApi.test.ts` (finish writes the date, or null); T: reload shows it |
| 1.9 | T: SOA at finish shows PAYMENT DUE, also with the network throttled or offline |
| 1.10, 1.12, 1.13, 1.14 | T: keyboard, screen reader, phone picker, 10-member scroll |
| 2.1, 2.2, 2.3, 2.6 | `SoaDocument.test.ts`; T: each download place |
| 2.4 | T: edit, download, remove, download |
| 2.5 | T: SOAs at 2, 10 and 20 members with a 60-character name and the QR, compared with the same session without a date |
| 3.1 to 3.6 | `dueDate.test.ts` (lib and card); T |
| 3.7 | T: phone, long title |
| 3.8, 3.9 | `dueDate.test.ts` (line inside the header button); contrast stated in 6.5; T |
| 4.1, 4.2, 4.3, 4.7, 4.13 | `dueDate.test.ts`; T |
| 4.4, 4.5, 4.6, 4.9, 4.11 | T: saving state, focus return, announcements, offline failure and retry, phone |
| 4.8, 4.10 | `dueDate.test.ts` (History button); T: both screens update; reload |
| 4.12 | Code (no `finishSoaJobs` use in the dialog), reviewer; T |
| 5.1 | `dueDate.test.ts` (joined card and History detail) |
| 5.2, 5.3 | T: second account, visible tab within 20 s; background tab and return |
| 5.4 | T |
| 5.5 | `sessionSaveApi.test.ts`; T: a forged `PATCH` from the joined account in devtools gets 403 |
| 5.6 | `loadSessions.test.ts` |
| 6.1, 6.2, 6.3, 6.5 | `dueDate.test.ts`; T |
| 6.4 | T |
| 7.1 | Review of the SQL; running `apply-schema.ts` twice (with the owner's OK) |
| 7.2 | `format.test.ts`, `loadSessions.test.ts` (`::text`), and UTC-only formatters; T with the device time zone changed if practical |
| 7.3, 7.4, 7.5, 7.6 | `sessionSaveApi.test.ts`, `apiValidation.test.ts` |
| 7.7 | `loadSessions.test.ts` |
| 7.8 | `sessionSaveApi.test.ts` (closed path never writes it; draft path writes null without the key); T on sit or qat after the column exists |
| 8.1, 8.4 | `dueDate.test.ts` (practice id); `guides.test.ts`; T: the Collection guide |
| 8.2, 8.3 | The three onboarding tests; T: the first-run tour |
| 9.1 | `whatsNew.test.ts`, `dialogs.test.ts` |

Before calling it done: `npm run lint`, `npx tsc -b`, `npm test`, `npm run build`, with real results.

## 9. Documentation impact

For the documentation-engineer, when the owner asks:

- **API reference:** the `PATCH /api/sessions/:id` `{ dueDate }` body, its statuses and its
  `organizer_only` and `not_finished` codes; `dueDate` on every session in `GET /api/sessions`; and
  the `PUT` finish storing it.
- **Data model:** `expense_sessions.due_date`, and that only the finish and the `PATCH` write it.
- **User guide:**
  - the Finish dialog's Payment due group;
  - the due and overdue line on cards and History detail;
  - adding, changing and removing the date;
  - PAYMENT DUE on the SOA;
  - that members see it read-only;
  - History detail's Finished date now shows the local day.
- **What's new list:** the 5th v3 note.

## 10. Tasks

1. **Schema:** add the alter to `scripts/db/schema.sql`. **Don't run it.** Ask the coordinator for
   the owner's OK before applying it to `main` (needed before the owner's check on :3000).
2. **Lib and tests:** `src/lib/dueDate.ts`, plus the `format.ts` formatters, then `dueDate.test.ts`
   and the `format.test.ts` additions. Verify: they pass.
3. **Type and parser:** `Session.dueDate?` in `src/types/index.ts`; `parseSession` in `storage.ts`;
   `sessionValidation.test.ts`. Verify: `guides.test.ts` still passes.
4. **Validation:** `isDueDateRequest`, `parseDueDateInput` and `finishDueDate` in `api/_validate.ts`;
   `apiValidation.test.ts`.
5. **API:** the `PATCH` branch and the `PUT` draft path in `api/sessions/[id].ts`;
   `sessionSaveApi.test.ts`. Verify: `apiImports.test.ts` passes.
6. **Read path:** `api/_shared.ts` selects and `base()`; `loadSessions.test.ts`.
7. **Client state:** `setDueDate` in `useServerSessions.ts`, `useMemorySessions.ts` and
   `SessionsStoreContext.tsx`; the `closeSession` signature in the store and `AppDataContext.tsx`.
8. **SOA:** `downloadSoa.ts`, `SoaDocument.tsx` and `ExportSoaButton.tsx`; `SoaDocument.test.ts`.
9. **Finish:** `DueDatePicker` and its CSS; `FinishSessionDialog`, `CloseSessionButton`,
   `SummaryPage`, `SessionWorkspace` and `App.tsx`; `finishSession.test.ts`.
10. **Edit:** `DueDateDialog.tsx` and its CSS.
11. **Display:** `CollectionCard.tsx` and its CSS; `HistoryDetailPage.tsx` and its CSS (Q4 included).
12. **What's new:** the note, `whatsNew.test.ts` and `dialogs.test.ts`.
13. **UI tests:** `src/components/collection/dueDate.test.ts`; adjust `joinedCards.test.ts` only
    where the new row shows up.
14. **Checks:** run the onboarding tests, then `npm run lint`, `npx tsc -b`, `npm test` and
    `npm run build`.
15. **After the owner's OK and the column on `main`:** `npm run dev:full` and the intake's
    verification list on :3000. Give the owner the URL and branch.

## 11. Risks and effort

| Risk | Guard |
| --- | --- |
| :3000 fails to load until the column exists, because local shares `main` | The column is applied first, with the owner's OK (section 3). It is additive, so sit, qat and uat keep working. |
| An unrelated save restores or wipes a date | The closed path never writes `due_date`. The draft path writes it only from a closing save. Tests assert both (AC-7.3, AC-7.6). |
| A day shift east or west of UTC | `::text` on read, a `date` column, UTC-only formatters, and `addDays` in UTC arithmetic. |
| An edit right after Finish reaches a stored draft (409) | `setDueDate` waits for `queue.settled` first (S5). |
| A load racing an edit shows the old date | `settledDuringLoad` keeps the on-screen copy for that load, as joins do. |
| A participant writes the date | `lockSessionRole` gives 403 `organizer_only`. The UI never offers it. Tested. |
| Guide seeds stop round-tripping through `parseSession` | `dueDate` is optional, and `parseSession` adds it only when set (S2). |
| Every open tab reloads quietly once after the deploy | Accepted in A22: it's silent and happens once. |
| Existing card tests assert the exact content of rows that now gain "Add a due date" | They are widened only for the new row, and the change is reported. |
| v3 reaches uat before this ships | The ship check in 6.8. |
| SOA header overflow at 20 members | Two short lines are added to a column capped at 40%; the tester checks AC-2.5. |

**Size: medium.** About 20 files, mostly small edits, with two new components and one new lib file.
Risk is low to medium. The data change is a single nullable column, and the riskiest part (the
`PUT` and `PATCH` rules) is fully covered by handler tests.

## 12. Decisions for the user

1. **Apply the column to Neon `main` (needed before your check on :3000).** The SQL is in section 3:
   one `add column if not exists`, nullable, with no backfill. **Recommended: yes, when the developer
   reaches task 15.** The developer stops and asks for this at that point; nothing touches the
   database before then.
2. **Approve this spec.** There is no other open trade-off. The defaults chosen are S1 to S12 above.
   The ones you are most likely to have a view on:
   - S7: History detail's button on its own row under the "Finished …" line;
   - S9: "Remove due date" as a plain button at the left of the actions.

## 13. Addendum (2026-12-01): due date is final, card line, empty Collection help

Status: **waiting for the owner's go.** Branch `due-date-final`, made from `origin/main` at
`d0bab34` (PR #183 merged). Size: **small to medium**, low risk: mostly deletions, one CSS layout
on the card, and one move on the empty Collection page. **No schema change** (`due_date` stays as
it is, nothing to apply to Neon) and **no new dependency**. No `data-tour` target is touched.

Source: the owner-approved brief of 2026-12-01 (three follow-ups to PR #183, on qat, not yet on
uat). Its decisions are settled and this section only says how to build them:

1. The Collection card shows `Finished December 1, 2026 | Due December 8, 2026` on one line, with
   Due as an amber pill in bold, red as `Overdue since …` by the existing rule.
2. On an empty Collection, "Need help?" sits centred under "+ New Collection", or under the
   description in "All settled".
3. The due date chosen at Finish is final: nobody can add, change or remove it afterwards, in the
   app or through the API.

### 13.1 What this supersedes

The rest of this spec stays in force except:

- **Removed:** S5, S6, S7's button, S9, S10; section 4's `PATCH { dueDate }` contract; 6.1's
  `setDueDate`; 6.6 entirely; the `DueDateButton` parts of 6.5 and 6.7; `canEditDueDate`,
  `choiceFor` and `dueSavedText` in section 5; the edit rows of section 8.
- **Changed:**
  - 6.5's header line (now 13.4);
  - `dueDisplay`'s 'short' style (gone, see 13.3);
  - 6.8's note body (13.7);
  - BR-D5, which now reads "only the save that finishes the session writes it".
- **Retired requirements:** AC-4.1 to AC-4.13, the 403 half of AC-5.5 (now a 400, AC-12.5) and
  BR-D12. AC-3.1, AC-3.4 and AC-3.7 are replaced by AC-10.1, AC-10.4 and AC-10.9.

### 13.2 Spec assumptions (defaults chosen here)

- **S13 The guard is a 400, not a silent ignore.** A `PATCH /api/sessions/:id` whose body has its
  own `dueDate` key, whatever its value and whatever else it carries, gets **400**
  `{ error: "A due date can't be changed after Finish.", code: 'due_date_final' }` before any
  database work. Why not ignore the key:
  - The only sender is a tab loaded before this deploy, whose `setDueDate` treats any `res.ok` as
    saved. A 204 would put a date on that screen that the server never stored, until a reload.
    With a 400, that tab says "Couldn't save the due date" instead, which is the truth.
  - A body with `dueDate` and `activityAt` together is malformed, and the open's write must never
    act on it.
  - It matches the route's rule that the server says no rather than guessing.
- **S14 The guard check lives in `api/_validate.ts`** as `carriesDueDate(raw)`. It is a 2-line
  own-key check, kept because the brief removes `isDueDateRequest` and the route still needs to
  recognise the body to refuse it. The name says what it is now for.
- **S15 A joined card's line order.** Line 1 is `Finished … | Due …`. "Shared by …" is line 2. The
  due part therefore moves above "Shared by", where it used to sit below it.
- **S16 Where the card line shows.** `CollectionCard` renders only on Collection (the organizer's
  cards, joined cards and the guide's practice cards, which never have a date). The History tab's
  list uses `SessionCard`, which has never shown a due date. That doesn't change. History detail
  keeps its `Finished … · Due … · names` line and loses only the button.
- **S17 Before the first load** (no list yet, or a failed load, with no empty state on screen),
  "Need help?" keeps its top-right row, as today. So does the profile-error state. Only the two
  empty states move it.
- **S18 Hati has one theme.** `src/styles/tokens.css` defines only the dark palette, so there is no
  second theme to check. The contrast figures in 13.4 are for it.

### 13.3 Layers touched

| Layer | File | Change |
| --- | --- | --- |
| Schema | `scripts/db/schema.sql` | **Comment only** above the `due_date` alter: replace "Only the save that finishes the session and the organizer's due-date PATCH write it; every other save leaves it as stored." with "Only the save that finishes the session writes it; nothing changes it after that." No statement changes, nothing to apply. |
| Types | `src/types/index.ts` | `Session.dueDate` doc: "it is set when the session is finished or later from its card" becomes "it is set only when the session is finished and never changed after". |
| API | `api/_validate.ts` | Delete `isDueDateRequest` and `parseDueDateInput`. Add `carriesDueDate` (13.5). Keep `finishDueDate`, `isPlainObject` and the `inServerDueRange`/`parseDueDate` import (still used by `finishDueDate`). |
| API | `api/sessions/[id].ts` | Replace the whole `if (isDueDateRequest(raw)) { … }` block with the guard (13.5). Imports: drop `lockSessionRole`, `isDueDateRequest`, `parseDueDateInput`; add `carriesDueDate`. Top comment (13.5). |
| Lib | `src/lib/dueDate.ts` | Delete `canEditDueDate`, `dueSavedText`, `choiceFor`. `dueDisplay` loses its `style` parameter and always uses `formatLongDate` (13.4). Imports become `{ isJoined, settlementPairs }` from `./collection.js` and `{ formatLongDate }` from `./format.js`; `isPracticeId` is no longer imported. |
| Lib | `src/lib/format.ts` | Delete `formatShortDate`, `shortDateFormatter` and `shortDateYearFormatter`: their only callers were the 'short' style and `dueSavedText`. `formatWeekdayDate`, its two formatters and `calendarDate` stay (the Finish dialog's picker uses them). |
| Lib | `src/lib/whatsNew.ts` | The v3 "Payment due dates." body (13.7). |
| Client state | `src/hooks/useServerSessions.ts` | Delete `setDueDate` from `SessionsBackend` (with its doc comment), its `useCallback` and its entry in the returned object. `withDeadline`, `WRITE_TIMEOUT_MS`, `settledDuringLoad` and `queue.settled` all have other users and stay. |
| Client state | `src/hooks/useMemorySessions.ts` | Delete `setDueDate: () => Promise.resolve(false),` and the comment line "It is never finished into History either, so it has no due date to set (A6)." The line above it (BR-G9) stays. |
| Client state | `src/context/SessionsStoreContext.tsx` | Delete `setDueDate` from `SessionsStoreValue` (with its doc line), the destructure, the value object and the `useMemo` dependency list. |
| UI | `src/components/collection/DueDateDialog.tsx`, `DueDateDialog.module.css` | **Delete both files.** |
| UI | `src/components/collection/DueDatePicker.tsx` | Its only caller now is the Finish dialog. Delete the `disabled` prop and its two uses, since only the edit dialog passed it. Make `label: string` required and render its `<span id={labelId}>` unconditionally. Update the doc comments as follows: <ul><li>the component's "shared by the Finish dialog and the edit dialog" becomes "for the Finish dialog";</li><li>`labelId`'s becomes "The id the picker gives its label, which names the group".</li></ul> `FinishSessionDialog.tsx` already passes `label`, so it doesn't change. |
| UI | `src/components/collection/CollectionCard.tsx` + `.module.css` | The date line (13.4). Delete both `DueDateButton` lines (the Needs setup body and `CollectionCardBody`), with the comment above the second. Delete the `DueDateButton` import and `canEditDueDate` from the `dueDate` import. |
| UI | `src/pages/HistoryDetailPage.tsx` | Delete the `DueDateButton` import, the `{/* Its own row … */}` comment and the `canEditDueDate(session) && <DueDateButton …/>` line. Import only `dueDisplay`, and call `dueDisplay(session, todayIso())`. The meta line, `HistoryDetailPage.module.css` and its `.overdue` don't change. |
| UI | `src/pages/CollectionPage.tsx` + `.module.css` | "Need help?" in the empty states (13.6). |
| Tests | see 13.9 | |
| Tour | none | 13.8 |

**Orphan check.** After the change, this must print nothing:

```sh
grep -rnE "DueDateButton|DueDateDialog|canEditDueDate|dueSavedText|setDueDate|isDueDateRequest|parseDueDateInput|choiceFor|formatShortDate|data-due-date-edit|due-date-title|can change the due date" src api scripts
grep -n "lockSessionRole" "api/sessions/[id].ts"
```

(The second line checks only this route: `lockSessionRole` stays in `_shared.ts` and the payments,
claims and participants routes.)

The developer also confirms that `useEffect`, `useRef` and `todayIso` are still used in
`CollectionCard.tsx`. They are: the "Already settled" focus logic uses the first two, and
`dueDisplay` uses `todayIso`. Then `npm run lint` must report no unused import.

### 13.4 Card line

**`dueDisplay`** (`src/lib/dueDate.ts`):

```ts
/**
 * The due part of a card's or History detail's line, or null when the session has no date (BR-D9,
 * A1). Overdue only when `today` is after the date (never on it, AC-3.3) and `hasUnpaidForOverdue`
 * holds (BR-D8); once nothing is unpaid it stays a neutral "Due …" (Q2). Always the full date,
 * "Due December 15, 2026" or "Overdue since December 15, 2026", via formatLongDate.
 */
export function dueDisplay(
  session: Pick<Session, 'dueDate' | 'role' | 'me' | 'members' | 'records' | 'payments' | 'claims'>,
  today: string,
): DueDisplay | null {
  const due = session.dueDate ?? null;
  if (due === null) return null;
  const overdue = today > due && hasUnpaidForOverdue(session);
  return { text: `${overdue ? 'Overdue since' : 'Due'} ${formatLongDate(due)}`, overdue };
}
```

**`CollectionCard.tsx`**, `summary`:

- `const due = dueDisplay(session, todayIso());` keeps its "Read at render …" comment.
- `finished` keeps `formatLocalDate`, which already gives "December 1, 2026".
- Replace the `finished` meta span, the joined line and the old due span with the block below. The
  title, `summaryDetail`, `MoneySummary` and `toConfirm` stay as they are.

```tsx
<span className={styles.title}>{title}</span>
{/* Finished and the due pill share a line where it fits. When it doesn't, the pill wraps as a
    whole onto its own line and the bar is clipped with it, as MoneySummary does with its dot.
    The bar is decoration: the two parts are separate items, so the header button's name reads
    "Finished … Due …" without it. "Overdue" is said in words, so colour is never the only cue. */}
<span className={`${styles.meta} ${styles.dates}`}>
  <span className={styles.datesRow}>
    <span className={styles.finished}>{finished}</span>
    {due !== null && (
      <span className={styles.dueSide}>
        <span aria-hidden="true" className={styles.dueSep}>
          |
        </span>
        <span className={`${styles.due} ${due.overdue ? styles.overdue : ''}`}>{due.text}</span>
      </span>
    )}
  </span>
</span>
{joined && <span className={styles.meta}>{sharedByLine(session.organizerName ?? null)}</span>}
```

**`CollectionCard.module.css`**: replace the existing `.due` and `.overdue` rules (after `.meta`)
with the rules below. There is **no** phone rule. The wrap happens at whatever width the line stops
fitting, so a desktop card where it fits shows one line. A card without a date looks exactly as
today at every width: the 16px padding and the −16px margin cancel out.

```css
/* "Finished … | Due …". The row is pulled 16px to the left and every part starts with 16px of
   room, so a part that wraps to a new line puts its bar in that room, where this box clips it:
   no bar is ever left at the start or end of a line (MoneySummary's technique). */
.dates {
  display: block;
  overflow: hidden;
}

.datesRow {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  row-gap: 4px;
  margin-left: -16px;
}

/* Neither date ever breaks in the middle. */
.finished {
  padding-left: 16px;
  white-space: nowrap;
}

.dueSide {
  display: inline-flex;
  align-items: center;
  white-space: nowrap;
}

.dueSep {
  width: 16px;
  text-align: center;
}

/* The due date stands out as an amber pill in bold, as LineRow's "Unpaid" chip:
   --warn-text on --warn-bg is about 7.9:1. */
.due {
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background: var(--warn-bg);
  color: var(--warn-text);
  font-weight: 700;
  line-height: 1.4;
}

/* "Overdue since …": the same pill in red, --danger-text on --danger-bg, about 7.1:1. After .due
   so it wins at equal specificity. */
.overdue {
  background: var(--danger-bg);
  color: var(--danger-text);
}
```

Notes:

- **Sizes.** `.meta` gives 12px and `--text3` to "Finished" and the bar, as today. DM Sans 700 is
  already loaded (`index.html`).
- **Contrast** (WCAG AA needs 4.5:1 for this text): the amber pill is #e0b357 on #2c2413, 7.86:1.
  The red pill is #f09287 on #2e1c1a, 7.07:1. "Finished" (#6c727d on #1c1f25, 3.41:1) is unchanged
  from today.
- **Widths.** At 360px the header has about 264px for the line. "Finished December 1, 2026" (about
  150px) and a pill of about 140px don't fit together, so the pill wraps under "Finished", left
  aligned with it. The longest pill, "Overdue since September 30, 2026", is about 220px, so it fits
  on its own line at 360px and above. At 1280px the line fits.
- **Accessible name.** The line stays inside the header `<button>`, so its name includes "Finished …"
  and "Due …" (or "Overdue since …"). The bar is `aria-hidden`, so it is never read as "vertical
  line". No `aria-label` is added, so nothing is said twice.

### 13.5 API guard

`api/_validate.ts`, in place of `isDueDateRequest` and `parseDueDateInput`:

```ts
/**
 * Whether a `PATCH` body carries a due date, whatever its value. A due date is set only by the
 * save that finishes a session and is never changed after, so the handler refuses such a body
 * rather than let it reach the open's write (S13).
 */
export function carriesDueDate(raw: unknown): boolean {
  return isPlainObject(raw) && Object.prototype.hasOwnProperty.call(raw, 'dueDate');
}
```

`api/sessions/[id].ts`:

- **Top comment:** "`PUT` replaces one session; `PATCH` records that it was opened; `DELETE`
  removes it." The rest of the comment stays.
- **`PATCH` branch,** directly after `const raw = …`, in place of the removed block:

  ```ts
  // A due date is final: only the save that finishes the session sets one (BR-D5). A body that
  // still carries one, from a tab loaded before that rule, is refused before anything is read,
  // so it can never be taken for an open below.
  if (carriesDueDate(raw)) {
    return res
      .status(400)
      .json({ error: "A due date can't be changed after Finish.", code: 'due_date_final' });
  }
  ```

The order of checks is then:

1. Auth: **401**.
2. Practice id: **400**.
3. `dueDate` key: **400** `due_date_final`. No `connect`, no statement. The same answer for the
   owner, a participant and a stranger, because nothing has been read.
4. `parseActivityInput`: **400**.
5. `ownsSession`: **404**.
6. **204.**

`PUT` doesn't change. Its closed path never mentions `due_date`, and its draft path writes it only
from the save that finishes the session. `Allow` stays `PUT, PATCH, DELETE`. The dates already on
qat stay as stored, including any set through the old `PATCH`.

### 13.6 Empty Collection

`CollectionPage.tsx`, in the `total === 0` branch. Work out `const emptyShown = showsEmptyState(sync.loaded, total);`
next to `total`, then:

```tsx
<>
  {/* Before the first load there is no empty state to hold "Need help?", so it keeps its row. */}
  {!emptyShown && <div className={styles.helpRow}>{help}</div>}
  {/* The card that moved may have been the last one, so its notice is here too. */}
  {movedNotice}
  {/* After a failed load the banner speaks instead of an empty state. */}
  {emptyShown &&
    (settled.length > 0 ? (
      <EmptyState
        title="All settled"
        description="Everything is paid. Settled sessions are in History."
      >
        {help}
      </EmptyState>
    ) : (
      <EmptyState
        title="Nothing to collect yet"
        description="Finish a session, or join one you were invited to, and it will show up here."
      >
        {onJoin && (
          <Button variant="primary" size="lg" id="collection-join" onClick={onJoin}>
            + New Collection
          </Button>
        )}
        {help}
      </EmptyState>
    ))}
</>
```

- **Position.** `EmptyState` is a centred column at every width, so "Need help?" is centred under
  the button, or under the description when there is no button. `EmptyState.module.css`'s existing
  `.empty > button { margin-top: 1rem }` spaces it from what is above, as it does the button.
- **No new CSS.** On a phone, `.help`'s existing 12px block padding makes it a thumb-sized target,
  and the visible gap under the button is about 32px instead of 20px. That is expected.
- **`.helpRow`'s comment** in `CollectionPage.module.css` becomes: "With no heading and no empty
  state (the profile failed, or the list hasn't loaded yet), "Need help?" sits alone at the right."
- **One instance only.** The id stays `collection-help`, and `onHelp` and the `aria-label` don't
  change. Its four places (profile-error row, pre-load row, empty state, Summary heading row) can
  never show together, so there is only ever one `#collection-help`, and `App.tsx:464`'s focus
  return finds it in the empty state too.
- **Unchanged:** the Summary heading row (`.headRow`) and its `-12px`/`-22px` margins, and the
  profile-error state.

### 13.7 What's new

`src/lib/whatsNew.ts`, v3 "Payment due dates." note, the exact new body:

```ts
body: 'When you finish a session, you can set the date everyone should pay by. It shows on the SOA and on the Collection card, and turns red once it has passed.',
```

The title, the version (3) and the order don't change. v3 isn't on uat, so 6.8's ship check still
holds as written.

### 13.8 Onboarding tour impact

**None.**

- No `data-tour` attribute is added, moved, renamed or duplicated. `collection-owed` and
  `collection-mark-all` lose a sibling row before them (the edit button), and nothing inside them
  changes. `CollectionCard.tsx` still has exactly two `data-tour` occurrences (`joinedCards.test.ts`).
- Practice cards carry no due date, so the guide's card headers render only "Finished …". That is
  identical on screen, inside the new wrapper.
- `#collection-help` is not a tour target, and practice passes no `onHelp`
  (`guides.test.ts:393` still holds).
- `steps.test.ts`, `targets.test.ts` and `guides/guides.test.ts` must pass unchanged.

### 13.9 Acceptance criteria

These continue the requirements' numbering (AC-1 to AC-9). "Today" means the viewer's local date.

**Card line**

- **AC-10.1** Given my card for a session finished December 1, 2026 and due December 8, 2026, viewed
  any day from Dec 1 to Dec 8 at 1280px, collapsed or open, then the header shows
  `Finished December 1, 2026 | Due December 8, 2026` on one line, with "Due December 8, 2026" in a
  bold amber pill.
- **AC-10.2** Given today is Dec 9 or later and `hasUnpaidForOverdue` holds for me, then the pill is
  red and reads "Overdue since December 8, 2026". On Dec 8 itself it is the amber "Due …".
- **AC-10.3** Given the date has passed but nothing is unpaid for me, then the pill stays the amber
  "Due December 8, 2026" (Q2).
- **AC-10.4** Given any due date, in this year or another, then it is always the full date with the
  year.
- **AC-10.5** Given a session with no due date, then the header shows "Finished …" alone, with no
  bar, and looks exactly as it did before at every width.
- **AC-10.6** Given a joined member's card, then line 1 is `Finished … | Due …` and "Shared by …" is
  the next line (S15). Given a Needs setup card with a date, then it has the same line.
- **AC-10.7** Given a screen reader on the card's header button, then its name includes "Finished
  December 1, 2026" and "Due December 8, 2026" (or "Overdue since …"), never the bar, and nothing
  twice.
- **AC-10.8** Given contrast, then the amber pill's text is at least 4.5:1 on its background
  (7.86:1), and so is the red pill's (7.07:1).
- **AC-10.9** Given a phone at 360px or 375px where the line doesn't fit, then the pill sits on its
  own line under "Finished …", aligned to its left edge. No bar is visible, neither date breaks
  across lines, and the page has no horizontal scroll.

**Empty Collection**

- **AC-11.1** Given Collection with no cards and no settled session, with "+ New Collection" shown,
  then "Need help?" is centred directly under that button, and nothing sits at the top right.
- **AC-11.2** Given the same state without "+ New Collection", then "Need help?" is centred under the
  description.
- **AC-11.3** Given "All settled", then "Need help?" is centred under "Everything is paid. Settled
  sessions are in History."
- **AC-11.4** When I activate it, then the Collection guide starts as before. When the guide ends,
  focus returns to it.
- **AC-11.5** Given any state of the page, then there is at most one `#collection-help`. With cards it
  is still beside "Summary", and if the profile fails it is still at the top right.
- **AC-11.6** Given a phone (360px), then both empty states are centred with no horizontal scroll.

**Due date is final**

- **AC-12.1** Given my open Outstanding or Needs setup card, with or without a due date, paid or
  not, then there is no "Add a due date" or "Change due date" control.
- **AC-12.2** Given History detail, for the organizer or a joined member, then there is no such
  control, and the line still reads `Finished … · Due … · names` with the overdue part in red.
- **AC-12.3** Given the Finish dialog, then the Payment due group works as before, the date is saved
  with the close, and the SOA prints PAYMENT DUE (regression of AC-1.x and AC-2.x).
- **AC-12.4** Given a session finished without a date, then nothing in the app can give it one.
- **AC-12.5** Given `PATCH /api/sessions/:id` from a signed-in account, with a body that has its own
  `dueDate` key, whether a date, `null`, malformed or alongside `activityAt`, then the response is
  **400** `{ error: "A due date can't be changed after Finish.", code: 'due_date_final' }`. No
  database connection is made, and neither `due_date` nor `activity_at` changes. This holds for the
  owner, a participant and a stranger.
- **AC-12.6** Given that `PATCH` with no user, then **401**. With a practice id, then **400**
  "Practice sessions are never saved." Both as before.
- **AC-12.7** Given `PATCH { activityAt }`, then **204** for the owner and **404** otherwise, as
  before.
- **AC-12.8** Given `PUT` on a stored finished session whose body has a `dueDate`, then `due_date`
  isn't written, as before.
- **AC-12.9** Given What's new, then the v3 "Payment due dates." note reads exactly as in 13.7.

### 13.10 Test plan

Static and pure tests only, as in section 8. Write or change the tests first and watch the new
assertions fail.

| File | Change |
| --- | --- |
| `src/lib/apiValidation.test.ts` | Replace the `isDueDateRequest` and `parseDueDateInput` cases with `carriesDueDate`: true for `{ dueDate: '2026-12-15' }`, `{ dueDate: null }`, `{ dueDate: 5 }` and `{ dueDate: 'x', activityAt: '…' }`; false for `{ activityAt: '…' }`, `null`, `[]`, `'dueDate'` and an object whose `dueDate` is inherited (`Object.create({ dueDate: 1 })`). Keep the `finishDueDate` test. Rename the describe to "the due date on a write". |
| `src/lib/sessionSaveApi.test.ts` | **Harness:** delete `access`, `status` and `locks` from `db` and from `beforeEach`, the `select status from expense_sessions` row branch, and the `lockSessionRole` mock. Keep `owns` and `patch()`. **Replace** `describe('PATCH /api/sessions/:id with a due date')` with `describe('PATCH /api/sessions/:id never changes the due date')`: <ul><li>`{ dueDate: soon }`, `{ dueDate: null }`, `{ dueDate: 'Dec 15' }` and `{ dueDate: soon, activityAt: '2026-11-05T00:00:00.000Z' }` each get 400 with the exact body, and `db.connects` and `db.statements` stay 0. Also with `db.owns = true`, so it isn't access that refuses.</li><li>No user is 401 with no statements. A practice id is 400 `'Practice sessions are never saved.'`.</li><li>`{ activityAt }` with `db.owns = true` is still 204, and its update contains `activity_at = greatest` but not `due_date`.</li></ul> The `PUT … and the due date` describe stays as it is. |
| `src/lib/dueDate.test.ts` | Delete the `canEditDueDate`, `dueSavedText` and `choiceFor` cases and imports. Every `dueDisplay` call drops its third argument, and the expected texts become "Due December 15, 2026" and "Overdue since December 15, 2026". Replace the year test with "always gives the year": `'2027-01-05'` on `'2026-12-01'` is "Due January 5, 2027". Fold the 'long form' test into the others. |
| `src/lib/format.test.ts` | Delete the `formatShortDate` expectations and import. Rename the describe to `formatWeekdayDate`. |
| `src/lib/whatsNew.test.ts` | The v3 body as in 13.7. `dialogs.test.ts` checks titles only and doesn't change. |
| `src/components/collection/dueDate.test.ts` | <ul><li>**Remove:** the `DueDateDialog` import and describe.</li><li>**`DueDatePicker`:** pass `label: 'Payment due (optional)'`.</li><li>**Card describe**, renamed "the due pill on a Collection card", fixed Dec 1: <ul><li>the header has "Finished November 2, 2026", then `aria-hidden="true"` `|`, then a `_due_` span "Due December 15, 2026", in that order;</li><li>Dec 16 unpaid gives "Overdue since December 15, 2026" on a span with both `_due_` and `_overdue_`;</li><li>Dec 15 isn't `_overdue_`;</li><li>no date gives no `|` and no `_dueSep_`;</li><li>a joined card has "Due December 15, 2026" before "Shared by Ana" in the header;</li><li>a Needs setup card has the line.</li></ul></li><li>**No edit control:** the open organizer card (with a date, without one, and Needs setup) contains none of "Add a due date", "Change due date" or `data-due-date-edit`.</li><li>**History detail:** the no-date case asserts `not.toContain('Add a due date')`, and "gives the organizer the button" becomes "offers the organizer no way to change it". The other History cases stay.</li><li>**Styles:** drop `DueDateDialog.module.css` from the loop. Add: `existsSync(resolve(__dirname, './DueDateDialog.tsx'))` is false. The card's phone part has no `.dates`, `.datesRow`, `.due` or `.dueSep` rule. Its top level contains `.dates {` with `overflow: hidden`, `.datesRow {` with `flex-wrap: wrap` and `margin-left: -16px`, `.due {` and `.overdue {`.</li></ul> |
| `src/pages/CollectionPage.test.ts` | <ul><li>Replace "shows above the empty state too (AC-TG10.5)" with three cases:<ul><li>`render([], noop, noop)`: one `id="collection-help"`, after `+ New Collection`, and no `_helpRow_`.</li><li>`render([], noop)`: after the description text.</li><li>**All settled:** a fully paid owned session (Ana paid 300 for Ana, Ben and Carla; payments Ben→Ana and Carla→Ana of 10000 each; `me: 'Ana'`, as `finished(…, { payments: [pay('Ben'), pay('Carla')] })` in `dueDate.test.ts`). It renders "All settled" and one `collection-help` after "Settled sessions are in History.", with no `_helpRow_`.</li></ul></li><li>The Summary-row case and the absent-without-`onHelp` case stay.</li></ul> |
| `steps.test.ts`, `targets.test.ts`, `guides/guides.test.ts`, `joinedCards.test.ts`, `finishSession.test.ts`, `SoaDocument.test.ts`, `loadSessions.test.ts` | Unchanged, and must pass. |

"T" below means the ui-ux-tester on the local build at 360×740, 375×812 and 1280×800.

| AC | Verified by |
| --- | --- |
| 10.1, 10.2, 10.3, 10.5, 10.6 | `dueDate.test.ts` (card); T |
| 10.4 | `dueDate.test.ts` (lib) |
| 10.7 | `dueDate.test.ts` (order inside the button, `aria-hidden` bar); T: the name in Chrome's accessibility tree |
| 10.8 | Ratios in 13.4; T |
| 10.9 | `dueDate.test.ts` (no phone rule, the wrap rules present); T: 360 and 375, and a long-month overdue date such as September 30 |
| 11.1, 11.2, 11.3, 11.5 | `CollectionPage.test.ts`; T |
| 11.4 | T: start the guide from the empty state, finish it, and check focus |
| 11.6 | T |
| 12.1, 12.2, 12.4 | `dueDate.test.ts`; the orphan grep in 13.3; T |
| 12.3 | `finishSession.test.ts`, `SoaDocument.test.ts`, `sessionSaveApi.test.ts` (PUT); T: finish with "In 1 week" and open the SOA |
| 12.5, 12.6, 12.7 | `sessionSaveApi.test.ts`, `apiValidation.test.ts`; T: a `PATCH {dueDate}` from devtools gets 400, and the session stays finished with its date |
| 12.8 | `sessionSaveApi.test.ts` (existing) |
| 12.9 | `whatsNew.test.ts` |

### 13.11 Tasks

16. **Tests first:** make the 13.10 test changes, then run `npm test` and see the new assertions
    fail.
17. **API:** `carriesDueDate` in `api/_validate.ts`, and the guard, imports and top comment in
    `api/sessions/[id].ts`. Then the schema.sql comment and the `Session.dueDate` doc comment.
    Verify: `apiValidation.test.ts`, `sessionSaveApi.test.ts` and `apiImports.test.ts` pass.
18. **Client state:** remove `setDueDate` from `useServerSessions.ts`, `useMemorySessions.ts` and
    `SessionsStoreContext.tsx`.
19. **Lib:** in `dueDate.ts`, delete `canEditDueDate`, `dueSavedText` and `choiceFor`, drop
    `dueDisplay`'s `style` and fix the imports. Delete `formatShortDate` and its two formatters from
    `format.ts`. Update the `whatsNew.ts` body. Verify: the lib tests pass.
20. **Remove the edit UI:** delete `DueDateDialog.tsx` and `.module.css`, trim `DueDatePicker.tsx`,
    and take the button out of `CollectionCard.tsx` (both places) and `HistoryDetailPage.tsx`.
21. **Card line:** the `CollectionCard.tsx` summary and CSS (13.4).
22. **Empty Collection:** `CollectionPage.tsx` and the `.helpRow` comment (13.6).
23. **Checks:** run the orphan grep (13.3), which must be empty. Run the three onboarding tests, then
    `npm run lint`, `npx tsc -b`, `npm test` and `npm run build`, and report the real results.
24. **Local run:** `npx vercel dev --listen 3001` in the worktree. Walk the brief's verification list.
    No schema step is needed, because the column already exists on `main`. Then stop for the owner's
    check and give the URL and branch.

### 13.12 Risks

| Risk | Guard |
| --- | --- |
| A tab loaded before the deploy still shows "Change due date" and sends the old `PATCH` | It gets the 400 and its dialog says "Couldn't save the due date". The date isn't changed. Only qat has the old code, and only the owner and Claude use it. A reload clears it. |
| The guard lets a dated body reach the open's write | The guard runs before `parseActivityInput` and before any database work, and the tests cover a body with both keys. |
| Below 360px (320px), "Overdue since September 30, 2026" (about 220px) barely fits its own line and could be clipped at the right | 360px is the narrowest width tested and fits with room. The tester also tries 320px. If it clips there, the developer reports it rather than adding a fix. |
| The accessible name runs the two parts together ("2026Due") | They are separate flex items, the same as MoneySummary's two sides, so Chrome puts a space between them. The tester checks the accessibility tree. |
| The pill's background is close to the card's (#2c2413 on #1c1f25) | It is the same as LineRow's "Unpaid" chip, and the bold amber text is what stands out. The owner judges it at the local check. |
| The guide's card headers change | The new wrapper gives a dateless line the same look. `guides.test.ts` and the tester's guide run cover it. |
| A missed orphan | The grep in 13.3, lint's unused checks and `tsc -b`. |

**Size: small to medium.** About 25 files, mostly deletions, plus one CSS layout and one JSX move.
Risk is low: no data or schema change, and the only API change is a refusal.

### 13.13 Round 1 (2026-12-01): owner feedback after the first local check

The owner approved both changes. They replace what 13.4 and 13.6 say where they differ.

- **No pill (supersedes 13.4's pill, AC-10.1 "pill", AC-10.8).** The due date is bold text, no
  background, border, radius or padding: `--warn-text` (amber) for "Due December 8, 2026" and
  `--danger-text` (red) for "Overdue since …", by the same overdue rule. The line, the bar and the
  wrap are as in 13.4; with no padding the bar sits evenly between the two dates, and a wrapped
  date lines up with "Finished". Contrast on the card's `--surface` (#1c1f25): amber #e0b357 is
  8.45:1 and red #f09287 is 7.21:1. On the hover fill `--surface2` they are 7.67:1 and 6.53:1.
  All pass AA (4.5:1). The earlier optional faint border is dropped with the pill, and so is
  `line-height: 1.4`.
- **No "Need help?" on an empty Collection (supersedes 13.6, AC-11.1 to AC-11.4 and AC-11.6's help
  part).** With no cards (`total === 0`) it is gone in "Nothing to collect yet", in "All settled" and
  before the first load. The round-0 move into `EmptyState` is undone: no `emptyShown`, no `{help}`
  child, and the pre-load `.helpRow` is gone. It stays beside "Summary" when there are cards
  (AC-11.5's "still beside Summary"). The profile-error branch is unchanged: it returns before
  `total` is known, so it still shows `.helpRow` and "Need help?" there. `.helpRow`'s comment now
  names only that case.
- **Focus return.** `App.tsx` focuses `collection-help` with `getElementById(id)?.focus()`, so a
  missing id does nothing. The guide can still start from an empty Collection through the
  first-visit offer (AC-TG10.5) or the account menu's Tutorials, and neither depends on that button
  (neither sets `focusHelp`).
- **Tests.** `CollectionPage.test.ts`: the three empty renders must not contain `collection-help`,
  "Need help?" or `_helpRow_`. `dueDate.test.ts`: `.due` and `.overdue` set colour (and bold) and
  have no background, border or padding.
