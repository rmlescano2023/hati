import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ItemModeFields, type ItemDraft, type ItemDraftHandlers } from './ItemModeFields';
import {
  EMPTY_BILL_DRAFT,
  addBillRow,
  readBillDraft,
  readEqualDraft,
  setBillRow,
  toggleRowMember,
  type BillDraft,
} from '../../lib/orderLines';
import { parsePositiveAmount as num } from '../../lib/money';

const noop = () => {};
const handlers = new Proxy({} as ItemDraftHandlers, { get: () => noop });

const MEMBERS = ['Ana', 'Ben', 'Cy'];

type Row = { name?: string; amount?: string; who?: string[] };

/** An Equal Split bill draft: discounts ticked by name, then charges. */
function billOf(discounts: Row[] = [], charges: Row[] = [], picked = MEMBERS): BillDraft {
  let bill = EMPTY_BILL_DRAFT;
  discounts.forEach((d, i) => {
    bill = setBillRow(addBillRow(bill, 'discounts'), 'discounts', i, {
      name: d.name ?? '',
      amount: d.amount ?? '',
    });
    for (const m of d.who ?? []) bill = toggleRowMember(bill, 'discounts', i, m, picked);
  });
  charges.forEach((c, i) => {
    bill = setBillRow(addBillRow(bill, 'charges'), 'charges', i, {
      name: c.name ?? '',
      amount: c.amount ?? '',
    });
  });
  return bill;
}

function render({
  price = '',
  bill = EMPTY_BILL_DRAFT,
  picked = MEMBERS,
  members = MEMBERS,
}: { price?: string; bill?: BillDraft; picked?: string[]; members?: string[] } = {}) {
  const draft: ItemDraft = {
    mode: 'equal',
    name: '',
    price,
    owners: Object.fromEntries(picked.map((m) => [m, true])),
    allSelected: false,
    totalAmount: '',
    lines: {},
    bill,
    totalFollows: false,
  };
  const derived = {
    picked,
    enteredTotal: 0,
    blankCount: 0,
    remainder: 0,
    missingPrice: null,
    bill: readBillDraft(picked, {}, bill),
    equal: readEqualDraft(num(price), picked, bill),
  };
  return renderToStaticMarkup(createElement(ItemModeFields, { members, draft, handlers, derived }));
}

/** Where the element that opens at `start` ends, counting its nested divs. */
function endOfDiv(html: string, start: number) {
  const open = html.lastIndexOf('<div', start);
  let depth = 0;
  for (const m of html.slice(open).matchAll(/<div\b|<\/div>/g)) {
    depth += m[0] === '</div>' ? -1 : 1;
    if (depth === 0) return open + m.index + m[0].length;
  }
  throw new Error('unclosed div');
}

