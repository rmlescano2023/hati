import { Fragment } from 'react';
import { Text, View } from '@react-pdf/renderer';
import { styles } from './styles';
import { formatAmount, formatPdfMoney, formatLongDate, formatSignedAmount } from '../lib/format';
import { receiptRowLabel, receiptRows, type ReceiptRow } from '../lib/bill';
import { fitMonoFontSize, type ColumnWidths } from './layout';
import type { BreakdownGroup } from '../types';

type Props = {
  group: BreakdownGroup;
  members: string[];
  columns: ColumnWidths;
  /** The first group follows the payor matrix, which already leaves its own space below it. */
  first: boolean;
};

/**
 * A number cell's font size, shrunk only when the text would overflow its column (BR-CA35).
 * At 17 or more members a member column is 34pt, which "−300.00" doesn't fit at 7pt and
 * "5,145.26" doesn't fit at 7.5pt. 7.5 and 7 are the sizes `cellNum`/`totalCellNum` and
 * `lineCellNum` start from.
 */
const fitted = (text: string, width: number, size: number) => ({
  fontSize: fitMonoFontSize(text, width, size),
});

/** How far below a group's anchor must have room, so its title never sits alone at a page foot. */
const GROUP_PRESENCE = 110;

/**
 * Room the last row asks for below itself. It is larger than the Total row, and
 * react-pdf caps it at the end of the siblings that follow, so it means "the
 * Total must fit on this page too".
 */
const KEEP_WITH_TOTAL = 40;

/**
 * One date/payor group.
 *
 * Pagination contract (this is the v1.1.7 bug fix):
 * - the group container is left splittable (no `wrap={false}`), so a long table
 *   cuts across pages instead of jumping wholesale to the next one;
 * - only individual rows carry `wrap={false}`, so a row's cells never split;
 * - the header row is `fixed`, so it reprints at the top of each continuation;
 * - a zero-height anchor ahead of the group carries `minPresenceAhead`, so a
 *   group's title is never stranded at the bottom of a page and, when there is
 *   no room, the whole group moves to the next page together;
 * - the space between groups is padding on a spacer that leads each group, not a
 *   margin on the group, so a group that fits at the foot of a page is not moved
 *   for the sake of its trailing margin;
 * - the last printed row carries `minPresenceAhead` too, so a group's Total is
 *   never left alone at the top of a continuation page.
 */
