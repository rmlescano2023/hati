import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { Link, Path, Svg, View } from '@react-pdf/renderer';
import { InviteBlock, OwedMatrixSection, SoaDocument } from './SoaDocument';
import { NetBalancesSection } from './SettlementSection';
import { HowToPaySection } from './HowToPaySection';
import { breakdownPage } from './layout';
import { elementsOf, flatten, includes, monoCells, textCells } from './pdfTree.testutil';
import { styles } from './styles';
import { encodeQr, qrPath } from '../lib/qr';
import { QR_GOLDEN } from '../lib/qr.fixtures';
import type { OwedMatrix, PayMethod, PayTo } from '../types';

/* ------------------------------- fixtures -------------------------------- */

const membersOf = (n: number) =>
  Array.from({ length: n }, (_, i) => `P${String(i + 1).padStart(2, '0')}`);

/** P01 is owed 13,945.67 by everyone, and P02 is owed 1,600.00 by everyone but P01. */
function matrixOf(members: string[], extra: OwedMatrix = {}): OwedMatrix {
  const matrix: OwedMatrix = { P01: {}, P02: {}, ...extra };
  for (const m of members) {
    if (m !== 'P01') matrix.P01[m] = 13945.67;
    if (m !== 'P02' && m !== 'P01') matrix.P02[m] = 1600;
  }
  return matrix;
}

function matrixCells(memberCount: number, extra: OwedMatrix = {}) {
  const members = membersOf(memberCount);
  const usableWidth = breakdownPage(memberCount).usableWidth;
  const width = (usableWidth - 92) / memberCount;
  const cells = textCells(
    OwedMatrixSection({ matrix: matrixOf(members, extra), members, usableWidth }),
  );
  return { cells, width };
}

/* --------------------------------- tests --------------------------------- */

describe('OwedMatrixSection (M-PDF)', () => {
  it('shrinks an amount that would run into the next column, at 16 members', () => {
    const { cells, width } = matrixCells(16);
    const mono = monoCells(cells);
    expect(mono.length).toBeGreaterThan(0);
    for (const cell of mono) {
      expect(cell.text.length * 0.6 * Number(cell.style.fontSize)).toBeLessThanOrEqual(
        width - 6 + 1e-9,
      );
    }
    expect(mono.find((c) => c.text === '13,945.67')?.style.fontSize).toBe(6.6);
    expect(mono.find((c) => c.text === '1,600.00')?.style.fontSize).toBe(7.4);
  });

  it('keeps full size at 17 members, on A3, and fits a seven-digit amount', () => {
    const { cells } = matrixCells(17, { P03: { P04: 1234567.89 } });
    const mono = monoCells(cells);
    expect(mono.find((c) => c.text === '13,945.67')?.style.fontSize).toBe(7.5);
    expect(mono.find((c) => c.text === '1,600.00')?.style.fontSize).toBe(7.5);
    expect(mono.find((c) => c.text === '1,234,567.89')?.style.fontSize).toBe(7.4);
  });

  it('keeps every amount at 7.5pt at 3 members', () => {
    const { cells } = matrixCells(3);
    const mono = monoCells(cells);
    expect(mono.length).toBeGreaterThan(0);
    for (const cell of mono) expect(cell.style.fontSize).toBe(7.5);
  });

  it('leaves the header names as they are (D1)', () => {
    const { cells } = matrixCells(16);
    const heads = cells.filter((c) => includes(c.raw, styles.headCell));
    expect(heads.length).toBe(17);
    for (const head of heads) expect(head.style.fontSize).toBe(styles.headCell.fontSize);
  });
});

describe('SoaDocument pages (P-PDF)', () => {
  const pagesFor = (memberCount: number) => {
    const doc = SoaDocument({ members: membersOf(memberCount), records: [], name: null });
    return Children.toArray(doc.props.children) as ReactElement<{
      size: string;
      orientation?: string;
    }>[];
  };

  it('keeps the first page portrait A4 and the breakdown landscape A4 at 16 members', () => {
    const [first, second] = pagesFor(16);
    expect(first.props.size).toBe('A4');
    expect(first.props.orientation).toBeUndefined();
    expect(second.props.size).toBe('A4');
    expect(second.props.orientation).toBe('landscape');
  });

  it('moves the breakdown to landscape A3 at 17 members', () => {
    const [first, second] = pagesFor(17);
    expect(first.props.size).toBe('A4');
    expect(first.props.orientation).toBeUndefined();
    expect(second.props.size).toBe('A3');
    expect(second.props.orientation).toBe('landscape');
  });

  it('keeps the breakdown portrait A4 at 5 members', () => {
    const second = pagesFor(5)[1];
    expect(second.props.size).toBe('A4');
    expect(second.props.orientation).toBe('portrait');
  });
});

