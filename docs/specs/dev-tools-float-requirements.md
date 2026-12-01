# Requirements: floating dev tools and a version picker for "Preview What's new"

Status: draft for the tech lead. Owner decisions 1 to 3 (2026-11-30) are settled; the open questions at the
end are not. **Dev only**: none of this reaches a production build.

## 1. Problem and outcome

**Problem.** The dev tools are two inline "Dev only" bars (`DevSessionsBar` on Home, `DevDataBar` on a
session's Expenses tab). They push the real page down, so the layout being checked is not the layout users
get, and on a phone they take most of the first screen. "Preview What's new" can only show the longest case
(`whatsNewNotes(0)`, all 7 notes), so the two other shapes of the dialog (Latest plus Earlier for an account
that saw v1, and the 3 v3 notes with "Got it" only for an account that saw v2) can't be checked without
editing an account's stored version.

**Outcome.** One small icon button floats at the center right of the page. It opens a panel with the tools
for the page you're on. The page under it lays out exactly as it does in production. "Preview What's new"
lets you pick which version the account last saw and shows exactly the dialog that account would get, still
writing nothing.

## 2. Today (from the code)

- `src/pages/HomePage.tsx` lazy-imports `DevSessionsBar` behind `import.meta.env.DEV` and renders it above
  the draft list or the empty state. Its buttons: Seed Sessions (replace), Seed Sessions (add), Seed Needs
  setup (add), Preview Tour, Preview What's new, Preview Expenses offer, Preview Collection offer, Ask Already
  settled, Clear All (`window.confirm`, disabled when every session is a joined one).
- `src/pages/ExpensesPage.tsx` lazy-imports `DevDataBar` the same way: Load Demo Data (12 members), Load Small
  Set (4 members), Reset. It also renders **inside a practice guide**, because the practice session uses the
  same Expenses page.
- `src/App.tsx`: `whatsNewPreview` is a boolean; the dialog gets `whatsNewNotes(whatsNewPreview ? 0 :
  whatsNewSeen)`. Closing a preview only clears the flag; "Show me how" from a preview starts the guide with
  `mark = false`. The preview waits like the real dialog does: it only opens when no tour, offer, join flow
  or practice is on screen.
- Fixed elements on phone (640px and below): the nav pill, bottom left, `z-index: 20`; the New Session FAB,
  bottom right, `z-index: 20`, 52px. `SyncBanner` is `z-index: 10`. The tour and guides (Joyride) use
  `zIndex: 10_000`. Dialogs use `showModal()`, so they sit in the browser's top layer above any z-index.

## 3. User stories and acceptance criteria

The "developer" is the owner or an agent running `npm run dev` / `npm run dev:full`.

### US-DT1: The floating icon and its panel

As a developer, I want the dev tools behind one floating icon, so that the page I'm checking lays out as it
does in production.

- **AC-DT1.1** Given a dev build on Home, when the page loads, then neither inline "Dev only" bar is rendered,
  and one icon button is fixed at the right edge, vertically centred in the viewport, with a 16px gap from
  the right edge (plus the safe-area inset on phone).
- **AC-DT1.2** Given the icon, when it is inspected, then it has `aria-label="Dev tools"`,
  `aria-expanded` matching the panel's state, and `aria-controls` pointing at the panel, and its SVG comes
  from `src/components/shared/icons.tsx`.
- **AC-DT1.3** Given the panel is closed, when the icon is clicked (or Enter / Space pressed on it), then the
  panel opens next to the icon and focus moves to the panel's first control.
- **AC-DT1.4** Given the panel is open, when the icon is clicked again, then the panel closes and focus stays
  on the icon.
- **AC-DT1.5** Given the panel is open and focus is inside it or on the icon, when Escape is pressed, then
  the panel closes and focus returns to the icon. Escape does nothing else (it doesn't close a dialog or
  skip a tour, because the panel is never open over one).
- **AC-DT1.6** Given a phone width (375px) and a desktop width (1280px), when the panel is open, then it fits
  inside the viewport with at least 16px on each side, scrolls inside itself if it is taller than the space,
  causes no horizontal page scroll, and every button keeps the 38px minimum touch height on phone.
- **AC-DT1.7** Given a phone width on Home, when the icon is shown, then it doesn't overlap the nav pill or
  the New Session FAB, at 375 x 667 and 375 x 812.
- **AC-DT1.8** Given any dialog is open (What's new, a confirm, New Session, Profile, Tutorials, a guide
  offer), then the icon and panel are underneath it and can't be clicked.
- **AC-DT1.9** Given the first-run tour or a guide is running, then the icon is not shown (see OQ-1), so it
  can't cover a `data-tour` target or sit above the tour.
- **AC-DT1.10** Given a production build (`npm run build`), when the output bundle is searched for the
  panel's text ("Seed Sessions", "Seen nothing"), then nothing is found.

### US-DT2: The right tools on the right page

As a developer, I want the panel to hold only the tools that work on the page I'm on, so that I don't run a
Home seed from inside a session.

- **AC-DT2.1** Given Home, when the panel opens, then it holds the Home tools, in today's order: Seed Sessions
  (replace), Seed Sessions (add), Seed Needs setup (add), Preview Tour, Preview What's new (with its picker,
  US-DT3), Preview Expenses offer, Preview Collection offer, Ask Already settled, Clear All. Each does
  exactly what it does today.
