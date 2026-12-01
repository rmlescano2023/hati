# Requirements: Join a session (desktop nav, phone + menu, Home's empty state) and tab heading alignment

Status: draft for the tech lead. Owner decisions 1 to 6 (intake, 2026-12-01) and the owner's decisions 7 to 10
(2026-12-01, below) are settled and are not re-opened here. Decision 7 replaces decision 1's "button at the
top of Collection". The intake's defaults are recorded as assumptions A1 to A6; A7 onwards are the
analyst's. There are no open questions left. Branch `join-from-collection`, made from
`finish-downloads-soa` at 2ddedab.

**Owner feedback round 1 (2026-12-01):** [section 10](#10-owner-feedback-round-1-2026-12-01) renames
"Join a session" to "New Collection" and redesigns the phone tab bar and its menu. It supersedes the ACs
it lists.

**Owner feedback round 2 (2026-12-01):** [section 11](#11-owner-feedback-round-2-2026-12-01) takes
"+ New Collection" out of Home's empty state and puts it in Collection's. It supersedes AC-1.6, AC-5.11
and the A10 text where it says Collection's empty state has no button.

## 0. Owner decisions after intake (2026-12-01)

- **7. Where "Join a session" lives (replaces the in-page Collection button).** In the owner's words: "in
  Collection, instead of New Session button, it will be Join a Session. This is for desktop only. Home tab
  will only have the New Session button. Collection tab will have the Join a Session button. History tab
  will not have a button there. Mobile is a different case since it doesn't have these buttons at the top
  like in the desktop, so retain the plan for mobile where the New Session and Join a Session buttons are
  inside the plus icon." So the nav row's action slot changes by width and tab:
  - desktop Home: "+ New Session", unchanged (hidden on an empty Home, as today);
  - desktop Collection: "Join a session" in place of "+ New Session";
  - desktop History: no action button;
  - phone, every tab where the + shows (Home, Collection, History): the + opens the "New session" / "Join
    a session" menu;
  - no Join button inside the Collection page itself.
- **8. Home's empty state** also offers "Join a session", as a secondary button under the empty state's
  "+ New Session", on phone and desktop. It is not a tour target; `data-tour="new-session"` stays where it is.
- **9. What's new: yes.** One note, worded in Item 4. It's the 4th v3 note if this reaches uat together with
  joined sessions, otherwise a v4 note.
- **10. How Summary is lined up.** "Need help?" stays 12px, matching Expenses' "Need help?". The fix is in
  Collection's Summary heading row (`CollectionPage.module.css` `.headRow` and `.help`, including the phone
  `padding-block: 12px` / `margin-block: -10px` touch-target trick), so that "Need help?" can no longer push
  "Summary" down. Summary sits at exactly the same vertical position as Home's "In Progress" and History's
  "Settled sessions", at desktop and at 360px. Shrinking the link to 10px was considered and rejected: it
  only partly fixes the shift, and the link would no longer match Expenses.

## 1. Problem and outcome

**Problem.** The only way into a shared session is to open its invite link (`?join=<token>`) in the
browser. A friend who receives the QR as a picture (from the new Save QR, or a screenshot of the SOA) or
the link inside a chat message has no way in from inside Hati, and a QR saved on a phone can't be scanned
by that same phone's camera. Separately, Collection's "Summary" heading sits a few pixels lower than Home's
"In Progress" and History's "Settled sessions", so the page appears to jump when switching tabs.

**Outcome.**
- A signed-in user can open "Join a session" from:
  - Collection's nav-row button on desktop;
  - the + menu on a phone, on any tab where the + shows;
  - Home's empty state, on both widths.
- From there they paste an invite link, a whole chat message containing one, or a bare token, or upload a
  picture of the QR. They then land in exactly the join dialogs an opened invite link gives today.
- Pictures that hold no QR, or a QR that isn't a Hati invite, get a plain message in the dialog. Nothing
  crashes, and nothing is sent to the server until the input holds a token-shaped invite.
- Home, Collection and History show their first heading at the same height, on desktop and on a 360px
  phone.
- Accounts that already know Hati hear about it once, in What's new.

## 2. Today (from the code)

Points marked **(!)** are traps the tech lead must design around.

- **How a link starts the flow.** `src/main.tsx` reads `?join=` with `readJoinParam` (cut to 64
  characters), stashes it in `localStorage` (`hati:join`, valid for 1 hour) and strips it from the address.
  `App.tsx` reads the stash into `join: { raw, started }`. An effect starts it once `joinFlowReady` holds:
  sessions loaded (`sync.loaded`), profile not `loading` (a failed profile still allows it), `phase === 'off'`
  (no welcome or tour) and not in a practice. It then clears the stash and renders
  `<JoinFlow raw onClose={closeJoin} />`.
- **`JoinFlow`** (`src/components/join/JoinFlow.tsx`) takes the raw token. A raw value that fails
  `isInviteToken` (22 base64url characters) goes straight to the "dead" dialog without a request. Otherwise
  it shows "Checking the invite link…" and then one of seven dialogs: **failed** ("Couldn't check the
  invite link", Try again), **dead** ("This link doesn't work any more"), **paid** ("Everyone has paid"),
  **own** ("This is your session", Open in Collection/History), **already** ("You're already tracking this
  session", Open in Collection/History), **full** ("Everyone has already joined"), and **pick** (JoinPick:
  choose who you are, Join). Nothing is created until Join is tapped.
- **`closeJoin(null)`** stays on the current screen. With a target it scrolls to the top, sets
  `promptedVisit` so the Collection guide offer can't open on the landing visit, and sets
  `{ kind: 'collection', openSessionId, arrival }`. `arrival: 'join'` lets a session that is already
  settled for this account redirect to its History detail page with the "nothing to do" notice;
  `arrival: 'open'` (from own/already) does the same without the notice.
- **(!) Focus.** `ModalDialog` closes the `<dialog>` before unmounting so the browser returns focus to the
  control that opened it. If a paste dialog opens `JoinFlow` and unmounts first, the control focused at
  `showModal` time is gone, and focus would fall to the page body.
- **One database, one Clerk instance.** Local development, sit, qat and uat share Neon `main` and one Clerk
  Development instance (`docs/specs/joined-sessions-architecture.md`). A token minted on any of them works on
  all of them, and the "own" check (session `user_id` equals caller) holds across them. stg/prod are not on
  that database, so a token from there reads as dead here, and the other way round.
- **`/api/invites`** has no rate limit. Tokens are 128 random bits, so guessing is not a practical risk,
  and this feature doesn't change that.
- **(!) The nav row's action slot is one element at both widths.** `App.tsx` passes `NavTabs` an `actions`
  node: `<Button variant="primary" fab aria-label="New Session" data-tour="new-session">`, with a `PlusIcon`
  and the label "+ New Session".
  - Desktop (641px and wider): it sits at the right of the nav row, label shown and icon hidden.
  - 640px and below: `Button.module.css .fab` floats it as a 52px circle, bottom right, `z-index: 20`, icon
    shown and label hidden.
  - It renders only on `TOP_LEVEL` screens (Home, Collection, History), the same on all three today. It is
    hidden on Home while Home shows its empty state (`showNewSession`).
  - What the slot holds and does now depends on both the width and the tab. The tech lead decides whether
    that's one element or two, but `data-tour="new-session"` must stay on what the tour targets.
- **(!) The tour taps the +.** `newSession` is `phase === 'running' ? startSession(null) :
  setNaming(true)`: during the tour, one tap on the highlighted button creates the tour's session directly
  ("the tour narrates one tap on the highlighted button"). Tour step 1 (screen: Home) targets
  `new-session`: the empty-state "+ New Session" on an empty Home, or the nav slot's + when Home has drafts
  (a replayed tour). No other step uses `new-session`. The Collection step targets `nav-collection`.
- **Home's empty state** (`HomePage.tsx`): `EmptyState` "No sessions in progress" with one child,
  `<Button variant="primary" size="lg" data-tour="new-session">+ New Session</Button>`. It shows only once
  sessions have loaded.
- **Collection's layout** (`src/pages/CollectionPage.tsx`):
  - profile `loading`: "Loading…" only;
  - profile `error`: a help row ("Need help?") plus "Couldn't load your profile." and Try again;
  - no cards (`total === 0`): the help row, then the empty state "Nothing to collect yet" (or "All settled"
    when there are settled sessions), or nothing after a failed first load;
  - otherwise: `ProfileBanner` when no display name, then `<section data-tour="collection-totals">` whose
    `.headRow` holds `<h2 class={homeStyles.heading}>Summary</h2>` and "Need help?".
- **(!) Why Summary sits lower.** `.headRow` is `display: flex; align-items: baseline`. The heading is
  10px; "Need help?" is 12px, `line-height: 1.45`, with 2px vertical padding (12px with a -10px margin on
  phone). The row aligns baselines, so the heading is pushed down to meet the taller link's baseline.
  Home's "In Progress" and History's "Settled sessions" are bare `h2`s with the same `.heading` class
  (`HomePage.module.css`: 10px, 600, 0.12em, uppercase, `margin: 0 0 0.75rem`). "Outstanding" uses the same
  class too.
- **Practice.** The practice screens (Expenses and Collection guides) are not `TOP_LEVEL`, so they have no
  nav row and no +, and that stays so. `PracticeCollection` renders the real `CollectionPage` with no
  `onHelp` and `canAsk={false}`.
- **"Need help?"** is hidden during the tour (`onHelp` is undefined while `phase === 'running'`).
- **Dev tools.** The dev icon floats at the right edge, vertically centred, `z-index: 15`; it doesn't
  reach the + area at the bottom right.
- **The SOA PDF** carries the invite QR (96pt) and the link as text, so a member who got only the PDF can
  screenshot the QR or copy the link.
- **What's new** (`src/lib/whatsNew.ts`): `WHATS_NEW_VERSION = 3`, with three v3 notes (Joined sessions,
  "I've paid", Collection and History). v3 is on qat, not yet on uat. `whatsNew.test.ts` asserts the
  version number and that it equals the highest note version.

## 3. Assumptions

From the intake's defaults (settled):

- **A1** The paste box accepts a full invite link from any Hati origin (local, sit, qat, uat) or a bare
  token. The token is read with the existing `readJoinParam` and checked with `isInviteToken`; the server
  still decides, and the dead, own, already, full and paid outcomes are `JoinFlow`'s existing dialogs.
- **A2** "Upload QR image" uses a file picker with `accept="image/*"`, which on phones offers Photos and the
  camera. A picture with no QR, or a QR that isn't a Hati invite, gets a plain error in the dialog, never a
  crash.
- **A3** No live in-app camera scanning; the phone's camera app already does that.
- **A4** Hidden in practice sessions and guides. The first-run tour target `new-session` stays on the +
  button itself (and on Home's empty-state "+ New Session"). The menu items and every "Join a session"
  control never become tour targets. The onboarding target tests are run.
- **A5** Join a session is offered only once sessions and profile have loaded (see A12 for exactly what
  "loaded" means).
- **A6** What's new: answered by the owner (decision 9; Item 4).

The analyst's:

- **A7 Reading the token out of text.** The same rule applies to pasted text and to the text inside a QR:
  1. Trim whitespace. If what's left is token-shaped, that's the token.
  2. Otherwise find the first `join=` that follows `?` or `&`. Take its value up to the next `&`, `#` or
     whitespace and percent-decode it.
  3. Strip trailing sentence punctuation (`. , ; : ! ? ) ] } ' "` and closing quotes), none of which can be
     part of a token.

  The host is not checked: any address works, scheme or no scheme, because only the token reaches the
  server and the preview dialog shows the session and organizer before anything is created. Only the first
  `join=` in the text is used.
- **A8** Text or a QR that yields no token-shaped value is refused **in the dialog** with a message and no
  request. Only a token-shaped value is handed to `JoinFlow`, so `JoinFlow`'s dead dialog is reserved for
  links the server rejects.
- **A9** (replaced by decision 7) The desktop Collection "Join a session" takes the nav slot's place and
  look: the same primary style and position as "+ New Session". It has no "+" and no icon, and its
  accessible name is its label, "Join a session".
- **A10** (replaced by decision 7) Collection's empty state gets **no** button, since the nav button or the
  + is right there. "Nothing to collect yet" mentions joining in its text instead (A11). "All settled" is
  unchanged.
- **A11** The "Nothing to collect yet" description becomes "Finish a session, or join one you were invited
  to, and it will show up here." It doesn't say where the button is, because that differs by width. Home's
  empty-state "Join a session" uses the default (secondary) button style at the same size as "+ New Session"
  (`lg`), under it.
- **A12** "Loaded" means `sync.loaded` is true **and** the profile is `ready`. That's stricter than
  `JoinFlow`'s own precondition, which lets a failed profile through; an opened `?join=` link keeps today's
  precondition. While joining isn't available:
  - the desktop Collection slot is empty;
  - Home's empty state shows only "+ New Session";
  - the phone + opens "New session" directly, as it does today.
- **A13** During the first-run tour (or a replay from Tutorials):
  - the desktop Collection slot is empty, as "Need help?" is hidden;
  - Home's empty-state "Join a session" is hidden, so only the spotlit "+ New Session" shows;
  - the phone + creates the tour's session directly with no menu, so tour step 1 is unchanged.
- **A14** The paste dialog's confirm button is **Continue** (JoinPick already has a "Join" button, so two
  "Join"s in a row would be confusing). Pasting doesn't submit by itself; Enter in the field does. There is
  no "read my clipboard" button, because it triggers a permission prompt on some browsers.
- **A15** Picking an image decodes it straight away. A valid invite hands off to `JoinFlow` with no extra
  Continue, because `JoinFlow`'s preview is the confirmation step.
- **A16** Images larger than 20 MB are refused before decoding. Smaller images are scaled down before
  decoding so a phone doesn't run out of memory; the tech lead sets the size, and it must still read the
  Save QR PNG and a full-screen phone screenshot of Share with members.
- **A17** When `JoinFlow` ends without landing (Cancel, Close, OK, Escape), the user stays where they were
  and the paste dialog does not reopen. Focus returns to the control that opened the paste dialog:
  desktop Collection's nav "Join a session", Home's empty-state "Join a session", or the + on a phone.
- **A18** A pasted or uploaded invite is not stashed in `localStorage` and doesn't touch the address bar.
  The stash exists to survive a sign-in redirect, and this user is already signed in.
- **A19** While the paste dialog is open, none of the one-time prompts (welcome, What's new, guide offer,
  "Already settled?") opens over it. They wait, as they wait for `JoinFlow` today.
- **A20** On a phone the + is announced as "New or join a session". The menu opens above the +, right-
  aligned with it, with "New session" then "Join a session". A tap outside closes it and does nothing else.
  The + icon itself doesn't change.
- **A21** On desktop, opening the paste dialog puts focus in the field. On a phone it doesn't raise the
  on-screen keyboard until the field is tapped, so the keyboard doesn't cover "Upload QR image".
- **A22** Only the headings are lined up (decision 5). Empty states are not: on an empty Collection the
  empty-state box still sits one "Need help?" row lower than Home's or History's.
- **A23** The tour's and guides' text is unchanged, and the Collection guide doesn't mention joining.
- **A24** Labels are "Join a session" everywhere and "New session" in the phone menu, as the intake wrote
  them. The desktop Home button keeps its "+ New Session" capitals. Desktop never shows the two side by
  side.
- **A25** The dialog's messages are the ones in BR-J9.
- **A26 (new)** At build time the What's new note goes in as the **4th v3 note**, after "Collection and
  History.", with `WHATS_NEW_VERSION` left at 3, because v3 hasn't reached uat. If v3 reaches uat before
  this feature, it is switched to a v4 note at the top with `WHATS_NEW_VERSION` 4 before this ships. The
  check is whoever ships to uat (devops) asking the owner.
- **A27 (new)** With "+ New Session" gone from desktop Collection and History, a desktop user starts a
  session from Home. That follows from decision 7 and isn't a new question.

## 4. User stories and acceptance criteria

Widths: "desktop" is 1280 x 800 (and the nav row is also checked at 641px); "phone" is 360 x 740 (and the
menu checks at 375 x 667 too). A "Hati invite link" is what Copy invite link copies,
`https://<origin>/?join=<22-character token>`.

### Item 1: Where "Join a session" is offered (decisions 7 and 8)

**US-1** As someone who was sent an invite link or a picture of its QR, I want a "Join a session" control
where I'd look for one, so that I can join without needing to open the link itself or scan with a second
device.

- **AC-1.1** Given desktop on Collection, then the nav row's action slot shows "Join a session" where
  "+ New Session" was, in the same primary style, with no "+" and no icon. It has no `data-tour`.
- **AC-1.2** Given desktop on Home with drafts, or after a failed first load, then the slot shows
  "+ New Session", looking and behaving as today, with `data-tour="new-session"`. Given an empty Home, then
  the slot is empty, as today.
- **AC-1.3** Given desktop on History, then the slot is empty, and the tabs stay where they are.
- **AC-1.4** Given desktop on Collection while the tour or its replay is running, or while joining isn't
  available (A12), then the slot is empty.
- **AC-1.5** Given the nav row at 641px and 1280px on Collection, then the tabs and "Join a session" fit
  on one row, without wrapping and with no horizontal page scroll.
- **AC-1.6** Given an empty Home, on phone and on desktop, then the empty state shows "+ New Session" as
  today (same style and size, same `data-tour="new-session"`), and under it a "Join a session" button in
  the secondary style, at the same size, with no `data-tour`. While the tour is running, or joining isn't
  available, only "+ New Session" shows.
- **AC-1.7** Given Collection in any state (cards, empty, loading, profile failed), at either width, then
  there is no "Join a session" button inside the page. The "Nothing to collect yet" description reads
  "Finish a session, or join one you were invited to, and it will show up here."; "All settled" is
  unchanged.
- **AC-1.8** Given either practice guide, then there is still no nav row and no +, and no "Join a session"
  anywhere on the screen.
- **AC-1.9** When I activate any "Join a session" (desktop Collection slot, Home's empty state, or the
  phone menu item), then a dialog opens. It is titled "Join a session" and has:
  - the line "Paste the invite link you were sent, or upload a picture of its QR code.";
  - a text field labelled "Invite link";
  - an "Upload QR image" button;
  - "Cancel" and "Continue" buttons.

  Continue is disabled while the field is empty or holds only spaces. The dialog is labelled by its title.
- **AC-1.10** Given the dialog is open, when I press Escape, tap Cancel or tap the backdrop, then it closes,
  nothing else happens, and focus is back on the control that opened it (the + on a phone when it came from
  the menu).
- **AC-1.11** When the dialog opens on desktop, then focus is in the field. When it opens on a phone, then
  the on-screen keyboard does not come up until I tap the field.
- **AC-1.12** Given the dialog at phone width, then it fits with no horizontal scroll, and with the
  keyboard up the field and Continue are both visible.

### Item 1a: Pasting a link or token

**US-2** As someone who was sent the link in a chat, I want to paste it as it came, so that I don't have to
cut the link out of the message first.

- **AC-2.1** Given a Hati invite link from the same origin, when I paste it and tap Continue, then the
  dialog closes and "Checking the invite link…" opens, followed by the dialog that opening that link in the
  browser would show.
- **AC-2.2** Given an invite link from another Hati origin (for example a qat or `localhost:3000` link
  pasted on uat), when I continue, then the result is the same as AC-2.1, for the same session.
- **AC-2.3** Given just the 22-character token, when I continue, then the result is the same as AC-2.1.
- **AC-2.4** Given a chat message with words before and after the link (for example "Join here:
  https://…/?join=<token>. Thanks!"), or a link without `https://`, when I continue, then the result is the
  same as AC-2.1.
- **AC-2.5** Given text in the field, when I press Enter, then it does what Continue does.
- **AC-2.6** Given text with no invite in it, when I continue, then:
  - "That isn't a Hati invite link. Paste the whole link, or upload the QR image." shows under the field;
  - the dialog stays open, with my text kept;
  - no join dialog opens, and no request is sent to `/api/invites`.

  "No invite" covers plain words, a non-Hati address, a Hati address without `join=`, `?join=` with
  nothing after it, and a token cut short.
- **AC-2.7** Given that message is showing, when I change the text, then the message goes.
- **AC-2.8** Given a token-shaped value that the server doesn't recognise (reset link, deleted session,
  or made up), when I continue, then "This link doesn't work any more" opens, as for an opened link.
- **AC-2.9** Given text with two different invite links, when I continue, then the first one is used.
- **AC-2.10** Given a link with other parameters (`?join=<token>&x=1`) or a percent-encoded token, when I
  continue, then the result is the same as AC-2.1.

### Item 1b: Uploading a QR image

**US-3** As someone who was sent the QR as a picture, I want to upload it, so that I can join from the
same phone the picture is on.

- **AC-3.1** When I tap "Upload QR image", then the device's picker opens for images only: on a phone it
  offers the photo library and the camera; on desktop a file chooser.
- **AC-3.2** Given a Save QR PNG from Share with members, when I pick it, then "Reading the QR…" shows,
  and then the dialog closes and "Checking the invite link…" opens for that session, with no extra tap.
- **AC-3.3** Given a phone screenshot of Share with members (light and dark theme) or a screenshot of the
  SOA's QR, zoomed so the QR is clearly visible, when I pick it, then the result is the same as AC-3.2.
- **AC-3.4** Given a picture with no QR in it, when I pick it, then "Couldn't find a QR code in that
  image. Try a clearer screenshot, or paste the link instead." shows, and the dialog stays open.
- **AC-3.5** Given a picture of a QR that isn't a Hati invite (a website, a payment QR, plain text), when
  I pick it, then "That QR code isn't a Hati invite." shows, and the dialog stays open.
- **AC-3.6** Given a file the browser can't open as a picture (a renamed non-image, a corrupt file, a
  HEIC on a desktop browser that can't read HEIC), when I pick it, then "Couldn't open that image. Try a
  screenshot saved as PNG or JPEG." shows.
- **AC-3.7** Given an image larger than 20 MB, when I pick it, then "That image is too large. Try a
  screenshot of the QR instead." shows straight away, without trying to read it.
- **AC-3.8** Given a large phone photo under 20 MB (12 megapixels or more), when I pick it, then the tab
  doesn't freeze, crash or reload. Cancel still works while it reads, and the result is AC-3.2, AC-3.4 or
  AC-3.5.
- **AC-3.9** Given an iPhone, when I pick a HEIC photo from Photos, then it is read like a JPEG (Safari
  converts it for the page). The tester checks this on a real device, or reports it as not checked.
- **AC-3.10** Given an error from AC-3.4 to AC-3.7, when I pick another image, or the same one again, then
  it is read again.
- **AC-3.11** While an image is being read, then "Upload QR image" and Continue are disabled, and a screen
  reader hears "Reading the QR…". Every message from AC-2.6 and AC-3.4 to AC-3.7 is announced when it
  appears.
- **AC-3.12** When I tap Cancel or press Escape while an image is being read, then the dialog closes and
  no join dialog opens afterwards, even if the reading finishes.
- **AC-3.13** Given the production build, then the QR reader (jsQR) is not in the main bundle. Given the
  app in a browser, then its file is not requested on page load or when the dialog opens, only after the
  first image is picked.
- **AC-3.14** Given the QR reader hasn't been downloaded yet and the device is offline, when I pick an
  image, then "Couldn't load the QR reader. Check your connection and try again." shows. When I'm back
  online and pick the image again, then it is read.
- **AC-3.15** Given text in the field, when I pick an image, then only the image is used.

### Item 1c: After the hand-off

**US-4** As someone joining, I want the same outcomes as an opened invite link, so that joining works the
same way whichever route I take.

- **AC-4.1** Given an open invite, when I pick who I am and tap Join, then I land on Collection with that
  session's card open, and a screen reader hears "Joined <title>." This holds whether I started on desktop
  Collection, on Home's empty state, or on any tab through the phone + menu.
- **AC-4.2** Given my own session's link, then "This is your session" opens, with Open in Collection (or
  Open in History when it is settled), as today.
