# Requirements: redesign stage 1, Base

Status: ready for the tech lead. The owner's answers are in section 11. Branch
`feature-redesign`. Sources: the owner's approved plan and drawings (2027-01-02), and the architect's
brief, [`redesign-architecture.md`](redesign-architecture.md) ("the brief"). Both are settled and are
cited here, not repeated.

Stage 1 changes how Hati looks everywhere and replaces the account menu. Nothing changes in money,
saved data, the API or addresses.

## 1. Problem and outcome

**Problem.** The approved look can't be built one page at a time until the parts every page shares
exist: colours, font, buttons, fields, chips, the pop-up box, the logo and the bars. The account menu
is also Clerk's own, so it can't be given Hati's look or words.

**Outcome.**
- Every screen has the new colours, font and small parts. Screens whose own stage hasn't come keep
  today's layout and stay fully usable on a phone and a computer.
- The logo, tab icon, both bars, New on the phone, notifications and the account menu match their
  drawings.
- Nothing anyone could do before stage 1 is missing after it.

## 2. Terms and how to check

- **Phone** is 640px wide or less, **desktop** 641px or more. Unless a criterion says otherwise,
  check at 390 x 844 and 1280 x 800.
- **Old screen:** one whose own stage hasn't come: Home, Collection, History, a session's three
  tabs, a finished session, and every pop-up.
- **Cream** `#eef2ef`, **coral** `#ffb4a3`, **bright green** `#55b488`, **dark green** `#17352a`,
  **raised** `#2b3430`. The other values are in the brief, 4.1.
- **[S]** is styling only. **[N]** is new behaviour. **Proposed** means the drawings don't show it and
  it follows from what they do show. The owner can change any proposed point at the build check.
- Use a test account's own data, never real people's sessions.

## 3. Today, where it matters (from the code)

Points marked **(!)** are traps.

- **Account menu:** Clerk's `<UserButton>` in `src/components/layout/Header.tsx`. Profile, Friends,
  Tutorials, Manage account, Sign out. On the loading screen only the last two. It shows the
  account's photo.
- **Signing out (!):** unsaved work in Expenses and a save still on its way each make the browser ask
  before the page is left (`ExpensesPage.tsx:73`, `useServerSessions.ts:364`). In Clerk's published
  source the sign-in is ended **before** the page is left, so the browser's question comes too late:
  staying would leave you on a page that can no longer save. Read from the source, not tried in a
  browser.
- **Notifications** (`NotificationBell.tsx`): opens under the bell, takes focus, and closes on
  Escape, a tap outside, or focus leaving. During the tour and practice the bell has no badge and does
  nothing.
- **Bars:** one element per tab, moved by CSS. Folding rules are in `useCollapsingNav.ts`, from
  [`collapsible-nav-requirements.md`](collapsible-nav-requirements.md).
- **Dropdowns:** there are three, all the browser's own `<select>`: Paid By, and Friend and As in Share
  with members.
- **`ConfirmDialog.module.css`** is used by 18 components, so restyling it restyles nearly every
  pop-up. `OnboardingDialog.module.css` is a separate copy (!).

## 4. User stories and acceptance criteria

### A. The whole app

**US-B1 [S]** As anyone using Hati, I want one look on every screen, so that the app feels like one
thing while the rest of the redesign is being built.

- **AC-B1.1** Given any screen, signed in or out, when it is shown, then its colours are the brief's
  4.1 values, and no old grey, old green, white box or glossy fill is left. That includes Clerk's sign-in
  screens and its Manage account pop-up, which get basic colours only.
- **AC-B1.2** Given any screen, when its text is shown, then it is in Familjen Grotesk, digits line up
  in columns, and the page asks Google for nothing. If the font fails to load, text shows in the
  system font and everything still works.
- **AC-B1.3** Given a saved QR picture, when it is downloaded, then its words are in the new font, the
  code is still black on white, and it still scans. If the font isn't ready, the picture still saves.
