# Requirements: Payment due date

Status: Q1 to Q4 answered by the owner on 2026-12-01 (section 9); spec in
[`payment-due-date.md`](payment-due-date.md). Branch `payment-due-date`, made from `join-from-collection` at 76d971e
(which already includes `finish-downloads-soa`). Source: the owner's intake of 2026-12-01
(`giggly-leaping-anchor.md`). The owner's decisions 1 to 4 are settled and are not re-opened here.
The intake's defaults are recorded as assumptions A1 to A7; A8 onwards are the analyst's. Four
questions for the owner are in [section 9](#9-open-questions-for-the-owner), each with a
recommended default.

No money calculation changes. Nobody owes a different amount because of this feature. It adds one
stored field, one write, and a display rule.

## 0. Owner decisions (intake, 2026-12-01)

1. **Setting it.** An optional "Payment due" field goes in the Finish Session dialog
   (`FinishSessionDialog.tsx`), so the SOA downloaded at finish already shows it. Afterwards the
   organizer can change or clear it on the Collection card and in History detail. The next SOA
   download picks up the new value.
2. **Picker.** Quick-pick chips "In 3 days", "In 1 week" and "In 2 weeks", plus "Pick a date",
   which uses the native `<input type="date">`. No new library.
3. **Where it shows.**
   - **SOA:** top right, a "PAYMENT DUE" label and date under GRAND TOTAL, in the same label-over-value
     style.
   - **Collection card:** "Due Dec 15". Once the date has passed and anything is still unpaid, it reads
     "Overdue since Dec 15" in red.
   - **Joined members' view:** the same, read-only.
   - **History detail:** in the header, next to "Finished <date>".
4. **Route:** business-analyst, then the tech-lead spec, then the owner approves the spec, then
   fullstack-developer, then the owner checks, then review and test when the owner says go.

## 1. Problem and outcome

**Problem.** A finished session has no deadline anywhere: not on the SOA, not on the Collection card,
not in History. An organizer who wants friends to pay by a certain day has to say so separately, in
chat. Members who only get the PDF don't see a date at all, and nothing in the app shows that payment
is late.

**Outcome.**
- When finishing, the organizer can set a due date with one tap, or pick an exact date. Skipping it
  works exactly as finishing does today.
- Every SOA of that session shows "PAYMENT DUE" with the date, top right under the grand total,
  whoever downloads it.
- The organizer's Collection card, a joined member's card and History detail show the date. Once
  the date has passed and money is still owed, they show it as overdue, in red.
- Only the organizer can add, change or remove the date afterwards. Joined members pick up a change
  without reloading the page.
- A session without a due date looks exactly as it does today, everywhere, including the SOA.

## 2. Today (from the code)

Points marked **(!)** are traps the tech lead must design around.

- **The Finish dialog** (`src/components/summary/FinishSessionDialog.tsx`) is a `<form>` inside
  `ModalDialog`. It has:
  - the title "Finish Session and Download SOA?";
  - the message paragraph;
  - the MePicker with its "remember" box, shown only when `picking`;
  - Cancel and "Finish & Download SOA".

  Submitting calls `onConfirm(me, remember)`. Every button that isn't the submit button must be
  `type="button"`, or Enter and clicks will finish the session.
- **How finishing runs.** `CloseSessionButton` calls `closeSession(id, me, resolve)`, which sets
  `status: 'closed'`, `closedAt`, `me` and `finishedWithCollection` in **one** save, the same way
  the pick travels with the finish today. It then calls `onClosed(closeSaved)`.
  `App.tsx`'s `onClosed` finds the session in `sessions` and calls
  `startFinishSoa(finished, closeSaved)`. `runFinishSoa` (`src/lib/finishSoa.ts`):
  1. waits up to 30 s (`WRITE_TIMEOUT_MS`) for the close to save;
  2. asks for the invite link only if the save landed;
  3. **always downloads the PDF**, with or without the QR.
- **(!) The finish SOA reads a pre-close copy.** `finished` is taken from `sessions` in `App`'s render
  closure, from before the close was committed. A date chosen in the dialog will not be on that copy,
  so it has to reach the SOA job directly from the dialog, alongside `closeSaved`. It must not be read
  back from the store.
- **(!) The server's lock on finished sessions** (`api/sessions/[id].ts`, `PUT`). The **stored** status
  decides what a save can change:
  - A stored draft saved as closed (Finish) goes down the draft path and writes `status`, `closed_at`,
    `members`, `name`, `me` and `finished_with_collection`. Today `me` is written with
    `coalesce(${me}, me)`.
  - A stored closed session takes only `name`, `activity_at` and `me` (through `closedSessionMe`).
    Everything else in the body is ignored.
  - The row is read with `where id = … and user_id = ${userId}`, so a **participant's PUT gets 404,
    not 403**. Owner decision 1 and the project rules need a participant to get a 403 with a `code`.
    `lockSessionRole` (`api/_shared.ts`) already tells owner, participant and stranger apart, and
    `/api/payments` uses it to return `403 { code: 'organizer_only' }`.
- **(!) A PUT carries the whole session.** "Change who you are" (`setMe`) saves a finished session by
  sending all of it. Two consequences if the due date simply rode on every PUT:
  - A tab that loaded before the date was changed elsewhere would put the old date back the next time
    it saves anything.
  - A "no past dates" check would refuse an unrelated save on an overdue session.

  The due date needs its own narrow write, or a PUT rule that changes the date only when that is the
  write's purpose. The tech lead chooses which (BR-D5).
- **(!) Date columns shift by a day.** `loadContent` explains it: the driver turns a Postgres `date`
  into a JS `Date` at local midnight, and turning that into ISO moves the day back east of UTC.
  Purchase dates are selected as `r.date::text` for that reason, and the due date must be selected
  the same way.
- **What participants receive.** `loadSessions` builds each joined session from the same `base()` as
  an owned one, then passes it through `participantView`, which removes the organizer's pick,
  participants and other people's payments (D1). A field added to `base()` reaches participants as it
  is. The owner wants participants to see the due date (decision 3), and it reveals nothing about
  anyone else.
- **The change check.** `X-Hati-State` is a SHA-1 of `stateText(sessions)`, which is each session as
  the viewer is sent it, minus `activityAt`. A due date on the `Session` object is therefore covered
  automatically, for the organizer's other devices and for every participant.
  - The client checks every 15 s (`CHECK_INTERVAL_MS`) while the tab is visible.
  - It pauses after 5 minutes without input (`IDLE_PAUSE_MS`).
  - It reloads quietly when the user comes back to the tab, once the last load is 30 s old
    (`RELOAD_ON_RETURN_MS`).
- **The client takes the server's JSON as it is** (`useServerSessions` casts the body to
  `Session[]`), but saves go through `parseSession` (`src/lib/storage.ts`) on the server. That parser
  builds a new object field by field, so a new field has to be added there too, or it is dropped on
  the way in.
