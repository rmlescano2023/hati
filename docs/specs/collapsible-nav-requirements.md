# Requirements: Slimmer, collapsible phone nav bars

Status: ready for the tech lead. Branch `feature-collapsible-nav`, made from `main` at dc67aeb. Source:
the owner's intake of 2026-12-03. The owner's intent (section 0) is settled and is not re-opened here.
The six open questions were decided on 2026-12-03 with the analyst's recommended answers, so that
development can start without waiting (section 9). **The owner can still change any of them at the
build check.**

Phone only. Nothing changes on desktop, and nothing changes in money, data, the API, the schema or
storage.

## 0. Owner decisions (intake, 2026-12-03)

1. **Phone only** (640px and below, see [`../mobile-breakpoints.md`](../mobile-breakpoints.md)).
   Desktop is unchanged.
2. **Both phone bars:**
   - the main bar (`NavTabs`): Home, Collection, History, and the "New" item;
   - the session pill (`SessionTabs`): Expenses, Breakdown, Summary.

   They are never on screen together.
3. **Slimmer.** The main bar goes from about 72px to about 60px tall: items 58px to about 48px, icons
   24px to about 20px, labels 11px to about 10px, still icon over label. The session pill slims to
   match.
4. **Collapse.** As soon as the user scrolls down, the bar collapses into **one** centred Hati logo
   button (`HatiLogo.tsx`).
5. **Auto-expand only at the very top.** Scrolling up anywhere else keeps it collapsed. For example, on
   a long list of In Progress cards on Home it stays collapsed until the top.
6. **Tap to expand.** Tapping the logo expands the bar anywhere on the page. After that, the only way it
   collapses again is scrolling down.
7. **Morph animation.** The pill shrinks toward the centre into a round button while the tabs fade out
   and the logo fades in. Expanding reverses it. About 250 to 300ms, smooth. Reduced-motion users get
   no animation.
8. **Green dot.** While Collection has payments waiting for the viewer (the green count on the
   Collection tab today), the collapsed logo shows a small green dot.

## 1. Problem and outcome

**Problem.** On a phone the bottom bar is always fully expanded. The main bar is about 72px tall and
full width, the session pill about 66px, and with the 104px bottom clearance it takes a large share of
a 390 x 844 screen. It covers content on long pages: Home with many In Progress cards, a long Expenses
form, a long Collection.

**Outcome.**
- Both phone bars are slimmer, about 60px.
- As soon as the reader scrolls down, the bar shrinks into one small round Hati logo button in the
  centre, freeing almost the whole bottom edge.
- It comes back when the reader reaches the very top, or taps the logo.
- A green dot on the logo says when payments are waiting on Collection.
- Desktop is pixel-for-pixel unchanged.

## 2. Today (from the code)

Points marked **(!)** are traps the tech lead must design around.

- **The main bar** (`src/components/layout/NavTabs.tsx`):
  - Home, Collection and History tabs, plus "New". New is rendered in `src/App.tsx` (about lines 567
    to 600) as the `Button` with `id=PLUS_ID` and `data-tour="new-session"`.
  - Shown on top-level screens only: `TOP_LEVEL = home | collection | history`. It is not shown on
    History detail, in a session, in a guide's practice, or on the loading screen.
  - New is absent on an empty Home, because the empty state carries its own
    `data-tour="new-session"` button (`src/pages/HomePage.tsx:84`). The bar then has 3 items.
  - On a phone (`NavTabs.module.css`, the `.bar` rules) it is a full-width fixed pill:
    - left and right 16px plus the safe-area inset, bottom 16px plus the safe-area inset, `z-index: 20`;
    - 6px padding and a 1px border;
    - items `min-height: 58px`, icons 24px, labels 11px with a 14px line height;
    - so its top is 88px above the bottom edge.
  - The Collection count (`waitingCount`, "99+" above 99) sits on the icon's corner. It is announced
    as ", N payments to confirm" (`toConfirmCountLine`). It is forced to 0 while the first-run tour
    runs.
- **The session pill** (`src/components/layout/SessionTabs.tsx`):
  - Same CSS file. On a phone the `.nav` is a centred fixed pill (`.rowCentered`).
  - Tabs are `min-height: 44px` with 8px vertical padding, a 20px icon, a 2px gap and a 10px label at
    line height 1.45, so the pill is about 66px tall and its top about 82px above the bottom edge.
  - No counts.
  - It also shows in the Expenses guide, through `PracticeExpenses` and `SessionWorkspace`.
