import { useRef, useState } from 'react';
import { Button } from '../shared/Button';
import { useAppData } from '../../context/AppDataContext';
import { useProfile } from '../../context/ProfileContext';
import { settlementPairs } from '../../lib/collection';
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
   * `dueDate` is the date chosen in the dialog, for the finish SOA (A15).
   */
  onClosed: (closeSaved: Promise<boolean>, dueDate: string | null) => void;
}) {
  const { records, members, closeSession } = useAppData();
  const profile = useProfile();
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
          offerDueDate={settlementPairs({ members, records }).length > 0}
          onCancel={() => setConfirming(false)}
          onConfirm={(me, remember, dueDate) => {
            if (finishing.current) return;
            finishing.current = true;
            setConfirming(false);
            const closeSaved = new Promise<boolean>((resolve) =>
              closeSession(me, dueDate, resolve),
            );
            // The session is finished here at once and the app moves on. The statement waits
            // for this save in the background (`runFinishSoa`), and a failed save shows in
            // Collection's alert strip (A2).
            if (remember !== null && me !== null) void profile.remember(me, remember);
            onClosed(closeSaved, dueDate);
          }}
        />
      )}
    </div>
  );
}