- **The Collection card's header** (`CollectionCard.tsx`) is a `<button>` (or a `<span>` when the card
  doesn't open) holding:
  - the title;
  - the "Finished November 4, 2026" meta line (`formatLocalDate`, the device's time zone);
  - "Shared by …" on a joined card;
  - the detail lines and the money summary;
  - the green "N to confirm" pill.

  **(!)** Because the header is a button, an edit control can't go in it; it has to go in the open
  body. The body already has a "You are X · Change" row (`YouAre`, `link-action` style), and
  `.meta` is 12px `--text3`. The red token is `--danger-text` (`#f09287`). The app has one (dark)
  theme.
- **Who sees which card.** `buildCard` buckets an organizer's card as `settled` once every pair is
  paid, or once their own lines are paid. Otherwise it is `needsSetup` (the organizer hasn't said who
  they are) or `outstanding`. A joined card is bucketed on the member's own lines only, because a
  participant is never sent other people's payments. Settled cards leave Collection for History.
  `everyLinePaid(session)` is true when every pair's **confirmed** payments cover it; a pending
  "I've paid" claim pays nothing.
- **History detail** (`src/pages/HistoryDetailPage.tsx`) is reached from History and from a card's
  "View details", so it also shows sessions that are still outstanding. Its header has:
  - the title;
  - the date range when the session is named;
  - the meta line `Finished {formatLongDate(closedOn)} · {joinNames(members)}`, for example
    "Finished November 4, 2026 · Ana, Ben and Cy";
  - "Everyone has paid, so the invite link no longer works." when that applies;
  - for a joined session, "Shared by X · You joined as Y";
  - the actions: Download SOA, then Share with members and Delete session for the organizer, or Stop
    tracking for a member.

  **(!)** `closedOn` is `(closedAt ?? createdAt).slice(0, 10)`, a **UTC** day. Near midnight in the
  Philippines it says the day before what the Collection card says (the issue already known from
  2026-11-08). The due date will sit on this same line (Q4).
- **The SOA header** (`src/pdf/SoaDocument.tsx`, `DocHeader`):
  - On the left: the wordmark, "Statement of Account", the name, the period and "Generated …", with
    every date written by `formatLongDate`, for example "December 15, 2026".
  - On the right (`headerRight`, at most 40% wide, right-aligned): `headerLabel` "Members" (7pt, 700,
    uppercase, `text3`), the members, then `headerLabel` "Grand Total" with `marginTop: 8`, then
    `grandTotal` (DM Mono 14pt).

  The SOA has no idea who has paid. It is built by `downloadSoa`, which is called from three places:
  1. the finish job in `App.tsx`;
  2. `ExportSoaButton` on an open Outstanding card, which a joined member also gets, without the QR;
  3. `ExportSoaButton` in History detail.

  Practice never makes an SOA.
- **Practice and guides.** Summary never shows in practice (`PracticeExpenses`: "Unreachable: Summary
  never shows in practice"), so the Finish dialog never opens in a guide. `PracticeCollection` renders
  the real `CollectionPage` over practice seeds. Its tour targets are `collection-totals`,
  `collection-unsettled`, `collection-outstanding`, `collection-owed` (the Owed to you section),
  `collection-mark-all` and `collection-done`. The first-run tour targets `finish-session`, the
  Finish button itself, not the dialog.
- **(!) One database for local, sit, qat and uat.** Neon `main` is shared. The build can't even be
  checked on :3000 until the new column exists on `main`, so the owner's OK to apply the schema is
  needed **before** the owner's check, not only before shipping. The column is additive and nullable,
  so the older code on sit, qat and uat keeps working once it exists.
- **What's new** (`src/lib/whatsNew.ts`): `WHATS_NEW_VERSION = 3`, with four v3 notes (Joined
  sessions, "I've paid", Collection and History, New Collection). v3 is on qat, not yet on uat.

## 3. Assumptions

From the intake's defaults (settled):

- **A1** The due date is optional. With no date, nothing shows anywhere, including the SOA.
- **A2** It is stored as a calendar date, with no time or time zone, in a new additive column. The
  tech lead gives the exact SQL, for example `alter table expense_sessions add column if not exists
  due_date date;`, which is idempotent and non-destructive. **Running it on Neon `main` needs the
  owner's explicit OK at the time** (see section 2: that is before the owner's check on :3000).
