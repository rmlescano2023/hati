import { useEffect, useState } from 'react';
import { Button } from '../shared/Button';
import { ModalDialog } from '../shared/ModalDialog';
import { previewFrom, replyCode, useFriendActions } from '../../hooks/useFriends';
import { isInviteToken } from '../../lib/joinedSessions';
import type { FriendLinkOutcome } from '../../types';
import confirm from '../shared/ConfirmDialog.module.css';

type Props = {
  /** The token as it came off the address, not yet checked. */
  raw: string;
  /** Ends the flow. `announce` is what a screen reader hears; `openFriends` opens the Friends page. */
  onClose: (result?: { announce?: string; openFriends?: boolean }) => void;
};

type Stage = 'checking' | 'failed' | 'dead_link' | FriendLinkOutcome;

const TOO_MANY =
  'You have 50 friend requests waiting for an answer. Wait for some to be accepted before sending more.';
const SEND_FAILED = "Couldn't send the request. Check your connection and try again.";

/**
 * What opening someone's add-me link shows (US-F4.4). A link only ever sends a request: it never
 * makes people friends on its own, unless the owner had already asked, in which case "Accept"
 * says so. The token is checked on the server before anything is offered, and a value that isn't
 * even shaped like a token is a dead link without a request.
 */
export function AddMeFlow({ raw, onClose }: Props) {
  const actions = useFriendActions();
  const [stage, setStage] = useState<Stage>(isInviteToken(raw) ? 'checking' : 'dead_link');
  const [name, setName] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isInviteToken(raw)) return;
    let cancelled = false;
    void (async () => {
      const reply = await actions.preview(raw);
      if (cancelled) return;
      const result = previewFrom(reply);
      if (result) {
        setName(result.name);
        setStage(result.outcome);
      } else if (reply?.status === 404 && replyCode(reply) === 'dead_link') {
        setStage('dead_link');
      } else {
        setStage('failed');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [raw, attempt, actions]);

  const who = name ?? 'A Hati user';
  const stay = () => onClose();

  const send = async () => {
    setSending(true);
    setError(null);
    const reply = await actions.request({ token: raw });
    setSending(false);
    const code = replyCode(reply);
    const status = (reply?.body as { status?: unknown } | null)?.status;
    if (reply?.status === 201 || reply?.status === 200) {
      onClose({
        announce:
          status === 'accepted'
            ? `You're now friends with ${who}.`
            : `Friend request sent to ${who}.`,
      });
    } else if (reply?.status === 404 && code === 'dead_link') setStage('dead_link');
    else if (reply?.status === 409 && code === 'own_link') setStage('own');
    else if (reply?.status === 409 && code === 'already_friends') setStage('friends');
    else if (reply?.status === 409 && code === 'too_many_requests') setError(TOO_MANY);
    else setError(SEND_FAILED);
  };

  type Button_ = { label: string; primary?: boolean; busy?: boolean; onClick: () => void };
  const dialog = (title: string, message: string | null, buttons: Button_[]) => (
    <ModalDialog key={stage} labelledBy="add-me-title" onCancel={buttons[0].onClick}>
      <div className={confirm.body}>
        <h2 id="add-me-title" className={confirm.title}>
          {title}
        </h2>
        {message !== null && <p className={confirm.message}>{message}</p>}
        {error !== null && (
          <p role="alert" className={confirm.message}>
            {error}
          </p>
        )}
        <div className={confirm.actions}>
          {buttons.map((b) => (
            <Button
              key={b.label}
              variant={b.primary ? 'primary' : 'default'}
              disabled={b.busy}
              onClick={b.onClick}
            >
              {b.label}
            </Button>
          ))}
        </div>
      </div>
    </ModalDialog>
  );

  const openFriends = () => onClose({ openFriends: true });

  switch (stage) {
    case 'checking':
      return dialog('Checking the add-me link…', null, [{ label: 'Cancel', onClick: stay }]);
    case 'failed':
      return dialog("Couldn't check the add-me link", 'Check your connection and try again.', [
        { label: 'Close', onClick: stay },
        {
          label: 'Try again',
          primary: true,
          onClick: () => {
            setStage('checking');
            setAttempt((n) => n + 1);
          },
        },
      ]);
    case 'own':
      return dialog(
        'This is your add-me link',
        'Share it with people you want to add as friends on Hati.',
        [
          { label: 'Close', onClick: stay },
          { label: 'Open Friends', primary: true, onClick: openFriends },
        ],
      );
    case 'friends':
      return dialog("You're already friends", `You and ${who} are already friends on Hati.`, [
        { label: 'Close', onClick: stay },
        { label: 'Open Friends', primary: true, onClick: openFriends },
      ]);
    case 'requested':
      return dialog(
        'Request already sent',
        `You asked ${who} to be friends. They'll see it in their notifications.`,
        [{ label: 'OK', primary: true, onClick: stay }],
      );
    case 'asked_you':
      return dialog(
        `${who} wants to be friends`,
        `${who} has already sent you a friend request. Accept it, and you'll each see the other's name and payment details.`,
        [
          { label: 'Not now', onClick: stay },
          {
            label: sending ? 'Accepting…' : 'Accept',
            primary: true,
            busy: sending,
            onClick: () => void send(),
          },
        ],
      );
    case 'open':
      return dialog(
        `Add ${who} as a friend?`,
        `Send ${who} a friend request. Once they accept, you'll each see the other's name and payment details.`,
        [
          { label: 'Cancel', onClick: stay },
          {
            label: sending ? 'Sending…' : 'Send friend request',
            primary: true,
            busy: sending,
            onClick: () => void send(),
          },
        ],
      );
    case 'dead_link':
      return dialog(
        "This link doesn't work any more",
        'The person may have reset it. Ask them for their new add-me link.',
        [{ label: 'OK', primary: true, onClick: stay }],
      );
  }
}
