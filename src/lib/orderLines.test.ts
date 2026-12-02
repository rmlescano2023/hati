import { describe, expect, it } from 'vitest';
import {
  EMPTY_BILL_DRAFT,
  FIRST_LINE_KEY,
  ORDER_NAME_MAX,
  addBillRow,
  billDraftFromItem,
  billFromDraft,
  billForOneDiscount,
  blankPicked,
  customDraftFromEqual,
  equalBillLines,
  equalDraftFromCustom,
  equalDraftFromItem,
  fillRemainder,
  hasBillRows,
  itemFromEqualDraft,
  itemFromLines,
  linesFromEqualSplit,
  linesFromItem,
  linesOf,
  linesTotal,
  normaliseOrderName,
  readBillDraft,
  readEqualDraft,
  removeBillRow,
  rowMembers,
  setBillRow,
  shownTotalAmount,
  toggleRowEveryone,
  toggleRowMember,
  unpickFromBill,
  unpricedNamedLine,
  type BillDraft,
  type LineDraft,
  type LinesDraft,
} from './orderLines';
import { getItemShares } from './calculations';
import { billMatches, equalSplitOf } from './bill';
import { parsePositiveAmount, roundMoney } from './money';
import {
  equalExampleA,
  equalExampleB,
  equalExampleD,
  oldHintItem,
  exampleA as mendokoro,
  exampleB as dinner,
  exampleD1 as voucherNight,
  exampleE as lunch,
} from './billExamples';
import type { CustomAmountItem } from '../types';

/* ------------------------------- builders -------------------------------- */

const line = (name: string, price: string, key = 'k'): LineDraft => ({ key, name, price });

/** Example A (BR-CO11): six picked members, Fay left blank. */
const exampleA: LinesDraft = {
  Ana: [line('Sisig', '280')],
  Ben: [line('Kare-kare', '450')],
  Cy: [line('Adobo', '220')],
  Dan: [line('Sinigang', '380')],
  Eve: [line('Pancit', '180'), line('Halo-halo', '120')],
};
const sixPicked = ['Ana', 'Ben', 'Cy', 'Dan', 'Eve', 'Fay'];

/* ------------------------------ normaliseOrderName ------------------------ */

describe('normaliseOrderName', () => {
  it('trims and collapses inner whitespace', () => {
    expect(normaliseOrderName('  Pork \t  sisig\n')).toBe('Pork sisig');
  });

  it('cuts at 60 code points without splitting an emoji', () => {
    const long = '🍜'.repeat(70);
    const out = normaliseOrderName(long);
    expect(Array.from(out)).toHaveLength(ORDER_NAME_MAX);
    expect(out).toBe('🍜'.repeat(60));
  });

  it('gives an empty string for blank, whitespace and non-strings', () => {
    expect(normaliseOrderName('')).toBe('');
    expect(normaliseOrderName('   ')).toBe('');
    expect(normaliseOrderName(42)).toBe('');
    expect(normaliseOrderName(null)).toBe('');
  });

  it('turns a NUL into a space', () => {
    expect(normaliseOrderName('a\u0000b')).toBe('a b');
  });
});

/* ------------------------------- linesOf ---------------------------------- */

describe('linesOf', () => {
  it('gives one empty line with the first key when there is no entry', () => {
    expect(linesOf({}, 'Ana')).toEqual([{ key: FIRST_LINE_KEY, name: '', price: '' }]);
  });

  it('gives the entry as it is', () => {
    const lines = { Ana: [line('A', '1'), line('B', '2')] };
    expect(linesOf(lines, 'Ana')).toBe(lines.Ana);
  });
});

/* ------------------------------- linesTotal ------------------------------- */

describe('linesTotal', () => {
  it('sums every priced line of the picked members (AC-CO2.1, AC-CO2.3)', () => {
    expect(linesTotal(['Ana'], { Ana: [line('Sisig', '280')] })).toBe(280);
    expect(linesTotal(['Eve'], exampleA)).toBe(300);
  });

  it('ignores members who are not picked', () => {
    expect(linesTotal(['Ana'], exampleA)).toBe(280);
  });

  it('reads unreadable, negative and empty prices as 0 (BR-CO7)', () => {
    const lines = { Ana: [line('a', 'abc'), line('b', '-5'), line('c', ''), line('d', '12.5')] };
    expect(linesTotal(['Ana'], lines)).toBe(12.5);
  });
});

/* ------------------------------- blankPicked ------------------------------ */

describe('blankPicked', () => {
  it('treats a member with only a named, unpriced line as blank', () => {
    expect(blankPicked(['Ana'], { Ana: [line('Bulalo', '')] })).toEqual(['Ana']);
  });

  it('never lists a member who is not picked, and is alphabetical', () => {
    expect(blankPicked(['Cy', 'Ben'], { Ana: [line('x', '')] })).toEqual(['Ben', 'Cy']);
  });

  it('does not list a member with a priced line', () => {
    expect(blankPicked(sixPicked, exampleA)).toEqual(['Fay']);
  });

  // A clear sets the same '' that deleting by hand does (AC-CF2.3, AC-CF2.5).
  it('lists a member whose only priced line was cleared, and Fill Remainder gives it the rest (AC-CF2.3)', () => {
    const lines: LinesDraft = { Ana: [line('', '200')], Ben: [line('', '')] };
    expect(blankPicked(['Ana', 'Ben'], lines)).toEqual(['Ben']);
    expect(fillRemainder(500, ['Ana', 'Ben'], lines).Ben[0].price).toBe('300.00');
  });

  it('does not list a member who still has another priced line after a clear (AC-CF2.5)', () => {
    const lines: LinesDraft = { Ben: [line('', '300', 'a'), line('', '', 'b')] };
    expect(blankPicked(['Ben'], lines)).toEqual([]);
  });
});

/* ---------------------------- unpricedNamedLine --------------------------- */

describe('unpricedNamedLine', () => {
  it('returns the name of a named line with no price (AC-CO2.7)', () => {
    const lines = { Ana: [line('Sisig', '280')], Ben: [line('Bulalo', '')] };
    expect(unpricedNamedLine(['Ana', 'Ben'], lines)).toBe('Bulalo');
  });

  it('is null once priced or once the name is cleared', () => {
    expect(unpricedNamedLine(['Ben'], { Ben: [line('Bulalo', '100')] })).toBeNull();
    expect(unpricedNamedLine(['Ben'], { Ben: [line('  ', '')] })).toBeNull();
  });

  it('returns the first such line in member and line order', () => {
    const lines = {
      Cy: [line('Third', '')],
      Ana: [line('Priced', '5'), line('First', ''), line('Second', '')],
    };
    expect(unpricedNamedLine(['Cy', 'Ana'], lines)).toBe('First');
  });
});

/* ------------------------------ fillRemainder ----------------------------- */