- **AC-B1.4** Given a desktop wider than 1168px, when any page is shown, then its content is up to
  1168px wide and centred (today 960px).

**US-B2 [S]** As someone in the middle of a trip, I want screens that haven't been redesigned yet to
keep working, so that no stage gets in my way.

- **AC-B2.1** Given each old screen at 320, 390, 641, 800 and 1280px, when it is filled with data, then
  nothing overlaps, is cut off or pushes the page sideways. Tables that scroll inside themselves today
  still do.
- **AC-B2.2** Given each old screen, when its usual tasks are done start to finish (add a member, log
  each kind of item, edit one, finish a session, record, confirm and undo a payment, share, join), then
  each works as before, with the same questions and messages.
- **AC-B2.3** Given old layouts that can't hold the drawn sizes, then the compact sizes in BR-B2 are
  used, and nowhere else.

**US-B3 [S]** As someone answering a question, I want every pop-up in the same box, so that I know
where the answers are.

- **AC-B3.1** Given any pop-up, when it opens, then the page behind is darkened and the box is as
  drawn: a strip with the title (28px, phone 24px) and message (17px), and the answers as halves along
  the foot, 4px apart and at least 64px tall. It is at most 480px wide, and 8px from each side on a
  phone. An old pop-up that is wider than 480px today keeps its width until its stage.
- **AC-B3.2** Given a question that deletes or discards, then that answer is coral and on the right,
  and the way back is raised grey and on the left. **Focus still starts on the way back**, as today.
  Today the way back is the filled button, so this swaps the emphasis and not the safety.
- **AC-B3.3** Given any other question, then the main answer is cream and on the right.
- **AC-B3.4 (Proposed)** Given one answer, it fills the foot. Given three, they sit side by side on
  desktop and stack full width on a phone, in today's order. An answer that can't be used yet has the
  disabled look in AC-B4.3.
- **AC-B3.5** Given a pop-up taller than the screen, then its middle scrolls and its title and answers
  stay on screen, wherever that is true today. A phone keyboard never covers the field being typed in.
- **AC-B3.6** Escape, a tap outside and where focus returns are unchanged for every pop-up. What is
  inside an old pop-up keeps its layout until its stage.

### B. Small parts

**US-B4 [S]** As anyone using Hati, I want buttons that look alike and show what state they're in, so
that I know what I can press.

- **AC-B4.1** Each kind looks like this:

| Kind | Look | Used for |
|---|---|---|
| Main | 56px tall, 19px text, cream, dark text | The one main action of a page |
| Second choice | Same size, 1.5px `#6d7872` outline | The action beside it |
| Small | 48px tall, 17px text, outlined, or cream when it is the main action of its row | Rows and cards |
| Deletes | Coral, text `#2a120b` | The press that deletes |
| Opens a delete question | Outlined, coral text | "Delete session" on a page |
| Text link | At least 44px tall, 16px, underlined. Coral if it removes | Today's quiet buttons |
| Back link | Muted, no underline | "Back to …" |
| Only an icon | 48px outlined circle when it stands alone. In a row, a 44 x 44px area with no outline. Coral if it removes | Edit, remove, close |
| On bright green | Outline or fill in `#0b1812` | Buttons on a green strip |

- **AC-B4.2** States. Only Main and Second choice are drawn in full, so the rest of the table is
  **proposed**:

| State | Main, Small cream | Outlined | Coral | Link, icon |
|---|---|---|---|---|
| Hover (mouse only) | Opacity .86 | .86 | .86 | .86 |
| Pressed | `#cfd8d3`, shrinks to 97% | Raised fill, 97% | 97% | 97% |
| Keyboard focus | Ring, BR-B3 | Ring | Ring | Ring |
| Disabled, busy | Raised fill, muted text | Same outline, muted text | Raised fill, muted text | Muted text |
| Selected | Not used | Cream fill, dark text | Not used | Not used |

