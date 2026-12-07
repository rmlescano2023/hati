import { Button } from '../shared/Button';
import { ModalDialog } from '../shared/ModalDialog';
import confirmStyles from '../shared/ConfirmDialog.module.css';
import { ContactsSection } from './ContactsSection';
import { FriendsOnHati } from './FriendsOnHati';
import styles from './FriendsDialog.module.css';

type Props = {
  onClose: () => void;
  /** Closes Friends and opens Profile, for a person with no name to put on their add-me link. */
  onOpenProfile: () => void;
};

/**
 * The Friends page: friends on Hati, then saved contacts, in a large dialog on desktop and full
 * screen on a phone (AC-F4.2). It has no address of its own. Each section loads on its own, so one
 * failing never hides the other.
 */
export function FriendsDialog({ onClose, onOpenProfile }: Props) {
  return (
    <ModalDialog labelledBy="friends-title" onCancel={onClose} className={styles.dialog}>
      <div className={`${confirmStyles.body} ${styles.body}`}>
        <h2 id="friends-title" className={confirmStyles.title}>
          Friends
        </h2>
        <div className={styles.scroll}>
          <FriendsOnHati onOpenProfile={onOpenProfile} />
          <ContactsSection />
        </div>
        <div className={confirmStyles.actions}>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </ModalDialog>
  );
}
