# Architect brief: the frontend redesign, all six stages (2027-01-02)

One brief for the whole redesign, read by the business-analyst and the tech-lead at every stage.
Line numbers are for `main` at 0.14.0 (commit `e587cd2`) and will drift as stages land; the names
won't.

"Drawings" means the owner's approved `Final-*` drawings, which are private and not in this repo.
**Verified** means checked against the code, the installed packages or the font file itself.
**Inferred** means reasoned and still to be proved by the stage that builds it.

## 1. Settled decisions

These come from the approved plan and are not reopened here.

- Six stages on one branch, `feature-redesign`, released once as 0.15.0: **1** Base, **2** Home and
  History, **3** Inside a session, **4** Collection, **5** Profile, friends and sign-in, **6**
  Tutorials, news and downloads.
- Profile, Friends and Manage account get an address. Finish session, Include a member, Share with
  members, the contact editor and the add-me link don't: a refresh returns to the page they came
  from. Back returns to the opener, and asks first if typing would be lost.
- Clerk is restyled, not rebuilt. The account menu is Hati's own.
- Expenses folds. "Add an item" starts open, or "Group members" if there are none. Several parts can
  be open at once. Guides and practice use the folded page, and each step opens the part it points at.
- Collection is one row per person per session, ordered: waiting for an answer, overdue, due
  soonest, the rest, paid. Links scroll to the row and outline it briefly. Old links keep working.
- A person's "…" holds Mark fully paid and Undo last payment. A session's "…" holds Mark all as
  paid, Change who you are and, where they apply, Already settled and Stop tracking.
- Tutorial target names never change. Only Collection's targets move, to the rows that replace the
  cards.
- The drawings' words replace today's everywhere, in sentence case.

## 2. What the code contradicts

Each needs a decision or an adjustment. Those marked **Q** were put to the owner, and section 14 has the answers.

| # | Approved plan or drawing | What is true | Handling |
|---|---|---|---|
| 1 | Sign in is one form with email and password | Clerk asks for the email first and the password on the next step | **Q1** |
| 2 | Manage account is one list, and shows when the password last changed | Clerk shows two sections, Account and Security, and has no such date | **Q2** |
| 3 | Back asks first if typing would be lost, on every full page | Hati can't see what is typed in Clerk's own forms on Manage account | **Q2** |
| 4 | A finished session shows "Paid" or "Not paid yet" on every line | A joined member is only sent payments on their own lines (`api/_shared.ts:262-362`) | **Q3** |
| 5 | A person's "…" has Undo last payment only | Today every payment has its own Undo. "Your payments" appears only once settled (`HistoryDetailPage.tsx:106-109`), so older payments of an open session would be visible nowhere | **Q4** |
| 6 | "Need help?" isn't on the Expenses drawing | It is how the guide is reopened and where focus returns when it ends (`SessionWorkspace.tsx:174-185`, `App.tsx:708-724`) | **Q7** |
| 7 | "Fill in the missing ₱…" sits under one blank person | The rule splits the missing amount across every blank person (`src/lib/orderLines.ts:77-92`) | **Q8** |
| 8 | That button is under a person, while the guide step points at `custom-total` | The button leaves the element the step highlights | Section 8, step 15 |
| 9 | One Confirm and Decline per row | Several claims can wait on one line (`api/claims.ts:31-45`) | Each waiting claim is its own sub-row |
| 10 | Offers, What's new and several dialogs stop being dialogs | Four checks look for `dialog[open]` and would stop seeing them | Section 5.7 |
| 11 | The Practice and guide-offer drawings show an unfolded Expenses | They predate the folding decision | Follow the plan, not those two drawings |
| 12 | The "Edit a saved item" drawing says "Paid By" and "Save Edits" | Conflicts with sentence case | "Paid by", "Save edits" |
| 13 | The PDF moves to the new font in stage 6 | The app drops DM Sans in stage 1 | The DM files stay in `public/fonts/` until stage 6 |

Nothing found makes an approved decision impossible or unsafe.

## 3. Font

**Verdict: Familjen Grotesk works on screen, in the PDF and in the QR image. The fallback (PDF
amounts stay in DM Mono) is not needed.**

### 3.1 What was checked (verified)
Source: the official `google/fonts` repository, `ofl/familjengrotesk/FamiljenGrotesk[wght].ttf`,
90,048 bytes, sha256 `2d25fc41321a04561fab20a90fc8bc9ed4d1c0743fe8ba76cc51cd3632138b80`.

- **Weights** 400 to 700 in one variable file, default 400. 1,200 units per em.
- **Characters.** It has ₱, the true minus (U+2212), curly quotes, `…`, `–`, `—`, `·`, `•`, `×`, `←`,
  `→`, `✓`, `ñ`, accented Latin and Vietnamese. Every character in the app's strings is covered
  except `↺` (U+21BA, `src/components/home/ItemModeFields.tsx`), which DM Sans lacks too: draw it as
  an SVG in `icons.tsx`. It also lacks U+2011 and Greek.
- **Figures** are tabular and lining by default: every digit and the minus is 0.5667em at every
  weight. `.` and `,` are 0.20em at 400 and 0.25em at 700. There is no kerning among them, so
  right-aligned amounts line up in any one weight.
- **No `lnum` feature**, and none is needed. `tnum` exists and is harmless. Never use
  `proportional-nums`.
- **Licence** is OFL 1.1 with no Reserved Font Name, so the derived files below may keep the name.
- **Line height:** ascent and descent add up to 1.25em.
- Not measured: how much wider or narrower body text runs than in DM Sans. Check long labels in
  stage 1.

### 3.2 On screen (stage 1)
- One variable WOFF2, 33.6 KB for all weights, at `public/fonts/FamiljenGrotesk.woff2`.
- `@font-face` at the top of `src/styles/global.css`: `font-weight: 400 700`, `font-display: swap`.
- `index.html`: remove the two preconnects and the Google stylesheet. Add
  `<link rel="preload" as="font" type="font/woff2" crossorigin href="/fonts/FamiljenGrotesk.woff2">`.
  Change `theme-color` from `#14161a` to the new background.
