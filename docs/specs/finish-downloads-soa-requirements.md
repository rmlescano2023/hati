# Finish downloads the SOA: requirements

Branch: `finish-downloads-soa` (from `origin/main` 47f50b4). Source: the owner's requests of
2026-12-01 and the intake brief (`giggly-leaping-anchor.md`). Five items:

1. Finish Session downloads the SOA; Summary's own Download SOA goes.
2. The invite link is minted at finish, so that SOA carries the QR.
3. An open Collection card's actions share one row.
4. History detail's Delete session button stands out from the page.
5. Share with members gets Save QR.

No money calculation, stored data, API contract or schema changes. Nothing here changes what anyone
owes.

## Problem

- The SOA comes from two places: Summary's Download SOA before finishing, and the card or History
  detail after. A statement downloaded from Summary has no invite QR, because the link only exists
  once the session is finished. Members who get it can't join.
- The link is minted only the first time someone opens Share with members or downloads from a card.
  So the first statement most organizers send has no QR.
- An open Outstanding card has its actions in two rows (Mark all · Share, then View details ·
  Download SOA). This takes up space and looks untidy, and when Mark all is missing it looks broken.
- History detail's Delete session is a ghost button: its background is the page's own `--bg`
  (`#14161a`), so on a dark page it reads as loose red text with no edge.
- The QR can only be shown on screen or printed in the PDF. It can't be sent to a friend as an
  image.

## Outcome

- Finishing a session gives the organizer one SOA, downloaded automatically, with the invite QR
  and link already in it. Opening Share afterwards shows that same link.
