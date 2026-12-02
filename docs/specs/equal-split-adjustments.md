# Spec: discounts and charges in Equal Split

Status: **written 2026-12-02; the owner pre-approved the build to start right after it.** Branch
`feature-equal-split-adjustments`, from `origin/main` at `2cd8cac` (PR #194).

## 1. Summary

Equal Split items can't take a discount or a charge today. The person logging has to switch to
Custom Amounts through the hint "Need a discount for one person? Switch to Custom Amounts and add a
shared item." After this change an Equal Split item takes any number of discounts (each for chosen
owners) and charges, with the rules Custom Amounts already uses. The form shows each owner's final
share and the receipt's Subtotal / Discounts / Charges / Total. The hint and its switch go.

Sources, all final and owner-approved:

- the requirements, [`equal-split-adjustments-requirements.md`](equal-split-adjustments-requirements.md):
  US-ES1 to US-ES12, BR-ES1 to BR-ES32 and BR-ES21a, examples ES-A to ES-G, and the owner's answers
  OQ-ES1 to OQ-ES10 in its section 10;
- the architect's brief, [`equal-split-adjustments-architecture.md`](equal-split-adjustments-architecture.md):
  **Option B with B1**;
- the PR #141 spec, [`custom-split-adjustments.md`](custom-split-adjustments.md), whose data layer
  this reuses unchanged.

**How it's stored (Option B, B1).** An Equal Split item with at least one priced discount or charge
is stored as a Custom item with a `bill`. The bill's first line is the price as one unnamed `shared`
line covering every owner (the **base line**), followed by the discounts and then the charges.
`amounts` holds every owner's final share. The app recognises Equal Split from that shape through
one pure helper, `equalSplitOf`. An Equal Split item with no adjustment is stored exactly as today.

**No schema change, no API change, no new dependency.** `parseItem`, `parseBill`, `billMatches` and
every `api/` file stay as they are. Every build on Neon `main` (local, sit, qat, uat, a rollback)
already reads, checks and saves this shape as a valid PR #141 item.

### 1.1 Assumptions

- `num` in this spec is `parsePositiveAmount` (`src/lib/money.ts`), which returns 0 or a value
  rounded to the centavo. That's how `PurchaseItemCard.tsx` already imports it.
- Session `members` are kept sorted with `compareNames`. So `selectedOwners` (the ticked owners, in
  `members` order) is alphabetical, and the pickers and the Shares list follow that order.
- Relative imports inside `src/lib/` keep their `.js` suffix (`'./bill.js'`), because `api/` runs
  these files (`apiImports.test.ts`).

## 2. Layers touched

| Layer | File | Change | Reuses |
|---|---|---|---|
| Types | `src/types/index.ts` | Comment only, on `CustomAmountItem.bill`: name the Equal Split shape and `equalSplitOf`. No type changes. | |
| Schema | none | | |
| API | none | No route, request shape, status or validation changes. `api/_validate.ts` and `parseItem` are untouched. | |
| Pure logic | `src/lib/bill.ts` | New `BillAdjustment`, `EqualSplitView`, `equalSplitOf`. `ReceiptRow.base?`. `receiptRows` marks the base line and returns null for a base-only bill. `receiptRowLabel` gives "Subtotal". | `billMatches`, `billLineParts` |
| Pure logic | `src/lib/orderLines.ts` | New `equalBillLines`, `itemFromEqualDraft`, `EqualDraftView`, `readEqualDraft`, `equalDraftFromItem`, `customDraftFromEqual`, `equalDraftFromCustom`. `floorHintFor` shares a new private `firstBelowZero`. **Remove `billForOneDiscount`.** | `billFromDraft`, `billAmounts`, `splitHint`, `chargeHintFor`, `sectionTotal`, `billDraftFromItem`, `linesFromEqualSplit`, `readBillDraft` |
| Pure logic | `src/lib/calculations.ts` | `purgeMemberFromItem`: a bill item left Equal-shaped with no adjustment goes back to a plain Equal item. | `purgeMemberFromBill` (unchanged) |
| Pure logic | `src/lib/includeMember.ts` | `includableGroups` and `includeMember` go through `equalSplitOf`, add the member to the base line, and refuse an item that would take anyone below ₱0.00. | `billAmounts` |
| Client state | none | `SessionsStoreContext` and `AppDataContext` unchanged. They already call `purgeMemberFromItem` and `includeMember`. | |
| UI | `src/components/home/BillSectionRows.tsx` (new) | The inside of one discount, charge or shared section, taken out of `CustomAmountFields.tsx` unchanged, so both modes draw the same rows. | `CustomAmountFields.module.css` |
| UI | `src/components/home/CustomAmountFields.tsx` | Draws its sections through `BillSectionRows`. The wrapper element and its `data-tour` stay where they are. No visible change. | |
| UI | `src/components/home/EqualAdjustmentFields.tsx` + `.module.css` (new) | Equal Split's Discounts and Charges sections, the "+ Add" row, Shares, the floor hint and the footer. | `BillSectionRows`, `Button`, `CustomAmountFields.module.css` |
| UI | `src/components/home/EqualSplitFields.tsx` + `.module.css` | Remove the hint and its button. New prop `adjusted` hides "(₱X each)". Remove the `.hint > .hintLink` rules, desktop and phone. | |
| UI | `src/components/home/ItemModeFields.tsx` | Price label "Subtotal (₱)" while any row exists. Renders `EqualAdjustmentFields` after `EqualSplitFields`. Types: drop `switchForDiscount`, add `derived.equal`, update the comments. | `hasBillRows` |
| UI | `src/components/home/PurchaseItemCard.tsx` | `draftFromItem`, `stampFields`, `equalView`, `itemTotal`, `itemValid`, and the mode toggle. **Remove** `switchForDiscount`, `focusDiscount`, its effect and the `billForOneDiscount` import. | the new `orderLines` functions |
| UI | `src/components/home/ItemStagingList.tsx` | Pills for an Equal item with adjustments: owner names, then one pill per discount and charge. | `equalSplitOf`, `receiptRows`, `receiptPillText` |
| UI | `BreakdownTable.tsx`, History | No file change. They draw "Subtotal" through `receiptRowLabel`. | |
| PDF | `src/pdf/TransactionTable.tsx` | No file change. It prints "Subtotal" through `receiptRowLabel`. | |
| Tour | none | No step, copy or `data-tour` change (section 7). | |
| Tests | see section 8 | New and updated Vitest files, static only. | |
| Docs | none in this change | Section 9. | |

## 3. Data model

**No schema change.** Items stay in `purchase_records.items` (JSONB). No SQL is run and no
existing row is rewritten (BR-ES32). An item takes the new shape only when a user saves an Equal
Split item that has a priced discount or charge.

### 3.1 Stored shapes

A plain Equal Split item, exactly as today. The key order and the `owners` order (session
`members` order) don't change:

```json
{ "id": "item_x", "mode": "equal", "name": "Set meal", "totalPrice": 3000, "owners": ["Ana", "Ben", "Cy", "Dan", "Eve", "Fay"] }
```

An Equal Split item with adjustments (Example ES-A). The keys are always built in this order:
`id, mode, name, amounts, bill`.

```json
{
  "id": "item_x", "mode": "custom", "name": "Set meal",
  "amounts": { "Ana": 250, "Ben": 550, "Cy": 550, "Dan": 550, "Eve": 550, "Fay": 550 },
  "bill": [
    { "kind": "shared", "members": ["Ana", "Ben", "Cy", "Dan", "Eve", "Fay"], "name": "", "amount": 3000 },
    { "kind": "discount", "members": ["Ana"], "name": "PWD", "amount": 300 },
    { "kind": "charge", "name": "Service charge", "amount": 300 }
  ]
}
```

- Every owner is a key of `amounts`, ₱0.00 included (BR-ES6). `amounts` is `billAmounts(bill, owners)`,
  so its keys are in `compareNames` order.