- `--font: 'Familjen Grotesk', system-ui, -apple-system, sans-serif` and `--mono: var(--font)`, so
  the existing `--mono` uses need no edit until each page's own stage.
- Put `font-variant-numeric: tabular-nums` on `body`, which only matters while the fallback font
  shows.
- `public/fonts/OFL.txt` gains the Familjen Grotesk copyright line. DM's goes in stage 6 with its
  files.

### 3.3 In the PDF (stage 6)
- **The variable file can't be used.** The installed `@react-pdf/renderer` (4.6.1) loads it but draws
  every weight as 400, so bold isn't bold (verified by rendering one).
- **Fixed-weight copies work** (verified at 400, 500, 600 and 700, with ₱, accents and right-aligned
  columns). Commit 400, 600 and 700, about 60 KB each, and 500 only if the SOA's styles need it.
- **How they are made:** once, outside the repo, with fontTools' `varLib.instancer` in a throwaway
  Python environment. Commit the resulting TTFs as today's DM files are. No build step and no
  dependency. Name the source file's checksum and the tool in a comment in `src/pdf/fonts.ts`.
- `src/pdf/fonts.ts:13-37` registers one family. Keep the retry logic in `resetFailedPdfFonts`
  (48-55), with the new family name.
- `src/pdf/styles.ts` has eight `DM Mono` styles and one `DM Sans`; all become the new family.
- **Replace `fitMonoFontSize`** (`src/pdf/layout.ts:11-15`, used in `TransactionTable.tsx:24` and
  `SoaDocument.tsx:165`). The replacement adds up each character's width instead of multiplying the
  length: digits and minus 0.5667em; `.` and `,` 0.25em (bold's width, so it errs on the safe side);
  `—` 0.9em; anything else 0.925em (`W` in bold, the widest checked). Amounts come out narrower than
  today, so fewer shrink. Cell padding and column widths stay.
- `src/lib/soaName.ts:13-26`: regenerate the coverage list from the new font, leaving out the control
  character U+000D, the zero-width U+200B and the private-use U+E000. The list is in section 15. The
  test at `soaName.test.ts:101` ("drops the peso sign") reverses.
- `SoaDocument.tsx:95-96`: `INVITE_URL_LINE_CHARS = 72` assumes DM Mono. Lower it to about 60.
- `formatPdfMoney` in `src/lib/format.ts` can now print ₱, but the SOA drawing says "PHP", so the
  text stays and only the reason in the comment changes.
- Update the tests that name the old files: `layout.test.ts:4-49,79-85`, `fonts.test.ts:14,23,74`,
  `pdfTree.testutil.ts:44`. Also `scripts/render-soa-check.tsx:15-26` and `README.md:192,279`.

### 3.4 In the saved QR image
- `src/components/collection/saveQr.ts:6` names DM Sans on a canvas. After stage 1 the app no longer
  loads it, so **change this line in stage 1**, not stage 6.
- A canvas doesn't wait for a web font. Add `await document.fonts.load(FONT)` before measuring or
  drawing, and carry on if it fails. Today nothing waits, so a first save could use the fallback.
- The new two-halves layout is stage 6. Keep the QR's black on white.

## 4. Styling

### 4.1 Tokens: keep the names, change the values
The token names in `src/styles/tokens.css` are the contract every CSS module already uses. Changing
their values in stage 1 recolours all unredesigned screens at once and keeps them readable. Each
later stage only changes layout. A second parallel set of tokens was rejected: it would leave light
text on the wrong surfaces until stage 6.

| Token | New value | Note |
|---|---|---|
| `--bg` | `#101312` | |
| `--surface` | `#1a1f1d` | a strip |
| `--surface2` | `#262e2a` | selected tab, raised |
| `--border` | `#3a433f` | hairlines only, 1.6:1 |
| `--border2` | `#6d7872` | outlines of controls, 3.6:1 to 4.1:1 |
| `--text` | `#eef2ef` | |
| `--text2`, `--text3` | `#a9b3ad` | 7.7:1 on a strip; the drawings have one muted colour |
| `--accent` | `#55b488` | bright green strip; 6.6:1 as text on a strip |
| `--accent-bg` | `#17352a` | dark green strip |
| `--danger-text` | `#ffb4a3` | also overdue |
| `--radius`, `--radius-sm` | `16px`, `10px` | |
| `--mono` | `var(--font)` | |

- **New tokens:** `--on-accent: #0b1812` (text on bright green, 7.2:1), `--on-accent-bg: #a9cdbc`
  (muted text on dark green, 7.7:1), `--surface-raised: #2b3430`, `--radius-outer: 28px`,
  `--radius-inner: 8px`, `--strip-gap: 4px`, and one easing,
  `--ease: cubic-bezier(0.23, 1, 0.32, 1)`.
- The drawings have no amber or blue. Keep `--warn-*` and `--info-*` until the last page that uses
  them is redesigned, then delete them.
- Text on bright green must be `--on-accent`. The drawings' other dark tones on it (`#27503f`,
  `#4a5b53`) are 3.6:1 and 2.8:1, fine for dividers and not for text.
- **Colours written by hand that stage 1 must catch**, or old green and grey will show through:
  `global.css:69,194` and its dropdown arrow; `PurchaseDetailsFields.module.css:65`;
  `PayorModeFields.module.css:47`; `Button.module.css:35,47`; `ModeToggle.module.css:35`;
  `DueDatePicker.module.css:26`; `NavTabs.module.css:65,174-195,308,322`;
  `CollectionCard.module.css:166-187`; `PayorBadge.module.css:15`; `FinalSettlement.module.css:15`;
  `SyncBanner.module.css:7`; `GuideTour.tsx:383-394`; `HatiLogo.tsx`; `public/favicon.svg`.
