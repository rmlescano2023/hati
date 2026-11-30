import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Button } from '../shared/Button';
import { ModalDialog } from '../shared/ModalDialog';
import {
  JOIN_INPUT_MESSAGES,
  QR_UPLOAD_MAX_BYTES,
  type JoinInputMessage,
} from '../../lib/joinInput';
import { inviteTokenFrom } from '../../lib/joinLink';
import confirm from '../shared/ConfirmDialog.module.css';
import styles from './JoinSessionDialog.module.css';
import { readQrImage } from './readQrImage';

type Props = {
  /** A token-shaped invite, from the pasted text or the QR; the caller hands it to the join flow. */
  onInvite: (token: string) => void;
  onCancel: () => void;
};

/**
 * "New Collection": paste an invite link (or a message holding it, or a bare token), or upload a
 * picture of its QR. Nothing is stored and nothing is sent here; a value that looks like an
 * invite goes on to `JoinFlow`, which checks it with the server. It is mounted only while open,
 * so every opening starts empty.
 */
export function JoinSessionDialog({ onInvite, onCancel }: Props) {
  const [text, setText] = useState('');
  const [message, setMessage] = useState<JoinInputMessage | null>(null);
  const [reading, setReading] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // A picture still being read when the dialog closes is dropped. A ref set by an effect, so it
  // survives StrictMode's double effect as JoinFlow's does.
  const closed = useRef(false);
  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
    };
  }, []);

  useEffect(() => {
    // A phone gets the title, so the keyboard waits until the field is tapped and doesn't cover
    // Upload QR image. A desktop gets the field, ready to paste into.
    if (window.matchMedia('(max-width: 640px)').matches) titleRef.current?.focus();
    else inputRef.current?.focus();
  }, []);

  const change = (e: ChangeEvent<HTMLInputElement>) => {
    setText(e.target.value);
    // "Reading the QR…" stays until the read ends.
    if (message !== null && message !== 'reading') setMessage(null);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (reading || text.trim() === '') return;
    const token = inviteTokenFrom(text);
    if (token === null) setMessage('notInviteLink');
    else onInvite(token);
  };

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // So the same picture can be chosen again after a failed read.
    e.target.value = '';
    if (!file) return;
    if (file.size > QR_UPLOAD_MAX_BYTES) {
      setMessage('tooLarge');
      return;
    }
    setMessage('reading');
    setReading(true);
    const result = await readQrImage(file);
    if (closed.current) return;
    setReading(false);
    if (result.kind !== 'found') {
      setMessage(result.kind);
      return;
    }
    const token = inviteTokenFrom(result.text);
    // A QR that holds an invite goes straight on: choosing the picture was the confirmation.
    if (token === null) setMessage('notInviteQr');
    else onInvite(token);
  };

  return (
    <ModalDialog labelledBy="join-session-title" onCancel={onCancel}>
      <form className={confirm.body} onSubmit={submit} noValidate>
        <h2
          id="join-session-title"
          ref={titleRef}
          tabIndex={-1}
          className={`${confirm.title} ${styles.title}`}
        >
          New Collection
        </h2>
        <p className={styles.subtitle}>Track a shared bill</p>
        <p className={confirm.message}>
          Paste the invite link you were sent, or upload a picture of its QR code.
        </p>
        <div className={styles.field}>
          <label htmlFor="join-session-link" className={styles.label}>
            Invite link
          </label>
          <input
            id="join-session-link"
            ref={inputRef}
            type="text"
            inputMode="url"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={text}
            aria-describedby="join-session-message"
            aria-invalid={message === 'notInviteLink' ? true : undefined}
            onChange={change}
          />
          {/* Always rendered, so a screen reader announces each message as it appears in it. */}
          <p
            id="join-session-message"
            role="status"
            className={message !== null && message !== 'reading' ? styles.error : styles.status}
          >
            {message === null ? '' : JOIN_INPUT_MESSAGES[message]}
          </p>
        </div>
        <Button
          className={styles.upload}
          disabled={reading}
          onClick={() => fileRef.current?.click()}
        >
          Upload QR image
        </Button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void pick(e)} />
        <div className={confirm.actions}>
          <Button onClick={onCancel}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={reading || text.trim() === ''}>
            Continue
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}