describe('the invite block (US-31, US-33)', () => {
  // The golden 84-byte link: version 5, so a 37-module symbol and a 45-unit viewBox with its border.
  const url = QR_GOLDEN[2].text;

  const pageOne = (inviteUrl?: string) => {
    const doc = SoaDocument({ members: ['Ana', 'Ben'], records: [], name: null, inviteUrl });
    const [first, second] = Children.toArray(doc.props.children) as ReactElement<{
      children: unknown;
    }>[];
    return {
      first: Children.toArray(first.props.children as never) as ReactElement<{ url?: string }>[],
      second: Children.toArray(second.props.children as never),
    };
  };
  const names = (children: ReactElement[]) =>
    children.map((c) => (typeof c.type === 'function' ? c.type.name : String(c.type)));

  it('puts the block on page 1 between the header and Final Settlement (AC-31.1)', () => {
    const { first } = pageOne(url);
    expect(names(first)).toEqual([
      'DocHeader',
      'InviteBlock',
      'SettlementSection',
      'NetBalancesSection',
      'Footer',
    ]);
    expect(first[1].type).toBe(InviteBlock);
    expect(first[1].props.url).toBe(url);
  });

  it('adds nothing without an invite link, and leaves page 2 as it was (AC-33.1, AC-33.2, AC-31.5)', () => {
    const without = pageOne();
    expect(names(without.first)).toEqual([
      'DocHeader',
      'SettlementSection',
      'NetBalancesSection',
      'Footer',
    ]);
    expect(pageOne(url).second).toEqual(without.second);
  });

  it('draws the QR and prints the link, both as links to the invite (AC-31.2, BR-Q1)', () => {
    const tree = InviteBlock({ url });
    const links = elementsOf(tree, Link);
    expect(links).toHaveLength(2);
    for (const link of links) expect(link.props.src).toBe(url);

    const svgs = elementsOf(tree, Svg);
    expect(svgs).toHaveLength(1);
    expect(svgs[0].props.width).toBe(96);
    expect(svgs[0].props.height).toBe(96);
    expect(svgs[0].props.viewBox).toBe('0 0 45 45');
    const paths = elementsOf(svgs[0], Path);
    expect(paths).toHaveLength(1);
    expect(paths[0].props.d).toBe(qrPath(encodeQr(url)));
  });

  it('carries the copy and prints the link in the mono face, in lines that fit the column', () => {
    const cells = textCells(InviteBlock({ url }));
    const texts = cells.map((c) => c.text);
    expect(texts).toContain('Track what you owe on Hati');
    expect(texts).toContain('Scan with your phone camera, or open:');
    const mono = monoCells(cells);
    expect(mono).toHaveLength(1);
    expect(mono[0].text.replace(/\n/g, '')).toBe(url);
    for (const line of mono[0].text.split('\n')) expect(line.length).toBeLessThanOrEqual(72);
  });

  it('breaks the longest link a vercel.app host can make into two lines', () => {
    const base = 'https://.example.app/?join=Zx9_Qk-3VbT0aLmN4pRsWw';
    const longest = base.replace('https://', `https://${'h'.repeat(111 - base.length)}`);
    expect(longest).toHaveLength(111);
    const mono = monoCells(textCells(InviteBlock({ url: longest })));
    const lines = mono[0].text.split('\n');
    expect(lines).toHaveLength(2);
    for (const line of lines) expect(line.length).toBeLessThanOrEqual(72);
  });
});

