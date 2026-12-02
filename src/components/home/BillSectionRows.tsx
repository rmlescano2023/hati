import { Button } from '../shared/Button';
import { ClearableInput } from '../shared/ClearableInput';
import { OwnerGrid } from '../shared/OwnerGrid';
import { clipMoneyInput } from '../../lib/money';
import {
  ORDER_NAME_MAX,
  normaliseOrderName,
  type BillDraft,
  type BillSection,
} from '../../lib/orderLines';
// Custom Amounts and Equal Split draw the same rows, so they share one stylesheet: the rows look
// the same in both modes and keep the same 640px rules. DevSessionsBar does the same with
// DevToolsLauncher.module.css.
import styles from './CustomAmountFields.module.css';

export type BillSectionMeta = {
  section: BillSection;
  heading: string;
  /** The row's noun, lower case: "Remove shared order Gyoza". */
  noun: string;
  placeholder: string;
  /** What the amount box is called to a screen reader: a shared order has a price, the rest an amount. */
  amountWord: string;
  helper: string | null;
  /** The picker's group name: "Who shares Gyoza", "Who gets PWD". */
  who: string | null;
};

/** What each section of the receipt is called, in the form and to a screen reader. */
// Shared with both forms, which need the same names; a fast refresh of this file reloads them.
// eslint-disable-next-line react-refresh/only-export-components
export const BILL_SECTIONS: BillSectionMeta[] = [
  {
    section: 'shared',
    heading: 'Shared items',
    noun: 'shared item',
    placeholder: 'Sub-item name',
    amountWord: 'price',
    helper: null,
    who: 'shares',
  },
  {
    section: 'discounts',
    heading: 'Discounts',
    noun: 'discount',
    placeholder: 'Discount name',
    amountWord: 'amount',
    helper: 'Comes off the share of the people ticked.',
    who: 'gets',
  },
  {
    section: 'charges',
    heading: 'Charges',
    noun: 'charge',
    placeholder: 'Charge name',
    amountWord: 'amount',
    helper: 'Split equally across everyone in this item.',
    who: null,
  },
];

/** The id of a section's heading, which its wrapper is labelled by. */
// eslint-disable-next-line react-refresh/only-export-components
export const billSectionLabelId = (idPrefix: 'custom' | 'equal', section: BillSection) =>
  `${idPrefix}-${section}-label`;

type Props = {
  idPrefix: 'custom' | 'equal';
  meta: BillSectionMeta;
  rows: BillDraft[BillSection];
  /** Who is in the item, alphabetically: the people a row's picker offers. */
  picked: string[];
  hint: string | null;
  onRowChange: (
    section: BillSection,
    index: number,
    patch: { name?: string; amount?: string },
  ) => void;
  onRemoveRow: (section: BillSection, index: number) => void;
  onToggleRowEveryone: (section: 'shared' | 'discounts', index: number) => void;
  onToggleRowMember: (section: 'shared' | 'discounts', index: number, member: string) => void;
};

/** The inside of one shared item, discount or charge section: heading, helper, rows and hint. */
export function BillSectionRows({
  idPrefix,
  meta,
  rows,
  picked,
  hint,
  onRowChange,
  onRemoveRow,
  onToggleRowEveryone,
  onToggleRowMember,
}: Props) {
  const { section, heading, noun, placeholder, amountWord, helper, who } = meta;
  return (
    <>
      <span id={billSectionLabelId(idPrefix, section)} className={styles.sectionLabel}>
        {heading}
      </span>
      {helper && <p className={styles.helper}>{helper}</p>}
      {rows.map((row, i) => {
        const rowName = normaliseOrderName(row.name);
        const n = i + 1;
        return (
          <div className={styles.billRow} key={row.key}>
            <div className={styles.line}>
              <ClearableInput
                id={`${idPrefix}-${section}-${n}-name`}
                type="text"
                clearLabel={`Clear ${noun} ${n} name`}
                compactClear
                maxLength={ORDER_NAME_MAX}
                placeholder={placeholder}
                aria-label={`${noun[0].toUpperCase()}${noun.slice(1)} ${n} name`}
                value={row.name}
                onChange={(e) => onRowChange(section, i, { name: e.target.value })}
              />
              <ClearableInput
                type="number"
                className={styles.priceBox}
                clearLabel={`Clear ${noun} ${n} ${amountWord}`}
                compactClear
                min="0"
                step="0.01"
                placeholder="0.00"
                aria-label={`${noun[0].toUpperCase()}${noun.slice(1)} ${n} ${amountWord}`}
                value={row.amount}
                onChange={(e) =>
                  onRowChange(section, i, { amount: clipMoneyInput(e.target.value) })
                }
              />
              <Button
                variant="icon"
                title={`Remove ${noun}`}
                aria-label={rowName ? `Remove ${noun} ${rowName}` : `Remove ${noun}`}
                onClick={() => onRemoveRow(section, i)}
              >
                ×
              </Button>
            </div>
            {'everyone' in row && section !== 'charges' && (
              <div
                className={styles.rowPicker}
                role="group"
                aria-label={rowName ? `Who ${who} ${rowName}` : `Who ${who} ${noun} ${n}`}
              >
                <OwnerGrid
                  members={picked}
                  selected={row.members}
                  allSelected={row.everyone}
                  onToggleAll={() => onToggleRowEveryone(section, i)}
                  onToggle={(m) => onToggleRowMember(section, i, m)}
                  allLabel="Everyone"
                />
              </div>
            )}
          </div>
        );
      })}
      {hint && <p className={styles.lineHint}>{hint}</p>}
    </>
  );
}