- **AC-B4.3** Given a disabled or busy button, then its words stay at 4.5:1 or better (today it fades to
  42%) and a press does nothing. Whether it can take focus stays as it is today for each button.
- **AC-B4.4** Given reduced motion, then pressing changes opacity to .85 and nothing moves.

**US-B5** As someone typing an expense, I want fields that are easy to hit and read, so that I make
fewer mistakes.

- **AC-B5.1 [S]** Text and price boxes:

| State | Look |
|---|---|
| Empty | 54px tall (56px in a pop-up), corners 16px, `#101312` with a 1.5px `#6d7872` outline, example text muted |
| Hover | No change (**proposed**) |
| Typing in it | 2.5px bright green outline, green caret |
| Filled | 18px semi-bold text, × at the right to clear it, on the boxes that have a clear button today |
| Needs fixing | 2px coral outline, and the message in coral, 16px, 6px below |
| Needs fixing, typing in it | The coral outline at 2.5px, the message stays (**proposed**) |
| Disabled, read-only | No outline, raised fill, muted text, no × (**proposed**) |

- **AC-B5.2 [S]** Labels sit above, 16px, semi-bold and muted, 7px from the box.
- **AC-B5.3 [S]** The × replaces today's circular arrow. Its area is 44 x 44px, except in order lines
  (BR-B2). It keeps its own spoken name for each box ("Clear item name") and stays out of the Tab order.
- **AC-B5.4 [S]** No field gains a check or a message it doesn't have today.
- **AC-B5.5 [S]** Text typed on a phone is never under 16px, so an iPhone doesn't zoom in.
- **AC-B5.6 [S]** A closed dropdown looks like a text box with a 22px arrow. The open list is
  the phone's or browser's own (section 11).
- **AC-B5.7 [N]** Given a date, when its box isn't being typed in, then it reads "January 2, 2027" with a
  calendar icon at both widths (today a computer shows its own short form). A click or tap anywhere in
  the box opens the calendar.
- **AC-B5.8 [N] (Proposed)** Given the date box has keyboard focus on a computer, then it shows the
  browser's own date text while focus is in it, because typed digits would otherwise be invisible. With
  no date it reads "Select a date", as today on a phone.

**US-B6 [S]** As someone choosing people or options, I want to see at a glance what is picked.

- **AC-B6.1** Rows are at least 48px tall with 18px text, and the whole row can be pressed.

| State | Tick box (26px) | One-of-several circle (26px) | Two-way switch |
|---|---|---|---|
| Off | 1.5px outline | 1.5px outline | Muted text, no fill |
| On | Bright green, dark tick | Thick green ring, dark centre | Cream fill, dark text |
| Hover (proposed) | Opacity .86 on the row | Same | Same, on the unpicked side |
| Pressed (proposed) | No shrinking | Same | Same |
| Focus (proposed) | Ring round the box | Ring round the circle | Ring inside the option |
| Disabled (proposed) | Row at .55 | Row at .55 | Not used today |
| Some of several (proposed) | Green box with a dash, if "select all" shows that today | Not used | Not used |

- **AC-B6.2** The switch's track is `#101312` on a strip and `#1a1f1d` straight on the page. Its options
  are 46px tall, and on a phone it fills the width.
- **AC-B6.3** Given a switch label too long for its half, as "Before Deductions" is on a phone, then its
  text drops to 16px and after that wraps. It is never cut off.
- **AC-B6.4** What each control is to a screen reader, and its keys, are unchanged.

**US-B7 [S]** As someone adding friends to a session, I want each name in a clear chip.

- **AC-B7.1** Chips are 46px tall, 8px apart, and wrap onto new lines.

| Chip | Look |
|---|---|
| Group member | Raised fill, × in a 44 x 46px area, spoken as "Remove" and the name |
| Who shared it, off | Raised fill, empty 24px tick box |
| Who shared it, on | Same fill, green tick box |
| The rest when everyone is ticked | Ticked, faded, and can't be changed, as today |
| Hover, pressed, focus (proposed) | Opacity .86; the × alone shrinks to 97%; ring round the chip, or round the × |
| No members yet | Today's line of text, unchanged |

