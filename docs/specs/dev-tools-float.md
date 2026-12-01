# Spec: floating dev tools and a version picker for "Preview What's new"

Requirements: [`dev-tools-float-requirements.md`](dev-tools-float-requirements.md) (US-DT1 to US-DT3,
BR-DT1 to BR-DT5), with the owner's answers to OQ-1 to OQ-5 (2026-11-30) recorded in its section 8.
Branch: `dev-tools-float`, from `origin/main` 9c86f4c. **Dev only**: nothing here reaches a production build.

## 1. Summary

The two inline "Dev only" bars (`DevSessionsBar` on Home, `DevDataBar` on a session's Expenses tab) push the
real page down. They stay as they are, and in the same places, but each now renders its buttons inside a new
shared `DevToolsLauncher`: one 40px icon button fixed at the centre right of the viewport, which opens a
panel to its left. Nothing inline is left, so the page lays out as it does in production. The bars keep
their buttons, handlers, order, Clear All's `window.confirm` and its disabled rule; every tool now also closes
the panel.

"Preview What's new" becomes a button that expands a sub-list (Seen nothing, Seen v1, Seen v2), built by a
new pure helper from the notes and `WHATS_NEW_VERSION`. App's `whatsNewPreview` goes from a boolean to the
seen version being previewed, so the dialog shows exactly `whatsNewNotes(n)`, and a preview still writes
nothing.

The icon shows only on Home and on a session's Expenses tab, never while the tour runs (App's
`phase === 'running'`) and never in a guide's practice (the practice workspace doesn't opt in).

**Why mount where the bars are, rather than once in `App.tsx`:** `DevDataBar` needs `useAppData()`, which only
exists inside the workspace's `AppDataProvider`. Moving it to App would mean rewriting it against the sessions
store and leaving `replaceData` and `resetAll` in `AppDataContext` orphaned. Keeping the mounts also closes the
panel on every screen or tab change for free (AC-DT2.4), because leaving the page unmounts it. The cost is one
`showDevTools` prop on `HomePage` and one passed through `SessionWorkspace` to `ExpensesPage`, both set by App,
which is the one place that knows whether the tour is running.

## 2. Layers touched

| Layer | File | Change |
| --- | --- | --- |
| Types | none | |
| Schema | none | |
| API | none | |
| Client state | `src/App.tsx` | `whatsNewPreview` becomes `number \| null`; pass `showDevTools` to `HomePage` and `SessionWorkspace`; `onPreviewWhatsNew` takes the seen version (section 5). |
| Pure logic | `src/lib/whatsNew.ts` | New `whatsNewPreviewChoices()` (section 5). |
| UI | `src/components/shared/icons.tsx` | New `DevToolsIcon`. |
| UI | `src/components/home/DevToolsLauncher.tsx` (new) | The icon, the panel, open and close, focus and Escape (section 6). |
| UI | `src/components/home/DevToolsLauncher.module.css` (new) | Icon, panel, "Dev only" label and the What's new sub-list styles. |
| UI | `src/components/home/DevSessionsBar.tsx` | Renders inside `DevToolsLauncher`; every tool closes the panel; "Preview What's new" expands the choices. |
| UI | `src/components/home/DevDataBar.tsx` | Renders inside `DevToolsLauncher`; every tool closes the panel. |
| UI | `src/components/home/DevDataBar.module.css` | **Deleted** (nothing imports it any more). |
| UI | `src/pages/HomePage.tsx` | New `showDevTools` prop gates the existing `devBar`; `onPreviewWhatsNew` type. |
| UI | `src/pages/ExpensesPage.tsx` | New `showDevTools` prop gates the existing `DevDataBar` mount. |
| UI | `src/components/layout/SessionWorkspace.tsx` | New `showDevTools` prop, passed to `ExpensesPage`. |
| PDF | none | |
| Tour | none (section 7) | |
| Tests | `src/lib/whatsNew.test.ts` | Tests for `whatsNewPreviewChoices()`. |
| Docs | `README.md` (documentation-engineer) | Section 9. |

No new dependency. No change to `AppDataContext`, the sessions store, `WhatsNewDialog` or any `data-tour`
attribute.

