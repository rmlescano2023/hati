import { useEffect, useRef, useState } from 'react';
import { Button } from '../shared/Button';
import { ModalDialog } from '../shared/ModalDialog';
import { useSessionsStore } from '../../context/SessionsStoreContext';
import { choiceFor, dueChoiceDate, dueDateProblem, dueSavedText } from '../../lib/dueDate';
import { todayIso } from '../../lib/format';
import type { Session } from '../../types';
import { DueDatePicker } from './DueDatePicker';
import confirmStyles from '../shared/ConfirmDialog.module.css';
import styles from './DueDateDialog.module.css';

/**
 * Adds, changes or removes a finished session's payment due date. Only the organizer is offered it
 * (`canEditDueDate`), and the server enforces that too. It never downloads or re-sends an SOA: one
 * already sent keeps the date it had (A20).
 */
export function DueDateDialog({
  session,
  onClose,
  onSaved,
}: {
  session: Session;
  onClose: () => void;
  /** Called once the server has accepted the change, with the date now stored or null. */
  onSaved: (dueDate: string | null) => void;
}) {
  const { setDueDate } = useSessionsStore();
  // Fixed when the dialog opens, so the range and the quick picks hold for as long as it is open.
  const [today] = useState(todayIso);
  const stored = session.dueDate ?? null;
  const [choice, setChoice] = useState(() => choiceFor(stored));
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const date = dueChoiceDate(choice);
  const problem = date === null ? null : dueDateProblem(date, today);
  // Saving the date that is already stored would change nothing, so there is nothing to save. A
  // stored date that has passed shows its problem at once, and can still be removed.
  const canSave = !saving && date !== null && problem === null && date !== stored;

  const save = async (next: string | null) => {
    setSaving(true);
    setFailed(false);
    const ok = await setDueDate(session.id, next);
    if (ok) {
      onSaved(next);
    } else {
      // The choice is kept, so Save sends the same request again.
      setSaving(false);
      setFailed(true);
    }
  };

  return (
    <ModalDialog labelledBy="due-date-title" onCancel={onClose}>
      <form
        className={confirmStyles.body}
        onSubmit={(e) => {
          e.preventDefault();
          if (canSave) void save(date);
        }}
      >
        <h2 id="due-date-title" className={confirmStyles.title}>
          Payment due date
        </h2>
        <p className={confirmStyles.message}>
          Shows in Collection and on the SOA. An SOA you&apos;ve already sent keeps the date it had.
        </p>
        <DueDatePicker
          choice={choice}
          onChange={setChoice}
          today={today}
          labelId="due-date-title"
          disabled={saving}
        />
        {failed && (
          <p role="alert" className={styles.error}>
            Couldn&apos;t save the due date. Check your connection and try again.
          </p>
        )}
        <div className={`${confirmStyles.actions} ${styles.actions}`}>
          {stored !== null && (
            <Button className={styles.remove} disabled={saving} onClick={() => void save(null)}>
              Remove due date
            </Button>
          )}
          <Button onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={!canSave}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}

/**
 * The row on an open card and in History detail that opens the dialog. Its own live region says
 * what was saved, so the card and History detail announce the same way, and a due-date edit never
 * moves the card. The caller shows it only when `canEditDueDate` holds.
 */
export function DueDateButton({ session, title }: { session: Session; title: string }) {
  const [editing, setEditing] = useState(false);
  const [said, setSaid] = useState('');
  const row = useRef<HTMLDivElement>(null);
  const refocus = useRef(false);
  const has = session.dueDate != null;

  // A modal dialog makes the rest of the page inert, so focus can only go back to the button once
  // the dialog is gone. Cancel and Escape already hand it back through `ModalDialog`.
  useEffect(() => {
    if (!editing && refocus.current) {
      refocus.current = false;
      row.current?.querySelector<HTMLButtonElement>('[data-due-date-edit]')?.focus();
    }
  }, [editing]);

  return (
    <div ref={row} className={styles.row}>
      <Button
        variant="ghost"
        size="sm"
        className="link-action"
        data-due-date-edit=""
        aria-label={
          has ? `Change the payment due date of ${title}` : `Add a payment due date to ${title}`
        }
        onClick={() => setEditing(true)}
      >
        {has ? 'Change due date' : 'Add a due date'}
      </Button>
      <span role="status" className="visually-hidden">
        {said}
      </span>
      {editing && (
        <DueDateDialog
          session={session}
          onClose={() => setEditing(false)}
          onSaved={(next) => {
            refocus.current = true;
            setSaid(dueSavedText(next, todayIso()));
            setEditing(false);
          }}
        />
      )}
    </div>
  );
}