- **AC-B7.2** Given a name longer than the line, then it ends in "…" on one line, the × stays visible,
  and the whole name is still read out.
- **AC-B7.3** The faded chips are at .55, not the drawn .5, and the empty tick box on a chip is
  outlined in `#7c8781`, not `#6d7872`. Both are small changes that reach the contrast in BR-B4.
- **AC-B7.4** The "Who paid" chips are left for stage 3, the first that could use them. One drawing shows
  who paid as chips and another as a dropdown, and that stage settles which.

**US-B8 [S]** As someone with many tabs open, I want to recognise Hati by its mark.

- **AC-B8.1** The slipped halves replace the old mark everywhere the app shows it: cream and green on
  dark, `#0b1812` and `#2f7d5b` on white, `#0b1812` and `#eef7f2` on bright green. The statement keeps
  the old one until stage 6.
- **AC-B8.2** The browser tab icon is clear at 16px and uses the light pair when the browser is dark and
  the dark pair when it is light.
- **AC-B8.3** Given Hati is added to an iPhone's Home Screen, then its icon is the mark on `#101312`,
  about two thirds of the tile wide, named "Hati". It opens in the browser as today. Someone who added
  Hati before keeps the old icon until they remove it and add it again.

### C. Menus

**US-B9 [S]** As someone on a computer, I want the tabs in the top row, so that more of the page is
mine.

- **AC-B9.1** Given desktop, when Home, Collection, History or a session is open, then one row holds the
  logo and "Hati" on the left, the tabs in the centre (Home, Collection, History, or Expenses,
  Breakdown, Summary), and the bell and account button on the right. The line "Track shared purchases
  and see who owes what." is gone from it. The row scrolls away with the page, as today.
- **AC-B9.2** Tabs are 44px tall with 18px text. The open one has a `#262e2a` fill and cream text, the
  others are muted. Hover is .86 opacity and focus is a ring (**proposed**). Collection's count is a
  cream badge: none at 0, "99+" above 99.
- **AC-B9.3** At every width from 641 to 800px, nothing in the row touches, wraps or scrolls sideways.
  Gaps shrink first, then the tabs' side padding. Text stays 18px.
- **AC-B9.4** "New session" on Home and "New collection" on Collection stay at the right, in a row of
  their own below the top row, until stages 2 and 4. Where that row would be empty, it takes no space.
- **AC-B9.5** Tab goes through the bell, account, tabs, then page. The tabs come after the account
  button although they're drawn before it. That is accepted: each control is still reached once, and
  nothing is rendered twice.

**US-B10 [S]** As someone on a phone, I want the bar as drawn, so that the tabs are easy to hit.

- **AC-B10.1** Given a phone, then the bar is joined to the bottom edge, the full width of the screen,
  with its two top corners rounded to 28px. It replaces today's floating pill and is taller, about 88px
  instead of 60px. The owner confirmed this on 2027-01-02, in place of the slimmer size agreed on
  2026-12-03. The 20px under the items is where an iPhone's home line goes: that space grows to the
  phone's own safe area when it is larger, and is never added on top of it.
- **AC-B10.2** Each item has a 23px icon over a 14px label and is at least 58px tall. The open page's
  icon sits in a cream pill. The same items show as today: Home, Collection, History and New, no New
  on an empty Home, and Expenses, Breakdown, Summary in a session. Collection's count is green.
- **AC-B10.3** The end of every page can be scrolled at least 16px clear of the bar, and folding or
  unfolding never moves the page.

**US-B11** As someone scrolling on a phone, I want the folded bar to say where I am.

- **AC-B11.1 [N]** Given the bar has folded, then a centred pill, 22px from the bottom and at least 58px
  tall, shows the mark and the open page's name. It replaces today's round button.
