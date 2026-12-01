import { useEffect, useRef, useState } from 'react';
import { Button } from '../shared/Button';
import { SESSION_NAME_MAX } from '../../lib/sessionName';
import confirmStyles from '../shared/ConfirmDialog.module.css';
// The title and grey line are the New Collection dialog's own styles, shared so the
// two prompts match. Imported after the confirm styles so the title's size wins.
import joinStyles from '../join/JoinSessionDialog.module.css';
import styles from './NewSessionDialog.module.css';

type Props = {
  onCancel: () => void;
  /** Raw text; the store tidies it, and blank means unnamed. */
  onCreate: (raw: string) => void;
};

/**
 * The "+ New Session" prompt. Naming is optional, so Create is always enabled
 * and an empty box simply makes an unnamed session. It is mounted only while
 * open, so every opening starts with an empty box.
 *
 * Built on `<dialog>` like `ConfirmDialog`, and dismissed the same ways: Cancel,
 * Escape or a click on the backdrop all close it without making a session.
 */
export function NewSessionDialog({ onCancel, onCreate }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState('');
  // A double tap on Create, or a held Enter, must still make one session.
  const submitted = useRef(false);
  // Whether the current press began on the backdrop. A drag that starts in the
  // box, say selecting the typed name, and ends past the dialog's edge also
  // fires its click on the dialog element, and must not throw the name away.
  const pressedBackdrop = useRef(false);

  useEffect(() => {
    const dialog = ref.current;
    // Guarded because StrictMode runs this twice, and `showModal` throws on a
    // dialog that is already open. It focuses the first focusable child, which
    // is the name box.
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  useEffect(() => {
    const dialog = ref.current;
    const viewport = window.visualViewport;
    if (!dialog || !viewport) return;
    // The on-screen keyboard opens with the prompt, because the box is focused.
    // It shrinks only the visible part of the page, not the layout the dialog
    // is centred in, so a plain centred dialog can sit behind it. Tracking the
    // visible area lets the phone styles centre the prompt in what can actually
    // be seen, which with the keyboard up is the space above it.
    const track = () => {
      dialog.style.setProperty('--visible-top', `${viewport.offsetTop}px`);
      dialog.style.setProperty('--visible-height', `${viewport.height}px`);
    };
    track();
    viewport.addEventListener('resize', track);
    viewport.addEventListener('scroll', track);
    return () => {
      viewport.removeEventListener('resize', track);
      viewport.removeEventListener('scroll', track);
    };
  }, []);

  const cancel = () => {
    // Closing before unmounting lets the browser hand focus back to the button
    // that opened the prompt.
    ref.current?.close();
    onCancel();
  };

  return (
    <dialog
      ref={ref}
      className={`${confirmStyles.dialog} ${styles.sheet}`}
      aria-labelledby="new-session-title"
      // Fires on Escape and on the browser's own dismiss gestures.
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
      // Pressing the backdrop lands on the dialog element itself, never on its
      // contents, which is how a click outside is told apart from one inside.
      // Both ends of the click must be outside for it to cancel.
      onPointerDown={(e) => {
        pressedBackdrop.current = e.target === ref.current;
      }}
      onClick={(e) => {
        const outside = pressedBackdrop.current && e.target === ref.current;
        pressedBackdrop.current = false;
        if (outside) cancel();
      }}
    >
      <form
        className={confirmStyles.body}
        onSubmit={(e) => {
          e.preventDefault();
          if (submitted.current) return;
          submitted.current = true;
          onCreate(draft);
        }}
      >
        <h2 id="new-session-title" className={`${confirmStyles.title} ${joinStyles.title}`}>
          New Session
        </h2>
        <label htmlFor="new-session-name" className={joinStyles.subtitle}>
          Add session name
        </label>
        <input
          id="new-session-name"
          type="text"
          placeholder="e.g. Boracay trip"
          maxLength={SESSION_NAME_MAX}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <div className={confirmStyles.actions}>
          <Button onClick={cancel}>Cancel</Button>
          <Button type="submit" variant="primary">
            Create
          </Button>
        </div>
      </form>
    </dialog>
  );
}