- An open card's actions sit in one row of equal buttons on desktop, and in a 2×2 grid on a phone.
- Delete session on History detail has a visible button shape and is still clearly destructive.
- From Share with members, the organizer can save the QR (with the session's name) as an image or
  send it straight from the phone's share sheet.

## How it works today (from the code)

These shaped the requirements. Points marked **(!)** are traps the tech lead must design around.

- `SummaryPage` renders `ExportSoaButton` (the 'block' layout, with no `getInviteUrl`) and then
  `CloseSessionButton`. It is the only user of the 'block' layout.
- `CloseSessionButton` → `FinishSessionDialog` → `onConfirm(me, remember)` calls `closeSession(me)`,
  which is not awaited. It then calls `onClosed()`, and App moves straight to
  `{ kind: 'collection', openSessionId, arrival: 'finish' }`. **(!)** Summary unmounts at that
  moment, so anything still running inside it, such as a PDF render, loses its component.
- `closeSession` goes through `updateSession` → `mutateSession`. These apply the change locally at
  once and queue the server save. `mutateSession` already accepts an `onSettled(saved)` callback,
  which hears true once the server accepts a save carrying the edit, or false on failure or a no-op.
  `closeSession` doesn't pass one through today. Payments already wait with
  `queue.settled(sessionId)` for the same reason ("The Finish save must land first, or the server
  still sees a draft"). The write deadline is `WRITE_TIMEOUT_MS` = 30 s.
- `POST /api/invites { sessionId, reset:false }` is get-or-create. **(!)** It returns 404 unless the
  server's row is `closed`, so a link asked for before the close is saved fails. It returns
  **409 `all_paid`** when `everyLinePaid(session)` holds. That is also true of a session with
  **no settlement pairs at all** (nothing to collect), which is vacuously "every line paid".
- `useInvites().getLink` resolves `null` on any failure. App's `inviteUrlFor` turns it into a URL.
  `ExportSoaButton` with `getInviteUrl` shows, on a null link: "Downloaded without the invite QR,
  because the link couldn't be loaded. Download again to include it." On a PDF failure it shows
  "Couldn't create the PDF. Try again."
- After a finish, the arrival lands on the card, which opens (`openId` starts as `openSessionId`).
  **(!)** If the card is already settled, which is the case for a session with nothing to collect,
  the arrival goes on to **History detail** with the `nothingToDo` notice. **(!)** A session with no
  "me" lands in **Needs setup**, whose card has View details only, with no Download SOA and no Share.
- **(!)** On the card body (`CollectionCardBody`), Mark all's row is `MarkAll`'s own `<div>`, with
  `data-tour="collection-mark-all"` and Share passed in as `extra`. When Mark all is hidden, Share
  sits in a separate `.shareRow`. View details and Download SOA sit in `.detailsRow`, which is
  deliberately outside the tour target (AC-H4.1 of joined-sessions-4). Mark all's
  `ConfirmDialog` is rendered inside the row element.
- Which buttons a real Outstanding card can show:

  | Card | Mark all | Share | View details | Download SOA | Count |
  |---|---|---|---|---|---|
  | Own, something of mine open | yes | yes | yes | yes | 4 |
  | Own, mine all paid, others still owe ("to confirm for others") | no | yes | yes | yes | 3 |
  | Joined, something open | yes | no | yes | yes | 3 |
  | Joined, nothing of mine open | no | no | yes | yes | **2** |
  | Practice (Collection guide) | yes | no | no | no | **1** |

  The 2-button and 1-button rows aren't covered by the owner's words. A18 sets them.
- The practice Expenses guide never shows Summary (`PracticeExpenses`: "Summary never shows in
  practice"), so the finish flow never runs on a practice session.
- `InviteMembersDialog` is shared by the Collection card and History detail. Its link block has the
  SVG `QrCode` (`encodeQr` + `qrPath`) and the link text with Copy link (before round 2). `Button` has `white-space: nowrap`.
- History detail's Delete is `variant="ghost" size="lg"` plus `.delete { color: var(--danger-text) }`.
  The app is dark-only (`tokens.css` has no light theme).

## Assumptions

A1 to A10 are the brief's defaults, recorded as settled. A11 onwards are the analyst's defaults,
chosen so the build isn't blocked. The tech lead may change any of A11 onwards only if every
acceptance criterion still holds, and must say so in the spec.

- **A1** Download SOA is removed only from the open session's Summary tab. Collection cards and
  History detail keep theirs.
- **A2** If the link can't be had at finish (offline, or the close isn't saved), the session still
  finishes and the SOA still downloads, without the QR. The landing screen shows the "without the
  invite QR" note. Finishing is never blocked.
- **A3** The link is requested only after the server has accepted the save that closes the session.
  The tech lead designs the wait (for example `onSettled` through `closeSession`, or
  `queue.settled`). The download must survive Summary unmounting.
- **A4** A session that finishes into Needs setup (no "me" picked) still gets its link minted and
  included. Share still shows only on Outstanding cards.
- **A5** Practice sessions never mint a link. The guides are unchanged.
- **A6** Joined cards follow the same row rules as owned ones.
- **A7** `data-tour="collection-mark-all"` stays on Mark all's row element, unmoved. Share, View
  details and Download SOA join that row. A practice card shows only Mark all, so the guide's
  highlight is unchanged. The developer runs `steps.test.ts`, `targets.test.ts` and
  `guides/guides.test.ts`.
- **A8** The first-run tour's Summary step is reworded (copy in A12). Its target, `tab-summary`, is
  unchanged.
- **A9** Delete session uses the default button surface (`--surface2`), danger-coloured text
  (`--danger-text`) and a faint danger border. No other History control changes.
- **A10** No What's new entry (see Q1).
- **A11 Navigate first.** Confirm closes the session locally and lands on the next screen at once,
  as today. The SOA is prepared in the background, at a level that outlives Summary, and its
  progress shows on the landing screen (A16). This was chosen over holding the dialog open, because
  the session is already closed locally the moment Confirm is pressed, and offline the wait could
  run to the 30 s deadline.
- **A12 Copy.**
  - Summary hint under Finish Session: "Locks the numbers, downloads the SOA and starts collecting."
    (today: "Locks the numbers and starts collecting.")
  - Dialog title: "Finish Session and Download SOA?"
  - Dialog body: "The numbers become final and can no longer be edited. The SOA downloads with an
    invite QR members can scan to track what they owe. You can track who has paid in Collection,
    and the session is filed in History."
  - Confirm button: "Finish & Download SOA". Cancel stays "Cancel".
  - Tour Summary step: "Summary works out who pays whom, cancelling debts that run both ways. When
    the numbers are final, finish the session: it downloads the statement as a PDF and starts
    collecting."
- **A13** The SOA waits for the close to save for no longer than the existing write deadline (30 s).
  After that, it downloads without the QR.
- **A14** A session with nothing to collect (no settlement pairs, or every pair already paid) asks
  for no link. Its SOA downloads without the QR and **without** the "couldn't be loaded" note,
  because no link is expected. This matches History detail, where `livingLink` is false and no note
  shows.
- **A15** The file name at finish is the one the card's Download SOA would give for that session
  (`soaFileName(name, closedAt date)`), so a later re-download has the same name. The known
  issue of the finish date being taken in UTC is out of scope here (it's on the backlog).
- **A16 Where the finish's progress and outcome show,** depending on where the arrival lands:

  | Landing | While preparing | Saved without QR (A2) | PDF failed |
  |---|---|---|---|
  | Outstanding card (open) | Its Download SOA reads "Preparing SOA…", disabled | Existing note under the row: "Downloaded without the invite QR, because the link couldn't be loaded. Download again to include it." | Existing error under the row: "Couldn't create the PDF. Try again." |
  | Needs setup card (open) | A line in the card body: "Preparing SOA…" | "Downloaded without the invite QR, because the link couldn't be loaded. Download it again from View details to include it." | "Couldn't create the SOA. Download it from View details." |
  | History detail (nothing to collect) | Header Download SOA reads "Preparing SOA…", disabled | n/a (A14) | Existing error under Download SOA: "Couldn't create the PDF. Try again." |

  These messages show until the user leaves that screen, as the button's own messages do today.
- **A17** Row order (owner, 2026-12-01): Mark all as paid, View details, ↓ Download SOA, Share with
  members, so Share, the primary, sits last on the right. Any button
  that doesn't apply drops out and the rest keep this order. Share stays the row's only primary
  button.
- **A18 Rows of 2 and 1.** A 2-button row (a joined card with nothing of the user's own open)
  follows the 3-button rule: quarter-width buttons, centred on desktop, one row of two halves on a
  phone. A 1-button row (Mark all only, which happens only in the practice guide) keeps today's
  look exactly.
- **A19** The Download SOA note and error, and any Mark all message, appear under the whole row,
  full width. They are never confined to one button's column, and the buttons don't move or resize
  when one appears.
- **A20** A button label may wrap to two lines inside its equal-width button rather than overflow
  or be clipped. A button's width never depends on its label.
- **A21 "A phone that supports it" (Save QR).** The share sheet is used when the device is
  touch-first (`(pointer: coarse)`) and `navigator.canShare({ files: [png] })` is true. Everything
  else downloads the PNG, including desktop Safari and Chrome on Windows, which can share files but
  are "elsewhere" in the owner's words.
- **A22 The QR image.**
  - A PNG on a white background.
  - The QR keeps its 4-module quiet zone, at a whole number of pixels per module, at least 720 px
    across.
  - Under it, centred, is the session's display title (`sessionDisplayTitle`, as the dialog shows
    it), in dark sans-serif text, at most two lines, with an ellipsis after that.
  - Nothing else goes in it: no amounts, no member names, no link text.
  - File name: `Hati-QR-<name>.png`, using the SOA's file-name cleaning. An unnamed session uses
    `Hati-QR-<finished date>.png`.
- **A23** The share sheet gets the PNG file and a `title` only, with no `text` or `url`, because
  some share targets drop the image when text is attached.
- **A24** Save QR is a default-style button labelled "Save QR". Owner feedback round 2, 2026-12-01
  (round 1 read as disconnected): the dialog's link block is the line "Scan this QR code to join the session." above the QR (wording changed in owner feedback round 5, 2026-12-01),
  then the line "Not together? Send the QR or the invite link instead." below it (wording changed
  in owner feedback round 3, 2026-12-01, and split around the QR in owner feedback round 4,
  2026-12-01), then one centred row of two
  same-width buttons, Save QR on the left and "Copy invite link" on the right. The link text is no
  longer shown, unless copying fails (AC-5.8). Both buttons are disabled while the link is
  updating. The shipped joined-sessions dialog's "Copy link" label changes to "Copy invite link"
  here, and its "Scan with a phone camera to join." caption is replaced by the lines above and below the QR. It also
  appears in History detail's Share dialog, which is the same component.
- **A25** Delete session on hover uses `--danger-bg` as its background, keeps the danger text, and
  has a stronger danger border. Its desktop width (`--footer-action-width`) and its phone size (full
  width, 44px) are unchanged.
- **A26** Summary's Finish Session button keeps its label, "Finish Session", and its
  `data-tour="finish-session"` (see Q2).

---

## Item 1: Finish Session downloads the SOA

**US-1** As an organizer, I want finishing a session to download its SOA, so that I have the
statement to send the moment the numbers are final, without hunting for a second button.

**US-2** As an organizer, I want to know when the SOA is still being prepared and when it failed,
so that I'm never left wondering whether I have the file.

- **AC-1.1** Given an open session with at least one purchase, when I open its Summary tab, then
  there is no "↓ Download SOA" button. "Finish Session" is the page's last action, with the hint
  "Locks the numbers, downloads the SOA and starts collecting." underneath.
- **AC-1.2** Given an open session with no purchases, when I open Summary, then I see the "No
  records yet" empty state as today, and no Finish or Download button.
- **AC-1.3** When I tap "Finish Session", then a dialog opens titled "Finish Session and Download
  SOA?", with the body in A12 and two buttons, "Cancel" and "Finish & Download SOA" (primary). The
  "Which one are you?" picker and the Remember checkbox show and behave as today.
- **AC-1.4** When I tap Cancel, or press Escape, then the session stays open, nothing downloads, and
  no request is made to `/api/invites`.
- **AC-1.5** When I tap "Finish & Download SOA", then the session is finished (read-only, out of
  Home's open sessions) and the app lands where it does today. That is Collection with the session's
  card open, or History detail with the "nothing to do" notice for a session with nothing to
  collect. Without another tap, exactly one PDF download starts, named as in A15.
- **AC-1.6** Given the SOA is still being prepared, then the landing screen shows "Preparing SOA…"
  as A16 says. On an Outstanding card, its Download SOA is disabled until the download has started
  or failed, so a second tap can't start a second download.
- **AC-1.7** Given the download has started, then the PDF's pages match what that card's (or
  History detail's) Download SOA produces for the same session at the same moment: the same
  heading, members, purchases, settlement and balances.
- **AC-1.8** Given the SOA is still being prepared, when I tap another tab (Home, History) or open
  another card, then the download still starts once it's ready, and no error is shown.
- **AC-1.9** Given the PDF can't be created (for example, the PDF code or fonts can't load), then
  the session stays finished, and the landing screen shows the PDF-failed message in A16. Tapping
  the card's or History detail's Download SOA tries again.
- **AC-1.10** When I tap "Finish & Download SOA" twice quickly, or press Enter and click together,
  then the session is finished once and exactly one PDF downloads.
- **AC-1.11** Given the first-run tour, when it reaches the Summary step, then the text reads as in
  A12, the highlight is still on the Summary tab, and `steps.test.ts` and `targets.test.ts` pass.
- **AC-1.12** Given I picked who I am and ticked Remember in the dialog, then that pick and
  remembering work exactly as before (the same card placement, and the profile updated).

## Item 2: The invite link is minted at finish

**US-3** As an organizer, I want the SOA I get at finish to carry the invite QR and link, so that
members can scan it and track what they owe straight away.

**US-4** As an organizer, I want Share with members to show the same link that's in the SOA, so
that I'm not handing out two different links.

- **AC-2.1** Given I'm online and the session has something to collect, when I finish it, then
  page 1 of the downloaded PDF has the invite block: the QR, "Track what you owe on Hati", and the
  printed link.
- **AC-2.2** Given that finish, when I open "Share with members" on the card, then the link shown is
  character for character the link printed in the PDF, and scanning the PDF's QR opens that same
  link.
- **AC-2.3** Given a normal online finish, then the network log shows the request that saves the
  closed session completing **before** the `POST /api/invites` request starts. That invite request
  answers 200 (never 404), and only one invite request is made for the finish.
- **AC-2.4** Given I'm offline, or the save that closes the session fails or hasn't been accepted
  within 30 s, then no invite request is sent. The session is finished on this device and the
  existing save-failure banner shows. The SOA downloads without the invite block, and the landing
  screen shows the "without the invite QR" message for that landing (A16).
- **AC-2.5** Given the close saved but the invite request fails (an error answer, a non-JSON
  answer, or the deadline), then the SOA downloads without the invite block and the note shows. When
  I later tap the card's Download SOA while online, the new PDF has the QR, and the note goes.
- **AC-2.6** Given I finish without picking who I am (the session lands in Needs setup), then the
  link is still minted and the PDF has the invite block. The Needs setup card shows View details
  only, with no Share and no Download SOA. Its progress and outcome lines are as in A16.
- **AC-2.7** Given a session with nothing to collect (everyone even), when I finish it, then no
  request is made to `/api/invites`, and the PDF has no invite block. No "without the invite QR"
  note shows, and the app lands on History detail with its existing "nothing to do" notice.
- **AC-2.8** Given the Expenses or Collection practice guide, then no finish can happen and no
  `/api/invites` request is made. `guides/guides.test.ts` passes unchanged.

## Item 3: An open Collection card's actions in one row

**US-5** As an organizer, I want an open card's actions in one tidy row, so that the card is
shorter and the actions read as one set.

**US-6** As an organizer whose own lines are all paid but who has claims to confirm for others, I
want the remaining three actions to look deliberate, not like a row with a gap.

Widths: "desktop" is 641 px and wider, "phone" is 640 px and narrower (`@media (max-width: 640px)`).

- **AC-3.1** Given an open, owned Outstanding card with something of mine still open, on desktop,
  then one row, under a single divider line, holds "Mark all as paid", "Share with members", "View
  details" and "↓ Download SOA" in that order. The four buttons have equal width and equal height
  and together span the card body's width. Share is the only primary button. No second divider line
  appears below or between them.
- **AC-3.2** Given an owned Outstanding card where my own lines are all paid but others still owe
  (no Mark all, for example one that came back from History "to confirm for others"), on desktop,
  then "Share with members", "View details" and "↓ Download SOA" sit in one row. Each button is the
  width one button has in AC-3.1, and the three are centred as a group, not stretched to the card.
- **AC-3.3** Given a joined Outstanding card with something of mine open, on desktop, then "Mark all
  as paid", "View details" and "↓ Download SOA" follow AC-3.2's rule: quarter-width and centred.
- **AC-3.4** Given a joined Outstanding card with nothing of mine open, on desktop, then "View
  details" and "↓ Download SOA" are quarter-width and centred, in one row (A18).
- **AC-3.5** Given any of AC-3.1 to AC-3.4 on a phone, then the buttons are laid out in a grid of
  two equal columns, each button at least 44 px tall:
  - 4 buttons: Mark all and Share in row 1, View details and Download SOA in row 2.
  - 3 buttons: the first two in row 1, and the third alone in row 2, half-width and centred.
  - 2 buttons: one row of two.
- **AC-3.6** Given a 360 px wide screen, with a long session name and the card open, then every
  button label is fully readable (wrapping to two lines is allowed, clipping or ellipsis is not).
  The page doesn't scroll sideways, and buttons in the same grid row are the same height.
- **AC-3.7** Given Download SOA shows its "without the invite QR" note or its PDF error, then the
  message sits under the whole row, full width and centred. No button in the row moves or changes
  size.
- **AC-3.8** Given Download SOA is busy ("Preparing SOA…"), then its width is unchanged and the
  other buttons don't move.
- **AC-3.9** Given any open real card, then `data-tour="collection-mark-all"` appears exactly once,
  on Mark all's row element (the element that now also holds the other buttons), and the card has
  no new `data-tour` attribute. `steps.test.ts`, `targets.test.ts` and `guides/guides.test.ts`
  pass.
- **AC-3.10** Given the Collection guide's practice card, when its Mark all step highlights the row,
  then the row holds "Mark all as paid" alone and looks exactly as it does today (position, width
  and highlight box).
- **AC-3.11** Given a Needs setup card, then it still shows "View details" alone in its own row as
  today, with no Mark all, Share or Download SOA.
- **AC-3.12** Given the row, then each button does what it does today:
  - Mark all opens its confirmation.
  - Share opens Share with members.
  - View details opens the detail page with "← Collection".
  - Download SOA exports with the invite QR for the organizer, and without it for a joined card.
- **AC-3.13** Given I use the keyboard, when I Tab through the row, then focus moves in visual
  order: Mark all, View details, Download SOA, Share. Cancelling Mark all's confirmation returns
  focus to Mark all.
- **AC-3.14** Given History detail's "Your payments" section, then nothing there changes (it has no
  Mark all, Share, View details or Download SOA row).

## Item 4: History detail's Delete session stands out

**US-7** As an organizer looking at a finished session, I want Delete session to look like a
button, so that I can find it, while it still reads as the destructive one.

- **AC-4.1** Given History detail of a session I own, on desktop and on a phone, then "Delete
  session" has the default button background (`--surface2`), so its shape is visible against the
  page. It has danger-coloured text (`--danger-text`) and a faint danger-coloured border. It isn't
  filled red and isn't a primary button.
- **AC-4.2** Given that button, then its text contrast against its own background is at least
  4.5:1.
- **AC-4.3** When I hover over it on desktop, then the background turns `--danger-bg` and the text
  stays danger-coloured. When I focus it with the keyboard, the focus ring shows as on the other
  header buttons.
- **AC-4.4** Given desktop, then it keeps today's width, the same as Download SOA and Share beside
  it. Given a phone, it is full width and at least 44 px tall, as today.
- **AC-4.5** Given History detail, then Download SOA, Share with members, Stop tracking on a joined
  session, and the bin on History's list cards look exactly as today.
- **AC-4.6** When I tap it, then the "Delete this session?" confirmation and what follows are
  unchanged, and its `aria-label` is still "Delete session {title}".

## Item 5: Save QR in Share with members

**US-8** As an organizer, I want to save the invite QR as an image, so that I can send it to
friends directly in a chat app, without sending the whole SOA.

- **AC-5.1** Given Share with members with the link loaded, then the dialog shows, in order, the
  line "Scan this QR code to join the session.", the QR, the line "Not together? Send the QR or the invite link instead."
  (wording from owner feedback round 3, 2026-12-01, split around the QR in owner feedback round 4,
  2026-12-01; the first line reworded in owner feedback round 5, 2026-12-01), and one centred row with "Save QR" on the left and "Copy invite link" on the right, both the
  same width (owner feedback round 2, 2026-12-01), and no link text. Both fit on one row on a
  360px phone. While the link is loading, or when it couldn't be loaded, there is no Save QR, just
  as there is no QR.
- **AC-5.2** Given a touch phone whose browser can share files (iPhone Safari on iOS 15 or later,
  Android Chrome), when I tap "Save QR", then the system share sheet opens on that first tap,
  offering one PNG image. On an iPhone, "Save Image" puts it in Photos.
- **AC-5.3** When I dismiss the share sheet without choosing anything, then nothing else happens:
  no error, and the dialog stays as it was.
- **AC-5.4** Given a desktop browser, or a phone that can't share files, when I tap "Save QR", then
  a PNG downloads, named as A22 says, and a screen reader hears "QR image downloaded".
- **AC-5.5** Given the saved or shared PNG, when I open it, then it shows the QR on white with its
  white border, and the session's display title centred underneath. Scanning it with a phone camera
  opens exactly the link that Copy invite link copies.
- **AC-5.6** Given a session name too long for two lines, then the title under the QR stops after
  two lines with an ellipsis, and the QR is the same size as for a short name. Given an unnamed
  session, then the title is the dated label the dialog shows.
- **AC-5.7** Given I've just reset the link, then Save QR is disabled while "Resetting…" shows.
  Afterwards it saves the new link's QR, never the old one.
- **AC-5.8** Given sharing fails for any reason other than my dismissing it, then the PNG downloads
  instead. Given the image can't be made at all, then "Couldn't save the QR. Try again." shows
  under the button row, centred, as Copy invite link's error does. No raw browser error is ever
  shown.
- **AC-5.8a** (owner feedback round 2, 2026-12-01) Given I tap "Copy invite link" and the copy
  works, then the link is on the clipboard, the button reads "Copied" for about 2 seconds and
  flashes in the accent colours for about half a second, and a screen reader hears "Link copied".
  With reduced motion on, there is no animation and the accent colours are held while it reads
  "Copied". Given the copy fails, then the error "Couldn't copy. Select the link below and copy it
  yourself." shows under the button row, with the link text below it and selected. This replaces
  AC-1.7 and AC-1.8 of joined-sessions for the label and the fallback.
- **AC-5.9** Given History detail's Share with members, then it has the same Save QR, behaving the
  same way.
- **AC-5.10** Given a practice card, then there is no Share with members and so no Save QR.

---

## Business rules

- **BR-1** One confirmed finish gives exactly one automatic SOA download. There is no opt-out and
  no second tap.
- **BR-2** Finishing is never blocked, delayed or undone by the link or the PDF. Their failures only
  change what the SOA contains, or whether it downloaded, and say so on the landing screen.
- **BR-3** The invite link is asked for only for an owned, non-practice session, only after the
  server has accepted the save that closes it, and always with `reset: false` (get-or-create).
- **BR-4** No link is asked for a session with nothing to collect (`everyLinePaid` true, which
  includes having no pairs). Its SOA has no invite block and no "without the invite QR" note.
- **BR-5** Until the organizer resets it, the link in the finish SOA, the link Share shows, the link
  Copy invite link copies, and the QR Save QR saves are all the same link.
- **BR-6** The finish SOA uses the same inputs as the card's Download SOA: the session's members
  sorted as on the card, its records, its name, and the closed date for the file name. No amount is
  computed differently.
- **BR-7** Download SOA stays on open Outstanding cards (owned and joined) and on History detail.
  It is removed only from Summary. Joined sessions' SOAs never carry the organizer's QR (existing
  BR-Q6).
- **BR-8** Which buttons an open card's row holds is decided exactly as today. Only where they sit
  changes (table in "How it works today").
- **BR-9** The QR image holds only the QR and the session's display title: no amounts, member names
  or link text.
- **BR-10** No new dependency, no schema change, and no API change. The QR image is drawn with
  canvas from the existing `encodeQr`.

## Edge cases

| Case | Expected | AC |
|---|---|---|
| Offline at finish | Finished locally, save banner shows, SOA without QR plus the note, or the PDF-failed message if the PDF code or fonts weren't cached. Never stuck. | AC-2.4, AC-1.9 |
| Close saves slowly (up to 30 s) | "Preparing SOA…" for the whole wait, then the SOA with the QR, or without it after 30 s | AC-1.6, AC-2.4 |
| Close saves, invite request fails | SOA without QR plus the note; a later Download SOA includes the QR | AC-2.5 |
| Invite answers 409 `all_paid` | Can't happen for a fresh finish with something to collect; with nothing to collect no request is made | AC-2.7 |
| PDF fails (chunk, fonts, renderer) | Session finished; the PDF-failed message on the landing screen; retry from Download SOA | AC-1.9 |
| Lands in Needs setup | Link minted and QR included; the card's lines point to View details | AC-2.6, A16 |
| Nothing to collect (for example, one member, or everyone paid their own share) | Lands on History detail; SOA without QR, with no note | AC-2.7 |
| User leaves the landing screen mid-prepare | Download still starts | AC-1.8 |
| User signs out mid-prepare | The download may be dropped silently; no error after sign-out. Acceptable. | none |
| Double confirm | One finish, one download | AC-1.10 |
| Phone with no file sharing (older iOS, Firefox Android) | Save QR downloads the PNG | AC-5.4 |
| Share sheet dismissed | Nothing happens, no error | AC-5.3 |
| iPhone download behaviour | Safari may show "Do you want to download…?" or put the PDF in Downloads (the address-bar icon) without leaving Hati. If a real iPhone shows the automatic download silently blocked after the delay, the card's Download SOA is the manual fallback. The owner must check this on a device in the morning. | AC-1.5 |
| iPhone share sheet needs a fresh tap | The share sheet must open on the first tap of Save QR. The PNG must be ready (or made fast enough) that the tap still counts. | AC-5.2 |
| Desktop vs 360 px | Card row: 4 across, or quarter-width and centred (desktop); 2×2, 2+1, or 1×2 (phone). Dialog buttons and the Delete button readable at 360 px. | AC-3.1 to AC-3.6, AC-4.4 |
| Very long session name | Card row unaffected; QR image title capped at two lines | AC-3.6, AC-5.6 |
| Many members | No effect on the row; the PDF paginates as today | none |
| Emoji or non-Latin name | Image title draws with the system font; the file name uses the SOA cleaning rule | A22 |
| Reset link after finish | The finish SOA's QR stops working (the Reset confirmation already says so); Save QR saves the new one | AC-5.7 |

## Scope

**In:** items 1 to 5 as written. Copy changes to the Finish dialog, the Summary hint and the tour's
Summary step. Updating the existing tests these changes supersede.

**Out:**
- What's new (A10).
- Any change to the calculations, the PDF's content or layout, the invite API, or the schema.
- Getting an SOA for an unfinished session: with Summary's button gone, there's none, by the
  owner's decision.
- The UTC finish-date issue.
- Save QR anywhere other than Share with members.
- Restyling any other History control.

**Superseded (the tech lead updates these deliberately rather than working around them):**
- joined-sessions-4 **AC-H4.1** ("View details and Download SOA … never inside the
  `collection-mark-all` element"): they are now inside it (A7).
- In `src/components/collection/joinedCards.test.ts`:
  - "puts View details and Download SOA after Mark all's row, outside the tour target (AC-H4.1)".
  - "gives View details and the card export no target of their own" (the `styles.detailsRow`
    slice).
  - "leaves the card details row with default buttons beside no primary".
  - The 44px phone rule check that lists `.withShare > button` and `.detailsRow button`.
- `CloseSessionButton`'s comment that `onConfirm` doesn't await the save, and the round-3 comment
  "Mark all on the left and Share on the right of one row".

**Note for the tech lead:** the 'block' layout of `ExportSoaButton` loses its only user (Summary).
Removing it is an orphan cleanup the change itself creates.

## Morning checks for the owner (not questions)

- On a real iPhone: finish a session and confirm that the PDF downloads automatically after the
  delay, and that Save QR opens the share sheet on the first tap.

## Open questions for the morning

Answered by the owner on 2026-12-01, before the spec: Q1 no entry; Q2 the button stays "Finish
Session". The owner also confirmed A11 (navigate first, the download follows) and changed A17's row
order to Mark all, View details, Download SOA, Share.

- **Q1** Should What's new get an entry saying Summary's Download SOA has moved into Finish? Testers
  used to downloading from Summary will find it gone. Default: no entry (A10).
- **Q2** Should Summary's button itself read "Finish & Download SOA", to match the dialog's confirm?
  Default: it keeps "Finish Session" (A26), and the hint underneath mentions the download.
