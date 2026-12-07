import { Button } from '../shared/Button';
import { ModalDialog } from '../shared/ModalDialog';
import confirm from '../shared/ConfirmDialog.module.css';

type Props = {
  /** Prefix of the title's id. */
  idPrefix: string;
  title: string;
  onCancel: () => void;
  onOpenProfile: () => void;
};

/**
 * The step shown in place of anything that would send a friend request when the account has no
 * profile name (BR-FR13): the person asking must be nameable by the person asked.
 */
export function NameFirstStep({ idPrefix, title, onCancel, onOpenProfile }: Props) {
  return (
    <ModalDialog labelledBy={`${idPrefix}-title`} onCancel={onCancel}>
      <div className={confirm.body}>
        <h2 id={`${idPrefix}-title`} className={confirm.title}>
          {title}
        </h2>
        <p className={confirm.message}>
          Set your name in Profile first, so people can see who&apos;s asking to be friends.
        </p>
        <div className={confirm.actions}>
          <Button onClick={onCancel}>Cancel</Button>
          <Button variant="primary" onClick={onOpenProfile}>
            Open Profile
          </Button>
        </div>
      </div>
    </ModalDialog>
  );
}