- **AC-B11.2 [N]** Given payments are waiting for you, then on Home, Collection and History the pill
  shows their number ("99+" above 99) in a cream badge, in place of today's green dot. In a session
  there is no number.
- **AC-B11.3 [N]** The pill is spoken as "Home. Show the menu, 1 payment waiting in Collection" ("3
  payments …", and the full number above 99), "Home. Show the menu" when nothing waits, and "Summary.
  Show Expenses, Breakdown and Summary" in a session.
- **AC-B11.4 [S]** When it folds and unfolds, what keeps it open, where focus goes, and no animation
  under reduced motion are all unchanged.

**US-B12** As someone on a phone, I want New to show both choices clearly.

- **AC-B12.1 [S]** Given New is pressed, then the page dims behind the bar, and a box 10px above the bar
  and 8px from the sides shows two halves side by side: green "Session / Log what everyone spent" and
  grey "Collection / Track a shared bill".
- **AC-B12.2 [N]** While it is open, the bar's New reads **Close** with an × in the cream pill, and is
  spoken as "Close".
- **AC-B12.3 [N] (Proposed)** Left and Right move between the halves, since they're now side by side. Up,
  Down, Home and End still work.
- **AC-B12.4 [S]** What opens and closes it, where focus goes, and New opening the session box straight
  away when Collection isn't offered are all unchanged.

**US-B13 [N]** As someone signed in, I want my own things in one Hati menu.

- **AC-B13.1** The account button is a 34px outlined circle in a 44 x 48px area, spoken as "Account". It
  shows the first letter of your Hati name, or of your email if there is no name. The account photo is
  no longer shown. While the menu is open the button has a raised fill.
- **AC-B13.2** The menu shows, in this order:

| Row | Note under it | Opens, in stage 1 |
|---|---|---|
| Your letter in a green circle, name, email | | Nothing, it isn't a button |
| Profile | Your name and how you get paid | Today's Profile pop-up |
| Friends | Requests and saved contacts | Today's Friends pop-up |
| Tutorials | The tour and a guide for each tab | Today's Tutorials pop-up |
| Manage account | Email and password | Clerk's own pop-up |
| Sign out | | US-B14 |

- **AC-B13.3** It opens under the button: 340px wide on desktop, 8px from both sides on a phone. The
  page isn't dimmed. Rows are strips with no icons.
- **AC-B13.4** Opening moves focus to the menu. Tab goes through the rows, and Enter or Space presses
  one.
- **AC-B13.5** Escape, a second press of the button, or a tap outside closes it and returns focus to the
  button. That tap does nothing else. Focus moving out of the menu, the page changing (Back included), or
  the tour or a guide starting also closes it. It is never open at the same time as notifications.
- **AC-B13.6** Given a row is pressed, then the menu closes before the pop-up opens, and closing the
  pop-up returns focus to the account button.
- **AC-B13.7 (Proposed)** Given no Hati name yet, or the profile is still loading or couldn't be loaded,
  then the email takes the name's place and there is no second line. When the name arrives, it
  appears without closing the menu. An account with no email either shows just "Account".
- **AC-B13.8 (Proposed)** Given a long name or email, then each stays on one line and ends in "…". The
  box never gets wider, and the full text is still read out.
- **AC-B13.9 (Proposed)** Given a short screen, such as a phone on its side, then the menu stops 16px
  from the bottom edge and scrolls inside itself.
- **AC-B13.10** Given "Loading your sessions…", then the menu has the same top part (AC-B13.7),
  **Manage account** and **Sign out**, in the same words. Profile, Friends and Tutorials are left out, as today,
  because there is nothing to open them over. If loading ends while it is open, the three rows appear
  and focus doesn't move. (Stage 2's loading screen has no top row, so this lasts one stage.)
- **AC-B13.11** Given the first-run tour or a practice is running, then the button is shown, can take
  focus, is announced as unavailable, and does nothing (brief, section 14, Q9).
- **AC-B13.12 (Proposed)** States: hover .86, pressed `#2b3430` with no shrinking, focus a ring inside
  the row.