describe('fillRemainder', () => {
  it("fills only Fay's first line in Example A (AC-CO3.1)", () => {
    const out = fillRemainder(1830, sixPicked, exampleA);
    expect(out.Fay).toEqual([{ key: FIRST_LINE_KEY, name: '', price: '200.00' }]);
    expect(out.Ana).toBe(exampleA.Ana);
    expect(out.Eve).toBe(exampleA.Eve);
    // The four who aren't picked get no entries.
    expect(Object.keys(out).sort()).toEqual(['Ana', 'Ben', 'Cy', 'Dan', 'Eve', 'Fay']);
  });

  it('splits across three blank members as 166.67, 166.67, 166.66 (AC-CO3.2)', () => {
    const lines: LinesDraft = { Ana: [line('', '250')], Ben: [line('', '250')] };
    const out = fillRemainder(1000, ['Ana', 'Ben', 'Cy', 'Dan', 'Eve'], lines);
    expect(out.Cy[0].price).toBe('166.67');
    expect(out.Dan[0].price).toBe('166.67');
    expect(out.Eve[0].price).toBe('166.66');
  });

  it("keeps a named blank line's name and gives it the price (AC-CO3.4)", () => {
    const out = fillRemainder(500, ['Ana'], { Ana: [line('Bulalo', '')] });
    expect(out.Ana).toEqual([{ key: 'k', name: 'Bulalo', price: '500.00' }]);
  });

  it("leaves a member with a priced line untouched, and fills a blank one's first line (AC-CO3.5)", () => {
    const lines: LinesDraft = {
      Ana: [line('Sisig', '100')],
      Ben: [line('', ''), line('Extra', '')],
    };
    const out = fillRemainder(300, ['Ana', 'Ben'], lines);
    expect(out.Ana).toBe(lines.Ana);
    expect(out.Ben[0].price).toBe('200.00');
    expect(out.Ben[1]).toEqual(lines.Ben[1]);
    expect(out.Ben).toHaveLength(2);
  });

  it('leaves the third blank when 0.02 is split across three', () => {
    const out = fillRemainder(0.02, ['Ana', 'Ben', 'Cy'], {});
    expect(out.Ana[0].price).toBe('0.01');
    expect(out.Ben[0].price).toBe('0.01');
    expect(out.Cy).toBeUndefined();
  });

  it('changes nothing when the remainder is zero or less', () => {
    const lines: LinesDraft = { Ana: [line('', '100')] };
    const out = fillRemainder(100, ['Ana', 'Ben'], lines);
    expect(out).toEqual(lines);
    expect(fillRemainder(50, ['Ana', 'Ben'], lines)).toEqual(lines);
  });

  it('does not mutate its input', () => {
    const before = JSON.parse(JSON.stringify(exampleA));
    fillRemainder(1830, sixPicked, exampleA);
    expect(exampleA).toEqual(before);
  });
});

/* --------------------------- linesFromEqualSplit -------------------------- */

describe('linesFromEqualSplit', () => {
  it('gives each picked member their equal share, matching getItemShares (BR-CO4)', () => {
    const picked = ['Ana', 'Ben', 'Cy'];
    const out = linesFromEqualSplit(100, picked);
    expect(['Ana', 'Ben', 'Cy'].map((m) => out[m][0].price)).toEqual(['33.34', '33.33', '33.33']);
    const shares = getItemShares({
      id: '',
      mode: 'equal',
      name: '',
      totalPrice: 100,
      owners: picked,
    });
    for (const m of picked) expect(Number(out[m][0].price)).toBe(shares[m]);
    expect(out.Ana[0].key).toBe(FIRST_LINE_KEY);
  });

  it('gives {} for a price of 0', () => {
    expect(linesFromEqualSplit(0, ['Ana'])).toEqual({});
  });

  it('gives "0.01", "" and "" for a centavo over three', () => {
    const out = linesFromEqualSplit(0.01, ['Ana', 'Ben', 'Cy']);
    expect(['Ana', 'Ben', 'Cy'].map((m) => out[m][0].price)).toEqual(['0.01', '', '']);
  });
});

/* ------------------------------ itemFromLines ----------------------------- */