- **Offsets tied to the bar's height (!):**
  - `PageShell.module.css`: phone `padding-bottom: calc(104px + safe-area)`, the bar's top (88px)
    plus 16px.
  - `PlusMenu.module.css`: `bottom: calc(safe-area + 96px)`, the bar's top plus 8px.
  - `home/DevToolsLauncher.module.css` (dev only): `96px` in its `max-height`.
- **The PlusMenu** (opened by the phone's New):
  - a full-screen fixed backdrop at z 19 (a tap closes the menu), and the card at z 21;
  - it closes when the screen changes, when the width leaves phone width, or when focus leaves to a
    dialog;
  - scrolling doesn't close it today;
  - its keys and the dialogs it opens (New Session, Join) hand focus back to New (`focusPlus`).
- **Scroll (!):**
  - Nothing in the app listens to scroll today.
  - The app scrolls by itself in several places:
    - `window.scrollTo(0, 0)` on Back to Home, Finish to Collection, landing after a join, starting
      or ending a guide, and "Take the tour";
    - `scrollIntoView` in Collection (card arrival or open) and in `PurchaseItemCard` (after adding
      or saving an item);
    - Joyride, and `GuideTour`'s `scrollBy`, to step targets.
  - From the code, switching tabs (main or session), opening a session from a Home card, and Back from
    History detail do **not** reset the scroll. The new screen opens at the old offset, clamped to its
    height. This hasn't been confirmed in the running app. It is existing behaviour and out of scope.
- **The tour and guides (!):**
  - The first-run tour (`src/components/onboarding/steps.ts`) targets:
    - `new-session` on Home (for a new account, the empty-state button, not the bar);
    - `tab-expenses`, `tab-breakdown`, `tab-summary` (the session pill);
    - `workspace-back`;
    - `nav-collection` and `nav-history` (the main bar).
  - The Tutorials "Overview" replay (`previewTour`) runs the same tour, possibly over an account with
    long real pages, and doesn't scroll to the top first.
  - The guides target only page content, never the bars.
  - The Collection guide shows no bar at all.
  - The Expenses guide shows the session pill under Joyride's overlay (z 10000). Its `lockTabs` nudge
    finds the tab a tap landed on by the tabs' on-screen rectangles.
- **Other:**
  - The SyncBanner is sticky at the top, on Collection only. It has nothing to do with the bottom bar.
  - Dialogs use `showModal()`, so they sit in the browser's top layer, above the bar.

## 3. Terms

- **Bar:** whichever bottom bar is on screen, the main bar or the session pill.
- **Expanded:** the slim bar with its tabs (and New).
- **Collapsed:** one round Hati logo button, centred.
- **At the top:** the page's vertical scroll position is 0 or less. It goes below 0 during iOS
  rubber-band overscroll.
- **The user's own scroll:** a scroll the reader makes:
  - a touch drag, including its momentum;
  - the mouse wheel or trackpad;
  - the keys Space, Page Down, Down arrow and End;
  - dragging the scrollbar.

  A scroll the app or the browser makes by itself (scrolling to a card or a step, scroll anchoring,
  scroll restoration) is not one (Q2).

## 4. User stories and acceptance criteria

Widths: "phone" is **390 x 844 in Chrome** unless a criterion says otherwise, and "desktop" is
1280 x 800. Phone means 640px or less, desktop 641px or more.

How to check:
- **Scrolling:** use the mouse wheel or trackpad over the page. A console `window.scrollBy` is an app
  scroll, not the user's own, so it does **not** collapse the bar (Q2).
- **Reduced motion:** DevTools, Rendering, "Emulate prefers-reduced-motion: reduce", or read the
  computed `transition-duration` and `animation-duration`.
- **Data:** a long Home needs about 8 or more In Progress sessions, a long Collection several finished
  sessions, and a long Expenses page the form plus staged items. Use a test account's test data,
  never real users' sessions.

Criteria marked **(device)** need a real iPhone in Safari, because desktop Chrome can't reproduce them.

### Item 1: Slimmer bars (decision 3)

**US-1** As a phone user, I want a slimmer bottom bar, so that it covers less of the page.

- **AC-1.1** Given Home with data (New shown), when the main bar is measured, then:
  - its outer height (border to border) is 60px ±2px;
  - each item (Home, Collection, History, New) is 48px ±1px tall;
  - each icon is 20 x 20px;
  - each label is 10px, under its icon;
  - its bottom edge is 16px (plus the safe-area inset) above the bottom of the viewport.
- **AC-1.2** Given a session on any tab, when the session pill is measured, then:
  - its outer height equals the main bar's, ±2px (about 60px);
  - its tabs are 48px ±1px tall, with 20px icons and 10px labels;
  - it is still horizontally centred, with its bottom edge 16px above the bottom.
- **AC-1.3** Given either bar, then apart from the size it looks as it does today:
  - the active tab keeps its green tint and its heavier icon and label;
  - in the main bar the tabs and New stay the same width;
  - selecting another tab doesn't move the other items.
- **AC-1.4** Given Collection has 2 payments waiting and the bar is expanded, then the count sits on
  the top-right corner of the Collection icon and isn't clipped by the bar's edge. The same holds for
  "99+".
- **AC-1.5** Given an empty Home (no New in the bar), then the three tabs fill the bar at the new
  height, and nothing else changes.

### Item 2: Collapsing on scroll down (decision 4)

**US-2** As a phone user reading a long page, I want the bar out of the way as soon as I scroll down,
so that I can see more of the page.

- **AC-2.1** Given Home with data, at the top, with the bar expanded, when I scroll down 50px, then the
  bar collapses into one round Hati logo button. The button is horizontally centred in the viewport,
  and its bottom is at the expanded bar's 16px (plus safe-area) offset.
- **AC-2.2** The same as AC-2.1 on Collection, on History, and with the session pill on Expenses,
  Breakdown and Summary.
- **AC-2.3** Given the bar is collapsed, then:
  - only the logo button is visible;
  - none of the tabs, labels or New is visible or can be tapped;
  - a tap anywhere outside the logo button reaches the page under it. For example, a card that was
    under the expanded bar's left end opens.
- **AC-2.4** Given the bar is collapsed, when I keep scrolling down or scroll down again, then nothing
  changes and nothing flickers.
- **AC-2.5** Given a page too short to scroll (empty Home, empty Collection, Summary of a session with
  no purchases), when I try to scroll down, then the bar stays expanded.
- **AC-2.6** Given the bar is expanded partway down a page, when the app scrolls the page down by itself
  (for example, after Add item on Expenses the page moves to the saved-item note), then the bar stays
  expanded (Q2).

### Item 3: Expanding only at the very top (decision 5)

**US-3** As a phone user, I want the bar to come back by itself only when I'm back at the top, so that
it doesn't keep popping up while I move around a long list.

- **AC-3.1** Given Home scrolled 1500px down with the bar collapsed, when I scroll up to 100px from the
  top, then the bar stays collapsed.
- **AC-3.2** Given the same, when I scroll up to the very top (position 0), then the bar expands by
  itself.
- **AC-3.3** Given the bar is collapsed partway down, when the page reaches the top for any other
  reason, then the bar expands. Examples:
  - the content shrinks so the page can no longer scroll (closing an open Collection card on a page
    that only just scrolled);
  - the app scrolls to the top itself (Back to Home from a session, Finish).
- **AC-3.4 (device)** Given the bar expanded at the top, when I pull down past the top (rubber band)
  and let go, then the bar stays expanded throughout and doesn't collapse when the bounce settles.
  Given the bar collapsed at the bottom of the page, when I pull past the bottom and let go, then it
  stays collapsed.

### Item 4: Tapping the logo to expand (decision 6)

**US-4** As a phone user in the middle of a long page, I want to bring the tabs back with one tap, so
that I can change page without scrolling all the way up.

- **AC-4.1** Given the bar collapsed partway down Home, when I tap the logo, then:
  - the bar expands where it is;
  - the page doesn't scroll;
  - every item can be tapped.
- **AC-4.2** Given the bar expanded by a logo tap partway down, when I scroll **up** (not reaching the
  top), then it stays expanded.
- **AC-4.3** Given the bar expanded by a logo tap partway down, when I scroll **down**, then it
  collapses.
- **AC-4.4** Given the bar expanded by a logo tap, when I don't scroll for any length of time, then it
  stays expanded. There is no timer.
- **AC-4.5** Given the main bar expanded by a logo tap, when I tap New, then the PlusMenu opens above
  the bar exactly as it does at the top.
- **AC-4.6** Given the main bar expanded by a logo tap on Home, when I tap History, then History shows
  with its bar expanded (BR-9, Q1).
- **AC-4.7** The logo button's tappable area is at least 44 x 44px.
- **AC-4.8** Given the bar is collapsed, then the logo button is a circle as tall as the expanded bar
  (60px ±2px), with the Hati logo about 32px across in its centre, on the bar's own surface colour,
  border and shadow (Q5).

### Item 5: The morph (decision 7)

**US-5** As a phone user, I want the bar to shrink and grow smoothly, so that it's clear the tabs went
into the logo and can come back out of it.

- **AC-5.1** Given the bar is expanded, when it collapses, then in one smooth motion:
  - the pill shrinks toward the horizontal centre into the round button;
  - the tabs (and New) fade out;
  - the logo fades in.

  It takes 250 to 300ms. The computed transition or animation duration is between 0.25s and 0.30s.
- **AC-5.2** Given the bar is collapsed, when it expands (at the top, or on a logo tap), then the same
  motion plays in reverse, in 250 to 300ms.
- **AC-5.3** Given the bar is partway through collapsing, when the page reaches the top, then it
  reverses from where it is instead of jumping to collapsed first. The same applies the other way
  round, when the bar is expanding and I scroll down.
- **AC-5.4** Given a collapse has started, then a tap on a fading tab does nothing. Given an expand has
  started, then another tap on the fading logo does nothing.
- **AC-5.5** Given reduced motion, when the bar collapses or expands, then it switches at once, with
  no shrinking, fading or sliding. The computed durations are 0, or no transition runs.
- **AC-5.6** Given the morph runs, then nothing on the page moves: no jump and no layout shift, because
  the bottom clearance doesn't change (BR-6).

### Item 6: The green dot (decision 8)

**US-6** As a phone user with payments to confirm, I want the collapsed logo to hint that something is
waiting, so that I don't miss it while the Collection count is hidden.

- **AC-6.1** Given Collection has 1 or more payments waiting for me (the Collection tab shows its
  green count when expanded), when the main bar is collapsed, then a small green dot shows on the logo
  button's top-right edge. It uses the count's green and carries no number.
- **AC-6.2** Given no payments are waiting, when the main bar is collapsed, then there is no dot.
- **AC-6.3** Given the main bar collapsed with the dot, when the last waiting payment is answered or
  synced away, then the dot goes without any scroll or tap. A new waiting payment that arrives while
  the bar is collapsed makes the dot appear.
- **AC-6.4** Given the first-run tour is running, then there is no dot and no count. The count is
  already 0 during the tour today, and the bar is expanded then anyway (BR-11).
- **AC-6.5** Given the bar expands, then the dot goes and the Collection tab's count shows as usual.
- **AC-6.6** Given I'm in a session with payments waiting on Collection, when the session pill is
  collapsed, then its logo shows **no** dot (Q3).

### Item 7: Nothing hidden behind the bar; the New menu in place

**US-7** As a phone user, I want the end of every page to clear the bar and the New menu to sit just
above it, so that nothing is covered.

- **AC-7.1** Given any phone screen with a bar, when I scroll to the very bottom and then expand the bar
  with a logo tap, then the page's last content is fully visible above the bar, about 16px clear of
  it.
- **AC-7.2** Given either state, then the bottom clearance is the same, so the page's total height
  doesn't change when the bar changes state. It is the expanded slim bar's top plus 16px: about 92px
  plus the safe-area inset, down from 104px.
- **AC-7.3** Given the main bar expanded with New shown, when I tap New, then:
  - the PlusMenu card's bottom edge is 8px above the bar's top (about 84px plus the safe area from the
    bottom);
  - it is right-aligned with New;
  - it covers no part of the bar.
- **AC-7.4** Given the PlusMenu is open, when the page is scrolled (dragging over its backdrop), then
  the bar stays expanded and the menu stays open, anchored above New (Q4).
- **AC-7.5** Given the PlusMenu has closed, when the page is next scrolled down, then the bar collapses
  as usual.
- **AC-7.6 (dev build only)** The floating dev-tools panel's height limit still keeps it clear of the
  slimmer bar, at 375 x 667 and 390 x 844.

### Item 8: The tour and guides

**US-8** As a new user taking the tour, I want every step to point at a visible bar item, so that the
tour makes sense.

- **AC-8.1** Given the first-run tour (or the Tutorials "Overview" replay) is running, then the bar on
  screen is expanded at every step and doesn't collapse however the page scrolls, Joyride's own
  scrolling included.
- **AC-8.2** Given the bar collapsed partway down Home, when I choose "Overview" in Tutorials, then the
  bar is expanded before the first step shows.
- **AC-8.3** Given the tour reaches "Track who has paid" (`nav-collection`) and "Your archive"
  (`nav-history`), then the spotlight frames the slimmer Collection and History tabs exactly, and the
  tooltip sits fully on screen above the bar. The same holds for the `tab-expenses`, `tab-breakdown`
  and `tab-summary` steps on the session pill.
- **AC-8.4** Given any tour step, when I tap another tab, then the "Tap Next to continue" nudge shows
  as it does today.
- **AC-8.5** Given the Expenses guide is running, then the session pill stays expanded throughout, and
  its `lockTabs` nudge on Breakdown and Summary works as it does today (Q6).
- **AC-8.6** Given the Collection guide, then no bar shows, as today.
- **AC-8.7** Given the tour or a guide ends (Skip, Done or Escape), then the bar stays as it is
  (expanded) and normal behaviour resumes: the next scroll down collapses it.
- **AC-8.8** Given the tour targets:
  - `nav-home`, `nav-collection`, `nav-history`, `new-session`, `tab-expenses`, `tab-breakdown` and
    `tab-summary` stay on the same elements, with the same names, mounted once, in both states.
    Collapsing hides them; it never unmounts or moves them;
  - the logo button has no `data-tour`;
  - `steps.test.ts`, `targets.test.ts` and `guides/guides.test.ts` pass.

### Item 9: Keyboard and screen reader

**US-9** As a keyboard or screen-reader user at phone width, I want the collapsed bar to be reachable
and never to leave focus on something hidden.

- **AC-9.1** Given the bar is collapsed, then:
  - the hidden tabs and New can't be reached with Tab and aren't read by a screen reader;
  - the logo button can be reached with Tab, at the bar's place in the Tab order.
- **AC-9.2** Given the logo button, then:
  - its accessible name says what it does: "Show navigation" for the main bar and "Show session tabs"
    for the session pill;
  - with the green dot, the name ends the way the tab's does today, for example "Show navigation, 2
    payments to confirm";
  - the logo inside it isn't read on its own ("Hati").
- **AC-9.3** Given focus on the logo button, when I press Enter or Space, then the bar expands and focus
  moves to the active tab: the selected main tab, or the selected session tab.
- **AC-9.4** Given focus on a tab or on New with the bar expanded, when the page is scrolled down with
  the wheel or trackpad, then the bar collapses and focus moves to the logo button. Focus never stays
  on a hidden control.
- **AC-9.5** Given the bar is collapsed, when the app moves focus to a bar control, then the bar expands
  first, so the focused control can be seen. Examples: a dialog closing hands focus back to New; the
  "Leave without saving?" dialog hands it back to a tab.
- **AC-9.6** Given the bar is expanded, then the logo button can't be reached with Tab and isn't read.
- **AC-9.7** Given I reach the logo button with the keyboard, then it shows the app's usual focus ring,
  and the round shape doesn't clip it.

### Item 10: Desktop unchanged (decision 1)

- **AC-10.1** Given desktop on Home, Collection, History and in a session, when I scroll anywhere, then:
  - the tabs and "+ New Session" / "+ New Collection" look and sit exactly as on `main` (compare
    screenshots);
  - there is no logo button;
  - nothing collapses.
- **AC-10.2** Given a width of 641px, then the desktop behaviour holds. Given 640px, the phone behaviour
  holds.
- **AC-10.3** Given the bar collapsed at 390px, when the window is widened past 640px and narrowed
  again, then the desktop layout is unchanged while wide, and the phone bar is expanded on the way
  back (BR-10).

### Item 11: The rest of the screen

- **AC-11.1** Given Collection with the SyncBanner showing (sticky at the top), when the page scrolls,
  then the banner behaves exactly as today. The bar's collapse doesn't move it, and it doesn't cover
  the logo.
- **AC-11.2** Given a dialog is open (New Session, Profile, Tutorials, What's new, a guide offer, Join,
  a confirm), when the page behind it moves (for example the iPhone keyboard opening in the dialog),
  then the bar doesn't collapse. When the dialog closes, focus goes back to its opener as today, and
  the opener can be seen (AC-9.5).
- **AC-11.3** Given the bar is collapsed, then "Need help?" (in a session's header, and on an empty
  Collection) is unaffected, and is never under the logo at the end of the page (AC-7.1).
- **AC-11.4** Given I reload partway down a page, then the bar starts expanded, and the next scroll down
  collapses it. The state is never saved.
- **AC-11.5** Given History detail, opened partway down History, when I go Back, then History shows with
  its bar expanded, whatever the scroll position (BR-9, Q1).
- **AC-11.6 (device)** Given a text field near the bottom of the Expenses form, when I tap it and the
  keyboard opens, then the bar covers the field I'm typing in no more than it does on `main` today.

## 5. Business rules

- **BR-1: phone only.** Everything here applies at 640px or less (`@media (max-width: 640px)`). At
  641px or more there is no collapse, no logo and no change.
- **BR-2: both bars.** The main bar and the session pill follow the same rules. The only difference is
  the green dot (BR-8).
- **BR-3: sizes.**
  - Expanded height about 60px; 58 to 62px is acceptable.
  - Items about 48px, icons 20px, labels 10px, icon over label.
  - The session pill is as tall as the main bar.
  - The bottom offset stays 16px plus the safe-area inset.
  - Collapsed: a circle as tall as the expanded bar, with the logo about 32px across (Q5).
- **BR-4: collapsing.**
  - An expanded bar collapses on the user's own scroll down while the page isn't at the top.
  - A tolerance of a few pixels against jitter is the tech lead's choice, but a 20px scroll must
    collapse it.
  - Only the user's own scroll down collapses it (Q2). Not a timer, a tap, a screen change, or a
    scroll the app or the browser makes by itself.
- **BR-5: expanding.** A collapsed bar expands only:
  - (a) when the page is at the top (position 0 or less), whatever brought it there: the user, the
    app, or the page getting shorter; or
  - (b) when the logo is tapped or activated.

  Scrolling up anywhere else never expands it.
- **BR-6: constant clearance.** The page's bottom clearance is sized for the expanded slim bar (its
  top plus 16px) and is the same in both states. Otherwise, a page that only just scrolls could get
  shorter on collapse, clamp to the top, expand, and loop. It must also clear a bar expanded by a logo
  tap at the very bottom.
