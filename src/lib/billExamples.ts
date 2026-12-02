import { billAmounts } from './bill';
import type { BillLine, CustomAmountItem } from '../types';

/**
 * The worked examples of docs/specs/custom-split-adjustments.md, as stored items.
 * Only the tests import this; each call returns a fresh object so a test can
 * change its copy.
 */

const order = (member: string, name: string, amount: number): BillLine => ({
  kind: 'order',
  member,
  name,
  amount,
});

/** Example A (Mendokoro): two own orders and a shared Gyoza. The variant has Gyoza at 290.01. */
export function exampleA(variant = false): CustomAmountItem {
  return {
    id: 'item_a',
    mode: 'custom',
    name: 'Mendokoro',
    amounts: { Ana: variant ? 865.01 : 865, Ben: 895 },
    bill: [
      order('Ana', 'Ramen', 720),
      order('Ben', 'Ramen', 750),
      { kind: 'shared', members: ['Ana', 'Ben'], name: 'Gyoza', amount: variant ? 290.01 : 290 },
    ],
  };
}

/** Example B: six diners, a PWD discount for Cy and a service charge. */
export function exampleB(): CustomAmountItem {
  return {
    id: 'item_b',
    mode: 'custom',
    name: 'Dinner',
    amounts: { Ana: 420.93, Ben: 490.93, Cy: 260.93, Dan: 335.92, Eve: 450.92, Fay: 441.42 },
    bill: [
      order('Ana', 'Sisig', 280),
      order('Ana', 'Rice', 100),
      order('Ben', 'Kare-kare', 450),
      order('Cy', 'Bulalo', 520),
      order('Dan', 'Adobo', 295),
      order('Eve', 'Pancit', 180),
      order('Eve', 'Halo-halo', 230),
      order('Fay', 'Sinigang', 400.5),
      { kind: 'discount', members: ['Cy'], name: 'PWD', amount: 300 },
      { kind: 'charge', name: 'Service charge', amount: 245.55 },
    ],
  };
}

/** Example D1: a voucher that takes Ana's whole order, so she stays in the item at 0. */
export function exampleD1(): CustomAmountItem {
  return {
    id: 'item_d1',
    mode: 'custom',
    name: 'Pasta night',
    amounts: { Ana: 0, Ben: 600 },
    bill: [
      order('Ana', 'Pasta', 450),
      order('Ben', 'Steak', 600),
      { kind: 'discount', members: ['Ana'], name: 'Voucher', amount: 450 },
    ],
  };
}

/** Example E: a discount for two holders, with an odd centavo. */
export function exampleE(): CustomAmountItem {
  return {
    id: 'item_e',
    mode: 'custom',
    name: 'Lunch',
    amounts: { Dan: 274.99, Eve: 275 },
    bill: [
      order('Dan', 'Ramen', 400),
      order('Eve', 'Ramen', 400),
      { kind: 'discount', members: ['Dan', 'Eve'], name: 'Senior', amount: 250.01 },
    ],
  };
}

/* -------------------------------------------------------------------------- */
/* Equal Split with discounts and charges (docs/specs/equal-split-adjustments.md) */
/* -------------------------------------------------------------------------- */

/**
 * An Equal Split item as it is stored with adjustments (BR-ES6, B1): the price as one unnamed
 * shared line over every owner, then the adjustments. `amounts` comes from `billAmounts`, never
 * typed by hand, so a fixture can't drift from the rules.
 */
function equalBill(
  id: string,
  name: string,
  owners: string[],
  price: number,
  adjustments: BillLine[],
): CustomAmountItem {
  const bill: BillLine[] = [
    { kind: 'shared', members: [...owners], name: '', amount: price },
    ...adjustments,
  ];
  return { id, mode: 'custom', name, amounts: billAmounts(bill, owners), bill };
}

/** Example ES-A: six owners, 3,000.00, a PWD discount for Ana and (by default) a service charge. */
export function equalExampleA({ charge = true } = {}): CustomAmountItem {
  return equalBill('item_es_a', 'Set meal', ['Ana', 'Ben', 'Cy', 'Dan', 'Eve', 'Fay'], 3000, [
    { kind: 'discount', members: ['Ana'], name: 'PWD', amount: 300 },
    ...(charge ? [{ kind: 'charge', name: 'Service charge', amount: 300 } as BillLine] : []),
  ]);
}

/** Example ES-B: three owners, 1,000.00, a Senior discount for Cy and a charge, with odd centavos. */
export function equalExampleB(): CustomAmountItem {
  return equalBill('item_es_b', 'Dinner', ['Ana', 'Ben', 'Cy'], 1000, [
    { kind: 'discount', members: ['Cy'], name: 'Senior', amount: 100 },
    { kind: 'charge', name: 'Service charge', amount: 100 },
  ]);
}

/** Example ES-D: two owners, 600.00, and a voucher for Ana; 300.00 takes her to 0.00. */
export function equalExampleD(voucher = 300): CustomAmountItem {
  return equalBill('item_es_d', 'Pasta', ['Ana', 'Ben'], 600, [
    { kind: 'discount', members: ['Ana'], name: 'Voucher', amount: voucher },
  ]);
}

/**
 * An item as the old Equal Split hint made it (`billForOneDiscount` + `itemFromLines`): the price
 * as one unnamed shared order on everyone, and one discount. Ana, Ben and Cy, 1,000.00, Senior
 * 100.00 for Cy.
 */
export function oldHintItem(): CustomAmountItem {
  return equalBill('item_old_hint', 'Lunch', ['Ana', 'Ben', 'Cy'], 1000, [
    { kind: 'discount', members: ['Cy'], name: 'Senior', amount: 100 },
  ]);
}
