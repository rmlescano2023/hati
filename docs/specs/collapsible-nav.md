# Spec: Slimmer, collapsible phone nav bars

Status: **cleared to build by the owner's instruction of 2026-12-03** (development starts without a
separate approval of this spec). Anything in section 12 can still be changed at the build check.
Branch `feature-collapsible-nav`, made from `main` at dc67aeb. Size: **medium**. Phone only, no new
dependency, no data, API, schema or money change, no tour step or target touched.

## 1. Summary

On a phone (640px and below) both bottom bars get slimmer (about 60px) and collapse into one round
Hati logo button as soon as the reader scrolls down. The bar expands again only at the very top of
the page or when the logo is tapped. The change is a pure CSS morph: the bar's surface shrinks toward
the centre into a circle while the tabs (and New) fade out and the logo fades in. While payments wait
on Collection, the main bar's logo shows a green dot. Desktop (641px and up) is unchanged.

Source: [`collapsible-nav-requirements.md`](collapsible-nav-requirements.md): US-1 to US-9, AC-1.1
to AC-11.6, BR-1 to BR-16, and Q1 to Q6, all decided on 2026-12-03 with the analyst's
recommendations:

- **Q1:** a bar that appears for a different screen starts expanded;
- **Q2:** only the reader's own scroll collapses the bar; app and browser scrolls don't;
- **Q3:** no dot on the session pill;
- **Q4:** with the New menu open, the bar stays expanded and the menu stays open;
- **Q5:** the collapsed button is a circle as tall as the bar (60px), with a 32px logo;
- **Q6:** the session pill stays expanded during the Expenses guide.

### Spec assumptions (defaults chosen here)

- **S1 Hide with `visibility: hidden`, not `inert` or `aria-hidden`.** One CSS property takes hidden
  controls out of the Tab order, the accessibility tree and hit testing together, with no JS. It can
  be timed with `transition` to switch at the end of a collapse and at the start of an expand, so the
  fade shows both ways. React 18 has no typed `inert` prop. `aria-hidden` would leave the controls
  focusable.
- **S2 The surface is a `::before`.** Each bar's background, border and shadow move to a `::before`
  under its contents, and only that box's `left` and `right` animate (from the bar's edges to 30px
  either side of its centre). That keeps the pill's round ends, border and shadow at every frame. A
  `scaleX` would squash the ends into ellipses, and a `clip-path` would cut off the shadow and the
  side border. The box has no children, so changing its `left` and `right` lays out nothing else.
  Everything else animates `opacity` and `transform` only.
- **S3 The tabs never move or resize.** Collapsing changes only opacity and visibility on the bar's
  contents. Every tab keeps its box in both states, so a Joyride spotlight, the Expenses guide's
  `lockTabs` hit test and `targetShown` see the same rectangles as when the bar is expanded.
- **S4 The session pill becomes a row pill, like the main bar.** The fixed pill moves from the `.nav`
  to its `.rowCentered` row, and the `.nav` inside is flattened, as NavTabs' `.bar` does. The whole
  tablist can then be hidden as one element when collapsed. Leaving the `.nav` as the pill would
  mean hiding each tab and leaving an empty "Session, tab list" for a screen reader.
- **S5 The logo button is a sibling of the bar, not a child.** It is never inside the
  `role="tablist"` (where a non-tab button is invalid), and it follows the bar's last control in the
  DOM, which is the bar's place in the Tab order (AC-9.1). It is transparent and sits on the shrunk
  surface, which draws the circle. It holds only the focus ring, the logo and the dot.
- **S6 The state lives in each bar.** `NavTabs` and `SessionTabs` each call one hook. `App.tsx` passes
  one boolean to `NavTabs` and one to `SessionWorkspace`, and nothing else in `App.tsx` changes, to
  keep the conflict with PR #202 small. Unmounting resets the state, which covers BR-9 for History
  detail, a session, a guide, the tour and a join. A `screenKey` (the active tab) covers changes
  while the bar stays mounted.
- **S7 Thresholds:** 280ms morph with `ease`; collapse after **8px** of continuous downward scroll by
  the reader (BR-4: 20px must collapse); a scroll counts as the reader's own for **150ms** after
  their last wheel event, drag release or own scroll step (momentum), and for **500ms** after a
  scroll key.