describe('the payment due date (AC-2.1 to AC-2.3, AC-2.6)', () => {
  const build = (dueDate?: string | null) =>
    SoaDocument({ members: ['Ana', 'Ben'], records: [], name: null, dueDate });
  const pages = (doc: ReturnType<typeof build>) =>
    Children.toArray(doc.props.children) as ReactElement<{ children: unknown }>[];
  /** Page 1's header, expanded: components aren't expanded by the tree helpers. */
  const header = (doc: ReturnType<typeof build>) => {
    const [first] = Children.toArray(pages(doc)[0].props.children as never) as ReactElement<
      Record<string, unknown>
    >[];
    return (first.type as (props: unknown) => ReactElement)(first.props);
  };

  it('prints PAYMENT DUE and the long date under the grand total, in the header styles', () => {
    const cells = textCells(header(build('2026-12-15')));
    const labels = cells.map((c) => c.text);
    expect(labels.slice(-4)).toEqual([
      'Grand Total',
      expect.any(String),
      'Payment Due',
      'December 15, 2026',
    ]);
    const label = cells.find((c) => c.text === 'Payment Due')!;
    expect(includes(label.raw, styles.headerLabel)).toBe(true);
    expect(label.style.marginTop).toBe(8);
    const value = cells.find((c) => c.text === 'December 15, 2026')!;
    expect(includes(value.raw, styles.headerValue)).toBe(true);
  });

  it('prints nothing for no date, null or absent, and is never red', () => {
    for (const none of [undefined, null]) {
      const texts = textCells(header(build(none))).map((c) => c.text);
      expect(texts).not.toContain('Payment Due');
    }
    const cells = textCells(header(build('2026-12-15')));
    for (const cell of cells.filter(
      (c) => c.text.includes('Payment Due') || c.text === 'December 15, 2026',
    )) {
      expect(JSON.stringify(cell.style)).not.toMatch(/danger|f09287/i);
    }
  });

  it('leaves page 2 and the document title as they are', () => {
    expect(pages(build('2026-12-15'))[1]).toEqual(pages(build())[1]);
    expect(build('2026-12-15').props.title).toBe(build().props.title);
  });
});

describe('NetBalancesSection (owner feedback round 11)', () => {
  const grid = (count: number) => {
    const section = NetBalancesSection({
      balances: membersOf(count).map((member) => ({ member, amount: 10 })),
    });
    // The section's children are the title and then the grid of cards.
    const children = Children.toArray(section.props.children as never);
    return children.find(
      (c): c is ReactElement<{ children: unknown; style: never }> =>
        isValidElement(c) && c.type === View,
    )!;
  };

  it('centres the cards on the page, so a short or wrapped last row is centred', () => {
    const style = flatten(grid(3).props.style);
    expect(style.justifyContent).toBe('center');
    expect(style.flexDirection).toBe('row');
    expect(style.flexWrap).toBe('wrap');
  });

  it('keeps the cards a quarter of the row wide, one per member', () => {
    expect(flatten(styles.netCard).width).toBe('25%');
    expect(Children.count(grid(5).props.children as never)).toBe(5);
  });
});