## 3. Data model

None. No schema change, no new stored state (OQ-3: the panel's open state is not remembered).

## 4. API contract

None.

## 5. Business logic

### 5.1 `whatsNewPreviewChoices()` in `src/lib/whatsNew.ts` (BR-DT1)

Add below `whatsNewNotes`, with the same testing parameters as `whatsNewNotes`:

```ts
/** One "Preview What's new" choice: the seen version to preview as, and its label. */
export type WhatsNewPreviewChoice = { seen: number; label: string };

export function whatsNewPreviewChoices(
  notes: readonly WhatsNewNote[] = WHATS_NEW_NOTES,
  current: number = WHATS_NEW_VERSION,
): WhatsNewPreviewChoice[]
```

Rules:

- The first choice is always `{ seen: 0, label: 'Seen nothing' }`.
- Then one `{ seen: v, label: \`Seen v${v}\` }` for each **distinct** `version` in `notes` with
  `1 <= v < current`, in ascending order.
- Never a choice for `current` (it would show nothing), and a note written ahead (`version > current`) adds
  nothing.

Doc comment, in full sentences: it's the dev preview's list of accounts to preview as, built from the notes so
a release that adds notes and bumps the version gets its choice with no change to the dev tools (AC-DT3.6).
Note that it is used only by the dev panel, so the production build drops it.

With today's data it returns Seen nothing (0), Seen v1 (1), Seen v2 (2).

### 5.2 The preview's state in `src/App.tsx` (BR-DT2, BR-DT3)

Replace the boolean with the seen version being previewed:

```ts
/**
 * Dev-only: the seen version a "Preview What's new" choice previews as, or null when no preview is
 * open. It shows "What's new" even if it was already seen. Closing a preview never writes the marker.
 */
const [whatsNewPreview, setWhatsNewPreview] = useState<number | null>(null);
```

**Every read of it must compare with `null`, never test truthiness**, because "Seen nothing" is `0`. A
leftover `!whatsNewPreview` would treat that preview as real and write the account's seen version. The four
places:

| Line today | Today | Becomes |
| --- | --- | --- |
| 170, `whatsNewOpen` | `(whatsNewDue \|\| whatsNewPreview)` | `(whatsNewDue \|\| whatsNewPreview !== null)` |
| 172, `closeWhatsNew` | `if (whatsNewPreview) setWhatsNewPreview(false);` | `if (whatsNewPreview !== null) setWhatsNewPreview(null);` |
| 587, dialog `notes` | `whatsNewNotes(whatsNewPreview ? 0 : whatsNewSeen)` | `whatsNewNotes(whatsNewPreview ?? whatsNewSeen)` |
| 591, `onShowMeHow` | `const mark = !whatsNewPreview;` | `const mark = whatsNewPreview === null;` |

Update the comment above `notes` (line 586) to say the preview shows exactly what an account that last saw
the chosen version would see (AC-DT3.5). Keep the comment at line 590 ("A previewed What's new writes nothing,
so neither does the guide it starts"). `whatsNewOpen`'s other conditions are unchanged, so a preview still
waits for the tour, an offer, the join flow and practice (BR-DT3).

`HomePage`'s prop becomes:

```tsx
onPreviewWhatsNew={import.meta.env.DEV ? (seen) => setWhatsNewPreview(seen) : undefined}
```

### 5.3 Where the icon shows (OQ-1, AC-DT1.9, AC-DT2.3)

App passes `showDevTools={phase !== 'running'}` to `HomePage` and to `SessionWorkspace`. The tour is the only
thing that puts `phase` at `'running'` (first run, Preview Tour and Tutorials, App overview).

- Home: `HomePage` mounts `DevSessionsBar` only when `showDevTools` is true.
- Expenses: `SessionWorkspace` passes `showDevTools` to `ExpensesPage`, which mounts `DevDataBar` only when
  it's true. `PracticeScene` (`src/components/onboarding/guides/PracticeExpenses.tsx`) doesn't pass it, so it is
  `undefined` and **the practice never shows the icon**. This is the intended change from today (OQ-1). No
  change to `PracticeExpenses.tsx`.
- Collection, History, History detail, Breakdown and Summary don't mount either bar, so no icon.
- During a guide, `screen.kind === 'practice'` replaces Home and the real workspace, so neither real mount
  exists.
- The welcome, "You're all set!", What's new, an offer, the join flow and every other dialog use `showModal()`,
  so they sit in the top layer and make the page (icon included) inert (AC-DT1.8). Nothing to add.

The prop is `showDevTools?: boolean` on all three components, with a one-line doc comment saying App turns it
off while the tour runs so the icon never sits over a step's target, and that practice leaves it off.

## 6. UI

### 6.1 `DevToolsIcon` in `src/components/shared/icons.tsx`

A hand-written code-brackets glyph through the existing `Icon` wrapper (24 viewBox, stroked, `aria-hidden`):

```tsx
/** Angle brackets and a slash, "</>": the dev tools' launcher. */
export function DevToolsIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="m8 7-5 5 5 5" />
      <path d="m16 7 5 5-5 5" />
      <path d="m14 4-4 16" />
    </Icon>
  );
}
```

Add "the dev tools' launcher" to the file's list in the top comment.

### 6.2 `DevToolsLauncher` (`src/components/home/DevToolsLauncher.tsx`, new)

Imported only by `DevSessionsBar` and `DevDataBar`, so it lives only in their lazy chunks.

```ts
type Props = {
  /**
   * The page's tools. `close` shuts the panel and puts focus back on the icon. Every tool calls it once it
   * has run (OQ-2), so a dialog the tool opens hands focus back to the icon when it closes.
   */
  children: (close: () => void) => ReactNode;
};
```

Behaviour:

- `open` state, `false` on mount. Not stored anywhere (OQ-3).
- `close()` sets `open` to `false` and calls `iconRef.current?.focus()`. Calling focus explicitly keeps
  AC-DT1.4 true in Safari, which doesn't focus a button on click.
- **Root:** `<div className={styles.root} onKeyDown={...}>`, with `display: contents` so it adds no box to the
  page. On `Escape`, if `open`, it calls `close()`. Nothing else handles Escape here: the icon is never shown
  over a dialog or the tour, so there is nothing else for Escape to reach (AC-DT1.5). No document listener.
- **Icon:** a plain `<button type="button">`, not `Button`, whose variants carry hover colours that don't fit.
  - Attributes: `ref={iconRef}`, `className={styles.icon}`, `aria-label="Dev tools"`, `aria-expanded={open}`,
    `aria-controls={panelId}`.
  - Content: `<DevToolsIcon />`.
  - Click: `open ? close() : setOpen(true)`. Enter and Space work natively.
- **Panel:** `<div ref={panelRef} id={panelId} className={styles.panel} hidden={!open}>`, where `panelId`
  comes from `useId()`.
  - Content: `<span className={styles.label}>Dev only</span>`, then `{open && children(close)}`.
  - Rendering the children only while open means the What's new sub-list starts collapsed on every opening.
  - The panel element itself is always rendered, so `aria-controls` always points at something.
- **Focus on open:** an effect on `[open]` focuses the first enabled button,
  `panelRef.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()`, when `open` is true
  (AC-DT1.3).
- **No click-outside closing.** It isn't asked for. The panel closes by the icon, Escape, a tool, or leaving
  the page.

Doc comment, in full sentences: why it floats (the inline bars changed the layout being checked), and that
it's never in a production build because only the lazy, `import.meta.env.DEV`-gated bars import it.

### 6.3 `DevToolsLauncher.module.css` (new)

Values come from `src/styles/tokens.css`. The amber dashed look carries over from the old bar.

```css
.root { display: contents; }

/* Centred with a negative margin rather than a transform, so its focus ring and hover don't shift it. */
.icon {
  position: fixed;
  top: 50%;
  right: calc(env(safe-area-inset-right) + 16px);
  z-index: 15;
  width: 40px;
  height: 40px;
  margin-top: -20px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 1px dashed var(--border2);
  border-radius: 50%;
  background: var(--warn-bg);
  color: var(--warn-text);
  box-shadow: var(--shadow-md);
  opacity: 0.6;
  cursor: pointer;
  transition: opacity 0.15s;
}

.icon:hover,
.icon:focus-visible,
.icon[aria-expanded='true'] { opacity: 1; }

.icon svg { width: 20px; height: 20px; }

/* To the icon's left: 16px edge gap, 40px icon and an 8px gap. */
.panel {
  position: fixed;
  top: 50%;
  right: calc(env(safe-area-inset-right) + 64px);
  z-index: 15;
  transform: translateY(-50%);
  width: 240px;
  max-width: calc(100vw - 80px - env(safe-area-inset-left) - env(safe-area-inset-right));
  max-height: calc(100dvh - 32px);
  overflow-y: auto;
  overscroll-behavior: contain;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border: 1px dashed var(--border2);
  border-radius: var(--radius-sm);
  background: var(--warn-bg);
  box-shadow: var(--shadow-md);
}

/* An author display beats the browser's own [hidden] rule, so it's restated here. */
.panel[hidden],
.choices[hidden] { display: none; }

.label { /* moved unchanged from DevDataBar.module.css, minus margin-right: auto */
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--warn-text);
}

/* The What's new choices, indented under the button that expands them. */
.choices {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-left: 10px;
  border-left: 2px solid var(--border2);
}

/* Clear of the nav pill and the New Session button (16px gap + 52px + 16px), above and below, since the
   panel is centred on the icon. */
@media (max-width: 640px) {
  .panel {
    max-height: calc(100dvh - 2 * (84px + env(safe-area-inset-bottom)));
  }
}
```

The developer writes these with the codebase's comment style (full sentences, explaining why).

**Stacking order:**

| Layer | z-index |
| --- | --- |
| Page | auto |
| `SyncBanner` (sticky) | 10 |
| Icon and panel | **15** |
| Nav pill and New Session FAB | 20 |
| Joyride | 10 000 |
| `showModal()` dialogs | top layer |

At 15 the panel sits above the sticky `SyncBanner` it may reach on a short phone, and below the nav pill
and the FAB, which it never reaches anyway. No ancestor (`.shell`, `.main`, the workspace fragments) has a
transform, filter or z-index, so `position: fixed` is relative to the viewport and z-index 15 is in the root
stacking context.

### 6.4 `DevSessionsBar.tsx`

- Drop the `DevDataBar.module.css` import and the outer `.bar` div. Import `DevToolsLauncher` and its styles
  (for `.choices`).
- Prop: `onPreviewWhatsNew?: (seen: number) => void;`, with its doc comment updated to "Opens "What's new" as
  an account that last saw `seen` would get it, without writing the seen marker".
- Return `<DevToolsLauncher>{(close) => (<>…</>)}</DevToolsLauncher>` with today's buttons in today's order
  (AC-DT2.1), each `size="sm" block`, each handler running its existing action and then `close()`:
  - Seed Sessions (replace), Seed Sessions (add), Seed Needs setup (add), Preview Tour.
  - Preview What's new (below).
  - Preview Expenses offer, Preview Collection offer, Ask Already settled.
  - Clear All: `variant="danger"`, `disabled={sessions.every(isJoined)}` unchanged. Its handler is
    `if (window.confirm('Delete every session, including History? This cannot be undone.')) replaceAllSessions([]); close();`,
    so the panel closes after OK or Cancel (BR-DT4, OQ-2).
- **Preview What's new**, kept conditional on `onPreviewWhatsNew` as today. Make it a small unexported
  component in the same file, `PreviewWhatsNew({ onChoose })`, where `onChoose(seen)` runs
  `onPreviewWhatsNew(seen)` and then `close()`. It is mounted only while the panel is open, so its state resets.
  - State: `expanded`, `false` on mount. `listId` comes from `useId()`.
  - `<Button size="sm" block aria-expanded={expanded} aria-controls={listId} onClick={() => setExpanded((e) => !e)}>`,
    labelled "Preview What&apos;s new". Toggling doesn't close the panel.
  - `<div id={listId} className={styles.choices} hidden={!expanded}>` holding one
    `<Button size="sm" block>` per `whatsNewPreviewChoices()` entry, keyed by `seen`, labelled `label`, with
    `onClick={() => onChoose(seen)}`.
- Keep the doc comment, adding that the tools sit in the floating dev panel. Its warning about replace and
  Clear All stays word for word.

### 6.5 `DevDataBar.tsx`

- Drop the CSS import and the `.bar` div and label. Wrap the three buttons in `<DevToolsLauncher>{(close) => …}`.
- Each button is `size="sm" block`; its handler runs today's action, then `close()`:
  - `replaceData(buildDemoData(12, 30))`;
  - `replaceData(buildDemoData(4, 12))`;
  - Reset (`variant="danger"`): `resetAll()`. No confirm is added (BR-DT4).
- Doc comment: add that the tools sit in the floating dev panel.

### 6.6 `HomePage.tsx`, `ExpensesPage.tsx`, `SessionWorkspace.tsx`

- `HomePage`:
  - Add `showDevTools?: boolean` to `Props` and destructure it.
  - Change `const devBar = DevSessionsBar && (` to `const devBar = DevSessionsBar && showDevTools && (`.
    Both `{devBar}` usages stay where they are. They're the first child of each branch's fragment, so React
    keeps the same instance when Home switches between the empty state and the list (for example after Clear
    All), and focus stays on the icon.
  - Change `onPreviewWhatsNew?: () => void;` to `onPreviewWhatsNew?: (seen: number) => void;`.
- `ExpensesPage`:
  - Add `showDevTools?: boolean` to `Props` and destructure it.
  - Change `{DevDataBar && (` to `{DevDataBar && showDevTools && (`.
- `SessionWorkspace`:
  - Add `showDevTools?: boolean` to `Props` and destructure it.
  - Pass `showDevTools={showDevTools}` to `ExpensesPage`.

### 6.7 What it looks like

**Desktop (1280px):**

- The inline bars are gone. That's the only desktop layout change, and it's asked for.
- A 40px amber dashed circle with `</>` sits 16px from the right edge, vertically centred, at 60% opacity.
- Clicking it opens a 240px panel to its left, vertically centred on it: "DEV ONLY", then full-width small
  buttons stacked 6px apart.
- On Home, "Preview What's new" expands an indented list of three buttons under itself.
- The panel's max height is the viewport minus 32px, and it scrolls inside itself.
- Between 641px and about 1040px the icon can overlap the right edge of the 960px content column. That's
  accepted for a dev tool.

**Phone (375 x 667 and 375 x 812):**

- The icon is the same, at `right: 16px + safe-area`, centred vertically.
  - At 375 x 667 it spans y 313 to 353, far above the nav pill and the FAB (top edges about 74px and 68px from
    the bottom) (AC-DT1.7).
- The panel is 240px wide with 71px left over on the left (at least 16px, AC-DT1.6).
- Its max height is `100dvh - 168px` (499px at 667), centred, so it stays at least 84px from the bottom and
  the top.
  - Home with the sub-list expanded is taller than that and scrolls inside the panel.
  - `overscroll-behavior: contain` keeps the page behind from scrolling.
- Buttons keep `Button`'s 38px phone minimum; the icon is 40px.
- No horizontal page scroll: everything is `position: fixed` inside the viewport.
- The icon may cover the right edge of a session card or an Expenses field mid-scroll (accepted, OQ-5).

**Tab order:** the icon sits where the bars were, so it comes first in `main` on Home and on Expenses. The
panel's buttons follow it.

## 7. Onboarding tour impact

None to steps or targets.

- No `data-tour` attribute is added, moved, renamed or duplicated. The launcher's DOM sits where the bars
  were, and neither bar ever carried a target.
- The first-run tour, Preview Tour and the Tutorials overview set `phase` to `'running'`, which unmounts the
  icon, so it can never cover a target or sit above Joyride. At z-index 15 against Joyride's 10 000, it
  couldn't sit above it anyway.
- Guides run in practice, which never mounts it.
- `steps.test.ts`, `targets.test.ts` and `guides/guides.test.ts` must pass unchanged. `SessionWorkspace.test.ts`
  and the guides render test don't pass `showDevTools`, so their markup is unchanged.

## 8. Test plan

Vitest (static, no jsdom), in `src/lib/whatsNew.test.ts`, written first so they fail before the helper exists:

| Test | Covers |
| --- | --- |
| `whatsNewPreviewChoices()` equals `[{0,'Seen nothing'},{1,'Seen v1'},{2,'Seen v2'}]` | AC-DT3.1, BR-DT1 |
| With two `version: 4` notes added and `current = 4`, it ends with `{3,'Seen v3'}` after Seen v2 | AC-DT3.6 |
| With a `version: 4` note added and the default `current` (3), it equals the default result | AC-DT3.6, BR-DT1 |
| No choice's `seen` equals `current` (default data) | BR-DT1 |

Already covered, unchanged: `src/components/onboarding/dialogs.test.ts` renders `WhatsNewDialog` with
`whatsNewNotes(0)`, `(1)` and `(2)`. Together with App passing `whatsNewNotes(whatsNewPreview ?? whatsNewSeen)`,
that covers AC-DT3.2 to AC-DT3.5.

**Developer and reviewer checks:**

- **AC-DT1.10.** Run `npm run build`, then `grep -rlE "Seed Sessions|Seen nothing|Dev tools|Dev only" dist`.
  It must print nothing. Report the real output.
- **BR-DT2.** No `whatsNewPreview` read in `App.tsx` tests truthiness (section 5.2).
- **BR-DT5.** `DevToolsLauncher` is imported only by the two bars, and no new dependency appears in
  `package.json`.
- Run `npm run lint`, `npx tsc -b`, `npm test` and `npm run build`, all passing.

**ui-ux-tester** on `npm run dev:full`, at 1280 x 800, 375 x 667 and 375 x 812:

| Check | Covers |
| --- | --- |
| Home and Expenses show no inline bar. The icon is at the centre right, 16px from the edge. | AC-DT1.1 |
| The icon's accessible name is "Dev tools". `aria-expanded` follows the panel, and `aria-controls` names the panel's id. | AC-DT1.2 |
| Click, Enter and Space open the panel, and focus lands on the first button. Clicking the icon again closes it, with focus on the icon. | AC-DT1.3, AC-DT1.4 |
| Escape from inside the panel and from the icon closes it, and focus is on the icon. | AC-DT1.5 |
| The panel fits with 16px or more on each side. Home with the sub-list expanded scrolls inside the panel at 375 x 667, the page doesn't scroll, there's no horizontal scroll, and buttons are at least 38px tall on phone. | AC-DT1.6 |
| On phone the icon and the open panel don't overlap the nav pill or the FAB. | AC-DT1.7 |
| With each dialog open (Preview What's new, Preview offers, New Session, Profile, Tutorials, delete confirm), the icon can't be clicked. | AC-DT1.8 |
| No icon during Preview Tour, the first-run tour, or either guide (including on the practice Expenses tab). | AC-DT1.9 |
| Each Home tool does what it did, in order, and closes the panel. Clear All: Cancel changes nothing and closes; OK deletes and closes; it's disabled when every session is a joined one. | AC-DT2.1, BR-DT4 |
| Each Expenses tool does what it did and closes the panel. | AC-DT2.2 |
| No icon on Collection, History, History detail, Breakdown or Summary. | AC-DT2.3 |
| With the panel open, switching tab or screen closes it. Coming back shows it closed. A reload shows it closed. | AC-DT2.4, OQ-3 |
| The tour and guides run as before. | AC-DT2.5 |
| Expanding the sub-list keeps the panel open and shows Seen nothing, Seen v1, Seen v2. | AC-DT3.1, OQ-4 |
| Each choice opens the dialog with the expected shape and closes the panel: 7 notes with Latest and Earlier; 3 + 2; 3 with no headings and "Got it" only. | AC-DT3.2 to AC-DT3.4 |
| Network: after closing each preview (Got it and Escape), and after "Show me how" from Seen nothing and running the guide, no write reaches `/api/user`. | BR-DT2 |

The tester should run the seed tools only on an account that holds no real data (section 11).

## 9. Documentation impact

For the documentation-engineer, when the owner asks:

- `README.md`, "Development notes" (lines 283 to 293). Replace "two **Dev only** bars appear" with the
  floating icon at the centre right. Cover:
  - where it shows (Home and a session's Expenses tab) and when it's hidden (during the tour and guides);
  - that every tool closes the panel;
  - the "Preview What's new" picker and that it writes nothing;
  - that it's still gated on `import.meta.env.DEV` and lazy-loaded.
- `docs/mobile-breakpoints.md`, 640px list: add `home/DevToolsLauncher.module.css`, whose dev panel's max
  height clears the nav pill and the FAB.

## 10. Tasks

1. **Helper:** write the four `whatsNewPreviewChoices` tests in `src/lib/whatsNew.test.ts`, then add the helper
   and its type to `src/lib/whatsNew.ts`. Verify: `npx vitest run src/lib/whatsNew.test.ts` passes.
2. **Icon:** add `DevToolsIcon` to `src/components/shared/icons.tsx` and its mention in the top comment.
3. **Launcher:** create `DevToolsLauncher.tsx` and `DevToolsLauncher.module.css` in `src/components/home/`
   (sections 6.2 and 6.3).
4. **Bars:** rework `DevDataBar.tsx` (section 6.5) and `DevSessionsBar.tsx` (section 6.4), then delete
   `DevDataBar.module.css`. Verify: `grep -r DevDataBar.module src` is empty.
5. **Gating:** add `showDevTools` to `HomePage`, `SessionWorkspace` and `ExpensesPage` (section 6.6), and
   change `HomePage`'s `onPreviewWhatsNew` type.
6. **App:** make the `whatsNewPreview` changes in section 5.2 (all four reads, the comment, the
   `onPreviewWhatsNew` wiring), and pass `showDevTools={phase !== 'running'}` to `HomePage` and
   `SessionWorkspace`.
7. **Checks:** run `npm run lint`, `npx tsc -b`, `npm test` (including `steps.test.ts`, `targets.test.ts` and
   `guides/guides.test.ts`) and `npm run build`. Then run the `dist` grep from section 8 and report the real
   output.
8. **Walk-through:** in `npm run dev:full`, go through the section 8 tester table at 1280 and 375 widths
   before handing over.

## 11. Risks and effort

| Risk | Guard |
| --- | --- |
| A leftover truthiness test on `whatsNewPreview` treats "Seen nothing" (0) as a real dialog and writes the account's seen version. | Section 5.2 lists all four reads; the reviewer checks it; the tester watches the network for `/api/user` writes. |
| The dev code leaks into production. | The launcher is imported only from the two already-gated lazy bars. The helper is unused in the production graph and tree-shaken. The `dist` grep (AC-DT1.10) proves it. |
| A tool runs with the panel open over a dialog. | Every tool closes the panel, and `showModal()` makes the page inert anyway. |
| `display: flex` overrides `hidden`, so the closed panel stays visible. | The explicit `[hidden] { display: none; }` rule in section 6.3. |
| The icon covers a card's or a field's right edge mid-scroll. | Accepted by the owner (OQ-5). Dev-only. |
| Seed Sessions (replace) and Clear All delete real sessions on the shared `main` Neon branch. | Unchanged behaviour and warning, plus the confirm. Testers use an account with no real data. |
| The practice no longer offers demo data. | Intended (OQ-1). |

**Size:** small. About 10 files, no data, API or tour change. **Risk:** low.

## 12. Decisions for the user

None blocking. The owner's answers to OQ-1 to OQ-5 settle the design. Assumptions made openly, which the owner
can overturn at approval:

1. **Mounting stays in `HomePage` and `ExpensesPage`**, with a `showDevTools` prop from App, rather than one
   launcher in `App.tsx`. Section 1 gives the reasoning: it keeps `DevDataBar` on `useAppData()` and closes the
   panel on page change for free.
2. **Clicking outside the panel doesn't close it.** It wasn't asked for. The icon, Escape, a tool or leaving
   the page closes it.
3. **The look.** A 40px amber dashed circle with a `</>` glyph at 60% opacity, and the panel vertically
   centred on the icon. It matches the old bars' amber "Dev only" style.