**US-B14 [N]** As someone with unsaved items, I want Hati to ask before it signs me out, so that I don't
lose them. The owner confirmed this (section 11).

- **AC-B14.1** Given unsaved items or an open edit in Expenses, when Sign out is pressed, then today's
  "Leave without saving?" box opens with its usual message, Stay and Discard and leave. You are still
  signed in while it is open.
- **AC-B14.2** Given Stay or Escape, then nothing changes, the work is still there, and focus is on the
  account button. Given Discard and leave, then you are signed out and the browser doesn't ask again.
- **AC-B14.3** Given only a change that hasn't reached the server yet, then the same box opens with "Your
  last change is still being saved."
- **AC-B14.4** Given nothing is unsaved, then Sign out asks nothing and lands on the sign-in screen, as
  today.
- **AC-B14.5 (Proposed)** While signing out, the row reads "Signing out…" and can't be pressed twice. If
  it fails, the row returns and a line below says "Couldn't sign out. Check your connection and try
  again."

**US-B15** As someone waiting to be paid, I want the same notifications in the new look.

- **AC-B15.1 [S]** The panel has a "Notifications" heading strip and one strip per notification: 420px
  wide on desktop, 8px from both sides on a phone. Unread ones are dark green with a light green dot and
  bold text, and read ones are grey. It scrolls inside itself when long.
- **AC-B15.2 [S]** Friend requests keep Accept and Decline, 48px tall, side by side under the text. Once
  answered, the line that replaces them today shows in the same strip.
- **AC-B15.3 [S] (Proposed)** Loading, nothing yet, and "Couldn't load notifications." with Try again
  (Small button) each fill one grey strip under the heading. A message under a notification, such as its
  session no longer being in Collection or History, shows inside that notification's strip.
- **AC-B15.4 [N]** Two things change, both because the drawing shows them: the badge is cream instead of
  red, and the bell is spoken as "Notifications, 2 new" instead of "2 unread". "9+" above nine stays.
- **AC-B15.5 [S]** Everything else is unchanged: when notifications are marked read, unread strips
  staying green until the panel closes, what each one opens, the question about unsaved work, the newest
  50, keys and focus, and the bell doing nothing in the tour and practice.

### D. Everywhere

**US-B16 [S]** As someone new, I want the tour and guides to keep pointing at the right things.

- **AC-B16.1** The first-run tour, the Expenses guide and the Collection guide run start to finish, by
  Next and by Back, at 390 and 1280px. Every step's highlight is round its target and its box is on
  screen.
- **AC-B16.2** No `data-tour` name is moved, renamed or duplicated, and the New session button stays one
  element at every width (brief, 4.3 and 8.1).
- **AC-B16.3** No step's words change, because none names a control that stage 1 renames.
- **AC-B16.4** The guide box gets the new colours and font and keeps its layout until stage 6. Its Next
  button has dark text `#0b1812`, because its default white is 2.5:1 on the new green.
- **AC-B16.5** The phone bar stays unfolded through the tour and practice.

**US-B17 [S]** As someone with weak eyesight, or using only a keyboard, I want everything to stay
readable and reachable.

- **AC-B17.1** Text contrast, touch sizes, focus and reduced motion meet BR-B3 to BR-B6 on every screen,
  old ones included.
- **AC-B17.2** At 200% browser zoom on a 1280px window, nothing is lost or overlaps.

## 5. Rules

- **BR-B1 Nothing else changes.** No amount, rounding, saved record, permission, address, API answer or
  order of steps.
- **BR-B2 Compact sizes.** Where an old layout can't hold the drawn size, a control may be 44px tall with
  16px text and 10px corners. Allowed in: items waiting to be saved, Breakdown's table, order lines, shared,
  discount and charge rows, each payor's amount, and the buttons inside
  Collection cards. The × in order lines stays 24px wide, as today, until stage 3. The spec lists every
  use.