- **AC-DT2.2** Given a session's Expenses tab, when the panel opens, then it holds Load Demo Data (12
  members), Load Small Set (4 members) and Reset, each doing what it does today.
- **AC-DT2.3** Given any other screen (Collection, History, a History detail, a session's Breakdown or
  Summary tab), then no dev tools are offered: the icon is not shown (see OQ-1).
- **AC-DT2.4** Given the panel is open, when the developer moves to another screen or tab, then the panel
  closes, and the icon (if shown there) holds that screen's tools.
- **AC-DT2.5** Given the panel is used, then no real page element (`data-tour` targets included) is moved,
  renamed, duplicated or remounted. `steps.test.ts`, `targets.test.ts` and `guides/guides.test.ts` pass.

### US-DT3: Preview What's new as an account that saw a given version

As a developer, I want to choose which version the previewing account last saw, so that I can check every
shape of the dialog.

- **AC-DT3.1** Given `WHATS_NEW_VERSION = 3` and today's notes, when the Home panel is open, then "Preview
  What's new" offers exactly three choices, in this order: **Seen nothing**, **Seen v1**, **Seen v2**.
- **AC-DT3.2** Given "Seen nothing" is chosen, then the dialog shows all 7 notes: the 3 v3 notes under
  "Latest", then the 2 v2 and 2 v1 notes under "Earlier", with "Got it" and "Show me how". (Same as today's
  preview.)
- **AC-DT3.3** Given "Seen v1" is chosen, then the dialog shows the 3 v3 notes under "Latest" and the 2 v2
  notes under "Earlier", no v1 notes, with "Got it" and "Show me how".
- **AC-DT3.4** Given "Seen v2" is chosen, then the dialog shows the 3 v3 notes with no "Latest" or "Earlier"
  heading, and "Got it" only.
- **AC-DT3.5** Given each choice, then the dialog shows exactly what `whatsNewNotes(n)` returns for the
  matching seen version n (0, 1, 2), so the preview and a real account with that stored version can't
  differ.
- **AC-DT3.6** Given a later release adds notes with `version: 4` and bumps `WHATS_NEW_VERSION` to 4, when the
  panel opens, then a fourth choice "Seen v3" appears after "Seen v2" with no change to the dev tools' code.
  Given a note is written ahead with a version above `WHATS_NEW_VERSION`, then it adds no choice.

## 4. Business rules

- **BR-DT1 (choices).** The choices are "Seen nothing" (seen version 0), then "Seen vN" for each distinct
  `version` in `WHATS_NEW_NOTES` that is at least 1 and below `WHATS_NEW_VERSION`, in ascending order. There
  is never a "Seen v{current}" choice, because it would show nothing. Not hard-coded.
- **BR-DT2 (preview writes nothing, kept).** Closing a preview by "Got it", Escape or any other way never
  writes the seen version. "Show me how" from a preview starts the Expenses guide with `mark = false`, so the
  guide writes nothing either. This holds for every choice, not just "Seen nothing".
- **BR-DT3 (preview waits, kept).** A preview opens under the same conditions as today (no tour, offer, join
  flow or practice on screen).
- **BR-DT4 (Clear All confirm, kept).** Clear All still asks "Delete every session, including History? This
  cannot be undone." and deletes only on OK; Cancel changes nothing. It stays the danger variant and stays
  disabled when every session is a joined one. Reset on Expenses keeps today's behavior (no confirm today;
  this change doesn't add one).
- **BR-DT5 (dev only).** The launcher, the panel, both tool sets and the picker exist only when
  `import.meta.env.DEV` is true and are lazy-imported, as the bars are today. No new dependency, no API or
  schema change, no change to what the What's new dialog shows a real account.

## 5. Constraints (from CLAUDE.md)

