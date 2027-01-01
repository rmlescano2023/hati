import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Button } from '../shared/Button';
import { ModalDialog } from '../shared/ModalDialog';
import { QR_UPLOAD_MAX_BYTES, type JoinInputMessage } from '../../lib/joinInput';
import confirm from '../shared/ConfirmDialog.module.css';
import styles from './JoinSessionDialog.module.css';
import { readQrImage } from './readQrImage';

type Props<T> = {
  /** Prefix of the three ids: `${idPrefix}-title`, `${idPrefix}-link`, `${idPrefix}-message`. */
  idPrefix: string;
  title: string;
  /** Shown under the title when given ("Track a shared bill"). */
  subtitle?: string;
  /** The line above the field. */
  hint: string;
  fieldLabel: string;
  /** Reads pasted text or a QR's text; null means it isn't a link this dialog takes. */
  read: (text: string) => T | null;
  /**
   * The texts for each message key. `notInviteLink` and `notInviteQr` mean "not a link this dialog
   * takes", whichever link that is.
   */
  messages: Record<JoinInputMessage, string>;
  /** What was read, from pasted text or straight from a QR; the caller takes it from here. */
  onFound: (value: T) => void;
  onCancel: () => void;
  /** Added to Upload QR code and Continue; Add friend uses it for its 44px phone height. */
  buttonClassName?: string;
};

/**
 * A dialog that takes a link by paste or by a picture of its QR: "New Collection" for an invite
 * link and "Add friend" for an add-me link are this component with their own words and reader.
 * Nothing is stored and nothing is sent here; a value the reader accepts goes on to the caller,
 * which checks it with the server. It is mounted only while open, so every opening starts empty.
 */
export function PasteLinkDialog<T>({
  idPrefix,
  title,
  subtitle,
  hint,
  fieldLabel,
  read,
  messages,
  onFound,
  onCancel,
  buttonClassName,
}: Props<T>) {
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
    // Upload QR code. A desktop gets the field, ready to paste into.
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
    const found = read(text);
    if (found === null) setMessage('notInviteLink');
    else onFound(found);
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
    const found = read(result.text);
    // A QR that holds a link goes straight on: choosing the picture was the confirmation.
    if (found === null) setMessage('notInviteQr');
    else onFound(found);
  };

  return (
    <ModalDialog labelledBy={`${idPrefix}-title`} onCancel={onCancel}>
      <form className={confirm.body} onSubmit={submit} noValidate>
        <h2
          id={`${idPrefix}-title`}
          ref={titleRef}
          tabIndex={-1}
          className={`${confirm.title} ${styles.title}`}
        >
          {title}
        </h2>
        {subtitle !== undefined && <p className={styles.subtitle}>{subtitle}</p>}
        <p className={confirm.message}>{hint}</p>
        <div className={styles.field}>
          <label htmlFor={`${idPrefix}-link`} className={styles.label}>
            {fieldLabel}
          </label>
          <input
            id={`${idPrefix}-link`}
            ref={inputRef}
            type="text"
            inputMode="url"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={text}
            aria-describedby={`${idPrefix}-message`}
            aria-invalid={message === 'notInviteLink' ? true : undefined}
            onChange={change}
          />
          {/* Always rendered, so a screen reader announces each message as it appears in it. */}
          <p
            id={`${idPrefix}-message`}
            role="status"
            className={message !== null && message !== 'reading' ? styles.error : styles.status}
          >
            {message === null ? '' : messages[message]}
          </p>
        </div>
        <Button
          className={buttonClassName ? `${styles.upload} ${buttonClassName}` : styles.upload}
          disabled={reading}
          onClick={() => fileRef.current?.click()}
        >
          Upload QR code
        </Button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void pick(e)} />
        <div className={confirm.actions}>
          <Button onClick={onCancel}>Cancel</Button>
          <Button
            type="submit"
            variant="primary"
            className={buttonClassName}
            disabled={reading || text.trim() === ''}
          >
            Continue
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}
