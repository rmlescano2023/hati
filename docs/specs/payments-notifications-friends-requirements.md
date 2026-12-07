# Requirements: Payment details, notifications and friends (0.14.0)

Status: written 2026-12-07 by the business-analyst. Both questions for the owner were answered the
same day ([section 14](#14-owner-answers-2026-12-07)) and are worked into every criterion, rule,
edge case and track below. The owner later added masking (item 3) and the "Add friend" button
(item 4, US-F4.8) and a name for every friend request (item 5). No questions remain open; the
analyst's own decisions are assumptions in section 12.

> **Overrides of the intake brief and the architect's brief (owner, 2026-12-07):**
> 1. **A receiver is anyone owed money on at least one Final Settlement line**, not a member with a
>    net balance above 0. This changes the Finish dialog's receiver list, the SOA's "How to pay"
>    section, the Collection "How to pay" link, and **the server's `pay_to` filter at Finish**
>    (architect 5.2 step 5, which checks against `getNetBalances`). The tech lead must update that
>    filter to use the creditors of `settlementPairs`.
> 2. **Remove friend is in 0.14.0** (Track C), quiet: the other person isn't notified. The intake
>    brief and the architect's brief both had it out of scope.

Sources, both read in full:
- the owner's intake brief, `humming-wishing-neumann-of-0f94e326-….md` ("Owner decisions");
- the architect's brief, `humming-wishing-neumann-architecture.md`, including the owner's answers
  in its section 11.

Code read at `origin/main` 9dd03d0 (0.13.3). Everything in the intake's "Owner decisions" and in
the architect's section 11 is settled and is not re-opened here, except where the owner's answers of
2026-12-07 override it (above).

Four features ship together as **0.14.0** (MINOR):

| Id | Feature | Track |
|---|---|---|
| F1 | Payment details ("How to pay") on the SOA and in Collection | A |
| F3 | Saved payment details: your own (Profile) and saved contacts | A |
| F2 | The in-app notifications bell | B |
| F4 | Friends, the add-me link, and sending a session to a friend | C |
| Extras | What's new v4 and the "Tracking payments" guide update | C |

No money calculation changes. Nobody owes a different amount because of any of this. F1 adds a
display of who to pay and how; the amounts still come from the existing calculations.

---

## 1. Problems and outcomes

**F1 and F3: payment details.**
- *Problem.* Someone who owes money has to message each person they owe to ask for a GCash number,
  a bank account or a QR, and the organizer re-types or forwards those details for every trip.
  Members who only get the PDF have no way to pay without asking.
- *Outcome.* Every SOA of a session finished on 0.14.0 or later has a "How to pay" section under
  Net Balances, with the details of each person who is owed. A member who joined the session sees
  the same details on their Collection line through "How to pay". Each Hati user keeps up to 3 of
  their own methods in Profile, and the organizer keeps details for people who aren't on Hati as
  saved contacts, so finishing a session fills the details in without retyping.

**F2: notifications.**
- *Problem.* "I've paid", confirm and decline only reach the other person when they happen to open
  Collection. There is no signal that someone joined your session or wants to be your friend.
- *Outcome.* A bell beside the profile icon shows an unread count within about 15 seconds of the
  other person's action (while the app is open and in use), lists what happened, and takes the user
  to the right place in one tap.

**F4: friends.**
- *Problem.* Hati users can't keep each other on a list, so every session has to be shared by
  copying a link, and an organizer can't reuse a friend's payment details.
- *Outcome.* Users add each other through suggestions from shared sessions or a personal add-me link
  or QR, which sends a request the other person accepts. An organizer sends a finished session to a
  friend as a chosen member, and the friend joins after one confirmation. Friends see each other's
  name, nicknames and payment details.

---

## 2. Today, from the code

Points marked **(!)** are traps the tech lead must design around.

- **Finish** (`src/components/summary/FinishSessionDialog.tsx`) is a `<form>` holding the message,
  the optional due-date picker and, when needed, the "Which one are you?" MePicker. Submitting calls
  `onConfirm(me, remember, dueDate)`. Every non-submit button must be `type="button"`.
- **(!) The Finish SOA is printed from a pre-close copy** of the session (payment-due-date
  requirements, section 2). `payTo` chosen in the dialog must reach the SOA job directly from the
  dialog, as `dueDate` does, and must not be read back from the store.
- **(!) A finished session's save writes only its name, activity time and pick**
  (`api/sessions/[id].ts`). `pay_to` must be written only by the finishing save, as `due_date` is.
- **(!) The Final Settlement only cancels mutual debts** (`getNettedOwedMatrix` in
  `src/lib/calculations.ts`); it does not simplify chains. So a Settlement line, and the Collection
  line built from it, can be owed to someone whose **net balance is negative**. That is why the owner
  redefined a receiver as anyone owed on at least one Final Settlement line (owner answer 1, section
  14): every line's creditor can then carry details. The receiver list must come from the
  settlement lines (`settlementPairs` creditors), never from `getNetBalances`, in the browser and on
  the server alike.
- **Net Balances** are listed alphabetically (`getNetBalances`, `compareNames`) and rounded to the
  centavo.
- **Collection lines** (`src/components/collection/LineRow.tsx`): a joined participant's "You owe"
  line shows "I've paid" and "I've paid it all"; the organizer's own "You owe" line shows "I paid"
  and "Mark fully paid". Actions are hidden when nothing is open (`openCents === 0`) and in History.
- **Header** (`src/components/layout/Header.tsx`) holds Clerk's `UserButton` with Profile and
  Tutorials. **(!) The header is not sticky**, on phone or desktop, so the bell scrolls off with it.
- **Guides** (`src/components/onboarding/guides/`): "Tracking payments" has 7 steps over scenes K1
  to K3, with Ana as the practice "you". **(!) The guide overlay leaves the highlighted target
  clickable** (`blockTargetInteraction: false`), so a real bell highlighted during a guide could be
  opened and could navigate away mid-guide.
- **Practice Beach trip** (scene K2): the Final Settlement lines are Ben pays Ana ₱1,250.00, Carla
  pays Ana ₱430.00 and Ana pays Dino ₱150.00, so its receivers are Ana and Dino, and Ana owes Dino
  ₱150.00 on a "You owe" line. So the guide has a natural "How to pay" line with no change to the
  practice figures.
- **QR upload** reuses `readQrImage.ts` (jsQR, dark-on-light only) and the messages in
  `src/lib/joinInput.ts`. **(!) `src/lib/qr.ts` stops at 213 bytes**; the architect's v18
  extension is in Track A.
- **Share with members** (`InviteMembersDialog.tsx`) has the link block (QR, Save QR, Copy invite
  link) then "Tracking on Hati", the list of who joined.
- **What's new** is at version 3 (`src/lib/whatsNew.ts`). Only the v2 Guides note carries
  "Show me how".

---

## 3. Terms

- **Receiver:** a member who is owed money on at least one Final Settlement line, that is, the
  creditor of at least one line the SOA's Final Settlement prints (₱0.01 or more). Their net balance
  doesn't matter: someone who owes more overall than they are owed is still a receiver if one line is
  owed to them. (Owner answer 1, 2026-12-07; this overrides "net balance above 0" in the intake brief
  and the architect's brief.)
- **Payor (in this document):** a member who is owed on no Final Settlement line. Payors are never
  listed in "How to pay".
- **Method:** one way to pay a person: a **QR** (label, account name, QR), a **bank transfer** (bank,
  account name, account number) or an **e-wallet** (GCash or Maya, account name, mobile number).
- **Details:** a person's ordered list of 0 to 3 methods. The first one is the **preferred** method.
- **Snapshot (`pay_to`):** the receivers' details fixed onto a session when it is finished.
- **Source:** where Hati found a receiver's details at Finish: **your own** (Profile), a **friend**
  (their own Profile, read through the friendship) or a **saved contact** (the organizer's private
  list).
- **Account source:** your own or a friend's details, as opposed to a saved contact.

---

## 4. F1 · Payment details on the SOA and in Collection

### US-F1.1 · Finish shows who will be listed and with what details

*As an organizer finishing a session, I want to see and fix each receiver's payment details before
the SOA is made, so that the SOA tells everyone how to pay the right person.*

The Finish dialog gains a **"How to pay"** block below the due-date picker and above the MePicker.
It appears only when the session has at least one receiver. Its help line reads: *"Printed on the
SOA under Net Balances, so members know how to pay the people they owe."*

Each receiver has one row, in Net Balances order (alphabetical), showing the member's name and one
of these states:

| State | What the row shows | Actions |
|---|---|---|
| **Found: your own** | the preferred method in one line (e.g. "GCash · 0917 123 4567"), "+1 more" when there are others, and "From your Profile" | Edit |
| **Found: friend** | the same summary, and "From {friend name} on Hati" | Edit (this session only) |
| **Found: contact** | the same summary, and "From your saved contacts" | Edit |
| **Matched by nickname** | as Found, plus "Matched by nickname: {nickname}" | Edit |
| **Ambiguous** | "Which one?" with one choice per candidate (name and source) and "None of these" | choose |
| **None** | "No details. This person won't be listed." | Add details |
| **Edited** | the new summary, "Edited for this session", and the save checkbox below | Edit |

**AC-F1.1** Given a draft whose Final Settlement lines are owed to Ana and Dino only (Ben and Carla
are owed nothing), when the organizer taps Finish, then the "How to pay" block lists exactly Ana and
Dino, in that order, and nobody else.

**AC-F1.1a** Given a draft where Ben pays ₱200 for Ana and Ben, and Carla pays ₱600 for Ben and
Carla (so the Final Settlement is Ana pays Ben ₱100.00 and Ben pays Carla ₱300.00, and Ben's net
balance is −₱200.00), when the organizer taps Finish, then the "How to pay" block lists Ben and
Carla, and not Ana.

**AC-F1.2** Given a session with no Final Settlement lines (one member, no purchases, or everyone
paid exactly their own share), when Finish opens, then there is no "How to pay" block at all.

**AC-F1.3** Given the organizer's own member (the profile-name match, or the member picked in
"Which one are you?") is a receiver and the organizer has methods in Profile, when Finish opens,
then that row is "Found: your own" with the preferred method shown first.

**AC-F1.4** Given the organizer changes their pick in "Which one are you?" while Finish is open,
when the new pick is a receiver, then the own details move to that row, and the row they left falls
back to the next source (friend, then contact, then None).

**AC-F1.5** Given an accepted friend whose profile name equals a receiver's name (ignoring case and
accents) and who has methods, when Finish opens, then that row is "Found: friend" with their
methods.

**AC-F1.6** Given a saved contact whose name equals a receiver's name and no friend matches that
receiver, when Finish opens, then that row is "Found: contact".

**AC-F1.7** Given both a friend and a contact match the same receiver, when Finish opens, then the
row uses the friend's details (account sources win).

**AC-F1.8** Given a receiver matched only through a nickname, when Finish opens, then the row shows
the details with "Matched by nickname: {nickname}".

**AC-F1.9** Given two friends both match one receiver at the same strength, when Finish opens, then
the row is "Ambiguous" with both names, nothing is attached until the organizer chooses, and
choosing "None of these" makes the row None.

**AC-F1.10** Given a receiver nobody matches, when Finish opens, then the row is None, and Finish &
Download SOA is still enabled.

**AC-F1.11** Given any combination of row states, including Ambiguous rows left unanswered, when the
organizer taps Finish & Download SOA, then the session finishes; unanswered Ambiguous rows and None
rows are left off the SOA.

**AC-F1.12** Given the organizer taps Edit or Add details on a row, when the method editor (US-F3.1)
opens, then it holds that row's current methods, and Save returns to the Finish dialog with the row
in the Edited state.

**AC-F1.13** Given the organizer removes every method of a row in the editor, when they save, then
the row is None for this session, and nothing saved elsewhere is deleted.

### US-F1.2 · "Save for next time"

*As an organizer, I want details I type at Finish remembered, so that I don't type them again next
trip.*

**AC-F1.14** Given a row the organizer added or edited (other than a friend's row), when it returns
to the dialog, then a "Save for next time" checkbox shows under it, ticked.

**AC-F1.15** Given an unedited Found row, when Finish is open, then that row has no checkbox.

**AC-F1.16** Given a friend's row the organizer edited, when it returns, then the row says "Edited
for this session only" and has no checkbox; the friend's own details are never changed.

**AC-F1.17** Given the organizer's own row edited with the box ticked, when the session has finished
saving, then the organizer's Profile holds exactly the row's methods, in the row's order.

**AC-F1.18** Given a row that came from a saved contact, edited with the box ticked, when the session
has finished saving, then that same contact holds the new methods and keeps its name and nicknames.

**AC-F1.19** Given a None row the organizer filled in with the box ticked, when the session has
finished saving, then Friends → Saved contacts has a contact with the member's name and those
methods. If a contact of that name already exists (one with no methods, which matching skipped), it
is updated rather than duplicated.

**AC-F1.20** Given any edited row with the box unticked, when the session finishes, then the SOA
uses the edited details and nothing is saved to Profile or contacts.

**AC-F1.21** Given saving for next time fails, when the session has finished, then the SOA still
downloads with the edited details, the session is finished, and a toast says *"Couldn't save
details for next time."*

### US-F1.3 · "How to pay" on the SOA

*As a member who received the SOA, I want the receivers' payment details on it, so that I can pay
without asking.*

**AC-F1.22** Given a session finished with details for Ana and Dino, when its SOA is downloaded
from Finish, History detail, the Collection card, or by a joined member, then page 1 has a section
titled "How to pay" directly below Net Balances, listing Ana then Dino, and all four downloads show
the same details.

**AC-F1.23** Given a receiver with two or more methods, when the SOA is made, then the methods are
listed in the saved order, and the first carries a "Preferred" tag.

**AC-F1.24** Given a QR method, when the SOA is made, then it shows the label, the account name and
a QR redrawn from the stored text that scans in a bank or e-wallet app (owner's real-phone check).

**AC-F1.25** Given a bank method, then the SOA shows "Bank transfer", the bank, the account name and
the account number grouped in fours. Given an e-wallet method, it shows "GCash" or "Maya", the
account name and the mobile number as 0917 123 4567.

**AC-F1.26** Given a session finished before 0.14.0, or finished with no details for anyone, when
its SOA is downloaded, then there is no "How to pay" section, and page 1 looks exactly as it does in
0.13.3.

**AC-F1.27** Given several receivers with QRs that don't fit on page 1, when the SOA is made, then
the section starts on page 1, carries on to the next page, never splits one receiver across two
pages, and the Transaction Breakdown still starts on its own page after it.

**AC-F1.28** Given a receiver who changes their Profile details after the session was finished,
when the SOA is downloaded again, then it still shows the details from Finish (the snapshot).

**AC-F1.28a** Given the session of AC-F1.1a finished with details for Ben and Carla, when its SOA is
made, then "How to pay" lists Ben then Carla, even though Ben's Net Balance above it is negative.

### US-F1.4 · "How to pay" on a Collection line

*As someone who owes money on a finished session, I want "How to pay" beside the pay button, so
that I can pay the right account from my phone.*

**AC-F1.29** Given a joined participant's "You owe" line to Dino with something still open, and the
session's snapshot has details for Dino, when the card is open, then a "How to pay" link shows in
the line's actions, after "I've paid" and "I've paid it all".

**AC-F1.30** Given the organizer's own "You owe" line to a receiver with details, when the card is
open, then "How to pay" shows after "I paid" and "Mark fully paid" (A3).

**AC-F1.31** Given a line whose creditor has no details in the snapshot, or a session finished before
0.14.0, or a line with nothing open (paid, or fully waiting on a claim), or a line shown in History
detail, then there is no "How to pay" link.

**AC-F1.31a** Given the session of AC-F1.1a with details for Ben, when Ana (joined) opens her card,
then her "You owe" line to Ben has "How to pay", and its dialog shows Ben's details. Every line's
creditor is a receiver, so any "You owe" line can have the link once details were added at Finish.

**AC-F1.32** Given an "Owed to you" line, then it never has a "How to pay" link.

**AC-F1.33** Given the participant taps "How to pay" on the line to Dino, then a dialog titled "How
to pay Dino" opens, showing:
- *"You still owe Dino ₱150.00."* (the line's open amount);
- Dino's methods in snapshot order, the first tagged "Preferred" when there are two or more;
- for a bank or e-wallet method, a Copy button that copies the number as digits only, and changes
  to "Copied" for 2 seconds;
- for a QR method, the redrawn QR and a "Save QR" button (the share sheet on a phone, a PNG
  download elsewhere, as the invite QR does);
- the note *"These are the details from when “{title}” was finished. If anything looks wrong, check
  with Dino before you pay."*;
- one button, Close. Escape also closes it.

**AC-F1.34** Given copying fails, when Copy is tapped, then the number is selected on screen and
*"Couldn't copy. Select the number and copy it yourself."* shows.

**AC-F1.35** Given the line's dialog and the SOA of the same session, then they show the same
details for the same person.

### US-F1.5 · Who can see a session's details

**AC-F1.36** [API] Given a finishing save that carries details for a member who is not a receiver
(owed on no Final Settlement line of the stored records), or a method that fails validation, when
the server stores the session, then that entry or method is dropped, the save still succeeds, and
Finish is not blocked.

**AC-F1.36a** [API] Given a finishing save that carries details for a member who is owed on a line
but has a negative net balance (Ben in AC-F1.1a), when the server stores the session, then Ben's
entry is kept. (This is the server filter change the owner's answer 1 requires.)

**AC-F1.37** [API] Given an invite link preview (`POST /api/invites {token}`), then its response
never contains any payment details.

**AC-F1.38** Given an account that can't see a session, then no request returns that session's
details.

---

## 5. F3 · Saved payment details

### US-F3.1 · The method editor (shared by Profile, contacts and Finish)

*As anyone entering payment details, I want one clear form for each kind of method, so that what I
save is valid and scannable.*

The editor asks for the type first: **QR code**, **Bank transfer** or **E-wallet**.

| Type | Fields, in order |
|---|---|
| QR code | Upload QR image; Label (e.g. "GCash", "BPI"); Account name |
| Bank transfer | Bank; Account name; Account number |
| E-wallet | Provider (GCash or Maya); Account name; Mobile number |

**AC-F3.1** Given a field left empty or over its limit, when the user tries to save the method, then
the field shows its message (BR-SD3) and nothing is saved.

**AC-F3.2** Given a QR image the browser can read and whose QR is a QR Ph payment code with a valid
CRC, when it is uploaded, then the editor shows the QR as Hati will redraw it, and, when the code
carries a merchant or account name, pre-fills Account name with it (editable) (A6).

**AC-F3.3** Given an uploaded image, then the editor refuses it with the matching message, and keeps
whatever was there before:

| Case | Message |
|---|---|
| No QR found | "Couldn't find a QR code in that image. Try a clearer screenshot." |
| QR found but not a QR Ph payment code (wrong start, bad structure, or CRC mismatch), e.g. a Hati invite QR or a website link | "This isn't a payment QR." (wording fixed by the owner) followed by "Upload the QR from your bank or e-wallet app." |
| Payment code too long to redraw (over the encoder's limit, or over 512 characters) | "This QR holds more than Hati can redraw. Add this account as a bank transfer or e-wallet instead." |
| Not an image the browser can open | "Couldn't open that image. Try a screenshot saved as PNG or JPEG." |
| Over 20 MB | "That image is too large. Try a screenshot of the QR instead." |
| QR reader didn't load | "Couldn't load the QR reader. Check your connection and try again." |

**AC-F3.4** Given a mobile number typed as `0917 123 4567`, `+63 917 123 4567`, `639171234567` or
`9171234567`, when saved, then it is stored as `09171234567` and shown as `0917 123 4567`.

**AC-F3.5** Given an account number typed with spaces or dashes, when saved, then only its digits
are stored, and it is accepted only with 4 to 34 digits.

**AC-F3.6** Given the original image, then it is never uploaded or stored: only the decoded text is.

### US-F3.2 · My own details in Profile

*As a Hati user, I want to keep my payment methods in Profile, so that friends and my own sessions
can show them.*

Profile gains a **"Payment details"** section below the names. Its help line reads: *"Your friends
on Hati can see these. They're added to the SOA when you, or a friend, finish a session where you're
owed. Sessions already finished keep the details they were finished with."*

**AC-F3.7** Given no methods, then the section shows *"No payment details yet."* and an "Add
payment method" button.

**AC-F3.8** Given 1 to 3 methods, then each shows as a one-line summary with Edit and Remove; the
first carries "Preferred"; every other one has "Make preferred", which moves it to the top and keeps
the others' order. Numbers in the summaries are masked (owner answer 3, AC-M1 to AC-M8).

**AC-F3.9** Given 3 methods, then "Add payment method" is replaced by *"You can save up to 3."*

**AC-F3.10** Given changes to methods, when the user taps Profile's Save, then names and methods are
saved together; Cancel discards both. If the methods fail to save, the dialog stays open with
*"Couldn't save your payment details. Try again."*

**AC-F3.11** Given a user saves new methods, when an accepted friend next opens Friends, then they
see the new methods. Sessions already finished are unchanged (AC-F1.28).

### US-F3.3 · Saved contacts

*As an organizer, I want to keep payment details for people who aren't on Hati, so that Finish
fills them in.*

Saved contacts are the second section of the Friends page (US-F4.1).

**AC-F3.12** Given no contacts, then the section shows *"No saved contacts. Save the payment details
of people who aren't on Hati, and Hati fills them in when you finish a session. Details you save at
Finish show up here too."* and an "Add contact" button.

**AC-F3.13** Given contacts, then they are listed alphabetically, each with its name, "Also goes by
…" when it has nicknames, and the preferred method's summary, with Edit and Delete. Numbers are
masked (owner answer 3, AC-M1 to AC-M8).

**AC-F3.14** Given "Add contact" or Edit, then the contact editor asks for Name (required, tidied
the same way as a profile name), Other names (nicknames, added and removed as in Profile) and 0 to 3
methods through the method editor.

**AC-F3.15** Given a name equal to another of the user's contacts (ignoring case), when saved, then
*"You already have a contact named {name}."* shows and nothing is saved.

**AC-F3.16** Given 200 contacts, when the user adds another, then *"You can save up to 200
contacts."* shows.

**AC-F3.17** Given Delete, then a confirmation reads *"Delete {name}? Hati won't fill in their
details at Finish any more. Sessions already finished keep what their SOA shows."* with Cancel and
Delete.

**AC-F3.18** [API] Given another account, then no request ever returns or changes this user's
contacts.

---

## 6. F2 · Notifications

### US-F2.1 · The bell

*As a Hati user, I want a bell that shows when something needs me, so that I don't have to keep
checking Collection.*

**AC-F2.1** Given a signed-in user on any screen (Home, a session, Collection, History), then a bell
button shows in the header immediately before the profile icon, on phone and desktop, with
`aria-label` "Notifications" or "Notifications, {n} unread".

**AC-F2.2** Given unread notifications, then the bell shows a badge with the count, "9+" above 9.
Given none, it shows no badge.

**AC-F2.3** Given another account does something that notifies this user (section 6.3), when this
user's app is open, visible and in use, then the badge appears or goes up within one change check
(about 15 seconds), without a page reload and without the sessions reloading because of it.

**AC-F2.4** Given the tab is hidden or idle, then no checks run; when the user comes back, the count
catches up at the next check.

**AC-F2.5** Given the loading screen, the signed-out screen or the configuration-error screen, then
there is no bell.

**AC-F2.6** Given the first-run tour or a guide is running, then the bell shows without a badge, and
tapping it does nothing. When the tour or guide ends, the bell works again and shows the real count
(BR-NT10).

### US-F2.2 · The list

**AC-F2.7** Given the user taps the bell, then a panel opens listing up to 50 newest notifications,
newest first. On desktop it drops down under the bell; on phone it covers the width of the screen.
Escape, tapping the bell again, or tapping outside closes it, and focus returns to the bell.

**AC-F2.8** Given the panel opens, then every notification it shows is marked read, the badge clears
at once, and the ones that were unread keep an unread mark (a dot and bold text) for as long as this
panel stays open.

**AC-F2.9** Given a notification arrives while the panel is open, then it isn't marked read; it
shows in the badge after the panel closes and in the list the next time it opens.

**AC-F2.10** Given the user has no notifications, then the panel says *"No notifications yet.
Payments, friend requests and people joining your sessions show up here."*

**AC-F2.11** Given the list can't load, then the panel says *"Couldn't load notifications."* with a
"Try again" button, and nothing is marked read.

**AC-F2.12** Given each row, then it shows the text in section 6.3 and a time: "Just now" under a
minute, "{n} min ago" under an hour, "{n} h ago" under a day, "Yesterday", then the date ("Dec 3").

**AC-F2.13** Given read on one device, when the other device next checks, then its badge drops too.

### 6.3 What notifies whom, the text, and where a tap goes

Names in braces are member names as the session has them, unless marked as an account name. Amounts
use the usual format (₱1,250.00). `{title}` is the session's title when the notification was made.

| Type | Recipient | Text | Tap goes to |
|---|---|---|---|
| Claim received, one claim, on the recipient's own line | the creditor's account, or the organizer when the creditor is the organizer's own member | "{debtor} says they paid you {amount} for “{title}”." | the session's Collection card |
| Claim received, one claim, for a creditor with no account | the organizer | "{debtor} says they paid {creditor} {amount} for “{title}”." | the Collection card |
| Claim received, several claims in one go (I've paid on several lines, or Mark all) to the same recipient | as above | "{debtor} says they paid {count} people {total} for “{title}”." | the Collection card |
| Claim confirmed | the account that made the claim | "Your {amount} to {creditor} for “{title}” was confirmed." | the Collection card (History detail if now settled) |
| Claim declined | the account that made the claim | "Your {amount} to {creditor} for “{title}” wasn't confirmed. Talk to {creditor}, then send it again." | the Collection card |
| Friend request | the person asked | "{account name} wants to be friends on Hati." with Accept and Decline | Friends |
| Friend request accepted | the person who asked | "{account name} accepted your friend request." | Friends |
| Session sent to you | the friend | "{account name} sent you “{title}”. Join as {member}." | the join flow, with {member} preselected |
| Member joined | the organizer | "{account name} joined “{title}” as {member}." | the Collection card |

### US-F2.3 · Getting there in one tap

**AC-F2.14** Given a claim or join notification, when tapped, then the panel closes and the session's
Collection card opens and scrolls into view, with no page reload. If the session is settled for the
user, History detail opens instead (the existing arrival rule).

**AC-F2.15** Given the session is no longer visible to the user (they were removed, they stopped
tracking it, or it was deleted between checks), when its notification is tapped, then the panel
stays open and the row says *"“{title}” isn't in your Collection or History any more."*

**AC-F2.16** Given a "Session sent to you" notification, when tapped, then the existing join flow
opens on that session with the member preselected and the usual confirm step; every existing outcome
still applies: already joined, member taken, link reset ("This link doesn't work any more"),
everyone has paid.

**AC-F2.17** Given a friend accepts a "Session sent to you" from anywhere (the notification, or the
ordinary invite link), when the join completes, then their unread "Session sent to you" for that
session disappears.

**AC-F2.18** Given a friend notification, when tapped, then the panel closes and Friends opens.

### US-F2.4 · Answering a friend request from the bell

**AC-F2.19** Given a pending friend request row, when the user taps Accept, then the row changes to
*"You're now friends with {name}."*, the requester gets "accepted your friend request", and the
person shows in Friends on Hati.

**AC-F2.20** Given the user taps Decline, then the row changes to *"Request declined."* and the
requester is told nothing (BR-FR8).

**AC-F2.21** Given the request was already answered elsewhere (on Friends, or on another device),
then the row shows that answer and no buttons. Given the requester's account no longer exists, the
row says *"This request is no longer available."*

**AC-F2.22** Given Accept or Decline fails, then the row keeps its buttons and shows *"Couldn't
answer the request. Try again."*

### US-F2.5 · What never notifies

**AC-F2.23** Given any of these, then no notification is created: withdrawing a claim, the organizer
recording a payment directly or with Mark all, Undo, removing a participant, stopping tracking,
resetting a link, declining a friend request, removing a friend (AC-F4.33), anything in a practice
session or the tour, and any
action whose recipient would be the person who did it.

**AC-F2.24** Given a claim that was withdrawn after its notification, when that notification is
tapped, then the card opens on its current state (no claim waiting); the notification is not removed.

---

## 7. F4 · Friends

### US-F4.1 · The Friends page

*As a Hati user, I want one place for my friends and my saved contacts, so that I can see whose
details Hati knows.*

**AC-F4.1** Given the account menu, then it lists, in order: Profile, **Friends**, Tutorials,
Manage account, Sign out. Friends has its own hand-drawn icon.

**AC-F4.2** Given Friends is tapped, then a page opens (full screen on phone, a large dialog on
desktop, with no address of its own), titled "Friends", with two sections: **Friends on Hati** and
**Saved contacts** (US-F3.3), and a Close button. Escape closes it.

Above both sections, always shown, is a primary **"Add friend"** button (US-F4.8, owner answer 4).

**Friends on Hati** holds, in this order, each part shown only when it has something in it except
where noted:
1. **Requests:** each incoming request: "{name} wants to be friends", with Accept and Decline (same
   behaviour as AC-F2.19 to AC-F2.22).
2. **Your friends:** alphabetical. Each: name, "Also goes by …" when they have nicknames, "Friends
   since {date}", and their payment details, read-only, with numbers masked (owner answer 3),
   collapsed behind "Show payment details"
   (or *"No payment details yet."*), and a quiet "Remove friend" (US-F4.7).
3. **Sent requests:** each: name and "Requested".
4. **People you may know:** suggestions (BR-FR3), each with "Add friend".
5. **Your add-me link:** always shown (US-F4.3).

**AC-F4.3** Given no friends, no requests and no suggestions, then Friends on Hati says *"No friends
yet. Tap Add friend to paste a friend's add-me link or upload their QR, or share your own link
below. People you've shared a session with also show up here."*, followed
by the add-me link block.

**AC-F4.4** Given a friend without a profile name, then they show as "No name set", with their
details.

**AC-F4.5** Given the list can't load, then the page says *"Couldn't load your friends."* with "Try
again"; Saved contacts loads on its own.

**AC-F4.6** Given a friend's details, then nothing on this page lets the user change them. The only
action on a friend's row is "Remove friend" (US-F4.7).

### US-F4.2 · Adding a friend from a suggestion

**AC-F4.7** Given Ben joined a session the user owns, or the user joined a session Ben organized,
and Ben has a profile name and no friendship row with the user, then Ben is in People you may know.

**AC-F4.8** Given someone else who joined the same session the user joined (a co-participant), then
they are never suggested.

**AC-F4.9** Given the user taps "Add friend" on Ben, then Ben moves to Sent requests as "Requested",
Ben's bell shows "{user} wants to be friends on Hati.", and the user sees *"Friend request sent to
Ben."*

**AC-F4.10** Given Ben had already asked the user, when the user taps "Add friend" on Ben (possible
only if the user hadn't loaded Requests yet), then they become friends at once and Ben gets
"accepted your friend request".

**AC-F4.11** Given the suggestion no longer holds (Ben was removed from the session meanwhile),
when "Add friend" is tapped, then *"Ben can't be added from here any more. Ask for their add-me
link."* shows and the suggestion goes.

**AC-F4.12** Given 50 sent requests still pending, when the user sends another, then *"You have 50
friend requests waiting for an answer. Wait for some to be accepted before sending more."* shows.

### US-F4.3 · My add-me link and QR

**AC-F4.13** Given the user has no profile name, then the add-me block says *"Set your name in
Profile first, so people can see who they're adding."* with an "Open Profile" button, and no link.

**AC-F4.14** Given the user has a name, then the block shows "Show my add-me link"; tapping it shows
the QR, "Save QR", "Copy link" and "Reset link", and the line *"Anyone with this link can send you
a friend request. You decide whether to accept."*

**AC-F4.15** Given "Reset link" is tapped, then a confirmation reads *"Reset your add-me link? The
old link and QR stop working at once. Requests already sent stay, and your friends stay friends."*
with Cancel and Reset link; after Reset, the new QR and link show and *"Add-me link reset."* is
announced.

### US-F4.4 · Opening someone's add-me link

The link is `/?friend=<token>`. Like an invite link, it survives sign-in and is removed from the
address once read. These are the states, settled from the architect's hand-off:

| State | When | Title | Message | Buttons |
|---|---|---|---|---|
| checking | while the link is checked | "Checking the add-me link…" | | Cancel |
| failed | the check didn't complete | "Couldn't check the add-me link" | "Check your connection and try again." | Close · **Try again** |
| own | the opener owns the link | "This is your add-me link" | "Share it with people you want to add as friends on Hati." | Close · **Open Friends** |
| friends | already friends | "You're already friends" | "You and {name} are already friends on Hati." | Close · **Open Friends** |
| requested | the opener already asked and it is pending | "Request already sent" | "You asked {name} to be friends. They'll see it in their notifications." | **OK** |
| asked_you | the link's owner already asked the opener and it is pending | "{name} wants to be friends" | "{name} has already sent you a friend request. Accept it, and you'll each see the other's name and payment details." | Not now · **Accept** |
| open | anything else, including a request the owner earlier declined | "Add {name} as a friend?" | "Send {name} a friend request. Once they accept, you'll each see the other's name and payment details." | Cancel · **Send friend request** |
| dead_link | unknown or reset token | "This link doesn't work any more" | "The person may have reset it. Ask them for their new add-me link." | **OK** |

`asked_you` is new: the architect's preview folds it into `open`, where "Send friend request" would
quietly accept. These requirements ask for it as its own outcome so the button says what it does
(note N1 for the tech lead).

**AC-F4.16** Given each state in the table, when the link is opened, then the dialog shows exactly
that title, message and buttons; the bold button is the primary one.

**AC-F4.17** Given "Send friend request", then the request is sent, the dialog closes, *"Friend
request sent to {name}."* is announced, and {name}'s bell shows the request. If the link's owner had
asked meanwhile, the result is *"You're now friends with {name}."* instead.

**AC-F4.18** Given "Accept" on asked_you, then they become friends, the dialog closes with *"You're
now friends with {name}."*, and the owner gets "accepted your friend request". "Not now" leaves the
request pending.

**AC-F4.19** Given the opener is signed out, when they open the link, sign in or sign up, then the
dialog opens after sign-in, as the invite link does.

**AC-F4.20** Given the first-run tour or a guide is running, then the dialog waits until it ends.

**AC-F4.21** Given an add-me link and an invite link both arrive in one visit, then the invite link
is handled first and the add-me link is dropped; the user can open it again.

**AC-F4.22** Given the link's owner earlier declined the opener, when the opener sends through the
link, then the owner gets a new friend request (the link's owner handed it out).

### US-F4.5 · Sending a session to a friend

*As an organizer, I want to send a finished session straight to a friend as the member they are, so
that they don't need the link.*

Share with members gains a **"Send to a friend"** block between the link block and "Tracking on
Hati". It holds a Friend list (accepted friends, alphabetical), an "As" list (the members nobody has
joined as, as the join flow offers them) and a Send button.

**AC-F4.23** Given the organizer picks a friend, then "As" preselects the member that matches the
friend's profile name or a unique nickname, and stays empty when nothing or more than one matches.
Send is enabled once both are chosen.

**AC-F4.24** Given Send succeeds, then *"Sent to {friend}. They'll join as {member} once they
confirm."* shows, the lists reset, and the friend's bell shows "Session sent to you".

**AC-F4.25** Given the same friend is sent the same session again (even as another member), then
their unread notification for it is replaced, not added to.

**AC-F4.26** Given the errors, then the block shows:

| Case | Message |
|---|---|
| the friend has already joined this session | "{friend} has already joined this session." |
| someone joined as that member meanwhile | "Someone has already joined as {member}. Pick another member." (and "As" refreshes) |
| every line is paid | "Everyone has paid, so there's nothing left to share." |
| no longer friends, or the session can't be found | "Couldn't send. Close this and try again." |
| connection | "Couldn't send. Check your connection and try again." |

**AC-F4.27** Given the organizer has no friends, then the block says *"No friends on Hati yet. Add
them from Friends in your account menu."* Given every member has joined, the block isn't shown.

**AC-F4.28** Given a draft, then there is no way to send it to a friend (Share with members exists
only on finished sessions).

**AC-F4.29** Given two friends were sent the same member, then the first to join gets it and the
second sees the existing "taken" step in the join flow.

**AC-F4.30** Given the organizer resets the invite link after sending, then the friend's tap shows
"This link doesn't work any more".

### US-F4.6 · Friends' details at Finish

Covered by AC-F1.5, AC-F1.7, AC-F1.9 and AC-F1.16: an accepted friend's own details fill their row
at Finish and can be changed only for that session.

### US-F4.7 · Removing a friend (owner answer 2, 2026-12-07)

*As a Hati user, I want to remove someone from my friends quietly, so that we stop seeing each
other's payment details without a fuss.*

A confirmation is kept: removing is quick, but undoing it needs the other person to accept a new
request, and their payment details stop showing for good until then.

**AC-F4.31** Given an accepted friend on the Friends page, then their row has a quiet "Remove friend"
button (ghost style, small), with `aria-label` "Remove {name} from your friends". Pending requests,
sent requests and suggestions have no Remove.

**AC-F4.32** Given "Remove friend" is tapped, then a confirmation opens:
- title *"Remove {name}?"*;
- message *"You'll stop seeing each other's payment details, and Hati won't fill in {name}'s details
  when you finish a session. {name} isn't told. Sessions already finished keep the details on their
  SOA. To be friends again, one of you sends a new request."*;
- buttons Cancel and **Remove** (destructive). Cancel and Escape change nothing and return focus to
  the button.

**AC-F4.33** Given Remove is confirmed, then the row disappears, *"{name} removed from your
friends."* is announced, and {name} gets no notification of any kind.

**AC-F4.34** Given the removal has succeeded, then from that moment no request returns either
person's payment details or nicknames to the other: neither sees the other in Friends on Hati the
next time Friends loads, neither is a source at Finish (the row falls through to a saved contact or
None), and neither appears in the other's "Send to a friend" list.

**AC-F4.35** Given {name} had the Friends page or a Finish dialog open before the removal, then what
was already on their screen isn't recalled, but nothing new loads: reopening Friends no longer lists
the remover, and a send from an already open Share with members gets *"Couldn't send. Close this and
try again."* (AC-F4.26).

**AC-F4.36** Given sessions finished before the removal whose snapshot holds either person's
details, then their SOA downloads and "How to pay" dialogs are unchanged.

**AC-F4.37** Given either person had sent the other a session ("Session sent to you"), read or
unread, when the removal succeeds, then those notifications are deleted in the same step, so the
bell no longer offers them. The session itself is not affected: someone who already joined stays
joined, and the session's ordinary invite link still works for anyone who has it. Only the
organizer's Reset link or Remove (in Share with members) takes access away.

**AC-F4.38** Given other notifications between the two (a past "wants to be friends" or "accepted
your friend request"), then they stay in the bell as history. A "wants to be friends" row shows
*"This request is no longer available."* and no buttons. Tapping either opens Friends.

**AC-F4.39** Given a removed pair still share a session relationship (one joined a session the
other owns), then each appears again in the other's People you may know, and "Add friend" sends a
new request that the other accepts or declines as usual (AC-F4.9, AC-F2.19, AC-F2.20).

**AC-F4.40** Given either opens the other's add-me link after a removal, then the link shows the
`open` state and "Send friend request" sends a new request (US-F4.4). Nothing about the earlier
friendship carries over: "Friends since" restarts from the new acceptance.

**AC-F4.41** Given the other person removed the friendship first (on another device or their own
account), when the user confirms Remove, then it counts as done: the row disappears with the same
announcement, and no error shows.

**AC-F4.42** Given the removal fails (connection or server), then the row stays and *"Couldn't
remove {name}. Try again."* shows under it.

**AC-F4.43** Given a removed friend's details had been used at Finish before the removal, then no
saved contact is created or changed by the removal.

### US-F4.8 · Adding a friend from a pasted link or a QR picture (owner answer 4, 2026-12-07)

*As a Hati user who was sent someone's add-me link or a picture of their QR, I want to paste it or
upload it from the Friends page, so that I can send them a friend request without opening the link
in a browser.*

The dialog reuses Collection's "Join a session" dialog (`JoinSessionDialog.tsx`): same layout, same
upload path (`readQrImage.ts`, jsQR in the browser), same focus and message behaviour. Anything it
recognises as an add-me link goes into **the same add-me flow as opening the link** (US-F4.4), with
the same states, texts and "Send friend request". Nothing is stored and nothing is sent by the
dialog itself.

Copy:
- Title **"Add friend"**.
- Message: *"Paste the add-me link a friend sent you, or upload their QR code."*
- Field label **"Add-me link"**.
- Buttons: **Upload QR code**, then Cancel and **Continue** (primary).

How pasted or decoded text is read (BR-FR12):
1. A link with `friend=` after `?` or `&` (any host, as for invites): its value is the add-me token.
   Punctuation straight after the link is trimmed, as `inviteTokenFrom` does.
2. Otherwise, a link with `join=`: a session invite, handed to the join flow (AC-F4.53).
3. Otherwise, a bare token-shaped value: read as an add-me token, because this is the Add friend
   dialog (A20).
4. Anything else: not a Hati link.

**AC-F4.44** Given the Friends page, then a primary "Add friend" button is at the top, above Friends
on Hati, whatever the lists hold (including the empty state). On phone (≤ 640 px) it spans the
width; on desktop it is a normal-size button at the start of the row.

**AC-F4.45** Given "Add friend" is tapped and the user has a profile name, then the dialog opens with
an empty field, no message, and Continue disabled. Each opening starts empty.

**AC-F4.46** Given the field is empty or holds only spaces, then Continue stays disabled and pressing
Enter does nothing.

**AC-F4.47** Given text that holds no add-me link, no invite link and no token (for example "hello"
or a website address), when Continue is tapped, then the field is marked invalid and *"That isn't a
Hati add-me link. Paste the whole link, or upload the QR code."* shows under it. Editing the text
clears the message.

**AC-F4.48** Given a pasted message that contains an add-me link among other words, or a link with a
full stop or bracket after it, when Continue is tapped, then the link is found and the add-me flow
starts.

**AC-F4.49** Given "Upload QR code" and a picture, then while it is read the button is disabled and
*"Reading the QR…"* shows. The messages for a failed read are the Join dialog's:

| Case | Message |
|---|---|
| no QR found in the picture | "Couldn't find a QR code in that image. Try a clearer screenshot, or paste the link instead." |
| not an image the browser can open | "Couldn't open that image. Try a screenshot saved as PNG or JPEG." |
| over 20 MB | "That image is too large. Try a screenshot of the QR instead." |
| the QR reader didn't load | "Couldn't load the QR reader. Check your connection and try again." |

The same picture can be chosen again after a failed read.

**AC-F4.50** Given a picture whose QR is read but holds neither an add-me link nor an invite link
(for example a payment QR or a website), then *"That QR code isn't a Hati add-me link."* shows and
the dialog stays open.

**AC-F4.51** Given a valid add-me link pasted (then Continue) or read from a QR (straight away:
choosing the picture is the confirmation, as in the Join dialog), then the Add friend dialog closes
and the add-me flow opens over the Friends page with "Checking the add-me link…", then exactly one
state from US-F4.4:
- **own**: "This is your add-me link", with **Close** only (the user is already on Friends, so
  "Open Friends" isn't offered here, A21);
- **friends**: "You're already friends", with **Close** only, for the same reason;
- **requested**: "Request already sent", with OK;
- **asked_you**: "{name} wants to be friends", with Not now and Accept;
- **open**: "Add {name} as a friend?", with Cancel and Send friend request;
- **dead_link** (unknown or reset): "This link doesn't work any more", with OK;
- **failed**: "Couldn't check the add-me link", with Close and Try again.

**AC-F4.52** Given the add-me flow ends (sent, accepted, or closed), then the user is back on the
Friends page, which reloads its lists, so a sent request shows under Sent requests and a new friend
under Your friends. The pasted text isn't kept.

**AC-F4.53** Given a session invite link pasted, or read from a QR, then the Add friend dialog and
the Friends page close and the normal join flow opens on that link ("Checking the invite link…" and
all its outcomes), exactly as Collection's "Join a session" does with the same link. Nothing is
said about friends.

**AC-F4.54** Given text holding both a `friend=` link and a `join=` link, then the add-me link is
used.

**AC-F4.55** Given the user has no profile name, when "Add friend" is tapped, then the dialog shows
*"Set your name in Profile first, so people can see who's asking to be friends."* with Cancel and
**Open Profile**, and no field or upload. Open Profile closes Friends and opens Profile. The same
rule holds for every other way to send a request (owner answer 5, AC-F4.61 to AC-F4.66).

**AC-F4.56** Given 50 requests already waiting, when "Send friend request" is tapped from this
dialog's flow, then the AC-F4.12 message shows, as it does for a suggestion.

**AC-F4.57** Given the first-run tour or a guide is running, then the "Add friend" button **isn't
shown** on the Friends page (A22). It shows again when the tour or guide ends. Practice never sends
or answers a request (BR-FR11).

**AC-F4.58** Given a phone (≤ 640 px), then the dialog opens with focus on its title, so the
keyboard doesn't cover "Upload QR code" until the field is tapped, and "Upload QR code" opens the
phone's own picker (photo library or files; there is no live camera scanning). Given a desktop, the
field has focus, ready to paste into. Both layouts are the Join dialog's.

**AC-F4.59** Accessibility:
- the dialog is labelled by its title; Escape and Cancel close it and return focus to "Add friend";
- the field has the visible label "Add-me link", `aria-describedby` pointing at its message line,
  and `aria-invalid` only while the "isn't a Hati add-me link" message shows;
- the message line is always rendered with `role="status"`, so each message, including "Reading the
  QR…", is announced as it appears;
- the field turns off autocorrect, autocapitalise and spellcheck, and uses `inputMode="url"`;
- the suggestions' own "Add friend" buttons get `aria-label` "Add {name} as a friend", so a screen
  reader can tell them from the top button;
- the top button, Upload QR code and Continue are at least 44 px tall on phone.

**AC-F4.60** Given any of the above, then no new `data-tour` target is added and no tour or guide
step changes.

---

## 8. Extras

### 8.1 What's new (version 4)

`WHATS_NEW_VERSION` becomes 4. Three notes, in this order, none with "Show me how":

1. **How to pay.** "Add your GCash, Maya, bank account or payment QR in Profile. When a session is
   finished, the SOA lists how to pay everyone who's owed, and members who joined can tap “How to pay”
   on what they owe."
2. **Notifications.** "The bell at the top tells you when someone says they've paid you, when your
   payment is confirmed or declined, when someone joins your session, and when you get a friend
   request."
3. **Friends.** "Open Friends in your account menu to add people you've shared a session with, or
   share your add-me link. Send a finished session straight to a friend from “Share with members”, and
   keep payment details for people who aren't on Hati as saved contacts."

**AC-X1** Given an onboarded account that last saw version 3, then What's new shows these three under
"Latest" and nothing under "Earlier". Given one that last saw version 2, the v3 notes show under
"Earlier" as today.

### 8.2 The "Tracking payments" guide

Two steps are added, both in scene K2, so the guide has 9 steps. Unchanged steps keep their text.

| # | Scene | Target | Title | Text |
|---|---|---|---|---|
| 1 | K1 | `collection-totals` | Who owes what | unchanged |
| 2 | K1 | `collection-unsettled` | Which one is you? | unchanged |
| 3 | K1 | `collection-outstanding` | Money still to collect | unchanged |
| 4 | K2 | `collection-owed` | Record a payment | unchanged |
| 5 | K2 | `collection-owed` | Fix a mistake | unchanged |
| **6** | K2 | **`collection-you-owe`** (new) | **How to pay** | "You owe Dino ₱150.00. Tap How to pay to see the details added for him when the session was finished, and copy his GCash or bank number. A QR can be saved and uploaded in your bank app. It shows only when the person's details were added at Finish." |
| **7** | K2 | **`notifications-bell`** (new) | **Notifications** | "The bell tells you when someone says they've paid you, when your own payment is confirmed or declined, when someone joins your session, and when you get a friend request. Tap one to go straight to it. It stays quiet while you practise." |
| 8 | K2 | `collection-mark-all` | Everyone paid at once? | unchanged |
| 9 | K3 | `collection-done` | All done | unchanged |

**New targets** (one each, never moved or duplicated):
- `collection-you-owe`: on the "You owe" group container of a Collection card (`CollectionCard.tsx`),
  mirroring `collection-owed` on the "Owed to you" group. It is a container, so the rule on repeated
  elements holds.
- `notifications-bell`: on the bell button in the header. It is on screen on every signed-in page,
  including the practice screen, which keeps the real header.

**Scene data** (in memory, never saved): every scene's Beach trip carries a snapshot with details
for its two receivers, so the "How to pay" link is on Ana's line to Dino in K2:
- Ana: GCash, "Ana Cruz", 0900 000 0001.
- Dino: GCash, "Dino Reyes", 0900 000 0002 (preferred); Bank transfer, "Sample Bank", "Dino Reyes",
  0000 1234 5678.

Practice details never include a QR, so nothing in practice could be scanned and paid. Movie night
and Karaoke night carry no snapshot and show no "How to pay", as a session finished before 0.14.0
would.

**AC-X2** Given the guide at step 6, then the "You owe" group on Beach trip is highlighted and its
"How to pay" link opens Dino's practice details.

**AC-X3** Given the guide at step 7, on phone or desktop, then the page scrolls so the header is in
view, the bell is highlighted, and tapping it does nothing (AC-F2.6).

**AC-X4** Given the guide, then nothing it shows or does creates a notification, saves a payment
method or contact, or sends any request about them.

**AC-X5** `steps.test.ts`, `targets.test.ts` and `guides/guides.test.ts` pass with the new steps and
targets.

---

## 9. Business rules

### Payment details (F1)

- **BR-PD1 · Who is listed (owner answer 1; overrides both briefs).** Only receivers: every member
  who is the creditor of at least one Final Settlement line (₱0.01 or more, rounded to the centavo as
  the Final Settlement prints it), whatever their net balance. Members owed on no line are never
  listed, even if they have details. The same rule decides the Finish dialog's rows, the SOA's "How to
  pay" section, the server's `pay_to` filter at Finish, and which "You owe" lines can show "How to
  pay". Receivers are worked out from the settlement lines (`settlementPairs`), never from
  `getNetBalances`.
- **BR-PD2 · Order.** Receivers alphabetically, the order Net Balances and the Final Settlement use;
  within a receiver, methods in saved order, the first being preferred.
- **BR-PD3 · Fixed at Finish.** The snapshot is written only by the finishing save and never changes
  afterwards: not by the receiver changing Profile, not by the organizer editing a contact, not by
  any later save. Every SOA download and every "How to pay" dialog of that session reads the snapshot.
- **BR-PD4 · Old sessions.** A session finished before 0.14.0 has no snapshot. It shows no "How to
  pay" anywhere. Nothing is backfilled.
- **BR-PD5 · Finish is never blocked.** No receiver state, no failed match and no failed "Save for
  next time" can stop or undo a Finish. The server drops entries for non-receivers and invalid
  methods silently.
- **BR-PD6 · The first SOA equals the stored one.** The browser applies the same receiver and
  validation filter before printing the Finish SOA, so the first PDF shows exactly what later
  downloads show.
- **BR-PD7 · Visibility.** A snapshot is visible to whoever can see the session (organizer and
  participants), and to anyone holding its PDF. The invite preview never carries it.
- **BR-PD8 · "How to pay" on a line** shows only on a "You owe" line, only while the line has
  something open, never in History detail, and only when the snapshot has at least one method for
  that line's creditor.

### Matching at Finish (F1, F3, F4)

- **BR-MT1 · Name comparison** ignores case and accents, as `matchMember` does.
- **BR-MT2 · Order of sources.** (1) The organizer's own member gets the organizer's own details.
  (2) Accepted friends. (3) Saved contacts. A source with no methods is skipped, and matching falls
  through to the next.
- **BR-MT3 · Own member.** The organizer's own member is the profile-name match or the member picked
  in "Which one are you?", and follows that pick live (AC-F1.4). Friends and contacts never fill the
  organizer's own member when the organizer has details.
- **BR-MT4 · Strength.** For each friend or contact, its profile name decides first; its nicknames
  count only when the name matches no receiver, and only when exactly one receiver matches.
- **BR-MT5 · Ties.** If, for one receiver, two or more sources at the same level (two friends, or two
  contacts when no friend matches) hit at the same strength, nothing attaches and the row is
  Ambiguous. A name hit beats a nickname hit at the same level.
- **BR-MT6 · Edits** apply to this session's snapshot. "Save for next time" saves: the own row to
  Profile (replacing all methods), a contact row to that same contact, a new row to a contact named as
  the member. A friend's row is never saved anywhere but the snapshot. A row with no methods never
  saves, so it never deletes anything.
- **BR-MT7 · Saving happens after the Finish save succeeds**, separately from it.

### Saved details (F3)

- **BR-SD1 · At most 3 methods** per person (own or contact), each with a distinct id. The first is
  preferred.
- **BR-SD2 · Only the decoded QR text is stored**, never the image. Hati redraws the QR.
- **BR-SD3 · Field rules and messages.** Text is trimmed; account names are kept as typed (banks
  print names in capitals, so no casing change).

  | Field | Rule | Message |
  |---|---|---|
  | Label (QR) | 1 to 30 characters | "Add a label, like GCash or BPI." / "Keep the label to 30 characters." |
  | Bank | 1 to 60 characters | "Add the bank's name." / "Keep the bank's name to 60 characters." |
  | Account name | 1 to 80 characters | "Add the account name." / "Keep the account name to 80 characters." |
  | Account number | 4 to 34 digits after removing spaces and dashes; nothing else allowed | "Enter 4 to 34 digits. Spaces and dashes are fine." |
  | Mobile | a Philippine mobile number, stored as `09XXXXXXXXX` | "Enter a Philippine mobile number, like 0917 123 4567." |
  | Provider | GCash or Maya | (a choice, always set) |
  | QR | a QR Ph (EMV) payment code: printable ASCII, at most 512 characters, starts `000201`, valid tag-length-value structure, ends with tag `63` whose CRC16 matches, and fits the encoder | AC-F3.3 |

- **BR-SD4 · Validation runs twice**, in the browser before saving and again on the server, with the
  same rules.
- **BR-SD5 · Contacts** are private to their owner: no other account can read, match against or
  change them. Names are unique per owner, ignoring case. At most 200 per owner.
- **BR-SD6 · Your own details** reach: you; your accepted friends, for as long as you stay friends
  (live, on the Friends page and at their Finish); and, through a snapshot, sessions where you are a
  receiver and the organizer was you or your friend at the time of Finish. Nobody else. A pending or
  declined request shows a name only. Removing a friend stops their access at once but never changes
  a snapshot already made (BR-FR9).

### Notifications (F2)

- **BR-NT1 · In-app only.** No push, no email, no sound.
- **BR-NT2 · Created with the action.** A notification is written in the same database transaction as
  the action that causes it, so an action that fails leaves no notification, and a notification never
  exists for an action that didn't happen.
- **BR-NT3 · Recipient of a claim** is the creditor's account when the creditor has joined; otherwise
  the organizer (a creditor with no account, or the organizer's own member). One notification per
  recipient per send, however many lines it covered.
- **BR-NT4 · Never to yourself.** The person who acted never gets a notification about it.
- **BR-NT5 · Unread count** rides on the existing 15-second change check; a new notification never
  makes the sessions reload.
- **BR-NT6 · Read state.** Opening the panel marks read everything it shows, up to the newest shown.
  There are two states, unread and read; nothing marks a notification unread again.
- **BR-NT7 · Retention.** Read notifications go after 30 days, all notifications after 90 days, and a
  session's notifications go with the session when it is deleted.
- **BR-NT8 · Content is fixed when made**: member names, amounts and the session title. The person's
  account name is read live (it may have changed); an account that no longer exists shows as "A Hati
  user".
- **BR-NT9 · Privacy.** A notification's text names only what the recipient can already see: members
  of a session they're in, and account names of people who asked to be their friend, are their
  friend, or organized a session sent to them. No account id ever reaches the browser.
- **BR-NT10 · Inert during the tour and guides.** The bell shows no count and doesn't open while the
  first-run tour or a guide runs, so the real list is never marked read or navigated from mid-guide.

### Friends (F4)

- **BR-FR1 · One friendship per pair**, in one of three states: pending, accepted, declined. A
  removed friendship leaves no row (BR-FR9), so the pair starts again from nothing.
- **BR-FR2 · Ways to ask:** a suggestion, or the other person's add-me link. There is no search by
  email or name.
- **BR-FR3 · Suggestions** are accounts the user already sees by name through joined sessions: the
  people who joined sessions the user owns, and the organizers of sessions the user joined. Never
  co-participants. Never anyone already in a friendship row with the user, in any state. Never an
  account without a profile name.
- **BR-FR4 · Crossed requests.** If B asks A while A's request to B is pending, they become friends at
  once, and A is told "accepted".
- **BR-FR5 · The add-me link sends a request; it never makes people friends.** Reset replaces the
  link at once. Resetting removes no friendship and withdraws no request.
- **BR-FR6 · Reopening a declined request** happens only through the decliner's own add-me link, never
  through a suggestion.
- **BR-FR7 · At most 50 pending requests sent** per user. There is no other rate limit.
- **BR-FR8 · Declining is silent.** The requester keeps seeing "Requested".
- **BR-FR9 · Removing a friend (owner answer 2).** Either friend can remove an accepted friendship,
  after a confirmation, from Friends. It is quiet: the other person is never notified. From the
  moment it succeeds, neither sees the other's details or nicknames, neither is a source at the
  other's Finish, and neither can send the other a session. Snapshots already made are untouched.
  Every "Session sent to you" notification between the two (either direction, read or unread) is
  deleted in the same transaction; access to the sessions themselves doesn't change. The friendship
  row is deleted, so the two can become friends again only through a new request, from a suggestion
  or an add-me link, which the other must accept. Removing a pending or declined request isn't
  offered, and there is still no cancel-request.
- **BR-FR10 · Sending a session** is for the organizer of a finished session that isn't fully paid,
  to an accepted friend, as a member nobody has joined as. It holds nothing for the friend: the normal
  join decides, one account per member.
- **BR-FR11 · Practice never befriends.** Nothing in the tour, a guide or a preview creates, answers
  or removes a friendship.
- **BR-FR12 · Reading a pasted or uploaded link in Add friend (owner answer 4).** In this order: a
  `friend=` value after `?` or `&` (any host, trailing punctuation trimmed) is an add-me token; else
  a `join=` value is a session invite and goes to the join flow; else a bare token-shaped value is an
  add-me token; else it isn't a Hati link. The dialog never stores anything and never calls the
  server itself; the add-me flow and the join flow do their own checks. Sending a request from it
  needs a profile name (AC-F4.55).
- **BR-FR13 · A name for every request (owner answer 5).** Sending a friend request, by an add-me
  link, the Add friend dialog or a suggestion, needs a profile name; the server refuses one from an
  account without a name (`no_name`). Answering a request (Accept or Decline, or sending back to
  someone whose request is already waiting, which accepts it) needs no name.

---

## 10. Edge cases

| Case | Expected |
|---|---|
| One-member session, or no purchases | No receivers: no "How to pay" block at Finish, no section on the SOA (AC-F1.2). |
| Many members (10+ receivers) | The Finish dialog scrolls; Finish & Download SOA stays reachable at the bottom on phone and desktop. The SOA section flows across pages (AC-F1.27). |
| A receiver with no details | Row None; left off the SOA; no link on lines to them (AC-F1.10, AC-F1.31). |
| A creditor on a line who is a net payer (owes more overall than they're owed) | A receiver: listed at Finish and on the SOA, and the line to them can have "How to pay" (BR-PD1, AC-F1.1a, AC-F1.28a, AC-F1.31a, AC-F1.36a). |
| A member owed on no line, even with a positive Net Balance | Can't happen: a positive net balance always leaves at least one line owed to them. A member with a zero balance and no lines is never listed. |
| Ambiguous match | "Which one?"; unanswered means not listed (AC-F1.9, AC-F1.11). |
| The organizer left "Which one are you?" blank | No row gets the organizer's own details. Details typed on what is really the organizer's row would save as a contact under that member's name (A9). |
| A friend with no methods | Skipped; the next source fills the row (BR-MT2). |
| Very long names (member, account, contact, bank) | They wrap in rows, dialogs, the bell and the SOA; they never push buttons off screen on a 320 px phone. |
| A QR that is a Hati invite or a website link | "This isn't a payment QR." (AC-F3.3). |
| A light-on-dark QR | The reader can't find it: "Couldn't find a QR code…". |
| A receiver changes details after Finish | Old SOA and line keep the old details; the dialog tells the payer to check (AC-F1.33). |
| A friend request declined, then the link opened again | New request through the link (AC-F4.22); never through a suggestion (BR-FR6). |
| A pending request, opened again from the link | "Request already sent" (requested), nothing new is sent. |
| The link's owner already asked the opener | asked_you state, "Accept" (US-F4.4). |
| A reset add-me link | dead_link state (US-F4.4). |
| Opening your own add-me link | own state. |
| A deleted session in a notification | The notification goes with the session; if it was on screen when tapped, the "isn't in your Collection or History any more" line (AC-F2.15). |
| A removed participant taps an old claim notification | Same as above. |
| A withdrawn claim's notification | Opens the card on its current state (AC-F2.24). |
| A friend sent a session, then the organizer resets the invite link | "This link doesn't work any more" (AC-F4.30). |
| A friend sent a session they already joined as another member | "{friend} has already joined this session." (AC-F4.26). |
| A friend removed | Quiet; details hidden both ways at once; old snapshots unchanged (AC-F4.33 to AC-F4.36). |
| A friend removed while a "Session sent to you" is pending | The notification is deleted; the invite link itself still works; joined members stay joined (AC-F4.37). |
| A friend removed while the other has Friends, Finish or Share open | What's on screen stays until it reloads; a send fails with "Couldn't send…"; a Finish already open may still use details it had loaded (AC-F4.35, A17). |
| Both remove each other at the same moment | The second counts as done (AC-F4.41). |
| A removed pair want to be friends again | New request through a suggestion or the add-me link, accepted as usual (AC-F4.39, AC-F4.40). |
| A removed friend notices | They may see the remover back in People you may know, or missing from Friends; Hati never tells them. |
| A friend's account deleted | Friendship and their requests go with it; requests in the bell say "no longer available". |
| A friend without a profile name | "No name set" on Friends; never a suggestion; left out of Send to a friend (A10); can't match a receiver at Finish except through nicknames. |
| Phone (≤ 640 px) | Bell before the profile icon; panel full width; Friends full screen; Finish rows stack name over details; "How to pay" may wrap under the line's buttons. All phone-only styles inside `@media (max-width: 640px)`. |
| Desktop | Panel drops down under the bell; Friends a large dialog; nothing else in the desktop layout changes. |
| Header scrolled out of view | The bell scrolls with the header; there is no second indicator in 0.14.0 (A8). |
| Practice, tour or What's new preview | Never creates notifications, never saves methods or contacts, never sends friend requests (AC-X4, BR-FR11). The bell is inert (BR-NT10). |
| Offline at Finish | Finish behaves as today; "Save for next time" runs only once the finishing save has succeeded; if the page is closed first, nothing is saved for next time. |
| Two devices | Read state and friend answers sync at the next check (AC-F2.13, AC-F2.21). |
| Add friend: empty or blank paste | Continue disabled; Enter does nothing (AC-F4.46). |
| Add friend: text that isn't a link | "That isn't a Hati add-me link…" (AC-F4.47). |
| Add friend: a QR that can't be read, or a bad or huge picture | The Join dialog's messages (AC-F4.49). |
| Add friend: a QR that isn't a Hati link (payment QR, website) | "That QR code isn't a Hati add-me link." (AC-F4.50). |
| Add friend: your own add-me link | own state, Close only (AC-F4.51). |
| Add friend: a dead or reset add-me link, or a bare invite token | dead_link state (AC-F4.51, A20). |
| Add friend: already friends, or a request already pending either way | friends, requested or asked_you state (AC-F4.51). |
| Add friend: a session invite link | Handed to the join flow; Friends closes (AC-F4.53). |
| Add friend: no profile name | "Set your name in Profile first…" with Open Profile (AC-F4.55). |
| Add friend during the tour or a guide | The button isn't shown (AC-F4.57). |

---

## 11. Scope

**In:** F1, F3, F2 and F4 as above, including **remove friend** (US-F4.7, owner answer 2) and
**receivers as every settlement line's creditor** (BR-PD1, owner answer 1); the v18 QR encoder;
What's new v4; the two new guide steps and their scene data.

**Out (not in 0.14.0):**
- Cancelling a sent request; removing a pending or declined request; blocking; telling someone they
  were removed.
- Searching for people by name or email.
- Push, email, SMS or sound; notification settings; marking a notification unread; deleting one by
  hand.
- Notifications for withdraws, direct payments, Mark all by the organizer, removals of participants,
  stop tracking, declines of friend requests, and removing a friend.
- Removing a friend taking away access to sessions: it never removes a participant or resets a link.
- Editing a finished session's payment details, and backfilling sessions finished before 0.14.0.
- Live details: a receiver's later Profile change never reaches an existing snapshot.
- "Use details from…": picking a friend's or contact's details for a row whose name doesn't match.
- Turning a saved contact into a friend.
- An unread indicator on the collapsed phone nav.
- A practice bell with practice notifications.
- Amounts in the SOA's "How to pay" (the Final Settlement already says who pays whom how much).
- Payment links or deep links into bank or e-wallet apps.
- Live camera scanning in Add friend: it uploads a picture, as Join a session does.
- The reverse hand-off: an add-me link pasted into Collection's "Join a session" still gets "That
  isn't a Hati invite link". A possible follow-up, not asked for.
- stg and prod.

---

## 12. Assumptions (decided here; say if any is wrong)

- **A1** "Save for next time" is one checkbox per added or edited row, not one for the whole dialog,
  because each row saves to a different place.
- **A2** Editing at Finish uses the same method editor as Profile and contacts, opened over the
  Finish dialog.
- **A3** "How to pay" also shows on the organizer's own "You owe" lines ("I paid"), not only on a
  joined member's "I've paid" lines. It's the same information and costs nothing extra.
- **A4** The line dialog has Copy for numbers and Save QR, because a QR on your own phone's screen
  can't be scanned by that phone.
- **A5** The owner's fixed text "This isn't a payment QR" is followed by a second sentence saying what
  to upload instead.
- **A6** Account name is pre-filled from the QR's merchant name when the code carries one, and stays
  editable.
- **A7** Practice details are fictional, contain no QR, and use numbers starting 0900 000 / 0000.
- **A8** No unread dot on the collapsed phone nav in 0.14.0; the bell is seen at the top of a page.
- **A9** The organizer's own details attach only to their resolved or picked member; if the pick is
  left blank, nothing attaches to their row by name.
- **A10** Send to a friend lists only friends with a profile name, since the member preselect needs
  one and the list would otherwise show "No name set".
- **A11** Notification times use a short relative form (AC-F2.12).
- **A12** Accept and Decline need no confirmation; the add-me link's own dialog is the confirmation
  for sending.
- **A13** An add-me link and an invite link in one visit: the invite wins, the add-me link is
  dropped.
- **A14** During the tour and guides the bell is inert (no count, doesn't open), rather than showing a
  practice list (see Out).
- **A15** The SOA's "How to pay" opens with one line: *"Pay each person you owe using their details
  below. The Final Settlement above says who and how much."*
- **A16** Remove friend keeps a confirmation (US-F4.7): undoing it needs the other person to accept a
  new request, which is worth one extra tap to avoid by accident.
- **A17** A Finish dialog that loaded a friend's details before that friend was removed may still
  print them. That shows nothing the organizer couldn't already have copied by hand, the same
  residual risk the architect accepted for a wrong match.
- **A18** Removal deletes "Session sent to you" notifications between the two, read or unread, but
  leaves past friend-request and accepted notifications as history.
- **A19** Add friend copies the Join dialog's wording where it fits: "Upload QR code", "Continue",
  "Reading the QR…" and the picture messages are word for word; the "isn't a Hati … link" messages
  swap "invite" for "add-me".
- **A20** A bare token pasted into Add friend is read as an add-me token. Add-me and invite tokens
  look the same, so a bare invite token ends on "This link doesn't work any more"; full invite links
  are recognised (AC-F4.53).
- **A21** Reached from Add friend, the own and friends states offer Close only, since the user is
  already on Friends.
- **A22** During the tour or a guide the Add friend button is hidden rather than inert, like "?"
  during the tour (BR-TG27): a button that does nothing reads as broken.
- **A23** A pasted or scanned invite link closes Friends and goes straight to the join flow, with no
  "this is a session link" step: the join flow's own first screen already says what it is.
- **A24** When the add-me flow ends, the user lands back on Friends with fresh lists, not back in the
  Add friend dialog.

---

## 13. Delivery tracks

| Track | Owns, from these requirements |
|---|---|
| **Foundation** (`feature-0-14-schema`) | The schema and shared types the rules need: `users.pay_methods`, `users.friend_token`, `expense_sessions.pay_to`, `contacts`, `friendships`, `notifications`; types `PayMethod`, `PayTo`, `Contact`, `Friend`, `NotificationItem`, `Session.payTo?`. No behaviour; no AC is checked here. |
| **A** (`feature-payment-details`) | F1 and F3: US-F1.1 to US-F1.5 (AC-F1.1 to AC-F1.38 with AC-F1.1a, AC-F1.28a, AC-F1.31a and AC-F1.36a; the friend source stubbed until C), the receiver rule from settlement lines in the browser **and in the server's `pay_to` filter** (BR-PD1, owner answer 1), US-F3.1 to US-F3.3 (AC-F3.1 to AC-F3.18; the Saved contacts section is built here and mounted by C), BR-PD*, BR-MT* (own and contact sources), BR-SD*, the v18 encoder, and the `collection-you-owe` target. |
| **B** (`feature-notifications`) | F2: US-F2.1 to US-F2.5 (AC-F2.1 to AC-F2.24), BR-NT*, the claim, confirm, decline and member-joined notifications, the bell and its `notifications-bell` target. The friend-request and session-sent rows render once C adds them. |
| **C** (`feature-friends`) | F4: US-F4.1 to US-F4.8 (AC-F4.1 to AC-F4.66), including remove friend and its deletion of "Session sent to you" notifications (US-F4.7, BR-FR9, owner answer 2) and the Add friend paste-or-upload dialog (US-F4.8, BR-FR12, owner answer 4), BR-FR*, the friend source in matching (AC-F1.5, AC-F1.7, AC-F1.9, AC-F1.16), friend-request, accepted and session-sent notifications (AC-F2.16 to AC-F2.22), mounting Saved contacts, What's new v4 (AC-X1) and the guide (AC-X2 to AC-X5). C merges A and B before it finishes. |

No owner answer needs a schema change (Add friend is browser-only and reuses the existing
`preview` and `request` actions), so Foundation is unchanged: the receiver rule is code in
Track A, and remove friend deletes the `friendships` row and the matching `notifications` rows that
Foundation already creates.

---

## 13a. Notes for the tech lead

- **N1 · add-me preview outcome `asked_you`.** The architect's `preview` returns `open` when the
  link's owner had already asked the opener, and "Send friend request" then accepts. These
  requirements ask for `asked_you` as a sixth outcome so the dialog can say "Accept" (US-F4.4). It is
  an extra value in an existing response, not a new route.
- **N2 · Saving back to a matched contact.** The architect's "upsert a contact by name" would create
  a second contact when the row was matched through a nickname. Save to the matched contact's id
  (AC-F1.18); upsert by name only for a new row (AC-F1.19).
- **N3 · Claim text needs to know whose line it is.** To choose between "paid you" and "paid
  {creditor}" (section 6.3), the claim notification's data needs a flag for "the recipient is the
  creditor".
- **N4 · A notification for a session the user can't see** keeps the panel open with a message
  (AC-F2.15), rather than the silent "card isn't there" landing used for addresses.
- **N5 · Receivers come from settlement lines (owner answer 1; overrides architect 5.2 step 5 and
  5.3).** The Finish dialog, the browser's pre-print filter (BR-PD6) and the server's `pay_to` filter
  must all use the creditors of `settlementPairs` over the stored records, not `getNetBalances`. A
  member owed on any line is kept, whatever their net balance (AC-F1.36a).
- **N6 · Remove friend (owner answer 2; not in the architect's API table).** Suggested shape: a
  fourth `POST /api/friends` action, `{ action: 'remove', id }`, inside `friends.ts` (the function
  budget rule: no new file). It deletes the accepted `friendships` row and, in the same transaction,
  the `session_invite` notifications whose recipient and actor are the two people (either way
  round). It creates no notification. Idempotent: an id that is already gone, but was the caller's,
  answers success (AC-F4.41); an id with no relation to the caller is a 404; a pending or declined
  row is a 409 `not_friends`. Deleting the row is what lets suggestions (BR-FR3) and the add-me link
  treat the pair as new.
- **N7 · Add friend (owner answer 4).** No API change: the dialog only parses text and pictures and
  hands a token to the existing add-me flow (`AddMeFlow`) or a raw invite to the existing join flow,
  as `JoinSessionDialog` hands one to `JoinFlow`. A `friendTokenFrom(text)` beside `inviteTokenFrom`
  (same trimming, `friend=` instead of `join=`) and a message set beside `JOIN_INPUT_MESSAGES` cover
  it. The join flow's own refusal of a bare token stays unchanged. No `data-tour` target is added
  (AC-F4.60).

---

## 14. Owner answers (2026-12-07)

Both questions the analyst raised were answered by the owner on 2026-12-07, and the owner added
three decisions the same day: masking (item 3), the Add friend button (item 4), and a profile name
for every friend request (item 5, which answers the question item 4 raised). No questions remain
open.

1. **Who is a receiver.** *Asked:* should "How to pay" list everyone owed on a Final Settlement line,
   rather than only people with a positive net balance? Hati's settlement cancels mutual debts but
   doesn't simplify chains. In the example, Ben pays ₱200 for Ana and Ben, and Carla pays ₱600 for
   Ben and Carla, so Ana pays Ben ₱100 and Ben pays Carla ₱300, while Ben's net balance is −₱200.
   *Answer:* **yes.** A receiver is anyone owed money on at least one Final Settlement line. This
   applies to the Finish dialog's receiver list, the SOA's "How to pay" section, the `pay_to`
   snapshot filter on the server, and the Collection "How to pay" link. Every settlement line's
   creditor can carry details.
   **This overrides the intake brief and the architect's brief** ("receivers only, net balance
   above 0"; architect 5.2 step 5 and 5.3). The tech lead must update the server's `pay_to` filter
   (N5).
   *Worked in:* section 3 (Terms), AC-F1.1, AC-F1.1a, AC-F1.2, AC-F1.28a, AC-F1.31a, AC-F1.36,
   AC-F1.36a, BR-PD1, BR-PD2, section 10, section 11, section 13 (Track A), N5.
2. **Stopping a friend seeing your details.** *Asked:* is it acceptable in 0.14.0 that the only way
   is to delete your details from Profile? *Answer:* **no: remove friend is in 0.14.0, in Track
   C.** It is a quiet "Remove friend" on Friends, and the other person is not notified. Details stop
   being visible both ways at once. Past `pay_to` snapshots on finished sessions are unaffected. The
   two can become friends again later through a suggestion or the add-me link. This also overrides
   both briefs, which had remove-friend out of scope.
   *Worked in:* US-F4.7 (AC-F4.31 to AC-F4.43, with a confirmation, A16), AC-F4.6, the Friends page
   layout (US-F4.1), AC-F2.23, BR-SD6, BR-FR1, BR-FR9, BR-FR11, section 10, section 11, section 12
   (A16 to A18), section 13 (Track C), N6.
3. **Masking payment numbers in lists (owner decision, 2026-12-07).** Numbers are masked where
   payment details are listed for looking over, and shown in full where someone is about to pay.
   - **Masked:** the Friends page (Friends on Hati and Saved contacts, including the contact
     editor's list of methods) and the user's own list of methods in Profile.
   - **Unchanged, in full:** the "How to pay" dialog on a Collection line, the SOA, the method
     editor's fields, and the Finish dialog (not a list for looking over: it is where the organizer
     checks what the SOA will print).
   - **Display only.** Masking hides numbers on screen; it is not access control. Who may receive
     whose details is decided by the server (BR-SD6, BR-FR9), and that doesn't change: a friend's
     full numbers still reach their friend's browser, as before.

   **AC-M1** Given a bank account number in a masked list, then it shows only its last 4 digits, the
   rest as dots, keeping the groups of four: `1234 5678 9012` shows as `•••• •••• 9012`.

   **AC-M2** Given a mobile number in a masked list, then it shows its first 4 digits and its last
   4, the middle as dots: `0917 123 4567` shows as `0917 ••• 4567`.

   **AC-M3** Given a masked list, then the account name, the bank and the provider (GCash, Maya) show
   in full, and a QR method shows its label with its QR image hidden behind a "Show QR" button.

   **AC-M4** Given masked numbers, then a "Show" button reveals them in full: one per friend and per
   saved contact on the Friends page, and one per method in Profile and in the contact editor.
   Pressed again ("Hide"), it masks them again. A "Show QR" button does the same for each QR image.

   **AC-M5** Given numbers or a QR shown, when the dialog closes and opens again, then everything is
   masked again. Nothing about it is remembered.

   **AC-M6** Given Edit on a method in Profile or the contact editor, then the method editor's fields
   show the full values.

   **AC-M7** Given the "How to pay" dialog on a Collection line, or any SOA, then numbers and QR codes
   show in full, as before (AC-F1.23 to AC-F1.25, AC-F1.33).

   **AC-M8** Given each Show and Show QR button, then it has an `aria-label` naming whose number it
   shows (for example "Show Ben's numbers", "Show the GCash number", "Show the BPI QR") and
   `aria-pressed` saying whether it is showing; on a phone (≤ 640 px) it is at least 44 px tall.

   *Worked in:* AC-F3.8, AC-F3.13, the Friends page layout (US-F4.1). Specs: Track A
   (`payment-details.md`: the mask helpers, Profile, the contact editor and Saved contacts) and
   Track C (`friends.md`: Friends on Hati).

4. **Addition: "Add friend" by pasting a link or uploading a QR (owner, 2026-12-07, after trying
   the build).** Track C.
   - *Placement:* a primary "Add friend" button at the top of the Friends page, above Friends on
     Hati, always shown. It opens a dialog with "Paste link" and "Upload QR".
   - *Pattern:* Collection's "Join a session" dialog (`JoinSessionDialog.tsx`, `readQrImage.ts`). A
     valid add-me link or token goes into the same add-me flow as opening the link (US-F4.4), with
     the same states and "Send friend request".
   - *Wrong link:* a session invite link, pasted or uploaded, is recognised and handed to the normal
     join flow.

   *Worked in:* US-F4.8 (AC-F4.44 to AC-F4.60), the Friends page layout and AC-F4.3 (US-F4.1),
   BR-FR12, section 10, section 11, section 12 (A19 to A24), section 13 (Track C), N7. No onboarding
   change: no new `data-tour` target and no guide step; the button is hidden while the tour or a
   guide runs.

5. **A profile name for every friend request (owner decision, 2026-12-07; answers the question item
   4 raised).** *Asked:* should an account with no profile name be able to send a friend request at
   all? *Answer:* **no.** Every request needs a name, however it is sent: an add-me link, the Add
   friend dialog, or a suggestion. The client shows the "Set your name in Profile first" step with
   Open Profile, and the server refuses a request from an account with no name. Answering a request
   needs no name. Because a request can no longer be sent without a name, "A Hati user wants to be
   friends on Hati" no longer comes from a nameless sender; it remains only for a request whose
   sender has since removed their name or deleted their account (BR-NT8).

   **AC-F4.61** Given the user has no profile name, when an opened add-me link's check comes to
   `open` (US-F4.4), then instead of "Add {name} as a friend?" the dialog shows the title *"Set your
   name first"*, the message *"Set your name in Profile first, so people can see who's asking to be
   friends."*, and Cancel and **Open Profile**. Open Profile closes the dialog and opens Profile;
   Cancel closes it. No request is sent.

   **AC-F4.62** Given the user has no profile name, when an opened add-me link's check comes to
   `asked_you`, `requested`, `friends`, `own` or `dead_link`, then that state shows as in US-F4.4,
   and **Accept** on `asked_you` works: answering a request needs no name.

   **AC-F4.63** Given the user has no profile name and People you may know has suggestions, then
   the part shows *"Set your name in Profile first, so people can see who's asking to be friends."*
   with **Open Profile** above the names, and no "Add friend" button on any suggestion. Open Profile
   closes Friends and opens Profile. Once a name is saved, the buttons are back the next time
   Friends opens.

   **AC-F4.64** Given the Add friend dialog (AC-F4.55), then the same rule holds there, as written.

   **AC-F4.65** [API] Given an account with no profile name (none, or only spaces), when it sends a
   request that would create a new request or reopen a declined one, then the server answers 409
   with code `no_name`, stores nothing and notifies no one. A request that answers one already
   waiting from the other person still accepts it, and a repeat of the user's own waiting request
   still answers as before. Accept and Decline never check the name.

   **AC-F4.66** Given the server refuses with `no_name` anyway (the name was removed on another
   device after the page loaded), then the user sees the same "Set your name first" step: in the
   add-me dialog as in AC-F4.61, and under the suggestion as its message, with Open Profile.

   *Worked in:* AC-F4.55, BR-FR13, section 13 (Track C). Spec: `friends.md` section 14.
