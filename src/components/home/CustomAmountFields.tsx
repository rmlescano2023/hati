import { Button } from '../shared/Button';
import { ClearableInput } from '../shared/ClearableInput';
import { OwnerGrid } from '../shared/OwnerGrid';
import { BILL_SECTIONS, BillSectionRows, billSectionLabelId } from './BillSectionRows';
import { formatMoney, formatSignedMoney } from '../../lib/format';
import { clipMoneyInput } from '../../lib/money';
import {
  ORDER_NAME_MAX,
  hasBillRows,
  linesOf,
  normaliseOrderName,
  type BillDraft,
  type BillDraftView,
  type BillSection,
  type LineDraft,
  type LinesDraft,
} from '../../lib/orderLines';
import styles from './CustomAmountFields.module.css';

const sectionHint = (view: BillDraftView, section: BillSection) =>
  section === 'shared'
    ? view.sharedHint
    : section === 'discounts'
      ? view.discountHint
      : view.chargeHint;

/** Under Total Amount while it follows Entered (bill-ux-polish-2 item 2), and Fill Remainder's tooltip then. */
const FOLLOW_NOTE = 'Matches Entered. Type a total to use Fill Remainder.';

type Props = {
  members: string[];
  /** The target total the picked members' lines should add up to. */
  totalAmount: string;
  /** True while Total Amount follows Entered after Edit (`ItemDraft.totalFollows`). */
  totalFollows: boolean;
  onTotalAmountChange: (raw: string) => void;
  onFillRemainder: () => void;
  owners: Record<string, boolean>;
  allSelected: boolean;
  onToggleAll: () => void;
  onToggleOwner: (member: string) => void;
  /** Who is in the item, alphabetically; each gets a block of order lines. */
  picked: string[];
  lines: LinesDraft;
  onLineChange: (
    member: string,
    index: number,
    patch: Partial<Pick<LineDraft, 'name' | 'price'>>,
  ) => void;
  onAddLine: (member: string) => void;
  onRemoveLine: (member: string, index: number) => void;
  /** Sum of the picked members' priced lines. */
  enteredTotal: number;
  blankCount: number;
  remainder: number;
  /** The first order with a name and no price, or null. */
  missingPrice: string | null;
  /** The shared orders, discounts and charges as typed. */
  bill: BillDraft;
  /** Each member's share and the receipt's figures and hints. */
  billView: BillDraftView;
  onAddBillRow: (section: BillSection) => void;
  onBillRowChange: (
    section: BillSection,
    index: number,
    patch: { name?: string; amount?: string },
  ) => void;
  onRemoveBillRow: (section: BillSection, index: number) => void;
  onToggleRowEveryone: (section: 'shared' | 'discounts', index: number) => void;
  onToggleRowMember: (section: 'shared' | 'discounts', index: number, member: string) => void;
};

