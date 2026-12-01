import { useId } from 'react';
import { Button } from '../shared/Button';
import {
  DUE_CHIPS,
  DUE_DATE_MAX_DAYS,
  DUE_PROBLEM_TEXT,
  addDays,
  dueChoiceDate,
  dueDateProblem,
  toggleDueChip,
  type DueChoice,
} from '../../lib/dueDate';
import { formatWeekdayDate } from '../../lib/format';
import styles from './DueDatePicker.module.css';

type Props = {
  choice: DueChoice;
  onChange: (next: DueChoice) => void;
  /** The viewer's date, fixed when the dialog opened (S11). */
  today: string;
  /** The id of the element that names the group. With `label`, the picker renders that element. */
  labelId: string;
  label?: string;
  disabled?: boolean;
};

/**
 * Three quick picks and a native date input, shared by the Finish dialog and the edit dialog. It
 * holds nothing itself: the dialog owns the choice, and so decides what Save or Finish sends.
 */
export function DueDatePicker({ choice, onChange, today, labelId, label, disabled }: Props) {
  const inputId = useId();
  const errorId = useId();
  const date = dueChoiceDate(choice);
  const problem = date === null ? null : dueDateProblem(date, today);

  return (
    <div className={styles.picker}>
      {label !== undefined && (
        <span id={labelId} className={styles.label}>
          {label}
        </span>
      )}
      <div role="group" aria-labelledby={labelId} className={styles.chips}>
        {DUE_CHIPS.map(({ chip, label: chipLabel }) => (
          <Button
            key={chip}
            size="sm"
            aria-pressed={choice.chip === chip}
            className={choice.chip === chip ? styles.on : undefined}
            disabled={disabled}
            onClick={() => onChange(toggleDueChip(choice, chip, today))}
          >
            {chipLabel}
          </Button>
        ))}
      </div>
      {choice.chip === 'pick' && (
        <div className={styles.field}>
          <label htmlFor={inputId} className={styles.label}>
            Due date
          </label>
          <input
            id={inputId}
            type="date"
            min={today}
            max={addDays(today, DUE_DATE_MAX_DAYS)}
            value={choice.date}
            disabled={disabled}
            aria-invalid={problem !== null}
            aria-describedby={problem !== null ? errorId : undefined}
            onChange={(e) => onChange({ chip: 'pick', date: e.target.value })}
          />
          {problem !== null && (
            <p id={errorId} role="alert" className={styles.error}>
              {DUE_PROBLEM_TEXT[problem]}
            </p>
          )}
        </div>
      )}
      {/* Always mounted, so a change is announced politely whenever it appears. */}
      <p aria-live="polite" className={styles.confirm}>
        {date !== null && problem === null ? `Due ${formatWeekdayDate(date, today)}` : ''}
      </p>
    </div>
  );
}