- **BR-B3 Focus ring.** 3px wide, 3px out: cream on dark surfaces, `#0b1812` on bright green. Where there
  is no room outside (halves, menu rows, switch options, the phone bar), it is drawn inside in the
  control's own text colour. **The drawings' rule can't be used as it is:** it takes the button's own text
  colour, which puts a dark ring on a dark page round every cream or coral button.
- **BR-B4 Contrast.** Text is at least 4.5:1. Outlines and icons needed to use a control are at least
  3:1.
- **BR-B5 Touch.** Anything that can be pressed has an area of at least 44 x 44px on a phone. The only
  exception is the order-line × in BR-B2.
- **BR-B6 Motion.** Shrinking on a press is the only movement stage 1 adds. With reduced motion on, it and
  the bar's fold don't animate. Hover looks apply only where there is a mouse.
- **BR-B7 Text on bright green** is `#0b1812`. Quieter text there is `#123325` (5.4:1), as drawn.
- **BR-B8 Amber and blue** stay only where old screens use them today (brief, 4.1).

## 6. Wording, old to new (this stage only)

| Where | Old | New |
|---|---|---|
| Home button and empty Home | + New Session | New session, with a plus icon |
| Title of its box | New Session | New session |
| Collection button and empty Collection | + New Collection | New collection, with a plus icon |
| Title of its box | New Collection | New collection |
| Phone bar, New while open | New | Close |
| Top row | Track shared purchases and see who owes what. | Removed (it stays on the sign-in screen) |
| Account menu | No notes | The notes in AC-B13.2 |
| Bell, spoken | Notifications, 2 unread | Notifications, 2 new |
| Folded bar, spoken | Show navigation, 2 payments to confirm | Home. Show the menu, 2 payments waiting in Collection |
| Folded bar in a session, spoken | Show session tabs | Summary. Show Expenses, Breakdown and Summary |
| Signing out | None | Signing out… / Couldn't sign out. Check your connection and try again. / Your last change is still being saved. |

Spoken names follow the visible words. Every other word waits for its page's stage, so that a guide
and its page change together: Equal Split, Custom Amounts, One Payor, Multiple Payors, All Members,
Paid By, + Add Item, Fill Remainder, Clear All, and "(₱)" in labels. Notes already shown in What's new keep
their words.

## 7. Worst cases

| Case | What must happen |
|---|---|
| 320px phone | Four bar items fit without cutting a label. In New's box, the halves' titles drop to 20px so "Collection" fits (proposed) |
| 641 to 800px | AC-B9.3, with "99+" on Collection, and in a session |
| 60-character name, long email with no spaces | One line with "…" in the account menu and chips. Wraps in pop-up titles, messages and notifications, never wider than the box |
| One-letter name, or one starting with an emoji or a letter like Ñ | The circle shows that whole first character |
| 120 payments waiting, 12 notifications | "99+" and "9+" seen, full numbers spoken |
| 50 notifications, or a phone on its side | The panel scrolls inside itself and the page behind stays reachable |
| 20 members | Chips wrap and nothing is hidden |
| Five members with seven-figure amounts in Breakdown | No wider than today, and scrolls inside itself |
| Pop-up with a long name in its title | Wraps, and the answers stay on screen |
| Answers too long for a half at 320px ("Discard and leave") | Wraps to two lines, and both halves stay the same height |
| Slow or blocked font | System font first, then the new one, with nothing jumping out of place |
| Sign out while offline | AC-B14.5 |
| Two tabs, signed out in one | The other goes to sign-in, as today |

## 8. Scope

**In:** the nine items of stage 1 in the plan, and what the brief's sections 3.2, 3.4, 4 and 11 put in
stage 1.

**Out, with the stage that brings it:**
- New layouts and headings for Home, History and the loading screen (2), everything inside a session
  (3), Collection (4).
- "Who paid" chips, the ₱ inside price boxes, "Optional" in an empty due date, and "Enter a price above
  zero." (3). The ₱ has to arrive together with the labels that carry it today.