describe('itemFromLines', () => {
  it('leaves out a picked member with only an empty line (AC-CO2.8)', () => {
    const item = itemFromLines('i', 'Dinner', ['Ana', 'Ben'], { Ana: [line('', '50')] });
    expect(item.amounts).toEqual({ Ana: 50 });
  });

  it('stores unnamed lines as amounts alone, with no lines key (BR-CO17)', () => {
    const item = itemFromLines('i', 'Dinner', ['Ana'], { Ana: [line('', '100'), line('', '50')] });
    expect(item).toEqual({ id: 'i', mode: 'custom', name: 'Dinner', amounts: { Ana: 150 } });
    expect('lines' in item).toBe(false);
  });

  it('keeps unnamed lines beside named ones, in member then line order', () => {
    const lines: LinesDraft = {
      Ben: [line('Kare-kare', '450')],
      Ana: [line('', '10'), line('Sisig', '270')],
    };
    const item = itemFromLines('i', 'Dinner', ['Ben', 'Ana'], lines);
    expect(item.lines).toEqual([
      { member: 'Ana', name: '', amount: 10 },
      { member: 'Ana', name: 'Sisig', amount: 270 },
      { member: 'Ben', name: 'Kare-kare', amount: 450 },
    ]);
    expect(item.amounts).toEqual({ Ana: 280, Ben: 450 });
  });

  it('drops lines at 0 and tidies names', () => {
    const lines: LinesDraft = { Ana: [line('  Pork   sisig ', '5'), line('Nothing', '0')] };
    const item = itemFromLines('i', 'D', ['Ana'], lines);
    expect(item.lines).toEqual([{ member: 'Ana', name: 'Pork sisig', amount: 5 }]);
  });

  it('serializes two calls on the same input identically', () => {
    const a = itemFromLines('i', 'D', sixPicked, exampleA);
    const b = itemFromLines('i', 'D', sixPicked, exampleA);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('matches Example A', () => {
    const item = itemFromLines('i', 'Dinner', sixPicked, {
      ...exampleA,
      Fay: [line('', '200')],
    });
    expect(item.amounts).toEqual({ Ana: 280, Ben: 450, Cy: 220, Dan: 380, Eve: 300, Fay: 200 });
    expect(item.lines).toHaveLength(7);
  });
});

/* ----------------------------- linesFromItem ------------------------------ */

describe('linesFromItem', () => {
  const members = ['Ana', 'Ben', 'Cy'];

  it('loads an amounts-only item as one unnamed line per member', () => {
    const item: CustomAmountItem = {
      id: 'i',
      mode: 'custom',
      name: 'X',
      amounts: { Ana: 10, Cy: 5.5 },
    };
    const lines = linesFromItem(item, members);
    expect(Object.keys(lines)).toEqual(['Ana', 'Cy']);
    expect(lines.Ana).toEqual([{ key: FIRST_LINE_KEY, name: '', price: '10.00' }]);
    expect(lines.Cy[0].price).toBe('5.50');
  });

  it("loads an itemized item's lines in stored order, with fresh keys after the first", () => {
    const item: CustomAmountItem = {
      id: 'i',
      mode: 'custom',
      name: 'X',
      amounts: { Eve: 300 },
      lines: [
        { member: 'Eve', name: 'Pancit', amount: 180 },
        { member: 'Eve', name: 'Halo-halo', amount: 120 },
      ],
    };
    const lines = linesFromItem(item, ['Eve']);
    expect(lines.Eve.map((l) => [l.name, l.price])).toEqual([
      ['Pancit', '180.00'],
      ['Halo-halo', '120.00'],
    ]);
    expect(lines.Eve[0].key).toBe(FIRST_LINE_KEY);
    expect(lines.Eve[1].key).not.toBe(FIRST_LINE_KEY);
  });

  it('leaves out members with no amount, or who are no longer members', () => {
    const item: CustomAmountItem = {
      id: 'i',
      mode: 'custom',
      name: 'X',
      amounts: { Ana: 10, Ben: 0, Gone: 5 },
    };
    expect(Object.keys(linesFromItem(item, members))).toEqual(['Ana']);
  });
});

describe('round trip of saved items (AC-CO7.6, AC-CO9.2)', () => {
  const members = ['Ana', 'Ben', 'Cy'];

  it('gives an amounts-only item back unchanged', () => {
    const old: CustomAmountItem = {
      id: 'i',
      mode: 'custom',
      name: 'X',
      amounts: { Ana: 10, Cy: 5 },
    };
    const lines = linesFromItem(old, members);
    expect(itemFromLines('i', 'X', Object.keys(lines), lines)).toEqual(old);
  });

  it('gives an itemized item back unchanged', () => {
    const old: CustomAmountItem = {
      id: 'i',
      mode: 'custom',
      name: 'X',
      amounts: { Ana: 280, Cy: 300 },
      lines: [
        { member: 'Ana', name: 'Sisig', amount: 280 },
        { member: 'Cy', name: 'Pancit', amount: 180 },
        { member: 'Cy', name: '', amount: 120 },
      ],
    };
    const lines = linesFromItem(old, members);
    const back = itemFromLines('i', 'X', Object.keys(lines), lines);
    expect(back).toEqual(old);
    expect(JSON.stringify(back)).toBe(JSON.stringify(old));
  });

  it('loads a member with an amount of 0 as unpicked', () => {
    const old: CustomAmountItem = {
      id: 'i',
      mode: 'custom',
      name: 'X',
      amounts: { Ana: 10, Ben: 0 },
    };
    const lines = linesFromItem(old, members);
    expect(Object.keys(lines)).toEqual(['Ana']);
    expect(itemFromLines('i', 'X', Object.keys(lines), lines).amounts).toEqual({ Ana: 10 });
  });
});

/* -------------------------------------------------------------------------- */
/* Shared orders, discounts and charges                                        */
/* -------------------------------------------------------------------------- */

/** A bill draft holding the rows given, each with the fields the test cares about. */
const split = (
  name: string,
  amount: string,
  over: { everyone?: boolean; members?: string[] } = {},
  key = name || 'row',
) => ({
  key,
  name,
  amount,
  everyone: over.everyone ?? true,
  members: Object.fromEntries((over.members ?? []).map((m) => [m, true])),
});
const billDraft = (over: Partial<BillDraft>): BillDraft => ({ ...EMPTY_BILL_DRAFT, ...over });

/** Example A as typed: Ana and Ben's ramen, and a Gyoza on Everyone. */
const ramen: LinesDraft = { Ana: [line('Ramen', '720')], Ben: [line('Ramen', '750')] };
const gyoza = billDraft({ shared: [split('Gyoza', '290')] });
const twoPicked = ['Ana', 'Ben'];

describe('bill row operations (O-1)', () => {
  it('addBillRow starts a shared row on Everyone, a discount on nobody, a charge with no picker', () => {
    const shared = addBillRow(EMPTY_BILL_DRAFT, 'shared').shared[0];
    expect(shared).toMatchObject({ name: '', amount: '', everyone: true, members: {} });
    const discount = addBillRow(EMPTY_BILL_DRAFT, 'discounts').discounts[0];
    expect(discount).toMatchObject({ everyone: false, members: {} });
    const charge = addBillRow(EMPTY_BILL_DRAFT, 'charges').charges[0];
    expect(Object.keys(charge).sort()).toEqual(['amount', 'key', 'name']);
  });

  it('gives each new row its own key', () => {
    const two = addBillRow(addBillRow(EMPTY_BILL_DRAFT, 'shared'), 'shared');
    expect(two.shared[0].key).not.toBe(two.shared[1].key);
  });

  it('setBillRow and removeBillRow change one row; a section can be emptied (BR-CA29)', () => {
    let bill = addBillRow(addBillRow(EMPTY_BILL_DRAFT, 'charges'), 'charges');
    bill = setBillRow(bill, 'charges', 1, { name: 'VAT', amount: '12' });
    expect(bill.charges[1]).toMatchObject({ name: 'VAT', amount: '12' });
    expect(bill.charges[0]).toMatchObject({ name: '', amount: '' });
    bill = removeBillRow(removeBillRow(bill, 'charges', 0), 'charges', 0);
    expect(bill.charges).toEqual([]);
    expect(hasBillRows(bill)).toBe(false);
  });

  it('hasBillRows counts a row with nothing typed (BR-CA31)', () => {
    expect(hasBillRows(addBillRow(EMPTY_BILL_DRAFT, 'discounts'))).toBe(true);
  });

  it('toggleRowEveryone unticks to nobody (AC-CA1.5) and ticks back', () => {
    const off = toggleRowEveryone(gyoza, 'shared', 0);
    expect(off.shared[0]).toMatchObject({ everyone: false, members: {} });
    expect(toggleRowEveryone(off, 'shared', 0).shared[0].everyone).toBe(true);
  });

  it('ticking every picked member one by one becomes Everyone (BR-CA21)', () => {
    let bill = toggleRowEveryone(gyoza, 'shared', 0);
    bill = toggleRowMember(bill, 'shared', 0, 'Ana', twoPicked);
    expect(bill.shared[0]).toMatchObject({ everyone: false, members: { Ana: true } });
    bill = toggleRowMember(bill, 'shared', 0, 'Ben', twoPicked);
    expect(bill.shared[0]).toMatchObject({ everyone: true, members: {} });
  });

  it('rowMembers ignores unpicked members, and picks up a late member on Everyone (AC-CA1.11)', () => {
    const hand = split('Gyoza', '1', { everyone: false, members: ['Ana', 'Zed'] });
    expect(rowMembers(hand, ['Ana', 'Ben'])).toEqual(['Ana']);
    expect(rowMembers(gyoza.shared[0], ['Ana', 'Ben', 'Gus'])).toEqual(['Ana', 'Ben', 'Gus']);
  });

  it('unpickFromBill takes members off hand-picked rows, and never removes a row (AC-CA9.5)', () => {
    const bill = billDraft({
      shared: [split('A', '1', { everyone: false, members: ['Ana', 'Ben'] })],
      discounts: [split('B', '1', { everyone: false, members: ['Ben'] })],
    });
    const out = unpickFromBill(bill, ['Ben'], ['Ana']);
    expect(out.shared[0].members).toEqual({ Ana: true });
    expect(out.discounts[0].members).toEqual({});
    expect(out.discounts).toHaveLength(1);
  });

  it('unpickFromBill unticks Everyone when nobody is left picked (BR-CA25)', () => {
    const out = unpickFromBill(gyoza, ['Ana', 'Ben'], []);
    expect(out.shared[0]).toMatchObject({ everyone: false, members: {} });
    expect(unpickFromBill(gyoza, ['Ben'], ['Ana']).shared[0].everyone).toBe(true);
  });

  it('none of them mutate their input', () => {
    const before = JSON.stringify(gyoza);
    toggleRowEveryone(gyoza, 'shared', 0);
    toggleRowMember(gyoza, 'shared', 0, 'Ana', twoPicked);
    setBillRow(gyoza, 'shared', 0, { name: 'x' });
    removeBillRow(gyoza, 'shared', 0);
    addBillRow(gyoza, 'shared');
    unpickFromBill(gyoza, ['Ana'], ['Ben']);
    expect(JSON.stringify(gyoza)).toBe(before);
  });
});

describe('readBillDraft with shared orders (O-2)', () => {
  it('Example A: shares 865 and 895, entered 1,760.00 (AC-CA1.3)', () => {
    const view = readBillDraft(twoPicked, ramen, gyoza);
    expect(view.shares).toEqual({ Ana: 865, Ben: 895 });
    expect(view.subtotal).toBe(1760);
    expect(view.entered).toBe(1760);
    expect(view.sharedHint).toBeNull();
  });

  it('the variant gives the odd centavo to Ana (AC-CA1.4)', () => {
    const view = readBillDraft(twoPicked, ramen, billDraft({ shared: [split('Gyoza', '290.01')] }));
    expect(view.shares).toEqual({ Ana: 865.01, Ben: 895 });
  });

  it('only Ben ticked: Ben pays all of it, with no hint (AC-CA1.6)', () => {
    const bill = billDraft({
      shared: [split('Gyoza', '290', { everyone: false, members: ['Ben'] })],
    });
    const view = readBillDraft(twoPicked, ramen, bill);
    expect(view.shares).toEqual({ Ana: 720, Ben: 1040 });
    expect(view.sharedHint).toBeNull();
  });

  it('a named, unpriced row asks for a price (AC-CA1.9)', () => {
    const view = readBillDraft(twoPicked, ramen, billDraft({ shared: [split('Gyoza', '')] }));
    expect(view.sharedHint).toBe('Add a price for Gyoza or remove it');
  });

  it('a priced row with nobody ticked asks who shares it (AC-CA1.5)', () => {
    const nobody = { everyone: false };
    expect(
      readBillDraft(twoPicked, ramen, billDraft({ shared: [split('Gyoza', '290', nobody)] }))
        .sharedHint,
    ).toBe('Choose who shares Gyoza');
    expect(
      readBillDraft(twoPicked, ramen, billDraft({ shared: [split('', '290', nobody)] })).sharedHint,
    ).toBe('Choose who shares the unnamed shared item');
  });

  it('a priced row with nobody ticked still counts in the figures, but not in the receipt', () => {
    const bill = billDraft({ shared: [split('Gyoza', '290', { everyone: false })] });
    expect(readBillDraft(twoPicked, ramen, bill).entered).toBe(1760);
    expect(billFromDraft(twoPicked, ramen, bill).some((l) => l.kind === 'shared')).toBe(false);
  });

  it('an unnamed, unpriced row is no problem and is left out of the receipt (AC-CA1.10)', () => {
    const bill = billDraft({ shared: [split('', '')] });
    expect(readBillDraft(twoPicked, ramen, bill).sharedHint).toBeNull();
    expect(billFromDraft(twoPicked, ramen, bill)).toHaveLength(2);
  });

  it('shows the first problem in row order', () => {
    const bill = billDraft({
      shared: [split('A', '5', { everyone: false }), split('B', '')],
    });
    expect(readBillDraft(twoPicked, ramen, bill).sharedHint).toBe('Choose who shares A');
  });

  it('puts a picked member with nothing typed on an Everyone row (AC-CA1.11)', () => {
    const view = readBillDraft(['Ana', 'Ben', 'Gus'], ramen, gyoza);
    // 290.00 over three: the odd centavos go to the first two names.
    expect(view.shares.Gus).toBe(96.66);
    expect(view.shares.Ana).toBe(816.67);
  });

  it('with no rows, entered is the own orders and every hint is null', () => {
    const view = readBillDraft(twoPicked, ramen, EMPTY_BILL_DRAFT);
    expect(view.entered).toBe(linesTotal(twoPicked, ramen));
    expect(view.others).toBe(0);
    expect([view.sharedHint, view.discountHint, view.chargeHint, view.floorHint]).toEqual([
      null,
      null,
      null,
      null,
    ]);
  });
});

describe('fillRemainder with others (O-4)', () => {
  it('C1: Ben, who is on the Gyoza but typed nothing, gets the rest (AC-CA5.1)', () => {
    const lines: LinesDraft = { Ana: [line('Ramen', '720')] };
    const view = readBillDraft(twoPicked, lines, gyoza);
    expect(view.others).toBe(290);
    const out = fillRemainder(1760, twoPicked, lines, view.others);
    expect(out.Ben[0].price).toBe('750.00');
    expect(readBillDraft(twoPicked, out, gyoza).shares).toEqual({ Ana: 865, Ben: 895 });
  });

  it('others defaults to 0, so a call without it is as PR #137 had it', () => {
    expect(fillRemainder(100, ['Ana'], {}).Ana[0].price).toBe('100.00');
  });

  it('does not touch a bill row', () => {
    const before = JSON.stringify(gyoza);
    fillRemainder(1760, twoPicked, { Ana: [line('Ramen', '720')] }, 290);
    expect(JSON.stringify(gyoza)).toBe(before);
  });
});

describe('itemFromLines with a bill (O-5)', () => {
  it('stamps Example A to exactly the stored JSON, keys in order', () => {
    const item = itemFromLines('item_a', 'Mendokoro', twoPicked, ramen, gyoza);
    expect(JSON.stringify(item)).toBe(JSON.stringify(mendokoro()));
  });

  it('stores the PR #137 shape when no shared row is priced (BR-CA43)', () => {
    const bill = billDraft({
      shared: [split('Gyoza', '')],
      charges: [{ key: 'c', name: '', amount: '' }],
    });
    const item = itemFromLines('i', 'x', twoPicked, ramen, bill);
    expect('bill' in item).toBe(false);
    expect(item.lines).toHaveLength(2);
    expect(item.amounts).toEqual({ Ana: 720, Ben: 750 });
  });

  it('two stamps of the same fields are JSON-equal, with Everyone resolved sorted', () => {
    const a = itemFromLines('i', 'x', ['Ben', 'Ana'], ramen, gyoza);
    const b = itemFromLines('i', 'x', ['Ana', 'Ben'], ramen, gyoza);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(a.bill?.[2]).toMatchObject({ kind: 'shared', members: ['Ana', 'Ben'] });
  });
});

describe('Edit round trip (O-6)', () => {
  const roundTrip = (item: CustomAmountItem, members: string[]) => {
    const picked = Object.keys(item.amounts);
    return itemFromLines(
      item.id,
      item.name,
      picked,
      linesFromItem(item, members),
      billDraftFromItem(item, members),
    );
  };

  it('stamps Example A back to the same item, twice over, JSON-equal (AC-CA7.2, AC-CA7.5)', () => {
    const item = mendokoro();
    const once = roundTrip(item, ['Ana', 'Ben', 'Gus']);
    expect(once).toEqual(item);
    expect(JSON.stringify(roundTrip(once, ['Ana', 'Ben', 'Gus']))).toBe(JSON.stringify(item));
    expect(roundTrip(mendokoro(true), twoPicked)).toEqual(mendokoro(true));
  });

  it('loads a member who is only on a shared order, picked with one empty line (AC-CA7.4)', () => {
    const item: CustomAmountItem = {
      id: 'i',
      mode: 'custom',
      name: 'x',
      amounts: { Ana: 100, Ben: 50 },
      bill: [
        { kind: 'order', member: 'Ana', name: 'Soup', amount: 100 },
        { kind: 'shared', members: ['Ana', 'Ben'], name: 'Rice', amount: 100 },
      ],
    };
    const lines = linesFromItem(item, twoPicked);
    expect(Object.keys(lines)).toEqual(['Ana', 'Ben']);
    expect(lines.Ben).toEqual([{ key: FIRST_LINE_KEY, name: '', price: '' }]);
    expect(billDraftFromItem(item, twoPicked).shared[0]).toMatchObject({ everyone: true });
    expect(roundTrip(item, twoPicked)).toEqual({
      ...item,
      amounts: { Ana: 150, Ben: 50 },
    });
  });

  it('ticks Everyone only when the members are everyone in the item', () => {
    const item: CustomAmountItem = {
      id: 'i',
      mode: 'custom',
      name: 'x',
      amounts: { Ana: 105, Ben: 105, Cy: 100 },
      bill: [
        { kind: 'order', member: 'Ana', name: '', amount: 100 },
        { kind: 'order', member: 'Ben', name: '', amount: 100 },
        { kind: 'order', member: 'Cy', name: '', amount: 100 },
        { kind: 'shared', members: ['Ana', 'Ben'], name: 'Rice', amount: 10 },
      ],
    };
    const row = billDraftFromItem(item, ['Ana', 'Ben', 'Cy']).shared[0];
    expect(row.everyone).toBe(false);
    expect(row.members).toEqual({ Ana: true, Ben: true });
    expect(roundTrip(item, ['Ana', 'Ben', 'Cy'])).toEqual(item);
  });

  it('gives a PR #137 item an empty bill draft and loads its lines as before', () => {
    const itemized: CustomAmountItem = {
      id: 'i',
      mode: 'custom',
      name: 'x',
      amounts: { Ana: 30 },
      lines: [{ member: 'Ana', name: 'Sisig', amount: 30 }],
    };
    expect(billDraftFromItem(itemized, ['Ana'])).toBe(EMPTY_BILL_DRAFT);
    expect(Object.keys(linesFromItem(itemized, ['Ana']))).toEqual(['Ana']);
  });
});

/* -------------------------------------------------------------------------- */
/* Discounts and charges                                                       */
/* -------------------------------------------------------------------------- */

/** Example B as typed: six diners, a PWD discount for Cy and a service charge. */
const sixDiners = ['Ana', 'Ben', 'Cy', 'Dan', 'Eve', 'Fay'];
const dinnerLines: LinesDraft = {
  Ana: [line('Sisig', '280', 'a1'), line('Rice', '100', 'a2')],
  Ben: [line('Kare-kare', '450')],
  Cy: [line('Bulalo', '520')],
  Dan: [line('Adobo', '295')],
  Eve: [line('Pancit', '180', 'e1'), line('Halo-halo', '230', 'e2')],
  Fay: [line('Sinigang', '400.5')],
};
const pwd = (amount = '300', over: { members?: string[]; everyone?: boolean } = {}) =>
  split('PWD', amount, { everyone: false, members: ['Cy'], ...over });
const service = (amount = '245.55', name = 'Service charge') => ({ key: name, name, amount });
const dinnerBill = billDraft({ discounts: [pwd()], charges: [service()] });

describe('readBillDraft with discounts and charges (O-3)', () => {
  it('B: the six shares, Subtotal, Discounts, Charges and Entered (AC-CA2.3, AC-CA3.2, AC-CA4.3)', () => {
    const view = readBillDraft(sixDiners, dinnerLines, dinnerBill);
    expect(view.shares).toEqual(dinner().amounts);
    expect(view.subtotal).toBe(2455.5);
    expect(view.discounts).toBe(300);
    expect(view.charges).toBe(245.55);
    expect(view.entered).toBe(2401.05);
    expect(view.others).toBe(-54.45);
    expect([view.discountHint, view.chargeHint, view.floorHint]).toEqual([null, null, null]);
  });

  it('E: the Senior discount comes off two holders, the odd centavo off the first (AC-CA2.4)', () => {
    const lines: LinesDraft = { Dan: [line('Ramen', '400')], Eve: [line('Ramen', '400')] };
    const bill = billDraft({
      discounts: [split('Senior', '250.01', { everyone: false, members: ['Dan', 'Eve'] })],
    });
    expect(readBillDraft(['Dan', 'Eve'], lines, bill).shares).toEqual(lunch().amounts);
  });

  it('D1: a voucher that takes the whole order leaves Ana at 0 with no hint (AC-CA2.5)', () => {
    const lines: LinesDraft = { Ana: [line('Pasta', '450')], Ben: [line('Steak', '600')] };
    const bill = billDraft({
      discounts: [split('Voucher', '450', { everyone: false, members: ['Ana'] })],
    });
    const view = readBillDraft(twoPicked, lines, bill);
    expect(view.shares).toEqual({ Ana: 0, Ben: 600 });
    expect(view.floorHint).toBeNull();
  });

  describe('D2: the voucher against a 105.00 service charge', () => {
    const lines: LinesDraft = { Ana: [line('Pasta', '450')], Ben: [line('Steak', '600')] };
    const withVoucher = (amount: string) =>
      readBillDraft(
        twoPicked,
        lines,
        billDraft({
          discounts: [split('Voucher', amount, { everyone: false, members: ['Ana'] })],
          charges: [service('105')],
        }),
      );

    it('splits the charge, so Ana owes 52.50 of it (AC-CA3.3)', () => {
      expect(withVoucher('450').shares).toEqual({ Ana: 52.5, Ben: 652.5 });
    });

    it('lets the voucher take her charge part, down to 0 (BR-CA11)', () => {
      const view = withVoucher('502.5');
      expect(view.shares).toEqual({ Ana: 0, Ben: 652.5 });
      expect(view.floorHint).toBeNull();
    });

    it('blocks a share below 0 with the exact message (AC-CA2.6)', () => {
      const view = withVoucher('510');
      expect(view.shares.Ana).toBe(-7.5);
      expect(view.floorHint).toBe(
        "Ana's share would be −₱7.50. Lower the discount or add Ana's order.",
      );
    });
  });

  it('a discount for someone who ordered nothing blocks Add Item (AC-CA2.9)', () => {
    const lines: LinesDraft = { Ana: [line('Soup', '100')] };
    const bill = billDraft({ discounts: [pwd('300')] });
    const view = readBillDraft(['Ana', 'Cy'], lines, bill);
    expect(view.shares.Cy).toBe(-300);
    expect(view.floorHint).toBe(
      "Cy's share would be −₱300.00. Lower the discount or add Cy's order.",
    );
  });

  it('names the first member below 0 alphabetically', () => {
    const lines: LinesDraft = { Ana: [line('Soup', '10')], Ben: [line('Soup', '10')] };
    const bill = billDraft({
      discounts: [split('D', '50', { everyone: false, members: ['Ben', 'Ana'] })],
    });
    expect(readBillDraft(twoPicked, lines, bill).floorHint).toMatch(/^Ana's share/);
  });

  it('asks who gets a priced discount, named or not (AC-CA2.2)', () => {
    const nobody = { everyone: false, members: [] };
    expect(
      readBillDraft(twoPicked, ramen, billDraft({ discounts: [split('PWD', '300', nobody)] }))
        .discountHint,
    ).toBe('Choose who gets PWD');
    expect(
      readBillDraft(twoPicked, ramen, billDraft({ discounts: [split('', '300', nobody)] }))
        .discountHint,
    ).toBe('Choose who gets the unnamed discount');
  });

  it('asks for the amount of a named discount or charge (AC-CA2.7, AC-CA3.5)', () => {
    const view = readBillDraft(
      twoPicked,
      ramen,
      billDraft({ discounts: [pwd('')], charges: [service('', 'VAT')] }),
    );
    expect(view.discountHint).toBe('Add an amount for PWD or remove it');
    expect(view.chargeHint).toBe('Add an amount for VAT or remove it');
  });

  it('reads -300 and 0 as no amount (AC-CA2.8)', () => {
    for (const amount of ['-300', '0']) {
      const view = readBillDraft(twoPicked, ramen, billDraft({ discounts: [pwd(amount)] }));
      expect(view.discountHint).toBe('Add an amount for PWD or remove it');
      expect(view.discounts).toBe(0);
    }
  });

  it('blocks a priced charge when nobody is in the item (AC-CA3.4)', () => {
    const view = readBillDraft(['Ana'], {}, billDraft({ charges: [service('50')] }));
    expect(view.chargeHint).toBe(
      'Charges are split across the people with orders. Add an order first.',
    );
  });

  it('gives a picked member with no order no part of a charge, and no share (AC-CA3.6, AC-CA4.2)', () => {
    const { Fay: _fay, ...withoutFay } = dinnerLines;
    void _fay;
    const view = readBillDraft(sixDiners, withoutFay, dinnerBill);
    expect(Object.hasOwn(view.shares, 'Fay')).toBe(false);
    expect(view.shares.Ana).toBe(429.11);
  });

  it('A has no discounts or charges, so the footer lines stay hidden (AC-CA4.4)', () => {
    const view = readBillDraft(twoPicked, ramen, gyoza);
    expect(view.discounts).toBe(0);
    expect(view.charges).toBe(0);
  });

  it('shows the first problem in a section, in row order', () => {
    const bill = billDraft({
      discounts: [split('A', '5', { everyone: false }), pwd('')],
    });
    expect(readBillDraft(twoPicked, ramen, bill).discountHint).toBe('Choose who gets A');
  });
});

describe('fillRemainder with a discount and a charge (O-4, C2)', () => {
  it('gives Fay the 400.50 that brings Entered to 2,401.05 (AC-CA5.2)', () => {
    const { Fay: _fay, ...withoutFay } = dinnerLines;
    void _fay;
    const before = readBillDraft(sixDiners, withoutFay, dinnerBill);
    expect(before.shares).toEqual({
      Ana: 429.11,
      Ben: 499.11,
      Cy: 269.11,
      Dan: 344.11,
      Eve: 459.11,
    });
    expect(before.subtotal).toBe(2055);
    expect(before.entered).toBe(2000.55);

    const filled = fillRemainder(2401.05, sixDiners, withoutFay, before.others);
    expect(filled.Fay[0].price).toBe('400.50');
    const after = readBillDraft(sixDiners, filled, dinnerBill);
    expect(after.shares).toEqual(dinner().amounts);
    expect(after.entered).toBe(2401.05);
  });
});

describe('itemFromLines and Edit with discounts and charges (O-5, O-6)', () => {
  const roundTrip = (item: CustomAmountItem, members: string[]) =>
    itemFromLines(
      item.id,
      item.name,
      Object.keys(item.amounts),
      linesFromItem(item, members),
      billDraftFromItem(item, members),
    );

  it('stamps Example B to exactly the stored JSON, keys in order', () => {
    const item = itemFromLines('item_b', 'Dinner', sixDiners, dinnerLines, dinnerBill);
    expect(JSON.stringify(item)).toBe(JSON.stringify(dinner()));
  });

  it('stamps D1 with Ana kept at 0 (BR-CA42)', () => {
    const lines: LinesDraft = { Ana: [line('Pasta', '450')], Ben: [line('Steak', '600')] };
    const bill = billDraft({
      discounts: [split('Voucher', '450', { everyone: false, members: ['Ana'] })],
    });
    const item = itemFromLines('item_d1', 'Pasta night', twoPicked, lines, bill);
    expect(item.amounts).toEqual({ Ana: 0, Ben: 600 });
    expect(JSON.stringify(item)).toBe(JSON.stringify(voucherNight()));
  });

  it('stamps B, D1 and E back to themselves, twice over, JSON-equal (AC-CA7.2, AC-CA7.5)', () => {
    const cases: [CustomAmountItem, string[]][] = [
      [dinner(), [...sixDiners, 'Gus']],
      [voucherNight(), twoPicked],
      [lunch(), ['Dan', 'Eve']],
    ];
    for (const [item, members] of cases) {
      const once = roundTrip(item, members);
      expect(once).toEqual(item);
      expect(JSON.stringify(roundTrip(once, members))).toBe(JSON.stringify(item));
    }
  });

  it('loads D1 with Ana picked and her Pasta in place (AC-CA7.3)', () => {
    const lines = linesFromItem(voucherNight(), twoPicked);
    expect(Object.keys(lines)).toEqual(['Ana', 'Ben']);
    expect(lines.Ana).toEqual([{ key: FIRST_LINE_KEY, name: 'Pasta', price: '450.00' }]);
  });

  it('loads B with its discount on Cy alone and its charge as one row', () => {
    const draft = billDraftFromItem(dinner(), sixDiners);
    expect(draft.discounts).toHaveLength(1);
    expect(draft.discounts[0]).toMatchObject({
      name: 'PWD',
      amount: '300.00',
      everyone: false,
      members: { Cy: true },
    });
    expect(draft.charges).toMatchObject([{ name: 'Service charge', amount: '245.55' }]);
    expect(draft.shared).toEqual([]);
  });
});

describe('shownTotalAmount (bill-ux-polish item 1)', () => {
  it('returns what was typed while it does not follow, whatever Entered is', () => {
    expect(shownTotalAmount('2400', false, 1760)).toBe('2400');
    expect(shownTotalAmount('', false, 1760)).toBe('');
    expect(shownTotalAmount('abc', false, 0)).toBe('abc');
  });

  it('shows Entered to the centavo while it follows', () => {
    expect(shownTotalAmount('x', true, 1760)).toBe('1760.00');
    expect(shownTotalAmount('x', true, 2401.05)).toBe('2401.05');
  });

  it('shows an empty box while it follows and Entered is zero or less', () => {
    expect(shownTotalAmount('x', true, 0)).toBe('');
    expect(shownTotalAmount('x', true, -7.5)).toBe('');
  });

  it('leaves no remainder while it follows, so Fill Remainder cannot be pressed', () => {
    for (const entered of [2401.05, 0.01, 87469.42]) {
      const shown = shownTotalAmount('x', true, entered);
      expect(roundMoney(parsePositiveAmount(shown) - entered)).toBe(0);
    }
  });
});

/* -------------------------------------------------------------------------- */
/* Equal Split with discounts and charges (docs/specs/equal-split-adjustments.md) */
/* -------------------------------------------------------------------------- */

type RowSpec = { name?: string; amount: string; who?: string[] };

/** An Equal Split bill draft: discounts ticked by name, charges, in the order given. */
function equalBillOf(
  picked: string[],
  discounts: RowSpec[] = [],
  charges: Omit<RowSpec, 'who'>[] = [],
): BillDraft {
  let bill = EMPTY_BILL_DRAFT;
  discounts.forEach((d, i) => {
    bill = setBillRow(addBillRow(bill, 'discounts'), 'discounts', i, {
      name: d.name ?? '',
      amount: d.amount,
    });
    for (const m of d.who ?? []) bill = toggleRowMember(bill, 'discounts', i, m, picked);
  });
  charges.forEach((c, i) => {
    bill = setBillRow(addBillRow(bill, 'charges'), 'charges', i, {
      name: c.name ?? '',
      amount: c.amount,
    });
  });
  return bill;
}

const SIX = ['Ana', 'Ben', 'Cy', 'Dan', 'Eve', 'Fay'];
const THREE = ['Ana', 'Ben', 'Cy'];

/** What the spec's 5.1 table gives for each example. */
const EXAMPLES: {
  label: string;
  owners: string[];
  price: number;
  discounts: RowSpec[];
  charges: Omit<RowSpec, 'who'>[];
  shares: Record<string, number>;
  total: number;
}[] = [
  {
    label: 'ES-A',
    owners: SIX,
    price: 3000,
    discounts: [{ name: 'PWD', amount: '300', who: ['Ana'] }],
    charges: [{ name: 'Service charge', amount: '300' }],
    shares: { Ana: 250, Ben: 550, Cy: 550, Dan: 550, Eve: 550, Fay: 550 },
    total: 3000,
  },
  {
    label: 'ES-A, discount only',
    owners: SIX,
    price: 3000,
    discounts: [{ name: 'PWD', amount: '300', who: ['Ana'] }],
    charges: [],
    shares: { Ana: 200, Ben: 500, Cy: 500, Dan: 500, Eve: 500, Fay: 500 },
    total: 2700,
  },
  {
    label: 'ES-A, charge 360',
    owners: SIX,
    price: 3000,
    discounts: [{ name: 'PWD', amount: '300', who: ['Ana'] }],
    charges: [{ name: 'Service charge', amount: '360' }],
    shares: { Ana: 260, Ben: 560, Cy: 560, Dan: 560, Eve: 560, Fay: 560 },
    total: 3060,
  },
  {
    label: 'ES-B',
    owners: THREE,
    price: 1000,
    discounts: [{ name: 'Senior', amount: '100', who: ['Cy'] }],
    charges: [{ name: 'Service charge', amount: '100' }],
    shares: { Ana: 366.68, Ben: 366.66, Cy: 266.66 },
    total: 1000,
  },
  {
    label: 'ES-C',
    owners: THREE,
    price: 1000,
    discounts: [{ name: 'Senior', amount: '100.01', who: ['Ben', 'Cy'] }],
    charges: [{ name: 'Service charge', amount: '100' }],
    shares: { Ana: 366.68, Ben: 316.65, Cy: 316.66 },
    total: 999.99,
  },
  {
    label: 'ES-D',
    owners: ['Ana', 'Ben'],
    price: 600,
    discounts: [{ name: 'Voucher', amount: '300', who: ['Ana'] }],
    charges: [],
    shares: { Ana: 0, Ben: 300 },
    total: 300,
  },
  {
    label: 'ES-D, voucher 350 + charge',
    owners: ['Ana', 'Ben'],
    price: 600,
    discounts: [{ name: 'Voucher', amount: '350', who: ['Ana'] }],
    charges: [{ name: 'Service charge', amount: '100' }],
    shares: { Ana: 0, Ben: 350 },
    total: 350,
  },
  {
    label: 'odd centavos',
    owners: THREE,
    price: 1000.01,
    discounts: [{ name: 'Promo', amount: '0.01', who: ['Ben'] }],
    charges: [{ name: 'Fee', amount: '0.02' }],
    shares: { Ana: 333.35, Ben: 333.34, Cy: 333.33 },
    total: 1000.02,
  },
];

describe('readEqualDraft and itemFromEqualDraft, the 5.1 examples', () => {
  for (const ex of EXAMPLES) {
    it(`${ex.label}: shares, total and the stored item agree`, () => {
      const bill = equalBillOf(ex.owners, ex.discounts, ex.charges);
      const view = readEqualDraft(ex.price, ex.owners, bill);
      expect(view.shares).toEqual(ex.shares);
      expect(view.total).toBe(ex.total);
      expect(view.subtotal).toBe(ex.price);
      expect(view.adjusted).toBe(true);
      expect(view.floorHint).toBeNull();

      const item = itemFromEqualDraft('i', 'Item', ex.price, ex.owners, bill) as CustomAmountItem;
      expect(item.mode).toBe('custom');
      expect(Object.keys(item)).toEqual(['id', 'mode', 'name', 'amounts', 'bill']);
      expect(item.amounts).toEqual(ex.shares);
      expect(billMatches(item.bill!, item.amounts)).toBe(true);
      expect(equalSplitOf(item)?.owners).toEqual([...ex.owners].sort());
      const sum = Object.values(item.amounts).reduce((a, b) => a + Math.round(b * 100), 0);
      expect(sum).toBe(Math.round(ex.total * 100));
    });
  }

  it('ES-D with a 350.00 voucher blocks, naming Ana and her share (AC-ES1.9)', () => {
    const owners = ['Ana', 'Ben'];
    const view = readEqualDraft(
      600,
      owners,
      equalBillOf(owners, [{ amount: '350', who: ['Ana'] }]),
    );
    expect(view.shares.Ana).toBe(-50);
    expect(view.floorHint).toBe("Ana's share would be −₱50.00. Lower the discount.");
  });

  it('gives no floor hint at 300.00, or while the price is empty (D2)', () => {
    const owners = ['Ana', 'Ben'];
    const at = (price: number, amount: string) =>
      readEqualDraft(price, owners, equalBillOf(owners, [{ amount, who: ['Ana'] }])).floorHint;
    expect(at(600, '300')).toBeNull();
    expect(at(0, '350')).toBeNull();
  });

  it('ES-D with one owner: the item total is 0.00, so it is not addable and has no hint', () => {
    const view = readEqualDraft(
      600,
      ['Ana'],
      equalBillOf(['Ana'], [{ amount: '600', who: ['Ana'] }]),
    );
    expect(view.total).toBe(0);
    expect(view.shares).toEqual({ Ana: 0 });
    expect(view.floorHint).toBeNull();
    expect(view.discountHint).toBeNull();
  });
});

describe('readEqualDraft, adjusted and hints', () => {
  it('is not adjusted with no rows or with unpriced rows only', () => {
    expect(readEqualDraft(300, THREE, EMPTY_BILL_DRAFT).adjusted).toBe(false);
    const unpriced = equalBillOf(THREE, [{ amount: '' }], [{ amount: '' }]);
    const view = readEqualDraft(300, THREE, unpriced);
    expect(view.adjusted).toBe(false);
    expect(view.total).toBe(300);
    expect(view.shares).toEqual({ Ana: 100, Ben: 100, Cy: 100 });
  });

  it('names a discount with no amount, or nobody (AC-ES1.5, AC-ES1.6)', () => {
    const named = equalBillOf(THREE, [{ name: 'PWD', amount: '', who: ['Ana'] }]);
    expect(readEqualDraft(300, THREE, named).discountHint).toBe(
      'Add an amount for PWD or remove it',
    );
    const nobody = equalBillOf(THREE, [{ name: 'PWD', amount: '30' }]);
    expect(readEqualDraft(300, THREE, nobody).discountHint).toBe('Choose who gets PWD');
    const unnamed = equalBillOf(THREE, [{ amount: '30' }]);
    expect(readEqualDraft(300, THREE, unnamed).discountHint).toBe(
      'Choose who gets the unnamed discount',
    );
  });

  it('names a charge with no amount, and never asks for an order (AC-ES2.4)', () => {
    const bill = equalBillOf(THREE, [], [{ name: 'VAT', amount: '' }]);
    expect(readEqualDraft(300, THREE, bill).chargeHint).toBe('Add an amount for VAT or remove it');
    const priced = equalBillOf([], [], [{ name: 'VAT', amount: '30' }]);
    for (const owners of [[], THREE]) {
      expect(readEqualDraft(300, owners, priced).chargeHint).toBeNull();
    }
  });

  it('gives no floor hint at 350.00 with a 100.00 charge (AC-ES2.5)', () => {
    const owners = ['Ana', 'Ben'];
    const bill = equalBillOf(owners, [{ amount: '350', who: ['Ana'] }], [{ amount: '100' }]);
    expect(readEqualDraft(600, owners, bill).floorHint).toBeNull();
  });

  it('counts a priced discount nobody holds in the total, as the Custom form does', () => {
    const bill = equalBillOf(THREE, [{ name: 'PWD', amount: '30' }]);
    const view = readEqualDraft(300, THREE, bill);
    expect(view.discounts).toBe(30);
    expect(view.total).toBe(270);
  });
});

describe('itemFromEqualDraft, plain and cleaned (BR-ES29, BR-ES30)', () => {
  it('stores no adjustment exactly as a plain Equal item, owners in the order given (AC-ES11.1)', () => {
    const item = itemFromEqualDraft('i', 'Set meal', 3000, ['Ben', 'Ana'], EMPTY_BILL_DRAFT);
    expect(item).toEqual({
      id: 'i',
      mode: 'equal',
      name: 'Set meal',
      totalPrice: 3000,
      owners: ['Ben', 'Ana'],
    });
    expect(Object.keys(item)).toEqual(['id', 'mode', 'name', 'totalPrice', 'owners']);
  });

  it('drops unpriced rows, so they store the plain item (AC-ES1.7)', () => {
    const bill = equalBillOf(THREE, [{ amount: '', who: ['Ana'] }], [{ amount: '0' }]);
    expect(itemFromEqualDraft('i', 'x', 300, THREE, bill).mode).toBe('equal');
  });

  it('drops a priced discount nobody holds, and a charge with no price or owner', () => {
    expect(
      itemFromEqualDraft('i', 'x', 300, THREE, equalBillOf(THREE, [{ amount: '30' }])).mode,
    ).toBe('equal');
    expect(
      itemFromEqualDraft('i', 'x', 0, THREE, equalBillOf(THREE, [], [{ amount: '30' }])).mode,
    ).toBe('equal');
    expect(
      itemFromEqualDraft('i', 'x', 300, [], equalBillOf([], [], [{ amount: '30' }])).mode,
    ).toBe('equal');
  });

  it('sorts discount members and base members, and keeps the order typed', () => {
    const owners = ['Cy', 'Ben', 'Ana'];
    const bill = equalBillOf(
      owners,
      [
        { name: 'B', amount: '10', who: ['Cy', 'Ana'] },
        { name: 'A', amount: '20', who: ['Ben'] },
      ],
      [
        { name: 'Second', amount: '5' },
        { name: 'First', amount: '5' },
      ],
    );
    const lines = equalBillLines(300, owners, bill);
    expect(lines.map((l) => l.kind)).toEqual([
      'shared',
      'discount',
      'discount',
      'charge',
      'charge',
    ]);
    expect(lines[0]).toMatchObject({ members: ['Ana', 'Ben', 'Cy'], name: '' });
    expect(lines[1]).toMatchObject({ name: 'B', members: ['Ana', 'Cy'] });
    expect(lines.slice(3).map((l) => (l as { name: string }).name)).toEqual(['Second', 'First']);
  });

  it('has no base line without a price', () => {
    expect(
      equalBillLines(0, THREE, equalBillOf(THREE, [{ amount: '5', who: ['Ana'] }])).map(
        (l) => l.kind,
      ),
    ).toEqual(['discount']);
  });
});

describe('equalDraftFromItem and the Edit round trip (BR-ES26, AC-ES5.1, AC-ES5.3, AC-ES11.6)', () => {
  const stamp = (item: CustomAmountItem, members: string[]) => {
    const draft = equalDraftFromItem(item, members)!;
    return itemFromEqualDraft(
      item.id,
      item.name,
      parsePositiveAmount(draft.price),
      members.filter((m) => draft.owners.includes(m)),
      draft.bill,
    );
  };

  it('loads ES-A: the price, the owners, one discount and one charge', () => {
    const draft = equalDraftFromItem(equalExampleA(), SIX)!;
    expect(draft.price).toBe('3000.00');
    expect(draft.owners).toEqual(SIX);
    expect(draft.bill.shared).toEqual([]);
    expect(draft.bill.discounts).toHaveLength(1);
    expect(draft.bill.discounts[0]).toMatchObject({
      name: 'PWD',
      amount: '300.00',
      members: { Ana: true },
    });
    expect(draft.bill.charges).toMatchObject([{ name: 'Service charge', amount: '300.00' }]);
  });

  it('ticks "Everyone" on a discount that covers every owner (AC-ES5.5)', () => {
    const bill = equalBillOf(THREE, [{ name: 'Promo', amount: '30', who: THREE }]);
    const item = itemFromEqualDraft('i', 'x', 300, THREE, bill) as CustomAmountItem;
    expect(equalDraftFromItem(item, THREE)!.bill.discounts[0]).toMatchObject({
      everyone: true,
      members: {},
    });
  });

  it('loads a plain Equal item with no rows, and a Custom item with orders as null', () => {
    const plain = itemFromEqualDraft('i', 'x', 300, THREE, EMPTY_BILL_DRAFT);
    expect(equalDraftFromItem(plain, THREE)).toEqual({
      price: '300.00',
      owners: THREE,
      bill: EMPTY_BILL_DRAFT,
    });
    expect(equalDraftFromItem(mendokoro(), ['Ana', 'Ben'])).toBeNull();
  });

  const stored: [string, CustomAmountItem, string[]][] = [
    ['ES-A', equalExampleA(), SIX],
    ['ES-A, discount only', equalExampleA({ charge: false }), SIX],
    ['ES-B', equalExampleB(), THREE],
    [
      'ES-C',
      itemFromEqualDraft(
        'item_es_c',
        'Dinner',
        1000,
        THREE,
        equalBillOf(
          THREE,
          [{ name: 'Senior', amount: '100.01', who: ['Ben', 'Cy'] }],
          [{ name: 'Service charge', amount: '100' }],
        ),
      ) as CustomAmountItem,
      THREE,
    ],
    ['ES-D, an owner at 0.00', equalExampleD(), ['Ana', 'Ben']],
    ['an item made with the old hint', oldHintItem(), THREE],
  ];
  for (const [label, item, members] of stored) {
    it(`stamping the loaded draft gives back ${label}, key for key`, () => {
      const again = stamp(item, members);
      expect(again).toEqual(item);
      expect(JSON.stringify(again)).toBe(JSON.stringify(item));
    });
  }

  it('gives a plain item once every row is removed (AC-ES5.6)', () => {
    const draft = equalDraftFromItem(equalExampleA(), SIX)!;
    const bill = removeBillRow(removeBillRow(draft.bill, 'discounts', 0), 'charges', 0);
    expect(itemFromEqualDraft('i', 'Set meal', 3000, SIX, bill)).toEqual({
      id: 'i',
      mode: 'equal',
      name: 'Set meal',
      totalPrice: 3000,
      owners: SIX,
    });
  });

  it('changes the charge to 360.00 (AC-ES5.4)', () => {
    const draft = equalDraftFromItem(equalExampleA(), SIX)!;
    const bill = setBillRow(draft.bill, 'charges', 0, { amount: '360' });
    const item = itemFromEqualDraft('i', 'x', 3000, SIX, bill) as CustomAmountItem;
    expect(item.amounts).toEqual({ Ana: 260, Ben: 560, Cy: 560, Dan: 560, Eve: 560, Fay: 560 });
  });
});

describe('unpicking an owner from an Equal Split draft (AC-ES8.1, AC-ES8.3)', () => {
  it('leaves the PWD row with nobody, and the hint says so', () => {
    const bill = equalBillOf(THREE, [{ name: 'PWD', amount: '30', who: ['Ana'] }]);
    const after = unpickFromBill(bill, ['Ana'], ['Ben', 'Cy']);
    expect(after.discounts).toHaveLength(1);
    expect(readEqualDraft(300, ['Ben', 'Cy'], after).discountHint).toBe('Choose who gets PWD');
  });
});

describe('switching between Equal Split and Custom Amounts (BR-ES20, BR-ES21, BR-ES21a)', () => {
  const bill = () =>
    equalBillOf(
      THREE,
      [{ name: 'Senior', amount: '100', who: ['Cy'] }],
      [{ name: 'Service charge', amount: '100' }],
    );

  it('carries ES-B to Custom with the equal shares as first lines (AC-ES7.1)', () => {
    const b = bill();
    const out = customDraftFromEqual(1000, THREE, b);
    expect(out.lines.Ana[0].price).toBe('333.34');
    expect(out.lines.Ben[0].price).toBe('333.33');
    expect(out.lines.Cy[0].price).toBe('333.33');
    expect(out.totalAmount).toBe('1000.00');
    expect(out.bill.discounts).toBe(b.discounts);
    expect(out.bill.charges).toBe(b.charges);
    expect(out.bill.shared).toEqual([]);
    const custom = readBillDraft(THREE, out.lines, out.bill);
    expect(custom.entered).toBe(1000);
    expect(custom.shares).toEqual(readEqualDraft(1000, THREE, b).shares);
  });

  it('goes back to the same price and the same row objects (AC-ES7.2, BR-ES21a)', () => {
    const b = bill();
    const there = customDraftFromEqual(1000, THREE, b);
    const back = equalDraftFromCustom(THREE, there.lines, there.bill);
    expect(back.price).toBe('1000.00');
    expect(back.bill.discounts).toBe(b.discounts);
    expect(back.bill.charges).toBe(b.charges);
  });

  it('carries Custom Example A plus a 100.00 charge: price 1,760.00 (AC-ES7.3)', () => {
    const members = ['Ana', 'Ben'];
    const item = mendokoro();
    const withCharge = setBillRow(
      addBillRow(billDraftFromItem(item, members), 'charges'),
      'charges',
      0,
      { name: 'Service charge', amount: '100' },
    );
    const out = equalDraftFromCustom(members, linesFromItem(item, members), withCharge);
    expect(out.price).toBe('1760.00');
    expect(out.bill.shared).toEqual([]);
    expect(out.bill.charges).toHaveLength(1);
    expect(readEqualDraft(1760, members, out.bill).shares).toEqual({ Ana: 930, Ben: 930 });
  });

  it('keeps a discount holder ticked (AC-ES7.4)', () => {
    const out = equalDraftFromCustom(THREE, {}, equalBillOf(THREE, [{ amount: '5', who: ['Cy'] }]));
    expect(out.bill.discounts[0].members).toEqual({ Cy: true });
  });

  it('gives no lines and no Total Amount without a price (AC-ES7.5)', () => {
    const out = customDraftFromEqual(0, THREE, EMPTY_BILL_DRAFT);
    expect(out.lines).toEqual({});
    expect(out.totalAmount).toBe('');
    expect(equalDraftFromCustom(THREE, {}, EMPTY_BILL_DRAFT).price).toBe('');
  });
});

describe('billForOneDiscount (bill-ux-polish-2 item 5)', () => {
  const picked = ['Ana', 'Ben', 'Cy'];

  it('starts one unnamed shared order on Everyone and one empty discount', () => {
    const bill = billForOneDiscount(1000);
    expect(bill.shared).toHaveLength(1);
    expect(bill.shared[0]).toMatchObject({
      name: '',
      amount: '1000.00',
      everyone: true,
      members: {},
    });
    expect(bill.discounts).toHaveLength(1);
    expect(bill.discounts[0]).toMatchObject({ name: '', amount: '', everyone: false, members: {} });
    expect(bill.charges).toEqual([]);
  });

  it('gives each member the share Equal Split gave them', () => {
    const view = readBillDraft(picked, {}, billForOneDiscount(1000));
    expect(view.entered).toBe(1000);
    expect(view.shares).toEqual(
      getItemShares({ id: 'x', mode: 'equal', name: 'x', totalPrice: 1000, owners: picked }),
    );
    expect(view.shares).toEqual({ Ana: 333.34, Ben: 333.33, Cy: 333.33 });
    expect(view.sharedHint).toBeNull();
    expect(view.discountHint).toBeNull();
    expect(view.chargeHint).toBeNull();
    expect(view.floorHint).toBeNull();
  });

  it('leaves every member own order line empty', () => {
    for (const m of picked) expect(linesOf({}, m)).toHaveLength(1);
    for (const m of picked) expect(linesOf({}, m)[0]).toMatchObject({ name: '', price: '' });
  });

  it('starts no shared order without a price', () => {
    for (const price of [0, -5]) {
      const bill = billForOneDiscount(price);
      expect(bill.shared).toEqual([]);
      expect(bill.discounts).toHaveLength(1);
      expect(bill.discounts[0]).toMatchObject({
        name: '',
        amount: '',
        everyone: false,
        members: {},
      });
      const view = readBillDraft(picked, {}, bill);
      expect(view.entered).toBe(0);
      expect(view.sharedHint).toBeNull();
      expect(view.discountHint).toBeNull();
      expect(view.chargeHint).toBeNull();
      expect(view.floorHint).toBeNull();
    }
  });

  it('writes the price to the centavo', () => {
    expect(billForOneDiscount(100.5).shared[0].amount).toBe('100.50');
  });
});
