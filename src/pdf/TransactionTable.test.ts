import { Children, type ReactElement, type ReactNode } from 'react';
import { View } from '@react-pdf/renderer';
import { describe, expect, it } from 'vitest';
import { TransactionTable } from './TransactionTable';
import { computeColumnWidths } from './layout';
import { elementsOf, includes, monoCells, textCells, type Cell } from './pdfTree.testutil';
import { palette, styles } from './styles';
import { billAmounts } from '../lib/bill';
import { getItemShares, getItemTotal } from '../lib/calculations';
import { sumMoney } from '../lib/money';
import { equalExampleA } from '../lib/billExamples';
import type { BillLine, BreakdownGroup, BreakdownRow, PurchaseItem } from '../types';

/* ------------------------------- fixtures -------------------------------- */

const membersOf = (n: number) =>
  Array.from({ length: n }, (_, i) => `P${String(i + 1).padStart(2, '0')}`);

const rowOf = (item: PurchaseItem): BreakdownRow => ({
  recordId: 'r1',
  item,
  shares: getItemShares(item),
  total: getItemTotal(item),
});

/** Two items: big even shares, and a receipt with an own order, a shared order and a discount. */
function groupOf(members: string[]): BreakdownGroup {
  const bigShares: PurchaseItem = {
    id: 'big',
    mode: 'custom',
    name: 'Big shares',
    amounts: Object.fromEntries(members.map((m) => [m, 5145.26])),
  };
  const bill: BillLine[] = [
    ...members.map((member): BillLine => ({ kind: 'order', member, name: '', amount: 1500 })),
    { kind: 'shared', members, name: 'Group platter', amount: 1700 },
    { kind: 'discount', members: [members[0]], name: 'Promo', amount: 1234.56 },
  ];
  const receipt: PurchaseItem = {
    id: 'receipt',
    mode: 'custom',
    name: 'Receipt',
    amounts: billAmounts(bill, members),
    bill,
  };
  const rows = [rowOf(bigShares), rowOf(receipt)];
  return {
    key: 'g1',
    date: '2026-11-16',
    payorMode: 'single',
    payors: [{ member: members[0], amount: sumMoney(rows.map((r) => r.total)) }],
    rows,
    totals: Object.fromEntries(
      members.map((m) => [m, sumMoney(rows.map((r) => r.shares[m] ?? 0))]),
    ),
    grandTotal: sumMoney(rows.map((r) => r.total)),
  };
}

const kind = (cell: Cell, base: object) => includes(cell.raw, base);

function cellsFor(memberCount: number, usable: number) {
  const members = membersOf(memberCount);
  const columns = computeColumnWidths(memberCount, usable);
  const cells = textCells(
    TransactionTable({ group: groupOf(members), members, columns, first: true }),
  );
  return { cells, columns };
}

/* --------------------------------- tests --------------------------------- */