- The base line's members are the owners sorted with `compareNames`. Its name is always `''`.
- Discount members are sorted with `compareNames` (as `billFromDraft` already does). Discounts and
  charges keep the order they were typed in, and unpriced rows are dropped (BR-ES29).
- `parseBill` keeps this bill on every PUT, because it passes `billMatches`. Every owner is on the
  base line, and no share is below 0.

### 3.2 The shape rule: `equalSplitOf` (`src/lib/bill.ts`, BR-ES7)

```ts
/** A discount or a charge: what an Equal Split item can carry besides its price. */
export type BillAdjustment = Extract<BillLine, { kind: 'discount' | 'charge' }>;

/** An item read as Equal Split: the price before adjustments, the owners, and the adjustments in stored order. */
export type EqualSplitView = { price: number; owners: string[]; adjustments: BillAdjustment[] };

export function equalSplitOf(item: PurchaseItem): EqualSplitView | null
```

- `mode === 'equal'`: returns `{ price: item.totalPrice, owners: item.owners, adjustments: [] }`.
- `mode === 'custom'`: returns a view only when **all** of these hold. The view is
  `{ price: bill[0].amount, owners: bill[0].members, adjustments: bill.slice(1) }`.
  1. `item.bill` exists and isn't empty;
  2. `bill[0].kind === 'shared'` and `bill[0].name === ''`;
  3. `bill[0].members` are exactly the keys of `amounts`: same count, each `Object.hasOwn(item.amounts, m)`
     (own keys, so a member called `constructor` is safe), and no duplicates;
  4. every later line is a `discount` or a `charge`. That means no `order` line anywhere and no
     second `shared` line. A type-guard `every` narrows `bill.slice(1)` to `BillAdjustment[]`.
- Anything else returns `null`. That covers a Custom item with `lines`, with `amounts` only, or with
  a bill that fails any of the four tests.

The helper only checks the shape. It doesn't re-check the money: stored bills have already passed
`billMatches` on the server.

**Every place that asks "is this Equal Split?" uses `equalSplitOf`, never `mode === 'equal'` alone.**
These are all the places in `src/` and `api/` that read an item's mode today, and what each one does
after this change:

| Place | Today | After |
|---|---|---|
| `PurchaseItemCard.tsx` `draftFromItem` | `item.mode === 'equal'` | `equalDraftFromItem` (which uses `equalSplitOf`). Section 5.4. |
| `includeMember.ts` `includableGroups`, `includeMember` | `mode === 'equal'` | `withOwner` (which uses `equalSplitOf`). Section 5.6. |
| `ItemStagingList.tsx` pills | `item.mode === 'custom'` | `equalSplitOf` first. Section 6.4. |
| `bill.ts` `receiptRows` | `mode !== 'custom'` returns null | Still null for a plain Equal item. A bill item uses `equalSplitOf` to mark the base line. |
| `calculations.ts` `purgeMemberFromItem` | `mode === 'custom'` branch | Unchanged branch, plus normalising through `equalSplitOf`. Section 5.5. |
| `calculations.ts` `getItemTotal`, `getItemShares` | by mode | **Unchanged.** A B1 item is Custom, so the money is read from `amounts`, which is right. |
| `storage.ts` `parseItem` | by mode | **Unchanged** (B1 needs nothing from the parser). |
| `demoSessions.ts` `renameMembers` | `mode === 'equal'` | **Unchanged.** No demo session holds a bill (section 5.9). |
| `orderLines.ts` `linesFromEqualSplit` | builds a plain Equal item to call `getItemShares` | Unchanged. |
| guide scenes, `demoData.ts` | build plain Equal items | Unchanged. |

`grep -rnE "mode === 'equal'|mode !== 'equal'|mode === 'custom'|mode !== 'custom'" src api` (tests
excluded) must list only the rows marked unchanged above, plus the `draft.mode` checks in the form.

## 4. API contract

**None.** No route, method, request or response shape, validation rule or status code changes.
Auth (`getUserId`), ownership and participant checks, and `pool.sql` are untouched. The server
validates and settles the new items through code that is already deployed:

- `parseSessionInput` → `parseItem` → `parseBill` keeps the bill because it passes `billMatches`;
- `settlementPairs` (`api/payments/index.ts`, `api/claims.ts`, `api/invites.ts`) reads `amounts`
  through `getItemShares`.

## 5. Business logic

### 5.1 Money rules (BR-ES3 to BR-ES5, BR-ES2, BR-ES11)

All amounts are in whole centavos, through `splitEvenly` and `billAmounts`. Nothing new is rounded:
every line's parts add up to the line, so the shares add up to the item total with no correction
pass at the end.

- **Price (Subtotal):** `num(draft.price)`. It must be above 0 to add the item.
- **Each owner's share:** the owner's part of the base line, plus their part of each charge, minus
  their part of each discount they hold.
  - The base line is `splitEvenly(price, n)` over the owners sorted with `compareNames`, which is
    exactly today's Equal share. The leftover centavo goes to whoever is first alphabetically.
  - A charge splits the same way over every owner.
  - A discount splits the same way over its holders.
  - This is `billAmounts(equalBillLines(...), owners)`, with no new arithmetic.
- **Item total:** price − every priced discount + every priced charge (`sectionTotal` of each
  section). It must be above 0 to add the item. It is the staged Price, the One Payor amount,
  Multiple Payors' target and the Item Total on Breakdown, History and the PDF.
- **Floor:** no share below ₱0.00 (BR-CA6, BR-CA11). The floor applies to the final share, so a
  discount may also take the owner's part of a charge. A share of exactly ₱0.00 is allowed, and that
  owner stays in `amounts` at 0.
- **Zero values:** a row with no amount, 0 or a negative amount counts as unpriced. An unnamed
  unpriced row is dropped. A named one blocks Add Item (BR-CA27, BR-CA28).
- **Closed sessions:** read-only, as today (BR-ES28).

#### Worked examples (each checked against today's `billAmounts`; the shares add up to the total)

| Example | Owners | Price | Discounts | Charges | Shares | Total |
|---|---|---|---|---|---|---|
| ES-A | Ana Ben Cy Dan Eve Fay | 3,000.00 | PWD 300.00 (Ana) | Service 300.00 | Ana 250.00; others 550.00 | 3,000.00 |
| ES-A, discount only | same | 3,000.00 | PWD 300.00 (Ana) | none | Ana 200.00; others 500.00 | 2,700.00 |
| ES-A, charge 360.00 (AC-ES5.4) | same | 3,000.00 | PWD 300.00 (Ana) | 360.00 | Ana 260.00; others 560.00 | 3,060.00 |
| ES-B | Ana Ben Cy | 1,000.00 | Senior 100.00 (Cy) | 100.00 | Ana 366.68; Ben 366.66; Cy 266.66 | 1,000.00 |
| ES-C | Ana Ben Cy | 1,000.00 | Senior 100.01 (Ben, Cy) | 100.00 | Ana 366.68; Ben 316.65; Cy 316.66 | 999.99 |
| ES-D | Ana Ben | 600.00 | Voucher 300.00 (Ana) | none | Ana 0.00; Ben 300.00 | 300.00 |
| ES-D, voucher 350.00 | Ana Ben | 600.00 | 350.00 (Ana) | none | Ana −50.00: **blocked** | |
| ES-D, voucher 350.00 + charge | Ana Ben | 600.00 | 350.00 (Ana) | 100.00 | Ana 0.00; Ben 350.00 | 350.00 |
| ES-D, one owner | Ana | 600.00 | 600.00 (Ana) | none | Ana 0.00 | 0.00: disabled, no hint |
| Odd centavos (new) | Ana Ben Cy | 1,000.01 | 0.01 (Ben) | 0.02 | Ana 333.35; Ben 333.34; Cy 333.33 | 1,000.02 |

How the cells are worked out:

- **ES-B.** The price is 100,000 / 3 = 33,333 remainder 1, so Ana gets 333.34 and Ben and Cy get
  333.33. The charge is 10,000 / 3 = 3,333 remainder 1, so Ana gets 33.34 and Ben and Cy get 33.33.
  Cy then has 366.66 − 100.00 = 266.66.