- **AC-4.3** Given a session I've already joined, then "You're already tracking this session" opens, as
  today.
- **AC-4.4** Given a session where every line is paid, or every member has joined, then "Everyone has
  paid" or "Everyone has already joined" opens, as today.
- **AC-4.5** Given the device goes offline after Continue, then "Couldn't check the invite link" opens with
  Try again, as today.
- **AC-4.6** Given any join dialog, when it ends without landing (Cancel, Close, OK or Escape), then:
  - I stay on the same tab;
  - the paste dialog doesn't reopen;
  - focus is on the control I opened the paste dialog from: desktop Collection's nav "Join a session",
    Home's empty-state "Join a session", or the + on a phone.
- **AC-4.7** After pasting or uploading, `localStorage` has no `hati:join` entry, the address bar is
  unchanged, and a refresh opens no join dialog.
- **AC-4.8** Given the paste dialog or a join dialog is open, then What's new, a guide offer and
  "Already settled?" don't open over it; each can still open later by its own rules.
- **AC-4.9** Given I join a session that is already settled for me, then I land on its History detail page,
  as an opened link does today.

### Item 2: The phone + menu (decision 2, kept by decision 7)

**US-5** As someone using Hati on a phone, I want the + button to offer both starting and joining a
session, so that I can join from whichever tab I'm on.

