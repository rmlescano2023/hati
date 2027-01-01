import { useState } from 'react';
import { Button } from '../shared/Button';
import { ModalDialog } from '../shared/ModalDialog';
import confirmStyles from '../shared/ConfirmDialog.module.css';
import { AddFriendDialog } from './AddFriendDialog';
import { AddMeFlow } from './AddMeFlow';
import { ContactsSection } from './ContactsSection';
import { FriendsOnHati } from './FriendsOnHati';
import type { FriendsEntry } from '../../lib/friendLink';
import styles from './FriendsDialog.module.css';

const ADD_FRIEND_ID = 'friends-add-friend';

type Props = {
  onClose: () => void;
  /**
   * Closes Friends and opens Profile, for a person with no name to put on their add-me link. It is
   * told what was open, so the page can come back to it once a name is saved.
   */
  onOpenProfile: (entry: FriendsEntry) => void;
  /** What to open on, when Friends is coming back after a name was saved. */
  initialAdding?: FriendsEntry;
  /** Whether Add friend is offered: not while the tour or a guide runs, when it is hidden (A22). */
  canAdd: boolean;
  /** A session invite link was pasted or scanned: Friends closes and the join flow starts on it. */
  onInvite: (token: string) => void;
};

/**
 * The Friends page: friends on Hati, then saved contacts, in a large dialog on desktop and full
 * screen on a phone (AC-F4.2). It has no address of its own. Each section loads on its own, so one
 * failing never hides the other.
 *
 * Add friend opens a paste-or-upload dialog and, for an add-me link, the add-me flow over this
 * page. Both are siblings of this dialog, never children, so a click or Escape in one never
 * reaches the other. When the flow ends the lists are loaded again.
 */
export function FriendsDialog({
  onClose,
  onOpenProfile,
  canAdd,
  onInvite,
  initialAdding = null,
}: Props) {
  const [adding, setAdding] = useState<FriendsEntry>(initialAdding);
  const [listKey, setListKey] = useState(0);
  const [note, setNote] = useState('');
  // By id: the button comes back as a new element after Friends reloads, and Button takes no ref.
  const refocus = () =>
    requestAnimationFrame(() => document.getElementById(ADD_FRIEND_ID)?.focus());

  return (
    <>
      <ModalDialog labelledBy="friends-title" onCancel={onClose} className={styles.dialog}>
        <div className={`${confirmStyles.body} ${styles.body}`}>
          <h2 id="friends-title" className={confirmStyles.title}>
            Friends
          </h2>
          <div className={styles.scroll}>
            {canAdd && (
              <div>
                <Button
                  id={ADD_FRIEND_ID}
                  variant="primary"
                  className={styles.add}
                  onClick={() => setAdding('paste')}
                >
                  Add friend
                </Button>
              </div>
            )}
            <FriendsOnHati
              key={listKey}
              announce={note}
              onOpenProfile={() => onOpenProfile(null)}
            />
            <ContactsSection />
          </div>
          <div className={confirmStyles.actions}>
            <Button variant="ghost" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      </ModalDialog>

      {adding === 'paste' && (
        <AddFriendDialog
          onAddMe={(token) => setAdding({ token })}
          onInvite={onInvite}
          onCancel={() => {
            setAdding(null);
            refocus();
          }}
          onOpenProfile={() => onOpenProfile('paste')}
        />
      )}
      {adding !== null && adding !== 'paste' && (
        <AddMeFlow
          raw={adding.token}
          from="friends"
          onClose={(result) => {
            if (result?.openProfile) {
              onOpenProfile({ token: adding.token });
              return;
            }
            setAdding(null);
            setNote(result?.announce ?? '');
            setListKey((k) => k + 1);
            refocus();
          }}
        />
      )}
    </>
  );
}