export function CustomAmountFields({
  members,
  totalAmount,
  totalFollows,
  onTotalAmountChange,
  onFillRemainder,
  owners,
  allSelected,
  onToggleAll,
  onToggleOwner,
  picked,
  lines,
  onLineChange,
  onAddLine,
  onRemoveLine,
  enteredTotal,
  blankCount,
  remainder,
  missingPrice,
  bill,
  billView,
  onAddBillRow,
  onBillRowChange,
  onRemoveBillRow,
  onToggleRowEveryone,
  onToggleRowMember,
}: Props) {
  if (members.length === 0) {
    return <p className={styles.hint}>Add group members first.</p>;
  }

  const target = Number.parseFloat(totalAmount);
  const hasTarget = Number.isFinite(target) && target > 0;
  const mismatch = hasTarget && Math.abs(target - enteredTotal) >= 0.01;
  const canFill = hasTarget && blankCount > 0 && remainder > 0;
  // Each member's share shows beside their name once there is any shared order,
  // discount or charge row (BR-CA31).
  const showShares = hasBillRows(bill);
  // One block carries the guide's sub-items target. It's the first with two or more sub-items,
  // so it's one element on screen, and in the practice receipt it's Ben's.
  const tourBlock = picked.find((m) => linesOf(lines, m).length > 1);

  // While the floor hint blocks Add Item, Entered isn't a total yet, so it goes
  // quiet and the hint above is the one warning on the screen.
  const held = billView.floorHint !== null;

  const footerLine = (
    <div className={styles.footer}>
      <span>Entered</span>
      <span className={`${styles.sum} ${held ? styles.held : mismatch ? styles.mismatch : ''}`}>
        {formatMoney(enteredTotal)}
      </span>
      {mismatch && (
        <span className={held ? styles.held : styles.mismatch}>of {formatMoney(target)}</span>
      )}
    </div>
  );
  // With a discount or a charge the receipt's figures sit above Entered, each on
  // its own right-aligned line (BR-CA30); otherwise Entered stands alone as before.
  const footer =
    billView.discounts > 0 || billView.charges > 0 ? (
      <div className={styles.totals} data-tour="custom-figures">
        <div className={styles.figure}>
          <span>Subtotal</span>
          <span className={styles.figureValue}>{formatMoney(billView.subtotal)}</span>
        </div>
        {billView.discounts > 0 && (
          <div className={styles.figure}>
            <span>Discounts</span>
            <span className={styles.figureValue}>{formatSignedMoney(-billView.discounts)}</span>
          </div>
        )}
        {billView.charges > 0 && (
          <div className={styles.figure}>
            <span>Charges</span>
            <span className={styles.figureValue}>{formatMoney(billView.charges)}</span>
          </div>
        )}
        {footerLine}
      </div>
    ) : (
      footerLine
    );

  return (
    <div className={styles.wrap}>
      <div className={styles.totalGroup} data-tour="custom-total">
        <div className={styles.topRow}>
          <div className={`${styles.field} ${styles.totalField}`}>
            <label htmlFor="custom-total">Total Amount (₱)</label>
            <ClearableInput
              id="custom-total"
              clearLabel="Clear total amount"
              type="number"
              min="0"
              step="0.01"
              placeholder="0.00"
              aria-describedby={totalFollows ? 'custom-total-follows' : undefined}
              value={totalAmount}
              onChange={(e) => onTotalAmountChange(clipMoneyInput(e.target.value))}
            />
          </div>
          <Button
            onClick={onFillRemainder}
            disabled={!canFill}
            title={
              canFill
                ? `Split ${formatMoney(remainder)} across ${blankCount} blank member${
                    blankCount === 1 ? '' : 's'
                  }`
                : totalFollows
                  ? FOLLOW_NOTE
                  : 'Enter a total amount and leave at least one member blank'
            }
          >
            Fill Remainder
          </Button>
        </div>
        {totalFollows && (
          <p id="custom-total-follows" className={styles.helper}>
            {FOLLOW_NOTE}
          </p>
        )}
      </div>

      <div className={styles.field} data-tour="who-in-item">
        <label>Who&apos;s in this item</label>
        <OwnerGrid
          members={members}
          selected={owners}
          allSelected={allSelected}
          onToggleAll={onToggleAll}
          onToggle={onToggleOwner}
        />
      </div>

      <div className={styles.blocks}>
        {picked.map((m) => {
          const memberLines = linesOf(lines, m);
          return (
            <div
              className={styles.block}
              key={m}
              data-tour={m === tourBlock ? 'sub-items' : undefined}
            >
              {showShares ? (
                <div className={styles.blockHead}>
                  <span className={styles.blockName}>{m}</span>
                  <span
                    className={`${styles.share} ${billView.shares[m] < 0 ? styles.negative : ''}`}
                  >
                    <span className="visually-hidden">{m}&apos;s share </span>
                    {Object.hasOwn(billView.shares, m)
                      ? formatSignedMoney(billView.shares[m])
                      : '—'}
                  </span>
                </div>
              ) : (
                <span className={styles.blockName}>{m}</span>
              )}
              {memberLines.map((line, i) => {
                const orderName = normaliseOrderName(line.name);
                return (
                  <div className={styles.line} key={line.key}>
                    <ClearableInput
                      type="text"
                      clearLabel={`Clear ${m}'s order ${i + 1} name`}
                      compactClear
                      maxLength={ORDER_NAME_MAX}
                      placeholder="Sub-item name"
                      aria-label={`${m}'s order ${i + 1} name`}
                      value={line.name}
                      onChange={(e) => onLineChange(m, i, { name: e.target.value })}
                    />
                    <ClearableInput
                      type="number"
                      className={styles.priceBox}
                      clearLabel={`Clear ${m}'s order ${i + 1} price`}
                      compactClear
                      min="0"
                      step="0.01"
                      placeholder="0.00"
                      aria-label={`${m}'s order ${i + 1} price`}
                      value={line.price}
                      onChange={(e) =>
                        onLineChange(m, i, { price: clipMoneyInput(e.target.value) })
                      }
                    />
                    {/* A member always keeps one line, so a lone line has no ×. */}
                    {memberLines.length > 1 && (
                      <Button
                        variant="icon"
                        title="Remove order"
                        aria-label={
                          orderName ? `Remove ${m}'s order ${orderName}` : `Remove ${m}'s order`
                        }
                        onClick={() => onRemoveLine(m, i)}
                      >
                        ×
                      </Button>
                    )}
                  </div>
                );
              })}
              <Button
                variant="ghost"
                size="sm"
                className={styles.addOrder}
                aria-label={`Add sub-item for ${m}`}
                onClick={() => onAddLine(m)}
              >
                + Add sub-item
              </Button>
            </div>
          );
        })}
      </div>

      {missingPrice !== null && (
        <p className={styles.lineHint}>Add a price for {missingPrice} or remove it</p>
      )}

      {BILL_SECTIONS.map((meta) => {
        const { section } = meta;
        const rows = bill[section];
        if (rows.length === 0) return null;
        return (
          <div
            className={styles.billSection}
            role="group"
            aria-labelledby={billSectionLabelId('custom', section)}
            key={section}
            data-tour={`bill-${section}`}
          >
            <BillSectionRows
              idPrefix="custom"
              meta={meta}
              rows={rows}
              picked={picked}
              hint={sectionHint(billView, section)}
              onRowChange={onBillRowChange}
              onRemoveRow={onRemoveBillRow}
              onToggleRowEveryone={onToggleRowEveryone}
              onToggleRowMember={onToggleRowMember}
            />
          </div>
        );
      })}

      {picked.length > 0 && (
        <div className={styles.addRow}>
          <Button variant="ghost" size="sm" onClick={() => onAddBillRow('shared')}>
            + Add shared item
          </Button>
          <Button variant="ghost" size="sm" onClick={() => onAddBillRow('discounts')}>
            + Add discount
          </Button>
          <Button variant="ghost" size="sm" onClick={() => onAddBillRow('charges')}>
            + Add charge
          </Button>
        </div>
      )}

      {billView.floorHint && <p className={styles.lineHint}>{billView.floorHint}</p>}

      {footer}
    </div>
  );
}
