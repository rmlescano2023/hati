import { groupRecordsForBreakdown } from './calculations.js';
import { billAmounts, equalSplitOf } from './bill.js';
import { compareNames } from './format.js';
import type {
  BillLine,
  PayorContribution,
  PayorMode,
  PurchaseItem,
  PurchaseRecord,
} from '../types';

/** One saved item, addressed the way Breakdown addresses it. */
export type ItemRef = { recordId: string; itemId: string };

/** One heading in the dialog: a Breakdown card's date and payors, with its offerable items. */
export type IncludeGroup = {
  /** The Breakdown group's key. */
  key: string;
  date: string;
  payorMode: PayorMode;
  /** As the Breakdown card has them (merged, sorted). */
  payors: PayorContribution[];
  items: (ItemRef & { name: string; price: number })[];
};

/**
 * The item with `name` added as an owner, or null when it can't take them: it isn't Equal Split,
 * they're already an owner, or a discount would take someone below ₱0.00 (BR-ES25).
 */
function withOwner(item: PurchaseItem, name: string): PurchaseItem | null {
  const equal = equalSplitOf(item);
  if (!equal || equal.owners.some((owner) => compareNames(owner, name) === 0)) return null;
  if (item.mode === 'equal') return { ...item, owners: [...item.owners, name] };

  // The price and every charge are split again over one more owner, and every discount keeps the
  // holders it had, even one that covered every owner, so the item total doesn't change.
  const owners = [...equal.owners, name].sort(compareNames);
  const bill: BillLine[] = [
    { kind: 'shared', members: owners, name: '', amount: equal.price },
    ...equal.adjustments,
  ];
  const amounts = billAmounts(bill, owners);
  if (Object.values(amounts).some((a) => Math.round(a * 100) < 0)) return null;
  return { id: item.id, mode: 'custom', name: item.name, amounts, bill };
}

/**
 * What the "Include in earlier items?" dialog offers a member being added: the
 * saved Equal Split items that don't already name them, grouped and ordered as
 * Breakdown shows them. That includes an Equal Split item with discounts and
 * charges, unless adding the member would take someone below ₱0.00 (BR-ES25).
 * Custom Amounts items have no owners to join, and
 * staged items aren't saved, so neither is ever passed in or offered. An empty
 * result means there is nothing to ask, and the member can be added at once.
 *
 * `skip` is a saved item that is open for editing, which isn't offered: it is
 * being rewritten from the form, so ticking it here would be lost or would
 * race the edit (BR-CO36).
 */
export function includableGroups(
  records: PurchaseRecord[],
  members: string[],
  name: string,
  skip?: ItemRef,
): IncludeGroup[] {
  return groupRecordsForBreakdown(records, members)
    .map((group) => ({
      key: group.key,
      date: group.date,
      payorMode: group.payorMode,
      payors: group.payors,
      items: group.rows
        .filter(
          (row) =>
            !(row.recordId === skip?.recordId && row.item.id === skip?.itemId) &&
            withOwner(row.item, name) !== null,
        )
        .map((row) => ({
          recordId: row.recordId,
          itemId: row.item.id,
          name: row.item.name,
          price: row.total,
        })),
    }))
    .filter((group) => group.items.length > 0);
}

/**
 * Makes `name` an owner of each item in `include`. The price stays, so the
 * item is split again with `getItemShares` and the shares still add up to it;
 * payors and contributions are not touched, so nobody's balance moves except
 * through that re-split. A ref that no longer fits is skipped without a
 * message: its record or item has gone, it became Custom Amounts, it
 * already names the member, or a discount would take someone below ₱0.00.
 * Anything unchanged comes back as the same object.
 */
export function includeMember(
  records: PurchaseRecord[],
  name: string,
  include: ItemRef[],
): PurchaseRecord[] {
  const wanted = new Map<string, Set<string>>();
  for (const { recordId, itemId } of include) {
    const ids = wanted.get(recordId) ?? new Set<string>();
    ids.add(itemId);
    wanted.set(recordId, ids);
  }

  return records.map((record) => {
    const ids = wanted.get(record.id);
    if (!ids) return record;

    let changed = false;
    const items = record.items.map((item) => {
      const next = ids.has(item.id) ? withOwner(item, name) : null;
      if (!next) return item;
      changed = true;
      return next;
    });
    return changed ? { ...record, items } : record;
  });
}