- **ES-C.** The discount is 10,001 / 2 = 5,000 remainder 1, so Ben loses 50.01 and Cy 50.00.
- **Odd-centavo row.** The price is 100,001 / 3 = 33,333 remainder 2, so Ana and Ben get 333.34 and
  Cy 333.33. The charge is 2 / 3, so Ana and Ben get 0.01 and Cy 0. The discount takes 0.01 off Ben.

### 5.2 `src/lib/orderLines.ts`: the Equal draft

The draft doesn't change shape. Equal Split uses `draft.price`, `draft.owners` / `allSelected`, and
`draft.bill.discounts` / `draft.bill.charges`. `draft.bill.shared` is always `[]` in Equal mode. The
row operations (`addBillRow`, `setBillRow`, `removeBillRow`, `toggleRowEveryone`, `toggleRowMember`,
`unpickFromBill`, `rowMembers`) are reused as they are, so BR-ES12 (pickers, live "Everyone",
unticking an owner) needs no new code.

```ts
/**
 * The bill an Equal Split form stands for (BR-ES6, BR-ES29): the price as one unnamed shared line
 * over the owners sorted with compareNames, when there is a price and an owner, then every priced
 * discount with at least one holder, then every priced charge, each in the order typed.
 */
export function equalBillLines(price: number, owners: string[], bill: BillDraft): BillLine[]
```

- `adjustments = billFromDraft(owners, {}, { shared: [], discounts: bill.discounts, charges: bill.charges })`.
  With `lines` empty, every owner's one empty line is skipped, so only discounts and charges come
  back, with members sorted and names tidied by `normaliseOrderName`.
- `base = price > 0 && owners.length > 0 ? [{ kind: 'shared', members: [...owners].sort(compareNames), name: '', amount: price }] : []`.
- Returns `[...base, ...adjustments]`.

```ts
/** The item Add Item and Save Edits store from an Equal Split form (BR-ES6, BR-ES29, BR-ES30). */
export function itemFromEqualDraft(
  id: string, name: string, price: number, owners: string[], bill: BillDraft,
): PurchaseItem
```

- `lines = equalBillLines(price, owners, bill)`.
- When `lines` has no `discount` or `charge`, or `price <= 0`, or `owners` is empty, it returns
  `{ id, mode: 'equal', name, totalPrice: price, owners }`. This is today's stamp, byte for byte, in
  the same key order, with `owners` in the order given.
- Otherwise it returns `{ id, mode: 'custom', name, amounts: billAmounts(lines, owners), bill: lines }`.

```ts
/** What the Equal Split form shows while it is typed (BR-ES4, BR-ES5, BR-ES15 to BR-ES19). */
export type EqualDraftView = {
  /** owner -> final share; every owner is present, keys in compareNames order. */
  shares: Record<string, number>;
  /** The price. */
  subtotal: number;
  /** Every priced discount, whether or not anyone is ticked on it. */
  discounts: number;
  /** Every priced charge. */
  charges: number;
  /** subtotal - discounts + charges (BR-ES5). */
  total: number;
  /** True when a discount or charge is priced: "(₱X each)" goes, and Shares and the footer show. */
  adjusted: boolean;
  discountHint: string | null;
  chargeHint: string | null;
  floorHint: string | null;
};

export function readEqualDraft(price: number, owners: string[], bill: BillDraft): EqualDraftView
```

- `shares = billAmounts(equalBillLines(price, owners, bill), owners)`.
- `discounts = sectionTotal(bill.discounts)`, `charges = sectionTotal(bill.charges)`,
  `total = sumMoney([price, -discounts, charges])`, `adjusted = discounts > 0 || charges > 0`.
- `discountHint`: the same `splitHint` call `readBillDraft` makes for discounts, with `picked = owners`.
  The wording is "Add an amount for PWD or remove it" / "Choose who gets PWD" /
  "Choose who gets the unnamed discount".
- `chargeHint = chargeHintFor(bill.charges, false)`. Passing `false` means "Charges are split across
  the people with orders. Add an order first." can never show in Equal Split (BR-ES15). A priced
  charge with nobody ticked is already blocked, because Add Item needs an owner.
- `floorHint`: when `price > 0` and `firstBelowZero(shares)` names a member `m`, it is
  `` `${m}'s share would be ${formatSignedMoney(shares[m])}. Lower the discount.` `` (BR-ES19).
  Otherwise it is null. **Decision taken for the owner (D2):** there is no floor hint while the price
  is empty. Add Item is already disabled with no hint then (BR-ES3), and "Lower the discount" would
  point at the wrong box.
- `firstBelowZero(shares): string | undefined` is new and private. It holds the member-finding half
  of today's `floorHintFor`: the first member alphabetically whose `Math.round(share * 100) < 0`.
  `floorHintFor` keeps its Custom wording and calls `firstBelowZero`.

```ts
/**
 * What Edit loads for an Equal Split item, plain or with discounts and charges (BR-ES26); null for
 * any other item. Never null for a `mode: 'equal'` item.
 */
export function equalDraftFromItem(
  item: PurchaseItem, members: string[],
): { price: string; owners: string[]; bill: BillDraft } | null
```

- `equal = equalSplitOf(item)`; return null when that is null.
- `price = equal.price.toFixed(2)` and `owners = equal.owners`.
- `bill = item.mode === 'custom' ? { ...billDraftFromItem(item, members), shared: [] } : EMPTY_BILL_DRAFT`.
  `billDraftFromItem` already loads discounts and charges in stored order, and ticks "Everyone" on a
  discount whose holders are every owner who is still a member (AC-ES5.5). The base line it puts
  into `shared` is the price, so it is dropped here.

```ts
/** Equal Split to Custom Amounts (BR-ES20): equal shares as first lines, rows carried, Total Amount = the item total. */
export function customDraftFromEqual(
  price: number, picked: string[], bill: BillDraft,
): { lines: LinesDraft; totalAmount: string; bill: BillDraft }

/** Custom Amounts to Equal Split (BR-ES21): price = Subtotal, rows carried, orders and shared items dropped. */
export function equalDraftFromCustom(
  picked: string[], lines: LinesDraft, bill: BillDraft,
): { price: string; bill: BillDraft }
```

- `customDraftFromEqual`:
  - `lines = linesFromEqualSplit(price, picked)`, which is today's per-owner first lines, and `{}`
    with no price;
  - `total = readEqualDraft(price, picked, bill).total` and
    `totalAmount = total > 0 ? total.toFixed(2) : ''`;
  - `bill = { shared: [], discounts: bill.discounts, charges: bill.charges }`. The row objects are
    carried as they are, keys and ticks included, and "Everyone" stays "Everyone".
- `equalDraftFromCustom`:
  - `subtotal = readBillDraft(picked, lines, bill).subtotal`, which is the picked members' priced
    own orders plus every priced shared row;
  - `price = subtotal > 0 ? subtotal.toFixed(2) : ''`;
  - `bill = { shared: [], discounts: bill.discounts, charges: bill.charges }`.

**Round trip (BR-ES21a).** Going Equal → Custom → Equal with nothing typed in between gives back
the same price, the same owners and the same row objects:

- The first lines are `splitEvenly(price, n)` written with `toFixed(2)`, so `linesTotal` adds them
  back to `price` exactly. An owner whose share is ₱0.00 gets `''`, which doesn't change the sum.
- Custom Amounts' footer then shows Entered = own orders + (−discounts + charges) = the item total,
  which equals Total Amount, so there is no red (AC-ES7.1).

**Remove `billForOneDiscount`** (lines 258 to 271) and its `describe` block in `orderLines.test.ts`.
Nothing else uses it once `switchForDiscount` goes.

### 5.3 The form's rules (`PurchaseItemCard.tsx`)

