# Requirements: browser Back/Forward and addressable screens

Date: 2026-12-02. Author: business-analyst. Status: draft for the owner, before the tech-lead spec.

Source: the architect's brief, `architect-brief-browser-history.md` (2026-12-02). Everything under its
"Owner intake decisions" (D1 to D3) and "Owner answers" (Q1 to Q7) is treated as settled. The
architect's Option A (hand-rolled, no router, no new dependency) is treated as the chosen approach.
Nothing in these requirements argues against it.

Trace tags used below:
- **D1, D2, D3**: owner intake decisions 1 to 3.
- **OA-Q1 … OA-Q7**: the owner's answers to the architect's questions.
- **AB-x**: a section of the architect's recommended design (AB-a to AB-j) or a risk (AB-R1 to AB-R8).
- **Code**: existing behaviour confirmed in the code, kept as it is.
- **BA**: a rule this document derives where the brief is silent, from existing behaviour. Each one
  says why. None of them needs an answer unless the owner disagrees.

---

## 1. Problem

Hati keeps the screen only in React state (`src/App.tsx`, `screen`), and never adds a browser history
entry. The address is always `/`. So the browser's Back button leaves Hati altogether (for example from
an open session straight back to Google), Forward does nothing useful, a refresh always lands on Home,
and there's no way to open or share a link to a particular screen. This affects everyone who uses Hati,
on phone (the Android back gesture, iOS edge swipe) as much as desktop.

## 2. Outcome

When this is done, a tester can check that:
1. Every screen and tab change the user makes is one Back step, and Forward retraces it (D1).
2. The address bar shows a clean path for the screen on view (D2), and opening that address in a new tab,
   after a refresh or from a shared link opens the same screen for an account allowed to see it.
3. Back never leaves Hati while there's a Hati screen behind the current one.
4. Back and Forward never show a finished session as editable, never lose unsaved Expenses work without
   asking (D3), and never show another account's data.
5. Nothing about the money, the calculations or the stored data changes.

---

## 3. Screens and their addresses

| Screen | Address | Notes |
|---|---|---|
| Home | `/` | |
| Collection, no card open | `/collection` | |
| Collection, one card open | `/collection/<id>` | One card open at a time (Code). |
| History list | `/history` | |
| History detail | `/history/<id>` | Where its in-app back button goes (History or Collection) is kept in the browser's entry, not the address (AB-b). |
| A draft session, on a tab | `/session/<id>/expenses`, `/session/<id>/breakdown`, `/session/<id>/summary` | |

Never in the address (AB-a, scope): dialogs, guide practice screens, practice ids (`practice_…`), how a
screen was arrived at (`arrival`), the "nothing to do" notice, the dev-only "Already settled?" preview.

---

## 4. Business rules

### Back steps (what adds an entry)
- **BR-BH1.** Each of these, done by the user with a click or tap, adds exactly one Back step (D1, AB-c):
  choosing a top tab (Home, Collection, History); opening a session (a Home card, or creating a new
  session); choosing a session tab (Expenses, Breakdown, Summary), including Breakdown's "Edit item"
  (to Expenses) and the return to Breakdown when that edit is saved or cancelled; opening History detail
  (from History, "View details" on a card, "Open in History"); opening a Collection card; closing a
  Collection card (OA-Q1); "Open in Collection"; landing on Collection after joining; the in-app back
  buttons ("← Back to Home", "← History", "← Collection"); the buttons on the "Session not found"
  screens; leaving a History detail after deleting the session or stopping tracking it.
- **BR-BH2.** Choosing the tab or card state that is already on screen adds no Back step. Choosing the
  Collection tab while a card is open is a change (the card closes) and adds one (BA: matches today,
  where it closes the card; a duplicate entry would make a Back that appears to do nothing).
- **BR-BH3.** The in-app back buttons move forward in the browser's history like any other navigation;
  they don't act as the browser's Back (AB-c). After "← History" on a detail page, browser Back returns
  to that detail page.
- **BR-BH4.** These change the screen without adding a Back step; the current entry is replaced
  instead (AB-c, OA-Q2/Q3/Q6):
  - Finishing a session: Collection (with the card open) replaces the Summary entry.
  - An arrival on a card that is already settled, which goes on to History detail.
  - A new session whose create failed and is taken off the screen: Home replaces it.
  - Correcting an address on load (BR-BH13 to BR-BH18).
- **BR-BH5.** Nothing other than a user's click or tap adds an entry. Programmatic moves (a landing
  scroll, an auto-opened card, the tour's own steps, a guide's practice scenes) add none (AB-c, AB-R4).