- The icon is a hand-written SVG added to `src/components/shared/icons.tsx` (no icon library).
- Phone-only styles go inside `@media (max-width: 640px)`. Removing the inline bars is the only desktop
  layout change.
- The icon must not cover the nav pill (bottom left) or the FAB (bottom right) on phone, nor any `data-tour`
  target during the tour, and must never sit above a dialog or the tour. Its z-index stays at or below the
  nav pill's 20 and far below Joyride's 10 000; dialogs are in the top layer regardless.
- `DevDataBar.module.css` can go once nothing imports it.

## 6. Edge cases

- **Empty Home** (no drafts, empty state showing): the icon still shows; the "+ New Session" `data-tour`
  target is centred, so a right-edge icon doesn't cover it.
- **Long panel on a short phone** (375 x 667, nine Home tools plus the picker): the panel scrolls inside
  itself; the page behind doesn't scroll.
- **Expenses on phone**: the icon floats over the right edge of the form at mid-height and may cover an amount
  field or a clear button while scrolling. Accepted for a dev tool; see OQ-5.
- **A preview chosen while a real What's new is due**: the real dialog is already open over the page, so the
  icon can't be reached; nothing new to handle.
- **Practice guide on Expenses**: today `DevDataBar` shows inside practice; with AC-DT1.9 it no longer does.

## 7. Scope

**In:** the floating icon and panel, page-specific tool sets, the version picker, removing both inline bars.

**Out:** new dev tools, keyboard shortcuts to open the panel, dragging the icon, any change to the What's new
dialog itself or to what real accounts see, a confirm on Reset.

## 8. Open questions for the owner

**Resolved by the owner on 2026-11-30:**

- **OQ-1: (a).** The icon appears only where there are tools: Home and a session's Expenses tab. It is
  hidden while the tour or a guide runs, so the demo-data tools no longer show inside practice guides.
- **OQ-2: Yes.** Using any tool closes the panel. Clear All closes it after OK or Cancel. Expanding the
  What's new sub-list doesn't close it; choosing a version does.
- **OQ-3: No.** The panel always starts closed, and nothing is stored.
- **OQ-4: (b).** "Preview What's new" is a button that expands a sub-list beneath it: Seen nothing, Seen v1,
  Seen v2. The list is built from the notes and `WHATS_NEW_VERSION` (BR-DT1), and each item opens the preview
  in one tap.
- **OQ-5: As recommended.** On phone the icon stays at the centre right (40px, slightly see-through until
  hovered or focused). The panel opens to its left, scrolls inside itself, and stays clear of the nav pill
  and the FAB. The icon partly covering a field while scrolling is accepted, because it's dev-only.

The questions as they were asked:

1. **OQ-1: Where does the icon appear?** (a) Only where there are tools (Home and a session's Expenses tab),
   hidden while the tour or a guide runs; (b) on every screen, with "No dev tools here" in the panel
   elsewhere. **Recommend (a):** nothing to click is noise, and hiding it during the tour and guides is the
   simplest way to keep it off every `data-tour` target. It also means no demo-data tools inside a practice
   guide, which today shows them.
2. **OQ-2: Does the panel close after a tool runs?** **Recommend yes**, for every tool: the previews open a
   dialog or the tour anyway, and the seeds change the page you want to look at. Clear All closes after OK or
   Cancel. The only control that keeps the panel open is the What's new picker itself, if it expands (OQ-4).
3. **OQ-3: Is the open or closed state remembered across reloads?** **Recommend no:** always closed on load,
   no storage. Opening it is one click, and a remembered open panel would cover the page on every reload.
4. **OQ-4: What shape is the version picker?** (a) "Preview What's new" as a small group of buttons, one per
   choice ("Seen nothing", "Seen v1", "Seen v2"), each opening the preview in one click; (b) a button that
   expands a sub-list of those choices; (c) a `<select>` beside one Preview button. **Recommend (a):** one
   click per preview, same controls as the rest of the panel, nothing to expand, and no native select on
   phone. (b) is the fallback if the panel gets too tall.
5. **OQ-5: Panel and icon position on phone.** **Recommend:** the icon at the vertical centre of the right
   edge as on desktop, 40px, slightly translucent until hovered or focused; the panel opens to the left of
   the icon, up to `100vw - 32px` wide, with a max height that stays clear of the bottom 84px (nav pill and
   FAB) and scrolls inside. The alternative is a bottom sheet, which would cover the nav pill and FAB while
   open. Do you accept the icon sometimes covering the right edge of an Expenses field while scrolling?