- **A3** Only the organizer sets or edits it. The server's lock on finished sessions gets a narrow
  exception for this one field. A participant gets a 403 with a `code`, and the input is validated in
  `api/_validate.ts`.
- **A4** At finish, a past date can't be chosen: today or later only. Editing later follows the same
  rule, and the date can be cleared.
- **A5** "Overdue" uses the viewer's local date, and shows only while something is unpaid. What the
  line shows once everything is paid is Q2.
- **A6** Practice sessions and guides never show it, and no tour target moves.
- **A7** Whether What's new gets an entry is Q1.

The analyst's:

- **A8 Adding a date later.** An organizer who finished without a date can add one later from the same
  control ("Add a due date"). Finishing can't be undone, so without this a missed field couldn't be
  fixed.
- **A9 One year ahead at most.** A date more than 365 days after the organizer's today is refused. That
  catches a mistyped year (2062 for 2026) that the native picker allows.
- **A10 Nothing to collect, no field.** The Finish dialog's Payment due group is hidden when the
  session has no settlement lines (everyone is even, or there is one member). The edit control is
  hidden for such a session too.
- **A11 Chips toggle.** The four options are single-select toggle buttons (`aria-pressed`), none
  pressed by default. Tapping the pressed one releases it, which means no date. There is no separate
  Clear in the Finish dialog.
- **A12 Date formats.** Short ("Dec 15") on cards. Long ("December 15, 2026") on History detail and the
  SOA, because the dates already next to it there are long. The Finish and edit dialogs confirm the
  chosen date with its weekday ("Due Fri, Dec 4"), so a relative chip can be checked at a glance. A
  short date gets its year ("Jan 5, 2027") when the year differs from the viewer's current year.
- **A13 Where the edit control goes.** It's a `link-action` button in the open card's body, in its own
  row right after the "You are …" row (or first, when there is none). It is never inside the Owed to
  you section (`collection-owed`) or the Mark all row (`collection-mark-all`). The card's header is a
  button and can't hold another one.
- **A14 Edits wait for the server.** The edit dialog saves and closes only when the server accepts,
  and shows a failure in the dialog. It isn't optimistic, because members see this date and the
  organizer must know whether it reached them. Setting a date is idempotent, so trying again is safe.
  There is no offline queue (offline use is deliberately absent).
- **A15 The finish date goes with the close.** The date chosen at finish goes in the same save as the
  close, as `me` does today. It reaches the finish SOA job straight from the dialog, not from the
  store.
- **A16 The SOA prints the date, never "overdue".** The SOA prints the stored date for every download
  and every viewer, including a joined member. It never says "overdue" and never uses red, because
  the SOA doesn't know who has paid.
- **A17 No midnight timer.** "Due" turns into "Overdue since" the next time the screen renders: a card
  opening or closing, a tab switch, a quiet reload, or coming back to the tab. It doesn't flip at
  midnight while nobody touches the app.
- **A18 One rule everywhere.** History detail uses the same due and overdue rule as the cards, since
  it also shows sessions that are still outstanding.
- **A19 "Unpaid" depends on the viewer.**
  - For the organizer it means any line in the session is unpaid: they collect for everyone.
  - For a joined member it means one of their own lines is unpaid: they can't see anyone else's (D1).
  - How a pending "I've paid" claim counts is Q3.
- **A20 Editing doesn't download anything.** It doesn't download an SOA or change the finish job's
  notes. SOAs already sent keep the old date, and the edit dialog says so.
- **A21 Last save wins.** If the organizer edits on two devices, the later save wins. No conflict
  message.
- **A22 Older clients.** A tab on a bundle from before this change keeps loading, saving and finishing,
  and never changes or clears a due date. Because every session gains the field, each open tab
  reloads quietly once after the deploy; that's acceptable.
- **A23 Out of scope:** the rows on the History list, the join preview dialogs, Collection's Summary
  totals, sorting or filtering by due date, reminders or notifications, and per-member due dates.

## 4. User stories and acceptance criteria

Widths: "desktop" is 1280 x 800; "phone" is 360 x 740. Dates in the examples assume the viewer's local
date is **Tuesday, December 1, 2026**, unless a criterion says otherwise. So "In 3 days" is Fri, Dec 4,
"In 1 week" is Tue, Dec 8, and "In 2 weeks" is Tue, Dec 15. "Organizer" means the account that owns
the session; "joined member" means an account that joined it through an invite.

### Item 1: Setting the date when finishing (decisions 1 and 2)

**US-1** As an organizer finishing a session, I want to say when everyone should pay by, in one tap,
so that the SOA I send already carries the deadline.

- **AC-1.1** Given a draft with at least one settlement line, when I tap Finish Session, then the
  dialog shows a group labelled "Payment due (optional)". It sits after the message paragraph and
  before "Which one are you?" (when that shows). The group holds four toggle buttons, in this order:
  "In 3 days", "In 1 week", "In 2 weeks", "Pick a date". None is pressed.
- **AC-1.2** Given nothing is pressed, when I tap "Finish & Download SOA", then the session finishes
  exactly as today. No due date is stored, and the SOA has no PAYMENT DUE.
- **AC-1.3** When I tap "In 1 week", then it is pressed, the others are not, and "Due Tue, Dec 8"
  appears under the group. "In 3 days" gives "Due Fri, Dec 4", and "In 2 weeks" gives "Due Tue, Dec
  15". Tapping another chip moves the selection to it.
- **AC-1.4** Given a chip is pressed, when I tap it again, then it is released, the "Due …" line goes,
  and finishing stores no date.
