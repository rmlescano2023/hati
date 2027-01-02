import { useId, useState } from 'react';
import { Button } from '../shared/Button';
import { ModalDialog } from '../shared/ModalDialog';
import type { PayMethod } from '../../types';
import { MethodList } from './MethodList';
import confirmStyles from '../shared/ConfirmDialog.module.css';

type Props = {
  member: string;
  methods: PayMethod[];
  onSave: (methods: PayMethod[]) => void;
  onCancel: () => void;
};

/**
 * Edits one receiver's details for this session, from Finish. It isn't a form, and Finish renders
 * it beside its own dialog rather than inside it, so saving here can never submit the Finish form
 * (AC-F1.12). Numbers show in full: Finish is where the organizer checks what the SOA will print.
 */
export function PayDetailsDialog({ member, methods, onSave, onCancel }: Props) {
  const [draft, setDraft] = useState(methods);
  const titleId = useId();
  return (
    <ModalDialog labelledBy={titleId} onCancel={onCancel}>
      <div className={confirmStyles.body}>
        <h2 id={titleId} className={confirmStyles.title}>
          Payment details for {member}
        </h2>
        <MethodList methods={draft} onChange={setDraft} masked={false} />
        <div className={confirmStyles.actions}>
          <Button onClick={onCancel}>Cancel</Button>
          <Button variant="primary" onClick={() => onSave(draft)}>
            Save
          </Button>
        </div>
      </div>
    </ModalDialog>
  );
}
