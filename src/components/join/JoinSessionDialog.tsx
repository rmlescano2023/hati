import { PasteLinkDialog } from './PasteLinkDialog';
import { JOIN_INPUT_MESSAGES } from '../../lib/joinInput';
import { inviteTokenFrom } from '../../lib/joinLink';

type Props = {
  /** A token-shaped invite, from the pasted text or the QR; the caller hands it to the join flow. */
  onInvite: (token: string) => void;
  onCancel: () => void;
};

/**
 * "New Collection": paste an invite link (or a message holding it, or a bare token), or upload a
 * picture of its QR. A value that looks like an invite goes on to `JoinFlow`, which checks it with
 * the server.
 */
export function JoinSessionDialog({ onInvite, onCancel }: Props) {
  return (
    <PasteLinkDialog
      idPrefix="join-session"
      title="New Collection"
      subtitle="Track a shared bill"
      hint="Paste the invite link you were sent, or upload the QR code."
      fieldLabel="Invite link"
      read={inviteTokenFrom}
      messages={JOIN_INPUT_MESSAGES}
      onFound={onInvite}
      onCancel={onCancel}
    />
  );
}