- **AC-5.1** Given a phone on Home (with drafts), Collection or History, when I tap +, then a small menu
  opens above it with "New session" then "Join a session", and nothing else happens.
- **AC-5.2** When I tap "New session", then the menu closes and the New Session dialog opens, as the + does
  today.
- **AC-5.3** When I tap "Join a session", then the menu closes and the dialog from AC-1.9 opens on the
  current tab.
- **AC-5.4** Given the menu is open, when I tap + again, tap anywhere outside it, switch tabs or press
  Escape, then it closes. A tap outside does nothing else.
- **AC-5.5** Given a screen reader or keyboard at phone width:
  - the + is announced as "New or join a session", with `aria-haspopup="menu"` and `aria-expanded` matching
    the menu;
  - the menu has `role="menu"` and a label, and its items have `role="menuitem"`;
  - opening it from the keyboard puts focus on the first item;
  - Up and Down move between items and wrap, and Home and End go to the first and last;
  - Enter and Space choose, Escape closes it and returns focus to the +, and Tab closes it.
- **AC-5.6** Given the menu at 360 x 740 and 375 x 667, then:
  - it is fully on screen, at least 16px from each edge;
  - each item is at least 38px tall;
  - it doesn't overlap the nav pill or the dev tools icon;
  - it shows above the page content and under any dialog.