### Moving with Back and Forward
- **BR-BH6.** Back and Forward show the screen the entry recorded, as it is now: current data, scrolled
  to the top (OA-Q7). A `/collection/<id>` entry opens that card and scrolls to it (AB-d6).
- **BR-BH7.** Back and Forward never count as opening a session: Home's order doesn't change (AB-e,
  Code: only a Home card tap records an open).
- **BR-BH8.** An entry for a session that is now finished (`/session/<id>/…`), or for any id that's no
  longer in this account's list (deleted, left, removed elsewhere), is skipped silently in the
  direction of travel, as many times as needed (OA-Q2/Q3/Q6). If there's nothing left to skip to inside
  Hati, the entry is handled as a fresh load of its address (BR-BH13 onwards).
- **BR-BH9.** A `/collection/<id>` entry whose session has since become settled (so it's no longer a
  card on Collection) shows Collection with no card open, and the address is corrected to `/collection`
  without adding an entry. It does not go on to History detail (BA: matches today's in-app "← Collection"
  from a settled card, which shows Collection without redirecting so the reader can't bounce
  between the two screens).
- **BR-BH10.** A finished session is never shown as editable, whatever way it's reached (OA-Q2/Q3/Q6).

### Unsaved Expenses work (D3)
- **BR-BH11.** "Unsaved Expenses work" means what it means today: one or more staged items, or a saved
  item being edited (Code: `leaveMessage`). With it present, Back or Forward to a different screen
  first asks "Leave without saving?" with the same message, "Stay" and "Discard and leave" as the
  in-app prompt (D3, AB-d4).
  - Stay: the user stays on Expenses with the work intact, and the address shows Expenses again.
  - Discard and leave: the work is dropped as the in-app prompt drops it today, and the user goes where
    Back or Forward was heading. The Forward stack is kept.
  - This applies to a jump of several entries at once (Back's long-press menu) the same way.
- **BR-BH12.** While any "Leave without saving?" is open, further Back or Forward presses are undone and
  ignored; the one prompt stays, with its first destination (BA: AB-R1 race; two stacked prompts would
  be confusing).

### Loading an address (refresh, new tab, shared link)
- **BR-BH13.** A refresh, a new tab or a link opens the screen its address names, once the account's
  sessions have loaded, and never shows "Session not found" before they have (AB-f).
- **BR-BH14.** Only ids in this account's own list (sessions it owns or joined) are ever shown. A link
  grants nothing. An id that doesn't exist and one that belongs to another account look the same:
  "Session not found" (AB-j).
- **BR-BH15.** Status fix-ups on load, each replacing the address rather than adding an entry
  (OA-Q2/Q3/Q6):
  - `/session/<id>/…` for a finished session → `/collection/<id>`, opened as if by "Open in
    Collection". If the card is already settled, it goes on to `/history/<id>` with no notice.
  - `/history/<id>` for a draft → `/session/<id>/expenses`.
  - `/collection/<id>` for a draft → `/session/<id>/expenses` (BA: same reason as the History rule; a
    draft has no card).
  - `/collection/<id>` for a settled session → `/history/<id>`, no notice (BA: the owner's rule for
    settled arrivals; there's no card to open).
- **BR-BH16.** Unknown ids on load (AB-f, Code): `/session/<id>/…` and `/history/<id>` show the existing
  "Session not found" screens. `/collection/<id>`: see open question Q4.
- **BR-BH17.** Canonical addresses (AB-a). Each is corrected by replacing, without adding an entry:
  a trailing slash (`/history/` → `/history`); a session with no tab or an unknown tab
  (`/session/<id>`, `/session/<id>/foo` → `/session/<id>/expenses`). Any other address under
  `/collection`, `/history` or `/session` that can't be read as a screen (including a `practice_` id, a
  bare `/session`, or extra path segments) opens Home at `/`.
- **BR-BH18.** Every session in an account today must be reachable by its address. The check on an id's
  shape may reject only what can never be in an account's list (empty, `practice_…`, characters that
  aren't allowed in an id); an id that's in the account's own list is always accepted (BA: the server
  accepts any non-empty id string, and older sessions may not all share today's `session_` + 12-character
  shape; the tech lead should confirm without querying real data, or ask the owner first).
- **BR-BH19.** A refresh keeps where History detail's in-app back button goes. A new tab or shared link
  to `/history/<id>` shows "← History" (AB-b).
