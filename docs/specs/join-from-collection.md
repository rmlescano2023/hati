# Spec: Join a session (paste a link or upload a QR) and tab heading alignment

Status: **ready to build.** The coordinating session reported on 2026-12-01 that the owner waived
spec approval for this feature. Branch `join-from-collection`, made from `finish-downloads-soa`
at `2ddedab`. Size: **medium**. No schema change, no API change.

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