- `equalView = useMemo(() => readEqualDraft(num(draft.price), selectedOwners, draft.bill), [draft.price, draft.bill, selectedOwners])`.
- **`itemTotal`**, what payors must cover: `draft.mode === 'equal' ? equalView.total : enteredTotal`.
  The One Payor amount comes from `getItemTotal(stamped item)`, which is the sum of `amounts` and so
  already the net. Multiple Payors must match `equalView.total` (AC-ES4.2 to AC-ES4.4).
- **`itemValid`**, Equal branch. All of these must hold: `num(draft.price) > 0`,
  `selectedOwners.length > 0`, `equalView.total > 0`, and `equalView.discountHint`,
  `equalView.chargeHint` and `equalView.floorHint` all null. The Custom branch is unchanged. Save
  Edits uses the same `canAddItem` (BR-ES15).
- **`stampFields`**: `draft.mode === 'equal' ? itemFromEqualDraft(id, name, num(draft.price), owners, draft.bill) : itemFromLines(...)`.
- **`draftFromItem`**:
  - It calls `equalDraftFromItem(item, members)` first.
  - When that isn't null, it builds today's Equal draft from it: `price`; `allSelected` only when the
    owners are every current member; `owners` as a tick map otherwise; plus `bill`.
  - Otherwise it runs today's Custom branch unchanged.
  - Order the branches so TypeScript sees `item.mode === 'custom'` in the Custom branch. For example,
    run the Custom branch only when `item.mode === 'custom' && equal === null`, then use `equal!`
    in the Equal branch, since `equalDraftFromItem` is never null for an Equal item.
- **Mode toggle** (`ModeToggle onChange`), replacing today's handler:

  ```ts
  setDraft((d) => {
    // Pressing the mode already on screen changes nothing (D4).
    if (mode === d.mode) return d;
    const picked = d.allSelected ? members : members.filter((m) => d.owners[m]);
    const keep = { ...EMPTY_DRAFT, mode, name: d.name, owners: d.owners, allSelected: d.allSelected };
    return mode === 'custom'
      ? { ...keep, ...customDraftFromEqual(num(d.price), picked, d.bill) }
      : { ...keep, ...equalDraftFromCustom(picked, d.lines, d.bill) };
  });
  dispatch({ type: 'clearValidation' });
  ```

  Neither direction asks for confirmation. `totalFollows` stays false, as today.
  **Decision taken for the owner (D4):** today, pressing the option that's already selected resets
  the fields (Equal loses its price, Custom its lines). With rows now carried, that reset would turn
  a mis-tap into lost typing, so the new handler leaves the draft alone.
- **Remove** the `switchForDiscount` handler, the `focusDiscount` ref, the effect that focuses
  `custom-discounts-1-name`, and the `billForOneDiscount` import.
- Unticking an owner, unticking "All Members", and a member leaving while the form is open already
  run `unpickFromBill` on `d.bill`, in either mode, so AC-ES8.1 to AC-ES8.4 need no new code.

### 5.4 Edit and "nothing changed" (BR-ES26, AC-ES5.3)

`savedBoot.baseline` is `stampFields(fieldsFromStaged(...))`, and Save Edits compares it with
`sameStaged`, which uses `JSON.stringify`. Stamping a loaded B1 item gives back the stored item:

- the owners are the ticked current members, the base members are sorted, the discount holders come
  from `rowMembers` and are sorted, the amounts are `toFixed(2)` text that `num` reads back, the
  names are already tidy, and the line order is the stored order;
- the keys are always in the same order.

So an untouched Save Edits writes nothing. That includes items made with the old hint, which have
the same shape and the same line order (shared, then discounts, then charges, from `billFromDraft`).

### 5.5 Removing a member (`calculations.ts`, BR-ES27)

`purgeMemberFromBill` already takes the member's part off every row without moving anyone else's
part, drops rows left at ₱0.00, and returns null for an item left at ₱0.00 (BR-CA40). Add one step
in `purgeMemberFromItem`'s bill branch:

```ts
if (item.bill) {
  const out = purgeMemberFromBill({ ...item, bill: item.bill }, member, amounts);
  return out && plainIfNoAdjustments(out);
}
```

```ts
/** An Equal Split item left with no discount or charge goes back to the plain shape (BR-ES30). */
function plainIfNoAdjustments(item: CustomAmountItem): PurchaseItem {
  const equal = equalSplitOf(item);
  return equal && equal.adjustments.length === 0
    ? { id: item.id, mode: 'equal', name: item.name, totalPrice: equal.price, owners: equal.owners }
    : item;
}
```

The plain item's `getItemShares` is `splitEvenly(price, n)` over the same sorted owners, which is
exactly what the base line alone gave, so no money moves.

| Case | Result |
|---|---|
| ES-F1: ES-A, remove Ben | The base line becomes 2,500.00 over five owners and the charge 250.00. Ana stays at 250.00 and Cy to Fay at 550.00. Total 2,450.00. Stays B1. |
| ES-F2: ES-A, remove Ana | The PWD row goes. Base 2,500.00 and charge 250.00 over Ben to Fay: 550.00 each. Total 2,750.00. Stays B1 (it still has the charge). |
| ES-F3: ES-D (voucher 300.00), remove Ana | The voucher row goes at 0. Only the base line is left: 300.00 for Ben. Becomes `{ mode: 'equal', totalPrice: 300, owners: ['Ben'] }`. |
| ES-F4: ES-D, remove Ben | `amounts` becomes `{ Ana: 0 }`, so the item is removed (null). |
| Odd: ES-B, remove Ana | The base line becomes 666.66 over Ben and Cy and the charge 66.66. Ben stays at 366.66 and Cy at 266.66. |

Staged items go through the same function (`purgeMemberFromStaged`). Multiple Payors contributions
aren't rescaled, as today.

### 5.6 Late member (`includeMember.ts`, BR-ES25)

Add one private helper and use it in both exported functions:

```ts
/**
 * The item with `name` added as an owner, or null when it can't take them: it isn't Equal Split,
 * they're already an owner, or a discount would take someone below ₱0.00 (BR-ES25).
 */
function withOwner(item: PurchaseItem, name: string): PurchaseItem | null
```

- When `equalSplitOf(item)` is null, or one of its owners `compareNames`-equals `name`, it returns null.
- For a plain Equal item it returns `{ ...item, owners: [...item.owners, name] }`, today's result
  unchanged.
- For a B1 item:
  - `owners = [...equal.owners, name].sort(compareNames)`;
  - `bill = [{ kind: 'shared', members: owners, name: '', amount: equal.price }, ...equal.adjustments]`;
  - `amounts = billAmounts(bill, owners)`;
  - if any amount has `Math.round(a * 100) < 0` it returns null;
  - otherwise it returns `{ id: item.id, mode: 'custom', name: item.name, amounts, bill }`.
- The price and every charge stay the same and are split again over n + 1. Every discount keeps the
  holders it had, even one that covered every owner. The item total doesn't change and payors aren't
  touched.
- `includableGroups` keeps a row when it isn't `skip` and `withOwner(row.item, name) !== null`.
  `price: row.total` is the net (AC-ES10.1).
- `includeMember` maps each ticked item to `withOwner(item, name) ?? item` and sets `changed` only
  when the helper returned an item.
- Update both doc comments: Equal Split items with discounts or charges are offered too.
  `IncludeMemberDialog.tsx` doesn't change: "Each keeps its price and is split again" is still true.

| Case | Result |
|---|---|
| ES-E: ES-A + Gus | The base line is 300,000 / 7 = 42,857 remainder 1, so Ana gets 428.58 and the rest 428.57. The charge is 30,000 / 7 = 4,285 remainder 5, so Ana to Eve get 42.86 and Fay and Gus 42.85. Shares: Ana 171.44; Ben to Eve 471.43; Fay and Gus 471.42. Total 3,000.00. |
| ES-D (voucher 300.00) + Cy | 600.00 / 3 = 200.00 each, so Ana would be 200.00 − 300.00 = −100.00. **Not offered** and skipped. |

### 5.7 Display (`bill.ts`, BR-ES22 to BR-ES24)

