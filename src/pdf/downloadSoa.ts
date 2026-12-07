import { createElement, type ReactElement } from 'react';
import type { DocumentProps } from '@react-pdf/renderer';
import { downloadBlob } from '../lib/downloadBlob';
import { todayIso } from '../lib/format';
import { soaFileName } from '../lib/soaName';
import type { PayTo, PurchaseRecord } from '../types';

type Args = {
  members: string[];
  records: PurchaseRecord[];
  /**
   * The date in the filename, used only when the session has no usable name.
   * Defaults to today's date; History passes the day the session closed
   * instead, so a statement is identifiable by the day it covers rather than
   * the day it happened to be generated.
   */
  fileNameSuffix?: string;
  /** The session's name, for the page-1 heading and the file name; null when unnamed. */
  name: string | null;
  /** The organizer's invite link, for the QR and link block; only the organizer's export of a finished session passes it. */
  inviteUrl?: string;
  /** The session's payment due date, printed under the grand total; null or absent for none. */
  dueDate?: string | null;
  /** The receivers' payment details, printed under Net Balances; null or absent for none. */
  payTo?: PayTo | null;
};

/**
 * Build the SOA and hand it to the browser as a real file download.
 *
 * The PDF is rendered by `@react-pdf/renderer` into a Blob and clicked through
 * a temporary `<a download>` — there is no `window.print()` anywhere, which is
 * what used to produce the "about:blank" header/timestamp artifacts.
 *
 * The renderer is imported dynamically so its ~1MB of code never lands in the
 * initial page bundle.
 */
export async function downloadSoa({
  members,
  records,
  fileNameSuffix,
  name,
  inviteUrl,
  dueDate,
  payTo,
}: Args): Promise<void> {
  const [{ pdf }, { registerPdfFonts, resetFailedPdfFonts }, { SoaDocument }] = await Promise.all([
    import('@react-pdf/renderer'),
    import('./fonts'),
    import('./SoaDocument'),
  ]);

  registerPdfFonts();

  // `pdf()` is typed against the raw <Document> element; our wrapper component
  // renders one, which the type parameter cannot express.
  const element = createElement(SoaDocument, {
    members,
    records,
    name,
    inviteUrl,
    dueDate: dueDate ?? null,
    payTo: payTo ?? null,
  }) as unknown as ReactElement<DocumentProps>;

  let blob: Blob;
  try {
    blob = await pdf(element).toBlob();
  } catch (err) {
    // So "Try again" fetches the fonts again rather than replaying this failure.
    resetFailedPdfFonts();
    throw err;
  }
  downloadBlob(blob, soaFileName(name, fileNameSuffix || todayIso()));
}