- **BR-BH20.** Other query parameters in the address survive the first load; Clerk's leftover `#…` is
  dropped (AB-c).

### Onboarding (OA-Q5)
- **BR-BH21.** Starting the first-run tour ("Take the tour", or Tutorials → App overview) or a guide adds
  exactly one Back step. Back during either ends it exactly as Skip does. However the tour or guide
  ends, that step is used up: Back afterwards goes to the screen before it started.
- **BR-BH22.** The tour's and guides' own screen changes add no Back steps, and their practice screens
  never appear in the address (AB-c).
- **BR-BH23.** Every way the first-run tour ends leaves the user on Home at `/` (Code: it ends on Home).
  A guide that ends by Skip, Done, Escape or Back returns to the screen it started from, with focus on
  "Need help?" if it was started there (Code). A guide that ends with "Back to Home" leaves the user on
  Home at `/`, and Back from there goes to the guide's starting screen.
- **BR-BH24.** Forward never restarts a tour or guide.

### Invites and accounts
- **BR-BH25.** A `?join=` invite link works from any path. The invite is taken out of the address as
  today, the join flow runs on the screen the path names, and its Collection landing adds one Back step,
  so Back returns to that screen (AB-e, Code).
- **BR-BH26.** A signed-out visitor to any valid path sees the sign-in screen at that path, which reveals
  nothing about the session. After signing in or signing up (email and password, email code, Google),
  they land on that path (AB-i).
- **BR-BH27.** Signing out lands on `/` (Code: `afterSignOutUrl="/"`).

### Addresses Hati doesn't own
- **BR-BH28.** Only `/`, and paths under `/collection`, `/history` and `/session`, are served the app.
  Any other path (for example `/foo`) gets Vercel's own 404 page; unknown `/api/…` paths stay real
  404s (OA-Q4, AB-h).

### Money and data
- **BR-BH29.** This feature changes no calculation, rounding, stored field or API. Opening, closing or
  moving between screens by Back or Forward writes nothing to the server.

---

## 5. User stories and acceptance criteria

Unless a criterion says otherwise, "Back" and "Forward" mean the browser's buttons, the keyboard
shortcuts (Alt+← / Alt+→, Cmd+[ / Cmd+]), Android's back gesture or button, and iOS Safari's edge swipe.
Each criterion holds at phone width (≤ 640 px) and desktop unless it names one.

### US-BH1. Back and Forward between the top tabs (D1, BR-BH1, BR-BH2, BR-BH6)
As a group member using Hati, I want Back and Forward to move between Home, Collection and History, so
that the browser buttons work as they do on any other site.

- **AC-BH1.1** Given I opened Hati at `/` and chose Collection, then History, when I press Back, then I
  see Collection and the address is `/collection`; when I press Back again, I see Home at `/`.
- **AC-BH1.2** Given I've gone back from History to Home as in AC-BH1.1, when I press Forward twice,
  then I see Collection, then History at `/history`.
- **AC-BH1.3** Given I'm on Collection, when I tap the Collection tab again, then no Back step is added:
  one Back takes me to the screen before Collection.
- **AC-BH1.4** Given I came to Hati from another site and I'm on the first Hati screen, when I press
  Back, then the browser leaves Hati, as it does today.
- **AC-BH1.5** Given I scrolled down on History and moved to Home, when I press Back, then History shows
  at the top of the page.
- **AC-BH1.6** Given the phone "+" menu is open, when I press Back, then the menu closes along with the
  screen change.

### US-BH2. Back and Forward through a session (D1, BR-BH1, BR-BH7, BR-BH11)
As the person logging a trip's expenses, I want Back to retrace the session's tabs and then return to
where I opened the session from, so that I don't lose my place.

- **AC-BH2.1** Given I'm on Home and open a draft session, then the address is
  `/session/<id>/expenses`; when I choose Breakdown then Summary, the address becomes
  `/session/<id>/breakdown`, then `/session/<id>/summary`.
- **AC-BH2.2** Given AC-BH2.1, when I press Back three times, then I see Breakdown, Expenses, then Home.
- **AC-BH2.3** Given I created a new session from "+ New Session", when I press Back, then I see the
  screen I created it from.
- **AC-BH2.4** Given Home lists sessions A then B and I opened B by tapping its card, went back to Home
  with Back, then pressed Forward into B again, then B moved to the top of Home only once (from the tap),
  not again from Forward.