- **BR-7: the PlusMenu.**
  - It opens only from an expanded bar, 8px above the slim bar's top.
  - While it is open the bar doesn't collapse, and scrolling doesn't close it (Q4).
  - It still closes on today's triggers.
- **BR-8: the green dot.**
  - The collapsed **main bar's** logo shows the dot exactly when the Collection tab would show its
    count (`waitingCount > 0`), and it follows that count live.
  - No number. Its meaning is in the button's accessible name.
  - The session pill's logo never shows it (Q3).
- **BR-9: arriving on a screen.**
  - Every time a bar appears for a different screen, it starts expanded (Q1). That covers a different
    main tab, opening a session, a different session tab, and arriving from History detail, a guide,
    the tour or a join.
  - Switching through the bar already needs it expanded, so this only matters for navigation that
    doesn't use the bar.
  - This feature doesn't change where the new screen is scrolled to.
- **BR-10: state is never stored.** A reload, a sign-in, or crossing the 640px breakpoint starts
  expanded.
- **BR-11: the tour and guides.**
  - While the first-run tour (including the Overview replay) or a guide is running, the bar on screen
    is expanded and doesn't collapse (Q6 for the Expenses guide).
  - If it is collapsed when one starts, it expands before the first step shows.
  - Normal behaviour resumes when it ends.
  - Why:
    - tour steps point at bar items, and a target that is morphing or hidden breaks the spotlight;
    - the guides keep exactly today's tested behaviour, including the `lockTabs` nudge, which finds
      tabs by their position on screen.