- `ReceiptRow` gains `base?: true`, meaning "the price line of an Equal Split item". It is set only
  on that row and is absent on every other row, so existing `toEqual` tests are unaffected.
- `receiptRows(item)`, bill branch:
  - `equal = equalSplitOf(item)`;
  - when `equal` has no adjustments it returns `null`;
  - otherwise it maps the lines as today, adding `base: true` to index 0 when `equal` isn't null.
  - **Decision taken for the owner (D3):** a bill holding only the base line (what an older build's
    member removal can leave, or a Custom item typed as one unnamed shared item on Everyone) draws no
    sub-rows and gets owner-name pills, so it reads exactly like a plain Equal item. That matches how
    the new build stores such an item.
- `receiptRowLabel(row)`: when `row.base` is set it returns `{ text: 'Subtotal', fallback: true }`,
  before any other rule. "Subtotal" therefore takes the muted italic fallback style on Breakdown and
  History (`styles.noName`), and the PDF prints it as it prints every label. BreakdownTable,
  History and TransactionTable need no file change.
- The item row is unchanged: the item total, each owner's share, and "—" at ₱0.00 (AC-ES6.5). The
  group Total adds item rows only (AC-ES6.6), as today.
- The base line's sub-row shows the price in Item Total and each owner's part of it in their
  column, because `parts` comes from `billLineParts`.

### 5.8 Older builds and mixed environments (BR-ES31, BR-ES32)

These are guaranteed by code that doesn't change. Section 8 pins each one with a unit test:

| An environment still on `2cd8cac` (or a rollback) | What it does with a B1 item |
|---|---|
| Shows it | It's a Custom bill item: the right total and shares, with "Shared item" / "PWD" / "Service charge" sub-rows. |
| Checks a payment or claim | `settlementPairs` reads `amounts`, the same figures the new build uses. |
| Saves the session without touching it | `parseBill` keeps the bill, so the item is still Equal-shaped. |
| Opens Edit (in Custom Amounts) and saves unchanged | `linesFromItem` + `billDraftFromItem` + `itemFromLines` give back the same item, still Equal-shaped. |
| Removes a member | `purgeMemberFromBill` keeps the others' money. The item stays Equal-shaped, or is left base-only (read as plain Equal, D3). |

### 5.9 Demo and practice data

**Decision taken for the owner (D6): no change.**

- `expensesScenes.ts`: X2 is a plain Equal item. X3's and X4's dinner has own orders, so
  `equalSplitOf` is null and it stays Custom Amounts. A test pins this (section 8).
- `collectionScenes.ts`, `demoData.ts` and `demoSessions.ts` build plain Equal items only.
- `demoSessions.renameMembers` doesn't rename `bill` members. That gap doesn't bite, because no
  seeded session holds a bill, and this change adds none. Testers make Equal Split items with
  adjustments by hand.

## 6. UI

### 6.1 `BillSectionRows.tsx` (new): one section's rows, shared by both modes

- Move `SECTIONS` from `CustomAmountFields.tsx` into this file **unchanged**, exported as
  `BILL_SECTIONS` with an exported `BillSectionMeta` type.
- Export `billSectionLabelId(idPrefix, section)`, which returns `` `${idPrefix}-${section}-label` ``.
- Export `BillSectionRows` with these props:
  - `idPrefix: 'custom' | 'equal'`;
  - `meta: BillSectionMeta`;
  - `rows: BillDraft[BillSection]`;
  - `picked: string[]`;
  - `hint: string | null`;
  - `onRowChange`, `onRemoveRow`, `onToggleRowEveryone`, `onToggleRowMember`, with the signatures
    `CustomAmountFields` uses today.
- It renders exactly what the inside of today's section `div` renders (lines 349 to 412): the
  heading `span` with `id={billSectionLabelId(...)}`, the helper, each row (name box, amount box, ×,
  and the picker for shared and discount rows), and the hint.
  - The name box id is `` `${idPrefix}-${section}-${n}-name` ``.
  - Every aria-label, clear label, placeholder and `maxLength` is unchanged.
- It has no `data-tour`. It imports `styles from './CustomAmountFields.module.css'`, with a comment
  saying why: both modes' rows must look the same and keep the same 640px rules. There is a
  precedent: `DevSessionsBar.tsx` imports `DevToolsLauncher.module.css`.

### 6.2 `CustomAmountFields.tsx`: same screen, drawn through `BillSectionRows`

- The `.map` over `BILL_SECTIONS` keeps its wrapper element exactly as it is:
  `<div className={styles.billSection} role="group" aria-labelledby={labelId} key={section} data-tour={`bill-${section}`}>`.
  Only `labelId` comes from `billSectionLabelId('custom', section)`.
- The wrapper's children become one `<BillSectionRows idPrefix="custom" ... />`.
- `sectionHint`, the "+ Add" row, the floor hint and the footer (with `data-tour="custom-figures"`)
  stay in this file untouched.
- Its rendered HTML must be byte-identical to today's: `CustomAmountFields.test.ts` passes unchanged.

### 6.3 Equal Split's form, top to bottom (`ItemModeFields.tsx`, `EqualSplitFields.tsx`, `EqualAdjustmentFields.tsx`)

1. **Item Name and the price box** (`ItemModeFields.tsx`). The layout is unchanged: side by side
   on desktop, stacked on phones.
   - While `hasBillRows(draft.bill)` (any discount or charge row, priced or not), the label reads
     `Subtotal (₱)` and the clear label `Clear subtotal`.
   - Otherwise they read `Total Price (₱)` and `Clear total price`, as today (BR-ES16, AC-ES3.4).
   - The `id="item-price"` doesn't change.
2. **Owners** (`EqualSplitFields.tsx`).
   - Remove the hint paragraph and its `Button` (and the `Button` import), and the
     `onSwitchForDiscount` prop.
   - Add the prop `adjusted: boolean`. `(₱X each)` shows only while `!adjusted` (BR-ES17,
     AC-ES3.1, AC-ES3.2).
   - The root `<div className={styles.wrap} data-tour="equal-owners">` keeps the label and the grid,
     and nothing else.
   - In `EqualSplitFields.module.css`, delete `.hint > .hintLink` and its 640px block. Keep `.hint`,
     which "Add group members first." uses.