describe('TransactionTable (T-PDF)', () => {
  it('lets no amount outgrow its column at 17 members', () => {
    const { cells, columns } = cellsFor(17, 761.89);
    const numeric = monoCells(cells);
    expect(numeric.length).toBeGreaterThan(0);
    for (const cell of numeric) {
      const width = Number(cell.style.width);
      expect(cell.text.length * 0.6 * Number(cell.style.fontSize)).toBeLessThanOrEqual(
        width - 6 + 1e-9,
      );
    }
    // Both widths are really in play, so the check isn't passing on one column alone.
    const widths = new Set(numeric.map((c) => c.style.width));
    expect(widths.has(columns.member)).toBe(true);
    expect(widths.has(columns.price)).toBe(true);
  });

  it('shrinks an item-row share that no longer fits, and keeps one that does', () => {
    const { cells } = cellsFor(17, 761.89);
    const item = monoCells(cells).filter((c) => kind(c, styles.cellNum));
    expect(item.find((c) => c.text === '5,145.26')?.style.fontSize).toBe(5.8);
    expect(item.find((c) => c.text === '1,600.00')?.style.fontSize).toBe(5.8);
  });

  it('keeps the sizes where the text fits, at 3 members', () => {
    const { cells } = cellsFor(3, 515.28);
    const mono = monoCells(cells);
    const itemAndTotal = mono.filter(
      (c) => kind(c, styles.cellNum) || kind(c, styles.totalCellNum),
    );
    expect(itemAndTotal.length).toBeGreaterThan(0);
    for (const cell of itemAndTotal) expect(cell.style.fontSize).toBe(7.5);
    const sub = mono.filter((c) => kind(c, styles.lineCellNum));
    expect(sub.length).toBeGreaterThan(0);
    for (const cell of sub) expect(cell.style.fontSize).toBe(7);
  });

  it('draws sub-rows in the darker text colour', () => {
    const { cells } = cellsFor(3, 515.28);
    const sub = cells.filter((c) => kind(c, styles.lineCell) || kind(c, styles.lineCellNum));
    expect(sub.length).toBeGreaterThan(0);
    for (const cell of sub) expect(cell.style.color).toBe(palette.text2);
  });

  it('prints an Equal Split item with adjustments as Subtotal, PWD and Service charge (AC-ES6.4)', () => {
    const item = equalExampleA();
    const members = Object.keys(item.amounts);
    const row = rowOf(item);
    const group: BreakdownGroup = {
      key: 'g1',
      date: '2026-12-02',
      payorMode: 'single',
      payors: [{ member: 'Ben', amount: row.total }],
      rows: [row],
      totals: row.shares,
      grandTotal: row.total,
    };
    const columns = computeColumnWidths(members.length, 515.28);
    const cells = textCells(TransactionTable({ group, members, columns, first: true }));
    const texts = cells.map((c) => c.text);
    expect(texts).toEqual(expect.arrayContaining(['Subtotal', 'PWD', 'Service charge']));
    // The minus sits inside Ana's column, and the price line shows each owner's part of it.
    expect(texts).toContain('−300.00');
    expect(texts).toContain('3,000.00');
    expect(texts).toContain('500.00');
    expect(texts.indexOf('Subtotal')).toBeLessThan(texts.indexOf('PWD'));
    expect(texts.indexOf('PWD')).toBeLessThan(texts.indexOf('Service charge'));
  });

  describe('page breaks', () => {
    type Node = ReactElement<{ style?: unknown; minPresenceAhead?: number; children?: ReactNode }>;

    const lineOf = (n: number): BillLine => ({
      kind: 'shared',
      members: ['A'],
      name: `Line ${n}`,
      amount: 10,
    });

    /** A group whose last item is a plain row, or a receipt with `lineCount` lines. */
    function lastItemGroup(lineCount: number): BreakdownGroup {
      const plain: PurchaseItem = {
        id: 'plain',
        mode: 'custom',
        name: 'Plain',
        amounts: { A: 10 },
      };
      const bill = Array.from({ length: lineCount }, (_, i) => lineOf(i));
      const last: PurchaseItem =
        lineCount === 0
          ? { id: 'last', mode: 'custom', name: 'Last', amounts: { A: 10 } }
          : { id: 'last', mode: 'custom', name: 'Last', amounts: billAmounts(bill, ['A']), bill };
      const rows = [rowOf(plain), rowOf(last)];
      return {
        key: 'g',
        date: '2026-11-16',
        payorMode: 'single',
        payors: [{ member: 'A', amount: 20 }],
        rows,
        totals: { A: 20 },
        grandTotal: 20,
      };
    }

    const render = (group: BreakdownGroup, first = false) =>
      TransactionTable({
        group,
        members: ['A'],
        columns: computeColumnWidths(1, 515.28),
        first,
      }) as Node;

    /** The wrapper's three children: the lead element, the anchor and the group. */
    function partsOf(group: BreakdownGroup, first = false) {
      const [wrapper] = Children.toArray(render(group, first).props.children) as Node[];
      const [lead, anchor, table] = Children.toArray(wrapper.props.children) as Node[];
      return { wrapper, lead, anchor, group: table };
    }

    /** Every View carrying a `minPresenceAhead` above zero, in document order. */
    const presenceViews = (node: Node) =>
      elementsOf(node, View).filter((el) => Number(el.props.minPresenceAhead) > 0);

    it('puts the anchor beside the group, so a break moves the whole group', () => {
      const { anchor, group } = partsOf(lastItemGroup(0));
      expect(anchor.props.style).toBe(styles.groupAnchor);
      expect(anchor.props.minPresenceAhead).toBeGreaterThan(0);
      expect(group.props.style).toBe(styles.tableGroup);
      // Inside the group, a break would leave the fixed header row behind.
      expect(elementsOf(group.props.children, View).map((el) => el.props.style)).not.toContain(
        styles.groupAnchor,
      );
      expect(presenceViews(group)).not.toContain(anchor);
    });

    it('holds the lead element, the anchor and the group in one wrapper', () => {
      // The wrapper is the only child at page level and carries no style or
      // presence; the anchor's presence is capped by this group's own end.
      const children = Children.toArray(render(lastItemGroup(0)).props.children) as Node[];
      expect(children).toHaveLength(1);
      const { wrapper, lead, anchor, group } = partsOf(lastItemGroup(0));
      expect(wrapper.props.style).toBeUndefined();
      expect(wrapper.props.minPresenceAhead).toBeUndefined();
      expect(Children.count(wrapper.props.children)).toBe(3);
      expect(lead.props.minPresenceAhead).toBeUndefined();
      expect(anchor.props.minPresenceAhead).toBeGreaterThan(0);
      expect(group.props.style).toBe(styles.tableGroup);
    });

    it('spaces groups with padding on a spacer, and leaves the first group without one', () => {
      // Padding, not height or margin: react-pdf zeroes padding on the part of a
      // node that continues on the next page, so a spacer cut by the page foot
      // leaves nothing at the top of the next page.
      expect(styles.groupGap.paddingTop).toBeGreaterThan(0);
      expect(styles.groupGap).not.toHaveProperty('height');
      expect(styles.groupGap).not.toHaveProperty('marginTop');
      expect(styles.groupGap).not.toHaveProperty('marginBottom');
      expect(partsOf(lastItemGroup(0), false).lead.props.style).toBe(styles.groupGap);
      expect(partsOf(lastItemGroup(0), true).lead.props.style).toBe(styles.groupAnchor);
    });

    it('puts no margin on the group, so its trailing margin cannot move it', () => {
      expect(styles.tableGroup).not.toHaveProperty('marginBottom');
      expect(styles.tableGroup).not.toHaveProperty('marginTop');
    });

    it('carries no presence on the group title', () => {
      const { group } = partsOf(lastItemGroup(0));
      const title = elementsOf(group.props.children, View).find(
        (el) => el.props.style === styles.groupHeader,
      );
      expect(title).toBeDefined();
      expect(title!.props.minPresenceAhead).toBeUndefined();
    });

    it.each([
      ['no receipt lines', 0, 'its item row'],
      ['one receipt line', 1, 'the wrapper holding the row and its line'],
      ['two or more receipt lines', 3, 'its last line'],
    ])('keeps the Total with the last row, for %s (%s)', (_label, lineCount) => {
      const { group } = partsOf(lastItemGroup(lineCount));
      const asked = presenceViews(group);
      // Exactly one element asks, and it is larger than the Total row's own height.
      expect(asked).toHaveLength(1);
      expect(asked[0].props.minPresenceAhead).toBeGreaterThanOrEqual(30);

      const views = elementsOf(group.props.children, View);
      const lineRows = views.filter(
        (el) => el.props.style && includes(el.props.style as never, styles.lineRow),
      );
      if (lineCount === 0) expect(includes(asked[0].props.style as never, styles.row)).toBe(true);
      else if (lineCount === 1) expect(asked[0].props.style).toBeUndefined();
      else expect(asked[0]).toBe(lineRows[lineRows.length - 1]);
    });

    it('never gives another row a presence of undefined', () => {
      // react-pdf reads the prop whenever the key exists, so undefined becomes NaN.
      for (const n of [0, 1, 3]) {
        const { group } = partsOf(lastItemGroup(n));
        for (const el of elementsOf(group.props.children, View)) {
          if ('minPresenceAhead' in el.props) {
            expect(el.props.minPresenceAhead).not.toBeUndefined();
          }
        }
      }
    });
  });
});