- **AC-1.5** When I tap "Pick a date", then it is pressed and an empty date input labelled "Due date"
  appears under the group. It has `min` set to today and `max` set to today + 365 days. When I choose
  a date, the "Due …" line shows it. Releasing "Pick a date" hides the input and forgets what was in
  it.
- **AC-1.6** Given the date input holds a date before today (some browsers let you type or pick one
  despite `min`), then "Pick today or a later date." shows under the input and "Finish & Download
  SOA" is disabled. Given a date more than 365 days ahead, "Pick a date within the next year." shows
  and the button is disabled. Correcting the date, or releasing "Pick a date", removes the message and
  enables the button.
- **AC-1.7** Given "Pick a date" is pressed and the input is empty, when I finish, then no date is
  stored, the same as AC-1.2.
- **AC-1.8** Given I chose Dec 8, when I finish and then reload the app, then the session's card shows
  "Due Dec 8" (AC-3.1). The date was saved in the same save as the finish, so there is no state where
  the session is finished and the date is missing, or the other way round.
- **AC-1.9** Given I chose Dec 8, when I finish, then the SOA that downloads shows PAYMENT DUE
  "December 8, 2026" (AC-2.1). This holds when the close saves at once, when it is slow (the SOA
  comes after 30 s without the QR), and when the save fails.
- **AC-1.10** Given I chose a date, when I tap Cancel, press Escape or tap the backdrop, then nothing is
  saved. Reopening the dialog starts with nothing pressed.
- **AC-1.11** Given a draft with no settlement lines (everyone is even, or it has one member), when I
  tap Finish Session, then the Payment due group doesn't show, and the dialog is as it is today.
- **AC-1.12** Given a phone, then:
  - the dialog has no horizontal scroll;
  - the chips wrap onto a second row if they need to, and each is at least 38px tall;
  - with "Which one are you?" showing for 10 members, the dialog scrolls, and Cancel and "Finish &
    Download SOA" can be reached;
  - tapping the date input opens the phone's own date picker.
- **AC-1.13** Given a keyboard or screen reader:
  - the group is announced with its label;
  - each chip is a button that announces whether it is pressed;
  - Enter or Space on a chip toggles it and **never** finishes the session;
  - the "Due …" line is announced when it changes (polite);
  - the date input's name is "Due date", and an error under it is announced and tied to the input.
- **AC-1.14** Given desktop, then the Tab order is: the chips, the date input (when shown), the
  picker (when shown), Cancel, then "Finish & Download SOA".

### Item 2: The SOA (decision 3)

**US-2** As a member who only gets the PDF, I want the statement to say when to pay by, so that I know
the deadline without asking.

- **AC-2.1** Given a session due December 15, 2026, when its SOA is downloaded, then page 1's top
  right shows, under the Grand Total amount:
  - the label "PAYMENT DUE", in the same style as "MEMBERS" and "GRAND TOTAL" (7pt, bold, uppercase,
    the same grey), with the same 8pt gap above it as "GRAND TOTAL" has;
  - under the label, "December 15, 2026", right-aligned with the column.

  This applies to every download: from finishing, from a card's Download SOA, from History detail,
  from Needs setup's retry, and from a joined member's Download SOA.
- **AC-2.2** Given a session with no due date, then page 1's header is exactly as it is today.
- **AC-2.3** Given the date has passed, or every line is paid, when the SOA is downloaded, then it
  still shows "December 15, 2026" as in AC-2.1. It never says "overdue" and never uses red.
- **AC-2.4** Given I change the date to December 22, 2026, when I download again, then the SOA shows
  "December 22, 2026". Given I remove it, then the next SOA has no PAYMENT DUE.
- **AC-2.5** Given 2, 10 and 20 members, a 60-character session name, and the invite block, then on
  page 1:
  - the right column doesn't overlap the left;
  - the header's bottom rule sits below both columns;
  - the invite block, Final Settlement and Net Balances start on page 1, as they do today for the same
    session without a due date.
- **AC-2.6** Given any session, then the SOA's file name, its document title and pages 2 onwards are
  unchanged by the due date.

### Item 3: The Collection card (decision 3)

**US-3** As an organizer, I want each card to show when payment is due, and to show when it's late, so
that I know whom to nudge without opening anything.

- **AC-3.1** Given my card for a session due Dec 15, 2026, viewed on any day from Dec 1 to Dec 15
  (local), then the header shows "Due Dec 15" as its own meta line, directly under "Finished …",
  in the same style. It shows whether the card is open or closed.
- **AC-3.2** Given my local date is Dec 16 or later and some line in the session is unpaid (BR-D7),
  then the line reads "Overdue since Dec 15" in the danger text colour (`--danger-text`), in the same
  place.
- **AC-3.3** Given my local date is Dec 15, then the line reads "Due Dec 15", not in red.
- **AC-3.4** Given the due date is in a different year from my current year, then the year is added:
  "Due Jan 5, 2027" when viewed in 2026, and "Overdue since Dec 15, 2026" when viewed in 2027.
- **AC-3.5** Given a session with no due date, then the card is exactly as it is today.
- **AC-3.6** Given a Needs setup card with a due date, then AC-3.1 to AC-3.4 apply.
- **AC-3.7** Given a phone, and a card with a 60-character title, then the due line stays on one line
  and nothing on the card scrolls sideways. The "N to confirm" pill keeps its place after the detail
  lines.
- **AC-3.8** Given a screen reader, then the header button's accessible name includes the due line's
  text ("Due Dec 15" or "Overdue since Dec 15"). Red is never the only cue, because the word "Overdue"
  says it.