3. to 7. **`EqualAdjustmentFields`**. `ItemModeFields` renders it right after `<EqualSplitFields>`,
   in Equal mode and only while `members.length > 0`:
   `<EqualAdjustmentFields picked={derived.picked} bill={draft.bill} view={derived.equal} on…={handlers.…} />`.
   - It returns a **fragment**, so each part is a direct child of `ItemModeFields`' `.wrap` (a
     column with a 14px gap), and it adds nothing to the page when it has nothing to show.
   - It sits **outside** the `equal-owners` wrapper. In order:
     3. **Discounts, then Charges**, each only while it has rows. Each is
        `<div className={customStyles.billSection} role="group" aria-labelledby={billSectionLabelId('equal', section)} key={section}>`,
        with **no `data-tour`**, wrapping `<BillSectionRows idPrefix="equal" …/>`.
        - Which sections: `BILL_SECTIONS.filter((s) => s.section !== 'shared')`.
        - Hints: `view.discountHint` and `view.chargeHint`.
        - The headings, helpers ("Comes off the share of the people ticked.", "Split equally across
          everyone in this item."), placeholders and accessible names are the Custom ones
          (AC-ES1.3, AC-ES2.1, AC-ES12.5).
     4. **"+ Add discount" and "+ Add charge"**, while `picked.length > 0`:
        `<div className={customStyles.addRow}>` with two `Button variant="ghost" size="sm"` calling
        `onAddBillRow('discounts')` and `onAddBillRow('charges')`. There's no "+ Add shared item".
        With no rows yet, this row sits right under the owners grid, where the hint was (AC-ES1.2).
     5. **Shares**, while `view.adjusted && picked.length > 0` (BR-ES17):
        - a heading `<span id="equal-shares-label" className={customStyles.sectionLabel}>Shares</span>`;
        - `<ul className={styles.shareList} aria-labelledby="equal-shares-label">`, with one `li`
          per `picked` member in order. Each `li` holds `<span aria-hidden="true">{m} </span>` and
          then `<span className={value class}><span className="visually-hidden">{m}'s share </span>{formatSignedMoney(view.shares[m])}</span>`.
          A screen reader reads "Ana's share ₱250.00".
        - A negative share adds `styles.negative` (the warning colour).
     6. **The floor hint**, while `view.floorHint`: `<p className={customStyles.lineHint}>`.
     7. **The footer**, while `view.adjusted`: `<div className={customStyles.totals}>` with **no
        `data-tour`**, holding:
        - `figure` lines "Subtotal" `formatMoney(view.subtotal)`;
        - "Discounts" `formatSignedMoney(-view.discounts)`, only when above 0;
        - "Charges" `formatMoney(view.charges)`, only when above 0;
        - then `<div className={customStyles.footer}><span>Total</span><span className={sum, plus held while view.floorHint}>{formatSignedMoney(view.total)}</span></div>`
          (BR-ES18, AC-ES3.3, AC-ES3.5).

`EqualAdjustmentFields.module.css` (new) holds only the Shares list. These are base styles for an
element that is new on both widths:

```css
.shares { display: flex; flex-direction: column; gap: 5px; }
/* One entry per owner, wrapping onto as many lines as the names need (BR-ES17). */
.shareList { display: flex; flex-wrap: wrap; gap: 4px 14px; margin: 0; padding: 0; list-style: none; font-size: 12px; color: var(--text2); }
.share { min-width: 0; overflow-wrap: anywhere; }
.shareValue { font-family: var(--mono); color: var(--text); }
.shareValue.negative { color: var(--warn-text); }
```

**Phone (≤ 640px).** No new phone rule is needed. Every control in parts 3 and 4 uses
`CustomAmountFields.module.css` classes whose touch rules already sit inside that file's
`@media (max-width: 640px)` block:

- `.line` becomes the 92px amount and 44px × grid;
- `.line input` and `.line > button` are 44px;
- `.rowPicker label` is 44px;
- `.addRow > button` is 44px, outlined;
- `.billSection` loses its max-width.

The "+ Add" row wraps (`flex-wrap`), and so do the Shares list and the picker pills. At 320px nothing
scrolls sideways (AC-ES12.1, AC-ES12.2). The only phone rule this change touches is the deleted
`.hint > .hintLink` rule, which goes along with the hint.

**Desktop.**
- With no discount or charge row, Equal Split looks as today, except that the "+ Add" row (14px
  under the grid) replaces the hint line (AC-ES12.3).
- The sections are capped at 520px (`.billSection`), as in Custom Amounts.
- Nothing outside Equal Split's fields changes.

### 6.4 Staged list (`ItemStagingList.tsx`, BR-ES23, AC-ES6.1)

- Price: `getItemTotal(item)`, unchanged, which is the net.
- Pills: compute `equal = equalSplitOf(item)`.
  - When `equal` isn't null, show one plain pill per owner (names only, `owners` as today), then
    `rows?.slice(1)` as `linePill`s, with `receiptPillText(row, owners.length)` and key
    `` `${item.id}:${i + 1}` ``. ES-A gives "Ana" … "Fay", "PWD −₱300.00 · Ana" and
    "Service charge ₱300.00 · split 6 ways". There's no pill for the price.
  - Otherwise, when `rows` isn't null, show today's receipt pills.
  - Otherwise show today's amounts pills. This last branch now only ever sees Custom items, so the
    `item.mode === 'custom' ? … : owner` ternary collapses to the Custom text.

### 6.5 Breakdown, History and the SOA PDF

No file change; section 5.7 covers it. For ES-A:

- the item row reads ₱3,000.00, with Ana ₱250.00 and the others ₱550.00;
- then the sub-rows, in this order:
  - "Subtotal" (muted italic on screen): ₱3,000.00 in Item Total and ₱500.00 in each owner's column;
  - "PWD": −₱300.00 in Item Total and in Ana's column;
  - "Service charge": ₱300.00 in Item Total and ₱50.00 in each owner's column.

History has no Edit and no ×, as today. The PDF prints the minus inside Ana's column. The existing
`fitted` sizing covers that.

## 7. Onboarding tour and guide impact

**No step, scene or copy changes, and no `data-tour` attribute is added, moved, renamed or
duplicated** (BR-ES10).

- `equal-owners` stays on `EqualSplitFields`' root `div`. That div now holds only the label and the
  owners grid: the "+ Add" row, the sections, Shares and the footer are siblings after it.
  - In the X2 scene the three owners are ticked, so today's spotlight includes the hint line.
  - After this change it is the label and the grid, one line shorter and never larger.
  - **Decision taken for the owner (D1):** AC-ES12.4's "the same size as today" is read as "doesn't
    grow". The alternative, putting the "+ Add" row inside the wrapper to keep the old height,
    contradicts section 7 of the requirements ("the owners grid … still alone inside").
- `bill-shared`, `bill-discounts` and `bill-charges` stay declared once, as
  ``data-tour={`bill-${section}`}`` on Custom Amounts' section wrapper in `CustomAmountFields.tsx`.
  The text is unchanged, the element is the same and the file is the same. `BillSectionRows` and
  `EqualAdjustmentFields` declare no `data-tour`, so the Equal instances never carry these targets.
- `custom-figures` stays on Custom Amounts' `.totals` only. Equal's footer has none.
- X3's and X4's dinner has own orders, so it isn't B1. It stays in Custom Amounts and every X3
  target is mounted as today.
- The hard rule holds: each step still targets an element on the screen the reader is on.
- `steps.test.ts`, `targets.test.ts` and `guides/guides.test.ts` must pass with their existing
  tests **unchanged**. The only addition is one new assertion in `guides.test.ts`, that the X3 and
  X4 dinner isn't Equal-shaped. The other new guide-safety checks are in
  `EqualAdjustmentFields.test.ts` (section 8).

## 8. Test plan

Static Vitest tests only (no jsdom or testing-library). Write the lib tests first: they fail until
the matching function exists. Put the fixtures in `src/lib/billExamples.ts` (tests only):

- `equalExampleA({ charge = true })` builds ES-A as a stored B1 item;
- `equalExampleB()` builds ES-B;
- `equalExampleD(voucher)` builds ES-D with a 300.00 voucher;
- `oldHintItem()` builds a stored item as `billForOneDiscount` + `itemFromLines` made it: Ana, Ben
  and Cy, ₱1,000.00, Senior ₱100.00 for Cy.

Each fixture is built with `billAmounts`, never typed by hand.

### 8.1 New and changed unit tests

| File | Tests |
|---|---|
| `src/lib/bill.test.ts` | `equalSplitOf`. **Positive:** a plain Equal item; ES-A; ES-B; a base-only bill; `oldHintItem()`. **Negative:** a named base line; an `order` line anywhere; a second `shared` line; a shared line that isn't first; base members missing an `amounts` key; base members with an extra member; duplicate base members; `lines` or amounts-only items; a member called `constructor`. `receiptRows(ES-A)`: three rows, `base: true` on row 0 only, parts as in 6.5. Base-only bill: null. `receiptRowLabel` on the base row: `{ text: 'Subtotal', fallback: true }`. Existing "Shared item" tests pass unchanged. |
| `src/lib/orderLines.test.ts` | `itemFromEqualDraft`: every row of the 5.1 table (shares, total, `billMatches(bill, amounts)` true, key order). No priced adjustment gives exactly today's plain item (AC-ES11.1, AC-ES1.7). Unnamed unpriced rows are dropped. Discount members are sorted. `readEqualDraft`: shares and figures for every 5.1 row; `adjusted`; discount hints (AC-ES1.5, AC-ES1.6); `chargeHint` "Add an amount for VAT or remove it" and **never** the "Add an order first." text, even with no owners (AC-ES2.4); floor hint wording for ES-D 350 (AC-ES1.9); none at 300, none at 350 + charge (AC-ES2.5), none with an empty price (D2). `equalDraftFromItem`: ES-A (AC-ES5.1); "Everyone" on a discount over every owner (AC-ES5.5); a plain item gives `EMPTY_BILL_DRAFT`; a Custom item with orders gives null. **Round trips:** for ES-A, ES-B, ES-C, ES-D, `oldHintItem()` and a ₱0.00 owner, stamping the loaded draft deep-equals the stored item and `JSON.stringify` matches (AC-ES5.3, AC-ES11.6). Removing every row gives a plain item (AC-ES5.6). Charge 360 (AC-ES5.4). `customDraftFromEqual` for ES-B gives first lines 333.34 / 333.33 / 333.33, Total Amount `'1000.00'`, rows carried, and `readBillDraft(...).entered === 1000` with shares equal to `readEqualDraft`'s (AC-ES7.1). `equalDraftFromCustom` of that gives `'1000.00'` and the same row objects (AC-ES7.2, BR-ES21a). Custom Example A + a 100.00 charge gives `'1760.00'`, the charge kept, shares 930.00 each (AC-ES7.3). A discount holder stays ticked (AC-ES7.4). No price gives `lines = {}` and Total Amount `''` (AC-ES7.5). `unpickFromBill` on an Equal draft leaves the PWD row with nobody, and the hint "Choose who gets PWD" (AC-ES8.1, AC-ES8.3). **Delete** the `billForOneDiscount` block. |
| `src/lib/calculations.test.ts` | ES-F1 to ES-F4 and the odd-centavo purge from 5.5 (AC-ES9.1 to AC-ES9.4). F3 is a plain item with these exact keys. Summary for ES-A discount-only with One Payor Ben: Ana owes Ben 200.00, Cy to Fay 500.00 each (AC-ES4.1). The same record with a Custom item of the same `amounts` gives an identical raw matrix. `groupRecordsForBreakdown` `grandTotal` equals the sum of item totals (AC-ES6.6). |
| `src/lib/includeMember.test.ts` | ES-A is offered at 3,000.00 (AC-ES10.1). Including Gus gives ES-E's shares, the same total, PWD still only on Ana, and the payors untouched (AC-ES10.2). ES-D + Cy isn't offered and `includeMember` skips it (AC-ES10.3). A discount that had covered every owner keeps its holders. Plain Equal results are unchanged (the existing tests pass). |
| `src/lib/staging.test.ts` | `contributionsMatch` against `readEqualDraft(...).total`: 1,350 + 1,350 against 2,700 is true (AC-ES4.2); 3,000 against 2,700 is false (AC-ES4.3); after adding a 300 charge, the 2,700 contributions against 3,000 is false (AC-ES4.4). `purgeMemberFromStaged` normalises ES-F3. `stagedFromSaved` single payor amount equals the net. |
| `src/lib/storage.test.ts` / `sessionValidation.test.ts` | **Older-build rows (5.8), AC-ES11.2 to AC-ES11.5:** `parseSession` (the server's parser) keeps ES-A identical and `equalSplitOf` still reads it; `getItemShares` / `getItemTotal` give the right money; `itemFromLines(id, name, picked, linesFromItem(item, members), billDraftFromItem(item, members))` (today's Custom Edit + save) deep-equals ES-A; `purgeMemberFromBill`'s output for ES-A − Ben still passes `equalSplitOf`. A base-only bill parses and reads as Equal. |
| `src/lib/collection.test.ts` | `settlementPairs` for a session with ES-A equals the pairs for the same session with a Custom item of the same `amounts` (the server agrees). |
| `src/components/home/EqualAdjustmentFields.test.ts` (new) | Render `ItemModeFields` in Equal mode with `renderToStaticMarkup`. **Nobody ticked:** no "+ Add discount" or "+ Add charge", and no "Need a discount" (AC-ES1.1). **One ticked:** both buttons, no "+ Add shared item", both after the end of the `equal-owners` element (AC-ES1.2). **Discount row:** "Discounts", the helper, "Discount 1 name", "Discount 1 amount", "Remove discount" / "Remove discount PWD", "Who gets PWD", "Everyone" + pills in order with none ticked (AC-ES1.3, AC-ES1.10, AC-ES12.5). **Charge row:** helper, no picker, after Discounts (AC-ES2.1). **Unpriced rows only:** `(₱X each)` shows, no Shares, no footer (AC-ES3.1), label "Subtotal (₱)" and "Clear subtotal" (AC-ES3.4). **ES-A:** no "(", "Ana's share" hidden text, entries in name order (AC-ES3.2), footer lines (AC-ES3.3). **ES-D 350:** the negative class and `held` on Total (AC-ES3.5). **Guide safety:** the markup has `data-tour` only for `item-name` and `equal-owners`, and none of `bill-` or `custom-figures` (AC-ES12.4). |
| `src/components/home/ItemStagingList.test.ts` (new) | `renderToStaticMarkup` of ES-A staged: Price ₱3,000.00 and the pill texts in order from AC-ES6.1. A plain Equal item shows names only. A Custom bill item shows the same pills as today. |
| `src/components/home/EqualSplitFields.test.ts` | Replace both hint suites. The hint is absent with 0, 1 and 2 picked. "Add group members first." with none. `(₱X each)` shows with `adjusted: false` and a price, and not with `adjusted: true`. The markup holds no `<button` other than the grid's. |
| `src/components/shared/ClearableInput.test.ts` | Drop `switchForDiscount` from `handlers`. Add `equal: readEqualDraft(0, [], EMPTY_BILL_DRAFT)` to `derived`. The assertions don't change. |
| `src/components/home/moneyBoxes.test.ts` | The "Equal Split Total Price" case gives the draft `bill: EMPTY_BILL_DRAFT` and `derived.equal`. Add a case: `BillSectionRows` for an Equal discount and charge clips both amount boxes to two decimals. |
| `src/pdf/TransactionTable.test.ts` | ES-A prints the sub-rows "Subtotal", "PWD" and "Service charge", with "−300.00" in Ana's column (AC-ES6.4). |
| `src/components/onboarding/guides/guides.test.ts` | Add only: `equalSplitOf` is null for X3's and X4's dinner. Existing tests unchanged. |
| `steps.test.ts`, `targets.test.ts`, `CustomAmountFields.test.ts` | **Unchanged**, and they must pass. |

### 8.2 Checks for the ui-ux-tester (`npm run dev:full`, port 3000)

| AC | Check |
|---|---|
| AC-ES1.4, 2.2, 2.3, 1.8 | Fill ES-A, ES-B and ES-C on screen: the Shares and footer read as the tables. |
| AC-ES1.5, 1.6, 1.9, 2.4, 2.5 | Add Item is disabled or enabled as stated, and the hint wording matches. |
| AC-ES4.1 to 4.4 | Staged Price, Summary, "Contributed ₱X of ₱Y" red or not. |
| AC-ES5.1, 5.2, 5.4 | Edit from the staged list, and Breakdown → Edit item, open Equal Split filled in. Change the charge and save: the card keeps its place. |
| AC-ES6.2, 6.3, 6.5 | Breakdown, History (finish a test session) and ES-D's "—". |
| AC-ES6.4 | Export the SOA: sub-rows, a minus inside the column, nothing clipped, 17 members included. |
| AC-ES7.1 to 7.5 | Switch both ways, as stated. No confirmation. |
| AC-ES8.1 to 8.4 | Untick the holder, tick and untick "All Members", remove a member from another tab. |
| AC-ES9.1 to 9.4, 10.1 to 10.3 | Remove a member and add one late, as in the ES-E and ES-F examples. |
| AC-ES11.2 to 11.5 | **Two environments, one session:** save ES-A on local or sit (the new build), then open the same session on qat or uat (`2cd8cac`). Check it shows right; save untouched; Edit (Custom) and save; remove a member. After each, reload on the new build: the money is unchanged and the item opens in Equal Split. Use a throwaway session and delete it afterwards: Neon `main` holds real data. |
| AC-ES11.6 | An item made earlier with the old hint (make one on qat or uat) reopens in Equal Split with "Subtotal" as its first sub-row. |
| AC-ES12.1 to 12.3 | 320px, 375px and desktop: no sideways scroll, every control 44px or more on phones, desktop unchanged apart from the "+ Add" row. |
| AC-ES12.4 | Run the Expenses guide end to end: every step shows, and X2's spotlight is no larger than before. |

### 8.3 Done means

`npm run lint`, `npx tsc -b`, `npm test` and `npm run build` all pass, with their real output
reported, and the ui-ux-tester's checks pass.

## 9. Documentation impact

The documentation-engineer does this **only when the owner asks for a documentation update**:

- the user guide for Expenses: discounts and charges in Equal Split, the "Subtotal (₱)" label,
  Shares, the footer, the removed hint, and mode switching carrying rows;
- the developer docs and data-model notes: the B1 shape, the `equalSplitOf` rule, and "never test
  `mode === 'equal'` alone";
- the decision record: an amendment to the PR #141 storage decision (architect brief section 6, owner
  question 4);