describe('How to pay (AC-F1.22 to AC-F1.28a)', () => {
  const PAYLOAD =
    '00020101021127580012com.p2pqrpay0111GXCHPHM2XXX0208999644030411091712345675204601653036085802PH5914JUAN DELA CRUZ6006MANILA6304FA33';
  const wallet: PayMethod = {
    id: 'pm_1',
    type: 'ewallet',
    provider: 'gcash',
    accountName: 'Ana Reyes',
    mobile: '09171234567',
  };
  const bank: PayMethod = {
    id: 'pm_2',
    type: 'bank',
    bank: 'BPI',
    accountName: 'Ana Reyes',
    accountNumber: '123456789012',
  };
  const qr: PayMethod = {
    id: 'pm_3',
    type: 'qr',
    label: 'My QR',
    accountName: 'Juan Dela Cruz',
    qr: PAYLOAD,
  };
  const payTo: PayTo = [
    { member: 'Ana', methods: [wallet, bank] },
    { member: 'Dino', methods: [qr] },
  ];

  const pageOne = (payTo?: PayTo | null) => {
    const doc = SoaDocument({ members: ['Ana', 'Ben'], records: [], name: null, payTo });
    const [first, second] = Children.toArray(doc.props.children) as ReactElement<{
      children: unknown;
    }>[];
    return {
      first: Children.toArray(first.props.children as never) as ReactElement[],
      second: Children.toArray(second.props.children as never),
    };
  };
  const names = (children: ReactElement[]) =>
    children.map((c) => (typeof c.type === 'function' ? c.type.name : String(c.type)));

  it('prints nothing for none, and page 1 is as it was (AC-F1.26)', () => {
    for (const none of [undefined, null, []]) {
      expect(names(pageOne(none).first)).toEqual([
        'DocHeader',
        'SettlementSection',
        'NetBalancesSection',
        'Footer',
      ]);
    }
    expect(pageOne(payTo).second).toEqual(pageOne().second);
  });

  it('follows Net Balances on page 1', () => {
    expect(names(pageOne(payTo).first)).toEqual([
      'DocHeader',
      'SettlementSection',
      'NetBalancesSection',
      'HowToPaySection',
      'Footer',
    ]);
  });

  /** The section with its own inner components (not react-pdf's) expanded, so the tree helpers see through them. */
  const expand = (node: ReactNode): ReactNode => {
    if (Array.isArray(node)) return node.map(expand);
    if (!isValidElement(node)) return node;
    const el = node as ReactElement<{ children?: ReactNode }>;
    if (typeof el.type === 'function' && ['ReceiverBlock', 'MethodRow'].includes(el.type.name)) {
      return expand((el.type as (props: unknown) => ReactNode)(el.props));
    }
    return cloneElement(el, undefined, ...Children.toArray(expand(el.props.children) as never));
  };
  const section = () => expand(HowToPaySection({ payTo })) as ReactElement<{ children: unknown }>;
  const cells = textCells(section());
  const texts = cells.map((c) => c.text);

  it('has the heading, the intro and the receivers in order', () => {
    expect(texts.slice(0, 2)).toEqual([
      'How to pay',
      'Pay each person you owe using their details below. The Final Settlement above says who and how much.',
    ]);
    expect(texts.indexOf('Ana')).toBeLessThan(texts.indexOf('Dino'));
  });

  it('tags Preferred only where there are two or more methods (AC-F1.23)', () => {
    expect(texts.filter((t) => t === 'Preferred')).toHaveLength(1);
    expect(texts.indexOf('Preferred')).toBeLessThan(texts.indexOf('Dino'));
  });

  it('prints the numbers in full, grouped, in the mono face (AC-F1.25)', () => {
    expect(texts).toContain('0917 123 4567');
    expect(texts).toContain('1234 5678 9012');
    expect(texts).toContain('BPI');
    expect(texts).toContain('GCash');
    expect(texts).toContain('Bank transfer');
    expect(texts).toContain('QR · My QR');
    expect(monoCells(cells).map((c) => c.text)).toEqual(['0917 123 4567', '1234 5678 9012']);
    expect(texts.join(' ')).not.toContain('•');
  });

  it('draws a QR method as the QR itself, 110pt square (AC-F1.24)', () => {
    const svgs = elementsOf(section(), Svg);
    expect(svgs).toHaveLength(1);
    expect(svgs[0].props.width).toBe(110);
    expect(svgs[0].props.height).toBe(110);
    const matrix = encodeQr(PAYLOAD);
    expect(svgs[0].props.viewBox).toBe(`0 0 ${matrix.length + 8} ${matrix.length + 8}`);
    expect(elementsOf(svgs[0], Path)[0].props.d).toBe(qrPath(matrix));
  });

  it('keeps each receiver whole, and the heading with the first receiver (AC-F1.27)', () => {
    const whole = section();
    const [lead, ...rest] = Children.toArray(whole.props.children as never) as ReactElement<{
      wrap?: boolean;
      children: unknown;
    }>[];
    expect(lead.props.wrap).toBe(false);
    expect(textCells(lead).map((c) => c.text)).toContain('How to pay');
    expect(textCells(lead).map((c) => c.text)).toContain('Ana');
    expect(rest).toHaveLength(1);
    const blocks = elementsOf(whole, View).filter((v) =>
      includes(v.props.style as never, styles.payBlock),
    );
    expect(blocks).toHaveLength(2);
    for (const block of blocks) expect(block.props.wrap).toBe(false);
  });

  it('prints no amount', () => {
    expect(texts.join(' ')).not.toMatch(/₱|\d,\d{3}\.\d{2}/);
  });
});