- **AC-5.7** Given desktop width, then no tab has a menu: Home's slot is "+ New Session" and opens the New
  Session dialog in one click, with the accessible name "New Session"; Collection's slot is "Join a
  session" (AC-1.1); History's is empty (AC-1.3).
- **AC-5.8** Given the menu is open, when the window is widened past 640px, then the menu closes and the
  slot shows what AC-1.1 to AC-1.3 give for that tab. Narrowing again brings back the + on all three tabs.
- **AC-5.9** Given the first-run tour or its replay is running, when I tap the + at phone width, then the
  tour's session is created directly, as today, with no menu.
- **AC-5.10** Given joining isn't available (A12: sessions not loaded, or profile loading or failed), when I
  tap the + at phone width, then the New Session dialog opens directly, with no menu.
- **AC-5.11** Given an empty Home on a phone, then there is no + (as today), and the empty state shows
  "+ New Session" and "Join a session" (AC-1.6).
- **AC-5.12** Given a session's tabs, a History detail page or a practice guide, then there is no + (as
  today).
- **AC-5.13** Given the code, then `data-tour="new-session"` is on the phone +, on desktop Home's
  "+ New Session" and on Home's empty-state "+ New Session". The menu, its items and every "Join a session"
  carry no `data-tour`. `steps.test.ts`, `targets.test.ts` and `guides/guides.test.ts` pass.