- **AC-3.9** Given the overdue line, then its text has a contrast of at least 4.5:1 against the card's
  background.

### Item 4: Changing, adding and removing the date (decisions 1 and 2; A8, A13, A14)

**US-4** As an organizer, I want to change or remove the due date after finishing, so that I can give
the group more time, or fix a date I got wrong.

- **AC-4.1** Given my open Outstanding or Needs setup card, then the body has one row with a link-style
  button, placed right after the "You are …" row (or first, when there is none). The button reads
  "Change due date" when the session has a date, and "Add a due date" when it hasn't. Its accessible
  name is "Change the payment due date of <title>" or "Add a payment due date to <title>". The row is
  never inside the Owed to you section or the Mark all row.
- **AC-4.2** When I tap it, then a dialog titled "Payment due date" opens with:
  - the line "Shows in Collection and on the SOA. An SOA you've already sent keeps the date it had.";
  - the four toggle buttons from AC-1.1, and the "Due …" line from AC-1.3;
  - "Remove due date", when the session has a date;
  - Cancel and Save.

  Given the session has a date, "Pick a date" is pressed and its input shows the stored date.
  Otherwise nothing is pressed.
- **AC-4.3** Then Save is disabled until the choice is a valid date (AC-1.6's rules) that differs from
  the stored one.
- **AC-4.4** When I choose Dec 22 and tap Save, then:
  1. Save reads "Saving…", and every control in the dialog is disabled.
  2. Once the server accepts, the dialog closes and the card shows "Due Dec 22" at once.
  3. A screen reader hears "Payment due date set to Dec 22.".
  4. Focus returns to "Change due date".
- **AC-4.5** When I tap "Remove due date", then the date is saved as none, the same way as AC-4.4. The
  dialog closes, the due line leaves the header, the button reads "Add a due date", and a screen
  reader hears "Payment due date removed.". There's no confirmation step.
- **AC-4.6** Given the save fails (offline, a server error, or no answer within 30 s), then:
  - the dialog stays open, with my choice kept;
  - "Couldn't save the due date. Check your connection and try again." shows in the dialog and is
    announced;
  - the card and every other screen still show the old value;
  - tapping Save again sends the same request.
- **AC-4.7** Given the stored date has passed, when I open the dialog, then the input shows that date
  with "Pick today or a later date.", and Save is disabled until I choose a valid date. "Remove due
  date" still works.
- **AC-4.8** Given History detail of a session I organized, then the header has the same button
  (AC-4.1's text and names), right after the due text, or after the "Finished …" line when there is
  no date. It opens the same dialog and behaves as AC-4.2 to AC-4.7. After a save, both History
  detail and the session's card show the new value.
- **AC-4.9** Given I cancel, press Escape or tap the backdrop, then nothing is saved and focus returns
  to the button that opened the dialog.
- **AC-4.10** Given I changed the date, when I reload the app, then the new value shows on the card,
  in History detail and in the next SOA.
- **AC-4.11** Given a phone, then the dialog fits with no horizontal scroll, its buttons can be
  reached, each chip is at least 38px tall, and the phone's own date picker opens.
- **AC-4.12** Given I save a new date, then no SOA downloads, and an existing "Downloaded without the
  invite QR…" or "Couldn't create the PDF…" note on the card doesn't change.
- **AC-4.13** Given every line in the session is paid, then neither the card nor History detail
  offers the button. Given an Undo then leaves a line unpaid, the button comes back (Q2).

### Item 5: Joined members (decision 3)

**US-5** As a member who joined the session, I want to see the same due date as the organizer, without
being able to change it, so that I know when to pay and it stays the organizer's call.

- **AC-5.1** Given I joined a session due Dec 15, then:
  - my card shows "Due Dec 15" under "Shared by …", under the same rules as AC-3.1 to AC-3.4, with
    "unpaid" meaning one of **my own** lines (BR-D7);
  - History detail shows it as in AC-6.1;
  - neither my card nor History detail has "Change due date" or "Add a due date".
- **AC-5.2** Given my Collection is open in a visible tab that I've used in the last 5 minutes, when
  the organizer changes the date to Dec 22, then my card shows "Due Dec 22" within 20 seconds without
  a reload. When the organizer removes the date, the line goes within 20 seconds.
- **AC-5.3** Given my tab was in the background when the organizer changed the date, when I come back
  to it (30 s or more after the last load), then the new value shows.
- **AC-5.4** Given I download the SOA from my card, then it shows PAYMENT DUE with the organizer's date
  (AC-2.1).
- **AC-5.5** Given a request to change or remove the due date:
  - from a joined member's account, the answer is 403 with `code: 'organizer_only'`, and nothing
    changes;
  - from an account with no relation to the session, the answer is 404;
  - for a session that is still a draft, the answer is 409 with `code: 'not_finished'`.
- **AC-5.6** Given a joined member's load, then the response carries the session's due date and
  nothing else new. The organizer's pick, other members' payments and the participant list are still
  absent.

### Item 6: History detail (decision 3)

**US-6** As anyone looking at a finished session in full, I want its due date in the header, so that
the record shows the deadline that was set.

- **AC-6.1** Given a session due December 15, 2026, then History detail's meta line reads "Finished
  November 4, 2026 · Due December 15, 2026 · Ana, Ben and Cy". Once overdue (BR-D8), the middle part
  reads "Overdue since December 15, 2026", in the danger text colour, and only that part is red.
- **AC-6.2** Given no due date, then the meta line is exactly as it is today.
- **AC-6.3** Given every line is paid, then the due part is shown as Q2 decides. With the default:
  "Due December 15, 2026", never red, and no button.
- **AC-6.4** Given a phone, then the meta line wraps between words with no horizontal scroll, and the
  organizer's button (AC-4.8) has a touch target at least as large as "Change" in "You are …".
- **AC-6.5** Given a joined member's History detail, then the due part shows on the "Finished …" line
  as in AC-6.1, and "Shared by X · You joined as Y" is unchanged.

### Item 7: Data, server and sync (A2, A3, A15, A22)

**US-7** As the owner, I want the date stored and served safely, so that it can't shift by a day, can't
be changed by the wrong person, and can't be lost by an unrelated save.

- **AC-7.1** Given the schema script, then it adds one nullable date column to `expense_sessions`, and
  running it twice gives no error. Existing sessions have no due date. Nothing is dropped, rewritten or
  backfilled.
- **AC-7.2** Given a session due 2026-12-15, then the card, History detail and the SOA show December 15
  on a device set to UTC+8, UTC and UTC−8.
- **AC-7.3** Given a stored due date, when any other save of the finished session happens, it is
  unchanged afterwards. That covers:
  - "Change who you are";
  - recording an open;
  - a save from a tab that loaded before the date was changed;
  - a save from an older bundle with no due date in it.
- **AC-7.4** Given a stored due date that has passed, when the organizer uses "Change who you are",
  then that save succeeds.
- **AC-7.5** Given a request to change the date:
  - with a malformed or impossible value ("2026-02-30", "Dec 15", "20261215", a number), it is refused
    with 400 and nothing changes;
  - with a value outside BR-D3's server range, it is also refused with 400.

  Given the same kinds of value in the save that finishes a session, the session still finishes, with
  no due date stored.
- **AC-7.6** Given a save of a session that stays a draft, then no due date is stored, whatever the
  body says.
- **AC-7.7** Given the organizer changes the date, then the `X-Hati-State` changes for the organizer and
  for each joined member, and stays the same for an account with no relation to the session.
- **AC-7.8** Given a tab on the bundle from before this change, after the deploy and the schema change,
  then it still loads, records payments, finishes sessions and changes who you are. It shows no due
  date.

### Item 8: Practice, guides and the tour (A6)

**US-8** As someone learning Hati, I want the guides to stay as they are, so that a feature I haven't
met yet doesn't get in the way.

- **AC-8.1** Given the Collection guide, then no practice card shows a due line, "Change due date" or
  "Add a due date". Every scene and step looks and behaves as before.
- **AC-8.2** Given the code, then no `data-tour` attribute is added, moved, renamed or duplicated, and
  `steps.test.ts`, `targets.test.ts` and `guides/guides.test.ts` pass.
- **AC-8.3** Given the first-run tour, then its steps are unchanged. Finishing the tour's session
  through the Finish dialog shows the Payment due group like any finish.
- **AC-8.4** Given a practice session's id, then no due-date request is ever sent for it.

### Item 9: What's new (Q1)

- **AC-9.1** Given the owner answers Q1 with yes, then What's new has one note, with the wording and
  version the owner approves. `whatsNew.test.ts` passes. Given the answer is no, then `whatsNew.ts` is
  unchanged.

**Count: 66 acceptance criteria** (Item 1: 14, Item 2: 6, Item 3: 9, Item 4: 13, Item 5: 6, Item 6: 5,
Item 7: 8, Item 8: 4, Item 9: 1). Item 4's AC-4.1 to AC-4.13 also cover History detail's control
through AC-4.8.

## 5. Business rules

- **BR-D1 What is stored.** Either no due date (null), or one calendar date written `YYYY-MM-DD`, with
  no time and no time zone. Every screen shows that calendar day as it is, with no time zone
  conversion.
- **BR-D2 Who can set it.**
  - Only the session's organizer: at finish, or afterwards with "Change due date", "Add a due date"
    or "Remove due date".
  - A joined member gets 403, `{ error: "Only the organizer can change the due date.", code:
    "organizer_only" }`.
  - An account with no relation to the session gets 404, `{ error: "No such session." }`.
  - A draft gets 409, `{ error: "This session isn't finished yet.", code: "not_finished" }`.
  - A practice id gets 400, as today.
- **BR-D3 Valid dates.**
  - **In the app:** today (the organizer's local date) up to and including today + 365 days.
  - **On the server:** a real calendar date. For a write whose purpose is to set the date, it must
    also be no earlier than the server's UTC date − 1 day and no later than the server's UTC date +
    366 days. That allows for any time zone, and rules out past dates as well as the server can.
  - The range is checked only when the date is being set to a new value. A stored date that has since
    passed never makes another save fail.
  - Removing the date is always allowed.
- **BR-D4 At finish.**
  - The date goes in the same save as the close.
  - Finishing never fails because of the date: in the close save, a value that is malformed or out of
    range is stored as no date.
  - The finish SOA uses the date chosen in the dialog.
  - The Payment due group is offered only when the session has at least one settlement line.
- **BR-D5 Only due-date writes change it.** Only the close save and the due-date write change the due
  date. Every other write leaves it as stored: renaming, "Change who you are", recording an open,
  payments, claims, invites, joins, and any save from an older bundle.
- **BR-D6 Quick picks.** "In 3 days", "In 1 week" and "In 2 weeks" are the organizer's local date + 3,
  + 7 and + 14 calendar days, worked out when the chip is tapped.
- **BR-D7 Unpaid.**
  - **For the organizer:** at least one settlement line in the session has confirmed payments below
    its amount. That is `everyLinePaid(session)` being false.
  - **For a joined member:** at least one of their own lines does.
  - Pending "I've paid" claims pay nothing, unless Q3 says otherwise.
- **BR-D8 Overdue.** The due line is overdue when the viewer's local date is **after** the due date,
  **and** BR-D7 holds for that viewer. On the due date itself it is not overdue. It is worked out at
  render time, with no timer (A17).
- **BR-D9 When the due line shows.**
  - It shows when a date is stored and the session isn't fully paid.
  - Once fully paid (BR-D7 is false for the viewer), Q2 decides; the default is a neutral "Due …"
    line with no edit button.
  - It never shows in practice.
- **BR-D10 The SOA.** It prints PAYMENT DUE whenever a date is stored, from any download and for any
  viewer. It never shows overdue.
- **BR-D11 Visibility.** Joined members are sent the due date, and nothing else new. The change check
  covers it with no extra rule, because it hashes what each viewer is sent.
- **BR-D12 Saving an edit.** An edit is shown only once the server accepts it (A14). The finish save
  keeps its existing optimistic behaviour.
- **BR-D13 Strings and formats.** These are exact. `<title>` is the session's display title.

| Where | Text |
| --- | --- |
| Finish dialog, group label | `Payment due (optional)` |
| Chips (Finish and edit dialogs) | `In 3 days` · `In 1 week` · `In 2 weeks` · `Pick a date` |
| Date input's label | `Due date` |
| Confirmation line under the chips | `Due Fri, Dec 4` (short weekday, short month, day; `, 2027` added when it isn't the viewer's current year) |
| Date too early | `Pick today or a later date.` |
| Date too late | `Pick a date within the next year.` |
| Card, on time | `Due Dec 15` (year added when it isn't the viewer's current year: `Due Jan 5, 2027`) |
| Card, overdue | `Overdue since Dec 15` (year rule as above) |
| History detail, on time | `Due December 15, 2026`, between `Finished …` and the members, separated by ` · ` |
| History detail, overdue | `Overdue since December 15, 2026` |
| SOA label | `Payment Due` in `headerLabel` (uppercase), printed as `PAYMENT DUE` |
| SOA value | `December 15, 2026` (the `formatLongDate` form) |
| Edit button with a date | `Change due date`; accessible name `Change the payment due date of <title>` |
| Edit button without a date | `Add a due date`; accessible name `Add a payment due date to <title>` |
| Edit dialog title | `Payment due date` |
| Edit dialog line | `Shows in Collection and on the SOA. An SOA you've already sent keeps the date it had.` |
| Edit dialog buttons | `Remove due date` (only with a stored date) · `Cancel` · `Save` (`Saving…` while saving) |
| Edit failure | `Couldn't save the due date. Check your connection and try again.` |
| Announcements | `Payment due date set to Dec 22.` · `Payment due date removed.` |
| Server 400 | `{ error: "That due date isn't valid." }` |

## 6. Edge cases

| Case | What happens |
| --- | --- |
| **No date** | Nothing shows anywhere: not on the card, History detail or the SOA. The organizer's open card offers "Add a due date" (A8). |
| **Due today** | "Due Dec 15", not red (AC-3.3). Choosing today is allowed at finish and in the edit dialog. |
| **Past date** | Can't be chosen (AC-1.6, AC-4.7). A stored date that has passed shows "Overdue since …" while something is unpaid. It never blocks another save (AC-7.4). |
| **Cleared** | "Remove due date" stores none. The line goes from the card, History detail and the next SOA. Joined members see it go within 20 s (AC-5.2). |
| **Edited after the SOA was downloaded** | PDFs already sent keep the old date; the edit dialog says so. The next download from anywhere shows the new date (AC-2.4). No SOA downloads by itself (AC-4.12). |
| **A member viewing** | Read-only, the same line and rule, with "unpaid" meaning their own lines (AC-5.1). No edit button. A forged request gets 403 `organizer_only` (AC-5.5). |
| **Time zone around midnight** | The stored day never shifts (AC-7.2). "Overdue" follows each viewer's own date, so a member in another time zone can see it flip a few hours before or after the organizer. Chips count from the organizer's local date. The server allows a day either side (BR-D3). |
| **All paid** | Q2. Default: a neutral "Due …", never red, no edit button. The session is in History by then, so this mostly shows on History detail. The SOA still prints the date (AC-2.3). |
| **Session moved to History** | History detail shows the due part (AC-6.1). An organizer whose own lines are paid while others still owe sees "Overdue since …" once the date has passed, because BR-D7 counts the whole session for them. |
| **Undo after everything is paid** | The session returns to Collection. The due line comes back under BR-D8, red if the date has passed, and the edit button comes back (AC-4.13). |
| **Offline edit** | Save fails in the dialog with the message in BR-D13. Nothing changes on screen. Save again retries. There is no offline queue. |
| **Failed or slow save at finish** | The finish SOA still downloads with the chosen date, without the QR (AC-1.9). If the close never landed, Collection's alert strip shows as today. "Try again" restores what the server has, a draft with no date, and the organizer finishes again. That PDF has a date the app doesn't: the same accepted gap as today's SOA without the QR. |
| **Edit save times out but landed** | The dialog shows the failure. Tapping Save again sets the same date, which is harmless. A later load shows the real value. |
| **Two organizer devices** | The later save wins (A21). The other device picks it up through the change check. A stale tab's other saves never put an old date back (AC-7.3). |
| **Older bundle open during the deploy** | It keeps working and never touches the date (AC-7.8). Every tab reloads quietly once. |
| **Nothing to collect (no lines, one member)** | There is no Payment due group at finish (AC-1.11) and no edit button. A session finished like this never has a date. |
| **Needs setup card** | It shows the line and offers the edit button (AC-3.6, AC-4.1). It counts as unpaid, since it can't be in Needs setup when every line is paid. |
| **Marked "Already settled" (finished before Collection)** | It is all paid, so Q2's rule applies. If an Undo makes it outstanding again, the organizer can add a date. |
| **Very long title or many members** | The card's due line stays on one line (AC-3.7). History detail's meta line wraps (AC-6.4). The SOA's right column holds at 20 members (AC-2.5). |
| **Practice and guides** | Never shown, never sent (AC-8.1, AC-8.4). |
| **Deleted session** | The date goes with it. |
| **Phone and desktop** | Both dialogs and both displays are checked at 360 x 740 and 1280 x 800. |

## 7. Scope

**In:**
- the Payment due group in the Finish dialog;
- the stored date and its write: organizer only, with participants refused;
- the due line on Collection cards (the organizer's and joined members'), and on History detail;
- "Change due date", "Add a due date" and "Remove due date" on organizer cards and History detail;
- PAYMENT DUE on the SOA;
- the What's new note, if Q1 says yes;
- History detail's Finished date fix, if Q4 says yes.

**Out:**
- reminders, notifications and emails;
- a due date per member or per line;
- sorting, filtering or totals by due date;
- the due date on History list rows or in the join preview;
- an "overdue" mark on the SOA;
- changing any amount or calculation;
- offline queuing.

## 8. Traceability

| Requirement | Source |
| --- | --- |
| Item 1 | Owner decisions 1 and 2; A4, A10, A11, A15 |
| Item 2 | Owner decision 3 (SOA); A1, A16 |
| Item 3 | Owner decision 3 (card); A5, A12, A17, A19 |
| Item 4 | Owner decision 1 (edit or clear later); A3, A8, A13, A14, A20 |
| Item 5 | Owner decision 3 (joined view); A3; intake verification ("its edit attempt gets a 403") |
| Item 6 | Owner decision 3 (History detail); A12, A18; the known UTC finish-date issue (Q4) |
| Item 7 | A2, A3, A22; project rules (additive schema, `pool.sql`, 403 with a `code`) |
| Item 8 | A6; project onboarding rules |
| Item 9 | A7 |

## 9. Open questions for the owner

**All four answered by the owner on 2026-12-01.** The answers below win over the recommendations
and the "unless Q… says otherwise" wording elsewhere in this file.

- **Q1: yes.** One note, with the wording proposed below. It goes in as the 5th v3 note, after "New
  Collection.", with `WHATS_NEW_VERSION` left at 3, because v3 is on qat and not yet on uat. If v3
  has reached uat by the time this ships, it becomes a v4 note instead; whoever ships to uat checks
  this.
- **Q2: (a).** Once everything is paid, a neutral "Due …" line stays, never red, and the edit button
  is hidden. Both come back to normal if an Undo leaves something unpaid.
- **Q3: yes, for the overdue check only.** A line whose remaining amount is fully covered by pending
  claims doesn't count as unpaid when deciding "Overdue since". Everywhere else (buckets, the edit
  button, "everything is paid") a pending claim still pays nothing.
- **Q4: yes, display only.** History detail's "Finished" date uses the viewer's local date, as the
  Collection card does. The SOA file name downloaded from History is unchanged.

The original questions follow, unchanged.

1. **Q1. Does What's new get an entry?**
   **Recommended: yes, one note.** It's a feature people will see on their cards, and members who
   joined will see dates appear without having done anything. Proposed wording:
   - title "Payment due dates.";
   - body "When you finish a session, you can set the date everyone should pay by. It shows on the SOA
     and on the Collection card, and turns red once it has passed. Change it any time from the card."

   Placement follows `join-from-collection`'s A26:
   - if v3 still hasn't reached uat when this ships, it is the 5th v3 note, after "New Collection.",
     with `WHATS_NEW_VERSION` left at 3;
   - otherwise it is a v4 note at the top, with `WHATS_NEW_VERSION` set to 4.
2. **Q2. What does the due line show once everything is paid?** "Everything" means every line for the
   organizer, or the member's own lines for a joined member. The options are:
   - **(a)** keep a neutral "Due Dec 15" / "Due December 15, 2026", never red;
   - **(b)** hide it.

   **Recommended: (a), with the edit button hidden while everything is paid.** It comes back if an
   Undo makes a line unpaid. By then the session is in History, so this mostly affects History
   detail, which is the session's record; keeping the date there matches the SOA everyone received.
   The SOA prints the date either way (AC-2.3).
3. **Q3. Does a pending "I've paid" claim keep a session overdue?** Today a pending claim pays nothing
   until the creditor confirms it (`everyLinePaid`).
   **Recommended: for the overdue check only, a line whose remaining amount is fully covered by
   pending claims doesn't count as unpaid.** A member who said they paid on the 14th shouldn't see red
   on the 16th because the organizer hasn't confirmed yet, and the organizer already sees the "N to
   confirm" pill. The alternative, counting pending claims as unpaid, is simpler and matches how the
   rest of Collection counts. Choose it if you'd rather "overdue" mean "not confirmed".
4. **Q4. Fix History detail's "Finished" date in this change?** It is taken from the UTC day
   (`.slice(0, 10)`), so near midnight in the Philippines it can say the day before what the card
   says. The due date will sit beside it, so a session finished at 7 am on Dec 2 would read "Finished
   December 1, 2026 · Due December 5, 2026" after choosing "In 3 days".
   **Recommended: yes.** Show the local day, as the card does. It's a display-only change on the same
   line. The SOA file name from History uses the same slice; leave it, unless you want it changed too.
