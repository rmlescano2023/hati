import { useRef, useState } from 'react';
import { Button } from '../shared/Button';
import { useAppData } from '../../context/AppDataContext';
import { useProfile } from '../../context/ProfileContext';
import { useContacts } from '../../hooks/useContacts';
import { settlementPairs } from '../../lib/collection';
import type { PayTo } from '../../types';
import { FinishSessionDialog } from './FinishSessionDialog';
import styles from './CloseSessionButton.module.css';

/**
 * Archives the current session. Deliberately not a `danger` button — nothing is
 * deleted, the records just move to History — but it still confirms first,
 * since it is the one action that takes a session out of editing for good.
 */
export function CloseSessionButton({
  onClosed,
}: {
  /**
   * `closeSaved` resolves true once the server has accepted the save that finishes the session.
   * `dueDate` and `payTo` are what the dialog chose, for the finish SOA (A15): the statement reads
   * them from here, not from the store, whose copy is still the draft's when the job starts.
   */
  onClosed: (closeSaved: Promise<boolean>, dueDate: string | null, payTo: PayTo | null) => void;
}) {
  const { records, members, closeSession } = useAppData();
  const profile = useProfile();
  const contacts = useContacts();
  const [confirming, setConfirming] = useState(false);
  // A second submit before the dialog has gone, such as Enter with a click, must not finish twice.
  const finishing = useRef(false);

  return (
    <div className={styles.wrap}>
      <Button
        size="lg"
        data-tour="finish-session"
        onClick={() => setConfirming(true)}
        disabled={records.length === 0}
      >
        Finish Session
      </Button>
      <p className={styles.hint}>Locks the numbers, downloads the SOA and starts collecting.</p>

      {confirming && (
        <FinishSessionDialog
          members={members}
          records={records}
          offerDueDate={settlementPairs({ members, records }).length > 0}
          onCancel={() => setConfirming(false)}
          onConfirm={(me, remember, dueDate, payTo, saves) => {
            if (finishing.current) return;
            finishing.current = true;
            setConfirming(false);
            const closeSaved = new Promise<boolean>((resolve) =>
              closeSession(me, dueDate, payTo, resolve),
            );
            // The session is finished here at once and the app moves on. The statement waits
            // for this save in the background (`runFinishSoa`), and a failed save shows in
            // Collection's alert strip (A2).
            if (remember !== null && me !== null) void profile.remember(me, remember);
            onClosed(closeSaved, dueDate, payTo);
            // "Save for next time": only once the finishing save has succeeded (BR-MT7), and a
            // failure never touches the session or its SOA, only the strip on Collection (AC-F1.21).
            void closeSaved.then(async (saved) => {
              if (!saved || (saves.profile === null && saves.contacts.length === 0)) return;
              const results = await Promise.all([
                saves.profile === null ? true : profile.savePayMethods(saves.profile),
                saves.contacts.length === 0
                  ? true
                  : contacts.save(saves.contacts).then((r) => r.ok),
              ]);
              if (results.includes(false)) {
                profile.reportSaveError("Couldn't save details for next time.");
              }
            });
          }}
        />
      )}
    </div>
  );
}
