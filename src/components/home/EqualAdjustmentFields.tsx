import { Button } from '../shared/Button';
import { formatMoney, formatSignedMoney } from '../../lib/format';
import type { BillDraft, BillSection, EqualDraftView } from '../../lib/orderLines';
import { BILL_SECTIONS, BillSectionRows, billSectionLabelId } from './BillSectionRows';
// The sections, the "+ Add" row and the footer look the same in both modes, so they share
// Custom Amounts' stylesheet and its 640px rules (see BillSectionRows).
import customStyles from './CustomAmountFields.module.css';
import styles from './EqualAdjustmentFields.module.css';

type Props = {
  /** The ticked owners, alphabetically. */
  picked: string[];
  bill: BillDraft;
  view: EqualDraftView;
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

/**
 * Equal Split's discounts and charges, the Shares list and the receipt's figures (BR-ES12 to
 * BR-ES19). A fragment, so each part is a direct child of the form's column and nothing is added
 * to the page while there is nothing to show. None of it carries a `data-tour`: the guide's
 * targets stay on Custom Amounts' elements.
 */
export function EqualAdjustmentFields({
  picked,
  bill,
  view,
  onAddBillRow,
  onBillRowChange,
  onRemoveBillRow,
  onToggleRowEveryone,
  onToggleRowMember,
}: Props) {
  const hints = { discounts: view.discountHint, charges: view.chargeHint } as const;
  const held = view.floorHint !== null;

  return (
    <>
      {BILL_SECTIONS.filter((meta) => meta.section !== 'shared').map((meta) => {
        const { section } = meta;
        const rows = bill[section];
        if (rows.length === 0) return null;
        return (
          <div
            className={customStyles.billSection}
            role="group"
            aria-labelledby={billSectionLabelId('equal', section)}
            key={section}
          >
            <BillSectionRows
              idPrefix="equal"
              meta={meta}
              rows={rows}
              picked={picked}
              hint={hints[section as keyof typeof hints]}
              onRowChange={onBillRowChange}
              onRemoveRow={onRemoveBillRow}
              onToggleRowEveryone={onToggleRowEveryone}
              onToggleRowMember={onToggleRowMember}
            />
          </div>
        );
      })}

      {picked.length > 0 && (
        <div className={customStyles.addRow}>
          <Button variant="ghost" size="sm" onClick={() => onAddBillRow('discounts')}>
            + Add discount
          </Button>
          <Button variant="ghost" size="sm" onClick={() => onAddBillRow('charges')}>
            + Add charge
          </Button>
        </div>
      )}

      {view.adjusted && picked.length > 0 && (
        <div className={styles.shares}>
          <span id="equal-shares-label" className={customStyles.sectionLabel}>
            Shares
          </span>
          <ul className={styles.shareList} aria-labelledby="equal-shares-label">
            {picked.map((m) => (
              <li className={styles.share} key={m}>
                <span aria-hidden="true">{m} </span>
                <span
                  className={`${styles.shareValue} ${view.shares[m] < 0 ? styles.negative : ''}`}
                >
                  <span className="visually-hidden">{m}&apos;s share </span>
                  {formatSignedMoney(view.shares[m])}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {view.floorHint && <p className={customStyles.lineHint}>{view.floorHint}</p>}

      {view.adjusted && (
        <div className={customStyles.totals}>
          <div className={customStyles.figure}>
            <span>Subtotal</span>
            <span className={customStyles.figureValue}>{formatMoney(view.subtotal)}</span>
          </div>
          {view.discounts > 0 && (
            <div className={customStyles.figure}>
              <span>Discounts</span>
              <span className={customStyles.figureValue}>{formatSignedMoney(-view.discounts)}</span>
            </div>
          )}
          {view.charges > 0 && (
            <div className={customStyles.figure}>
              <span>Charges</span>
              <span className={customStyles.figureValue}>{formatMoney(view.charges)}</span>
            </div>
          )}
          <div className={customStyles.footer}>
            <span>Total</span>
            <span className={`${customStyles.sum} ${held ? customStyles.held : ''}`}>
              {formatSignedMoney(view.total)}
            </span>
          </div>
        </div>
      )}
    </>
  );
}
