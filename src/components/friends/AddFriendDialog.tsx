import { PasteLinkDialog } from '../join/PasteLinkDialog';
import { useProfile } from '../../context/ProfileContext';
import { addFriendInputFrom } from '../../lib/friendLink';
import { ADD_FRIEND_MESSAGES } from '../../lib/joinInput';
import { NameFirstStep } from './NameFirstStep';
import styles from './AddFriendDialog.module.css';

type Props = {
  /** An add-me token, from the pasted text or the QR; the Friends page opens the add-me flow on it. */
  onAddMe: (token: string) => void;
  /** A session invite's token; Friends closes and the ordinary join flow starts on it. */
  onInvite: (token: string) => void;
  onCancel: () => void;
  onOpenProfile: () => void;
};

/**
 * "Add friend": paste an add-me link or upload its QR. It never calls the server; what it reads
 * goes on to the add-me flow or the join flow, which check it. An account with no profile name is
 * asked to set one first (AC-F4.55).
 */
export function AddFriendDialog({ onAddMe, onInvite, onCancel, onOpenProfile }: Props) {
  const profile = useProfile();
  if (profile.status === 'ready' && profile.displayName === null) {
    return (
      <NameFirstStep
        idPrefix="add-friend"
        title="Add friend"
        onCancel={onCancel}
        onOpenProfile={onOpenProfile}
      />
    );
  }
  return (
    <PasteLinkDialog
      idPrefix="add-friend"
      title="Add friend"
      hint="Paste the add-me link a friend sent you, or upload their QR code."
      fieldLabel="Add-me link"
      read={addFriendInputFrom}
      messages={ADD_FRIEND_MESSAGES}
      onFound={(v) => (v.kind === 'friend' ? onAddMe(v.token) : onInvite(v.token))}
      onCancel={onCancel}
      buttonClassName={styles.touch}
    />
  );
}