- Leave `body` at 14px (`global.css:17`) in stage 1 and set the drawings' 17px in each page as it is
  built. Raising it globally would reflow pages nobody has redesigned yet.
- `PageShell.module.css:3` goes from 960px to the drawings' 1,168px in stage 1. The extra width also
  helps the reported case of a five-member table being 9px too wide.

### 4.2 Shared pieces worth having
| Piece | Form | First needed | Why |
|---|---|---|---|
| Strip | One CSS module, `src/components/shared/Strips.module.css`, with classes for the stack, its corners and the four surfaces | 1 | Strips are buttons, list items, sections and forms. A component would have to imitate all of them |
| Pop-up box | Restyle `ConfirmDialog.module.css`, which 18 components import. Let `ConfirmDialog`'s `message` take more than text | 1 | Restyles nearly every pop-up at once. Mark all (stage 4) must list payments |
| Full page | `src/components/layout/FullPage.tsx`: back link, heading, focus on open, width | 3 | Nine uses |
| Fold | `src/components/shared/Fold.tsx`: a header button and a panel that stays mounted | 3 | Expenses, Breakdown rows on a phone, "…", How to pay, Tutorials |

**Needless:** a theme provider, a general Row component, a layout grid, a popover helper (the
account menu can follow `NotificationBell.tsx`'s own keyboard handling), new `Button` variants beyond
those drawn.

### 4.3 Two traps
- **`hidden` loses to any `display` rule.** Only `DevToolsLauncher.module.css:63-65` handles this.
  Add `[hidden] { display: none !important; }` to `global.css` in stage 1. Folding and full pages both
  rely on it.
- **The bars move by CSS, not in the markup.** On desktop the drawings put the tabs in the middle of
  the header row. `NavTabs` and `SessionTabs` are separate elements below the header, and every
  `tab-*` and `nav-*` target is on them. Lift the tab list into the header with absolute positioning
  against `.shell`, above 640px only. Don't render a second set.

  The same goes for the New session button (`App.tsx:831-859`). It is one element at every width, on
  purpose: last item of the bar on a phone, and at the right of Home's heading row on desktop. Keep it
  in `NavTabs`' row and let the heading share that row by CSS. Two elements would break the
  first tour step and `targets.test.ts:101`.

  "New collection" on desktop (`App.tsx:860-869`) has no target and does move, into the Sessions
  heading row in `CollectionPage`, in stage 4. Its id `nav-join` moves with it, because focus returns
  to it (`App.tsx:83-86`).

## 5. Full pages, addresses and Back

### 5.1 The shape: a page is a layer over the screen that opened it
Today one `screen` state decides what is mounted (`App.tsx:186-232`), and Profile, Friends and the
rest are dialogs over it. If a full page **replaced** the screen, opening Profile from Expenses would
unmount `SessionWorkspace` and lose staged items, an open edit and every typed field. The same goes
for a failed payment's recovery form in Collection (`CollectionPage.tsx:116`).

So keep the screen mounted and hide it. The page is drawn in its place. Nothing is lost, so nothing
needs asking when a page opens, and Include can hand its answer straight back to `MemberList`.

*Trade-off:* two things are mounted at once, and the address can name a page while the state still
holds a screen. The alternative, lifting all Expenses state into App, touches far more code.

Rules that follow (inferred, to be specified in stage 3):
- The wrapper that hides the screen is **always rendered**. Adding it only when a page opens would
  remount everything inside it.
- Only `nav` and the screen body (`App.tsx:1261-1402`) go inside it. `SyncBanner`, the announcement
  region, the confirm dialogs, the join flow and the tour stay outside, or they vanish with it.
- On opening: remember the scroll position, go to the top, focus the page's heading. On closing:
  restore the scroll position and focus the control that opened it.
- While a page is open there is no Home, Collection and History bar, as drawn. The logo, the bell and
  the account menu stay.

### 5.2 Types and functions to extend
In `src/lib/route.ts`:

```ts
/** A full page drawn over the screen that opened it. */
export type Page =
  | { kind: 'profile'; from?: 'friends' }
  | { kind: 'friends'; at?: { kind: 'contact'; id: string | null } | { kind: 'addMe' | 'addMeReset' } }
  | { kind: 'account' }
  | { kind: 'finish' }
  | { kind: 'include' }
  | { kind: 'share'; sessionId: string };
```

| Where | Change |
|---|---|
| `HatiEntry` (142-150), `entryFor` (152), `readEntry` (193) | An optional `page`, read as strictly as `screen` is. Entries without one still work, so open tabs survive the release |
| `screenToPath` (54) | Stays. A new `entryPath(screen, page)` gives `/profile`, `/friends` (also for its contact and add-me parts), `/account`, else the screen's own path |
| `parsePath` (75) | Returns the screen and the page. The three new addresses give Home plus the page. Null still means Home |
| `storedScreen` (105), `readScreen` (166), `samePlace` (123) | Hold the finished page's tab (next row). `samePlace` compares the page too |
| `RealScreen` `historyDetail` (25-30) | An optional `tab: 'breakdown'`, at `/history/<id>/breakdown`. Summary stays at `/history/<id>`, so old links work |

In `src/lib/historyNav.ts`:

| Where | Change |
|---|---|
| `isStale` (46-59), `fixScreen` (14-40) | Both already judge the screen, which covers Finish and Include (a finished session's screen is stale). Add: Share needs a finished session this account owns that still has a live link; a contact that has gone becomes Friends |
| `PopInput` (61-83) | The shown page, and two separate notes: one for the screen's unsaved work, one for the page's typing |
| `decidePop` (101-152) | The "ask" rule stops comparing paths only. It asks when the move would leave the page and the page has typing, or would leave the screen and the screen has unsaved work. The order of the rules stays |

In `src/App.tsx`:
- `writeEntry` (95-105), `startEntry` (112-129) and `navigate` (343-352) carry the page.
- `profileOpen` and `friendsOpen` (276-288) become pages, and so does the `afterName` detour
  (454-463): Friends opens Profile as a page with `from: 'friends'`, and closing it is an ordinary
  Back to Friends.
- `reportUnsaved` (289-299) and `pendingLeave` (301-308) are reused. A page reports its own note.
- `openFromNotification` (520-542) and the account menu must check the page's note as well.

### 5.3 Opening, closing, refreshing
- **Opening** pushes one entry with the same screen plus the page.
- **Closing** with the page's own Back link, Cancel, Save or Done goes back one entry, using the
  existing `expecting` traversal. This differs from the in-app Back buttons of 0.13, which push,
  on purpose: pushing would leave the closed page one Back press away. If the page is the first entry
  in the tab (someone opened `/profile` directly), it is replaced with Home instead.
- **The back link's words** come from the screen underneath: "Back to Home", "Back to Expenses".
- **Choosing another page from the account menu** while one is open replaces the entry, so a closed
  page never sits under another.
- **Finishing** replaces the Finish entry with Collection, as today's finish replaces Summary
  (`App.tsx:1387`). The Summary entry below is then stale, and Back already skips it.
- **Refreshing:** `startEntry` keeps a page that has an address and drops one that doesn't, which
  returns to the page it came from. The contact editor and add-me link return to Friends.
- **Typing and refresh:** while a page has typing, or Expenses has staged items underneath, the
  browser's own "leave site?" question shows. `ExpensesPage.tsx:73` already does this and stays
  mounted.

### 5.4 Forward
- Forward onto Finish, Share, Profile, Friends, a contact or Manage account opens it again, empty.
- Include depends on a name typed in the box. Its entry holds no name (member names never go into
  browser history today, and shouldn't start). The name lives in memory while the page is open, so
  once closed the entry has nothing to show and is skipped.
- A page whose subject has gone is dropped, and the existing "stale" rules skip over the entry.

### 5.5 Arriving signed out
`SignedOutScreen.tsx:11` keeps the address that was opened and returns to it after sign-in (30). It
works for the new addresses with no change, as long as the server serves them: **add `profile`,
`friends` and `account` to both rewrites in `vercel.json`**. Unknown addresses keep their 404.
An invite link still wins: its token is stashed in `src/main.tsx` before anything else runs, and the
join flow opens over the page.

### 5.6 Tour and practice
- Both hold one browser entry (`owned`, `App.tsx:186-232`) and draw a dimmed layer over everything. A
  full page opened from the account menu in the middle would sit under that layer.
- Make the account button inactive while either runs, as the bell already is (`App.tsx:1072`). **Q9**
- Verified: no other full page can open in practice. Practice sessions have no saved items
  (`expensesScenes.ts:31`), so Include has nothing to offer, and Share is hidden on a practice card
  (`CollectionCard.tsx:225-234`).
- Welcome is a full page to look at, not a `Page`: it stays a phase of the tour with no entry, as its
  dialog is today.

### 5.7 Things that only looked for dialogs
`App.tsx:422`, `App.tsx:919`, `GuideTour.tsx:326` and `useCollapsingNav.ts:104` test
`dialog[open]`. A page, and from stage 6 a strip, isn't a dialog.
- `guideOfferDue`'s `dialogOpen` (`App.tsx:401-408`) must include an open page, from stage 3.
- In stage 6, showing an offer or What's new becomes a state the strip itself reads. Since a strip can
  be ignored where a dialog couldn't, "seen" must be set only by its buttons.

### 5.8 Tests
`route.test.ts` and `historyNav.test.ts` get, for each page: round trip through the address, refresh,
direct arrival, Back with and without typing, Back with staged items underneath, Forward after
closing, and Forward when the subject has gone.

## 6. Collection

### 6.1 Money rules
`src/lib/collection.ts` keeps `buildLine`, `buildCard`, `settlePayments`, `isFullyPaid`,
`everyLinePaid`, `openLinePayments`, `joinedMarkAll`, `buildCollection` and `waitingForMeCount` exactly
as they are. Totals still come from `owedToYouCents` and `youOweCents`.

Add one pure function beside them, for example `collectionRows(collection, today)`. It flattens the
outstanding cards' lines into two sorted lists of `{ card, line }`:
1. a claim waiting for this account's answer;
2. overdue, oldest due date first (a due date belongs to the session, through `dueDisplay`);
3. due soonest;
4. the rest, in today's order;
5. paid in full.

Sessions that need setup give no rows. A session leaves with all its rows when `isFullyPaid` says so,
as its card does today.

### 6.2 Where everything goes
| Today | In the new page |
|---|---|
| Totals (`CollectionPage.tsx:488-510`) | The head strip of each column |
| "Not counting 1 session that needs setup" (503-509) | "Needs setup, so it isn't counted above" on that session's row |
| Needs setup cards (512-517) | Rows in Sessions, with Set up opening the picker in place |
| Outstanding cards (519-535) | Their lines become people rows; the card itself becomes a Sessions row |
| `CollectionCard` heading, dates, due pill, member count, "You are …" | The Sessions row's text |
| View details, Download SOA, Share (`CollectionCard.tsx:437-469`) | The Sessions row's buttons |
| Mark all (840-904) | The Sessions row's "…". The box lists what it will record and leave out |
| You are, Change (585-625); Stop tracking (480-492) | The Sessions row's "…" |
| "Already settled?" (`CollectionPage.tsx:324-337`) | The one-time question stays; also in "…" |
| `LineRow.tsx` record form, claims, decline, withdraw, undo | The person's row, with the same handlers. Recording and How to pay open in place |
| Mark fully paid (`LineRow.tsx:376-386`) | The person's "…" |
| `ForOthers` (`CollectionCard.tsx:733-834`) | "Payments between others", a third block, organizer only |
| `ProfileBanner` (486) | "What should Hati call you?", offering names from the loaded sessions |
| Moved notice (`MovedNotice.tsx`) | A strip where the first moved row was |
| Settled sessions | History, as today. "Settled last" on the empty page reads `collection.settled` |

### 6.3 Behaviour that must survive
Each is easy to lose in a rebuild, and each has a reason in the code today.
- **A failed payment keeps its typed amount and its id** (`LineRow.tsx:185-209`,
  `CollectionPage.tsx:116`). Reusing the id is what stops a retry from recording twice.
- **Recording versus saying "I paid"** (`LineRow.tsx:98-100`): a joined member's debt goes as a
  claim, and what they are owed is recorded.
- **Mark all for a joined member is two requests**, each all or nothing (`CollectionCard.tsx:890-898`).
- **A row opened for typing isn't closed or reordered by a background reload.**
- **Focus after an undo or a finished payment** (`LineRow.tsx:502-529`), and the announcements at
  `CollectionPage.tsx:156-193`.
- **Actions someone may not use are not drawn**, which the server also enforces with a 403. A joined
  member can undo only payments owed to them (`LineRow.tsx:100`), so their "You owe" rows have no Undo.

### 6.4 Row order while the page is open
If rows re-sort live, confirming a payment makes the row jump away from the finger and from the
focus. Compute the order on arrival, add new rows at their sorted place, and let a changed row keep
its place until the page is left. **Q5**

### 6.5 What `/collection/<id>` means now
"Collection, scrolled to that session's first row, which is outlined briefly." If the session has no
rows, its Sessions row. The outline already exists for a newly set-up card (1.6 seconds,
`CollectionPage.tsx:257-282`).
- Keep the field name `openSessionId`, so stored entries, links and notifications still read.
- A settled session still goes to its finished page, and a draft to Expenses, through `fixScreen`.
- Nothing inside Collection changes the address any more. `onOpenChange`, `autoOpenTarget`
  (`collection.ts:538`) and the "opening a card is a Back step" rule go. So does auto-opening a card
  with a claim waiting, because that row is now first.
- An entry reached by Back or Forward doesn't scroll or outline (`restored`).

### 6.6 Order of the two columns
Desktop draws "You owe" on the left; the phone draws "Owed to you" first. Write the phone's order in
the markup and swap the columns on desktop with CSS. A keyboard user then reaches the right-hand column
first on desktop, which is acceptable because the two columns don't depend on each other.

### 6.7 The "…" actions
The drawings don't show one open. Recommended: they open **in place under the row**, as How to pay does,
using `Fold`. A floating menu would sit under the guide's dimmed layer, so three guide steps couldn't
be tried, and it would need placing and closing rules on a phone. **Q6**

## 7. Expenses folding

- State stays where it is: `ExpensesPage` (staged items, form key), `PurchaseItemCard` (everything
  typed) and `MemberList` (the name box). `PurchaseItemCard` keeps one component around "Who paid",
  "Add an item" and "Waiting to be saved"; only its markup splits into strips.
- **Folding hides, never unmounts.** The panel gets the `hidden` attribute, so what was typed stays,
  folded fields leave the Tab order, and every target stays in the markup for the static tests.
- Which parts are open lives in `ExpensesPage`, because four things outside a part open it:
  - editing a waiting item or a saved item opens "Who paid" and "Add an item" **before** it scrolls
    and focuses `#purchase-date` (`PurchaseItemCard.tsx:414-431`, `518-528`);
  - Clear all members opens "Group members";
  - adding the first item leaves "Waiting to be saved" closed, and its own line announces the count;
  - a guide step opens its part.
- **Header:** a real button with `aria-expanded` and `aria-controls`, inside the part's heading. Its
  text carries the summary ("Paid by …", the date), so a screen reader hears it while folded. Save to
  Breakdown sits outside both the button and the panel, so it is always reachable.
- **Problems inside a closed part.** Three can hide there: payors' amounts that don't match the price
  (`PayorModeFields.tsx:86-92`), a name already in the group (`MemberList.tsx`), and the item's own
  hints. Rules:
  - a closed part with a problem says so in its summary, in the danger colour;
  - changing the price can break "Who paid" while it is closed, so its summary updates live;
  - when Add item can't go ahead because of another part, the reason shows beside the button and
    names the part. Today the button is only disabled (`canAddItem`, 377-398).
- The open parts aren't remembered between visits.

## 8. Tutorial targets

Rules kept: names don't change, each exists once on screen, every step points at something on the
current screen. All 34 names follow.

### 8.1 First-run tour and shell
| Target | Today | Step | New home | Stage | Must be open |
|---|---|---|---|---|---|
| `new-session` | `App.tsx:843`; empty Home `HomePage.tsx:84` | Tour 1 | Same two elements, never both mounted | 1, 2 | Phone bar unfolded (already, `App.tsx:830`) |
| `nav-home` | `NavTabs.tsx:45` | none | Same button | 1 | same |
| `nav-collection` | `NavTabs.tsx:45` | Tour 6 | Same button | 1 | same |
| `nav-history` | `NavTabs.tsx:45` | Tour 7 | Same button | 1 | same |
| `tab-expenses` | `SessionTabs.tsx:41` | Tour 2 | Same button, lifted into the header by CSS on desktop | 1 | same |
| `tab-breakdown` | `SessionTabs.tsx:41` | Tour 3 | Same | 1 | same |
| `tab-summary` | `SessionTabs.tsx:41` | Tour 4 | Same | 1 | same |
| `workspace-back` | `SessionWorkspace.tsx:140` | Tour 5 | Same link | 3 | none |
| `session-list` | `HomePage.tsx:97` | none | The list of sessions | 2 | none |
| `finish-session` | `CloseSessionButton.tsx:37` | none | Same button; it now opens a page | 3 | none |
| `notifications-bell` | `NotificationBell.tsx:36` | Collection 7 | Same button | 1 | none |

The finished session's own Summary and Breakdown tabs (stage 3) reuse `SessionTabs`, so they carry
`tab-breakdown` and `tab-summary`. That screen is never mounted with a session's, so each is still
on screen once.

### 8.2 Expenses guide (stage 3)
All stay on the element they are on now. "Opens" is the part a step must open.

| Target | Today | Step (scene) | New home | Opens |
|---|---|---|---|---|
| `group-members` | `MemberList.tsx:107` via `Card.tsx:18` | 1 (X1) | The whole Group members strip | Group members |
| `purchase-date` | `PurchaseDetailsFields.tsx:38` | 2 (X1) | Date field | Who paid |
| `paid-by` | `PayorModeFields.tsx:36` | 3 (X1), 4 (X2) | One payor or several | Who paid |
| `item-name` | `ItemModeFields.tsx:93` | 5 (X2) | Item and Price | Add an item |
| `equal-owners` | `EqualSplitFields.tsx:39` | 6 (X2) | "Split between" | Add an item |
| `item-mode` | `PurchaseItemCard.tsx:610` | 7 (X3) | Equal split or Custom amounts | Add an item |
| `custom-total` | `CustomAmountFields.tsx:159` | 8, 15 (X3) | Receipt total. **Step 15 changes, see below** | Add an item |
| `who-in-item` | `CustomAmountFields.tsx:198` | 9 (X3) | "Who's in it" | Add an item |
| `sub-items` | `CustomAmountFields.tsx:216` | 10 (X3) | The first person with two dishes | Add an item |
| `bill-shared` | `CustomAmountFields.tsx:305` | 11 (X3) | The Shared block | Add an item |
| `bill-discounts` | `CustomAmountFields.tsx:305` | 12 (X3) | The Discount block | Add an item |
| `bill-charges` | `CustomAmountFields.tsx:305` | 13 (X3) | The Charge block | Add an item |
| `custom-figures` | `CustomAmountFields.tsx:134` | 14 (X3) | The figures under the people | Add an item |
| `add-item` | `PurchaseItemCard.tsx:678` | 16 (X3) | Add item | Add an item |
| `staged-list` | `ItemStagingList.tsx:30` | 17 (X4) | The waiting items | Waiting to be saved |
| `save-to-breakdown` | `PurchaseItemCard.tsx:704` | 18 (X4) | Same button | none, always visible |

**How a step opens its part.** Add `opens?: PartId` to the step type and pass it through
`PracticeExpenses` to `ExpensesPage`, which opens that part (and leaves others alone).
- **The trap:** `targetShown` treats a target with no height as missing (`sceneChecks.ts:5-8`), and
  `PracticeExpenses.navigate` (36-44) then restarts the scene, losing what the reader typed. A folded
  target has no height. So open the part first, and check `targetShown` only if it was already open.
- Joyride waits up to one second for a target to become visible (verified in the installed package),
  so a part that opens in the same update is found.
- Don't animate a part's height while a guide runs: the highlight would be measured half open.
- Keep the part a step points at from being folded while that step shows.

**Step 15, "Fill in what's missing": the one target with no natural home.** Its button leaves
`custom-total` for the blank person's block. Recommended: give the button's row a **new** target,
`fill-missing`, and point step 15 at it. `custom-total` stays for step 8. Nothing existing moves or is
renamed, and `GuideTour.tsx` already handles a target the reader's own tap removes. The alternatives
are worse: a second copy of the button by the receipt total isn't what was drawn, and pointing at
`custom-figures` leaves the button under the dimmed layer where it can't be tapped.

### 8.3 Collection guide (stage 4)
| Target | Today | Step (scene) | New home | Must be open |
|---|---|---|---|---|
| `collection-totals` | `CollectionPage.tsx:488` | 1 (K1) | The "Owed to you" head strip. The two totals no longer sit side by side without their rows between them on a phone, so the text names the other total | none |
| `collection-unsettled` | `CollectionPage.tsx:513` | 2 (K1) | The first Sessions row that needs setup | none; its picker opens inside it |
| `collection-outstanding` | `CollectionPage.tsx:527` | 3 (K1) | The Sessions list | none |
| `collection-owed` | `CollectionCard.tsx:502` | 4, 5 (K2) | The list of rows under "Owed to you" | none; the "…" opens inside it |
| `collection-you-owe` | `CollectionCard.tsx:502` | 6 (K2) | The list of rows under "You owe" | none; How to pay opens inside it |
| `collection-mark-all` | `CollectionCard.tsx:861` | 8 (K2) | The buttons of the first Sessions row that offers Mark all, with its "…" and what it opens | none; the text says to open "…" |
| `collection-done` | `CollectionPage.tsx:531` | 9 (K3) | The line shown where rows would be when nothing is outstanding. Not drawn, so its look is stage 4's to settle | none |

- The unset session's row sits inside the Sessions list, so `collection-unsettled` is nested in
  `collection-outstanding`. Each name still exists once.
- K2 no longer opens a card, so its `openSessionId` seed (`collectionScenes.ts:181`) goes.
- If Q6 is answered "floating menu", steps 4, 5 and 8 can show their buttons but not be tried.

### 8.4 Steps whose text names something that changes
| Step | Names today | Becomes |
|---|---|---|
| Tour 3 | "Edit takes an item back to the form" | On a phone Edit is inside the row, so "open an item, then Edit" must be true there too |
| Tour 2, 5, 7 | Dashes in the text | The drawings' wording, stage 6 |
| Expenses 1 | "+ Add" | "Add" |
| Expenses 4 | "Multiple Payors" | "Several payors" |
| Expenses 6 | "Equal Split", "All Members" | "Equal split", "Everyone" |
| Expenses 7 | "Custom Amounts" | "Custom amounts" |
| Expenses 8 | "total at the bottom of the receipt" | Matches the new label, "Receipt total" |
| Expenses 10 | "+ Add sub-item" | "Add a dish" |
| Expenses 14 | "Entered", "highlighted, with of" | "… missing" |
| Expenses 15 | "Fill Remainder" | "Fill in the missing ₱120" |
| Expenses 16 | "+ Add Item", "the list below" | "Add item", and the waiting strip |
| Expenses 17 | the pencil and × | Whatever the waiting row draws |
| Collection 2 | "Open the card" | "Tap Set up" |
| Collection 3 | "Tap a card to open it" | There are no cards |
| Collection 4 | "Mark fully paid" beside Record payment | In "…" |
| Collection 5 | "Each payment is listed with Undo", "Unpaid" | "Undo last payment", in "…" |
| Collection 8 | "Mark all as paid" as a button | In the session's "…" |
| Collection 1, 9 | Totals side by side; "moves to History" | Check against the new layout |

Also outside the steps: the guide offers' text ("under Need help? on this tab"), and
`What's new` version 4's "How to pay" and "Share with members", which shipped notes keep as written.

### 8.5 Tests that pin the above
- `targets.test.ts` finds targets by pattern in the source and needs each written in one place. A
  target chosen in another way needs its pattern added.
- `guides.test.ts` renders each scene and expects each target once, and pins: 'Not counting 1 session
  that needs setup', 'Needs setup (1)', 'Outstanding (1)', 'Outstanding (0)', 'Nothing outstanding…',
  'Paid ₱200.00 · ₱230.00 left', 'Mark all as paid', '2 items staged'. These change with their stage.
- `joinedCards.test.ts` pins `CollectionCard`'s source in several places. Rewrite it in stage 4
  against the same rules rather than deleting it.

## 9. Clerk

Installed: `@clerk/clerk-react` 5.61.10. Its screens are downloaded from Clerk at run time and can
change within version 5, so use only documented `appearance` and `localization` options. Clerk's
current online docs describe a later version: here the keys are `baseTheme`, `variables`, `elements`
and `layout`.

### 9.1 What restyling can and can't do
| | Can match | Can't match |
|---|---|---|
| Sign in | Colours, font, corners, button and field shapes, most wording, the header hidden so Hati's own shows | One form with email and password together. "Forgot password?" appears on the second step |
| Create account | The same, and email with password in one form | |
| Manage account | The same, and hiding the name and photo section, since Profile holds the name | One list instead of two sections; "Last changed"; a "Delete" line with Hati's own words |
| Both | | The "Secured by Clerk" line, which stays on the free plan |

### 9.2 Hati's account menu (stage 1)
- Replaces `<UserButton>` in `src/components/layout/Header.tsx`. It needs `useUser()` for the email,
  the profile's own name from `ProfileContext`, and `useClerk().signOut({ redirectUrl: '/' })`.
- Keyboard behaviour follows `NotificationBell`'s panel. Header also renders on the loading screen
  with no handlers, where the button must still sign out.
- Until stage 5, Manage account opens Clerk's own pop-up with `openUserProfile()`, and Profile and
  Friends stay dialogs. Set basic colours on `<ClerkProvider>` (`src/main.tsx`) in stage 1, so that
  pop-up isn't a white box on a dark app.
- Signing out must keep asking about unsaved work where it does today, through `beforeunload`. Check it.

### 9.3 Manage account as a page (stage 5)
- Hati's `FullPage` at `/account` with its own title and back link, around
  `<UserProfile routing="hash" />`.
- **The risk.** An embedded `UserProfile` only supports path or hash routing (verified in Clerk's
  published source). Each of its internal steps adds a browser entry that Hati didn't write.
  `decidePop` (101-152) reads such an entry as Clerk's old sign-in one *below* the current place, which
  is wrong here: it would renumber the entries and erase Clerk's hash.
- **The rule (inferred, needs proving in a browser):** while Manage account is showing and the path
  is still `/account`, an unknown entry is Clerk's own step. Adopt it: number it one above the current
  one and write Hati's state to it with the hash kept. `samePlace` then makes Back pass over Clerk's
  steps, so one Back always leaves Manage account.
- Check in the browser: both sections, changing an email with its code, connecting and disconnecting
  Google (the redirect returns to `/account`, and `startEntry` drops leftover hashes), and Back after
  each.
- If that turns out unreliable, the fallback is Clerk's own pop-up over a `/account` page that holds
  the title and intro. It loses the page look but not the address.

### 9.4 What must keep working
- `SignedOutScreen.tsx`: `returnTo` (11), the invite line (14) and both `fallbackRedirectUrl`s (30)
  stay. Only `appearance` and `localization` are added.
- `src/main.tsx` stashes invite and add-me links before Clerk loads. Don't reorder it.

## 10. Finished session's page (stage 3)

- `HistoryDetailPage.tsx` gets Summary and Breakdown tabs (section 5.2) and the drawn settlement list.
- Build "Your payments" from the card's own lines and the store's undo, as a small component. Don't
  reuse `CollectionCardBody` (`CollectionCard.tsx:407-544`), which stage 4 takes apart.
- Show a line's payment status only where the account is sent it: every line for the organizer, one's
  own lines for a joined member (`api/_shared.ts:262-362`). Saying "Not paid yet" from missing data
  would be false. **Q3**
- A joined member sees Undo there only on payments owed to them, as today (`LineRow.tsx:100`).
- "Share with members" opens today's dialog until stage 4 makes it a page.

## 11. Delivery

**Confirmed (verified):**
- **No database change and no API change.** History already sorts by the date the month headings need
  (`collection.ts:500-509`). Names for "What should Hati call you?" and the sessions listed on
  "Session not found" are already loaded. `api/user.ts:65,96` picks up the What's new version from
  `src/lib/whatsNew.ts`, which goes from 4 to 5 in stage 6, and needs no edit.
- **No new dependency.** The font files are made once with an outside tool.
- **One settings change:** the `vercel.json` rewrites, in stage 5.
- 0.15.0 is right: new features on a 0.x version.

**What an earlier stage must do for a later one:**
| Stage | Must include | For |
|---|---|---|
| 1 | `[hidden]` rule, Strips, wider shell, hand-written colours, Joyride's colours, the QR canvas font, basic Clerk colours, `ConfirmDialog` taking a list | all |
| 1 | Keep the DM files | 6, and the PDF until then |
| 3 | The page layer with `Page` in `route.ts` and `historyNav.ts`, including addresses in the types | 4, 5 |
| 3 | `Fold` | 4, 6 |
| 3 | The finished page not depending on `CollectionCardBody` | 4 |
| 5 | The rewrites deployed to `sit` before its sign-in check | release |

**Items to move:** none between stages. Three small parts come earlier than the plan's list
suggests: the QR canvas's font name and Joyride's colours (stage 6 to 1), and Clerk's basic colours
(stage 5 to 1).

**Decision record:** the page layer (section 5.1) is the one lasting change to the app's shape and is
worth one, when documentation is next asked for.

## 12. Effort and risk by stage

| Stage | Effort | Main risks |
|---|---|---|
| 1 Base | Medium | Tabs and New move by CSS over the header, at widths just above 640px. Missed hand-written colours. The account menu replaces a working one on every screen |
| 2 Home and History | Small | Month grouping must use the date History sorts by, in local time. New session button sharing the heading row |
| 3 Inside a session | Large | Guide steps restarting a scene because a part is folded. The page layer's Back rules. Errors hidden in folded parts. 44px targets on Breakdown's Remove, five members with seven-figure amounts |
| 4 Collection | Large | Losing a retry's payment id, so a payment records twice. Claims versus payments for joined members. Rows moving under a finger. Most of the test rewriting |
| 5 Profile, friends, sign-in | Medium | Clerk's own browser entries on `/account`. The Friends to Profile and back detour. Invite and add-me links through sign-in |
| 6 Tutorials, news, downloads | Medium | SOA column widths and page breaks with the new font. Offers and news no longer being dialogs. QR codes must still scan after the redraw |

**Couldn't be checked here:** Clerk's entries on `/account` in a real browser; iOS Safari (folding
with the keyboard open, a hidden screen keeping its scroll position, font swap); body text width
against DM Sans; QR scanning. No test, lint or build was run, because nothing in the app changed.

## 13. Hand-off

**For the business-analyst**
- Stage 1: the account menu's wording on the loading screen.
- Stage 3: what counts as typing that would be lost. Suggested: typed text and added QR images count;
  ticks, choices and the due date don't, as today Escape drops them without asking.
- Stage 3: the summary line of each folded part, with nothing entered and with a problem inside.
- Stage 4: the line for "nothing outstanding" when a session still needs setup; the wording of
  several waiting claims on one row; where the "Moved to History" strip goes when several rows leave.
- Stage 6: what ignoring an offer or What's new means. Suggested: it stays until a button is pressed
  and shows again on the next visit, one strip at a time, What's new first.
- Every stage: the new text of the steps in 8.4. The Practice and guide-offer drawings show the old
  layout.
- Stage 3: removing a saved item in Breakdown asks first (section 14).

**For the tech-lead**
- Stage 1: the CSS that lifts both bars, at 641px to about 800px, and the focus order that results.
- Stage 3: the new `PopInput` and `decidePop` rules as a table of cases before any code; where the
  hiding wrapper goes in `App.tsx`; focus and scroll on open and close.
- Stage 3: the `opens` path from step to part, and the order of "open, then check".
- Stage 4: the exact sort keys and tie-breaks of `collectionRows`, and how the order is held.
- Stage 5: the adopt rule for Clerk's entries, tried in a browser before the spec is final.
- Stage 6: the replacement for `fitMonoFontSize` with its new expected values.

## 14. The owner's answers (2027-01-02, settled)

These answer the **Q** numbers used above.

1. **Q1.** Clerk's two-step sign-in and its "Secured by Clerk" line are accepted.
2. **Q2.** Manage account keeps Clerk's two sections, without a "last changed" date and without a
   warning about half-typed text.
3. **Q3.** On a finished session, a joined member sees only the amounts on other people's lines,
   with no "Paid" or "Not paid yet". The organizer sees every line's status.
4. **Q4.** "Your payments", with Undo on each, appears on every finished session's page, and not only
   once it is settled. Who may undo what stays as it is today.
5. **Q5.** In Collection, a row that changes keeps its place until the page is left.
6. **Q6.** "…" opens its choices in place under the row.
7. **Q7.** "Need help?" stays on Expenses, small, by the session's name.
8. **Q8.** "Fill in the missing ₱…" shows once, under the first blank person. With several blank people
   it says the amount is split between them. The split itself doesn't change.
9. **Q9.** The account menu is inactive during the tour and practice, as the bell is. The
   coordinating session settled this by following the bell's rule.

Asked at the same time, for stage 3: **removing a saved item in Breakdown now asks first**, in the
same two-halves box as the other removals, naming the item, with Cancel and Remove.

## 15. Characters the new font can draw, for `src/lib/soaName.ts`

Read from the font file's own table, in hex, inclusive:

```
20-7e a0-131 134-148 14a-17e 18f 192 1a0-1a1 1af-1b0 1c4-1cc 1e6-1e7 1ea-1eb 1fa-21b 22a-22d
230-233 237 259 2b9-2ba 2bc 2c6-2c7 2d8-2dd 300-304 306-30c 30f 311-312 31b 323-324 326-328 32e 331
335 337-338 1e80-1e85 1e9e 1ea0-1ef9 2002-200a 2010 2013-2014 2018-201a 201c-201e 2020-2022 2026
2030 2032-2033 2039-203a 2044 2052 2070 2074-2079 2080-2089 20a1 20a3-20a4 20a6-20a7 20a9 20ab-20ad
20b1-20b2 20b5 20b9-20ba 20bc-20bd 2116 2122 215b-215e 2190-2193 2196-2199 2202 2205 220f 2211-2212
2215 2219-221a 221e 222b 2248 2260 2264-2265 25a0 25b2 25b6 25bc 25c0 25ca 25cf 2610-2611 2713
27e8-27e9 fb01-fb02
```

Confirm that the committed fixed-weight files have the same table before using it.