- **BR-12: dialogs.** While a modal dialog is open, the bar doesn't collapse.
- **BR-13: focus.** A control inside a collapsed bar never holds focus:
  - collapsing moves focus from the bar to the logo;
  - focus arriving at a bar control expands the bar first;
  - activating the logo moves focus to the active tab.
- **BR-14: targets.** The tabs and New stay mounted, unrenamed, unmoved and not duplicated in both
  states. The logo button is a new element with no `data-tour`.
- **BR-15: motion.**
  - The morph takes 250 to 300ms and can reverse partway through.
  - With `prefers-reduced-motion: reduce` it is instant.
  - No animation library and no new dependency.
- **BR-16: no data impact.** No API, schema, stored preference or money change.

## 6. Edge cases

| Case | Expected |
| --- | --- |
| Page too short to scroll (empty Home, empty Collection, Summary with no purchases) | Always expanded (AC-2.5) |
| Page only a few px taller than the screen | Collapses on a scroll down and expands back at 0. It doesn't loop, because the clearance is constant (BR-6) |
| Long list of In Progress cards, scrolled halfway back up | Collapsed until the top (AC-3.1) |
| Content shrinks and the page clamps to the top | Expands (AC-3.3) |
| The app scrolls down by itself (card arrival on Collection, saved-item note after Add item, Chrome's scroll anchoring when a banner appears above) | Doesn't collapse (BR-4, AC-2.6) |
| The app scrolls to the top (Back to Home, Finish, a guide starting or ending) | Expands (BR-5a) |
| Tab switch, or a session opened from a Home card, partway down | The new screen's bar starts expanded (BR-9) |
| Back from History detail (which has no bar) to History or Collection partway down | Expanded on arrival (AC-11.5) |
| PlusMenu open, page scrolled over its backdrop | The bar stays expanded and the menu stays open (AC-7.4) |
| A dialog is open and the page behind it moves (iOS keyboard) | No collapse (BR-12) |
| Focus on a tab when a wheel scroll collapses the bar | Focus goes to the logo (AC-9.4) |
| A dialog hands focus back to New while the bar is collapsed | The bar expands first (AC-9.5) |
| Tour or Overview replay over long real pages | Kept expanded (AC-8.1, AC-8.2) |
| The Expenses guide scrolls the form | The pill stays expanded (AC-8.5) |
| The Collection guide | No bar, as today |
| Rubber band at the top or bottom (iOS) | No flip-flop (AC-3.4, device) |
| iPhone keyboard open while typing | No worse than today (AC-11.6, device) |
| Turning an iPhone to landscape (wider than 640px, so the desktop layout) and back | Desktop unchanged; portrait starts expanded (BR-10) |
| A count of 99 or more | "99+" when expanded; the collapsed dot carries no number (BR-8) |
| The count changes while collapsed | The dot appears or goes live (AC-6.3) |
| Inside a session with payments waiting | No dot on the session pill's logo (AC-6.6) |
| An empty Home (no New in the bar) | 3 items, the same rules (AC-1.5) |
| Desktop, 641px and wider | Unchanged (Item 10) |
| Long session names | In neither bar; no effect |

## 7. Scope

**In:**
- The slimmer main bar and session pill on phone.
- The collapsed logo button, the collapse and expand rules, the morph and its reduced-motion fallback.
- The green dot on the main bar's logo.
- `PageShell`'s clearance and the PlusMenu's offset moved to the slim bar.
- The dev-tools `max-height` offset (dev only).
- `docs/mobile-breakpoints.md` updated to describe the new bar.
- Static tests for the new markup (the logo's name, the dot), in the style of `NavTabs.test.ts`.

**Out:**
- Any desktop change.
- Where a screen is scrolled to when the tab changes (existing behaviour).
- Hiding the bar while typing or while the keyboard is open.
- Swipe gestures, auto-hide timers, a header that hides on scroll.
- Landscape-specific layouts.
- Any change to tour or guide steps or their targets.
- Browser Back and Forward: PR #202 (`browser-history-urls`), open and not merged (section 8).

## 8. Traceability and risks

| Requirement | Source |
| --- | --- |
| Item 1 | Owner decision 3 |
| Item 2 | Owner decision 4; Q2 |
| Item 3 | Owner decision 5 |
| Item 4 | Owner decision 6; Q1, Q5 |
| Item 5 | Owner decision 7 |
| Item 6 | Owner decision 8; Q3 |
| Item 7 | Bar-height offsets in `PageShell` and `PlusMenu` (section 2); Q4 |
| Item 8 | Project onboarding rules (CLAUDE.md); Q6 |
| Item 9 | Project layout rules (icon-only controls need an `aria-label`); accessibility |
| Item 10 | Owner decision 1; project layout rules |
| Item 11 | Intake constraints: SyncBanner, dialogs, "Need help?", the iPhone keyboard; Q1 |

**Risks:**
- **PR #202 (browser history URLs), not merged.**
  - Back and Forward may restore the scroll position. Under BR-4 that never collapses the bar, but a
    restore to 0 expands it.
  - It touches `App.tsx` near the nav, so expect a merge conflict.
  - Whichever merges second re-runs Items 2, 3 and 8.
- **iOS Safari** (keyboard, rubber band, momentum, safe area) can't be reproduced in desktop Chrome.
  AC-3.4 and AC-11.6 need a real iPhone, by the owner or testers on `uat`.
- **The tour's spotlight and nudge** depend on the tabs' real positions. BR-11 avoids any morph while
  they run. AC-8.1 to AC-8.5 are the guard.
- **10px labels** on the main bar read slightly less easily. The owner settled this, and the session
  pill already uses 10px.

## 9. Open questions for the owner

**All six decided on 2026-12-03 with the recommended answers, so that development can start without
waiting. The owner can still change any of them at the build check.** The criteria and rules above
already follow these answers.

1. **Q1. Arriving on a new screen partway down.** Opening a session from a Home card, or Back from
   History detail, keeps the old scroll offset today. Does the new screen's bar start expanded or
   collapsed?
   **Decided: expanded** (owner can still change at the build check). You've just arrived somewhere
   new, and seeing where you are and the way out helps. It collapses on your first scroll down.
   (BR-9, AC-4.6, AC-11.5.)
2. **Q2. Does the app's own scrolling count as scrolling down?** For example: landing on an opened
   Collection card after Finish or a join, moving to the saved-item note after Add item, or the
   browser shifting the page when a banner appears.
   **Decided: no. Only the user's own scrolling collapses the bar** (owner can still change at the
   build check). This matches "as soon as the user scrolls down". Reaching the top still expands the
   bar, whatever caused it. (BR-4, BR-5, AC-2.6.)
3. **Q3. A green dot inside a session?** The session pill never shows the Collection count today.
   **Decided: no dot on the session pill** (owner can still change at the build check). The dot
   stands in for the Collection count that the collapsed main bar hides, and that count isn't inside a
   session today either. Adding one there would be a new notification inside sessions, which is a
   decision of its own. (BR-8, AC-6.6.)
4. **Q4. Scrolling while the New menu is open.** (a) The bar stays expanded and the menu stays open, as
   the menu behaves today; or (b) scrolling closes the menu and collapses the bar.
   **Decided: (a)** (owner can still change at the build check). It's the smaller change, and it
   never leaves the menu floating over a bar that has become a logo. (BR-7, AC-7.4.)
5. **Q5. The collapsed button's size.**
   **Decided: a circle as tall as the slim bar (about 60px), with the logo about 32px across inside**
   (owner can still change at the build check). It uses the bar's surface colour, border and shadow.
   The morph is then just the width shrinking, which reads most clearly as "the pill became the
   button". The alternative was a smaller button of about 48px. (BR-3, AC-4.8.)
6. **Q6. The session pill during the Expenses guide.**
   **Decided: keep the pill expanded during the Expenses guide** (owner can still change at the build
   check). The guide stays exactly as tested and approved, and the pill sits under the guide's dimmed
   overlay anyway. (BR-11, AC-8.5.)

For the owner's information, not part of this feature: from the code, switching tabs and opening a
session from Home keep the previous scroll position instead of starting at the top. It hasn't been
confirmed in the running app. If it's unwanted, it would be a separate small change.