- Full pages and new addresses (3 and 5), Clerk's screens beyond basic colours (5).
- Tutorials, What's new, guide boxes' layout, the statement (6).
- An install prompt, offline use, or a light theme.

## 9. What to look at on your Mac

1. Home, Collection, History and one session in a wide window: tabs at the top centre, nothing left in
   the old green or grey.
2. Drag the window slowly narrower, until the tabs drop to the bottom. Nothing should overlap on the
   way.
3. In a phone-sized window: the new bar, scrolling down to fold it, tapping it open, and New.
4. The account menu. Open each row, then press Escape.
5. Add an item in Expenses, don't save it, and press Sign out. Hati should ask first.
6. Notifications, with a friend request if you have one.
7. Delete a test session, as far as the question: two halves, the coral one deletes.
8. Press Tab through a page. You should always see where you are.
9. Tutorials, then the first-run tour and both guides.

On your iPhone, once it's on `sit`: the bar against the bottom edge, no zoom when you tap a field, the
calendar opening from the date box, and Add to Home Screen.

## 10. For the tech lead

**Additions to the brief.** None blocks the work.
- Its token table has no new value for some names. Proposed: `--accent-text: #8fd9b5`,
  `--accent-strong` the same as `--accent` (the drawings are flat), `--danger: #ffb4a3`,
  `--danger-bg: #2a120b`, `--shadow-md: 0 24px 70px rgba(0, 0, 0, 0.6)`, and a new one for `#123325`.
- Hand-written colours its list misses: `NotificationBell.module.css:45`,
  `ConfirmDialog.module.css:16`, `OnboardingDialog.module.css:16`, `LineRow.module.css:45`,
  `CollectionCard.module.css:376`, `BreakdownTable.module.css:219`, and
  `ItemStagingList.module.css:135` (blue).
- The brief (3.2) asks for the `↺` symbol in `ItemModeFields.tsx` to become a drawn icon. It is only in a
  code comment there, so nothing on screen needs changing.
- The `role="tab"` marks must stay: the tour's tab lock and the folding code both look for them.

**Tests that pin what changes here,** to be updated and not deleted: `NavTabs.test.ts`,
`collapsingNav.test.ts` (sizes, the dot, both names, the 92px clearance), `PlusMenu.test.ts`,
`NotificationBell.test.ts`, `HomePage.test.ts`, `CollectionPage.test.ts`,
`JoinSessionDialog.test.ts`, `ClearableInput.test.ts`, `OwnerPill.test.ts`, and `global.test.ts` (13px on
desktop). `docs/mobile-breakpoints.md` describes the old bar and changes too.

**Risks.**

| Risk | Covered by |
|---|---|
| The account menu replaces a working one on every screen | US-B13, US-B14, and both tried signed in on `sit` |
| Larger parts break an old layout | AC-B2.1, BR-B2, section 7 |
| The top row just above 640px | AC-B9.3 |
| The taller phone bar covers the end of a page or New's box | AC-B10.3, AC-B12.1 |
| A pop-up not using the shared box is missed | AC-B3.1, checked pop-up by pop-up |

**Where each part comes from:** US-B1 to B3 from the plan's stage 1 and the brief's 3, 4 and 11; US-B4 to
B8 from the small-parts drawings; US-B9 to B15 from the menu drawings and the brief's 9.2; US-B16 from
the brief's section 8 and the project rules.

Contrast figures were worked out from the colour values. Nothing was run, and no test, lint or build
was needed, because no code changed.

## 11. The owner's answers (2027-01-02, settled)

1. **Phone bar:** built as drawn, about 88px and joined to the bottom edge. An iPhone's home-line
   space counts as part of the bar (AC-B10.1).
2. **Dropdowns:** the closed box matches the drawing, and the open list stays the phone's or browser's
   own.
3. **Signing out with unsaved work:** Hati asks first, in its own "Leave without saving?" box
   (US-B14).