- the tech-lead's Technical Specifications entry for this spec.

`docs/mobile-breakpoints.md` doesn't change, because there are no new phone rules. There's no
What's new entry (OQ-ES9).

## 10. Tasks (for the fullstack-developer, in order)

1. **Fixtures and the shape helper.** Add the `billExamples.ts` fixtures, then write the
   `bill.test.ts` tests for `equalSplitOf`, `receiptRows` and `receiptRowLabel` (they fail). Then
   implement `BillAdjustment`, `EqualSplitView`, `equalSplitOf`, `ReceiptRow.base`, and the
   `receiptRows` and `receiptRowLabel` changes. Add the comment on `CustomAmountItem.bill` in
   `src/types/index.ts`. Check: `bill.test.ts` passes.
2. **Equal draft logic.** Write the `orderLines.test.ts` tests from 8.1, then implement
   `equalBillLines`, `itemFromEqualDraft`, `readEqualDraft` (with `firstBelowZero`),
   `equalDraftFromItem`, `customDraftFromEqual` and `equalDraftFromCustom`. Remove
   `billForOneDiscount` and its tests. Check: `orderLines.test.ts` passes.
3. **Member removal.** Add the `calculations.test.ts` and `staging.test.ts` cases, then
   `plainIfNoAdjustments` in `purgeMemberFromItem`. Check: they pass.
