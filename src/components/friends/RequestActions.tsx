import { useState } from 'react';
import { Button } from '../shared/Button';
import { replyCode, useFriendActions } from '../../hooks/useFriends';
import styles from './RequestActions.module.css';

type Props = {
  /** The friendship's `fr_xxx` id. */
  id: string;
  /** Who asked, for the answer's line. */
  name: string;
  /** Runs after an accept, so the page that shows Friends can load the new friend. */
  onAnswered?: () => void;
};

const NO_LONGER = 'This request is no longer available.';

/**
 * Accept and Decline for a pending friend request, shared by the Friends page and the bell
 * (AC-F2.19 to AC-F2.22). There is no confirmation: a decline is silent and an accept can be
 * undone by removing the friend. Once answered, the buttons give way to the answer's line; a
 * failure keeps them, with a line saying so.
 */
export function RequestActions({ id, name, onAnswered }: Props) {
  const actions = useFriendActions();
  const [busy, setBusy] = useState(false);
  const [line, setLine] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const friends = `You're now friends with ${name}.`;
  const lineFor = (status: unknown) => (status === 'accepted' ? friends : 'Request declined.');

  const answer = async (action: 'accept' | 'decline') => {
    setBusy(true);
    setFailed(false);
    const reply = await actions.answer(id, action);
    setBusy(false);
    if (reply?.status === 200) {
      setLine(action === 'accept' ? friends : 'Request declined.');
      if (action === 'accept') onAnswered?.();
    } else if (reply?.status === 409 && replyCode(reply) === 'not_pending') {
      // Answered somewhere else, so the row shows that answer.
      const status = (reply.body as { status?: unknown }).status;
      setLine(lineFor(status));
      if (status === 'accepted') onAnswered?.();
    } else if (reply?.status === 404) {
      setLine(NO_LONGER);
    } else {
      setFailed(true);
    }
  };

  if (line !== null) {
    return (
      <p role="status" className={styles.line}>
        {line}
      </p>
    );
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.buttons}>
        <Button
          size="sm"
          variant="primary"
          disabled={busy}
          aria-label={`Accept ${name}'s friend request`}
          onClick={() => void answer('accept')}
        >
          Accept
        </Button>
        <Button
          size="sm"
          disabled={busy}
          aria-label={`Decline ${name}'s friend request`}
          onClick={() => void answer('decline')}
        >
          Decline
        </Button>
      </div>
      {failed && (
        <p role="alert" className={styles.error}>
          Couldn&apos;t answer the request. Try again.
        </p>
      )}
    </div>
  );
}