- **AC-BH2.5** Given I'm on Breakdown and choose "Edit item" then confirm, then the address is
  `/session/<id>/expenses`; when I save or cancel the edit, I'm on Breakdown and Back returns to
  Expenses with no edit in progress.
- **AC-BH2.6** Given I'm in a session and press "← Back to Home", when I then press Back, then I'm on the
  session tab I left from.
- **AC-BH2.7** Given a new session's create fails and it's taken off the screen, then I see Home at `/`,
  and Back doesn't return to the failed session.

### US-BH3. History detail (D1, BR-BH1, BR-BH3, BR-BH19)
As someone looking back at a finished trip, I want Back to take me out of a session's detail to where I
came from, so that browsing History is quick.

- **AC-BH3.1** Given I'm on History and open a session, then the address is `/history/<id>`; when I
  press Back, then I see History at `/history`.
- **AC-BH3.2** Given I have a card open on Collection and choose "View details", then the address is
  `/history/<id>` and the in-app button reads "← Collection"; when I press Back, then I see Collection
  with that card open, at `/collection/<id>`.
- **AC-BH3.3** Given I'm on a detail page and press "← History", when I press Back, then I'm on the
  detail page again.
- **AC-BH3.4** Given I reached a detail page from Collection and refresh, then the in-app button still
  reads "← Collection".
- **AC-BH3.5** Given I open `/history/<id>` in a new tab, then the in-app button reads "← History".
- **AC-BH3.6** Given I delete the session from its detail page, or stop tracking a joined one, when I
  press Back, then the deleted detail page is skipped and I see the screen before it.

### US-BH4. Opening and closing a Collection card (D1, OA-Q1, BR-BH1, BR-BH6)
As the organizer collecting payments, I want opening and closing a card to be Back steps, so that Back
undoes what I just did on the page.

- **AC-BH4.1** Given I'm on Collection at `/collection` and open card A, then the address is
  `/collection/<A>`; when I press Back, then card A closes and the address is `/collection`.
- **AC-BH4.2** Given card A is open and I close it, then the address is `/collection`; when I press
  Back, then card A opens again and the page scrolls to it.
- **AC-BH4.3** Given card A is open and I open card B (which closes A), when I press Back, then card A
  is open and B is closed.
- **AC-BH4.4** Given a payment I typed into card A's form was refused by the server, when Back closes A
  and Forward reopens it, then the refused amount and its message are still in the form.
- **AC-BH4.5** Given card A is open, when I tap the Collection tab, then the card closes and Back
  reopens it (BR-BH2).
- **AC-BH4.6** Given I'm on History detail and choose "Open in Collection", then I see that card open
  at `/collection/<id>`, and Back returns to the detail page.

### US-BH5. The address matches the screen (D2)
As a user, I want the address bar to name the screen I'm on, so that I can bookmark it or send it.

- **AC-BH5.1** Given any screen in the table in section 3, then the address is exactly the path in that
  table, lowercase, with no trailing slash, no query and no `#`.
- **AC-BH5.2** Given a dialog is open (Profile, Tutorials, What's new, New Session, Join, Finish, a
  payment, a confirm), then the address is that of the screen behind it.
- **AC-BH5.3** Given a guide's practice is on screen, then the address is the one the guide started
  from, and never contains `practice_`.
- **AC-BH5.4** Given the first-run tour is running, then the address stays `/` while the tour moves
  between screens.

### US-BH6. Refresh, a new tab or a shared link reopens the screen (D2, BR-BH13, BR-BH14)
As a user, I want a refresh or a link to open the screen I was on, so that I can pick up where I left
off or send someone straight to it.

- **AC-BH6.1** Given I'm on any screen in section 3 and refresh, then after "Loading your sessions…" I
  see the same screen at the same address.
- **AC-BH6.2** Given I copy the address of a draft session's Breakdown and open it in a new tab, then I
  see that session's Breakdown.
- **AC-BH6.3** Given I copy `/collection/<id>` and open it in a new tab, then I see Collection with that
  card open, scrolled to it.
- **AC-BH6.4** Given I'm signed in as account B and open a `/session/…`, `/history/…` or
  `/collection/…` link for a session of account A that B didn't join, then I see the same result as for
  an id that doesn't exist, and nothing of A's session (no name, members or amounts) appears.
- **AC-BH6.5** Given I refresh during "Loading your sessions…" on a deep address, then "Session not
  found" never flashes before the sessions arrive.
- **AC-BH6.6** Given a refresh on Expenses with staged items, then the browser's own "Leave site?"
  warning appears, as it does today; staged items aren't restored after reload (unchanged).