4. **Late member.** Add the `includeMember.test.ts` cases, then `withOwner` and the two functions.
   Check: they pass.
5. **Compatibility.** Add the older-build tests to `storage.test.ts` / `sessionValidation.test.ts`
   and `collection.test.ts`. No production code should change in this step. If a test fails, stop
   and report it.
6. **Extract `BillSectionRows`.** Move `SECTIONS`, add `billSectionLabelId`, and switch
   `CustomAmountFields` over, keeping the section wrapper and its `data-tour` text exactly as they
   are. Check: `CustomAmountFields.test.ts`, `targets.test.ts` and `guides.test.ts` pass unchanged.
7. **`EqualAdjustmentFields.tsx` and `.module.css`**, as in 6.3.
8. **`EqualSplitFields`.** Remove the hint and its CSS, and add `adjusted`. Rewrite
   `EqualSplitFields.test.ts`.
9. **`ItemModeFields`.** Update the types (`ItemDraft` comments, handlers without
   `switchForDiscount`, `derived.equal`), the price label, and render `EqualAdjustmentFields`. Update
   `ClearableInput.test.ts` and `moneyBoxes.test.ts`.
10. **`PurchaseItemCard`.** Add `equalView`, then update `itemTotal`, `itemValid`, `stampFields`,
    `draftFromItem` and the mode toggle. Remove `switchForDiscount`, `focusDiscount`, its effect and
    the import.
11. **`ItemStagingList`** pills, plus `ItemStagingList.test.ts`.
12. **The other new tests:** `EqualAdjustmentFields.test.ts`, the `TransactionTable.test.ts` case,
    and the `guides.test.ts` assertion.
13. **Grep check:** the mode-check grep in 3.2 lists only the expected places; `billForOneDiscount`,
    `switchForDiscount`, `focusDiscount`, `hintLink` (in `EqualSplitFields*`) and "Need a discount"
    appear nowhere.
14. **Run** `npm run lint`, `npx tsc -b`, `npm test` and `npm run build`. Report the real results,
    the branch and the local URL (`npm run dev:full`, http://localhost:3000) for the owner's check.

## 11. Risks and effort

| Risk | Guard |
|---|---|
| **Mixed builds.** Merging to `main` auto-promotes to sit, while qat and uat stay on `2cd8cac`, all on Neon `main`. | B1 has no new field and needs no parser change, so every build shows, checks and saves the right money (5.8). Each older-build row is a unit test (step 5), and the tester checks across two environments on one session. Rollback is safe: the item is a valid PR #141 item. |
| **A stamped bill fails `billMatches` and the server silently stores `amounts` alone**, keeping the money but losing the sub-rows and the Equal mode. | Stamp → `parseSession` round trips for every example, odd centavos and a ₱0.00 owner. `billMatches` is asserted on every stamp test. |
| **A `mode === 'equal'` check that misses B1 items.** | The call-site table in 3.2, the grep in task 13, and the reviewer's check. |
| **Items change mode on Edit.** Old-hint items, and any Custom item typed as one unnamed shared item on Everyone plus discounts or charges with no own orders, now reopen in Equal Split. | Accepted in BR-ES7 and OQ-ES10, with no count query. Their money and rows don't change, and switching back carries the rows. **Decision taken for the owner (D5):** there is no guard against a Custom entry landing in this shape. It is the same shape, so it reads the same way. |
| **A first sub-row label changes** from "Shared item" to "Subtotal" for those items, on every reader. | Accepted (OQ-ES1). |
| **Save Edits writes an untouched item** because key or line order drifts. | Deterministic stamping (5.2, 5.4), plus round-trip tests on `JSON.stringify`. |
| **The phone form gets long.** | The sections show only while they have rows. The 44px rules are reused, and the tester checks at 320 and 375px. |
| **The X2 spotlight changes size.** | It only gets shorter, by the removed hint line (D1). The guide tests pass unchanged. |
| **Extracting `BillSectionRows` changes Custom Amounts.** | Same CSS module, same markup. `CustomAmountFields.test.ts` passes unchanged, and the extraction is its own step (task 6). |

**Size: medium.** The data layer is small, because PR #141 already holds and checks the money. Most
of the work is the form and the tests. **Risk: low for money, medium for the screen.**

## 12. Decisions for the user

The owner's decisions (Option B with B1, OQ-ES1 to OQ-ES10) are final. No question blocks the
build. These are the gaps the inputs left, each **decided for the owner** with the reason given in
the section cited:

- **D1. The X2 spotlight** (section 7). The "+ Add" row sits outside `equal-owners`, so the
  spotlight is the label and the grid: one hint line shorter than today, never larger. AC-ES12.4's
  "same size" is read as "doesn't grow".
- **D2. No floor hint while the price is empty** (5.2). Add Item is already disabled with no hint,
  and "Lower the discount" would point at the wrong box.
- **D3. A bill holding only the base line draws no sub-rows and shows owner-name pills**, like a
  plain Equal item (5.7). This applies to what an older build's member removal can leave, and to a
  Custom item typed as one unnamed shared item on Everyone.
- **D4. Pressing the mode button that's already selected changes nothing** (5.3). Today it clears
  the price or the lines, which would now throw away carried rows on a mis-tap.
- **D5. No guard against new Custom entries landing in the Equal Split shape** (section 11). The
  same shape reads the same way, as BR-ES7 accepts for old-hint items.
- **D6. No demo or practice data change** (5.9). Testers make these items by hand. The existing
  `renameMembers` bill gap stays harmless, because no seeded session holds a bill.