- **AC-5.14** Given Collection or History on a phone, then the + menu is the only way to "Join a session":
  there is no Join button in the page.

### Item 3: Tab headings line up (decision 5)

**US-6** As someone switching between Home, Collection and History, I want the first heading in the same
place on each, so that the page doesn't jump.

- **AC-6.1** Given desktop width, scrolled to the top, with:
  - Home showing at least one draft;
  - Collection showing at least one card, with a display name set (so no profile banner) and no sync
    banner;
  - History showing at least one settled session;

  then the top of the "In Progress", "Summary" and "Settled sessions" headings
  (`getBoundingClientRect().top`) is the same on all three, within 0.5px.
- **AC-6.2** Given the same at 360 x 740, then the same holds.
- **AC-6.3** Given Collection, then "Need help?" stays at the right of the Summary row, still 12px with
  `line-height: 1.45` and the same accent text and icon as Expenses' "Need help?" (decision 10). Summary is
  at the same height whether "Need help?" is shown or hidden (during the tour). "Need help?" doesn't overlap
  the Summary tiles. It keeps its focus ring, and on a phone its touch target is still at least 38px tall
  (today's 12px padding with a -10px margin, or an equivalent).
- **AC-6.4** When I switch between the three tabs at both widths, then the first heading doesn't visibly
  move, including on desktop, where the nav slot changes between "+ New Session", "Join a session" and
  nothing.
- **AC-6.5** Given the four headings ("In Progress", "Summary", "Outstanding", "Settled sessions") at both
  widths, then their computed font size, weight, letter spacing, line height, text transform and color are
  measured in the browser and reported. Any that differ are matched to `.heading`. If none differ, no size
  is changed and the report says so.
- **AC-6.6** Given the fix, then it is made in Collection's Summary heading row (`.headRow` and `.help`).
  "Need help?" is not shrunk, Expenses' "Need help?" is unchanged, and Home's and History's headings are not
  moved to meet Summary.

### Item 4: What's new (decision 9)

**US-7** As someone who already uses Hati, I want to be told once that I can join from inside the app, so
that I use it next time I'm sent a QR picture.

- **AC-7.1** Given an onboarded account that hasn't seen this release, when What's new opens, then it
  includes the note titled **"Join a session."** with the body: **"Got an invite link or a picture of its QR?
  On a computer, click Join a session in Collection. On a phone, tap + and choose Join a session. Then paste
  the link or upload the picture."**
- **AC-7.2** Given the build, then the note is the 4th v3 note, after "Collection and History.", and
  `WHATS_NEW_VERSION` is still 3 (A26). Given v3 has reached uat before this ships, then before shipping it
  is a v4 note at the top of the list, `WHATS_NEW_VERSION` is 4, and an account that saw v3 gets only this
  note. Either way `whatsNew.test.ts` passes, updated where it asserts the version.
- **AC-7.3** Given a brand-new account, then it gets the first-run tour and not What's new, as today.

**Total: 69 acceptance criteria**

| Item | Count |
|---|---|
| Item 1 | 12 |
| Item 1a | 10 |
| Item 1b | 15 |
| Item 1c | 9 |
| Item 2 | 14 |
| Item 3 | 6 |
| Item 4 | 3 |

## 5. Business rules

- **BR-J1 Where it's offered.**
  - Desktop Collection's nav slot, in place of "+ New Session".
  - Home's empty state, under "+ New Session", at both widths.
  - The phone + menu, on Home, Collection and History.

  It never appears inside the Collection page, in desktop Home's or History's nav slot, in a practice guide,
  on a session's tabs or on History detail.
- **BR-J2 When it's offered.** Only while all of these hold (A12, A13):
  - sessions have loaded (`sync.loaded`);
  - the profile is `ready`;
  - no tour is running;
  - no practice is on screen;
  - no join flow is open.

  Otherwise the desktop Collection slot is empty, Home's empty state shows only "+ New Session", and the
  phone + opens New Session directly.
- **BR-J3 The token.** Read by A7 from pasted text or from the decoded QR text, with the same rule for
  both. The host is ignored. The first `join=` wins.
- **BR-J4 Shape check first.** A value that fails `isInviteToken` is refused in the dialog with no request
  (A8). A value that passes goes to `JoinFlow`, and the server decides.
- **BR-J5 Same flow as a link.** A token handed off goes to today's `JoinFlow`, unchanged:
  - the same seven outcomes;
  - the same landing on Collection with `arrival: 'join'` (or `'open'` from own/already);
  - the same announcement;
  - the same History redirect for a settled session.
- **BR-J6 Nothing is stored.** No `localStorage` stash and no address-bar change for a pasted or uploaded
  invite (A18). Nothing is created on the server until Join is tapped in JoinPick, as today.
- **BR-J7 Images.** Only images are accepted, up to 20 MB, and they are scaled down before reading. The QR
  reader (jsQR) is loaded only when an image is picked, never in the main bundle. A failed load of the
  reader is not remembered, so the next pick tries again.
- **BR-J8 Prompts wait.** The paste dialog counts as the visit's prompt, as `JoinFlow` does: no welcome,
  What's new, guide offer or "Already settled?" opens over it (A19).
- **BR-J9 Messages.** One message at a time, under the field, announced, cleared when the text changes or a
  new image is picked:

  | When | Message |
  |---|---|
  | Pasted text holds no token-shaped invite | That isn't a Hati invite link. Paste the whole link, or upload the QR image. |
  | No QR found in the image | Couldn't find a QR code in that image. Try a clearer screenshot, or paste the link instead. |
  | QR found, but no token-shaped invite in it | That QR code isn't a Hati invite. |
  | The file can't be opened as an image | Couldn't open that image. Try a screenshot saved as PNG or JPEG. |
  | Over 20 MB | That image is too large. Try a screenshot of the QR instead. |
  | The QR reader couldn't be downloaded | Couldn't load the QR reader. Check your connection and try again. |
  | While reading (status, not an error) | Reading the QR… |

- **BR-J10 The nav slot by width and tab.**

  | | Home | Collection | History |
  |---|---|---|---|
  | Desktop (641px and up) | "+ New Session" (hidden on an empty Home) | "Join a session" (empty during the tour or while BR-J2 fails) | nothing |
  | Phone (640px and below) | + menu (no + on an empty Home) | + menu | + menu |

  The phone + skips the menu and acts as today's + during the tour and while BR-J2 fails. The menu closes
  on any of:
  - Escape;
  - a tap outside;
  - a second tap on +;
  - a tab change;
  - a dialog opening;
  - the window crossing 640px.
- **BR-J11 Tour targets.** `data-tour="new-session"` stays on the phone +, desktop Home's "+ New Session"
  and Home's empty-state "+ New Session". No "Join a session" control and no menu item gets a `data-tour`,
  and no new `data-tour` is added.
- **BR-J12 Headings.** On every top-level tab the first heading's top edge is at the same height, at both
  widths. "Need help?" never moves the Summary heading, and the nav slot's content never moves any heading.
  "Need help?" stays 12px, as on Expenses. The fix is in Collection's Summary row, not in the link's size
  and not in Home or History (decision 10).
- **BR-J13 No money rules change.** Nothing here touches the calculations, payments or claims.
- **BR-J14 What's new.** One note (AC-7.1), placed by A26.

## 6. Edge cases

| Case | What happens | AC |
|---|---|---|
| Bad link (no `join=`, empty `join=`, a token cut short or too long) | Inline "That isn't a Hati invite link…", no request | AC-2.6 |
| Token-shaped but unknown (reset, deleted session, made up) | `JoinFlow` "This link doesn't work any more" | AC-2.8 |
| Bare 22-character token | Joins as for a link | AC-2.3 |
| Link with words around it, a trailing full stop, or no `https://` | Token read out; joins as for a link | AC-2.4 |
| Two invite links in one paste | The first one is used | AC-2.9 |
| Link from another Hati origin (local, sit, qat, uat) | Works: one database and one Clerk instance | AC-2.2 |
| Link from stg or prod (not the shared database) | "This link doesn't work any more" | AC-2.8 |
| Picture with no QR (a selfie, a receipt) | "Couldn't find a QR code in that image…" | AC-3.4 |
| QR for a non-Hati URL, a payment QR, plain text | "That QR code isn't a Hati invite." | AC-3.5 |
| QR holding a bare token | Accepted, as pasting it would be (A7) | AC-2.3, AC-3.2 |
| Two QRs in one picture | The QR reader returns one. If it's not an invite, the message suggests pasting the link | AC-3.5 |
| Huge image (over 20 MB) | "That image is too large…" before reading | AC-3.7 |
| Large photo under 20 MB | Scaled down and read; tab stays responsive; Cancel works | AC-3.8, AC-3.12 |
| Small QR in a big photo, lost when scaled down | "Couldn't find a QR code…", which suggests a clearer screenshot or pasting | AC-3.4 |
| HEIC from an iPhone (Safari) | Safari converts it for the page; read as JPEG | AC-3.9 |
| HEIC on a desktop browser that can't read it | "Couldn't open that image…" | AC-3.6 |
| A PDF (the SOA) picked through "All files" on desktop | "Couldn't open that image…"; a screenshot of its QR, or copying its link, works | AC-3.6, AC-3.3 |
| Offline, QR reader not yet downloaded | "Couldn't load the QR reader…"; works again once online | AC-3.14 |
| Offline after a valid paste or QR | `JoinFlow` "Couldn't check the invite link" with Try again | AC-4.5 |
| Already joined that session | "You're already tracking this session", Open in Collection/History | AC-4.3 |
| My own session's link or QR | "This is your session", Open in Collection/History | AC-4.2 |
| Every line paid / every member joined | "Everyone has paid" / "Everyone has already joined" | AC-4.4 |
| Joined session already settled for me | Lands on its History detail page | AC-4.9 |
| Cancel during "Reading the QR…" | Closes; no join dialog later | AC-3.12 |
| Join dialog cancelled | Stays on the tab; focus back on the opener | AC-4.6 |
| Same file picked again after an error | Read again | AC-3.10 |
| Brand-new account who was sent a QR, on an empty Home | "Join a session" under "+ New Session" in Home's empty state, at both widths | AC-1.6, AC-5.11 |
| Empty Collection | No button in the page; text mentions joining; desktop nav slot or phone + is the way in | AC-1.7 |
| Desktop History | No nav button; start a session from Home, join from Collection | AC-1.3 |
| Desktop Collection while the profile is loading or failed, or after a failed first load | Nav slot empty | AC-1.4 |
| Phone + while joining isn't available | Opens New Session directly | AC-5.10 |
| Tour running (first run or replay) | Desktop Collection slot empty; Home's empty-state Join hidden; phone + creates the tour's session directly | AC-1.4, AC-1.6, AC-5.9 |
| Practice guides | No nav row, no +, no Join anywhere, as today | AC-1.8, AC-5.12 |
| Window resized across 640px | Menu closes; slot switches to the desktop content for that tab, or back to the + | AC-5.8 |
| Desktop vs 360px | Desktop: Collection's nav slot, Home's empty state. 360px: + menu on all three tabs, Home's empty state. No horizontal scroll at either width | AC-1.5, AC-1.6, AC-5.6, AC-5.7 |
| Nav row at 641px on Collection | Tabs and "Join a session" fit on one row | AC-1.5 |
| Very long session title in the join dialogs | Unchanged from today's `JoinFlow` | BR-J5 |
| Profile banner showing on Collection (no display name) | Summary sits below the banner; AC-6 is measured without it | AC-6.1 |
| v3 What's new reaches uat before this feature | The note moves to v4 before shipping | AC-7.2 |

## 7. Scope

**In**
- The nav slot by width and tab (BR-J10): desktop Collection "Join a session", desktop History empty, the
  phone + menu on Home, Collection and History.
- Home's empty-state secondary "Join a session".
- The paste-or-upload dialog, reading the token from pasted text and from a QR image with jsQR,
  lazy-loaded.
- The "Nothing to collect yet" description (A11).
- Lining up the first headings on Home, Collection and History (only "Need help?" pushes Summary down; fixed
  in Collection's Summary row, decision 10), and measuring the four heading styles.
- One What's new note.

**Out**
- Any "Join a session" button inside the Collection page (decision 7).
- Any change to `JoinFlow`, `JoinPick`, `/api/invites`, the join outcomes or their wording.
- Live camera scanning inside Hati (A3).
- Reading QR codes from PDFs.
- Desktop Home's "+ New Session" (unchanged).
- Tour, guide and Tutorials text (A23); new `data-tour` targets.
- Lining up the empty states across tabs (A22), and the Expenses tab's "Need help?".
- Shrinking "Need help?" to 10px (rejected, decision 10).

## 8. Traceability

| Requirement | Source |
|---|---|
| AC-1.1 to AC-1.5, AC-1.7, AC-5.7, AC-5.8, AC-5.14, BR-J1, BR-J10 | Decision 7 (replaces decision 1's in-page button); decision 3 |
| AC-1.6, AC-5.11 | Decision 8 |
| AC-1.9 to AC-1.12, AC-2.x, AC-4.x, BR-J2 to BR-J6, BR-J8 | Decision 1 (the dialog and hand-off); intake context (QR on the same phone, link in a chat) |
| AC-3.x, BR-J7, BR-J9 | Decisions 1 and 4; A2, A16 |
| AC-5.x, BR-J11 | Decisions 2 and 7; A4, A13, A20; the tour's `newSession` behaviour |
| AC-6.x, BR-J12 | Decisions 5 and 10 |
| AC-7.x, BR-J14 | Decision 9; A26 |
| AC-2.2, edge cases on origins | A1; one database and one Clerk instance for local, sit, qat and uat |

## 9. Open questions for the owner

None. Q1 to Q3 were answered on 2026-12-01 (decisions 9, 8 and 7). Defaults the owner may still want to
look at: A10/A11 (Collection's empty state is text only), A24 (label capitals) and A26 (v3 or v4 for the
note).

## 10. Owner feedback round 1 (2026-12-01)

The owner's decisions after seeing the build (`811c2c2`). They are settled. No analyst pass was
run; the tech lead recorded this delta with the spec addendum
([`join-from-collection.md` section 13](join-from-collection.md#13-owner-feedback-round-1-2026-12-01)).
Where this section differs from sections 0 to 9, it wins.

### 10.1 Decisions

- **11. Phone tab bar.** At 640px and below, one full-width floating pill: Home · Collection · History ·
  New. Icon over label, icons larger than before, Hati's own tab icons. The active tab has a grey rounded
  background with a green icon and label. New is the + inside the pill, replacing the separate floating
  +. While the menu is open its icon is × and its label stays "New". The Collection count badge stays.
- **12. The New menu.** A rounded card above the bar, right-aligned with it. Rows are separated by thin
  dividers, and each has a coloured icon, a bold title and a muted subtitle: **Session** / "Log what
  everyone spent" (starts a new session) and **Collection** / "Track a shared bill" (opens the
  paste/upload dialog).
- **13. Rename.** "Join a session" becomes **"New Collection"** everywhere: desktop Collection's nav
  button "+ New Collection", Home's empty-state second button "+ New Collection", the dialog title "New
  Collection" with "Track a shared bill" under it, and the What's new note.
- **14.** Desktop is otherwise unchanged. Dialog behaviour, join outcomes and every close or focus rule
  are unchanged.

### 10.2 Superseded

| Was | Now |
|---|---|
| A20 (the + is "New or join a session", its icon never changes) | AC-8.4, AC-8.6 |
| A24 (labels "Join a session" and "New session") | Decision 13; AC-1.1, AC-1.6, AC-1.9, AC-8.5 below |
| AC-1.1 | Given desktop on Collection, then the nav row's action slot shows **"+ New Collection"** where "+ New Session" was, in the same primary style. It has no icon and no `data-tour`. |
| AC-1.5 | As before, with "+ New Collection" in place of "Join a session". |
| AC-1.6 | As before, but the secondary button reads **"+ New Collection"**. |
| AC-1.8 | As before: no "+ New Collection" anywhere in a practice guide. |
| AC-1.9 | As before, but the dialog is titled **"New Collection"**, with **"Track a shared bill"** directly under the title and above the existing hint line. It opens from desktop Collection's "+ New Collection", Home's "+ New Collection" or the phone menu's Collection row. |
| AC-5.1 | Given a phone on Home (with drafts), Collection or History, when I tap New, then the menu (AC-8.5) opens above the bar, New's icon turns to ×, and nothing else happens. |
| AC-5.2 | When I tap **Session**, then the menu closes and the New Session dialog opens. |
| AC-5.3 | When I tap **Collection**, then the menu closes and the dialog from AC-1.9 opens on the current tab. |
| AC-5.4 | As before, with "New" in place of "+". New's icon is back to + once the menu closes. |
| AC-5.5 | As before, except New is announced **"New session or collection"** while it opens the menu. The menu is labelled **"New"**, and each item is named by its title and described by its subtitle. |
| AC-5.6 | Given the menu at 360 x 740 and 375 x 667, then it is fully on screen, at least 16px from the side edges, at least 8px above the tab bar, each row at least 38px tall, clear of the dev tools icon, above the page and under any dialog. |
| AC-5.7 | As before, with Collection's slot "+ New Collection". |
| AC-5.9, AC-5.10 | As before, with "New" in place of "+". New shows no × (no menu opens). |
| AC-5.11 | Given an empty Home on a phone, then the bar has the three tabs and no New (as the + before it), and the empty state shows "+ New Session" and "+ New Collection". |
| AC-5.13 | As before: `data-tour="new-session"` is on New (the same element as before), desktop Home's "+ New Session" and Home's empty-state "+ New Session". The menu, its rows and both "+ New Collection" buttons carry none. `nav-home`, `nav-collection` and `nav-history` stay on the tabs. |
| AC-5.14 | As before: the New menu is the only way to "New Collection" on a phone's Collection or History. |
| AC-7.1 | The note is titled **"New Collection."** with the body **"Got an invite link or a picture of its QR? On a computer, click + New Collection in Collection. On a phone, tap New and choose Collection. Then paste the link or upload the picture."** Its place and version (AC-7.2, A26) are unchanged. |
| BR-J10 | The same table, with "+ New Collection" for desktop Collection and "New menu" for the phone cells. The close rules are unchanged. |
| BR-J11 | As before, with "New" for "the phone +" and "+ New Collection" for "Join a session". |

### 10.3 New acceptance criteria: the phone tab bar

- **AC-8.1** Given a phone (640px and below) on Home with drafts, Collection or History, then the tabs and
  New sit in one pill, 16px from the left, right and bottom edges (plus the safe-area insets), in four
  equal parts, each an icon over a one-line label. Given an empty Home, then the pill holds the three
  tabs only.
- **AC-8.2** Given the bar at 360px, then every label shows in full on one line and nothing scrolls
  sideways.
- **AC-8.3** Given the active tab, then it has a grey rounded background with a green icon and label.
  The other items have no background, and keyboard focus still shows a ring on every item.
- **AC-8.4** Given the menu is closed, then New shows a + over "New". Given it is open, then New shows a
  × over "New".
- **AC-8.5** Given the menu is open, then it is a rounded card, right-aligned with the bar, with two rows
  divided by a thin line. Each row has a coloured icon, a bold title and a muted subtitle: "Session" /
  "Log what everyone spent", then "Collection" / "Track a shared bill".
- **AC-8.6** Given claims waiting on Collection, then the count badge shows on the Collection tab's icon,
  with the same text and announcement as before.
- **AC-8.7** Given the end of any page under the bar (Home, Collection, History), then it scrolls fully
  clear of the bar.
- **AC-8.8** Given desktop (641px and up), then the nav row looks and behaves as at `811c2c2` apart
  from the AC-1.1 label. Given a session's tabs or a practice guide at any width, then their tab bar
  looks as before.
- **AC-8.9** Given the first-run tour or its replay at phone width, then step 1 still highlights
  "+ New Session" on the empty Home, steps 6 and 7 highlight the Collection and History tabs in the new
  bar with their tooltips on screen, and New starts the tour's session directly.

**Total after round 1:** 69 + 9 = 78 acceptance criteria.

## 11. Owner feedback round 2 (2026-12-01)

The owner's words: "remove the + New Collection in the Home tab if it is empty. If the Collection tab
is empty, put the New Collection in the middle too just like how it is in an empty Home tab."

**Supersedes:** AC-1.6 and AC-5.11 (including their round 1 wording) lose "+ New Collection" from
Home's empty state; A10 no longer holds for "Nothing to collect yet". An empty Home shows "+ New Session"
only, at both widths.

- **AC-9.1** Given an empty Home, at either width, then the empty state shows "+ New Session" only, and
  there is no "+ New Collection" and no `home-join` anywhere on Home.
- **AC-9.2** Given an empty Collection with no finished session at all ("Nothing to collect yet"), when
  joining is offered, then a centred "+ New Collection" button sits under its text, in the same primary,
  large style as Home's "+ New Session". It opens the same New Collection dialog as the nav button and
  the phone menu's row.
- **AC-9.3** Given that dialog, or a join flow it started, ends without landing on a session, then
  focus goes back to the empty-state button (`collection-join`).
- **AC-9.4** Given desktop and an empty Collection ("Nothing to collect yet"), then the nav slot's
  "+ New Collection" is hidden, so there is one button on screen, as Home's nav "+ New Session" is hidden
  while Home is empty. It is back as soon as a finished session exists, and while "All settled" shows
  (that empty state has no button).
- **AC-9.5** Given a phone and an empty Collection, then the tab bar keeps New, whose menu offers
  Session and Collection, and the empty-state button shows as well.
- **AC-9.6** Given the first-run tour or its replay, the profile or sessions still loading or failed, or
  a practice or guide screen, then the empty-state button is not shown, exactly when the nav button isn't
  (`joinOffered`).
- **AC-9.7** Given the button, then it carries no `data-tour`, and Collection's guide practice screens
  show no change.
- **AC-9.8** Given the empty-state text, then it stays "Finish a session, or join one you were invited
  to, and it will show up here." (A11); it still reads right beside the button.

**Developer assumption (R6):** on a phone, an empty Collection shows New in the bar and the
empty-state button too, because New also offers Session. Hiding the bar's New there would remove that
way to start a session.

**Total after round 2:** 78 + 8 = 86 acceptance criteria.
