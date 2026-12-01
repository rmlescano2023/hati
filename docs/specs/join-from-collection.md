# Spec: Join a session (paste a link or upload a QR) and tab heading alignment

Status: **ready to build.** The coordinating session reported on 2026-12-01 that the owner waived
spec approval for this feature. Branch `join-from-collection`, made from `finish-downloads-soa`
at `2ddedab`. Size: **medium**. No schema change, no API change.

**Owner feedback round 1 (2026-12-01):** the phone tab bar, the New menu and the rename to "New
Collection" are in [section 13](#13-owner-feedback-round-1-2026-12-01), which wins where it differs
from sections 1 to 12.

**Owner feedback round 2 (2026-12-01):** moving "+ New Collection" from Home's empty state to
Collection's is in [section 14](#14-owner-feedback-round-2-2026-12-01), which wins over 6.7, 6.8 and
the Home test rows.

**Owner feedback round 3 (2026-12-01):** the phone bar's active tab is more saturated and heavier,
in [section 15](#15-owner-feedback-round-3-2026-12-01); it replaces the active colours in 13.2 R3 and
the 13.5 CSS.

## 1. Summary

A signed-in user who was sent an invite link in a chat, or a picture of its QR code, can now
join from inside Hati. "Join a session" opens a small dialog: paste the link (or a whole message
holding it, or a bare token), or upload a picture of the QR. A token-shaped invite is handed to
today's `JoinFlow`, unchanged, so every outcome and landing is the one an opened link gives.
It's offered in three places:

- desktop Collection's nav slot, in place of "+ New Session";
- the phone +, which now opens a "New session" / "Join a session" menu on Home, Collection and
  History;
- Home's empty state, under "+ New Session", at both widths.

QR pictures are read in the browser with **jsQR** (owner-approved), which is downloaded only when
the first image is picked. Separately, Collection's "Summary" heading is lined up with Home's
"In Progress" and History's "Settled sessions", by changing only Collection's Summary row. What's
new gets one note.

Source: [`join-from-collection-requirements.md`](join-from-collection-requirements.md). It has 69
ACs, BR-J1 to BR-J14, assumptions A1 to A27 and owner decisions 1 to 10 (section 0 wins over the
intake brief).

### Spec assumptions (defaults chosen here)

- **S1 Visibility by CSS, meaning by JS.** CSS media queries decide which nav-slot control is
  visible at each width. One `matchMedia('(max-width: 640px)')` subscription decides what the +
  *means*: its accessible name, `aria-haspopup`/`aria-expanded`, whether a tap opens the menu,
  and closing the menu when the width crosses 640px. CSS can't set ARIA attributes or close a
  menu, so that part has to be JS. See section 6.1.
- **S2 The token rule is A7, literally.** Trailing punctuation is stripped only from a value found
  after `?join=`/`&join=`. A bare token followed by a full stop ("abc…xyz.") is refused, and so is
  `join=<token>` with no `?` or `&` before it. Neither is how Hati shares a link.
- **S3 `readJoinParam` is not reused** for pasted text (A1 named it). It needs a clean query
  string, and A7 has to find the link inside a chat message. The new function uses
  `isInviteToken`, as A1 asks.
- **S4 "No join flow is open" (BR-J2) means an invite link's flow** (`join !== null` in `App`).
  The paste dialog being open doesn't hide its own opener, so the opener is still there to take
  focus back. While `JoinFlow` is open, the opener is hidden behind the modal and comes back with
  the same `id`. Focus is returned by `id` (section 6.6).
- **S5 Image size cap for scanning: 1600px on the long side.** A 1290 x 2796 phone screenshot of
  Share with members (a 200 CSS px QR at 3x) scales to 738 x 1600, about 8 px per module, which
  jsQR reads easily. A 4032 x 3024 photo scales to 1600 x 1200.
- **S6 jsQR runs with `inversionAttempts: 'dontInvert'`.** Hati's QR is always dark on white
  (BR-Q3, `QrCode.module.css`, `saveQr.ts`), so scanning inverted images too would only double
  the time a miss takes.
- **S7 Home's two empty-state buttons keep their natural widths**, centred and stacked 8px
  apart. AC-1.6 says "+ New Session" is unchanged, so it isn't widened to match.
- **S8 Tab from the open + menu** closes it and puts focus on the +, rather than letting the
  browser move on from a menu item that is being removed (the browser's starting point would be
  lost).

## 2. Layers touched

| Layer | File | Change |
|---|---|---|
| Types | `src/types/index.ts` | None. |
| Schema | `scripts/db/schema.sql` | **None.** |
| API | `api/**` | **None.** `/api/invites` is called by `JoinFlow` exactly as today. |
| Dependency | `package.json`, `package-lock.json` | Add `jsqr` `^1.4.0` (section 6.4). |
| Lib | `src/lib/joinLink.ts` | New `inviteTokenFrom(text)` (A7). Imports `isInviteToken` from `./joinedSessions`. |
| Lib | `src/lib/joinedSessions.ts` | New `joinOffered(...)` (BR-J2), next to `joinFlowReady`. |
| Lib | `src/lib/joinInput.ts` (new) | `QR_UPLOAD_MAX_BYTES`, `QR_SCAN_MAX_SIDE`, `scanSize()`, `JOIN_INPUT_MESSAGES` (BR-J9). Pure. |
| Lib | `src/lib/whatsNew.ts` | One v3 note (A26). |
| Hook | `src/hooks/usePhoneWidth.ts` (new) | `useSyncExternalStore` over `matchMedia('(max-width: 640px)')`, following `useFinishSoa.ts`. |
| UI | `src/components/join/readQrImage.ts` (new) | Browser-only: file to pixels to jsQR (lazy import). |
| UI | `src/components/join/JoinSessionDialog.tsx` + `.module.css` (new) | The paste-or-upload dialog, on `ModalDialog`. |
| UI | `src/components/layout/PlusMenu.tsx` + `.module.css` (new) | The phone + menu and its tap-outside backdrop. |
| UI | `src/App.tsx` | Nav slot by width and tab, + menu state, paste dialog state, hand-off to `join`, focus return, prompt guards. |
| UI | `src/App.module.css` | `phoneOnly` / `desktopOnly` slot rules. |
| UI | `src/components/layout/NavTabs.tsx` | The `actions` prop comment only ("the nav slot's controls"). |
| UI | `src/pages/HomePage.tsx` | `onJoinSession?` prop; secondary "Join a session" in the empty state. |
| UI | `src/components/shared/EmptyState.module.css` | 8px gap between two stacked action buttons. |
| UI | `src/pages/CollectionPage.tsx` | "Nothing to collect yet" description (A11). |
| UI | `src/pages/CollectionPage.module.css` | Summary row fix (`.headRow .help`), desktop and phone. |
| Tour | `src/components/onboarding/*` | No code change. One new static test in `targets.test.ts`. |
| PDF | `src/pdf/**` | None. |
| Tests | see section 8 | New and updated static tests. |
| Docs | see section 9 | For the documentation engineer, later. |

Existing code reused: `JoinFlow` (unchanged), `ModalDialog`, `Button` (`fab`, `variant`, `size`),
`ConfirmDialog.module.css` (`.body`, `.title`, `.message`, `.actions`), `NewSessionDialog`
(unchanged), `isInviteToken`, `EmptyState`, `HomePage.module.css .heading`, the `focusHelp`
pattern in `App.tsx` (focus by `id` in an effect), the reset-during-render pattern in `App.tsx`
(`visit`), and the dynamic-import pattern in `src/pdf/downloadSoa.ts`.

## 3. Data model

None. Nothing is stored: no table, no column, no `localStorage` (BR-J6, AC-4.7).

## 4. API contract

None. A handed-off token goes through `JoinFlow` to `GET`/`POST /api/invites` exactly as an
opened link does today. A value that fails `isInviteToken` never reaches `JoinFlow` (BR-J4).

## 5. Business logic

No money rules change (BR-J13).

### 5.1 Reading the token out of text: `inviteTokenFrom` (A7, BR-J3), in `src/lib/joinLink.ts`

```ts
/**
 * The invite token in pasted text or a QR's text (A7): a bare token, or the value of the first
 * `join=` that follows `?` or `&`, wherever the link sits in the text and whatever its host.
 * Null when there is no token-shaped value. The host isn't checked, because only the token
 * reaches the server and the preview names the session before anything is created.
 */
export function inviteTokenFrom(text: string): string | null
```

Rules, in order:

1. `const trimmed = text.trim()`. If `isInviteToken(trimmed)`, return `trimmed`.
2. Match the **first** `/[?&]join=([^&#\s]*)/` in `trimmed`. No match gives `null`.
3. Percent-decode the captured value with `decodeURIComponent`. If that throws (a malformed
   `%`), return `null`.
4. Strip any run of trailing characters from this set: `. , ; : ! ? ) ] } ' " ’ ”`
   (regex `/[.,;:!?)\]}'"’”]+$/u`).
5. Return the value if `isInviteToken(value)`, else `null`. A value that fails isn't retried with
   a later `join=` (AC-2.9: the first one wins).

### 5.2 When "Join a session" is offered: `joinOffered` (BR-J2, A12, A13), in `src/lib/joinedSessions.ts`

```ts
/**
 * Whether "Join a session" is offered now (BR-J2): the sessions have loaded, the profile is ready
 * (stricter than `joinFlowReady`, which lets a failed profile through for an opened link), no
 * welcome, tour or sign-off is showing, the user isn't in a practice, and no invite link's flow is
 * open.
 */
export const joinOffered = (s: {
  loaded: boolean;
  profileStatus: string;
  phase: string;
  practice: boolean;
  joinOpen: boolean;
}): boolean =>
  s.loaded && s.profileStatus === 'ready' && s.phase === 'off' && !s.practice && !s.joinOpen;
```

`App` passes `loaded: sync.loaded`, `profileStatus: profile.status`, `phase`,
`practice: screen.kind === 'practice'` and `joinOpen: join !== null` (S4). This file is imported
by `api/` too. The function is DOM-free, so that's fine.

### 5.3 Image rules (BR-J7), constants in `src/lib/joinInput.ts`

```ts
/** Larger pictures are refused before decoding (A16). 20 MB, as the phone's Photos app counts it. */
export const QR_UPLOAD_MAX_BYTES = 20 * 1024 * 1024;
/** Pictures are scaled so their long side is at most this before scanning (A16, S5). */
export const QR_SCAN_MAX_SIDE = 1600;

/** The canvas size a picture is scanned at: never larger than the picture, never zero. */
export function scanSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, QR_SCAN_MAX_SIDE / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
```

- The size check is `file.size > QR_UPLOAD_MAX_BYTES`. A file of exactly 20 MB is read.
- Messages (BR-J9), exact text, in one record keyed by kind:

```ts
export type JoinInputMessage =
  | 'notInviteLink'
  | 'noQr'
  | 'notInviteQr'
  | 'badImage'
  | 'tooLarge'
  | 'readerFailed'
  | 'reading';

export const JOIN_INPUT_MESSAGES: Record<JoinInputMessage, string> = {
  notInviteLink: "That isn't a Hati invite link. Paste the whole link, or upload the QR image.",
  noQr: "Couldn't find a QR code in that image. Try a clearer screenshot, or paste the link instead.",
  notInviteQr: "That QR code isn't a Hati invite.",
  badImage: "Couldn't open that image. Try a screenshot saved as PNG or JPEG.",
  tooLarge: 'That image is too large. Try a screenshot of the QR instead.',
  readerFailed: "Couldn't load the QR reader. Check your connection and try again.",
  reading: 'Reading the QR…',
};
```

`reading` is a status, not an error. The others are errors.

## 6. UI

### 6.1 The nav slot by width and tab (BR-J10, decision 7)

**Approach (S1).** The slot renders up to three things, and CSS decides which are visible:

| Control | Rendered when | Hidden by CSS |
|---|---|---|
| The + (`Button fab`, today's element, `data-tour="new-session"`) | `showNewSession` (unchanged: every top-level tab except an empty Home) | at 641px and up, **unless** the tab is Home (`className={screen.kind === 'home' ? undefined : styles.phoneOnly}`) |
| Desktop "Join a session" (`Button variant="primary"`, `id="nav-join"`) | `screen.kind === 'collection' && joinAvailable` | at 640px and below (`styles.desktopOnly`) |
| `PlusMenu` | `plusMenu !== null` (only ever set at phone width, section 6.2) | n/a |

Result:

| | Home | Collection | History |
|---|---|---|---|
| 641px and up | + shows as "+ New Session" (as today) | "Join a session", or nothing while `!joinAvailable` | nothing |
| 640px and below | + (no + on an empty Home, as today) | + | + |

`App.module.css`, appended:

```css
/* The nav slot by width (BR-J10). The + stays one mounted element at every width and is only
   hidden, so the tour's new-session target is never remounted or duplicated. The element
   selector keeps these above Button's own `display: inline-flex`, whichever stylesheet loads
   last. */
@media (min-width: 641px) {
  button.phoneOnly {
    display: none;
  }
}

@media (max-width: 640px) {
  button.desktopOnly {
    display: none;
  }
}
```

Why CSS for visibility: the + stays the same mounted element on every tab and at every width,
which is the rule the tour depends on (`docs/mobile-breakpoints.md`: "repositioned rather than
duplicated"). The layout also never waits on JS. `display: none` takes hidden controls out of the
accessibility tree, so a hidden + or Join is neither announced nor focusable.

What needs JS (`usePhoneWidth`, section 6.5):

```ts
const phone = usePhoneWidth();
const joinAvailable = joinOffered({ ... });          // section 5.2
const plusOpensMenu = phone && joinAvailable;
```

The + becomes:

```tsx
<Button
  variant="primary"
  fab
  id={PLUS_ID}                                        // 'new-session-plus'
  className={screen.kind === 'home' ? undefined : styles.phoneOnly}
  aria-label={plusOpensMenu ? 'New or join a session' : 'New Session'}
  aria-haspopup={plusOpensMenu ? 'menu' : undefined}
  aria-expanded={plusOpensMenu ? plusMenu !== null : undefined}
  aria-controls={plusMenu !== null ? 'plus-menu' : undefined}
  data-tour="new-session"
  onClick={
    plusOpensMenu ? () => setPlusMenu((m) => (m === null ? screen.kind : null)) : newSession
  }
>
  <PlusIcon />
  <span>+ New Session</span>
</Button>
```

- Desktop Home: `phone` is false, so the + is "+ New Session" with the name "New Session", no
  popup attributes, and one click runs `newSession` (AC-5.7). It is unchanged from today.
- During the tour (`phase !== 'off'`) or while `!joinAvailable`, `plusOpensMenu` is false, so
  the phone + runs `newSession` as today: the tour's `startSession(null)`, or New Session
  (AC-5.9, AC-5.10).
- Desktop "Join a session": `onClick={() => openJoin(NAV_JOIN_ID)}`. It has no icon, no "+" and
  no `data-tour`, and its name is its label (AC-1.1, A9).
- History desktop: the + is hidden and there's no Join, so the row holds only the tabs, at the
  left (AC-1.3). The nav pill is taller than a `md` Button (about 43px against 31px), so the row's
  height doesn't change when the slot is empty and no heading moves (AC-6.4). The developer
  confirms this by measuring.
- 641px: the tabs (about 270px) plus "Join a session" (about 120px) fit in 593px (AC-1.5).

The `actions` prop becomes a fragment: `{showNewSession && <the +/>}`, then
`{plusMenu !== null && <PlusMenu …/>}`, then `{screen.kind === 'collection' && joinAvailable &&
<desktop Join/>}`. The `.row`'s `justify-content: space-between` still puts the visible control
at the right.

Constants in `App.tsx`: `PLUS_ID = 'new-session-plus'`, `NAV_JOIN_ID = 'nav-join'`,
`HOME_JOIN_ID = 'home-join'`, and `type JoinOpener = typeof PLUS_ID | typeof NAV_JOIN_ID |
typeof HOME_JOIN_ID`.

### 6.2 The phone + menu (`src/components/layout/PlusMenu.tsx`)

**State in `App`.** The tab it's open on:

```ts
/** The tab the phone + menu is open on, or null when it's closed. */
const [plusMenu, setPlusMenu] = useState<Screen['kind'] | null>(null);
// It closes when the tab changes, the window leaves phone width, or joining stops being offered:
// the tour starting, a join flow opening (BR-J10, AC-5.4, AC-5.8).
if (plusMenu !== null && (plusMenu !== screen.kind || !plusOpensMenu)) setPlusMenu(null);
```

Place `usePhoneWidth()`, `joinOffered(...)` and this reset **above** the
`sync.status === 'loading'` early return, next to `showNewSession`, because hooks can't follow an
early return.

**Props.**

```ts
type Props = {
  onNew: () => void;
  onJoin: () => void;
  /** `refocus` puts focus back on the + (Escape, Tab); a tap outside or focus leaving doesn't. */
  onClose: (refocus: boolean) => void;
  /** The +'s id. Focus moving to it isn't "leaving", because its own click toggles the menu. */
  toggleId: string;
};
```

**Markup.** A fragment, no `data-tour` anywhere:

```tsx
<>
  {/* Under the tab pill and the + (z 20), over everything else, so a tap outside closes the
      menu and does nothing else, while a tab or the + still works (AC-5.4). */}
  <div className={styles.backdrop} aria-hidden="true" onClick={() => onClose(false)} />
  <div
    id="plus-menu"
    ref={menuRef}
    role="menu"
    aria-label="New or join a session"
    className={styles.menu}
    onKeyDown={keys}
    onBlur={leave}
  >
    <button type="button" role="menuitem" tabIndex={-1} className={styles.item} onClick={onNew}>
      New session
    </button>
    <button type="button" role="menuitem" tabIndex={-1} className={styles.item} onClick={onJoin}>
      Join a session
    </button>
  </div>
</>
```

Use `onClick` on the backdrop, not `onPointerDown`. If the backdrop went away on pointer-down, the
tap's click would land on whatever is underneath.

**Behaviour.**

- On mount, `useEffect(() => first item.focus(), [])`. That covers AC-5.5's "opening from the
  keyboard puts focus on the first item", and it means Escape always reaches the menu's handler.
  A tap doesn't show a focus ring, because programmatic focus after a pointer interaction doesn't
  match `:focus-visible`.
- `keys(e)`. The items are `menuRef.current.querySelectorAll('[role="menuitem"]')` and the
  current one is `document.activeElement`:
  - `ArrowDown` / `ArrowUp`: `preventDefault`, focus the next / previous item, wrapping.
  - `Home` / `End`: `preventDefault`, focus the first / last item.
  - `Escape` and `Tab`: `preventDefault`, then `onClose(true)` (S8).
  - Enter and Space: nothing to add. The items are real `<button>`s, so these click natively.
- `leave(e)` (focusout): if `e.relatedTarget` is non-null, isn't inside the menu and isn't
  `document.getElementById(toggleId)`, call `onClose(false)`. This closes the menu when a modal
  dialog (What's new, a guide offer, "Already settled?") opens and takes focus (BR-J10, "a dialog
  opening"). A null `relatedTarget` (iOS taps) is ignored, because the backdrop handles taps.

**Wiring in `App`.**

```tsx
const focusPlus = () => document.getElementById(PLUS_ID)?.focus();
…
<PlusMenu
  toggleId={PLUS_ID}
  onClose={(refocus) => {
    setPlusMenu(null);
    if (refocus) focusPlus();
  }}
  onNew={() => {
    // Focus goes to the + first, so NewSessionDialog's close hands focus back to it rather than to
    // the menu item, which is gone by then.
    focusPlus();
    setPlusMenu(null);
    setNaming(true);
  }}
  onJoin={() => {
    focusPlus();
    openJoin(PLUS_ID);
  }}
/>
```

**CSS (`PlusMenu.module.css`), all inside `@media (max-width: 640px)`.** The menu only ever
renders at phone width.

```css
@media (max-width: 640px) {
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 19;
  }

  /* Above the + and clear of the tab pill: the pill's top sits about 83px above the bottom edge
     (16px offset, 6px padding twice, 2px border, about 53px tabs). Right-aligned with the + (A20). */
  .menu {
    position: fixed;
    right: calc(env(safe-area-inset-right) + 16px);
    bottom: calc(env(safe-area-inset-bottom) + 92px);
    z-index: 21;
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 180px;
    max-width: calc(100vw - 32px);
    padding: 6px;
    border: 1px solid var(--border2);
    border-radius: var(--radius);
    background: var(--surface);
    box-shadow: var(--shadow-md);
  }

  .item {
    min-height: 44px;
    padding: 0 14px;
    border: 0;
    border-radius: var(--radius-sm);
    background: none;
    color: var(--text);
    font: inherit;
    font-size: 14px;
    text-align: left;
    cursor: pointer;
  }

  .item:hover,
  .item:focus-visible {
    background: var(--surface2);
    outline: none;
    box-shadow: none;
  }
}
```

The developer measures the pill's `getBoundingClientRect().top` against the menu's bottom at
360 x 740 and 375 x 667, and raises the 92px if there's less than an 8px gap (AC-5.6). The menu is
about 104px tall, so at 375 x 667 its top is about 473px down, well clear of the dev tools icon,
which is centred at about 333px. Dialogs are in the top layer, so they're always above the menu.

### 6.3 The "Join a session" dialog (`src/components/join/JoinSessionDialog.tsx`)

**Props.** `{ onInvite: (token: string) => void; onCancel: () => void }`. It is mounted only while
open, so every opening starts empty.

**Markup**, on `ModalDialog` (`labelledBy="join-session-title"`, `onCancel={onCancel}`):

```tsx
<form className={confirm.body} onSubmit={submit} noValidate>
  <h2 id="join-session-title" ref={titleRef} tabIndex={-1} className={`${confirm.title} ${styles.title}`}>
    Join a session
  </h2>
  <p className={confirm.message}>
    Paste the invite link you were sent, or upload a picture of its QR code.
  </p>
  <div className={styles.field}>
    <label htmlFor="join-session-link" className={styles.label}>Invite link</label>
    <input
      id="join-session-link"
      ref={inputRef}
      type="text"
      inputMode="url"
      autoComplete="off"
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      value={text}
      aria-describedby="join-session-message"
      aria-invalid={message === 'notInviteLink' ? true : undefined}
      onChange={change}
    />
    <p
      id="join-session-message"
      role="status"
      className={message !== null && message !== 'reading' ? styles.error : styles.status}
    >
      {message === null ? '' : JOIN_INPUT_MESSAGES[message]}
    </p>
  </div>
  <Button className={styles.upload} disabled={reading} onClick={() => fileRef.current?.click()}>
    Upload QR image
  </Button>
  <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void pick(e)} />
  <div className={confirm.actions}>
    <Button onClick={onCancel}>Cancel</Button>
    <Button type="submit" variant="primary" disabled={reading || text.trim() === ''}>
      Continue
    </Button>
  </div>
</form>
```

- The status `<p>` is **always rendered** (empty when there's no message), so screen readers
  announce every message that appears in it (AC-3.11). `role="status"` is polite and atomic.
- `accept="image/*"` gives the photo library and camera on phones, and an image file chooser on
  desktop (AC-3.1). The input is `hidden`, so it's neither focusable nor counted by the dialog's
  first-focus search.

**State.** `text: string`, `message: JoinInputMessage | null`, `reading: boolean`, and a `closed`
ref set exactly as `JoinFlow` does it, which survives StrictMode's double effect:

```ts
useEffect(() => {
  closed.current = false;
  return () => {
    closed.current = true;
  };
}, []);
```

**Focus on open (A21, AC-1.11).** The title comes first in the DOM with `tabIndex={-1}`, so
`showModal` gives it focus rather than the field. On a phone the keyboard therefore stays down.
`ModalDialog`'s `showModal` effect runs first (child before parent), then this one fixes the
result either way:

```ts
useEffect(() => {
  // A phone gets the title, so the keyboard waits until the field is tapped and doesn't cover
  // Upload QR image. A desktop gets the field, ready to paste into.
  if (window.matchMedia('(max-width: 640px)').matches) titleRef.current?.focus();
  else inputRef.current?.focus();
}, []);
```

`styles.title` is `outline: none` on `:focus`, because the title isn't a control.

**Typing (AC-2.7).** `change` sets `text`. If `message` is an error (anything except `'reading'`),
it clears it. "Reading the QR…" stays until the read ends.

**Continue / Enter (AC-2.1 to AC-2.6, AC-2.8 to AC-2.10).** The form's submit button is Continue,
so Enter in the field submits, and does nothing while Continue is disabled.

```ts
const submit = (e: FormEvent) => {
  e.preventDefault();
  if (reading || text.trim() === '') return;
  const token = inviteTokenFrom(text);
  if (token === null) setMessage('notInviteLink');   // text kept, no request (AC-2.6)
  else onInvite(token);
};
```

**Upload (AC-3.2 to AC-3.15).**

```ts
const pick = async (e: ChangeEvent<HTMLInputElement>) => {
  const file = e.target.files?.[0];
  e.target.value = '';                    // the same file can be picked again (AC-3.10)
  if (!file) return;                      // the picker was dismissed
  if (file.size > QR_UPLOAD_MAX_BYTES) {  // straight away, nothing read (AC-3.7)
    setMessage('tooLarge');
    return;
  }
  setMessage('reading');
  setReading(true);
  const result = await readQrImage(file);
  if (closed.current) return;             // Cancel or Escape while reading (AC-3.12)
  setReading(false);
  if (result.kind !== 'found') {
    setMessage(result.kind);              // 'noQr' | 'badImage' | 'readerFailed'
    return;
  }
  const token = inviteTokenFrom(result.text);
  if (token === null) setMessage('notInviteQr');
  else onInvite(token);                   // no extra Continue (A15); text in the field is ignored (AC-3.15)
};
```

While reading, Upload and Continue are disabled. Cancel and Escape still work: they unmount the
dialog, and the result is dropped (AC-3.11, AC-3.12).

**CSS (`JoinSessionDialog.module.css`).**

```css
.title:focus {
  outline: none;
}

/* The label over the field, as the profile name's (ProfileNameField.module.css). */
.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 6px;
}

.label {
  font-size: 12px;
  font-weight: 500;
  color: var(--text2);
}

.status,
.error {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.status {
  color: var(--text2);
}

/* As JoinFlow's error (JoinFlow.module.css). */
.error {
  color: var(--danger-text);
}

/* Its own size at the left, rather than stretched across the dialog by the column. */
.upload {
  align-self: flex-start;
}
```

There are no phone rules. `ModalDialog` already gives the phone sheet centring in the visible
viewport (`NewSessionDialog.module.css` `dialog.sheet`), so with the keyboard up the field and
Continue stay visible (AC-1.12). The dialog is `min(26rem, 100vw - 2rem)` wide, so there's no
horizontal scroll at 360px.

### 6.4 Reading a QR picture (`src/components/join/readQrImage.ts`)

Browser-only (DOM, canvas). It isn't unit-tested, and the tester checks it (section 8).

```ts
export type QrImageRead =
  | { kind: 'found'; text: string }
  | { kind: 'noQr' }
  | { kind: 'badImage' }
  | { kind: 'readerFailed' };

/**
 * The text of the QR code in a picture (BR-J7). The picture is decoded by the browser, scaled to
 * at most QR_SCAN_MAX_SIDE on its long side so a large photo can't exhaust a phone's memory, and
 * put on white so a transparent PNG scans. jsQR is imported here, on first use, so it never
 * lands in the main bundle. A failed import isn't kept, so the next pick tries again.
 */
export async function readQrImage(file: File): Promise<QrImageRead>
```

Steps:

1. `const url = URL.createObjectURL(file)`, then in `try { … } catch { return { kind: 'badImage' } }
   finally { URL.revokeObjectURL(url) }`:
   - `const img = new Image(); img.src = url; await img.decode();`. This rejects for non-images,
     corrupt files, PDFs, and HEIC where the browser can't decode it (desktop Chrome) (AC-3.6).
   - If `img.naturalWidth === 0 || img.naturalHeight === 0`, return `badImage`.
   - `const { width, height } = scanSize(img.naturalWidth, img.naturalHeight)`. Make a canvas that
     size and `getContext('2d')` (null gives `badImage`). Draw `fillStyle = '#ffffff'`,
     `fillRect(0, 0, width, height)`, then `drawImage(img, 0, 0, width, height)`.
   - `const pixels = ctx.getImageData(0, 0, width, height)`. The object URL is same-origin, so the
     canvas isn't tainted.
2. The reader: `try { ({ default: jsQR } = await import('jsqr')) } catch { return { kind:
   'readerFailed' } }` (AC-3.14). Type the variable as `(typeof import('jsqr'))['default']`, a
   type-only import that is erased at build.
3. `const code = jsQR(pixels.data, pixels.width, pixels.height, { inversionAttempts: 'dontInvert' })`
   (S6).
4. Return `code === null || code.data === '' ? { kind: 'noQr' } : { kind: 'found', text: code.data }`.

The image is decoded before the reader is fetched, so a bad file costs no download.

**HEIC (AC-3.9).** On iOS the photo picker hands the page a JPEG for `accept="image/*"`, and
Safari 17+ decodes HEIC itself anyway, so it reads as a JPEG. Desktop Chrome can't decode HEIC,
so `img.decode()` rejects and the user sees `badImage`. No HEIC code is needed.

**Responsiveness (AC-3.8).** Decoding is async. jsQR runs synchronously on at most 1600 x 1600
pixels (about 2.6 MP), which takes a fraction of a second on a phone. "Reading the QR…" has
already painted, because `img.decode()` yields first. No Web Worker; see risks.

**jsQR's module shape**, checked on the 1.4.0 tarball: `main` is a UMD build whose
`module.exports` is the function itself (`jsQR.default` is also set), and `types` declares
`export default jsQR`. Vite's CommonJS interop gives `(await import('jsqr')).default` as the
function in dev and in build.

**Installing it.** `package.json` pins every dependency with a caret (`"react": "^18.3.1"`), so:

```sh
npm install jsqr@^1.4.0
```

This writes `"jsqr": "^1.4.0"` under `dependencies`, alphabetically after `@vercel/postgres`, and
updates `package-lock.json`. Commit both. 1.4.0 is the latest version. It has no dependencies and
no install scripts, so `allowScripts` needs no entry. Its licence is Apache-2.0.

**Its own chunk (AC-3.13).** After `npm run build`:

- `ls dist/assets` shows a separate `jsQR-<hash>.js` chunk;
- `grep -l dontInvert dist/assets/index-*.js` finds nothing, so jsQR's code isn't in the main
  chunk;
- report the chunk's size.

In the browser, the Network panel shows the chunk requested only on the first image pick, not on
load or when the dialog opens. In dev, Vite may pre-bundle `jsqr` on first use and reload the page
once. That doesn't happen in a build.

### 6.5 `usePhoneWidth` (`src/hooks/usePhoneWidth.ts`)

```ts
import { useSyncExternalStore } from 'react';

/** The phone breakpoint, as every mobile style uses it (docs/mobile-breakpoints.md). */
const PHONE = '(max-width: 640px)';

const subscribe = (onChange: () => void) => {
  const list = window.matchMedia(PHONE);
  list.addEventListener('change', onChange);
  return () => list.removeEventListener('change', onChange);
};

const isPhone = () => window.matchMedia(PHONE).matches;

/** Whether the window is at phone width, kept current as it's resized. */
export function usePhoneWidth(): boolean {
  return useSyncExternalStore(subscribe, isPhone, () => false);
}
```

The query string is the same one CSS uses, so the JS and the CSS can't disagree about the
breakpoint. `useSyncExternalStore` reads it during the first render, so nothing flashes.

### 6.6 Hand-off to `JoinFlow`, and focus (BR-J5, A17, AC-1.10, AC-4.6)

**State in `App`.**

```ts
/** "Join a session" is open, with the control to give focus back to when it ends without landing. */
const [joinPaste, setJoinPaste] = useState<{ returnTo: JoinOpener } | null>(null);
```

The `join` state type becomes `{ raw: string; started: boolean; returnTo?: JoinOpener } | null`.
Its initialiser (the stash) is unchanged and sets no `returnTo`.

`joinActive` becomes `join !== null || joinPaste !== null`. Every existing reader of `joinActive`
then waits for the paste dialog too, which is BR-J8 / A19 / AC-4.8:

- `whatsNewOpen`;
- `promptShowing`, so the visit's guide offer is used up as `JoinFlow`'s is;
- the welcome effect;
- `canAsk` ("Already settled?").

Don't change `joinFlowReady` or the stash effect.

**Opening.**

```ts
const openJoin = (returnTo: JoinOpener) => {
  setPlusMenu(null);
  setJoinPaste({ returnTo });
};
```

**Rendering.** Next to `JoinFlow`:

```tsx
{joinPaste !== null && (
  <JoinSessionDialog
    onCancel={() => {
      focusAfterJoin.current = joinPaste.returnTo;
      setJoinPaste(null);
    }}
    onInvite={(token) => {
      // Straight to a started flow: the user is signed in and everything has loaded (BR-J2), so
      // there is no stash and no address change (BR-J6, AC-4.7).
      setJoin({ raw: token, started: true, returnTo: joinPaste.returnTo });
      setJoinPaste(null);
    }}
  />
)}
```

Both updates land in one commit: the paste dialog unmounts and `JoinFlow` mounts its
"Checking the invite link…" dialog, which takes focus through `showModal`.

**`closeJoin`.** Add one line at the top. Everything else stays:

```ts
// A join that began in "Join a session" gives focus back to the control it was opened from (AC-4.6).
if (to === null && join?.returnTo) focusAfterJoin.current = join.returnTo;
```

**Focus return**, following the `focusHelp` pattern:

```ts
/** The control to focus once "Join a session" and any join flow it started have closed without landing. */
const focusAfterJoin = useRef<JoinOpener | null>(null);
useEffect(() => {
  const id = focusAfterJoin.current;
  if (id === null || joinPaste !== null || join !== null) return;
  focusAfterJoin.current = null;
  document.getElementById(id)?.focus();
}, [join, joinPaste]);
```

Why by `id` and in an effect:

- The browser's own focus return can't be relied on here. When the paste dialog opened from a
  menu item, that item is gone. When `JoinFlow` follows the paste dialog, its `showModal` records
  no useful opener.
- The opener may be re-rendered as a new element, because BR-J2 hides the nav and empty-state
  Join controls while `JoinFlow` is open (S4).
- `App`'s effect runs after the children's unmounts in the same commit, so the dialogs are
  closed and the re-rendered opener exists when it focuses.

A join that lands (`to !== null`) moves to Collection as today, with no focus change.

### 6.7 Home's empty state (decision 8, AC-1.6, AC-5.11)

`HomePage` gets an optional prop:

```ts
/** Opens "Join a session"; when absent (tour, not loaded, practice) the empty state offers only New Session. */
onJoinSession?: () => void;
```

In the empty state, directly after the existing "+ New Session" button, which is untouched,
`data-tour` included:

```tsx
{onJoinSession && (
  <Button size="lg" id="home-join" onClick={onJoinSession}>
    Join a session
  </Button>
)}
```

It uses the default (secondary) variant at `lg`, with no `data-tour`. `App` passes
`onJoinSession={joinAvailable ? () => openJoin(HOME_JOIN_ID) : undefined}`. During the tour
`joinAvailable` is false, so only the spotlit "+ New Session" shows (A13).

`EmptyState.module.css`, appended after the `.empty > button` rule:

```css
/* A second action sits just under the first, rather than a full section's gap away. */
.empty > button + button {
  margin-top: 8px;
}
```

No current empty state has two buttons, so nothing else changes. The HomePage doc comment ("New
sessions are started from the action in the nav row") gets "or from the empty state's buttons".

### 6.8 Collection's empty-state copy (A11, AC-1.7)

In `CollectionPage.tsx`, change only the description of "Nothing to collect yet" to:

`Finish a session, or join one you were invited to, and it will show up here.`

"All settled" is unchanged. Nothing is added to `CollectionPage`: no Join button in any state.

### 6.9 Summary row alignment (decisions 5 and 10, AC-6.1 to AC-6.6)

**Cause.** `.headRow` aligns baselines. In baseline alignment, the item whose baseline is
furthest below its top margin edge sits flush at the top, and the others are pushed down to meet
it. With body `line-height: 1.45`:

- the 10px heading's baseline is about 10.7px below its top;
- the 12px "Need help?" (`line-height: 1.45`, 2px padding) has its baseline about 14.8px below its
  top on desktop. On a phone, with 12px padding and a -10px margin, its margin edge is in the
  same place, so the distance is the same.

So the link sits flush and pushes "Summary" about 4px down.

**Fix.** Keep the baseline alignment, so the link's text still sits on the heading's baseline.
Give the link a negative top margin, only in this row, so its baseline is never the furthest
below its top. The heading is then flush at the row's top, exactly as Home's and History's bare
`h2`s are. The link is the one placed by baseline, so its position doesn't depend on the exact
margin, only on the margin being negative enough. Margin + padding of -10px leaves about 6px of
slack for font metrics (the fallback font before DM Sans loads included).

`CollectionPage.module.css`. Add after `.help`:

```css
/* "Need help?" is taller than the 10px Summary heading, and the row lines them up by baseline,
   so the link used to push Summary about 4px below Home's and History's first heading. Pulling
   the link's top margin in means the heading always sits flush and the link is the one placed on
   the shared baseline: it looks the same, and Summary no longer moves (decision 10). Any value
   whose margin + padding is below about -4px does this; -10px leaves room for font metrics. */
.headRow .help {
  margin-top: -12px;
}
```

and inside the existing `@media (max-width: 640px)` block, after `.help`'s
`padding-block` / `margin-block` rule:

```css
  /* The same -10px margin + padding at phone width, where the padding is 12px; the bottom keeps
     the -10px that gives the touch target's height back. */
  .headRow .help {
    margin-top: -22px;
  }
```

- The selector is scoped to `.headRow`, so `.helpRow`, the empty-state and profile-error row, is
  untouched (A22).
- `.help`'s font size, line height, padding, colour, icon and focus ring are unchanged (AC-6.3).
  Expenses' "Need help?" (`SessionWorkspace.module.css`) is untouched (AC-6.6).
- Where the link ends up: its border box starts about 4px above the row on desktop, inside the
  nav row's 16px bottom margin. On a phone it starts about 14px above, inside the header's 28px
  bottom margin (the nav row is out of flow there). Nothing it overlaps can be tapped. The phone
  touch target is still 41px tall.
- The row's height is now the heading's (14.5px plus its 0.75rem margin), the same as on Home and
  History, so the tiles below line up too.
- Home's and History's headings are not touched.

**Measuring (AC-6.5).** At 1280 x 800 and 360 x 740, the developer reads
`getComputedStyle` (font size, weight, letter spacing, line height, text transform, colour) and
`getBoundingClientRect().top` for "In Progress", "Summary", "Outstanding" and "Settled sessions",
and reports both. All four use `HomePage.module.css .heading` today, so they're expected to be
identical. If one differs, report it and match it to `.heading`; don't change `.heading`.

### 6.10 What's new (decision 9, A26, AC-7.1, AC-7.2)

In `WHATS_NEW_NOTES`, insert after the `'Collection and History.'` note:

```ts
{
  version: 3,
  title: 'Join a session.',
  body: 'Got an invite link or a picture of its QR? On a computer, click Join a session in Collection. On a phone, tap + and choose Join a session. Then paste the link or upload the picture.',
},
```

`WHATS_NEW_VERSION` stays 3. If v3 reaches uat before this ships, the shipper (devops) asks the
owner, and the note becomes a `version: 4` note at the top with `WHATS_NEW_VERSION = 4`. The
tests' expected lists are updated then (A26). This spec builds the v3 form.

## 7. Onboarding tour impact

- **`data-tour="new-session"`**: it stays on the same two elements, the nav slot's + (`App.tsx`)
  and Home's empty-state "+ New Session" (`HomePage.tsx`). It isn't moved, renamed or
  duplicated. The + is still one mounted element at every width. On desktop Collection and History
  it's now hidden by CSS, but tour step 1 is on Home only, where it's visible at both widths.
  Home's two `new-session` elements are never mounted together, as today (`showNewSession`).
- No new `data-tour`. `PlusMenu`, its items, the desktop "Join a session" and Home's "Join a
  session" have none (BR-J11).
- During the tour (`phase === 'running'`), `joinAvailable` is false:
  - the + skips the menu and runs `startSession(null)`, so step 1's "one tap on the highlighted
    button" is unchanged (AC-5.9);
  - Home's empty state shows only "+ New Session";
  - the desktop Collection slot is empty.
- Practice screens aren't `TOP_LEVEL`, so they have no nav row and no + (AC-1.8).
  `PracticeCollection` renders `CollectionPage`, which gets only the copy and CSS change.
- Tour and guide text are unchanged (A23).
- Run `src/components/onboarding/steps.test.ts`, `targets.test.ts` and `guides/guides.test.ts`.
  All must pass unchanged, plus the new `targets.test.ts` case in section 8.

## 8. Test plan

All tests are static: Vitest with `renderToStaticMarkup` or source reads, with no jsdom or
testing-library. Write the lib tests first and watch them fail.

### 8.1 Vitest

| Test file | Cases | Covers |
|---|---|---|
| `src/lib/joinLink.test.ts` (extend) | `inviteTokenFrom`: a bare token; a bare token with spaces or a newline around it; `https://hati-uat.vercel.app/?join=T`; a `http://localhost:3000/?join=T` link; `hati.app/?join=T` (no scheme); "Join here: https://…/?join=T. Thanks!"; a link in brackets or quotes (`(…?join=T)`, `"…?join=T"`, `…?join=T”`); `?join=T&x=1`; `?join=T#x`; `?x=1&join=T`; a percent-encoded token; a malformed `%` gives null; two links gives the first; first `join=` broken and second valid gives null; no `join=` gives null; `?join=` empty gives null; a 21-character and a 23-character value give null; `?rejoin=T` gives null; plain words give null; an empty string gives null | AC-2.1 to AC-2.4, AC-2.6, AC-2.9, AC-2.10, BR-J3, BR-J4 |
| `src/lib/joinedSessions.test.ts` (extend) | `joinOffered`: true when ready; false for each of `loaded: false`, `profileStatus` `'loading'` and `'error'`, `phase` `'intro'`, `'running'` and `'done'`, `practice: true`, `joinOpen: true` | BR-J2, A12, A13, AC-1.4, AC-5.10 |
| `src/lib/joinInput.test.ts` (new) | The seven `JOIN_INPUT_MESSAGES` texts, exactly. `QR_UPLOAD_MAX_BYTES === 20 * 1024 * 1024`. `scanSize`: 800 x 900 unchanged; 4032 x 3024 to 1600 x 1200; 1290 x 2796 to 738 x 1600; 3024 x 4032 to 1200 x 1600; 1600 x 1 stays; 100000 x 1 gives a height of 1, never 0 | BR-J7, BR-J9, AC-3.7, AC-3.8 |
| `src/components/join/JoinSessionDialog.test.ts` (new) | Markup: a `<dialog` with `aria-labelledby="join-session-title"`; the title "Join a session" with that id and `tabindex="-1"`; the hint line; a `<label for="join-session-link">Invite link</label>` and an input with that id; "Upload QR image"; Cancel; Continue `disabled`; `type="file"` with `accept="image/*"` and `hidden`; an empty `role="status"` with `id="join-session-message"`; no `data-tour`. Source: no file under `src/` has a static `from 'jsqr'` or `from "jsqr"`; `readQrImage.ts` contains `await import('jsqr')` | AC-1.9, AC-3.1, AC-3.11, AC-3.13 |
| `src/components/layout/PlusMenu.test.ts` (new) | Markup: `role="menu"` with `id="plus-menu"` and `aria-label="New or join a session"`; exactly two `role="menuitem"`, "New session" before "Join a session", each `tabindex="-1"`; an `aria-hidden="true"` backdrop; no `data-tour` | AC-5.1, AC-5.5, AC-5.13 |
| `src/pages/HomePage.test.ts` (new) | Rendered in `PracticeSessionsProvider` (seed `[]`, loaded): with `onJoinSession`, "+ New Session" then "Join a session" (`id="home-join"`), `data-tour="new-session"` exactly once, and the Join button's tag has no `data-tour`. Without `onJoinSession`: no "Join a session" | AC-1.6, AC-5.11, AC-5.13 |
| `src/pages/CollectionPage.test.ts` (extend) | The empty state reads the new description; "Join a session" appears in neither the empty render nor the `K1` render | AC-1.7, AC-5.14 |
| `src/components/collection/joinedCards.test.ts` (update) | Line 969 slices the source at `'Finish a session and it will show up here'`; change the anchor to the new text, otherwise the test isn't checking what it says | (keeps an existing test honest) |
| `src/lib/whatsNew.test.ts` (update) | The `WHATS_NEW_NOTES` `toEqual` list gains the note; the `latest` titles gain `'Join a session.'`; "is on release 3" stays | AC-7.1, AC-7.2 |
| `src/components/onboarding/dialogs.test.ts` (update) | `v3` gains `'Join a session.'`; the test name "seven notes" becomes "eight notes" | AC-7.1 |
| `src/components/onboarding/targets.test.ts` (extend) | New `describe('the new-session target (AC-5.13)')`: `data-tour="new-session"` is declared exactly once in `src/App.tsx` and once in `src/pages/HomePage.tsx`, and nowhere else under `src/`; `PlusMenu.tsx` and `JoinSessionDialog.tsx` declare no `data-tour` | AC-5.13, BR-J11 |
| `steps.test.ts`, `guides/guides.test.ts` | Run unchanged; must pass | Tour rule |

### 8.2 ui-ux-tester checks (running app)

Run at 1280 x 800, 641px, 360 x 740 and 375 x 667, on a second account for the joins. Use the
real dev server on a free port, not :3000 (section 10).

| AC | Check |
|---|---|
| AC-1.1 to AC-1.5 | Nav slot on each tab at 1280 and 641; Collection one row at 641; History empty; during the tour replay, desktop Collection empty. |
| AC-1.6, AC-5.11 | Empty Home at both widths: two buttons, secondary under primary; only "+ New Session" during the tour. |
| AC-1.7, AC-1.8 | Collection in every state has no Join button; new copy; both practice guides have no +/Join. |
| AC-1.9 to AC-1.12 | Dialog contents; Escape, Cancel and backdrop close it with focus back on the opener; desktop focus in the field; on a phone no keyboard until the field is tapped; with the keyboard up, field and Continue visible. |
| AC-2.1 to AC-2.10 | Paste: a same-origin link, a link from another origin (qat or localhost), a bare token, a chat message, no scheme, Enter, a bad text (message, text kept, **no `/api/invites` request in the Network panel**), editing clears the message, a made-up token gives the dead dialog, two links, `&x=1`. |
| AC-3.1 to AC-3.15 | Upload: a Save QR PNG; Share with members screenshots, light and dark; an SOA QR screenshot; a selfie or receipt; a website QR; a renamed `.txt`; a PDF through "All files"; a file over 20 MB; a 12 MP photo (Cancel mid-read gives no dialog later); the same file twice; HEIC on a real iPhone (or report "not checked"); offline before the first pick, then back online and pick again; text in the field plus an image. |
| AC-3.13 | Network panel: no `jsQR-*.js` on load or when the dialog opens; one request at the first pick. |
| AC-4.1 to AC-4.9 | Each outcome through the paste route, from desktop Collection, Home's empty state and the phone menu; the announcement; landing; History redirect; Cancel from each join dialog puts focus back on the opener; no `hati:join` in `localStorage`, address unchanged, a refresh shows no dialog; What's new / guide offer / "Already settled?" don't open over the dialogs. |
| AC-5.1 to AC-5.14 | The menu on all three tabs; New session; Join a session; closing by second tap, outside tap (and that nothing under it activates), tab tap, Escape; keyboard (arrows wrap, Home/End, Enter/Space, Escape to the +, Tab closes); screen-reader names and states; geometry at 360 and 375 (16px from edges, items at least 38px, clear of the pill and the dev icon, under dialogs); widen past 640 with it open, then narrow; tour replay on a phone skips the menu; not-ready skips the menu. |
| AC-6.1 to AC-6.5 | `getBoundingClientRect().top` of the first heading on the three tabs at 1280 and 360, within 0.5px; with "Need help?" hidden in the tour; the link's computed style unchanged; no overlap with the tiles; the phone touch target at least 38px; the four headings' computed styles reported. |
| AC-7.1 to AC-7.3 | Dev "Preview What's new" shows the note fourth under Latest; a new account gets the tour. |

## 9. Documentation impact (for the documentation engineer, when asked)

- `README.md`: add `jsqr` to the stack line (line 318). Describe joining from inside the app
  (Collection on desktop, + on phones, Home's empty state; paste or upload).
- `docs/mobile-breakpoints.md` (640px section):
  - the + now opens a menu (`layout/PlusMenu.module.css`);
  - `App.module.css` `phoneOnly` / `desktopOnly` hide nav-slot controls by width;
  - `CollectionPage.module.css .headRow .help`'s phone margin.
- The user-facing docs in the Documentation vault: the join flow's ways in, the + menu, and the
  What's new note.
- The joined-sessions architecture doc (`docs/specs/joined-sessions-architecture.md`) may note a
  second entry point into `JoinFlow`, with no stash.

## 10. Tasks

Setup. The main checkout serves another branch on :3000, so don't stop it or edit it.

1. In the worktree: `npm ci`, then `npm install jsqr@^1.4.0` → verify: `package.json` has
   `"jsqr": "^1.4.0"`, and the lock file changed.
2. Copy (don't move) `.env.local` and `.vercel/` from the main checkout into the worktree, so
   `npm run build` (which needs `VITE_CLERK_PUBLISHABLE_KEY`) and `vercel dev` work. Run the app
   with `npx vercel dev --listen 3001` (or another free port).

Build, in order:

3. **Lib, tests first.**
   - Write the `joinLink.test.ts`, `joinedSessions.test.ts` and `joinInput.test.ts` cases, and see
     them fail.
   - Add `inviteTokenFrom`, `joinOffered`, and `src/lib/joinInput.ts`.
   - Verify: `npx vitest run src/lib`.
4. **What's new.** Add the note. Update `whatsNew.test.ts` and `dialogs.test.ts`. Verify: both
   pass.
5. **`usePhoneWidth`** hook.
6. **`readQrImage.ts`** (section 6.4).
7. **`JoinSessionDialog`** and its CSS module, plus its test. Verify: the test passes.
8. **`PlusMenu`** and its CSS module, plus its test. Verify: the test passes.
9. **`App.tsx`.**
   - Add the constants, `phone`, `joinAvailable`, `plusOpensMenu`, the `plusMenu` state with its
     reset, `joinPaste`, `join.returnTo`, `joinActive`, `openJoin`, `focusAfterJoin` with its
     effect, and the `closeJoin` line.
   - Build the nav `actions` fragment.
   - Render `JoinSessionDialog`.
   - Pass `onJoinSession` to `HomePage`.
   - Add the `App.module.css` rules.
   - Update the `NavTabs` `actions` comment.
10. **`HomePage.tsx`**: the prop, the button and the comment. Add the `EmptyState.module.css` rule
    and `HomePage.test.ts`.
11. **`CollectionPage`**: the copy and the `.headRow .help` CSS. Update `CollectionPage.test.ts`
    and the `joinedCards.test.ts` anchor.
12. **Tour test**: the new `targets.test.ts` case. Run `steps.test.ts`, `targets.test.ts` and
    `guides/guides.test.ts`.
13. **Checks**: `npm run lint`, `npx tsc -b`, `npm test`, `npm run build`, with real results.
    Confirm the jsQR chunk (section 6.4) and report its size.
14. **In the browser** (port from step 2):
    - measure the headings (section 6.9, AC-6.5);
    - measure the menu against the pill (section 6.2);
    - read a Save QR PNG and a screenshot;
    - paste a link;
    - give the URL and branch to the owner.

## 11. Risks and effort

| Risk | Guard |
|---|---|
| The tour's `new-session` target breaks | It stays on the same elements. The + is only hidden by CSS on desktop Collection and History, never remounted. During the tour the + behaves exactly as today. There's a new static test (AC-5.13), and the three tour test files run. |
| CSS and JS disagree about "phone" | Both use the literal `(max-width: 640px)`, and `matchMedia` evaluates it exactly as CSS does. |
| `phoneOnly` loses to `.btn`'s `display` depending on stylesheet order | The `button.` element selector raises specificity, the same trick as `dialog.sheet`. |
| The phone keyboard pops up on open (AC-1.11) | The title is first in the DOM with `tabIndex={-1}`, and the open effect refocuses the title at phone width. If a WebKit build still flashes the keyboard, the tester reports it from a real iPhone. |
| Focus lost after the dialogs (AC-4.6) | Focus is returned by `id` in an `App` effect after the dialogs unmount, the same pattern as `focusHelp`. |
| The menu covers the tab pill, or a tap through it activates something | Explicit z-order: backdrop 19, pill and + 20, menu 21. The 92px offset is measured in task 14. The backdrop uses `onClick`. |
| jsQR lands in the main bundle | Only a dynamic `import('jsqr')` (checked by a static test), and a build-output check in task 13. |
| A failed chunk download stays cached by the browser, so AC-3.14's retry fails | The app keeps no rejected promise (BR-J7). Some engines cache a failed dynamic import for the page's life. If the tester sees that, the remedy is a reload, and it's reported as a finding rather than worked around with a cache-busting loader. |
| jsQR blocks the main thread on a big photo | The image is scaled to 1600px first, `dontInvert` is used, and the status paints before the scan. A Web Worker is left out as speculative. |
| A giant-dimension image under 20 MB (a mostly blank 20000 x 20000 PNG) is decoded at full size | The browser rejects it or it decodes slowly. A rejection reads as `badImage`. It's rare and accepted. |
| The Summary fix depends on font metrics | The fix uses baseline alignment plus a margin that only has to be "negative enough", with about 6px of slack. AC-6.1/6.2 are measured at both widths. |
| Copy change breaks a source-slicing test | Its anchor is updated in task 11. |
| v3 What's new reaches uat first | A26: the shipper asks the owner, and the note moves to v4. |

**Effort: medium.** About 8 new files: 3 components or modules, 1 hook, 1 lib and their tests.
About 10 edited files. No backend work. The main risk is focus and phone behaviour, which only
the browser and a real phone can confirm.

## 12. Decisions for the user

None block the build. The owner may want to look at these defaults during review:

1. **S7**: Home's two empty-state buttons at their natural widths, rather than one shared width.
   Matching them would widen "+ New Session", which AC-1.6 keeps as today.
2. **S2**: a bare token followed by a full stop, or `join=` with no `?`/`&` before it, is refused
   (A7 as written).
3. **S6**: inverted (light-on-dark) QR codes aren't scanned. Hati's never are.
4. **A26**: v3 note now; it moves to v4 if v3 reaches uat first.

## 13. Owner feedback round 1 (2026-12-01)

Status: **ready to build.** The owner pre-approved going straight to the build after this addendum.
Built on `join-from-collection` at `811c2c2`. Size: **small to medium**. No schema, API or
dependency change. Where this section differs from sections 1 to 12, it wins. Requirements delta:
[`join-from-collection-requirements.md` section 10](join-from-collection-requirements.md).

### 13.1 What changes

The owner's brief (`giggly-leaping-anchor`, decisions settled):

1. **Phone only:** the nav row becomes one full-width floating pill, **Home · Collection · History ·
   New**, icon over label, with larger icons (Hati's own `HomeIcon`, `CollectionIcon`,
   `HistoryIcon`). The active tab gets a grey rounded background with a green icon and label. New is
   today's + (same element, same `id`, same `data-tour="new-session"`), moved into the pill, and
   the separate floating circle goes away. While the menu is open, New's icon is × and its label
   stays "New". The Collection count badge stays.
2. **The phone New menu** becomes a card of two rows, each with a coloured icon, a bold title and a
   muted subtitle: **Session** / "Log what everyone spent" (starts a new session) and **Collection**
   / "Track a shared bill" (opens the paste/upload dialog).
3. **Rename** "Join a session" to **"New Collection"**: desktop Collection's nav button is
   "+ New Collection"; Home's empty-state second button is "+ New Collection"; the dialog is titled
   "New Collection" with "Track a shared bill" under it; the What's new note is reworded.
4. Desktop is otherwise unchanged. The session workspace's tab bar (Expenses · Breakdown ·
   Summary) is unchanged at both widths.

Behaviour doesn't change: when the menu opens (`plusOpensMenu`), what each item does, focus
return, close rules, the tour skipping the menu, and the dialog's behaviour all stay as built.

### 13.2 Assumptions (defaults chosen here)

- **R1 No New item on an empty Home**, as today's + (`showNewSession`). On an empty Home the pill
  shows three tabs at a third each, and the empty state carries "+ New Session" (the tour's
  `new-session` target for a first-run account) and "+ New Collection". Showing New there too would
  mount `new-session` twice. Switching to Collection or History adds New and the tabs narrow from a
  third to a quarter. This is the same rule the floating + follows today.
- **R2 The session tab bar keeps its current pill.** `SessionTabs` shares `NavTabs.module.css`, so
  every new rule is scoped to a new `.bar` class that only `NavTabs` puts on its row.
- **R3 Colours** (Hati is dark-only, `tokens.css` `:root`):
  - pill `--surface` with a `--border` edge, closest to the reference's near-page-colour pill;
  - inactive icon and label `--text` (the reference's white; today's phone tabs are `--text2`);
  - active background `--border2`, icon and label `--accent-text`. `--accent` on `--border2` is
    about 3.4:1, under AA for 11px text; `--accent-text` is about 5.6:1. **Superseded by owner
    feedback round 3 (2026-12-01):** active background `--border`, icon and label `--accent-strong`
    (about 5.4:1), label weight 600, icon stroke 2.25. See the 13.5 snippet below.
- **R4 Menu icon colours:** Session `--accent` (green, the colour of "+ New Session"), Collection
  `--info` (blue), so the two rows read as different things. Subtitles are `--text2` (about 6.4:1
  on `--surface`); `--text3` would be about 3.4:1.
- **R5 Home's button keeps the "+":** "+ New Collection", the same label as desktop Collection's
  button. It stays secondary (default variant, `lg`), which already sets it apart.
- **R6 Accessible names.** New is announced "New session or collection" while it opens the menu,
  and "New Session" otherwise (desktop Home, the tour, not ready), as today. Both start with the
  visible "New". The menu is labelled "New". Each row is named by its title and described by its
  subtitle.
- **R7 Code names stay.** `JoinSessionDialog`, `PlusMenu`, `joinOffered`, `openJoin`, and the ids
  `nav-join`, `home-join`, `join-session-title`, `join-session-link`, `plus-menu` and
  `new-session-plus` aren't renamed. User-facing text and the comments that name the control by its
  label change.
- **R8 The dialog keeps its hint line.** "Track a shared bill" goes between the title and
  "Paste the invite link you were sent, or upload a picture of its QR code.", which still says what
  to do.
- **R9 No animation** for the + / × swap. Under `prefers-reduced-motion` there's nothing to turn
  off.
- **R10 `Button`'s `fab` prop is removed.** The + was its only user, and it no longer floats on
  its own. Its CSS is removed with it (orphans this change creates).
- **R11 `PlusMenu` moves out of the nav row** to just after `NavTabs` (13.4). The row becomes a
  fixed element, so it is its own stacking context. Inside it, the backdrop (z 19) would cover the
  tabs it has to leave tappable.

### 13.3 Layers touched

| Layer | File | Change |
|---|---|---|
| Icons | `src/components/shared/icons.tsx` | New `SessionIcon`. The doc comment's list gains "the New menu's rows". |
| UI | `src/components/layout/NavTabs.tsx` | Row gets `styles.bar`. `actions` comment reworded. |
| UI | `src/components/layout/NavTabs.module.css` | New `.bar` block (phone), `.newItem` / `.newWide` / `.newShort`, desktop hide for `.newShort`. Nothing existing edited. |
| UI | `src/components/layout/PlusMenu.tsx` | Rows with icon, title and subtitle; menu label "New"; doc comment. Behaviour code untouched. |
| UI | `src/components/layout/PlusMenu.module.css` | `.menu` and `.item` restyled as a card; new `.icon`, `.session`, `.collection`, `.text`, `.title`, `.subtitle`. |
| UI | `src/App.tsx` | The + loses `fab`, gains `navStyles.newItem`, icon swap, two labels and a new `aria-label`; `PlusMenu` moves after `NavTabs`; desktop button label; comments. |
| UI | `src/components/shared/Button.tsx`, `Button.module.css` | Remove `fab` (prop, doc, class, both `.fab` media blocks). |
| UI | `src/components/layout/PageShell.module.css` | Phone bottom clearance 96px to 104px. |
| UI | `src/components/home/DevToolsLauncher.module.css` | Phone panel clearance 84px to 96px (dev only). |
| UI | `src/components/join/JoinSessionDialog.tsx` + `.module.css` | Title "New Collection", subtitle, doc comment. |
| UI | `src/pages/HomePage.tsx` | Button label "+ New Collection", prop comment. |
| Lib | `src/lib/whatsNew.ts` | The v3 note's title and body. |
| Lib | `src/lib/joinedSessions.ts`, `src/lib/joinInput.ts` | Comment only: "Join a session" becomes "New Collection". |
| Tests | see 13.10 | |
| Types, schema, API, PDF, tour code | | **None.** |

Reused: `HomeIcon`, `CollectionIcon`, `HistoryIcon`, `PlusIcon`, `CloseIcon`; `NavTabs`'
`.tabIcon` (already hidden at 641px and up) and `.tabLabel`; the `button.<class>` specificity trick
from `App.module.css`; the cross-module import precedent (`SessionTabs` imports
`NavTabs.module.css`, `JoinSessionDialog` imports `ConfirmDialog.module.css`); `PlusMenu`'s whole
behaviour (focus, keys, `leave`, backdrop).

### 13.4 The bar's markup

**How New gets inside the pill.** `NavTabs` keeps its markup: `<div class="row">`, then
`<nav role="tablist">` with the three tabs, then `{actions}`. At phone width the **row** becomes the
pill, and the `<nav>` inside it is flattened, so the tabs and the `actions` button sit side by side
in one pill. New therefore stays outside the tablist (a menu button isn't a tab) and stays the
same mounted element in the same place in the tree. The desktop nav slot is **untouched**: `.bar`
has no rules at 641px and up, and the `+` keeps `phoneOnly` and its desktop label.

`NavTabs.tsx`, only this line changes:

```tsx
<div className={`${styles.row} ${styles.bar}`}>
```

and the `actions` comment becomes:

```ts
/** The nav slot's controls: New (the "+ New Session" button on desktop) and "+ New Collection".
    At phone width the row is the tab bar and New is its last item. */
```

**`App.tsx`.** Add `CloseIcon` to the icons import, and
`import navStyles from './components/layout/NavTabs.module.css';`. The `nav` constant becomes a
fragment, with `PlusMenu` after `NavTabs` (R11) and its props and handlers exactly as today:

```tsx
const nav = !TOP_LEVEL.has(screen.kind) ? null : (
  <>
    <NavTabs
      active={screen.kind as TabId}
      onChange={(tab) => setScreen({ kind: tab })}
      counts={{ collection: waitingCount }}
      actions={
        <>
          {showNewSession && (
            // One mounted element at every width, so the tour's new-session target is never
            // remounted or duplicated: "+ New Session" on desktop Home (hidden by CSS on desktop
            // Collection and History), and the tab bar's last item, New, on a phone.
            <Button
              variant="primary"
              id={PLUS_ID}
              className={`${navStyles.newItem} ${screen.kind === 'home' ? '' : styles.phoneOnly}`}
              aria-label={plusOpensMenu ? 'New session or collection' : 'New Session'}
              aria-haspopup={plusOpensMenu ? 'menu' : undefined}
              aria-expanded={plusOpensMenu ? plusMenu !== null : undefined}
              aria-controls={plusMenu !== null ? 'plus-menu' : undefined}
              data-tour="new-session"
              onClick={
                plusOpensMenu
                  ? () => setPlusMenu((m) => (m === null ? screen.kind : null))
                  : newSession
              }
            >
              {/* The icons show only on a phone (.tabIcon); × while the menu is open. */}
              {plusMenu !== null ? (
                <CloseIcon className={navStyles.tabIcon} />
              ) : (
                <PlusIcon className={navStyles.tabIcon} />
              )}
              <span className={navStyles.newWide}>+ New Session</span>
              <span className={navStyles.newShort}>New</span>
            </Button>
          )}
          {screen.kind === 'collection' && joinAvailable && (
            <Button
              variant="primary"
              id={NAV_JOIN_ID}
              className={styles.desktopOnly}
              onClick={() => openJoin(NAV_JOIN_ID)}
            >
              + New Collection
            </Button>
          )}
        </>
      }
    />
    {/* After the tab bar, not inside it: on a phone the bar is a fixed stacking context, and inside
        it the menu's backdrop would sit over the tabs it must leave tappable. */}
    {plusMenu !== null && <PlusMenu … as today … />}
  </>
);
```

- `fab` is gone from the +. On desktop, `.fab svg { display: none }` did one job, hiding the icon;
  `.tabIcon`'s existing `@media (min-width: 641px) { display: none }` now does it.
- `PageShell` renders `{nav}` as is, so a fragment needs no change there.
- Comments in `App.tsx` that call the control "Join a session" (the `PLUS_ID` block, `join.returnTo`,
  `joinPaste`, `closeJoin`'s line, `focusAfterJoin`) say "New Collection" instead.

**`Button.tsx` / `Button.module.css` (R10).** Remove the `fab` prop with its doc comment, the
`fab = false` default, the `fab ? styles.fab : ''` entry, and in the CSS the comment and both
media blocks from `/* The fab variant` to the end of the `.fab svg` rule (today's lines 108 to 138).

### 13.5 The bar's CSS (`NavTabs.module.css`)

Append at the **end** of the file, after the count's phone block. All `.bar` / `.newItem` /
`.newWide` rules sit inside `@media (max-width: 640px)`; the only rule outside it is the desktop
hide for `.newShort`.

```css
/* "New" is the tab bar's label for the nav slot's New Session button; desktop shows the button's
   own "+ New Session". */
@media (min-width: 641px) {
  .newShort {
    display: none;
  }
}

/* The phone tab bar (NavTabs only; SessionTabs keeps the pill above). The whole row becomes one
   full-width floating pill: the three tabs, then the nav slot's New item, icon over label. The
   .nav inside it is flattened rather than removed, so the tablist keeps its role and tabs, and New
   stays outside it, the same mounted element as on desktop. Its top sits 88px above the bottom
   edge (16px offset, 1px border, 6px padding, 58px items, 6px, 1px); PageShell's bottom padding
   and PlusMenu's offset are set from that. */
@media (max-width: 640px) {
  .bar {
    position: fixed;
    left: calc(env(safe-area-inset-left) + 16px);
    right: calc(env(safe-area-inset-right) + 16px);
    bottom: calc(env(safe-area-inset-bottom) + 16px);
    z-index: 20;
    flex-wrap: nowrap;
    align-items: stretch;
    gap: 2px;
    padding: 6px;
    border: 1px solid var(--border);
    border-radius: var(--radius-pill);
    background: var(--surface);
    box-shadow: var(--shadow-md);
  }

  /* Three of the four shares: the tabs and New end up the same width. */
  .bar .nav {
    position: static;
    z-index: auto;
    flex: 3 1 0;
    min-width: 0;
    width: auto;
    max-width: none;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: none;
    box-shadow: none;
  }

  /* The tabs and New share one look. The element selector puts button.newItem above Button's
     .btn and .primary, whichever stylesheet loads last. */
  .bar .tab,
  button.newItem {
    flex: 1 1 0;
    min-width: 0;
    min-height: 58px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    padding: 8px 4px;
    border: 0;
    border-radius: var(--radius-pill);
    background: none;
    color: var(--text);
    font-family: var(--font);
    font-size: 13px;
    font-weight: 400;
    letter-spacing: 0.01em;
  }

  /* As a tab's hover (.tab:hover:not(.active)), over Button's own hover fills. */
  button.newItem:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.05);
    color: var(--text);
  }

  /* Grey rounded background, saturated green icon and label (owner feedback round 3, 2026-12-01).
     The grey is --border, not --border2: --accent-strong is about 5.4:1 on it, but only about
     4.2:1 on --border2, under 4.5:1 at 11px. Label 600, icon stroke 2.25 (default 1.8). Widths come
     from flex: 1 1 0, so the heavier label cannot make the bar jump. */
  .bar .active {
    background: var(--border);
    color: var(--accent-strong);
    font-weight: 600;
  }

  .bar .active .tabIcon {
    stroke-width: 2.25;
  }

  /* Flat, as the reference; but never over the focus ring, which is also a box-shadow. */
  .bar .active:not(:focus-visible) {
    box-shadow: none;
  }

  .bar .tabIcon {
    flex: none;
    width: 24px;
    height: 24px;
  }

  .bar .tabLabel,
  .bar .newShort {
    font-size: 11px;
    line-height: 14px;
    white-space: nowrap;
  }

  .bar .newWide {
    display: none;
  }

  /* On the icon's top-right corner whatever the tab's width, rather than the tab's corner. */
  .bar .count {
    top: 4px;
    right: auto;
    left: calc(50% + 4px);
  }
}
```

Why each override is needed (so nothing is dropped as "redundant"):

- `.bar .nav` resets today's phone `.nav` (fixed, left-anchored, pill, z 20) and the 480px
  `.nav { width: 100% }`. At (0,2,0) it beats both (0,1,0) whatever their order.
- `.bar .tab` beats the phone `.tab` (`padding: 8px 14px`, `min-height: 44px`) and the 480px
  `.tab { padding: 7px 10px }`. `.tab:hover:not(.active)` (0,3,0) still gives tabs their hover.
- `button.newItem` (0,1,1) beats `.btn`, `.primary` and `.btn`'s phone `min-height: 38px`, all
  (0,1,0). Button's hovers, `.btn:hover:not(:disabled)` and `.primary:hover:not(:disabled)`, are
  (0,3,0), so New needs its own (0,3,1) hover. `.btn:active`'s 0.98 press scale is left alone.
- `.bar .active` restates `font-weight: 500` because `.bar .tab` (0,2,0) sets 400 over the
  desktop `.active` (0,1,0).
- No `box-shadow` reset on `button.newItem`. Nothing on it has a shadow once `fab` is gone, and a
  reset would fight `button:focus-visible`'s ring in `global.css`.
- `.bar .count` beats the phone `.count` (`top: 2px; right: 6px`). At 360px a tab is about 77px
  wide, so a "99+" badge (about 28px from 50% + 4px) stays inside it.

**Fit at 360px.** Inside the pill: 360 − 32 − 2 − 12 = 314px. The nav takes (314 − 2) x 3/4 =
234px, so about 76.7px per tab, and New takes 78px. "Collection" at 11px is about 57px plus 8px of
padding. At 320px a tab is about 66.7px, which still fits.

**Clearance.** In `PageShell.module.css`'s phone block, `padding-bottom: calc(96px + …)` becomes
`calc(104px + env(safe-area-inset-bottom))`, 16px clear above the bar's 88px. Its comment says "the
floating tab bar", which is still right. Session screens get 8px more bottom space, which is harmless.
In `DevToolsLauncher.module.css`'s phone block, `84px` becomes `96px` (88px plus an 8px gap), and
its comment reads "Clear of the tab bar (16px gap + 72px bar + 8px)". `.panel`'s z-index comment
("below the nav pill and New Session button (20)") becomes "below the tab bar (20)".

### 13.6 The New menu (`PlusMenu.tsx` / `.module.css`)

**Markup.** Only the menu's label and the two buttons' contents change; the backdrop, refs,
`keys`, `leave`, the focus effect and the props are exactly as built.

```tsx
import { CollectionIcon, SessionIcon } from '../shared/icons';
…
<div id="plus-menu" ref={menuRef} role="menu" aria-label="New" className={styles.menu}
     onKeyDown={keys} onBlur={leave}>
  <button
    type="button"
    role="menuitem"
    tabIndex={-1}
    className={styles.item}
    aria-labelledby="plus-menu-session"
    aria-describedby="plus-menu-session-note"
    onClick={onNew}
  >
    <SessionIcon className={`${styles.icon} ${styles.session}`} />
    <span className={styles.text}>
      <span id="plus-menu-session" className={styles.title}>Session</span>
      <span id="plus-menu-session-note" className={styles.subtitle}>Log what everyone spent</span>
    </span>
  </button>
  <button
    type="button"
    role="menuitem"
    tabIndex={-1}
    className={styles.item}
    aria-labelledby="plus-menu-collection"
    aria-describedby="plus-menu-collection-note"
    onClick={onJoin}
  >
    <CollectionIcon className={`${styles.icon} ${styles.collection}`} />
    <span className={styles.text}>
      <span id="plus-menu-collection" className={styles.title}>Collection</span>
      <span id="plus-menu-collection-note" className={styles.subtitle}>Track a shared bill</span>
    </span>
  </button>
</div>
```

The doc comment becomes: "What the phone's New opens: Session (a new session) or Collection (the
New Collection dialog). A card above the tab bar's New item, with a backdrop that closes it. It is
no tour target, because the tour's new-session target is New itself." The `onNew` / `onJoin` prop
names stay (R7).

**CSS.** Replace `.menu`, `.item` and `.item:hover, .item:focus-visible` inside the existing
`@media (max-width: 640px)` block. `.backdrop` is unchanged.

```css
  /* A card above the tab bar, right-aligned with it and New: the bar's top is 88px above the bottom
     edge (NavTabs.module.css), plus an 8px gap. */
  .menu {
    position: fixed;
    right: calc(env(safe-area-inset-right) + 16px);
    bottom: calc(env(safe-area-inset-bottom) + 96px);
    z-index: 21;
    display: flex;
    flex-direction: column;
    min-width: 228px;
    max-width: calc(100vw - 32px - env(safe-area-inset-left) - env(safe-area-inset-right));
    padding: 6px;
    border: 1px solid var(--border);
    border-radius: 20px;
    background: var(--surface);
    box-shadow: var(--shadow-md);
  }

  .item {
    position: relative;
    display: flex;
    align-items: center;
    gap: 14px;
    min-height: 64px;
    padding: 12px;
    border: 0;
    border-radius: 14px;
    background: none;
    color: var(--text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  /* A thin divider between rows, inset to the rows' padding, drawn over a row's hover fill. */
  .item + .item::before {
    content: '';
    position: absolute;
    top: 0;
    left: 12px;
    right: 12px;
    height: 1px;
    background: var(--border);
  }

  .item:hover,
  .item:focus-visible {
    background: var(--surface2);
    outline: none;
    box-shadow: none;
  }

  .icon {
    flex: none;
    width: 26px;
    height: 26px;
  }

  .session {
    color: var(--accent);
  }

  .collection {
    color: var(--info);
  }

  .text {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .title {
    font-size: 15px;
    font-weight: 600;
    line-height: 1.25;
  }

  .subtitle {
    font-size: 12px;
    line-height: 1.35;
    color: var(--text2);
  }
```

- The card is about 142px tall (6 + 64 + 64 + 6 + 2). At 375 x 667 its top is at about 429px,
  clear of the dev tools icon (313px to 353px). At 360 x 740 it's lower still. Below about 600px of
  height the card can cover the dev-only icon. It's above it (z 21 against 15), so nothing breaks.
- `.item:focus-visible` (0,2,0) beats `global.css`'s `button:focus-visible` (0,1,1). The focused
  row shows the `--surface2` fill instead of the ring, as built.
- The `.icon` class name is local to this module (it isn't `Button.module.css`'s `.icon`).

### 13.7 The icons (`icons.tsx`)

- **New: `SessionIcon`.** Two people, in the file's 24px line style (`Icon`, stroke 1.8,
  `currentColor`), placed after `CollectionIcon`:

  ```tsx
  /** Two people: a session, everything a group spent together. */
  export function SessionIcon(props: Props) {
    return (
      <Icon {...props}>
        <circle cx="9" cy="8" r="3.25" />
        <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
        <path d="M15.5 4.9a3.25 3.25 0 0 1 0 6.2" />
        <path d="M17 13.7a5.5 5.5 0 0 1 3.5 5.3" />
      </Icon>
    );
  }
  ```

  The developer may adjust coordinates by eye, keeping the 24-unit box, the stroke and the shape
  (one whole person, one partly behind).
- **Reused: `CollectionIcon`** (the receipt with a tick) for the Collection row, and `PlusIcon` /
  `CloseIcon` for New.
- The file's doc comment list gains "the New menu's rows".

### 13.8 Strings

| Where | Before | After |
|---|---|---|
| Desktop Collection nav button (`App.tsx`) | `Join a session` | `+ New Collection` |
| New's `aria-label` when it opens the menu (`App.tsx`) | `New or join a session` | `New session or collection` |
| New's phone label (`App.tsx`, new span) | (none; icon only) | `New` |
| Menu `aria-label` (`PlusMenu.tsx`) | `New or join a session` | `New` |
| Menu row 1 (`PlusMenu.tsx`) | `New session` | title `Session`, subtitle `Log what everyone spent` |
| Menu row 2 (`PlusMenu.tsx`) | `Join a session` | title `Collection`, subtitle `Track a shared bill` |
| Home empty state second button (`HomePage.tsx`) | `Join a session` | `+ New Collection` |
| Dialog title (`JoinSessionDialog.tsx`) | `Join a session` | `New Collection` |
| Dialog subtitle (`JoinSessionDialog.tsx`, new) | (none) | `Track a shared bill` |
| What's new title (`whatsNew.ts`) | `Join a session.` | `New Collection.` |
| What's new body (`whatsNew.ts`) | `Got an invite link or a picture of its QR? On a computer, click Join a session in Collection. On a phone, tap + and choose Join a session. Then paste the link or upload the picture.` | `Got an invite link or a picture of its QR? On a computer, click + New Collection in Collection. On a phone, tap New and choose Collection. Then paste the link or upload the picture.` |

Unchanged: "+ New Session" (desktop Home and Home's empty state), New's `aria-label`
"New Session" when it doesn't open the menu, the dialog's hint, "Invite link", "Upload QR image",
Cancel, Continue, every `JOIN_INPUT_MESSAGES` text, and Collection's empty-state copy.

**Dialog subtitle.** In `JoinSessionDialog.tsx`, directly after the `</h2>`:

```tsx
<p className={styles.subtitle}>Track a shared bill</p>
```

and in `JoinSessionDialog.module.css`, after `.title:focus`:

```css
/* Under the title, closer to it than the body's 8px gap, so it reads as the title's second line. */
.subtitle {
  margin: -6px 0 0;
  font-size: 13px;
  line-height: 1.4;
  color: var(--text2);
}
```

The dialog stays labelled by its title only. The doc comment's opening `"Join a session":` becomes
`"New Collection":`.

**Comments only.** Where a comment names the control "Join a session", it says "New Collection":
`App.tsx` (13.4), `HomePage.tsx` (the `onJoinSession` prop comment), `NavTabs.tsx` (13.4),
`joinedSessions.ts` (`joinOffered`'s doc comment) and `joinInput.ts` (`JOIN_INPUT_MESSAGES`'s
doc comment).

### 13.9 Onboarding tour impact

- **`data-tour="new-session"`** stays on the same two elements: New (the same `<Button>` in
  `App.tsx`, same `id`, same place in the tree, now laid out inside the pill) and Home's
  empty-state "+ New Session". It's still declared once in each file, never duplicated (R1), and
  never mounted twice at once.
- **`nav-home`, `nav-collection`, `nav-history`** stay on the same tab buttons. Only their CSS
  changes. Steps 6 and 7 (Collection, History) spotlight a tab in a taller, full-width bar. The tour
  measures the target's rect, so this needs a check in the browser, not a code change.
- No new `data-tour`. The menu, its rows, "+ New Collection" (both) and the dialog have none.
- During the tour `plusOpensMenu` is false, so New runs `startSession(null)` and never shows ×
  (`plusMenu` stays null).
- Practice screens aren't `TOP_LEVEL`, so they have no bar. `PracticeExpenses` uses
  `SessionTabs`, which no `.bar` rule touches (R2).
- Run `steps.test.ts`, `targets.test.ts` and `guides/guides.test.ts`.

### 13.10 Tests

All static (Vitest, `renderToStaticMarkup` or source reads).

| File | Change |
|---|---|
| `src/components/layout/PlusMenu.test.ts` (update) | `aria-label="New"`. Items via `/<button[^>]*role="menuitem"[\s\S]*?<\/button>/g`: exactly 2, each `tabindex="-1"`. Item 1 has `aria-labelledby="plus-menu-session"`, `aria-describedby="plus-menu-session-note"`, `>Session<` then `>Log what everyone spent<`, and an `<svg` with `aria-hidden="true"`. Item 2 likewise with `plus-menu-collection`, `>Collection<`, `>Track a shared bill<`. Item 1 comes before item 2. Backdrop and "no `data-tour`" cases kept. Rename the case "New session before Join a session" to "Session before Collection". |
| `src/components/layout/NavTabs.test.ts` (extend) | New case, "keeps the tab bar's styles phone-only, so desktop is unchanged": read `NavTabs.module.css`, strip `/* … */` comments, cut out every balanced `@media (max-width: 640px) { … }` block (brace-depth scan), and expect the rest not to match `/\.bar\b/`, `/\.newItem\b/` or `/\.newWide\b/`. The existing cases pass unchanged; the row's class isn't asserted. |
| `src/components/join/JoinSessionDialog.test.ts` (update) | Title regex becomes `/id="join-session-title"[^>]*>New Collection<\/h2>/`. New: `>Track a shared bill</p>` appears after `</h2>` and before the hint line. The rest is unchanged. |
| `src/pages/HomePage.test.ts` (update) | Look for `+ New Collection` instead of `Join a session` (after "+ New Session", `id="home-join"`, no `data-tour`). Without `onJoinSession`: `not.toContain('New Collection')`. Rename the cases to match. |
| `src/pages/CollectionPage.test.ts` (update) | `not.toContain('Join a session')` becomes `not.toContain('New Collection')` in both renders; the describe becomes "New Collection on Collection". The copy check is unchanged. |
| `src/lib/whatsNew.test.ts` (update) | The note's `title` and `body` in the `toEqual` list (13.8). `latest` titles: `'Join a session.'` becomes `'New Collection.'`. |
| `src/components/onboarding/dialogs.test.ts` (update) | In `v3`, `'Join a session.'` becomes `'New Collection.'`. Still eight notes. |
| `src/components/onboarding/targets.test.ts` (wording) | The case name "is not declared by the + menu or the Join a session dialog" becomes "… the New menu or the New Collection dialog". The assertions are unchanged and must pass: App.tsx and HomePage.tsx 1 each, nowhere else. |
| `steps.test.ts`, `guides/guides.test.ts`, `joinedCards.test.ts` | Run unchanged. `joinedCards.test.ts` reads `NavTabs.module.css` for the badge sweep. The new block adds no `rgba(255, 255, 255, x) 50%` gradient stop, so it still passes. |

Write the test changes first (they fail against the built code), then the code.

**ui-ux-tester / owner checks** (360 x 740, 375 x 667, 1280 x 800; on the dev server):

- The bar: one pill, 16px from the sides and the bottom (plus the safe area), four equal items, icons
  24px, active tab grey with a green icon and label, labels on one line, and the badge on the
  Collection icon's corner (seed a claim, or check with a count of 2 and 99+).
- New: × while the menu is open and + otherwise, label "New"; the menu card above it, right-aligned,
  at least 8px above the bar; two rows with dividers, coloured icons, titles and subtitles; each
  row at least 38px tall.
- Every built `PlusMenu` behaviour, rechecked (AC-5.4, AC-5.5, AC-5.8): second tap, outside tap,
  tab tap, Escape, arrows, Tab, focus back on New, and widening past 640px.
- The empty Home shows three tabs and both empty-state buttons (R1). Collection and History show
  four items.
- Page bottoms: the last card on Home, Collection and History scrolls fully clear of the bar.
- Tour replay at 375: step 1 on the empty-state button; steps 6 and 7 spotlight the tabs in the
  new bar with the tooltip on screen; New starts the tour's session directly.
- Inside a session and in both practice guides: the session tab bar looks exactly as before.
- Desktop at 1280: Home "+ New Session", Collection "+ New Collection", History nothing. The
  dialog is titled "New Collection" with "Track a shared bill" under it. Nothing else differs from
  `811c2c2`; compare screenshots.

### 13.11 Risks

| Risk | Guard |
|---|---|
| Button's own styles leak into New at phone width (green fill, 38px, hover) | `button.newItem` (0,1,1) and its own (0,3,1) hover, each reason listed in 13.5. Checked in the browser, including hover after a tap. |
| The backdrop covers the tabs while the menu is open | `PlusMenu` renders outside the fixed bar (R11), so the z-order is as built: backdrop 19, bar 20, menu 21. |
| The `.bar` rules change the session tab bar or desktop | Every rule is under `.bar` or a new class, and only `NavTabs` adds `.bar`. A new static test checks nothing `.bar` lives outside the phone block. Desktop screenshots are compared. |
| The focus ring disappears on the active tab or on New | No `box-shadow` reset on New; the active tab's reset is `:not(:focus-visible)`. |
| The taller bar hides page content or the tour tooltip | The bar's height is fixed at 72px by `min-height: 58px` and explicit line heights. PageShell is 104px. The tour replay is checked. |
| The tab widths jump between an empty Home and the other tabs (R1) | Accepted, the same rule the + has today. It's listed for the owner (13.13). |
| Removing `fab` breaks another caller | `fab` is used only in `App.tsx` (checked with grep at `811c2c2`); `tsc -b` would catch any other. |
| Labels clip on a narrow phone | Measured: about 65px needed against 76.7px at 360px (66.7px at 320px). |

**Effort: small to medium.** About 14 files, mostly CSS and strings, with no logic change.

### 13.12 Tasks

1. **Tests first** (13.10): update `PlusMenu.test.ts`, `JoinSessionDialog.test.ts`,
   `HomePage.test.ts`, `CollectionPage.test.ts`, `whatsNew.test.ts`, `dialogs.test.ts` and the
   `targets.test.ts` wording; add the `NavTabs.test.ts` CSS case → verify: `npm test` fails only
   on the changed expectations.
2. **Icons:** add `SessionIcon` and update the doc comment.
3. **Strings:** `whatsNew.ts` note; `HomePage.tsx` label and comment; `JoinSessionDialog.tsx` title,
   subtitle and comment, plus `.subtitle` CSS; the comment-only edits in `joinedSessions.ts` and
   `joinInput.ts` → verify: the string tests pass.
4. **`PlusMenu`:** markup and CSS (13.6) → verify: `PlusMenu.test.ts` passes.
5. **`NavTabs`:** `styles.bar` on the row, the `actions` comment, and the CSS block at the end of
   the file (13.5) → verify: `NavTabs.test.ts` passes.
6. **`App.tsx`:** imports; the New button (no `fab`, `newItem`, icon swap, two spans,
   `aria-label`); `PlusMenu` moved after `NavTabs`; "+ New Collection"; comments (13.4).
7. **`Button`:** remove `fab` (prop, doc, class, CSS).
8. **Clearances:** `PageShell.module.css` 104px; `DevToolsLauncher.module.css` 96px and comments.
9. **Tour tests:** run `steps.test.ts`, `targets.test.ts` and `guides/guides.test.ts`.
10. **Checks:** `npm run lint`, `npx tsc -b`, `npm test`, `npm run build`, with real results.
11. **Browser** (the owner's `npm run dev:full` on :3000 is serving this worktree; Vite reloads,
    don't restart it): at 360 x 740 and 375 x 667, measure the bar's top
    (`getBoundingClientRect().top` should be the viewport height minus 88px), the menu bottom's gap to
    it (at least 8px), the four item widths, and that "Collection" isn't clipped. Open the menu on
    all three tabs, check × and the rows, and run the tour replay. At 1280, check the three tabs and
    the dialog. Then hand the URL and branch to the owner.

### 13.13 Decisions for the owner

None block the build. Defaults the owner may want to look at during the check:

1. **R1:** an empty Home's bar has three tabs (no New), because its empty state already holds
   "+ New Session" and "+ New Collection", and the tour's target is there. The alternative, New
   there too, would mean a second `new-session` target or moving the target between elements,
   which the tour rule forbids.
2. **R2:** the session screens' tab bar (Expenses · Breakdown · Summary) keeps its current look. It
   could follow the new bar in a later round.
3. **R3 / R4 colours:** a saturated green (`--accent-strong` on `--border`, round 3) for the
   active tab, for contrast; green and blue row icons in the menu.
4. **R5:** Home's secondary button reads "+ New Collection", with the "+".


## 14. Owner feedback round 2 (2026-12-01)

Requirements: section 11 of [`join-from-collection-requirements.md`](join-from-collection-requirements.md)
(AC-9.1 to AC-9.8). It supersedes AC-1.6 and AC-5.11, and 6.7 and 6.8 above.

### 14.1 What changes

- **Home's empty state** keeps only "+ New Session" (`data-tour="new-session"` untouched). Gone: the
  `onJoinSession` prop on `HomePage`, `HOME_JOIN_ID` (`home-join`) in `App.tsx`, and the
  `.empty > button + button` rule in `EmptyState.module.css`, which only the pair of buttons needed.
- **Collection's "Nothing to collect yet"** gets a `+ New Collection` child in its `EmptyState`:
  `<Button variant="primary" size="lg" id="collection-join">`, the same as Home's "+ New Session"
  minus the tour tag. `CollectionPage` takes `onJoin?: () => void`; `App` passes
  `joinAvailable ? () => openJoin(COLLECTION_JOIN_ID) : undefined`, so it is absent during the tour,
  before sessions and the profile load, and in practice screens. `PracticeCollection` passes none, so
  the guide's practice screen is unchanged.
- **Focus:** `COLLECTION_JOIN_ID = 'collection-join'` joins the `JoinOpener` ids, so the existing
  `focusAfterJoin` effect returns focus to it.
- **Desktop nav slot:** `App` computes `collectionIsEmpty = showsEmptyState(sync.loaded, closed
  sessions)` and the nav "+ New Collection" renders only when `!collectionIsEmpty`. Every finished
  session is a card in one of Collection's three groups, so "Nothing to collect yet" shows exactly
  when there is no finished session; "All settled" keeps the nav button because it has none of its
  own.
- **Phone:** unchanged. The bar keeps New on an empty Collection (developer assumption R6, requirements
  section 11).
- **Copy:** the empty-state text is unchanged.

### 14.2 Tests

- `HomePage.test.ts`: the empty state holds "+ New Session" once with `data-tour="new-session"`, and no
  "New Collection" or `home-join`.
- `CollectionPage.test.ts`: with `onJoin` and no sessions, one "+ New Collection" after the title, with
  `id="collection-join"` and no `data-tour`; without `onJoin`, none; with cards, none.
- `steps.test.ts`, `targets.test.ts` and `guides/guides.test.ts` run unchanged.

## 15. Owner feedback round 3 (2026-12-01)

The owner, on the phone bar: "when I click on an icon in the nav bar, highlight more the text and the
icon. It looks a bit light to me." Phone bar only (`.bar` scope): no change to the desktop tabs, the
session tab bar, inactive tabs, New or the menu. No schema, API or dependency change.

| | Before (13.5) | Now |
|---|---|---|
| Active background | `--border2` (#3d434e) | `--border` (#2e333c) |
| Active icon and label colour | `--accent-text` (#7fd3a8) | `--accent-strong` (#5cbb8b) |
| Active label weight | 500 | 600 |
| Active icon stroke width | 1.8 (the icon's default) | 2.25, set in CSS on `.bar .active .tabIcon` |

- **Contrast** (WCAG, computed): `--accent-strong` on `--border` is **5.40:1**, AA for the 11px label.
  On `--border2` it would be only 4.23:1, which is why the background moved to the darker grey.
- **No width jump:** tab widths come from `flex: 1 1 0` with `min-width: 0` on `.bar .tab`, not from the
  label's width, so the 600 weight cannot move the bar when the active tab changes.
- **Test:** `NavTabs.test.ts` pins the active rule's tokens.

## 15a. Owner feedback round 4 (2026-12-01)

The owner, on the same phone bar: "the background of a clicked icon in the nav bar should not be pale
white, it should have a light green accent too." Only the active tab's background changes; the
`--accent-strong` icon and label, the 600 weight and the 2.25 stroke stay. Phone bar only (`.bar`
scope), no change to the desktop tabs, the session tab bar, inactive tabs, New or the menu.

| | Round 3 | Now |
|---|---|---|
| Active background | `--border` (#2e333c) | `color-mix(in srgb, var(--accent) 22%, var(--surface))`, which is #273d38 |
| Fallback before it | none | `background: #273d38;`, for a browser without `color-mix` |

- **Contrast** (WCAG, computed): `--accent-strong` on #273d38 is **4.93:1**, above 4.5:1 for the 11px
  label, so the label stays `--accent-strong`. `--accent-text` would be 6.51:1 and is not needed. The
  tint against the bar's `--surface` is 1.42:1. `--accent-bg` (#1a2f26) gives only 1.16:1 against
  the bar, too subtle, so it is not used.
- **Support:** `color-mix` is already used in `LineRow.module.css`; it is in iOS Safari 16.2+ and current
  Chrome.
- **Test:** `NavTabs.test.ts` pins the fallback and the `color-mix` line.

## 15b. Owner feedback round 5 (2026-12-01)

The owner, about the same active tab: "make it a little bit lighter." Only the phone bar's active tab
changes (`.bar .active` in `NavTabs.module.css`, inside `@media (max-width: 640px)`).

| | Round 4 | Now |
|---|---|---|
| Active background | `color-mix(in srgb, var(--accent) 22%, var(--surface))`, #273d38 | `color-mix(in srgb, var(--accent) 28%, var(--surface))`, which is #2a453d |
| Fallback | `background: #273d38;` | `background: #2a453d;` |
| Label colour | `--accent-strong` | `--accent-text` (#7fd3a8), via `.bar .active .tabLabel` |
| Icon colour | `--accent-strong` | unchanged, `--accent-strong`, stroke 2.25 |

- **Contrast** (WCAG, computed against #2a453d): the label in `--accent-strong` would be **4.43:1**,
  under 4.5:1 for the 11px text, so the label moves to `--accent-text` at **5.84:1**. The icon stays on
  `--accent-strong` at 4.43:1, above the 3:1 non-text minimum, so the glyph stays saturated. The tint
  against the bar's `--surface` is 1.59:1 (1.42:1 in round 4).
- **How the two colours are split:** the tab's `color` stays `--accent-strong`, so the icon's
  `currentColor` is unchanged and `icons.tsx` is untouched; `.bar .active .tabLabel` overrides only the
  label's `color`.
- **Test:** `NavTabs.test.ts` pins the new fallback, the 28% line and the label rule.

## 15c. Owner feedback round 6 (2026-12-01)

The owner, about the same active tab: "reduce the opacity a little." Only the tint's strength changes
(`.bar .active` in `NavTabs.module.css`, inside `@media (max-width: 640px)`).

| | Round 5 | Now |
|---|---|---|
| Active background | `color-mix(in srgb, var(--accent) 28%, var(--surface))`, #2a453d | `color-mix(in srgb, var(--accent) 25%, var(--surface))`, which is #29413b |
| Fallback | `background: #2a453d;` | `background: #29413b;` |
| Label | `--accent-text`, weight 600 | unchanged |
| Icon | `--accent-strong`, stroke 2.25 | unchanged |

- **Contrast** (WCAG, computed against #29413b): the label in `--accent-text` is **6.16:1** (5.84:1 in
  round 5), above 4.5:1 for the 11px text; the icon in `--accent-strong` is **4.67:1**, above the 3:1
  non-text minimum. The tint against the bar's `--surface` is 1.50:1 (1.59:1 in round 5).
- **Fallback value:** the exact mix is (40.5, 65.25, 58.75); the red channel is a half, so the fallback
  rounds it up to 41 (0x29). A browser that rounds it down would differ by one level in one channel.
- **Test:** `NavTabs.test.ts` pins the new fallback and the 25% line.

## 15d. Owner feedback round 7 (2026-12-01)

The owner, about the New Collection dialog: highlight the title, and shorten the hint line. Only
`JoinSessionDialog.tsx` and its `.module.css` change.

| | Round 6 | Now |
|---|---|---|
| Title colour | `--text` | `--accent-text` (#7fd3a8), as `.sharer` in `JoinFlow.module.css` |
| Title size and weight | 16px, 600 | 18px, 600 (the weight `.sharer` uses) |
| "Track a shared bill" | `--text2` | unchanged |
| Hint line | "Paste the invite link you were sent, or upload a picture of its QR code." | "Paste the invite link you were sent, or upload the QR code." |

- **Contrast** (WCAG, `--accent-text` against the dialog's `--surface`, #1c1f25): **9.26:1**, above 4.5:1.
- **Focus:** the title stays focusable (`tabindex="-1"`, focused on a phone). It has no focus ring
  today (`.title:focus { outline: none; }`, since it isn't a control), and that doesn't change.
- **The new hint line replaces the old one** wherever this spec quotes it (the dialog mock-up in
  section 6 and R8 in section 13.2) and the requirements line in `join-from-collection-requirements.md`,
  which are left as written when they were first drafted.
- **Test:** `JoinSessionDialog.test.ts` pins the new hint line and the title's colour, size and weight.

## 15e. Owner feedback round 8 (2026-12-01)

The owner, about the New Collection dialog: the button reads "Upload QR code", not "Upload QR image".
Only `JoinSessionDialog.tsx` and the paste message in `joinInput.ts` change.

- **The new label supersedes the old one** wherever this spec quotes "Upload QR image" (the dialog
  mock-up and component sketch in section 6, the test table in section 13, and the copy list) and in
  `join-from-collection-requirements.md`, which are left as written when they were first drafted.
- **The not-an-invite-link message** now ends "...or upload the QR code." so it names the same button.
- **Test:** `JoinSessionDialog.test.ts` pins "Upload QR code"; `joinInput.test.ts` pins the message.

## 15f. Owner feedback round 9 (2026-12-01)

The owner, about the "+ New Session" prompt (`NewSessionDialog.tsx`): it takes the New Collection
dialog's look. Only that dialog and its stylesheet change.

- **Title:** "New Session", in the New Collection title's style (`--accent-text`, 18px, weight 600),
  shared by importing `.title` from `JoinSessionDialog.module.css` next to the confirm title rather
  than copying the values. It is still the dialog's `aria-labelledby` target (`new-session-title`).
- **Line under it:** "Add session name" replaces the old heading text "Name your session", in New
  Collection's grey subtitle style (`.subtitle`, `--text2`). It is a `<label>` for the box, so it
  replaces the box's `aria-label="Session name"`. The box's own 6px top margin goes, so the label
  sits close to its field as the label does in New Collection.
- **Placeholder:** "e.g. Boracay trip", not "e.g. Bali trip".
- **Unchanged:** naming stays optional, Create is always enabled, and focus and dismiss work as before.
  The new copy supersedes "Name your session" and "e.g. Bali trip" wherever `session-names.md`
  quotes them, which is left as written when it was first drafted.

## 15g. Owner feedback round 10 (2026-12-01)

The owner: the SOA file name is too long. Only `soaFileName` in `src/lib/soaName.ts` changes.

- **Named session:** the date is dropped, so the file is `Hati-SOA-<name>.pdf`, for example
  `Hati-SOA-MCR-Weekend.pdf`. The name is cleaned as before (`fileSafeName`).
- **No usable name** (unnamed, or nothing file-safe left): `Hati-SOA-<date>.pdf`, the same as today.
- **Same shape as `qrFileName`:** `Hati-SOA-${fileSafeName(name) || date}.pdf`. The signature is
  unchanged, so the card, History detail and the finish-session job still pass the date for the
  fallback. The new name supersedes `Hati-SOA-<name>-<date>.pdf` wherever `session-names.md` or the README
  quote it, which are left as written when first drafted. `finish-downloads-soa.md` carries a note.
- **Test:** `soaName.test.ts` pins named files with no date, and the dated fallback.

## 15h. Owner feedback round 11 (2026-12-01)

The owner: Net Balances components in the SOA should be centered. Only `netGrid` in
`src/pdf/styles.ts` changes.

- **Centred cards:** the grid gains `justifyContent: 'center'`, so the cards sit in the middle of the
  page. Three members no longer leave an empty quarter on the right, and a wrapped last row of one
  or two cards is centred under the full rows.
- **Unchanged:** the card width (25%), padding and contents, and the rest of the SOA.
- **Test:** `SoaDocument.test.ts` pins the centring on the grid and the card width.