### US-BH7. Deep links to sessions that changed (OA-Q2/Q3/Q6, BR-BH15 to BR-BH18)
As a user opening an old link, I want to land on the right place for the session as it is now, so that
I never edit a finished session or see a dead end without a way out.

- **AC-BH7.1** Given a link `/session/<id>/summary` for a session that has since been finished and isn't
  settled, when I open it, then I see Collection with its card open, the address is `/collection/<id>`,
  and Back doesn't return to the session.
- **AC-BH7.2** Given the same for a finished session that is settled, then I see its History detail at
  `/history/<id>` with no "nothing to do" notice.
- **AC-BH7.3** Given a link `/history/<id>` for a draft session, then I see that session's Expenses at
  `/session/<id>/expenses`.
- **AC-BH7.4** Given a link `/collection/<id>` for a draft session, then I see its Expenses at
  `/session/<id>/expenses`.
- **AC-BH7.5** Given a link `/collection/<id>` for a settled session, then I see its History detail at
  `/history/<id>` with no notice.
- **AC-BH7.6** Given a link `/session/<id>/expenses` or `/history/<id>` for an id that doesn't exist or
  was deleted, then I see "Session not found" with its button, and the button's destination is a new
  Back step.
- **AC-BH7.7** Given `/session/<id>`, `/session/<id>/` or `/session/<id>/foo` for a draft, then I see
  its Expenses and the address becomes `/session/<id>/expenses`; Back doesn't land on the uncorrected
  address.
- **AC-BH7.8** Given `/history/` then the address becomes `/history`; given `/session` or
  `/collection/<id>/extra`, then I see Home at `/`.
- **AC-BH7.9** Given any session in my account, however old, when I open its address, then it opens
  (BR-BH18).
- **AC-BH7.10** In each fix-up above, a single Back from the corrected screen leaves the corrected
  screen; it never returns to the uncorrected address.

### US-BH8. Finishing a session, and entries that went stale (OA-Q2/Q3/Q6, BR-BH4, BR-BH8, BR-BH9)
As the organizer, I want Back after finishing to take me to where I was before the session, so that I
can never step back into a session that's now closed.

- **AC-BH8.1** Given I opened a draft from Home, moved Expenses → Breakdown → Summary and finished it,
  then I see Collection with its card open at `/collection/<id>`; when I press Back once, then I see
  Home.
- **AC-BH8.2** Given AC-BH8.1, when I press Forward from Home, then I see Collection with the card open,
  never one of the session's tabs.
- **AC-BH8.3** Given finishing lands on a card that is already settled, then I see its History detail
  with the "nothing to do" notice; when I refresh, the notice doesn't come back.
- **AC-BH8.4** Given I visited session X's tabs, then deleted X from Home, when I press Back past Home,
  then X's entries are skipped without a message and I see the screen before them.
- **AC-BH8.5** Given X was finished on another device while my Back history holds X's tabs, when I
  press Back onto them, then they're skipped; X never shows as editable.
- **AC-BH8.6** Given card A was open, I went to its detail and marked it settled there, when I press
  Back, then I see Collection with no card open at `/collection`, and Back doesn't bounce me to the
  detail page again (BR-BH9).
- **AC-BH8.7** Given every Hati entry behind me is stale, when I press Back from the first one, then the
  stale entry is handled as a fresh load (BR-BH15), and I don't leave Hati.

### US-BH9. Unsaved Expenses work on Back and Forward (D3, BR-BH11, BR-BH12)
As the person logging expenses, I want Back and Forward to ask before throwing away staged items or an
unfinished edit, so that a stray swipe doesn't lose my work.

- **AC-BH9.1** Given I'm on Expenses with 2 staged items, when I press Back, then "Leave without
  saving?" opens saying "You have 2 staged items that aren't saved." with "Stay" and "Discard and
  leave", and the screen behind it is still Expenses.
- **AC-BH9.2** Given AC-BH9.1, when I choose Stay, then I'm on Expenses with both staged items and the
  address is `/session/<id>/expenses`.
- **AC-BH9.3** Given AC-BH9.1, when I choose "Discard and leave", then I'm on the screen Back was heading
  to, and Forward then takes me to Expenses with nothing staged.
- **AC-BH9.4** Given I'm editing a saved item that came from Breakdown's Edit, when I press Back, then
  the prompt says "Your changes to <item> aren't saved."; Discard goes to Breakdown with the item
  unchanged.