- **S8 AC-9.5 holds by construction, with no extra code.** A hidden control can't take focus at all,
  so the question is only whether the app ever sends focus to a bar control while the bar is
  collapsed. It doesn't:
  - every flow that hands focus back to New or a tab (the dialogs New opens, "Leave without
    saving?", `focusAfterJoin`) starts from a tap on that control, so the bar is expanded then;
  - the bar can't collapse while a modal dialog is open (BR-12) or while the New menu is open
    (BR-7);
  - the tour keeps it expanded.

  The tester checks those flows (T-9).
- **S9 No What's new note.** The requirements don't ask for one (section 12, D3).
- **S10 Effects, not layout effects.** The repo has no `useLayoutEffect`, and React 18 warns about it
  in the static `renderToStaticMarkup` tests. Focus moves run in `useEffect`, a frame after the
  commit, which is soon enough.

## 2. Layers touched

| Layer | File | Change | Reuses |
| --- | --- | --- | --- |
| Types | none | | |
| Schema | none | | |
| API | none | | |
| Pure logic | `src/lib/navCollapse.ts` (new) | `trackScroll`, `scrollKeyCounts`, the constants (section 5) | |
| Hook | `src/hooks/useCollapsingNav.ts` (new) | Collapsed state, scroll listeners, focus moves (section 5) | `usePhoneWidth` (`src/hooks/usePhoneWidth.ts`), `navCollapse.ts` |
| UI | `src/components/layout/NavLogoButton.tsx` (new) | The round logo button | `HatiLogo` (`layout/HatiLogo.tsx`), `NavTabs.module.css` |
| UI | `src/components/layout/NavTabs.tsx` | Hook, `ref` and `collapsed` class on the bar; logo after it; new prop `keepExpanded` | `toConfirmCountLine` (`src/lib/joinedSessions.ts`) |
| UI | `src/components/layout/SessionTabs.tsx` | The same, with the `.rowCentered` row as the bar; new prop `keepExpanded` | |
| UI | `src/components/layout/SessionWorkspace.tsx` | New prop `keepTabsExpanded`; passes `keepTabsExpanded \|\| practice !== undefined` to `SessionTabs` | |
| UI | `src/App.tsx` | `keepExpanded` on `NavTabs`, `keepTabsExpanded` on `SessionWorkspace` (two props, nothing else) | `phase`, `plusMenu` |
| Styles | `src/components/layout/NavTabs.module.css` | Slimmer bars, session row pill, surfaces, collapse, logo, reduced motion (section 6) | |
| Styles | `src/components/layout/PageShell.module.css` | Clearance 104px to 92px | |
| Styles | `src/components/layout/PlusMenu.module.css` | Offset 96px to 84px | |
| Styles | `src/components/home/DevToolsLauncher.module.css` | Dev only: 96px to 84px | |
| PDF | none | | |
| Tour | none (section 7) | | |
| Tests | `src/lib/navCollapse.test.ts` (new), `src/components/layout/collapsingNav.test.ts` (new) | Section 8 | `NavTabs.test.ts` helpers' style |
| Docs | `docs/mobile-breakpoints.md` | Section 9 | |

`NavTabs.test.ts`, `SessionWorkspace.test.ts`, `steps.test.ts`, `targets.test.ts` and
`guides/guides.test.ts` stay as they are and must still pass.

## 3. Data model

None. Nothing is stored, not even in `localStorage`: a reload, a sign-in or a breakpoint crossing
starts expanded (BR-10).

## 4. API contract

None.

## 5. Business logic

No money is involved. The rules are about when the bar changes state.

### 5.1 `src/lib/navCollapse.ts` (new, pure, unit-tested)

```ts
/** How far the reader's own scroll must go down in one go before the bar collapses (BR-4 asks 20px to be enough). */
export const COLLAPSE_AFTER_PX = 8;
/** How long after the last wheel event, drag release or own scroll step a scroll still counts as the reader's (momentum). */
export const OWN_SCROLL_GAP_MS = 150;
/** How long after a scroll key a scroll counts as the reader's: the browser's smooth key scroll takes about this long. */
export const KEY_SCROLL_MS = 500;

export type ScrollTrack = { lastY: number; down: number };
export type ScrollVerdict = 'expand' | 'collapse' | null;

export function trackScroll(
  track: ScrollTrack,
  y: number,
  own: boolean,
): { track: ScrollTrack; verdict: ScrollVerdict };

export function scrollKeyCounts(
  key: {
    key: string;
    shiftKey: boolean;
    altKey: boolean;
    ctrlKey: boolean;
    metaKey: boolean;
    defaultPrevented: boolean;
  },
  on: 'field' | 'control' | 'page',
): boolean;
```

`trackScroll` rules, in order:

1. `y <= 0` (the top, including iOS rubber band, whatever caused it): verdict `'expand'`, track
   `{ lastY: y, down: 0 }` (BR-5a).
2. Otherwise, with `dy = y - track.lastY`:
   - `dy > 0 && own`: `down = track.down + dy`;
   - `dy === 0`: `down = track.down`;
   - anything else (any upward move, or a downward move that isn't the reader's): `down = 0`.
3. `down >= COLLAPSE_AFTER_PX`: verdict `'collapse'`, track `{ lastY: y, down: 0 }`.
4. Otherwise verdict `null`, track `{ lastY: y, down }`.

There's no rule that expands on an upward scroll (BR-5). A `'collapse'` while already collapsed or an
`'expand'` while already expanded changes nothing, because React drops a `setState` to the same value
(AC-2.4: no flicker).

`scrollKeyCounts` rules: `false` if `defaultPrevented`, `altKey`, `ctrlKey` or `metaKey`, or if `on`
is `'field'`. For `' '` (Space): `true` only when `on === 'page'` and not `shiftKey`, because Space on
a control activates it and Shift+Space scrolls up. For `'PageDown'`, `'ArrowDown'` and `'End'`:
`true`. For any other key: `false`.

### 5.2 `src/hooks/useCollapsingNav.ts` (new)

```ts
export function useCollapsingNav(
  screenKey: string,
  keepExpanded: boolean,
): {
  collapsed: boolean;
  barRef: RefObject<HTMLDivElement>;
  logoRef: RefObject<HTMLButtonElement>;
  expand: () => void;
};
```

**State.** `const phone = usePhoneWidth()`, `const [collapsed, setCollapsed] = useState(false)`,
`const [key, setKey] = useState(screenKey)`, and `focusTab = useRef(false)`. During render, with the
same pattern `App.tsx` uses for `visit`:

```ts
// A bar that appears for another screen starts expanded (BR-9, Q1).
if (key !== screenKey) {
  setKey(screenKey);
  setCollapsed(false);
}
// Desktop never collapses, and the tour, a guide and New's menu keep the bar open (BR-1, BR-7, BR-11).
if (collapsed && (!phone || keepExpanded)) setCollapsed(false);
```

Because these run during render, the commit that starts the tour (or opens the menu, or crosses
640px) already has the bar expanded (AC-8.2). The tabs never move (S3), so Joyride measures the right
rectangle even while they are still fading in.

**Listeners.** One `useEffect` with dependencies `[phone, keepExpanded]` returns early when
`!phone || keepExpanded`, so nothing can collapse on desktop or while the bar is kept open. Otherwise
it keeps local variables `track = { lastY: window.scrollY, down: 0 }`, `touching`, `dragged`,
`pressing` (all `false`) and `ownUntil = 0`, and adds these listeners to `window`, every one passive
except `keydown`, and removes them all on cleanup:

| Event | Handler |
| --- | --- |
| `touchstart` | `touching = true; dragged = false` |
| `touchend`, `touchcancel` | If `e.touches.length === 0`: `touching = false`, and if `dragged`, `ownUntil = now + OWN_SCROLL_GAP_MS` (momentum after a drag). A tap without a drag sets nothing, so a scroll the app makes after the tap (Add item, opening a card) isn't the reader's. |
| `pointerdown` | If `e.pointerType !== 'touch'`: `pressing = true` (mouse or pen on the scrollbar). |
| `pointerup`, `pointercancel` | If `e.pointerType !== 'touch'`: `pressing = false`. |
| `wheel` | `ownUntil = now + OWN_SCROLL_GAP_MS` |
| `keydown` | If `scrollKeyCounts(e, on(e.target))`: `ownUntil = Math.max(ownUntil, now + KEY_SCROLL_MS)` |
| `scroll` | See below. |

`now` is `performance.now()`. `on(target)` is `'field'` when
`target.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]')`, else
`'control'` when
`target.closest('button, a[href], summary, [role="button"], [role="tab"], [role="menuitem"]')`, else
`'page'` (also `'page'` when the target isn't an `Element`).

Touch uses `touchstart` and `touchend` rather than pointer events because iOS fires `pointercancel`
as soon as a pan starts, which would end the reader's own scroll mid-drag.

The `scroll` handler:

```ts
const t = performance.now();
const own = touching || pressing || t <= ownUntil;
if (own) {
  if (touching) dragged = true;
  // Momentum, wheel and key scrolls keep counting for as long as their steps keep coming.
  else ownUntil = Math.max(ownUntil, t + OWN_SCROLL_GAP_MS);
}
const next = trackScroll(track, window.scrollY, own);
track = next.track;
if (next.verdict === 'expand') setCollapsed(false);
// A modal dialog over the page never lets the page behind it collapse the bar (BR-12), for example
// the iPhone keyboard moving it.
else if (next.verdict === 'collapse' && !document.querySelector('dialog[open]')) setCollapsed(true);
```

`document.querySelector('dialog[open]')` is the check `App.tsx` already uses for the guide offer.
Every app dialog is a `<dialog>` opened with `showModal()`.

**Focus** (BR-13). One `useEffect` with dependency `[collapsed]`:

- When `collapsed` is true and `barRef.current?.contains(document.activeElement)`, then
  `logoRef.current?.focus({ preventScroll: true })` (AC-9.4). The logo is `visibility: visible` from
  the first frame of a collapse, so it can take focus. The tabs are still visible while they fade, so
  focus is still on them when this runs.
- When `collapsed` is false and (`focusTab.current` or `document.activeElement === logoRef.current`),
  then set `focusTab.current = false` and focus
  `barRef.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')` with
  `{ preventScroll: true }`. This covers AC-9.3, and also the logo being focused when the page
  reaches the top or the window widens, so focus never stays on a logo that's about to be hidden.

`expand` is `useCallback(() => { focusTab.current = true; setCollapsed(false); }, [])`.

**State this feature leaves alone.** The hook never scrolls, and it never changes where a screen is
scrolled to (BR-9). There's no timer (AC-4.4).

### 5.3 How each rule is met

| Rule | Where |
| --- | --- |
| BR-1 phone only | Listeners only when `phone`; render reset when `!phone`; all new CSS in 640px blocks |
| BR-4 own scroll down collapses, 8px tolerance | `trackScroll` + the `own` flag |
| BR-5 expand only at `y <= 0` or a logo tap | `trackScroll` rule 1; `expand` |
| BR-6 constant clearance | `PageShell` padding doesn't depend on the state |
| BR-7 New's menu | `keepExpanded` includes `plusMenu !== null` |
| BR-8 dot | `NavTabs`: `dot = (counts.collection ?? 0) > 0`, live with the prop |
| BR-9 new screen starts expanded | Unmount, plus the `screenKey` reset |
| BR-10 nothing stored | `useState` only |
| BR-11 tour and guides | `keepExpanded`: `phase === 'running'` (NavTabs and SessionWorkspace); `practice` (SessionWorkspace) |
| BR-12 dialogs | `dialog[open]` check at collapse |
| BR-13 focus | Section 5.2, Focus; S8 |
| BR-14 targets | No markup moved; the logo has no `data-tour` |
| BR-15 motion | Section 6.3 |

## 6. UI

### 6.1 Components

**`NavLogoButton.tsx` (new)**, styled from `NavTabs.module.css`:

```tsx
type Props = {
  /** The accessible name, which says what the button does (AC-9.2). */
  label: string;
  /** Whether the bar is collapsed, so the button is on screen. */
  shown: boolean;
  /** The green dot for payments waiting on Collection (BR-8); never on the session pill (Q3). */
  dot?: boolean;
  onExpand: () => void;
  buttonRef: RefObject<HTMLButtonElement>;
};
```

It renders:

```tsx
<button
  ref={buttonRef}
  type="button"
  className={`${styles.logoButton} ${shown ? styles.logoShown : ''}`}
  aria-label={label}
  onClick={onExpand}
>
  <span className={styles.logoMark} aria-hidden="true">
    <HatiLogo />
  </span>
  {dot && <span className={styles.logoDot} aria-hidden="true" />}
</button>
```

- The `aria-hidden` wrapper keeps `HatiLogo`'s own `role="img" aria-label="Hati"` from being read
  (AC-9.2). `HatiLogo.tsx` doesn't change.
- The button has **no text nodes**, so `NavTabs.test.ts`'s "HomeCollectionHistory" text check still
  holds.
- It has no `data-tour`, `id` or `title`.

**`NavTabs.tsx`.** Add `keepExpanded?: boolean` to `Props`, documented as "Keeps the phone bar
expanded: while the tour points at it, and while New's menu is open above it (BR-7, BR-11)", with a
default of `false`. Then:

- `const { collapsed, barRef, logoRef, expand } = useCollapsingNav(active, keepExpanded);`
- `const waiting = counts.collection ?? 0;`
- Return a fragment:
  - first, the existing `.row .bar` div, unchanged inside, with `ref={barRef}` and the class
    `` `${styles.row} ${styles.bar} ${collapsed ? styles.collapsed : ''}` ``;
  - then `<NavLogoButton buttonRef={logoRef} shown={collapsed} dot={waiting > 0} onExpand={expand}
    label={`Show navigation${waiting > 0 ? `, ${toConfirmCountLine(waiting)}` : ''}`} />`.

  The name uses the real number (the tab's hidden text does too); the "99+" cap is visual only.

**`SessionTabs.tsx`.** Add `keepExpanded?: boolean`, default `false`, with the same hook call on
`active`. Return a fragment: the existing row div with `ref={barRef}` and the class
`` `${styles.row} ${styles.rowCentered} ${collapsed ? styles.collapsed : ''}` ``, then
`<NavLogoButton buttonRef={logoRef} shown={collapsed} label="Show session tabs" onExpand={expand} />`,
with no `dot`.

**`SessionWorkspace.tsx`.** Add
`keepTabsExpanded?: boolean` (doc: "While the first-run tour runs, the phone's session tabs stay
expanded, because its steps point at them (BR-11)"). Pass
`keepExpanded={keepTabsExpanded || practice !== undefined}` to `SessionTabs`, with the comment "A
guide keeps the tabs as it was tested: expanded, under its overlay, where lockTabs finds them by
position (Q6)". `PracticeExpenses` doesn't change.

**`App.tsx`** (only these two additions):

```tsx
<NavTabs
  active={screen.kind as TabId}
  onChange={(tab) => setScreen({ kind: tab })}
  counts={{ collection: waitingCount }}
  // The phone bar stays expanded while the tour points at it, and while New's menu is open above
  // it (BR-7, BR-11).
  keepExpanded={phase === 'running' || plusMenu !== null}
  actions={…unchanged…}
/>
```

```tsx
<SessionWorkspace
  …unchanged props…
  keepTabsExpanded={phase === 'running'}
/>
```

`phase === 'running'` covers the first-run tour and the Tutorials "Overview" replay (`previewTour`
sets it). The Collection guide shows no bar, and the main bar isn't mounted in practice.

### 6.2 Phone CSS, `NavTabs.module.css`

All values are inside `@media (max-width: 640px)`. Nothing outside a phone block changes, except one
new base rule, `.logoButton { display: none; }`, which keeps the button off desktop.

**Session pill (the first 640px block, today lines 99 to 156).** Replace the `.nav { position: fixed; … }`
rule and the `.rowCentered .nav { … }` rule with the two rules below. NavTabs' `.bar .nav` already
resets everything the removed `.nav` rule set, so the main bar doesn't change. Leave those resets as
they are.

```css
/* Both insets plus auto margins, not left: 50% with a transform: a left: 50% box can only
   shrink-wrap into the right half of the screen, which squeezes three tabs on a phone. The row is
   the pill, as NavTabs' .bar is, so the whole tablist can fade as one element when it collapses.
   Its surface is the ::before in the collapse block at the end. 16px offset, 1px border, 5px
   padding, 48px tabs: 60px tall, the same as the main bar. */
.rowCentered {
  position: fixed;
  bottom: calc(env(safe-area-inset-bottom) + 16px);
  left: calc(env(safe-area-inset-left) + 16px);
  right: calc(env(safe-area-inset-right) + 16px);
  z-index: 20;
  width: fit-content;
  margin: 0 auto;
  padding: 5px;
  border: 1px solid transparent;
}

.rowCentered .nav {
  width: auto;
  padding: 0;
  border: 0;
  background: none;
}
```

In the same block, the shared phone `.tab` changes `min-height: 44px` to `min-height: 48px` and
`padding: 8px 14px` to `padding: 4px 14px`. Its content is 20 + 2 + 14.5 = 36.5px, so the tab is
48px (AC-1.2). Update the block's header comment: the session pill is now the `.rowCentered` row, and
"Left-anchored, leaving the right for the New Session button" no longer applies.

**Main bar (the last 640px block, today lines 238 onward):**

| Rule | Today | New |
| --- | --- | --- |
| `.bar` | `padding: 6px; border: 1px solid var(--border); border-radius: var(--radius-pill); background: var(--surface); box-shadow: var(--shadow-md);` | `padding: 5px; border: 1px solid transparent;` and remove `border-radius`, `background` and `box-shadow` (they move to `.bar::before`) |
| `.bar .tab, button.newItem` | `min-height: 58px; padding: 8px 0;` | `min-height: 48px; padding: 4px 0;` (gap stays 4px: 20 + 4 + 13 + 8 = 45, so 48px) |
| `.bar .tabIcon` | `24px` × `24px` | `20px` × `20px` |
| `.bar .tabLabel, .bar .newShort` | `font-size: 11px; line-height: 14px;` | `font-size: 10px; line-height: 13px;` |
| `.bar .count` | `top: 4px; left: calc(50% + 4px);` | `top: 2px; left: calc(50% + 2px);` (the same place on the smaller icon's corner, AC-1.4) |

The block's header comment changes "Its top sits 88px above the bottom edge (16px offset, 1px border,
6px padding, 58px items, 6px, 1px)" to "Its top sits 76px above the bottom edge (16px offset, 1px
border, 5px padding, 48px items, 5px, 1px)". It also adds that the surface is the `::before` in the
collapse block.

Result: both bars are 60px tall (AC-1.1, AC-1.2), with their top 76px above the bottom edge plus the
safe area.

### 6.3 The collapse block, `NavTabs.module.css`

Append at the end of the file, so it follows every rule it overrides:

```css
/* The phone bars collapse into one round Hati button as the reader scrolls down
   (docs/specs/collapsible-nav.md). Each bar's surface is a ::before under its contents, so only the
   surface shrinks toward the centre into a 60px circle while the contents fade. The tabs keep their
   boxes in both states, so a tour spotlight, or the Expenses guide's lockTabs that finds tabs by
   position, sees the same rectangles. The surface has no children, so moving its left and right lays
   out nothing else; everything else is opacity and transform. visibility: hidden takes hidden
   controls out of the Tab order, the accessibility tree and hit testing; it switches at the end of a
   collapse and at the start of an expand, so the fade shows both ways. */
@media (max-width: 640px) {
  .bar::before,
  .rowCentered::before {
    content: '';
    position: absolute;
    inset: -1px;
    z-index: -1;
    border: 1px solid var(--border);
    border-radius: var(--radius-pill);
    box-shadow: var(--shadow-md);
    transition:
      left 280ms ease,
      right 280ms ease;
  }

  .bar::before {
    background: var(--surface);
  }

  /* The base .nav's own colour, which the session pill had before. */
  .rowCentered::before {
    background: var(--surface2);
  }

  /* A tap anywhere outside the logo reaches the page under the bar (AC-2.3), and a tap on a fading tab
     does nothing (AC-5.4). */
  .collapsed {
    pointer-events: none;
  }

  /* 30px either side of the bar's centre: a circle as tall as the bar (Q5). */
  .collapsed::before {
    left: calc(50% - 30px);
    right: calc(50% - 30px);
  }

  .bar .nav,
  .rowCentered .nav {
    transition:
      opacity 280ms ease,
      visibility 0s linear 0s;
  }

  /* Button's own all 0.15s stays for New's hover and press; the fade is added after it. */
  .bar button.newItem {
    transition:
      all 0.15s,
      opacity 280ms ease,
      visibility 0s linear 0s;
  }

  .collapsed .nav {
    opacity: 0;
    visibility: hidden;
    transition:
      opacity 280ms ease,
      visibility 0s linear 280ms;
  }

  .collapsed button.newItem {
    opacity: 0;
    visibility: hidden;
    transition:
      all 0.15s,
      opacity 280ms ease,
      visibility 0s linear 280ms;
  }

  /* Centred on the bar: the safe-area term keeps it on the bar's own centre when the side insets
     differ. A negative margin rather than a transform centres it, so the focus ring isn't moved.
     Transparent: the shrunk surface under it draws the circle, and the button adds only the logo,
     the dot and the focus ring (the 1px transparent border is where the ring's colour goes). */
  .logoButton {
    position: fixed;
    bottom: calc(env(safe-area-inset-bottom) + 16px);
    left: calc(50% + (env(safe-area-inset-left) - env(safe-area-inset-right)) / 2);
    z-index: 20;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 60px;
    height: 60px;
    margin-left: -30px;
    padding: 0;
    border: 1px solid transparent;
    border-radius: 50%;
    background: none;
    cursor: pointer;
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
    transition:
      opacity 280ms ease,
      visibility 0s linear 280ms;
  }

  .logoShown {
    opacity: 1;
    visibility: visible;
    pointer-events: auto;
    transition:
      opacity 280ms ease,
      visibility 0s linear 0s;
  }

  /* The logo grows a little as it fades in, so it reads as coming out of the shrinking pill. */
  .logoMark {
    display: flex;
    width: 32px;
    height: 32px;
    transform: scale(0.5);
    transition: transform 280ms ease;
  }

  .logoMark svg {
    display: block;
    width: 100%;
    height: 100%;
  }

  .logoShown .logoMark {
    transform: none;
  }

  /* Payments waiting on Collection (BR-8): the count's green, on the circle's top-right edge, with a
     ring of the bar's surface so it stands off the border. */
  .logoDot {
    position: absolute;
    top: 4px;
    right: 4px;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: linear-gradient(135deg, var(--accent), var(--accent-strong));
    box-shadow: 0 0 0 2px var(--surface);
  }
}

/* Reduced motion: the bar switches at once (AC-5.5). */
@media (max-width: 640px) and (prefers-reduced-motion: reduce) {
  .bar::before,
  .rowCentered::before,
  .bar .nav,
  .rowCentered .nav,
  .collapsed .nav,
  .bar button.newItem,
  .collapsed button.newItem,
  .logoButton,
  .logoShown,
  .logoMark {
    transition-duration: 0s;
    transition-delay: 0s;
  }
}
```

Also add, outside any media block (next to the `.newShort` desktop rule):

```css
/* The collapsed bar's button exists only at phone width. */
.logoButton {
  display: none;
}
```

Notes for the developer:

- **Stacking.** `.bar` and `.rowCentered` are `position: fixed; z-index: 20`, which makes each a
  stacking context, so the `::before` at `z-index: -1` paints over the bar's (now transparent) box and
  under its contents. `inset: -1px` puts it on the bar's border box, so the expanded bar looks exactly
  as before. Global `box-sizing: border-box` applies to pseudo-elements.
- **Geometry.** Collapsed, the `::before` is 60 x 60 with `--radius-pill`, which makes a circle. It
  is centred on the bar, and the bar is centred in the viewport (AC-2.1). The logo button is fixed at
  the same spot, later in the DOM and at the same z-index, so it sits on top.
- **Reversing.** A CSS transition that is reversed partway runs back from its current value, so
  AC-5.3 needs no code.
- **Specificity.** The order in the block is load-bearing: `.collapsed .nav` comes after `.bar .nav`
  (both 0,2,0), `.collapsed button.newItem` after `.bar button.newItem` (both 0,2,1), and the
  reduced-motion block comes last.
- **Focus ring.** The global `button:focus-visible` (accent border plus a 3px ring shadow) draws on
  the round button. Nothing clips it (AC-9.7).

### 6.4 The other stylesheets

- **`PageShell.module.css`** (phone block): `padding-bottom: calc(92px + env(safe-area-inset-bottom));`.
  New comment: "Clearance so content never sits under the floating tab bar: its top (16px offset +
  60px bar = 76px) plus 16px. It is the same whether the bar is expanded or collapsed, so a collapse
  never changes the page's height, which could otherwise clamp a barely scrolling page to the top,
  expand the bar and loop (BR-6)."
- **`PlusMenu.module.css`**: `bottom: calc(env(safe-area-inset-bottom) + 84px);`, and the comment
  "88px" becomes "76px". The menu card's bottom is 8px above the bar's top (AC-7.3).
- **`home/DevToolsLauncher.module.css`** (dev only): `max-height: calc(100dvh - 2 * (84px +
  env(safe-area-inset-bottom)));`, with the comment "(16px gap + 60px bar + 8px)".

### 6.5 What the reader sees

| | Phone (≤ 640px) | Desktop (≥ 641px) |
| --- | --- | --- |
| Home, Collection, History | 60px full-width bar (3 tabs and New, or 3 tabs on an empty Home). It collapses into a centred 60px logo circle, with the green dot when payments are waiting. | Unchanged; no logo |
| Session (Expenses, Breakdown, Summary) | 60px centred pill that collapses into the same circle, never with a dot | Unchanged |
| History detail, loading, Collection guide | No bar, as today | Unchanged |
| Expenses guide | Pill always expanded | Unchanged |

## 7. Onboarding tour impact

**None to steps or targets.**

- `nav-home`, `nav-collection`, `nav-history`, `new-session`, `tab-expenses`, `tab-breakdown` and
  `tab-summary` stay on the same elements, mounted once, with the same names, in both states.
  Collapsing only changes their opacity and visibility, and their box never moves (S3).
- The logo button has no `data-tour`.
- While the tour (or the Overview replay) runs, both bars are kept expanded through `keepExpanded`.
  During the Expenses guide the pill is kept expanded through `practice`. During the Collection guide
  no bar is shown.
- The tooltip placement for the `nav-*` and `tab-*` steps follows the slimmer tabs by itself (AC-8.3,
  checked by the tester).

`steps.test.ts`, `targets.test.ts` and `guides/guides.test.ts` must pass unchanged.

## 8. Test plan

Static tests only (Vitest, `environment: 'node'`, `renderToStaticMarkup`, CSS read as text), in the
style of `NavTabs.test.ts`. Write the new tests first; they fail until the build is done.

### 8.1 `src/lib/navCollapse.test.ts` (new)

- Scrolling down 50px by the reader from 0 collapses (AC-2.1). So does 20px (BR-4). 7px doesn't,
  and 8px does.
- Several small own steps that add up to 8px collapse. An upward step in between resets the count.
- A downward move that isn't the reader's (`own = false`) never collapses, at any size (AC-2.6, Q2).
- `y = 0` and `y < 0` give `'expand'`, whether `own` is true or false (AC-3.2, AC-3.3).
- Scrolling up from 1500 to 100 gives `null` every step (AC-3.1, AC-4.2).
- Rubber band at the top: the sequence 0, -40, -10, 0 gives `'expand'` at every step and never
  `'collapse'` (AC-3.4 logic).
- `scrollKeyCounts`:
  - Space on the page counts;
  - Space on a control, Shift+Space and Space in a field don't;
  - PageDown, ArrowDown and End count on the page and on a control, but not in a field;
  - any key with `defaultPrevented` or Alt, Ctrl or Meta doesn't;
  - Enter and Tab don't.

### 8.2 `src/components/layout/collapsingNav.test.ts` (new)

Markup, rendered with `renderToStaticMarkup`:

- **NavTabs:**
  - there is exactly one `aria-label="Show navigation"` button;
  - it comes after the bar's `</nav>` and after an `actions` button passed in (`createElement('button', { id: 'new' })`), so it sits at the bar's place in the Tab order (AC-9.1);
  - it has no `data-tour`;
  - the HatiLogo `<svg` inside it sits inside an `aria-hidden="true"` span (AC-9.2);
  - there is no `logoDot` (AC-6.2).
- **NavTabs with `counts: { collection: 2 }`:** the label is `Show navigation, 2 payments to confirm`
  and there is one `logoDot` span with `aria-hidden="true"` (AC-6.1, AC-9.2). With 1, the label ends
  `, 1 payment to confirm`. With 120, the label carries 120, and the dot has no text.
- **Initial render** (BR-10, BR-9):
  - neither the `collapsed` class (`styles.collapsed`) nor `styles.logoShown` is in the markup;
  - it holds with `keepExpanded: true` and with `keepExpanded: false`.
- **Targets** (AC-8.8):
  - `nav-home`, `nav-collection` and `nav-history` appear once each in NavTabs;
  - `tab-expenses`, `tab-breakdown` and `tab-summary` appear once each in SessionTabs;
  - the only `data-tour` values in either markup are those.
- **SessionTabs:** exactly one `aria-label="Show session tabs"` button, after `</nav>`, with no
  `logoDot` (AC-6.6).

CSS, read as text with comments stripped. Reuse the `outsidePhoneBlocks` approach from
`NavTabs.test.ts`; its search for `'@media (max-width: 640px)'` also matches the reduced-motion block
by prefix, so that block counts as a phone block.

- **Phone-only** (AC-10.1, BR-1):
  - outside phone blocks there's no `.collapsed`, `.logoShown`, `.logoMark`, `.logoDot`, `::before`
    or `.rowCentered`;
  - the only `.logoButton` rule there is `display: none`.
- **Sizes:**
  - `.bar` has `padding: 5px` and `border: 1px solid transparent`;
  - `.bar .tab,\n  button.newItem` has `min-height: 48px`;
  - `.bar .tabIcon` is 20px;
  - `.bar .tabLabel, .bar .newShort` are 10px;
  - `.rowCentered` has `padding: 5px` and `border: 1px solid transparent`;
  - the phone `.tab` has `min-height: 48px`.

  These are AC-1.1 and AC-1.2: 1 + 5 + 48 + 5 + 1 = 60.
- **Surface:**
  - `.bar::before` and `.rowCentered::before` carry the border, `--radius-pill` and `--shadow-md`;
  - `.bar::before` has `var(--surface)` and `.rowCentered::before` has `var(--surface2)`;
  - `.collapsed::before` has `left: calc(50% - 30px)` and `right: calc(50% - 30px)` (AC-4.8).
- **Logo:** `.logoButton` is 60px by 60px, `.logoMark` is 32px by 32px, and `.logoDot` is 10px with
  `var(--accent)` (AC-4.7, AC-4.8, AC-6.1).
- **Hiding:**
  - `.collapsed .nav` and `.collapsed button.newItem` set `visibility: hidden` and `opacity: 0`;
  - `.logoButton` sets `visibility: hidden` and `pointer-events: none`;
  - `.logoShown` sets `visibility: visible`;
  - `.collapsed` sets `pointer-events: none`.

  These are AC-2.3, AC-9.1 and AC-9.6.
- **Motion:**
  - every `opacity`, `left`, `right` and `transform` duration in the collapse block is 280ms, between
    250 and 300 (AC-5.1, AC-5.2);
  - a `(max-width: 640px) and (prefers-reduced-motion: reduce)` block sets `transition-duration: 0s`
    and `transition-delay: 0s` on `.bar::before`, `.rowCentered::before`, `.collapsed .nav`,
    `.collapsed button.newItem`, `.logoButton`, `.logoShown` and `.logoMark` (AC-5.5);
  - no `width`, `height` or `bottom` transition appears in the file (AC-5.6: no layout shift).
- **Offsets:**
  - `PageShell.module.css` contains `calc(92px + env(safe-area-inset-bottom))` and no `104px`
    (AC-7.2);
  - `PlusMenu.module.css` contains `+ 84px)` and no `96px` (AC-7.3);
  - `home/DevToolsLauncher.module.css` contains `84px` and no `96px` (AC-7.6).

### 8.3 Acceptance criteria mapping

V = Vitest (8.1 or 8.2), T = manual tester check (8.4), D = device check (8.5).

| AC | Check |
| --- | --- |
| 1.1, 1.2 | V sizes; T-1 measure |
| 1.3, 1.5 | T-1 |
| 1.4 | V (`.count` offsets); T-1 with 2 and 99+ waiting |
| 2.1, 2.2 | V `trackScroll`; T-2 |
| 2.3 | V hiding; T-2 tap through |
| 2.4, 2.5 | T-2 |
| 2.6 | V own = false; T-3 |
| 3.1, 3.2, 3.3 | V; T-3 |
| 3.4 | V logic; D-1 |
| 4.1 to 4.6 | T-4 |
| 4.7, 4.8 | V; T-4 measure |
| 5.1, 5.2, 5.5 | V motion; T-5 |
| 5.3, 5.4, 5.6 | T-5 |
| 6.1, 6.2, 6.6 | V markup; T-6 |
| 6.3, 6.4, 6.5 | T-6 |
| 7.1 | T-7 |
| 7.2, 7.3, 7.6 | V offsets; T-7 |
| 7.4, 7.5 | T-7 |
| 8.1 to 8.7 | T-8 |
| 8.8 | V targets; existing `steps.test.ts`, `targets.test.ts`, `guides/guides.test.ts` |
| 9.1, 9.2, 9.6 | V markup and hiding; T-9 |
| 9.3, 9.4, 9.5, 9.7 | T-9 |
| 10.1, 10.2, 10.3 | V phone-only; T-10 |
| 11.1 to 11.5 | T-11 |
| 11.6 | D-2 |

Before calling it done: `npm run lint`, `npx tsc -b`, `npm test` and `npm run build`, with real
results reported.

### 8.4 Manual checks for the ui-ux-tester

Run on `npm run dev:full` (port 3000), in Chrome at **390 x 844** (phone) and **1400 x 900**
(desktop), plus 640 and 641 wide for T-10.

- Use a **test account** only. Long pages come from the dev panel's "add" seeds (append only), never
  from "Seed Sessions (replace)" or "Clear All", and never from real users' sessions.
- Scroll with the **mouse wheel or trackpad** over the page. A console `window.scrollBy` or
  `window.scrollTo` counts as the app's own scroll by design, so use it only where a check says so.
- Measure with DevTools (computed styles, or `getBoundingClientRect()` in the console).

- **T-1 Sizes.**
  - Home with data: the bar is 60 ±2 tall; Home, Collection, History and New are 48 ±1 tall and
    equally wide; icons 20 x 20; labels 10px; the bar's bottom is 16px above the viewport.
  - In a session: the pill is the same height, centred, with 48px tabs.
  - The active tab keeps its tint and weight, and switching tabs moves nothing.
  - With 2 waiting payments, and then with 99+, the count sits on the Collection icon's top-right
    corner, unclipped.
  - On an empty Home, three tabs fill the bar.
- **T-2 Collapse.**
  - From the top of a long Home, wheel down about 50px: the bar morphs into the centred logo circle,
    its bottom 16px from the viewport bottom. Repeat on Collection, on History, and on Expenses,
    Breakdown and Summary.
  - Collapsed: no tab or New is visible. A card under where the bar's left end was opens on a click.
    Wheeling on further changes nothing.
  - An empty Home, an empty Collection and Summary with no purchases can't scroll, so the bar stays
    expanded.
- **T-3 Programmatic scrolls and the top.**
  - Expand partway down with a logo click. Then `window.scrollBy(0, 300)` in the console: the bar
    stays expanded.
  - On Expenses, Add item, so the page moves to the saved note: the bar stays expanded.
  - Collapsed at 1500px, wheel up to about 100px: still collapsed. Wheel to 0: it expands.
  - Collapsed partway down, `window.scrollTo(0, 0)`: it expands. Back to Home from a session lands
    expanded.
  - Collapsed on a Collection page that only just scrolls, closing the open card makes the page clamp
    to the top, and the bar expands.
- **T-4 Logo.**
  - Collapsed partway down Home, click the logo: the bar expands in place, the page doesn't move, and
    every item works.
  - Wheel up (not to the top): it stays expanded. Wheel down: it collapses. Leave it a minute: still
    expanded.
  - After a logo expand, New opens the menu above the bar as at the top, and History opens History
    with the bar expanded.
  - The logo measures 60 x 60, a circle, with the mark about 32px across.
- **T-5 Morph.**
  - Record a performance trace or step through frames: the surface shrinks toward the centre, the
    contents fade, and the logo fades and grows in. The computed duration is 0.28s.
  - Reverse partway (wheel down, then quickly `scrollTo(0, 0)`): it reverses from where it is.
  - Clicking a fading tab or a fading logo does nothing.
  - The page doesn't jump: `document.documentElement.scrollHeight` is the same before and after.
  - With "Emulate prefers-reduced-motion: reduce", the bar switches instantly.
- **T-6 Dot.**
  - With payments waiting, collapsed Home shows the dot at the logo's top-right, with no number. With
    none waiting, there's no dot.
  - Answer or sync away the last waiting payment while collapsed (from another browser or account):
    the dot goes without any scroll. A new one makes it appear.
  - Expanded, there's no dot and the count shows.
  - In a session with payments waiting, the collapsed pill shows no dot.
  - During the tour, there's no dot and no count.
- **T-7 Clearance and the menu.**
  - At the very bottom of every phone screen with a bar, expand with the logo: the last content is
    fully visible, about 16px above the bar.
  - Tap New: the menu's bottom is 8px above the bar's top, right-aligned with New.
  - With the menu open, wheel over the backdrop: the bar stays expanded and the menu stays open.
    Close the menu, wheel down: the bar collapses.
  - Dev panel at 375 x 667 and 390 x 844: it clears the bar.
- **T-8 Tour and guides.**
  - Run the first-run tour on a long account (dev "Preview tour" or Tutorials, then Overview after
    collapsing partway down Home). The bar is expanded before step 1 and at every step, whatever
    Joyride scrolls.
  - The `nav-collection`, `nav-history` and `tab-*` spotlights frame the slimmer tabs, with tooltips
    fully on screen.
  - Tapping another tab shows "Tap Next to continue".
  - In the Expenses guide the pill stays expanded throughout, and the `lockTabs` nudge works on
    Breakdown and Summary.
  - In the Collection guide there's no bar.
  - After Skip, Done or Escape, the bar is expanded and the next wheel down collapses it.
- **T-9 Keyboard and screen reader.**
  - Collapsed: Tab reaches the logo where the bar was, and never a hidden tab or New. Expanded: Tab
    skips the logo.
  - The accessibility tree names it "Show navigation" (or "…, 2 payments to confirm") and "Show
    session tabs", with no separate "Hati" image.
  - Enter or Space on the logo expands the bar and focuses the active tab.
  - Focus a tab with Tab, then wheel down: focus moves to the logo, with the usual ring, unclipped.
  - Flows that hand focus back to the bar (S8):
    - New, then Session, then Cancel;
    - New, then Collection, then Cancel;
    - a tab with staged items, then "Leave without saving?", then Stay.

    Each returns focus to a visible, expanded control.
- **T-10 Desktop.**
  - At 1400 x 900, Home, Collection, History and a session match `main` in screenshots, with no logo,
    and nothing collapses on scroll.
  - At 641 the desktop layout holds; at 640 the phone bar does.
  - Collapse at 390, widen past 640 (desktop unchanged), narrow again: the phone bar is expanded.
- **T-11 The rest.**
  - The Collection SyncBanner scrolls as today and never covers the logo.
  - With a dialog open (Profile, New Session), moving the page behind it doesn't collapse the bar.
  - "Need help?" is never under the logo at the page end.
  - A reload partway down starts expanded.
  - Open History detail partway down History, go Back: expanded.

### 8.5 Device checks for the owner (iPhone, Safari, on `uat` or the local URL)

- **D-1:** At the top, pull down past the top and let go: the bar stays expanded through the bounce.
  Collapsed at the bottom, pull up past the bottom and let go: it stays collapsed.
- **D-2:** Tap a field near the bottom of the Expenses form: the keyboard opens and the bar covers
  the field no more than on `main`.
- **D-3:** A quick flick down collapses the bar. Momentum back to the top expands it. The morph looks
  smooth, with no stutter.
- **D-4:** The bar and the logo sit 16px above the home indicator (safe area).
- **D-5:** Turn to landscape (the desktop layout) and back: portrait starts expanded.
- **D-6 (optional):** With VoiceOver on, the logo reads "Show navigation, button".

## 9. Documentation impact

`docs/mobile-breakpoints.md` (by the developer, in this branch), in the 640px section:

- **The `layout/NavTabs.module.css` bullet.** The tab bars are 60px floating pills, icons over labels:
  NavTabs' `.bar` (full width, with New) and SessionTabs' `.rowCentered` row (centred). They are
  repositioned, never duplicated, so the `data-tour` buttons stay the single mounted targets.
  Scrolling down collapses either bar into one round Hati button (`NavLogoButton`, from
  `hooks/useCollapsingNav.ts`). The bar's `::before` surface shrinks to a 60px circle while its
  contents fade. It expands at the top of the page or on a tap of the button.
- **The `layout/PageShell.module.css` bullet.** Bottom padding clears the expanded bar (its top, 76px,
  plus 16px), the same in both states.
- **A new bullet for `layout/PlusMenu.module.css`.** New's menu sits 8px above the bar's top.
- **The DevToolsLauncher bullet.** "leaves 84px … (16px gap, the 60px bar and 8px)".

For the documentation-engineer, when the owner asks:

- the user guide's description of the phone bottom bar (slimmer, collapses, the logo, the green dot);
- the phone screenshots that show the bar;
- the architecture notes: a new hook and a new lib module, and no data change.

## 10. Tasks

1. **Tests first.** Write `src/lib/navCollapse.test.ts` and
   `src/components/layout/collapsingNav.test.ts` (section 8). Check that they fail.
2. **`src/lib/navCollapse.ts`.** Make 8.1 pass.
3. **`src/hooks/useCollapsingNav.ts`.** Section 5.2.
4. **`src/components/layout/NavLogoButton.tsx`.** Section 6.1.
5. **`NavTabs.tsx` and `SessionTabs.tsx`.** The hook, the `ref`s, the `collapsed` class, the logo and
   the `keepExpanded` prop.
6. **`SessionWorkspace.tsx`.** `keepTabsExpanded`, then **`App.tsx`** (the two props only).
7. **`NavTabs.module.css`.** Sections 6.2 and 6.3 (session row pill, slimmer main bar, collapse block,
   reduced motion, base `.logoButton`) and the comment updates.
8. **The other stylesheets.** `PageShell.module.css`, `PlusMenu.module.css`,
   `DevToolsLauncher.module.css`, with their comments (section 6.4).
9. **`docs/mobile-breakpoints.md`** (section 9).
10. **Checks.** Run `npm run lint`, `npx tsc -b`, `npm test` (including `NavTabs.test.ts`,
    `SessionWorkspace.test.ts`, `steps.test.ts`, `targets.test.ts`, `guides/guides.test.ts`) and
    `npm run build`. Then check T-1, T-2, T-4 and T-10 by hand at 390 and 1400 on `dev:full`, and give
    the owner the local URL and branch.

## 11. Risks and effort

- **Desktop drift.** The new rules are all in 640px blocks, except one `display: none`. The logo is
  a `display: none` sibling with no sibling-combinator selectors around it. Guards: the phone-only
  test (8.2) and T-10's screenshot comparison.
- **The session pill restructure (S4)** could shift the pill. Guards: T-1 (centred, 60px) and the
  tour and guide checks (T-8), since `tab-*` spotlights and `lockTabs` depend on the tabs' positions.
- **Telling the reader's scroll from the app's** relies on input events. The known false positive: an
  app scroll that starts within 150ms of the end of a drag or wheel counts as the reader's and can
  collapse the bar. That's harmless, because it only collapses, and reaching the top always expands.
  A false negative leaves the bar expanded, as today. Guards: unit tests, T-3, D-3.
- **iOS Safari** (momentum, rubber band, the keyboard, the safe area) can't be reproduced in Chrome.
  Guards: rule 1 of `trackScroll` treats every `y <= 0` as the top, and D-1 to D-5.
- **Smoothness.** Only the `::before`'s `left` and `right` aren't compositor properties, on a box
  with no children; everything else is opacity and transform. D-3 is the check on a real iPhone.
- **Focus.** A future flow that calls `.focus()` on a bar control while it's collapsed would silently
  fail, because the control is hidden (S8). Today no flow does. T-9 covers the existing flows.
- **PR #202 (`browser-history-urls`, unmerged)** also edits `App.tsx` near the nav and
  `SessionWorkspace.tsx` usage. This spec adds only two props there, so resolving a conflict is a
  matter of keeping both sides. Whichever merges second re-runs T-2, T-3 and T-8. Its Back and
  Forward scroll restoration counts as the app's own scroll, so it never collapses the bar, but a
  restore to 0 expands it.

**Size: medium.** About 120 lines of TypeScript (hook, lib, button, wiring), about 150 lines of CSS,
two new test files. **Risk: low to medium**: UI only, no data, guarded by static tests and a manual
pass.

## 12. Decisions the owner can change at the build check

All of these are chosen conservatively here. None of them blocks the build.

| # | Decision | Chosen | Alternative |
| --- | --- | --- | --- |
| D1 | Morph timing | 280ms, `ease`, the same both ways | Anywhere in 250 to 300ms, or a different curve |
| D2 | How far a scroll down must go before collapsing | 8px of continuous scroll by the reader | Up to 20px (BR-4's limit) if it collapses too eagerly on the iPhone |
| D3 | What's new note | None | A short note in the next What's new |
| D4 | Logo entrance | Fades in while growing from half size | Fade only |
| D5 | The dot | 10px, on the circle's top-right edge, with a 2px ring of the bar's surface | Larger or smaller, or no ring |
| D6 | Keys that count as the reader's scroll | Space (on the page, not on a control), Page Down, Down arrow, End; not in a text field; no modifier combinations | Also Cmd/Ctrl+Down |
| D7 | Main bar icon-to-label gap | Stays 4px (the session pill keeps its 2px) | Both 2px |

Already decided and followed here: Q1 to Q6 (section 1). The owner can still change any of them, and
each maps to one place in this spec:

| Question | Where it lives |
| --- | --- |
| Q1 | The `screenKey` reset |
| Q2 | The `own` flag |
| Q3 | `dot` in `SessionTabs` |
| Q4 | `plusMenu` in `keepExpanded` |
| Q5 | The 60px and 32px sizes |
| Q6 | `practice` in `keepExpanded` |
