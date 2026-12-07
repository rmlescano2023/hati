import { useId } from 'react';
import { Button } from '../shared/Button';
import { ModalDialog } from '../shared/ModalDialog';
import { MethodDetails } from '../payments/MethodDetails';
import { formatCents } from '../../lib/collection';
import type { PayMethod } from '../../types';
import confirmStyles from '../shared/ConfirmDialog.module.css';

type Props = {
  creditor: string;
  /** The session's title, for the note. */
  title: string;
  /** What is still open on the line, in centavos. */
  openCents: number;
  methods: PayMethod[];
  onClose: () => void;
};

/**
 * What a debtor needs to pay one creditor: how much is still owed and the details the SOA printed.
 * Numbers and QR codes show in full here, never masked, because this is where someone pays from
 * (AC-M7). They are the details from when the session was finished, which the note says.
 */
export function HowToPayDialog({ creditor, title, openCents, methods, onClose }: Props) {
  const titleId = useId();
  return (
    <ModalDialog labelledBy={titleId} onCancel={onClose}>
      <div className={confirmStyles.body}>
        <h2 id={titleId} className={confirmStyles.title}>
          How to pay {creditor}
        </h2>
        <p className={confirmStyles.message}>
          You still owe {creditor} {formatCents(openCents)}.
        </p>
        <MethodDetails methods={methods} member={creditor} preferredTag actions />
        <p className={confirmStyles.message}>
          These are the details from when “{title}” was finished. If anything looks wrong, check
          with {creditor} before you pay.
        </p>
        <div className={confirmStyles.actions}>
          <Button variant="primary" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </ModalDialog>
  );
}