- **AC-BH9.5** Given I went Back from Breakdown to Expenses and then staged an item, when I press
  Forward, then the same prompt opens; Stay keeps me on Expenses with the item, and Discard takes me to
  Breakdown.
- **AC-BH9.6** Given unsaved work, when I jump several entries back with Back's long-press menu, then
  the prompt opens; Discard takes me to the entry I picked.
- **AC-BH9.7** Given the prompt is open, when I press Back again, then nothing changes: one prompt, the
  original destination (BR-BH12).
- **AC-BH9.8** Given the in-app "Leave without saving?" (from a tab or "← Back to Home") is open, when
  I press Back, then that prompt stays and no second prompt opens.
- **AC-BH9.9** Given nothing is staged and no edit is open, when I press Back from Expenses, then no
  prompt opens.
- **AC-BH9.10** Given I'm on Expenses with staged items and Back would leave Hati entirely, then the
  browser's own "Leave site?" warning appears, as today.

### US-BH10. The first-run tour and tutorial guides on Back (OA-Q5, BR-BH21 to BR-BH24)
As a new user, I want Back during the tour or a guide to get me out of it, so that the browser button
behaves like "Skip".

- **AC-BH10.1** Given I chose "Take the tour" and the tour is on any step, when I press Back, then the
  tour ends as Skip does and I'm on Home at `/`; no "You're all set!" opens, and a session the tour made
  is cleared up if untouched, as Skip does.
- **AC-BH10.2** Given the tour ended by Skip, by finishing, or by Back, when I press Back once more,
  then I see the screen I was on before choosing "Take the tour" (or leave Hati if there was none).
- **AC-BH10.3** Given the tour ended by Back, when I press Forward, then the tour doesn't restart.
- **AC-BH10.4** Given I started the Expenses guide from "Need help?" on a session's Expenses tab, when I
  press Back on any scene, then the guide ends as Skip does, I'm on that Expenses tab and focus is on
  "Need help?".
- **AC-BH10.5** Given a guide ended by Skip, Done or Escape, when I press Back, then I see the screen
  before the guide's starting screen (the guide's own step is used up).
- **AC-BH10.6** Given a guide ended with "Back to Home", then I'm on Home at `/`; when I press Back, I'm
  on the guide's starting screen.
- **AC-BH10.7** Given I restart a guide from inside a guide, when I press Back once, then the guide ends
  and I'm on the original starting screen.
- **AC-BH10.8** Given the welcome dialog opens on a deep address (for example after joining), when I
  choose "Take the tour", then the tour starts on Home.
- **AC-BH10.9** Given any tour step or guide scene, then the step's target is on the screen I'm on
  (unchanged onboarding rule); the address never names a practice screen.

### US-BH11. Invites from any path (BR-BH25)
As someone invited to a session, I want the invite link to work wherever Hati is opened, so that joining
is never blocked by where I was.

- **AC-BH11.1** Given I'm signed in and open `/history?join=<token>` (or any valid path with `?join=`),
  then `?join=` disappears from the address, the join flow opens over History, and after joining I land
  on Collection with the card open at `/collection/<id>`.
- **AC-BH11.2** Given AC-BH11.1, when I press Back, then I see History at `/history`.
- **AC-BH11.3** Given the joined session's card is already settled, then I land on its History detail
  with the "nothing to do" notice, and Back doesn't bounce me to Collection.
- **AC-BH11.4** Given I cancel the join flow, then I stay on the screen I opened, and no Back step was
  added.
- **AC-BH11.5** Given an invite link to `/` (`/?join=…`, which is how invites are made today), then it
  behaves exactly as today.

### US-BH12. Signing in to a deep link, and signing out (BR-BH26, BR-BH27)
As a group member opening a link while signed out, I want to land on that screen after signing in, so
that I don't have to find it again.

- **AC-BH12.1** Given I'm signed out and open `/collection/<id>`, then I see the sign-in screen with the
  address unchanged and nothing about the session.
- **AC-BH12.2** Given AC-BH12.1, when I sign in with email and password, an emailed code, or Google, then
  I land on Collection with that card open (subject to the load rules).
- **AC-BH12.3** Given I sign up for a new account from a deep link, then I land on that path, where the
  usual first-login welcome opens; the session itself shows "Session not found" unless the new account
  can see it.
- **AC-BH12.4** Given I'm signed out and open `/history?join=<token>`, then the sign-in screen says I
  was invited, and after signing in I land on `/history` and the join flow opens (as it does today
  from `/`).
