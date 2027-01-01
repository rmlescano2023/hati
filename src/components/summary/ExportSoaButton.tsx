import { useState } from 'react';
import { Button } from '../shared/Button';
import { finishSoaJobs, useFinishSoa } from '../../hooks/useFinishSoa';
import { downloadSoa } from '../../pdf/downloadSoa';
import type { PayTo, PurchaseRecord } from '../../types';
import styles from './ExportSoaButton.module.css';

const NO_QR_NOTE =
  "Downloaded without the invite QR, because the link couldn't be loaded. Download again to include it.";
const PDF_ERROR = "Couldn't create the PDF. Try again.";

type Props = {
  members: string[];
  records: PurchaseRecord[];
  /** The session's name at the moment of export; null when unnamed. */
  name: string | null;
  /** Passed through to the filename; defaults to today's date. */
  fileNameSuffix?: string;
  /**
   * 'inline' is the button in a header row. 'card' is a default-style button for an open
   * Collection card's actions row: it renders the button and its notes as siblings, so the button
   * is a flex item of that row and the notes drop under the whole row.
   */
  layout?: 'inline' | 'card';
  /** The button's style. History detail passes 'default' so Share with members is its one primary. */
  variant?: 'primary' | 'default';
  /**
   * Only the organizer's export of a finished session passes this (BR-Q4). It's asked for the
   * invite link at each export; null means the SOA goes out without the invite block, and says so.
   */
  getInviteUrl?: () => Promise<string | null>;
  /**
   * Follows the SOA that finishing this session started: its progress and outcome show here.
   */
  sessionId?: string;
  /** The session's payment due date, for the SOA header. */
  dueDate?: string | null;
  /** The receivers' payment details fixed at Finish, for "How to pay"; null or absent for none. */
  payTo?: PayTo | null;
};

export function ExportSoaButton({
  members,
  records,
  name,
  fileNameSuffix,
  layout = 'inline',
  variant = 'primary',
  getInviteUrl,
  sessionId,
  dueDate,
  payTo,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const finish = useFinishSoa(sessionId ?? null);
  const shownBusy = busy || finish === 'preparing';
  const shownNote = note || (finish === 'noQr' ? NO_QR_NOTE : '');
  const shownError = error || (finish === 'failed' ? PDF_ERROR : '');

  const handleClick = async () => {
    // From here the button's own state takes over from what finishing left, so a successful
    // download clears the note.
    if (sessionId) finishSoaJobs.dismiss(sessionId);
    setBusy(true);
    setError('');
    setNote('');
    try {
      // It resolves null on any failure, so a link that can't be had never stops the statement.
      const inviteUrl = getInviteUrl ? await getInviteUrl() : null;
      await downloadSoa({
        members,
        records,
        fileNameSuffix,
        name,
        inviteUrl: inviteUrl ?? undefined,
        dueDate,
        payTo,
      });
      if (getInviteUrl && inviteUrl === null) {
        setNote(NO_QR_NOTE);
      }
    } catch (err) {
      // The generator's own message is about its internals, so the user gets a
      // plain line and the cause goes to the console in development.
      if (import.meta.env.DEV) console.warn('soa: could not create the PDF', err);
      setError(PDF_ERROR);
    } finally {
      setBusy(false);
    }
  };

  // Only ever gated on there being something to export — never on a record's
  // age, and never on whether the session is still open.
  const disabled = shownBusy || records.length === 0;

  if (layout === 'card') {
    return (
      <>
        <Button onClick={handleClick} disabled={disabled}>
          {shownBusy ? 'Preparing SOA…' : '↓ Download SOA'}
        </Button>
        {shownNote && (
          <p role="status" className={`${styles.note} ${styles.rowMessage}`}>
            {shownNote}
          </p>
        )}
        {shownError && <p className={`${styles.error} ${styles.rowMessage}`}>{shownError}</p>}
      </>
    );
  }

  return (
    <div className={styles.inline}>
      <Button variant={variant} size="lg" onClick={handleClick} disabled={disabled}>
        {shownBusy ? 'Preparing SOA…' : '↓ Download SOA'}
      </Button>
      {shownNote && (
        <p role="status" className={styles.note}>
          {shownNote}
        </p>
      )}
      {shownError && <p className={styles.error}>{shownError}</p>}
    </div>
  );
}