const text = (html: string) => html.replace(/<[^>]+>/g, '').replace(/&#x27;/g, "'");

describe('Equal Split: the "+ Add" row (AC-ES1.1, AC-ES1.2)', () => {
  it('shows nothing to add while nobody is ticked, and no hint toward Custom Amounts', () => {
    const html = render({ price: '300', picked: [] });
    expect(html).not.toContain('+ Add discount');
    expect(html).not.toContain('+ Add charge');
    expect(text(html)).not.toContain('Need a discount');
  });

  it('shows both buttons once one is ticked, after the owners, and no shared item', () => {
    const html = render({ price: '300', picked: ['Ana'] });
    const ownersEnd = endOfDiv(html, html.indexOf('data-tour="equal-owners"'));
    expect(html.indexOf('+ Add discount')).toBeGreaterThan(ownersEnd);
    expect(html.indexOf('+ Add charge')).toBeGreaterThan(html.indexOf('+ Add discount'));
    expect(html).not.toContain('+ Add shared item');
  });
});

describe('Equal Split: a discount row and a charge row (AC-ES1.3, AC-ES1.10, AC-ES2.1, AC-ES12.5)', () => {
  it('names the discount section, its boxes and its picker as Custom Amounts does', () => {
    const html = render({ price: '300', bill: billOf([{ name: 'PWD' }]) });
    expect(html).toContain('aria-labelledby="equal-discounts-label"');
    expect(text(html)).toContain('Discounts');
    expect(text(html)).toContain('Comes off the share of the people ticked.');
    expect(html).toContain('aria-label="Discount 1 name"');
    expect(html).toContain('aria-label="Discount 1 amount"');
    expect(html).toContain('aria-label="Remove discount PWD"');
    expect(html).toContain('aria-label="Who gets PWD"');
    expect(html).toContain('id="equal-discounts-1-name"');
  });

  it('offers Everyone and the owners in order, with none ticked', () => {
    const html = render({ price: '300', bill: billOf([{ name: 'PWD' }]) });
    const picker = html.slice(html.indexOf('aria-label="Who gets PWD"'));
    const labels = [...picker.matchAll(/<\/span>(Everyone|Ana|Ben|Cy)<\/label>/g)].map((m) => m[1]);
    expect(labels.slice(0, 4)).toEqual(['Everyone', 'Ana', 'Ben', 'Cy']);
    expect(picker.match(/checked=""/g)).toBeNull();
  });

  it('names an unnamed discount by its number', () => {
    const html = render({ price: '300', bill: billOf([{}]) });
    expect(html).toContain('aria-label="Remove discount"');
    expect(html).toContain('aria-label="Who gets discount 1"');
  });

  it('draws a charge with its helper and no picker, after Discounts', () => {
    const html = render({ price: '300', bill: billOf([{ name: 'PWD' }], [{ name: 'VAT' }]) });
    expect(text(html)).toContain('Split equally across everyone in this item.');
    expect(html).toContain('aria-label="Charge 1 amount"');
    expect(html).not.toContain('Who gets VAT');
    expect(html.indexOf('equal-charges-label')).toBeGreaterThan(
      html.indexOf('equal-discounts-label'),
    );
  });
});

describe('Equal Split: Shares and the footer (BR-ES16 to BR-ES18)', () => {
  it('stays as before with unpriced rows only: "(₱X each)", no Shares, no footer (AC-ES3.1)', () => {
    const html = render({ price: '300', bill: billOf([{ name: 'PWD' }], [{ name: 'VAT' }]) });
    expect(text(html)).toContain('(₱100.00 each)');
    expect(html).not.toContain('equal-shares-label');
    expect(text(html)).not.toContain('Subtotal₱');
    expect(text(html)).not.toContain('Total₱');
  });

  it('calls the price a Subtotal while any row exists (AC-ES3.4)', () => {
    const rows = render({ price: '300', bill: billOf([{}]) });
    expect(rows).toContain('Subtotal (₱)');
    expect(rows).toContain('aria-label="Clear subtotal"');
    const none = render({ price: '300' });
    expect(none).toContain('Total Price (₱)');
    expect(none).toContain('aria-label="Clear total price"');
  });

  it('ES-A: shares in name order, hidden text for a screen reader, no "(₱X each)" (AC-ES3.2, AC-ES3.3)', () => {
    const picked = ['Ana', 'Ben', 'Cy', 'Dan', 'Eve', 'Fay'];
    const bill = billOf(
      [{ name: 'PWD', amount: '300', who: ['Ana'] }],
      [{ name: 'Service charge', amount: '300' }],
      picked,
    );
    const html = render({ price: '3000', bill, picked, members: picked });
    expect(text(html)).not.toContain('each)');
    const shares = [...text(html).matchAll(/([A-Za-z]+)'s share (₱[\d,.]+)/g)].map(
      (m) => `${m[1]} ${m[2]}`,
    );
    expect(shares).toEqual([
      'Ana ₱250.00',
      'Ben ₱550.00',
      'Cy ₱550.00',
      'Dan ₱550.00',
      'Eve ₱550.00',
      'Fay ₱550.00',
    ]);
    expect(html).toContain('aria-hidden="true">Ana </span>');
    const plain = text(html);
    expect(plain).toContain('Subtotal₱3,000.00');
    expect(plain).toContain('Discounts−₱300.00');
    expect(plain).toContain('Charges₱300.00');
    expect(plain).toContain('Total₱3,000.00');
  });

  it('leaves out the Discounts and Charges lines while they are 0', () => {
    const html = render({
      price: '300',
      bill: billOf([{ name: 'PWD', amount: '30', who: ['Ana'] }]),
    });
    expect(text(html)).toContain('Discounts−₱30.00');
    expect(text(html)).not.toContain('Charges₱');
  });

  it('ES-D with a 350.00 voucher: the share is negative and the Total goes quiet (AC-ES3.5)', () => {
    const picked = ['Ana', 'Ben'];
    const bill = billOf([{ name: 'Voucher', amount: '350', who: ['Ana'] }], [], picked);
    const html = render({ price: '600', bill, picked, members: picked });
    expect(text(html)).toContain("Ana's share −₱50.00");
    expect(html).toMatch(/negative[^"]*"><span class="visually-hidden">Ana&#x27;s share/);
    expect(text(html)).toContain("Ana's share would be −₱50.00. Lower the discount.");
    const total = html.slice(html.lastIndexOf('Total</span>'));
    expect(total).toMatch(/class="[^"]*held[^"]*"/);
  });
});

describe('Equal Split and the guide (AC-ES12.4)', () => {
  it('carries data-tour on item-name and equal-owners only, with rows showing', () => {
    const picked = ['Ana', 'Ben'];
    const bill = billOf(
      [{ name: 'PWD', amount: '30', who: ['Ana'] }],
      [{ name: 'VAT', amount: '5' }],
      picked,
    );
    const html = render({ price: '300', bill, picked, members: picked });
    const tours = [...html.matchAll(/data-tour="([^"]*)"/g)].map((m) => m[1]);
    expect(tours).toEqual(['item-name', 'equal-owners']);
    expect(html).not.toContain('bill-');
    expect(html).not.toContain('custom-figures');
  });

  it('keeps equal-owners to the label and the grid: no row, section or hint inside it', () => {
    const picked = ['Ana'];
    const bill = billOf([{ name: 'PWD', amount: '30', who: ['Ana'] }], [], picked);
    const html = render({ price: '300', bill, picked, members: picked });
    const start = html.indexOf('data-tour="equal-owners"');
    const inside = html.slice(start, endOfDiv(html, start));
    expect(inside).not.toContain('Discount');
    expect(inside).not.toContain('+ Add');
    expect(inside).not.toContain('Shares');
  });
});
