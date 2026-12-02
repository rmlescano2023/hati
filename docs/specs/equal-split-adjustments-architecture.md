# Discounts and charges in Equal Split: architecture brief

Status: architect's feature brief, for the business-analyst and the tech-lead. Not a spec.
Base: `main` at `2cd8cac` (PR #194). sit, qat and uat run the same code today.
Builds on `docs/specs/custom-split-adjustments-architecture.md` and `custom-split-adjustments.md` (PR #141).

## 1. Idea and problem

The owner wants discounts and charges on Equal Split items, with the same rules as Custom Amounts.
These points were settled at intake:

- Equal Split's Total Price is the subtotal before adjustments. It is split equally among the
  owners, then discounts come off and charges go on. Item total = price - discounts + charges.
  Example: ₱3,000, six owners, a PWD discount of ₱300 for Ana and a service charge of ₱300. Ana
  pays ₱250, the other five pay ₱550 each, and the item total is ₱3,000.
- Amounts are in ₱ only, with any number of named rows. A discount comes off the chosen owners only,
  split equally among them. A charge is split equally across all owners. A share can be ₱0 but
  never below. Breakdown, History and the SOA PDF show the same sub-rows as for Custom items.
- The hint "Need a discount for one person? Switch to Custom Amounts…" goes.
- Switching modes carries discount and charge rows over in both directions.
- The Expenses guide doesn't change, and no `data-tour` target moves, is renamed or is duplicated.

**The problem behind it.** The most common real-world adjustment is a flat bill everyone shared
with one PWD or senior discount and a service charge, such as a group set meal or a buffet. Today
that only works through the hint's workaround: switch to Custom Amounts, which builds an unnamed
shared order for everyone plus an empty discount. The user has to leave the simple mode for the
complex one to do something the simple mode should cover.

## 2. Goal

Checkable once built:

- On an Equal Split item a user can add discounts (each for chosen owners) and charges. The form
  shows each owner's final share, and the shares add up exactly to price - discounts + charges.
- After Add Item, Save and a reload, the item still opens in **Equal Split** with its price,
  owners, discounts and charges as typed.
- Breakdown, History detail, the staging list and the SOA PDF show the discount and charge
  sub-rows. Each owner's column and the item total are the amounts actually owed.
- Settlement, Summary, Collection, payments and claims give the same answers as for a Custom item
  with the same receipt. The server's settlement checks agree with the screen.
- **A tab, a server, or another environment on the current release (sit, qat or uat while the
  feature is still being promoted, all on the same Neon `main`) never shows or saves wrong money
  for such an item.**
- No stored item is rewritten. An Equal Split item with no adjustments is stored exactly as today.

## 3. Current state

- **Types** (`src/types/index.ts`): `EqualSplitItem = { id, mode: 'equal', name, totalPrice, owners }`.
  `CustomAmountItem = { id, mode: 'custom', name, amounts, lines?, bill? }`. `amounts` holds each
  member's final amount and is the one place every calculation reads Custom money from. `bill` is a
  list of `BillLine` entries (`order` / `shared` / `discount` / `charge`) and is kept only while it
  reproduces `amounts` to the centavo.
- **Equal money** (`src/lib/calculations.ts`): `getItemShares` applies `splitEvenly(totalPrice, n)`
  to the owners sorted with `compareNames`, and `getItemTotal` is `totalPrice`. Nothing is stored
  per member.
- **Bill money** (`src/lib/bill.ts`): `billLineParts` splits each line with `splitEvenly` over its
  members sorted with `compareNames`, and a charge over the keys of `amounts`. `billAmounts` sums the
  parts in centavos. `billMatches` is the reconciliation rule. `receiptRows` turns a bill into
  display rows and returns `null` for Equal items.
- **Validation boundary** (`api/_validate.ts`): `parseSessionInput` runs the client's
  `parseSession` -> `parseItem` (`src/lib/storage.ts`). **`parseItem` rebuilds every item from known
  fields only.** An Equal item comes back as `{ id, mode: 'equal', name, totalPrice, owners }`, and
  any unknown mode is treated as Equal. A Custom item comes back as `{ id, mode, name, amounts,
  bill | lines }`. The server stores the parsed result, so **a server on an older release strips
  every field it doesn't know on each PUT.** The client doesn't parse what it loads (`loadSessions`
  returns stored JSON), so an older client reads new fields raw and simply ignores them.
- **The server computes money itself.** `settlementPairs` (`src/lib/collection.ts`, through
  `getRawOwedMatrix` -> `getItemShares`) runs in `api/payments/index.ts`, `api/claims.ts` and
  `api/invites.ts` (`everyLinePaid`). The server's view of an item's money therefore has to agree
  with the client's, on every deployed build.
- **The form**: `ItemModeFields.tsx` shows the Equal price box beside the name, and
  `EqualSplitFields.tsx` holds the owners grid, the "(₱X each)" label and the hint, which calls
  `switchForDiscount` in `PurchaseItemCard.tsx`. That handler builds `billForOneDiscount(price)` in
  `src/lib/orderLines.ts`: the price as **one unnamed shared order on Everyone**, then an empty
  discount. In other words, the app already models "Equal Split with a discount" as a Custom bill
  with one shared line over everyone. `stampFields` stamps an Equal item directly. `draftFromItem`
  loads it. The `ModeToggle` handler carries Equal -> Custom as per-member lines
  (`linesFromEqualSplit`) and drops everything except the name and owners on Custom -> Equal.
  `itemTotal` (what payors must cover) is `num(draft.price)` for Equal.
- **Discount and charge UI**: inside `CustomAmountFields.tsx` (the `SECTIONS` map). Each section's
  wrapper carries `data-tour={`bill-${section}`}`, which the Expenses guide's X3 steps target
  (`guides/expensesSteps.ts`). The Equal owners wrapper carries `data-tour="equal-owners"` (X2 step).
- **Member removal**: `purgeMemberFromItem` shrinks an Equal item's price by the departing share,
  and `purgeMemberFromBill` takes the member's part off each bill row. Both leave everyone else's
  money unchanged.
- **Late member**: `includableGroups` / `includeMember` (`src/lib/includeMember.ts`) offer and change
  `mode === 'equal'` items only.
- **Readers**: `BreakdownTable.tsx` (History detail reuses it), `ItemStagingList.tsx` and
  `src/pdf/TransactionTable.tsx` all draw sub-rows from `receiptRows`.
- **Demo and practice data**: `expensesScenes.ts` seeds a Custom bill with a discount and a charge.
  `collectionScenes.ts` and `demoData.ts` build Equal items. `demoSessions.renameMembers` renames
  `owners` and `amounts` but not `bill` members. That gap already exists and doesn't bite today,
  because no demo session holds a bill.
- **Schema**: items are JSONB in `purchase_records.items`, so no schema change is needed for any
  option.

## 4. Options

The deciding case is the **older build**. The feature reaches `main` and auto-promotes to sit while
qat and uat still run today's code, and all three share Neon `main` with local development. The
owner and testers open the same real sessions on more than one environment. This is how `bill`
went missing before. Each option below is judged on what today's build does with the new item.

### Option A: extend `EqualSplitItem` with `discounts` and `charges`

`{ mode: 'equal', name, totalPrice, owners, adjustments?: (discount | charge)[] }`. `getItemShares`
and `getItemTotal` learn to apply them, and amounts are derived when read.

| Today's build | Result |
|---|---|
| Shows it (raw JSON) | `getItemShares` ignores the new field: **Ana shows ₱500, not ₱250**, and in other cases the item total is wrong too. Breakdown, Settlement, Collection and the SOA are all wrong. |
| Server checks a payment or claim | `settlementPairs` works from the wrong shares, so **caps and "every line paid" disagree with the new screen**. |
| Saves the session (any PUT) | `parseItem` rebuilds the Equal item without the field, so **the adjustments are deleted from real data permanently**. |
| Rollback | The same as a save: the money changes silently. |

- Touches: types, calculations, storage, form, the three readers, `includeMember`, `demoSessions`.
- Effort: medium. Risk: **high for money in real data**, and it can't be fixed with tests. It would
  only be safe if sit, qat and uat all moved at once, which breaks the one-hop pipeline, and local
  development against Neon `main` would hit the same problem while it was being built.
- A variant with a new `mode` value is no safer: today's `parseItem` treats an unknown mode as Equal.
- Gives up: the older-build guarantee PR #137 and PR #141 were designed around.

### Option B (recommended): store it as a Custom bill whose first line is the price shared by every owner

An Equal Split item with at least one discount or charge is stamped as:

```ts
{
  id, mode: 'custom', name,
  amounts,                     // billAmounts(...): every owner, ₱0.00 too, as PR #141
  bill: [
    { kind: 'shared', members: ownersSorted, name: '', amount: price },  // the "base line"
    ...discounts,              // { kind: 'discount', members, name, amount }, as typed
    ...charges,                // { kind: 'charge', name, amount }, as typed
  ],
}
```

An Equal item with no discount or charge stays `{ mode: 'equal', totalPrice, owners }`, unchanged.
This is the shape the current hint's switch already builds.

**Remembering it was Equal Split.** There are two ways, and the choice is owner question 2:

- **B1, by shape (recommended).** A Custom bill item counts as Equal Split when its bill has no
  `order` lines and exactly one `shared` line, and that line comes first, is unnamed, and covers
  exactly the keys of `amounts`. One pure helper in `bill.ts` (for example `equalSplitOf(item)`,
  which returns `{ price, owners, adjustments }` or null) decides this, and every reader uses it.
  There is no new field, so nothing can be stripped.
- **B2, by a marker** such as `entered: 'equal'`, kept by `parseItem` only when the shape above
  holds. Today's server strips it on any save, and so does today's client when it removes a member,
  because `purgeMemberFromBill` rebuilds the item. The item then reopens in Custom Amounts.

What today's build does with a B item:

| Today's build | Result |
|---|---|
| Shows it | A Custom item with a bill: right shares, right total, and sub-rows for the base line ("Shared item", ₱3,000.00), the discount and the charge. |
| Server checks a payment or claim | Works from `amounts`, so it agrees with the new screen. |
| Saves the session untouched | `parseBill` keeps the bill, and it still reconciles. B1: still Equal Split. B2: the marker is lost. |
| Opens Edit and saves | It loads as Custom Amounts with an unnamed shared order on Everyone, the discount and the charge, and stamps the same bill. B1: still Equal Split. B2: the marker is lost. |
| Removes a member | `purgeMemberFromBill` shrinks each row by that member's part, so nobody else's money moves. B1: still Equal-shaped. B2: the marker is lost. |
| Rollback | A valid PR #141 item. Money and receipt are kept, and it shows as Custom. |

- Touches: `bill.ts` (the shape helper), `orderLines.ts` (stamping from an Equal draft, loading
  Edit), `PurchaseItemCard.tsx` (stamp, `draftFromItem`, `itemTotal`, mode toggle, removing
  `switchForDiscount`), `ItemModeFields.tsx`, `EqualSplitFields.tsx`, and the discount and charge
  sections taken out of `CustomAmountFields.tsx` into a shared component. Also `receiptRows` (how
  the base line shows), `ItemStagingList.tsx` (pills), `calculations.ts` (normalising after a
  purge), and `includeMember.ts` if late members are offered these items. No `api/` file, route,
  status code or schema changes. `parseItem` is untouched under B1, and needs a few lines under B2.
- Effort: **medium**. The data layer is small, because PR #141 already holds and checks the money.
  Most of the work is the form: discount and charge sections in Equal Split, the figures, and the
  mode switch.
- Risk: low for money. The main risks are on screen (section 7) and the shape rule (section 5.2).
- Gives up: an Equal Split item stops having one stored shape. Anything that asks "is this Equal
  Split?" has to use the helper, never `mode === 'equal'` alone. Under B1, a Custom item someone
  built in exactly this shape reads as Equal Split (section 5.2).

### Option C: Equal Split's discounts as an entry shortcut only

Add Item stamps exactly what B stamps, but nothing remembers it was Equal Split. Edit always opens
it in Custom Amounts, as the hint's switch does today.

- Effort: small to medium (no shape helper, no reader changes). Risk: low.
- Gives up: the item reopens in a different mode from the one it was entered in, and the late-member
  dialog never offers it. It is barely more than the existing hint, which the owner chose to remove.
  Worth it only if the owner wants the smallest possible step.

### Rejected: working the adjustments out when reading, from a new field the server ignores

Any design where an older reader computes Equal shares from `totalPrice` and `owners` alone has
Option A's problem. Per-member variance has to live in `amounts`, because that is the only field
every deployed build reads per member.

## 5. Recommendation

**Option B with B1 (recognised by shape).** It is the only option where every build on Neon `main`
(local, sit, qat, uat and a rollback) shows, checks and saves the right money. It reuses PR #141's
data layer, which is already tested, needs no API, schema or server change, and leaves plain Equal
Split items exactly as they are. B1 over B2: nothing to strip, so the item stays Equal Split even
while environments are on different builds. The cost is one strict shape rule.

### 5.1 Money and rounding

- The base line is split with `splitEvenly(price, n)` over the owners sorted with `compareNames`.
  That is exactly `getItemShares` for an Equal item, so before adjustments every owner's part is
  what Equal Split gives today, leftover centavo included.
- Discounts are split over their holders and charges over all owners, each line on its own, in
  whole centavos (`billAmounts`). Each line's parts add up to the line, so the owners' amounts add
  up exactly to price - discounts + charges. No rounding pass at the end.
- The owner's example: 300,000 / 6 = 50,000 each. Ana -30,000. Charge 30,000 / 6 = 5,000 each. Ana
  ends at 25,000 and the others at 55,000, for a total of 300,000. ✓
- Odd centavos: price ₱1,000.00 over 3 owners gives 333.34 / 333.33 / 333.33. A charge of ₱100.00
  gives 33.34 / 33.33 / 33.33. The first owner alphabetically pays both extra centavos, as on
  Custom items today. The tech-lead pins this with a test.
- **Stored or derived:** `amounts` is stored, computed once at stamping by `billAmounts`, and
  re-verified by the server (`billMatches`) on every PUT. Display sub-rows are derived from the bill.
  `getItemTotal` for such an item is the net (₱3,000 in the example), and **so is what payors must
  cover**. `itemTotal` in `PurchaseItemCard.tsx` and the One Payor amount in `stampFields` must use
  the net, not the typed price. That is a technical necessity: payors cover the money that changed
  hands.
- **Floor:** a final share below ₱0 is blocked in the form (the same `floorHint` as Custom) and
  rejected by `billMatches`. ₱0 is allowed: the owner stays in `amounts` at 0, as in PR #141.
  An item total of ₱0 or less is blocked, as today.

### 5.2 The shape rule (B1)

A Custom item is read as Equal Split when **all** of these hold:

1. it has a `bill`;
2. the bill has no `order` line;
3. its first line is `shared`, has the name `''`, and its members are exactly the keys of `amounts`;
4. it has no other `shared` line.

Then price = the base line's amount and owners = its members. The rest are the adjustments, in
stored order. The new build stamps only this shape for an Equal item with adjustments, always with
members sorted with `compareNames` and lines in the order base, discounts, charges, so stamping the
same form twice gives the same JSON. That keeps Save Edits' "nothing changed" check (`sameStaged`)
working.

**Collision:** a Custom item built with one unnamed shared order on Everyone plus discounts or
charges, and no own orders, will reopen as Equal Split. **That is exactly what the current hint's
switch builds**, so items made with the workaround in real sessions will start opening in Equal
Split. Money and receipt don't change, and the user can switch back, carrying the rows. I think
that is what those users meant. I didn't count such items (I didn't query the database). A
count-only query is possible if the owner wants one.

**Normalising:** the new build stores an Equal Split with **no** discount or charge as a plain
Equal item. That covers stamping, and a purge that removes the last adjustment (for example when
the only discount holder leaves). A bill made of the base line alone (left by today's build's
purge) is still read as Equal Split by the rule above, and is normalised on its next edit.

### 5.3 Removing a member

Equal Split's rule today is that everyone else's money stays the same and the item shrinks by what
the departing member paid. `purgeMemberFromBill` already does that for every row: the base line,
each discount the member held, and the charge. The PR #141 brief shows that removing one member from
a `splitEvenly` over a sorted list leaves the others' parts unchanged. The result still fits the
shape rule. The new build should normalise it to a plain Equal item when no adjustment is left.
Today's build's purge is money-safe (section 4).

### 5.4 Late member (owner question 3)

`includeMember` offers only `mode === 'equal'` items, so an Equal-with-adjustments item stored as B
**would not be offered** unless it learns the shape. Offering it is a small pure change: add the
member to the base line, then `billAmounts` again. The price re-splits over n + 1 and the charge
re-splits too. Discounts stay with their holders. Today's build never offers these items, which is
harmless. Recommended: offer them, because to the user they are Equal Split items.

### 5.5 Switching modes (rows carried both ways, settled)

- **Equal -> Custom:** the discount and charge draft rows move as they are, including who is ticked.
  Today the price becomes each owner's first line (`linesFromEqualSplit`). The hint's switch made it
  one shared order instead. Either gives the same money. Which one the user sees is a question for
  the business-analyst.
- **Custom -> Equal:** the discount and charge rows move. Discount pickers keep only members who are
  still owners (`unpickFromBill` already does this). What happens to Equal's **price**, and to Custom
  own orders and shared orders, is a business rule. Total Amount and the shared orders could become
  the price, or the price could start blank. Under B1, an item that was Custom-shaped stays Custom
  until the user switches.

### 5.6 Joined sessions, claims and payments

No change. Participants read the organizer's stored items, and every build computes from `amounts`.
The server's `settlementPairs` (payment caps, claims, `everyLinePaid`) agrees with the screen on old
and new builds. Finished sessions are read-only in the interface, so no finished item changes shape.

### 5.7 Readers and the PDF

`receiptRows` already draws discount and charge sub-rows, signed, in the PDF's column widths
(PR #141). There is one decision: **does the base line show as a sub-row?** If it shows, existing
workaround items look exactly as they do today, and only Edit changes. If it is hidden, an Equal
item reads as its own row plus the discount and charge rows. That is cleaner, but the item row's
Price column shows the net (₱3,000), and the pre-adjustment price is then printed nowhere. This is
for the business-analyst. Either way it is one branch in `receiptRows`, so Breakdown, History, the
staging list and the SOA follow it together. Staging pills: an Equal item lists owners, so with
adjustments it needs a pill rule.

### 5.8 Tour and guides

- Extract the discount and charge sections into one component used by both modes. Its `data-tour`
  value is passed in **only from the Custom instance**, so `bill-discounts` and `bill-charges` stay
  where the X3 steps expect them and never appear in Equal Split.
- The Equal sections must sit **outside** the `data-tour="equal-owners"` wrapper, or after it, so
  the X2 spotlight doesn't grow. The Equal scene seeds no adjustments, so it is the same either way.
- Run `steps.test.ts`, `targets.test.ts` and `guides/guides.test.ts`. Guide copy doesn't change.
  `ClearableInput.test.ts` refers to `switchForDiscount` and will need updating when that handler goes.

## 6. Architectural impact

- **Shape of the system:** unchanged. No new field (B1), no new module, one new pure helper. Money
  stays in `amounts`, calculated on the client in shared code that the server runs to validate.
- **API:** none. The routes, request shapes, status codes and auth (`getUserId`, ownership 404s,
  `pool.sql`) don't change. The server's parser and settlement code need no change under B1.
- **Schema:** none (JSONB). **Stored data:** additive only. No row is rewritten. An item takes the
  new shape only when a user saves an Equal Split with an adjustment.
- **Dependencies:** none.
- **Environments:** goes main -> sit -> qat -> uat as usual. It is safe while those environments run
  different builds, and safe on rollback. stg and prod still run the pre-accounts version, which has
  no bills at all, so this can't reach them without the larger release effort.
- **Decision record:** warranted, as an amendment to the PR #141 decision: "An Equal Split item with
  a discount or charge is stored as a Custom bill whose first line is the unnamed price shared by
  every owner, and is recognised as Equal Split by that shape." It is written only when the owner
  asks for a documentation update.

## 7. Risks and unknowns

- **Workaround items change mode on Edit** (section 5.2). How many there are is unknown, because I
  didn't query the database. Money is unaffected.
- **Code that tests `mode === 'equal'`** would miss these items. The places known today are
  `draftFromItem`, `includeMember`/`includableGroups`, the `ItemStagingList` pills,
  `demoSessions.renameMembers` and the guide scenes. The tech-lead lists every one and routes each
  through the helper.
- **Form size on a phone.** Equal Split is the simple mode, and discounts and charges with a picker
  make it longer. It needs layout rules from the business-analyst and a check with the ui-ux-tester
  at 375px, with phone-only styles inside `@media (max-width: 640px)`.
- **"(₱X each)"** in the Equal label stops being true once there is a discount or charge (Ana ₱250,
  others ₱550). The business-analyst decides the wording.
- **A buggy stamp is dropped silently.** If a stamped bill fails `billMatches`, the server stores
  `amounts` alone, so the money is kept and the receipt detail and Equal mode are lost. Mitigated by
  stamp -> parse round-trip tests with odd centavos and a ₱0 owner.
- **The pre-adjustment price** may be printed nowhere, if the base line is hidden (section 5.7).

## 8. Scope

**In:** discounts and charges on Equal Split items with PR #141's rules; storing them as a B1 bill;
stamping, Edit loading, the mode switch carrying rows both ways, purge and normalisation;
Breakdown, History detail, the staging list and the SOA PDF; removing the hint, `switchForDiscount`
and `billForOneDiscount`; tests, including every row of the older-build table in section 4.

**Out:** percentages; shared orders in Equal Split; adjustments on a whole record or save; charges
for some owners only; a fairer centavo rotation; migrating existing items; any schema, API or
server change; new or changed guide steps; stg and prod.

**Owner's call:** the late-member dialog offering these items (section 5.4).

## 9. Hand-off

### 9.1 For the business-analyst

1. **Equal Split layout:** where the discount and charge sections and the "+ Add discount" and
   "+ Add charge" buttons go relative to the owners grid. Does a footer show Subtotal / Discounts /
   Charges / Total? Phone and desktop.
2. **"(₱X each)"** once there are adjustments: drop it, show the base share, or show each owner's
   final share (as Custom does)?
3. **Which price** Multiple Payors must match and Paid By shows: the net total (technically
   required, section 5.1). The wording beside it.
4. **Switching modes:** Equal -> Custom, should the price become per-owner lines (today) or one
   shared order (the hint's way)? Custom -> Equal, what becomes the price, and what happens to own and
   shared orders: dropped, with or without a warning?
5. **Display:** show the base line as a sub-row, or hide it (section 5.7)? Staging pill text for an
   Equal item with adjustments.
6. **Edge messages:** a discount with no holder, a share below ₱0, an item that nets to ₱0 or less,
   a named row with no amount. Reuse the Custom wording?
7. **Owner unticked** while they hold a discount: they come off the discount's picker, as in Custom.
8. **What's new:** does the feature get an entry, and does the removed hint need a mention?

### 9.2 For the tech-lead

- The shape helper and its rule (section 5.2); a stamping function from an Equal draft (price,
  owners, `BillDraft` discounts and charges); `draftFromItem` loading the B1 shape into Equal mode;
  normalising to a plain Equal item when there are no adjustments.
- `itemTotal`, the One Payor amount and `contributionsMatch` against the net for Equal mode.
- Taking the discount and charge sections out into a shared component, with `data-tour` only on the
  Custom instance (section 5.8); removing `switchForDiscount`, `billForOneDiscount`, the hint and
  their tests; the mode toggle carrying `bill.discounts` and `bill.charges` both ways.
- `receiptRows` for the base line (per the business-analyst); `ItemStagingList` pills;
  `purgeMemberFromItem` normalising; `includeMember`/`includableGroups` if the owner approves;
  every other `mode === 'equal'` check.
- Tests: the owner's example; odd-centavo grids; a ₱0 owner; stamp -> parse round trips; the shape
  rule's positive and negative cases (a named base line, an order line, a second shared line, a
  base line not covering every `amounts` key); every older-build row in section 4 as a unit test,
  plus a tester check with the feature on local or sit against a qat or uat tab on the same session;
  purge keeps the others' amounts; the guide and target tests.

## 10. Questions for the owner

1. **Storage approach.** Approve Option B: an Equal Split item with a discount or charge is stored
   as a Custom bill (the price shared by every owner, then the discounts and charges), so every
   environment and older build sees the right money. Trade-off: "Equal Split" is recognised from
   the stored shape rather than a stored mode.
2. **How it's remembered.** B1 (recommended): recognised by shape, which nothing can strip, but
   existing items made with the old "Switch to Custom Amounts" hint will start opening in Equal
   Split. Or B2: a marker field, which leaves those items alone but is lost whenever qat or uat (or
   a rollback) re-saves the session while builds differ. The item then reopens as Custom, with the
   money unchanged. Do you also want a count-only query of how many stored items have the
   workaround shape before deciding?
3. **Late members.** Should "Include in earlier items?" offer Equal Split items that have
   discounts or charges? Recommended: yes. Adding someone re-splits the price and the charges, and
   the discounts stay with their holders.
4. **Decision record.** Record the storage decision (section 6) when you next ask for a
   documentation update?
