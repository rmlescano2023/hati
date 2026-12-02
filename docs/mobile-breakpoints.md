# Mobile breakpoints

Mobile styles are gated behind `max-width` media queries, so desktop layout is
never affected by them. The values are hardcoded: the build has no custom-media
support, and a CSS variable cannot be used in a `@media` condition.

## 640px: mobile shell

Shell and touch-level changes:

- `layout/NavTabs.module.css`: the tab bars are 60px floating pills, icons over
  labels: `NavTabs`' `.bar` (full width, with New) and `SessionTabs`'
  `.rowCentered` row (centred). They are repositioned, never duplicated, so the
  `data-tour` buttons stay the single mounted targets the onboarding tour uses.
  Scrolling down collapses either bar into one round Hati button
  (`layout/NavLogoButton`, driven by `hooks/useCollapsingNav.ts`). The bar's
  `::before` surface shrinks to a 60px circle while its contents fade. It
  expands at the top of the page or on a tap of the button. The tour, a guide's
  practice and New's menu keep the bar expanded.
- `layout/PageShell.module.css`: bottom padding that clears the expanded bar
  (its top, 76px, plus 16px). It is the same in both states, so a collapse never
  changes the page's height.
- `layout/PlusMenu.module.css`: New's menu sits 8px above the bar's top.
- `shared/Button` (38px), `ModeToggle` (34px options, ~42px overall),
  `OwnerPill` (38px), `EditableCell` (44px): minimum touch-target heights.
- `home/DevToolsLauncher.module.css`: dev builds only. The floating dev panel's
  `max-height` leaves 84px (16px gap, the 60px bar and 8px), plus the bottom
  safe-area inset, clear above and below it, so it never reaches the nav pill.
- `breakdown/BreakdownTable`, `summary/OwedMatrix`: looser cell padding for the
  taller inputs, and iOS momentum scrolling. The horizontal scroll is kept on
  purpose.

## 480px: compact

Existing fine-tuning for very narrow phones in `Header.module.css` and
`NavTabs.module.css`. Left as-is; its `NavTabs` rules overlap harmlessly with
the 640px block.

## 600px / 620px: left alone

`PageShell`, `Card`, `ItemStagingList` and `PurchaseDetailsFields` already
adapt correctly at these widths. They are intentionally not folded into 640px.