export function TransactionTable({ group, members, columns, first }: Props) {
  return (
    <Fragment>
      {/*
       * Each group is one wrapper at page level that holds, in order, a lead
       * element, the anchor and the group. The anchor sits beside the group, not
       * inside it, on purpose. A break decided inside the group leaves the
       * group's `fixed` header row behind on the current page (react-pdf keeps
       * fixed children on both sides of a split), which strands a column header
       * at the foot of the page while the group's title and rows start on the
       * next. Only a break decided one level up, in the wrapper, moves the whole
       * group. The lead element also gives the rule a predecessor: react-pdf
       * skips a break for the first child of a container
       * (`breakingImprovesPresence` is false when nothing precedes it).
       *
       * The anchor is inside the wrapper, not at page level, because react-pdf
       * caps `minPresenceAhead` at the end of the siblings that follow. At page
       * level those are all the later groups, so every group, even one shorter
       * than GROUP_PRESENCE that fits, was moved whenever less than
       * GROUP_PRESENCE remained. Inside the wrapper the cap is this group's own
       * end, so a short group only asks for the room it needs.
       *
       * The gap between groups is `paddingTop` on the lead spacer, never a
       * margin on the group or a height or margin on the spacer. A margin on
       * the group counts toward its presence, so a group whose Total ended
       * within the margin of the page foot was moved whole. Padding is zeroed
       * where react-pdf splits a node, and a node with no fixed height lays out
       * to nothing, so a spacer cut by the page foot adds no blank space at the
       * top of the next page. The first group has no spacer, only a zero-height
       * lead, so the space after the payor matrix is unchanged.
       */}
      <View>
        <View style={first ? styles.groupAnchor : styles.groupGap} />
        <View style={styles.groupAnchor} minPresenceAhead={GROUP_PRESENCE} />
        <View style={styles.tableGroup}>
          <View style={styles.groupHeader}>
            <Text style={styles.groupDate}>{formatLongDate(group.date)}</Text>
            <View style={styles.payorRow}>
              {group.payorMode === 'single' || group.payors.length === 1 ? (
                <Text style={styles.payorBadge}>Paid by {group.payors[0]?.member ?? '—'}</Text>
              ) : (
                group.payors.map((p) => (
                  <Text style={styles.payorBadge} key={p.member}>
                    {p.member} {formatPdfMoney(p.amount)}
                  </Text>
                ))
              )}
            </View>
          </View>

          {/* `fixed` reprints this header on every page the group flows onto. */}
          <View style={styles.headRow} fixed>
            <Text style={[styles.headCell, { width: columns.item }]}>Item</Text>
            <Text style={[styles.headCell, { width: columns.price, textAlign: 'right' }]}>
              Price
            </Text>
            {members.map((m) => (
              <Text
                key={m}
                style={[styles.headCell, { width: columns.member, textAlign: 'right' }]}
              >
                {m}
              </Text>
            ))}
          </View>

          {group.rows.map((row, rowIndex) => {
            // The last printed element of the group keeps the Total with it. Which
            // element that is depends on the item: its own row, the wrapper holding
            // its row and only line, or its final line. `minPresenceAhead` must be
            // 0 rather than undefined where it doesn't apply, because react-pdf
            // reads the prop whenever the key is present.
            const isLastItem = rowIndex === group.rows.length - 1;
            const keepWithTotal = isLastItem ? KEEP_WITH_TOTAL : 0;

            // The receipt under the item, for an itemized item only (BR-CO14,
            // BR-CA34). Order names are printed as item names are.
            const lines = receiptRows(row.item);

            const itemRow = (
              <View
                style={lines ? [styles.row, { borderBottomWidth: 0 }] : styles.row}
                // Alone, an item row can't split; with lines it sits in the keep-together
                // wrapper below.
                wrap={false}
                minPresenceAhead={lines ? 0 : keepWithTotal}
              >
                <Text style={[styles.cell, { width: columns.item }]}>{row.item.name}</Text>
                <Text
                  style={[
                    styles.cellNum,
                    { width: columns.price },
                    fitted(formatAmount(row.total), columns.price, 7.5),
                  ]}
                >
                  {formatAmount(row.total)}
                </Text>
                {members.map((m) => {
                  const share = row.shares[m] ?? 0;
                  const text = share > 0 ? formatAmount(share) : '—';
                  return (
                    <Text
                      key={m}
                      style={[
                        styles.cellNum,
                        { width: columns.member },
                        share <= 0 ? styles.muted : {},
                        fitted(text, columns.member, 7.5),
                      ]}
                    >
                      {text}
                    </Text>
                  );
                })}
              </View>
            );

            if (!lines) return <Fragment key={row.item.id}>{itemRow}</Fragment>;

            /** An own order's price is in its member's column; the other rows print theirs here. */
            const price = (line: ReceiptRow) =>
              line.kind === 'order'
                ? ''
                : formatSignedAmount(line.kind === 'discount' ? -line.amount : line.amount);

            const lineRow = (line: ReceiptRow, i: number) => (
              <View
                key={`${row.item.id}:${i}`}
                style={
                  // The last line carries the rule an item row has, so an item and
                  // its lines read as one block, as on Breakdown.
                  i === lines.length - 1
                    ? [styles.lineRow, { borderBottomWidth: 1, borderBottomColor: '#f0efe9' }]
                    : styles.lineRow
                }
                wrap={false}
                minPresenceAhead={i === lines.length - 1 && lines.length > 1 ? keepWithTotal : 0}
              >
                <Text style={[styles.lineCell, { width: columns.item }]}>
                  {receiptRowLabel(line).text}
                </Text>
                <Text
                  style={[
                    styles.lineCellNum,
                    { width: columns.price },
                    fitted(price(line), columns.price, 7),
                  ]}
                >
                  {price(line)}
                </Text>
                {members.map((m) => {
                  const text = line.parts.has(m) ? formatSignedAmount(line.parts.get(m)!) : '';
                  return (
                    <Text
                      key={m}
                      style={[
                        styles.lineCellNum,
                        { width: columns.member },
                        fitted(text, columns.member, 7),
                      ]}
                    >
                      {text}
                    </Text>
                  );
                })}
              </View>
            );

            return (
              <Fragment key={row.item.id}>
                {/* The item row and its first line stay together, so an item is never
                stranded at the foot of a page; later lines may break onto the
                next page, under the repeated header (BR-CO15). */}
                <View wrap={false} minPresenceAhead={lines.length === 1 ? keepWithTotal : 0}>
                  {itemRow}
                  {lineRow(lines[0], 0)}
                </View>
                {lines.slice(1).map((line, i) => lineRow(line, i + 1))}
              </Fragment>
            );
          })}

          <View style={styles.totalRow} wrap={false}>
            <Text style={[styles.totalCell, { width: columns.item }]}>Total</Text>
            <Text
              style={[
                styles.totalCellNum,
                { width: columns.price },
                fitted(formatAmount(group.grandTotal), columns.price, 7.5),
              ]}
            >
              {formatAmount(group.grandTotal)}
            </Text>
            {members.map((m) => {
              const text = group.totals[m] > 0 ? formatAmount(group.totals[m]) : '—';
              return (
                <Text
                  key={m}
                  style={[
                    styles.totalCellNum,
                    { width: columns.member },
                    fitted(text, columns.member, 7.5),
                  ]}
                >
                  {text}
                </Text>
              );
            })}
          </View>
        </View>
      </View>
    </Fragment>
  );
}