- **AC-BH12.5** Given I sign out from any screen, then I see the sign-in screen at `/`.
- **AC-BH12.6** Given account A signed out and account B signed in on the same tab, when B presses Back
  onto A's entries, then they're skipped or show "Session not found"; none of A's data appears.

### US-BH13. Unknown paths (OA-Q4, BR-BH28)
As the owner, I want addresses Hati doesn't use to be real 404s, so that typos and probes don't load the
app.

- **AC-BH13.1** Given I open `/foo` on a deployed environment, then I get Vercel's 404 page.
- **AC-BH13.2** Given I open `/api/does-not-exist`, then I get a 404, as today.
- **AC-BH13.3** Given I refresh on each of `/collection`, `/collection/<id>`, `/history`,
  `/history/<id>` and `/session/<id>/<tab>` on a deployed environment and under `npm run dev:full`, then
  Hati loads (never a 404).
- **AC-BH13.4** Given the app's assets and fonts, then they still load on every path above (no asset is
  served `index.html` by mistake).

### US-BH14. Phone and desktop (BR-BH5, OA-Q7)
As a phone user, I want the back gesture to step back through Hati, so that one-handed use works.

- **AC-BH14.1** Given Android Chrome, when I use the back gesture on any screen, then it behaves as the
  Back button in US-BH1 to US-BH10.
- **AC-BH14.2** Given Android Chrome with a dialog open (for example Profile), when I use the back
  gesture, then the dialog closes and the screen doesn't change (the browser's own behaviour).
- **AC-BH14.3** Given iOS Safari, when I edge-swipe back, then it behaves as Back; with unsaved Expenses
  work, the prompt opens after the swipe and Stay leaves me on Expenses with the work intact.
- **AC-BH14.4** Given desktop Chrome with a dialog open, see open question Q2.
- **AC-BH14.5** Given phone and desktop widths, the layout of every screen is unchanged by this feature.

---

## 6. Edge cases

| Case | Expected |
|---|---|
| A session with no purchases | Addresses and Back work the same; nothing special. |
| One member, many members, long names | Not affected: addresses hold ids, never names. |
| A member removed after purchases reference them | Not affected. |
| Session deleted on another device while it's on screen | Existing "Session not found" (Code); Back onto its entries later skips them (BR-BH8). |
| Two Hati tabs; one finishes a session | The other tab's Back skips the stale session entries once its data has refreshed (BR-BH8). |
| A guide's starting session deleted elsewhere during the guide | Ends on Home, as today (Code); the guide's step is still used up. |
| Joined session (participant) | Always finished, so `/session/<id>/…` always becomes `/collection/<id>` (BR-BH15). "Session not found" after the participant stops tracking it. |
| Breakdown's Edit, then Forward to that Expenses entry later | Plain Expenses, no edit in progress (the edit isn't part of the address). |
| Double Back pressed quickly while a prompt is being shown | One prompt, original destination (BR-BH12). |
| Clerk adds `#/factor-one` etc. during sign-in | Dropped on the first load after sign-in (BR-BH20). |
| `/index.html` typed directly | Home at `/` (BR-BH17). |
| Uppercase path (`/Collection`) | Expected Vercel 404 (paths are lowercase); the tester confirms. |
| The browser's history menu (long-press Back) | Every entry reads "Hati": per-screen titles are out of scope. |
| sit and qat behind Vercel Deployment Protection | After the Vercel login, the deep path is kept (devops to verify, AB scope). |
| A pending server write and Back inside Hati | Nothing is lost: Back inside Hati isn't a page unload; the existing "Leave site?" warning still covers leaving Hati. |

---

## 7. Scope

**In:** everything in sections 3 to 5; the `vercel.json` allow-list rewrite; the sign-in redirect fix.

**Out** (settled, AB scope and OA-Q7):
- Dialogs, practice screens, `arrival`, the notice and the dev "Already settled?" preview in the address.
- Restoring the scroll position on Back (later work; Back lands at the top).
- A title per screen (`document.title`). Worth considering later: without it, the browser's history menu
  lists every entry as "Hati".
- A custom 404 page.
- Server changes, and changing the invite link format (it stays `/?join=…`).
- stg and prod: they wait for the larger accounts release.

**Not affected:** calculations, rounding, stored data, API contracts, the PDF statement.

---

## 8. Derived rules to confirm only if you disagree

These were not in the brief; each follows today's behaviour, so no answer is needed unless the owner
wants it different.
1. Tapping the tab or card state already on screen adds no Back step (BR-BH2).
2. `/collection/<id>` reached by Back or Forward after the card became settled shows Collection with no
   card open, without bouncing to History detail (BR-BH9).
