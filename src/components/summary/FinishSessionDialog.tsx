import { useId, useState } from 'react';
import { Button } from '../shared/Button';
import { ModalDialog } from '../shared/ModalDialog';
import { DueDatePicker } from '../collection/DueDatePicker';
import { MePicker } from '../collection/MePicker';
import { useProfile } from '../../context/ProfileContext';
import {
  matchMember,
  nicknamePrompt,
  rememberOffer,
  type RememberOffer,
} from '../../lib/collection';
import { NO_DUE_CHOICE, dueChoiceDate, dueDateProblem } from '../../lib/dueDate';
import { todayIso } from '../../lib/format';
import confirmStyles from '../shared/ConfirmDialog.module.css';
import styles from './FinishSessionDialog.module.css';

type Props = {
  members: string[];
  /** Whether the session has a settlement line, so a due date means something (A10). */
  offerDueDate: boolean;
  onCancel: () => void;
  /**
   * `me` is the pick to store, or null for none; `remember` is the offer to act
   * on, or null: wherever the checkbox wasn't shown or was unticked. `dueDate`
   * is the day chosen to be paid by, or null for none.
   */
  onConfirm: (me: string | null, remember: RememberOffer | null, dueDate: string | null) => void;
};

/**
 * Finishing locks the numbers and starts collecting, so it is where Hati asks
 * who the user is in the session. Asking never blocks finishing (BR-6): a
 * profile-name match finishes without asking; otherwise the picker asks,
 * preselecting a nickname match, and the choice can be left for later, when the
 * session waits in Needs setup.
 */
export function FinishSessionDialog({ members, offerDueDate, onCancel, onConfirm }: Props) {
  const profile = useProfile();
  const match = profile.status === 'ready' ? matchMember(members, profile) : null;
  // Null means untouched. A nickname match is preselected for the user to
  // confirm, since a friend can share the nickname.
  const [value, setValue] = useState<string | null>(null);
  const [remember, setRemember] = useState(true);
  const suggested = match?.via === 'nickname' ? match.member : null;
  const selected = value ?? suggested;
  // A choice made here stands, even if the profile loads a match afterwards.
  const picking = value !== null || match?.via !== 'profile';
  // Fixed when the dialog opens, so the quick picks and the range agree for as long as it is open.
  const [today] = useState(todayIso);
  const [due, setDue] = useState(NO_DUE_CHOICE);
  const dueId = useId();
  const dueDate = offerDueDate ? dueChoiceDate(due) : null;
  const dueProblem = dueDate === null ? null : dueDateProblem(dueDate, today);

  return (
    <ModalDialog labelledBy="finish-title" onCancel={onCancel}>
      <form
        className={confirmStyles.body}
        onSubmit={(e) => {
          e.preventDefault();
          if (dueProblem !== null) return;
          // A profile-name match stores no pick, so the session follows the
          // profile name from then on (A1). An open picker stores what it
          // holds, which counts as confirming a preselected nickname.
          if (picking) {
            onConfirm(selected, remember ? rememberOffer(profile, selected) : null, dueDate);
          } else {
            onConfirm(null, null, dueDate);
          }
        }}
      >
        <h2 id="finish-title" className={confirmStyles.title}>
          Finish Session and Download SOA?
        </h2>
        <p className={confirmStyles.message}>
          The numbers become final and can no longer be edited. The SOA downloads with an invite QR
          members can scan to track what they owe. You can track who has paid in Collection, and the
          session is filed in History.
        </p>
        {offerDueDate && (
          <div className={styles.due}>
            <DueDatePicker
              choice={due}
              onChange={setDue}
              today={today}
              labelId={dueId}
              label="Payment due (optional)"
            />
          </div>
        )}
        {picking && (
          <div className={styles.picker}>
            <MePicker
              legend={
                suggested !== null && selected === suggested
                  ? nicknamePrompt(suggested)
                  : 'Which one are you?'
              }
              members={members}
              value={selected}
              onChange={setValue}
              remember={remember}
              onRememberChange={setRemember}
            />
          </div>
        )}
        <div className={confirmStyles.actions}>
          <Button onClick={onCancel}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={dueProblem !== null}>
            Finish & Download SOA
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}
