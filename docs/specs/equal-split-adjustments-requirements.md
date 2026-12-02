# Requirements: discounts and charges in Equal Split

Status: **final** (2026-12-02). The owner accepted every recommendation in OQ-ES1 to OQ-ES10
(section 10); there are no open questions. Ready for the tech-lead's spec.

Sources: the owner's intake decisions (listed as settled in section 4), the system-architect's
brief `docs/specs/equal-split-adjustments-architecture.md` (Option B, recognised by shape: B1),
the Custom Amounts requirements `docs/specs/custom-split-adjustments-requirements.md` (the BR-CA
rules) as amended by `bill-ux-polish.md` and `bill-ux-polish-2.md`, and the code on `main` at
`2cd8cac` (PR #194), read on 2026-12-02. Statements about "today" come from reading the code, not
from the running app.

IDs carry an `ES` prefix (`US-ES`, `AC-ES`, `BR-ES`, `OQ-ES`). Where a BR-CA rule holds unchanged
it is cited, not restated. "Shared order" in the BR-CA text is called "shared item" on screen
since PR #157/#161; this document uses the on-screen words.

The members in the examples (Ana, Ben, Cy, Dan, Eve, Fay, Gus) are made up. Their alphabetical
order matters, because it decides who pays a leftover centavo.

Rules marked **(owner-confirmed, OQ-ESn)** answer the questions the architect handed to the
business-analyst. The owner accepted each recommendation on 2026-12-02; section 10 records the
answers.

## 0. How it works today

Only what this feature changes or builds on.

1. **An Equal Split item** is stored as `{ mode: 'equal', name, totalPrice, owners }`. Each owner's
   share is `splitEvenly(totalPrice, n)` over the owners sorted with `compareNames`, so the first
   name alphabetically pays any extra centavo. Nothing is stored per member.
2. **The Equal Split form**, top to bottom: Item Name with "Total Price (₱)" beside it on desktop
   and below it on phones; the label "Owner(s) — Split Equally Among (₱X each)", where X is the
   largest share; the owners grid ("All Members" plus a pill per member, wrapped in
   `data-tour="equal-owners"`); and, once an owner is ticked, the hint "Need a discount for one
   person? Switch to Custom Amounts and add a shared item." Its button switches to Custom Amounts
   with the price as one unnamed shared item on Everyone and an empty discount
   (bill-ux-polish-2 item 5).
3. **Payors.** The One Payor amount and the Multiple Payors target ("Contributed ₱X of ₱Y") are
   the typed Total Price.
4. **The staged list** shows an Equal item's Price as its Total Price and one pill per owner,
   names only.
5. **Breakdown, History and the PDF** show an Equal item as one row with no sub-rows.
6. **Switching mode.** Equal to Custom puts each owner's equal share in their first line and the
   price in Total Amount (BR-CO4). Custom to Equal keeps the name and who is ticked and clears
   everything else, with no confirmation (BR-CA33).
7. **Late member.** "Include in earlier items?" offers saved items with `mode === 'equal'` only.
8. **The Expenses guide** has an X2 step on `equal-owners` and X3 steps on `bill-shared`,
   `bill-discounts`, `bill-charges` and `custom-figures` (the Custom footer's figures), all inside
   Custom Amounts.

## 1. Problem

The most common adjustment on a group bill is a flat amount everyone shared, such as a set meal
or a buffet, with one PWD or senior discount and a service charge. Equal Split can't take either,
so the person logging has to leave the simple mode for Custom Amounts to type what Equal Split
should handle.

## 2. Outcome (checkable)

- On an Equal Split item the user can add any number of discounts (each for chosen owners) and
  charges, in ₱, without leaving Equal Split.
- While typing, the form shows each owner's final share and the receipt's subtotal, discounts,
  charges and total. The shares add up exactly, to the centavo, to price − discounts + charges.
- No owner's share is below ₱0.00.
- After Add Item, Save and a reload, Edit opens the item in Equal Split with its price, owners,
  discounts and charges as typed.
- The staged list, Breakdown, History and the SOA PDF show the discounts and charges under the
  item, and the item's total and each owner's share are the amounts owed.
- Summary, settlement, Collection, payments and claims give the same answers as a Custom item with
  the same receipt, and the server agrees with the screen.
- An Equal Split item with no discount or charge is entered, stored and shown exactly as today,
  apart from the removed hint.
- No build on Neon `main` (local, sit, qat, uat, a rollback) shows, checks or saves wrong money
  for one of these items.

## 3. User stories and acceptance criteria

Examples ES-A to ES-G are in section 5.

### US-ES1: Add a discount in Equal Split

As the person logging, I want to take a PWD or senior discount off one owner's share in Equal
Split, so that I don't have to retype the bill in Custom Amounts.

- **AC-ES1.1** Given an Equal Split item with nobody ticked, then no "+ Add discount" or "+ Add charge" shows, and the text "Need a discount for one person?" is nowhere on the form.
- **AC-ES1.2** Given at least one owner ticked, then "+ Add discount" and "+ Add charge" show directly under the owners grid, where the hint used to be, and "+ Add shared item" does not show.
- **AC-ES1.3** When I press "+ Add discount", then a "Discounts" section appears below the owners grid with the helper "Comes off the share of the people ticked." and one row: a "Discount name" box, an amount box, a × and a picker with "Everyone" and one pill per ticked owner, alphabetically, with nobody ticked.
- **AC-ES1.4** Given Example ES-A, when I type "3000" as the price, tick all six owners, add a discount "PWD" of 300 and tick Ana on it, then Ana's share shows ₱200.00 and every other owner's ₱500.00.
- **AC-ES1.5** Given a priced discount with nobody ticked, then Add Item is disabled and the hint under Discounts reads "Choose who gets PWD" ("Choose who gets the unnamed discount" with no name).
- **AC-ES1.6** Given a discount named "PWD" with no amount, then Add Item is disabled and the hint reads "Add an amount for PWD or remove it".
- **AC-ES1.7** Given a discount row with no name and no amount, when I press Add Item, then the item is added without it, with no warning, and is stored as a plain Equal Split item if no other discount or charge is priced.
- **AC-ES1.8** Given Example ES-C (₱100.01 for Ben and Cy), then ₱50.01 comes off Ben's share and ₱50.00 off Cy's.
- **AC-ES1.9** Given Example ES-D with the voucher at ₱350.00 and no charge, then Ana's share shows −₱50.00 in the warning colour, the hint above the footer reads "Ana's share would be −₱50.00. Lower the discount.", and Add Item is disabled. At ₱300.00, Ana's share is ₱0.00 and Add Item is allowed.
- **AC-ES1.10** When I press a discount's × ("Remove discount PWD", or "Remove discount" with no name), then the row goes at once and the figures update. When the last row goes, the section goes.

### US-ES2: Add a charge in Equal Split

As the person logging, I want to add a service charge as printed, so that it's spread equally
across the owners.

- **AC-ES2.1** When I press "+ Add charge", then a "Charges" section appears below Discounts (or below the owners grid when there are no discounts) with the helper "Split equally across everyone in this item." and one row: a "Charge name" box, an amount box and a ×, with no picker.
- **AC-ES2.2** Given Example ES-A, when I add "Service charge" 300, then Ana's share shows ₱250.00, every other owner's ₱550.00, and the footer's Total reads ₱3,000.00.
- **AC-ES2.3** Given Example ES-B, then Ana's share is ₱366.68, Ben's ₱366.66 and Cy's ₱266.66: Ana, first alphabetically, carries the extra centavo of both the price and the charge.
- **AC-ES2.4** Given a charge named "VAT" with no amount, then Add Item is disabled and the hint under Charges reads "Add an amount for VAT or remove it".
- **AC-ES2.5** Given Example ES-D with the voucher at ₱350.00 and a ₱100.00 charge, then Ana's share is ₱0.00 and Add Item is allowed (the discount may take her charge part, BR-CA11).

### US-ES3: See the shares and the receipt figures while typing

As the person logging, I want to see what each person pays and the receipt's totals, so that I
can check them against the receipt before adding the item.

- **AC-ES3.1** Given an Equal Split item with no priced discount or charge, then the label reads "Owner(s) — Split Equally Among (₱X each)" as today, and there is no Shares list and no footer.
- **AC-ES3.2** Given at least one priced discount or charge, then the label reads "Owner(s) — Split Equally Among" with no "(₱X each)", and a "Shares" list shows each ticked owner's final share in name order, for example "Ana ₱250.00", "Ben ₱550.00" (BR-ES12).
- **AC-ES3.3** Given Example ES-A with both rows, then the footer reads, one figure per right-aligned line: "Subtotal ₱3,000.00", "Discounts −₱300.00", "Charges ₱300.00", "Total ₱3,000.00". With only the discount, the Charges line is absent and Total reads ₱2,700.00.
- **AC-ES3.4** Given at least one discount or charge row, priced or not, then the price box's label reads "Subtotal (₱)". When the last discount and charge row is removed, it reads "Total Price (₱)" again (BR-ES11).
- **AC-ES3.5** Given the floor hint shows, then the footer's Total figure is muted (`--text3`), as Entered is in Custom Amounts (bill-ux-polish item 2).

### US-ES4: Pay it

As the person logging, I want the payors to cover what was actually paid, so that the balances
are right.

- **AC-ES4.1** Given Example ES-A with only the PWD discount (Total ₱2,700.00) and One Payor Ben, as the session's only purchase, when I add the item and save, then its staged Price is ₱2,700.00 and Summary shows Ana owing Ben ₱200.00 and Cy, Dan, Eve and Fay owing Ben ₱500.00 each.
- **AC-ES4.2** Given Multiple Payors Ana ₱1,350.00 and Ben ₱1,350.00 for the same item, then the payor footer reads "Contributed ₱2,700.00" with no red, and Add Item is allowed.
- **AC-ES4.3** Given Multiple Payors that add up to ₱3,000.00 (the typed Subtotal) for that item, then it reads "Contributed ₱3,000.00 of ₱2,700.00" in red and Add Item is disabled.
- **AC-ES4.4** Given the contributions matched, when I then add a ₱300.00 charge, then the payor footer turns red ("of ₱3,000.00") and Add Item is disabled until the contributions are retyped.

### US-ES5: Edit it back in Equal Split

As the person logging, I want an Equal Split item with a discount to reopen as I typed it, so
that I can fix one figure without retyping it.

- **AC-ES5.1** Given Example ES-A staged, when I press its Edit, then the form shows Equal Split with Subtotal ₱3,000.00, the six owners ticked ("All Members" ticked when they are every current member), the PWD discount with Ana ticked, and the service charge.
- **AC-ES5.2** Given the same item saved, when I press Edit on Breakdown and then "Edit item", then the form shows the same.
- **AC-ES5.3** When I press Save Edits without changing anything, then nothing is written (BR-CO32).
- **AC-ES5.4** When I change the charge to ₱360.00 and press Save Edits, then Ana's share becomes ₱260.00, every other owner's ₱560.00, the item total ₱3,060.00, and the item keeps its card and position.
- **AC-ES5.5** Given a discount that covers every owner, when I edit, then its picker shows "Everyone" ticked.
- **AC-ES5.6** When I remove the only discount and the only charge and press Save Edits, then the item is stored as a plain Equal Split item and Breakdown shows it with no sub-rows.

### US-ES6: See it after saving

As anyone checking the bill, I want the discount and charge shown under the item, so that I can
see why one person pays less.

- **AC-ES6.1** Given Example ES-A staged, then its row's Price reads ₱3,000.00 and its pills read "Ana", "Ben", "Cy", "Dan", "Eve", "Fay", "PWD −₱300.00 · Ana", "Service charge ₱300.00 · split 6 ways" (BR-ES22).
- **AC-ES6.2** Given Example ES-A saved, then on Breakdown the item row reads ₱3,000.00 with Ana ₱250.00 and the others ₱550.00, and beneath it, in this order: "Subtotal" (muted italic) with ₱3,000.00 in Item Total and ₱500.00 in each owner's column; "PWD" with −₱300.00 in Item Total and −₱300.00 in Ana's column; "Service charge" with ₱300.00 in Item Total and ₱50.00 in each owner's column.
- **AC-ES6.3** Given the same item in a finished session, then History shows the same rows with no Edit and no ×.
- **AC-ES6.4** Given the same item, then the SOA PDF shows the same rows under it, with the discount printed with a leading minus inside Ana's column, never clipped.
- **AC-ES6.5** Given Example ES-D saved with the ₱300.00 voucher, then Ana's column on the item row shows "—" and her sub-rows show ₱300.00 (Subtotal) and −₱300.00 (Voucher).
- **AC-ES6.6** Given the group's Total row on Breakdown and the PDF, then it adds item rows only and equals the sum of the item totals.

### US-ES7: Switch modes without losing the adjustments

As the person logging, I want my discounts and charges to stay when I switch between Equal Split
and Custom Amounts, so that I don't retype them.

- **AC-ES7.1** Given Example ES-B in Equal Split, when I switch to Custom Amounts, then Ana, Ben and Cy are picked with first lines ₱333.34, ₱333.33 and ₱333.33; the Senior discount is there with Cy ticked; the service charge is there; Total Amount reads ₱1,000.00; the footer reads "Entered ₱1,000.00" with no red; and the shares are the same as in Equal Split.
- **AC-ES7.2** When I switch that straight back to Equal Split, then Subtotal reads ₱1,000.00, the same owners are ticked, and the discount (Cy) and the charge are as before.
- **AC-ES7.3** Given Example A of the Custom requirements (Ana ramen ₱720.00, Ben ramen ₱750.00, Gyoza ₱290.00 shared) with a ₱100.00 service charge, when I switch to Equal Split, then Ana and Ben are ticked, Subtotal reads ₱1,760.00, the charge row is kept, each share reads ₱930.00, and no confirmation appears. Ramen and Gyoza are gone.
- **AC-ES7.4** Given a discount whose holder was picked in Custom Amounts, when I switch to Equal Split, then the holder is an owner and is still ticked on the discount.
- **AC-ES7.5** Given Equal Split with a discount and no price, when I switch to Custom Amounts, then the discount row is there, every picked member has one empty line, and Total Amount is empty.

### US-ES8: Change the owners

As the person logging, I want unticking someone to take them off a discount, so that a discount
never stays on someone who isn't paying for the item.

- **AC-ES8.1** Given Ana holds the PWD discount, when I untick Ana as an owner, then she disappears from the discount's picker, the row stays with its name and amount and nobody ticked, the hint "Choose who gets PWD" shows, and Add Item is disabled.
- **AC-ES8.2** Given a discount with "Everyone" ticked, when I tick another owner, then they are on the discount too. Given a discount with Ana ticked by hand, when I tick Gus as an owner, then Gus shows unticked on it.
- **AC-ES8.3** When I untick "All Members", then every discount is left with nobody ticked, the rows stay, and the "+ Add" buttons go until an owner is ticked again.
- **AC-ES8.4** Given the form is open with Ana holding the discount, when Ana is removed from the session, then the same as AC-ES8.1 happens.

### US-ES9: Remove a member from the session

As the person logging, I want removing someone to leave everyone else's amounts alone, as Equal
Split does today.

- **AC-ES9.1** Given Example ES-A saved, when I remove Ben, then Ana still owes ₱250.00 and Cy, Dan, Eve and Fay ₱550.00 each, and the item total becomes ₱2,450.00 (Example ES-F1).
- **AC-ES9.2** When I remove Ana instead, then the PWD row is gone, the others still owe ₱550.00 each, and the item total becomes ₱2,750.00 (Example ES-F2).
- **AC-ES9.3** Given Example ES-D saved with the ₱300.00 voucher and no charge, when I remove Ana, then the item becomes a plain Equal Split item of ₱300.00 for Ben, with no sub-rows (Example ES-F3).
- **AC-ES9.4** Given the same item, when I remove Ben instead, then the item is removed, because only Ana at ₱0.00 is left (BR-CA40).

### US-ES10: Include a late member

As the person logging, I want someone who joins late to be offered the Equal Split items they
shared, even ones with a discount, so that the price is split again.

- **AC-ES10.1** Given Example ES-A saved, when I add Gus to the session, then "Include in earlier items?" offers the item, showing ₱3,000.00.
- **AC-ES10.2** When I tick it and confirm, then the shares read as Example ES-E (Ana ₱171.44, Ben to Eve ₱471.43, Fay and Gus ₱471.42), the item total stays ₱3,000.00, the PWD stays on Ana alone, and the payors are unchanged.
- **AC-ES10.3** Given Example ES-D saved with the ₱300.00 voucher, when I add Cy, then the dialog doesn't offer that item, because including Cy would take Ana below ₱0.00 (BR-ES25).

### US-ES11: Older builds and earlier items stay safe

As the owner, I want environments on different builds, and items made before this release, to
keep the right money.

- **AC-ES11.1** Given a session saved before this release, then Breakdown, Summary, History and the PDF show the same amounts and balances after it. A plain Equal Split item stays plain.
- **AC-ES11.2** Given Example ES-A saved by this release and the same session open on an environment still on `2cd8cac`, then that build shows the right total and shares, with sub-rows "Shared item", "PWD" and "Service charge", and doesn't crash.
- **AC-ES11.3** When that older build saves the session without touching the item, then after a reload on the new build the item still opens in Equal Split with its rows.
- **AC-ES11.4** When that older build opens the item's Edit (it shows Custom Amounts) and saves unchanged, then after a reload on the new build the money is unchanged and the item opens in Equal Split.
- **AC-ES11.5** When that older build removes Ben, then after a reload the others' shares are unchanged and the item still opens in Equal Split.
- **AC-ES11.6** Given an item made earlier with the old hint's switch (one unnamed shared item on Everyone plus a discount, no own orders), then it now opens in Equal Split, its money and rows are unchanged, and its first sub-row reads "Subtotal" instead of "Shared item" (BR-ES17).

### US-ES12: Phone, desktop and the guide

- **AC-ES12.1** Given a phone 320px wide, when I fill Example ES-A with both rows, then the page never scrolls sideways, every box, pill, × and "+ Add" button is at least 44px tall, and each row's name box stays usable beside its amount and ×.
- **AC-ES12.2** Given a phone 375px wide, then the same holds, the Shares list wraps, and the footer's four lines are right-aligned and readable.
- **AC-ES12.3** Given a desktop, then an Equal Split item with no discount or charge row looks as today, except that "+ Add discount" and "+ Add charge" replace the hint line.
- **AC-ES12.4** When I run the Expenses guide, then every step shows as today, the X2 spotlight on the owners grid is the same size as today, and no step points into the Equal Split discount or charge sections. `steps.test.ts`, `targets.test.ts` and `guides/guides.test.ts` pass.
- **AC-ES12.5** Every ×, picker and amount box in the new sections has an accessible name naming its row (section 7).

## 4. Business rules

### Settled by the owner at intake

- **BR-ES1 Where they live.** Equal Split items take discounts and charges. Shared items stay in Custom Amounts only. Amends BR-CA1.
- **BR-ES2 Same row rules as Custom Amounts.** These apply unchanged to Equal Split's rows: BR-CA2 (₱ only, any number of rows), BR-CA4 (a discount comes off its holders only, split equally), BR-CA5 (a charge has no picker and is split equally across everyone in the item), BR-CA6 (the ₱0.00 floor), BR-CA11 (the floor is on the final share, so a discount may take the charge part), BR-CA12 (several on one owner add up), BR-CA15 (each row split on its own, in whole centavos, alphabetically), BR-CA26 (optional names, 60 characters, no suggestions), BR-CA27 (how amounts are read), BR-CA37 (negative amounts read "−₱300.00").
- **BR-ES3 (money) The price.** Equal Split's price box holds the subtotal before discounts and charges. It must be above ₱0.00 to add the item, as today (Add Item disabled, no hint).
- **BR-ES4 (money) Each owner's share** = their part of the price (`splitEvenly(price, n)` over the owners sorted with `compareNames`, exactly today's Equal share) + their part of each charge − their part of each discount, in whole centavos. Each row's parts add up to the row, so the shares add up exactly to the item total.
- **BR-ES5 (money) The item total** = price − every priced discount + every priced charge. It must be above ₱0.00 to add the item (Add Item disabled, no hint). It is the staged Price, the One Payor amount, the amount Multiple Payors contributions must match, and the Item Total on Breakdown, History and the PDF.
- **BR-ES6 Storage.** The architect's Option B: an Equal Split item with at least one priced discount or charge is stored as a Custom bill whose first line is the price as an unnamed shared line covering every owner, then the discounts, then the charges, each in the order typed. Every owner is in `amounts`, ₱0.00 included. An Equal Split item with none is stored exactly as today.
- **BR-ES7 Recognition (B1).** A Custom bill item is Equal Split when it has no own-order lines and exactly one shared line, which comes first, is unnamed and covers exactly the members in `amounts` (brief section 5.2). Accepted: items with that shape made with the old hint reopen in Equal Split, with their money unchanged.
- **BR-ES8 The hint goes.** "Need a discount for one person? Switch to Custom Amounts and add a shared item." and its switch are removed. Amends bill-ux-polish item 8 and the bill-ux-polish-2 item 5 amendment to BR-CA32.
- **BR-ES9 Switching carries the rows both ways.** Details in BR-ES19 and BR-ES20.
- **BR-ES10 Guide unchanged.** No step is added or changed. `bill-discounts`, `bill-charges` and `custom-figures` stay on Custom Amounts' sections and footer only. No `data-tour` attribute is added, moved, renamed or duplicated, and the Equal sections sit outside the `equal-owners` wrapper.

### Who is in the item and the pickers

- **BR-ES11 Everyone in the item** is every ticked owner. Unlike BR-CA13, there is no "in the item through an order": a ticked owner always pays a part of the price and of every charge, even when a discount takes their share to ₱0.00.
- **BR-ES12 Pickers.** A discount's picker lists the ticked owners, alphabetically, after "Everyone". BR-CA21 ("Everyone" is live: every ticked owner, now and later), BR-CA22 (a new discount starts with nobody ticked), BR-CA23 (ticking an owner adds them to every discount with "Everyone" ticked), BR-CA24 (unticking an owner, or the member leaving the session while the form is open, takes them off every discount, and a row left with nobody stays and blocks Add Item) and BR-CA25 (unticking "All Members") apply, reading "picked" as "ticked as owner".
- **BR-ES13 A whole-table discount** ("Everyone" ticked) is allowed. It is split equally across every owner.

### The form

- **BR-ES14 Buttons and sections.** "+ Add discount" and "+ Add charge" show while at least one owner is ticked, directly below the owners grid, in one row that wraps. A "Discounts" or "Charges" section shows only while it has a row (BR-CA29), between the owners grid and the buttons, Discounts first. Each row has a ×. There is no "+ Add shared item" in Equal Split.
- **BR-ES15 Rows at Add Item and Save Edits.** BR-CA28 applies to discounts and charges: an unnamed row with no amount is dropped silently; a named row with no amount blocks; a priced discount with nobody ticked blocks; a share below ₱0.00 blocks. A priced charge with nobody ticked as owner blocks too, but shows no charge hint: Add Item is already disabled with no hint whenever no owner is ticked, as today. Save Edits is enabled under exactly the same checks.
- **BR-ES16 (owner-confirmed, OQ-ES3) Price label.** While the item has at least one discount or charge row, priced or not, the price box's label reads "Subtotal (₱)" (its clear button "Clear subtotal"). Otherwise it reads "Total Price (₱)", as today. *Reason:* receipts print the final total last; with the label unchanged, the person logging would type that total into "Total Price" and then add the discount and charge again. "Subtotal" is what receipts call the figure before adjustments, it matches the footer, and it fits beside the name on desktop.
- **BR-ES17 (owner-confirmed, OQ-ES2) Shares instead of "(₱X each)".** With no priced discount or charge, the label keeps "(₱X each)" as today. With at least one, the label drops "(₱X each)" and a "Shares" list shows below the sections and buttons: one entry per ticked owner, alphabetically, "Ana ₱250.00", wrapping on as many lines as needed. A negative share shows in the warning colour. *Reason:* once one person has a discount there is no single "each" figure, and checking "Ana pays ₱250" against the receipt is the point of the feature. Custom Amounts shows each member's share for the same reason (BR-CA31).
- **BR-ES18 (owner-confirmed, OQ-ES4) Footer.** With at least one priced discount or charge, the footer shows, one figure per right-aligned line: "Subtotal ₱X" (the price), "Discounts −₱Y" (only with a priced discount), "Charges ₱Z" (only with a priced charge), "Total ₱N" (BR-ES5). Without, there is no footer, as today. The last line says "Total", not "Entered", because Equal Split has no target to compare with. While the floor hint shows, the Total figure is muted, as Entered is (bill-ux-polish item 2). Payors get no new wording: One Payor is charged this Total, Multiple Payors must match it ("Contributed ₱X of ₱N"), and the footer's "Total ₱N" is the same figure.
- **BR-ES19 Floor hint wording.** Above the footer: "Ana's share would be −₱50.00. Lower the discount." (the first owner alphabetically below ₱0.00). Custom Amounts' "or add Ana's order" is left out, because Equal Split has no orders.

### Switching mode

- **BR-ES20 (owner-confirmed, OQ-ES6) Equal Split to Custom Amounts.** As today (BR-CO4): the name and ticked owners stay, and each owner's equal share of the price goes into their first line. In addition, every discount and charge row moves as it is, with its name, amount and ticks ("Everyone" stays "Everyone"). Total Amount becomes the item total (BR-ES5) when it is above ₱0.00, and is empty otherwise, so the footer shows no red right after the switch. Amends BR-CA32. *Reason:* a user switches to Custom to type amounts per person, and per-owner lines are where they type them. The alternative, one shared item on Everyone, would be stored in the Equal Split shape if saved unchanged, so the item would reopen in Equal Split, which would confuse.
- **BR-ES21 (owner-confirmed, OQ-ES7) Custom Amounts to Equal Split.** The name stays, the picked members become the owners, and every discount and charge row moves as it is. A discount holder is always still an owner, because a holder must be picked. The price becomes the Custom form's Subtotal (every priced own order of the picked members plus every priced shared item) when that is above ₱0.00, and is empty otherwise. Own orders, their names, shared items and Total Amount are dropped, with no confirmation. Amends BR-CA33. *Reason:* the price before adjustments is what Equal Split needs beside the carried rows, Equal to Custom and back gives the same item, and BR-CO4, BR-CA33 and the flexible Paid By decision NQ1 all chose no confirmation on a mode switch. Nothing is saved until Add Item or Save Edits, and the Shares list shows the new split at once.
- **BR-ES21a Round trip.** Switching Equal Split to Custom Amounts and straight back, with nothing typed in between, gives back the same price, owners, discounts (with their holders) and charges (AC-ES7.1, AC-ES7.2). Neither direction asks for confirmation.

### Display

- **BR-ES22 (owner-confirmed, OQ-ES1) Breakdown, History and the PDF.** The item row is as BR-CA35: name, item total, each owner's final share, "—" at ₱0.00. Beneath it, one sub-row per stored line in stored order, in the sub-row style of BR-CA35 (as amended for the PDF):
  - the price first, labelled **"Subtotal"** in the muted italic style of the fallback labels, with the price in Item Total and each owner's part of it in their column;
  - then each discount and each charge, exactly as BR-CA35 (labels, fallback "Discount" and "Charge", the printed amount in Item Total, signed parts).
  This applies to every item that BR-ES7 reads as Equal Split, including those made with the old hint, whose first sub-row read "Shared item" until now and reads "Subtotal" from this release (side effect accepted by the owner). *Reason:* without it, the price before adjustments is printed nowhere, and a group member reading the SOA can't see why the shares are what they are. Showing it keeps OQ-CA1's line-by-line check against the receipt.
- **BR-ES23 (owner-confirmed, OQ-ES5) Staged list.** Price is the item total (BR-ES5). The pills are one per owner, names only, as today, then one per discount and charge in BR-CA36's wording ("PWD −₱300.00 · Ana", "Service charge ₱300.00 · split 6 ways", "· all N" for a discount on everyone from four owners). No pill for the price. *Reason:* the owner pills say who's in the item, as on any Equal Split row, and the adjustment pills say why the Price differs from what was typed.
- **BR-ES24 Order of rows** everywhere: price, then discounts, then charges, each in the order typed. A row's members are listed alphabetically (BR-CA34).

### Editing, removal and late members

- **BR-ES25 (money) Late member (owner-approved to offer).** "Include in earlier items?" offers an Equal Split item with discounts or charges when the new member isn't already an owner. It shows the item total. Including them adds them to the price and re-splits it and every charge over all owners. Every discount stays with the holders it had, even one that had covered every owner. The item total and the payors don't change. **(owner-confirmed, OQ-ES8)** An item where including the member would take any owner below ₱0.00 isn't offered; the user can edit it instead.
- **BR-ES26 Edit loads it in Equal Split.** A staged row's Edit, and Breakdown's Edit then "Edit item", load: Equal Split mode; the price; the owners, with "All Members" ticked when they are every current member; each discount with its name, amount and holders ("Everyone" ticked when its holders are every owner); each charge. Stamping the loaded form gives back the same stored item, so Save Edits with nothing changed writes nothing (BR-CO32).
- **BR-ES27 (money) Removing a member from the session**, saved and staged items: BR-CA40 applies. The member's part comes off the price line, each discount they held and each charge, so everyone else's share stays exactly the same. A discount left with nobody goes. An item left with no discount or charge is stored as a plain Equal Split item with the remaining price. An item left with nobody, or with a total of ₱0.00, is removed. Multiple Payors contributions aren't rescaled, as today.
- **BR-ES28 Closed sessions** are read-only, as today; the rows show in History and the PDF.

### Storage and compatibility

- **BR-ES29 Stamping is deterministic.** Owners sorted with `compareNames`, lines in the order price, discounts, charges, unpriced rows dropped. The same form always gives the same stored item.
- **BR-ES30 Normalising.** An Equal Split form with no priced discount or charge is stored as a plain Equal Split item, whether at Add Item, Save Edits or after a member removal.
- **BR-ES31 Older builds.** As the architect's table (brief section 4, Option B): they show the right money; an untouched save keeps the item as it is; their Edit and save keeps the money and the Equal Split shape; their member removal keeps everyone else's money. They show the item as Custom Amounts with a "Shared item" first sub-row. Accepted.
- **BR-ES32** No stored item is rewritten by this release. An item takes the new shape only when a user saves an Equal Split item with a discount or charge.

## 5. Worked examples

All figures are in whole centavos and checked by hand: each row's parts add up to the row, and
each item's shares add up to price − discounts + charges.

### ES-A: the owner's example

Owners Ana, Ben, Cy, Dan, Eve, Fay. Price ₱3,000.00. PWD ₱300.00 for Ana. Service charge ₱300.00.

| Row | Amount | Ana | Ben | Cy | Dan | Eve | Fay |
|---|---|---|---|---|---|---|---|
| Subtotal | 3,000.00 | 500.00 | 500.00 | 500.00 | 500.00 | 500.00 | 500.00 |
| PWD (Ana) | −300.00 | −300.00 | | | | | |
| Service charge | 300.00 | 50.00 | 50.00 | 50.00 | 50.00 | 50.00 | 50.00 |
| **Share** | **3,000.00** | **250.00** | **550.00** | **550.00** | **550.00** | **550.00** | **550.00** |

With the discount only: Ana 200.00, others 500.00, total 2,700.00.

### ES-B: odd centavos

Owners Ana, Ben, Cy. Price ₱1,000.00. Senior ₱100.00 for Cy. Service charge ₱100.00.

- Price: 100,000 / 3 = 33,333 remainder 1, so Ana 333.34, Ben and Cy 333.33.
- Charge: 10,000 / 3 = 3,333 remainder 1, so Ana 33.34, Ben and Cy 33.33.
- Ana 366.68, Ben 366.66, Cy 366.66 − 100.00 = 266.66. Sum 1,000.00 = 1,000.00 − 100.00 + 100.00.

### ES-C: a discount for two holders

ES-B with Senior ₱100.01 for Ben and Cy: 10,001 / 2 = 5,000 remainder 1, so Ben −50.01, Cy
−50.00. Ana 366.68, Ben 316.65, Cy 316.66. Sum 999.99 = 1,000.00 − 100.01 + 100.00.

### ES-D: the floor

Owners Ana, Ben. Price ₱600.00 (₱300.00 each). Voucher for Ana.

| Voucher | Charge | Ana | Ben | Total | Add Item |
|---|---|---|---|---|---|
| 300.00 | none | 0.00 | 300.00 | 300.00 | Allowed |
| 350.00 | none | −50.00 | 300.00 | | Blocked: "Ana's share would be −₱50.00. Lower the discount." |
| 350.00 | 100.00 (50.00 each) | 0.00 | 350.00 | 350.00 | Allowed (BR-CA11) |
| 600.00 | none, one owner (Ana only, price 600.00) | 0.00 | | 0.00 | Disabled, no hint (total ₱0.00) |

### ES-E: late member

ES-A, then Gus is included (seven owners).

- Price: 300,000 / 7 = 42,857 remainder 1, so Ana 428.58, the others 428.57.
- Charge: 30,000 / 7 = 4,285 remainder 5, so Ana, Ben, Cy, Dan, Eve 42.86; Fay, Gus 42.85.
- Ana 428.58 + 42.86 − 300.00 = 171.44. Ben, Cy, Dan, Eve 471.43. Fay, Gus 471.42.
- Sum 171.44 + 4 × 471.43 + 2 × 471.42 = 3,000.00. The total is unchanged.

**Not offered:** ES-D with the ₱300.00 voucher and Cy joining: 200.00 each, Ana 200.00 − 300.00 =
−100.00 (BR-ES25).

### ES-F: removing a member (saved items)

- **F1, ES-A, remove Ben.** The price line loses Ben's 500.00 (2,500.00 over five) and the charge his
  50.00 (250.00 over five). Ana 250.00, Cy to Fay 550.00, unchanged. Total 2,450.00.
- **F2, ES-A, remove Ana.** The PWD goes with her. Price 2,500.00 and charge 250.00 over Ben to Fay:
  550.00 each, unchanged. Total 2,750.00. It still has a charge, so it stays Equal Split with
  adjustments.
- **F3, ES-D (₱300.00 voucher), remove Ana.** The voucher goes and the price becomes 300.00 for Ben.
  No adjustment is left, so it is stored as a plain Equal Split item of ₱300.00 (BR-ES30).
- **F4, ES-D (₱300.00 voucher), remove Ben.** Only Ana at ₱0.00 is left, so the item is removed.

### ES-G: switching

- **Equal to Custom (ES-B):** Ana 333.34, Ben 333.33, Cy 333.33 as first lines; Senior (Cy) and the
  service charge carried; Total Amount ₱1,000.00; Entered ₱1,000.00; shares as ES-B. Switching back:
  Subtotal 1,000.00 (333.34 + 333.33 + 333.33), the same rows.
- **Custom to Equal (Custom Example A plus a ₱100.00 service charge):** Subtotal 720.00 + 750.00 +
  290.00 = 1,760.00, owners Ana and Ben, 880.00 each plus 50.00 of the charge = 930.00 each. The
  ramen and Gyoza lines are gone. Before the switch Ana paid 915.00 and Ben 945.00; the item total
  (1,860.00) is the same.

## 6. Edge cases

### The form

| Case | Expected |
|---|---|
| No members in the session | "Add group members first." No "+ Add" buttons, as today |
| Nobody ticked | No "+ Add" buttons. Existing rows stay, discounts with nobody ticked (BR-ES12). Add Item disabled, no new hint |
| One owner | Every discount and charge falls on them; the floor still applies; the charge pill ends "· Ana" |
| Many owners (15 or more) | The owners grid, each discount picker and the Shares list wrap; no sideways scroll. A discount for one person needs one tick |
| Price empty, a charge typed | Footer shows "Subtotal ₱0.00" and the charge; Add Item disabled, no hint (BR-ES3) |
| Discount equal to the price, no charge, one owner | Total ₱0.00: Add Item disabled, no hint (ES-D) |
| Discount on "Everyone" | Allowed; split equally across every owner (BR-ES13) |
| Holder unticked as owner | Off the discount; row stays with nobody, "Choose who gets PWD" (AC-ES8.1) |
| Owner ticked while a discount has "Everyone" | They join it (BR-CA23) |
| "All Members" ticked, member added to the session with the form open | They become an owner and join every "Everyone" discount (BR-CA14 reading) |
| Unnamed row with no amount | Dropped at Add Item, no warning |
| Named row with no amount, or 0, or negative | Treated as no amount: hint "Add an amount for … or remove it", Add Item disabled (BR-CA27) |
| Two discounts for the same owner | Both apply (BR-CA12) |
| Charge for some owners only | Out of scope. Use Custom Amounts with a shared item |
| A percentage on the receipt | Type the ₱ amount printed (BR-CA2) |
| Final receipt total typed as the price | The footer's Subtotal shows the typed figure and Total differs from the receipt; the "Subtotal (₱)" label is the guard (BR-ES16) |
| Multiple Payors typed, then a discount or charge added | Contributions no longer match the new total: red "of ₱N", Add Item disabled (AC-ES4.4) |
| Several problems at once | Each section shows its first problem; the floor hint shows above the footer |
| Very long names (member or row) | Wrap in pickers, Shares, pills, sub-rows and the PDF; never push an amount or × off screen. Row names capped at 60 characters |
| Switching mode during an edit | As BR-ES20 and BR-ES21; nothing is saved until Save Edits |
| Custom item with own orders switched to Equal | Orders and shared items folded into the price, no confirmation (BR-ES21, ES-G) |

### Saved and staged items

| Case | Expected |
|---|---|
| Plain Equal Split item | Exactly as today (BR-ES30, AC-ES11.1) |
| Owner at ₱0.00 on Breakdown | "—" on the item row; sub-rows show their part of the price and the discount (AC-ES6.5) |
| Owner at ₱0.00 who is the payor | Owes nothing; the others owe them as usual |
| Removing a member, every variant | ES-F; BR-ES27 |
| Removing the item's One Payor | The record goes with its payor, as today |
| Late member, every variant | ES-E; BR-ES25 |
| Edit with nothing changed | No write (AC-ES5.3) |
| A bill holding only the price line (left by an older build's member removal) | Read as Equal Split (BR-ES7). Saving it, even unchanged, may store it as a plain Equal Split item with the same money; accepted |
| Items made with the old hint | Reopen in Equal Split; first sub-row reads "Subtotal"; money unchanged (AC-ES11.6) |
| Items made with the old hint plus own orders or a second shared item | Not the Equal Split shape: stay Custom Amounts, unchanged |
| Older build shows, saves, edits or removes a member | BR-ES31; AC-ES11.2 to AC-ES11.5 |
| Rollback | A valid Custom bill item: money and rows kept, shown as Custom Amounts |
| Closed session | Read-only; rows in History and the PDF |
| Joined session (participant view) | Participants see the same item rows and shares; claims and payments unchanged |
| Session with no purchases | Nothing changes |
| PDF with many members and a large discount | The minus and every digit fit the narrowest column, as BR-CA35 |

## 7. Layout and messages

### The Equal Split form, top to bottom (phone and desktop)

1. Item Name and the price box: unchanged, except the label (BR-ES16). Beside each other on
   desktop, stacked on phones, as today.
2. "Owner(s) — Split Equally Among", with "(₱X each)" only while there is no priced adjustment,
   and the owners grid: unchanged, still alone inside `data-tour="equal-owners"`.
3. **Discounts**, then **Charges**, each only while it has a row, outside that wrapper. Each in
   the Custom Amounts section style: heading, helper line, rows (name box, amount box, × in the
   same grid as a Custom line; the discount picker below the boxes), the section's hint under its
   rows.
4. "+ Add discount" and "+ Add charge": ghost buttons in one row that wraps, while an owner is
   ticked. With no rows yet they sit directly under the owners grid, where the hint was.
5. **Shares** (BR-ES17), while there is a priced adjustment.
6. The floor hint (BR-ES19).
7. The footer (BR-ES18).

No `data-tour` on any of 3 to 7.

**Phone (inside `@media (max-width: 640px)` only):** rows use the Custom Amounts phone line grid
(name box, 92px amount box, 44px ×); every box, pill, × and "+ Add" button is at least 44px tall;
the "+ Add" buttons stack when they don't fit; picker pills and Shares entries wrap; at 320px no
sideways page scroll. The hint's phone-only style goes with the hint.

**Desktop:** with no discount or charge row, Equal Split looks as today, with the "+ Add" row in
place of the hint line. The sections sit below the owners grid at the card's width. Nothing outside
Equal Split's fields changes.

### Messages that block Add Item and Save Edits

| Condition | Where | Wording |
|---|---|---|
| Discount with a name and no amount | Under Discounts | Add an amount for PWD or remove it |
| Priced discount with nobody ticked | Under Discounts | Choose who gets PWD / Choose who gets the unnamed discount |
| Charge with a name and no amount | Under Charges | Add an amount for Service charge or remove it |
| A share below ₱0.00 | Above the footer | Ana's share would be −₱50.00. Lower the discount. |
| No name, no price, no owner ticked, or a total of ₱0.00 | None | Add Item disabled, as today |

Each section shows its first problem, top to bottom, as Custom Amounts does.

### Accessible names

As Custom Amounts' table (custom-split requirements, section 7): "Discount n name", "Discount n
amount", "Charge n name", "Charge n amount", their clear buttons, "Remove discount PWD" / "Remove
discount", "Remove charge …", the picker group "Who gets PWD" / "Who gets discount n". A Shares
entry reads "Ana's share ₱250.00". The price box is named by its visible label.

## 8. Scope

**In:**
- discounts and charges on Equal Split items: form, pickers, Shares, footer, hints, price label
- payors against the item total
- storage as the architect's Option B with B1 recognition; stamping, normalising, Edit loading
- the mode switch carrying rows both ways (BR-ES20, BR-ES21)
- display in the staged list, Breakdown, History and the PDF (BR-ES22, BR-ES23)
- member removal (BR-ES27) and the late-member dialog (BR-ES25)
- removing the hint, its switch and the code only it used
- tests: ES-A to ES-G to the centavo; stamp and reload round trips; the shape rule's positive and
  negative cases; every older-build row as a unit test plus a tester check across two environments
  on the same session; Summary equal to the same shares typed in Custom Amounts; the guide and
  target tests

**Out:**
- percentages
- shared items in Equal Split
- adjustments on a whole record or a whole save
- a charge for some owners only
- a fairer rotation of leftover centavos
- migrating existing items, any schema, API or server change
- new or changed guide steps or copy
- a confirmation on switching modes
- a What's new note (owner: none this time, OQ-ES9)
- stg and prod

**Notes for the tech-lead:**
1. `custom-figures` is also an X3 guide target, on Custom Amounts' footer. If the footer is
   reused for Equal Split, the target must stay on the Custom instance only, like `bill-discounts`
   and `bill-charges`.
2. `floorHintFor` in `orderLines.ts` builds the Custom wording with "or add Ana's order"; Equal
   Split needs BR-ES19's wording.
3. `chargeHintFor`'s "Add an order first." must not show in Equal Split (BR-ES15).
4. `includableGroups` shows `row.total`, which is the item total for these items (BR-ES25).
   `includeMember` needs the floor check of BR-ES25.
5. `ClearableInput.test.ts`, `EqualSplitFields.test.ts` and `moneyBoxes.test.ts` refer to the hint,
   `switchForDiscount` or the "Total Price" label.
6. The X2 step "Split it evenly" says "pay ₱400 each" over a scene with no adjustments; it stays
   true.

## 9. The architect's hand-off questions, answered

| # (brief 9.1) | Question | Answer | Rule |
|---|---|---|---|
| 1 | Layout and footer | Sections below the owners grid and outside its wrapper; "+ Add" buttons where the hint was; footer Subtotal / Discounts / Charges / Total | BR-ES14, BR-ES18, section 7 |
| 2 | "(₱X each)" | Kept with no priced adjustment; replaced by a Shares list with one | BR-ES17 (OQ-ES2) |
| 3 | What payors match | The item total; the footer's Total is the same figure as Paid By's "of ₱Y" | BR-ES5, US-ES4 (OQ-ES4) |
| 4 | Switching | Equal to Custom: per-owner lines as today, rows carried, Total Amount = item total. Custom to Equal: price = Subtotal, orders and shared items dropped, no warning | BR-ES20, BR-ES21 (OQ-ES6, OQ-ES7) |
| 5 | Base line display; staged pills | Shown as "Subtotal"; pills are owner names plus adjustment pills | BR-ES22, BR-ES23 (OQ-ES1, OQ-ES5) |
| 6 | Edge messages | Custom wording, except the floor hint and no charge hint | BR-ES15, BR-ES19, section 7 |
| 7 | Owner unticked while holding a discount | Off the picker; row stays and blocks, as Custom | BR-ES12, AC-ES8.1 |
| 8 | What's new | None in this change (owner-confirmed) | OQ-ES9 |
| Extra | Late-member floor | Not offered when it would take someone below ₱0.00 | BR-ES25 (OQ-ES8) |
| Extra | Price label | "Subtotal (₱)" while a discount or charge row exists | BR-ES16 (OQ-ES3) |

## 10. Owner's answers (resolved 2026-12-02)

The owner accepted every recommendation. No question is open.

| # | Question | Answer | Folded into |
|---|---|---|---|
| OQ-ES1 | Show the price as a sub-row on Breakdown, History and the PDF? | **Yes.** A muted italic "Subtotal" sub-row, with the price in Item Total and each owner's part in their column. Accepted side effect: items made with the old hint show "Subtotal" instead of "Shared item". | BR-ES22, AC-ES6.2 to AC-ES6.5, AC-ES11.6 |
| OQ-ES2 | What replaces "(₱X each)" once there's a priced discount or charge? | **Drop it** and show the wrapping "Shares" list ("Ana ₱250.00", …). | BR-ES17, AC-ES3.1, AC-ES3.2 |
| OQ-ES3 | Rename the price box? | **"Subtotal (₱)"** while any discount or charge row exists, **"Total Price (₱)"** otherwise. | BR-ES16, AC-ES3.4 |
| OQ-ES4 | How payors see the net total | **No new wording.** The footer's last line reads "Total ₱N" (the net), the same figure One Payor is charged and Multiple Payors must match. | BR-ES5, BR-ES18, US-ES4 |
| OQ-ES5 | Staged list | **Price = the net total; owner name pills as today, then one pill per discount or charge.** No pill for the price. | BR-ES23, AC-ES6.1 |
| OQ-ES6 | Equal Split to Custom Amounts | **Each owner's equal share as their first line**, discount and charge rows carried, Total Amount = the net total. No confirmation. | BR-ES20, BR-ES21a, AC-ES7.1, AC-ES7.5 |
| OQ-ES7 | Custom Amounts to Equal Split with own orders or shared items | **Price = the Custom Subtotal; orders and shared items dropped; discounts and charges kept; no confirmation.** A round trip gives back the same item. | BR-ES21, BR-ES21a, AC-ES7.2 to AC-ES7.4 |
| OQ-ES8 | Late member who would take a discount holder below ₱0.00 | **Don't offer that item** in "Include in earlier items?"; the user can edit it instead. | BR-ES25, AC-ES10.3 |
| OQ-ES9 | What's new | **No note this time.** | Section 8 (Out) |
| OQ-ES10 | Count of items made with the old hint | **No count query.** | BR-ES7 (accepted consequence) |