3. `/collection/<id>` for a draft opens its Expenses; for a settled session on load, its History detail
   with no notice (BR-BH15).
4. Addresses under the three sections that can't be read open Home at `/` (BR-BH17).
5. While a "Leave without saving?" is open, further Back/Forward presses are ignored (BR-BH12).
6. Every existing session must be addressable whatever its id's shape (BR-BH18).

---

## 9. Open questions for the owner

**Q1. May guide offers open after arriving by Back or Forward, a refresh, or a deep link?** (AB-e)
The once-only "Want to see how?" offers for the Expenses and Collection guides open today on the first
qualifying visit to those screens.
- Recommendation: **yes**. Treat each of these arrivals as a visit, so the existing rules apply unchanged
  (once per account, never on a visit that already had a prompt, never with unsaved work or a dialog
  open). Whether someone reaches Expenses by a tap or by Back, they're equally there, and the offer is
  still shown at most once. Blocking it on Back would add a rule for no clear gain.

**Q2. On desktop, Back with an app dialog open (Profile, Tutorials, Join, What's new, New Session).**
(AB-R7) Desktop browsers don't close a dialog on Back; the screen behind it changes and the dialog stays.
- Recommendation: **accept, as the architect suggests**, with two limits: (a) any "Leave without
  saving?" prompt is never bypassed (BR-BH11, BR-BH12); (b) a dialog that belongs to the page (Finish,
  a payment form, Remove member, Clear All, Edit item) closes with its page and saves nothing, the same
  as Cancel. Those app dialogs don't depend on the screen, so moving behind them is harmless, and Android
  already closes them natively. Making Back close every dialog on desktop would mean a history entry per
  dialog, which the owner has kept out of scope.

**Q3. A failed first load on a deep link.** (AB-f, AB-R6) If loading the sessions fails on, say,
`/session/<id>/breakdown`, Hati can't tell whether the session exists.
- Recommendation: keep the address as it is, show the existing error banner with "Try again", and show
  neither the session nor "Session not found" until a load succeeds; then apply the normal load rules
  (BR-BH13 to BR-BH17). The top-level screens (Home, Collection, History) already handle a failed load
  and stay as they are. This uses existing copy only. The alternative, dropping to Home, loses the link
  the user came for.

**Q4. A link to `/collection/<id>` for an id that doesn't exist, was deleted, or isn't this account's.**
The brief settles `/session/…` and `/history/…` ("Session not found") but not this one, and Collection
has no not-found screen today.
- Recommendation: show Collection with no card open and correct the address to `/collection`, with no
  message. The list itself shows the card isn't there, and adding a new not-found state to Collection is
  more than the case is worth. The alternative is to send it to `/history/<id>`'s "Session not found".

**Q5. Collection's auto-open of the first card with a claim waiting, on Back and Forward.** Today every
arrival on Collection opens the first card whose claim needs an answer. With addresses, a Back onto
`/collection` would open that card again, so the screen wouldn't match the entry, and a further Back
could show the same screen and seem to do nothing.
- Recommendation: auto-open on a tap of the Collection tab and on a load of `/collection`, as today,
  correcting the address to `/collection/<id>` without adding an entry; **not** on Back or Forward,
  which show the entry as it was recorded (BR-BH6).

---

## Owner answers to the open questions (2026-12-02, settled)
All five recommendations were accepted:
1. **Guide offers:** they may open after arriving by Back/Forward, a refresh or a deep link. That
   counts as a visit, and the existing offer limits apply.
2. **Desktop Back with an App-level dialog open:** the screen behind changes.
   - "Leave without saving?" is never bypassed.
   - Page-owned dialogs (Finish, payment form, Remove member, Clear All, Edit item) close with the
     page and save nothing, the same as Cancel.
3. **A failed first load on a deep link:** keep the address and show the existing error banner
   with "Try again". Show neither the session nor "Session not found" until a load succeeds, then
   apply the normal load rules.
4. **`/collection/<id>` for an unknown, deleted or other account's id:** Collection with no card
   open, the address corrected to `/collection` (replace), no message.
5. **Collection's auto-open of the first card with a claim waiting:** it runs on a tap of the
   Collection tab and on loading `/collection`, and the address is corrected to
   `/collection/<id>` by a replace with no new Back step. It does not run on Back/Forward, which
   show what the entry recorded.

The derived rules in section 8 (items 1–6) stand; the owner didn't object.
