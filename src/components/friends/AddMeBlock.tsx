import { useEffect, useRef, useState } from 'react';
import { Button } from '../shared/Button';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import { QrCode } from '../collection/QrCode';
import { saveQrFile } from '../collection/saveQr';
import { useProfile } from '../../context/ProfileContext';
import { replyCode, useFriendActions } from '../../hooks/useFriends';
import { friendUrl } from '../../lib/friendLink';
import { addMeQrFileName } from '../../lib/soaName';
import styles from './AddMeBlock.module.css';

type Props = {
  /** Closes Friends and opens Profile, for a person with no name yet. */
  onOpenProfile: () => void;
};

const COPIED_MS = 2000;

/**
 * "Your add-me link": the personal link and QR that send their owner a friend request (AC-F4.13 to
 * AC-F4.15). The link is only fetched when asked for, so a visit to Friends never mints one.
 */
export function AddMeBlock({ onOpenProfile }: Props) {
  const profile = useProfile();
  const actions = useFriendActions();
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [noName, setNoName] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const linkEl = useRef<HTMLParagraphElement>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      clearTimeout(copiedTimer.current);
    };
  }, []);

  // The link only exists in the page after a failed copy, so it is selected once it renders.
  useEffect(() => {
    if (copyError !== null && linkEl.current) {
      window.getSelection()?.selectAllChildren(linkEl.current);
    }
  }, [copyError]);

  const url = token === null ? null : friendUrl(window.location.origin, token);

  const load = async (reset: boolean): Promise<void> => {
    setLoading(true);
    setFailed(false);
    const reply = await actions.link(reset);
    if (!alive.current) return;
    setLoading(false);
    const body = reply?.body as { token?: unknown } | null;
    if (reply?.status === 200 && typeof body?.token === 'string') {
      setToken(body.token);
      setCopyError(null);
      setSaveError(null);
      if (reset) setNote('Add-me link reset.');
    } else if (reply?.status === 409 && replyCode(reply) === 'no_name') {
      setNoName(true);
    } else {
      setFailed(true);
    }
  };

  const copy = async () => {
    if (url === null) return;
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setNote('Link copied');
      clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), COPIED_MS);
    } catch {
      // No clipboard, or it refused: the link is shown, and selected once it is on screen.
      setCopyError("Couldn't copy. Select the link below and copy it yourself.");
    }
  };

  const saveQr = async () => {
    if (url === null) return;
    setSaveError(null);
    const result = await saveQrFile(url, 'Add me on Hati', addMeQrFileName(profile.displayName));
    if (result === 'failed') setSaveError("Couldn't save the QR. Try again.");
    else if (result === 'downloaded') setNote('QR image downloaded');
  };

  return (
    <section className={styles.block} aria-labelledby="add-me-heading">
      <h4 id="add-me-heading" className={styles.heading}>
        Your add-me link
      </h4>

      {profile.status === 'loading' && (
        <p role="status" className={styles.note}>
          Loading your profile…
        </p>
      )}
      {profile.status === 'error' && (
        <p role="alert" className={styles.error}>
          Couldn&apos;t load your profile.
        </p>
      )}
      {profile.status === 'ready' && (profile.displayName === null || noName) && (
        <>
          <p className={styles.note}>
            Set your name in Profile first, so people can see who they&apos;re adding.
          </p>
          <div>
            <Button size="sm" onClick={onOpenProfile}>
              Open Profile
            </Button>
          </div>
        </>
      )}
      {profile.status === 'ready' && profile.displayName !== null && !noName && (
        <>
          {url === null && (
            <div>
              <Button size="sm" disabled={loading} onClick={() => void load(false)}>
                {loading ? 'Getting the link…' : 'Show my add-me link'}
              </Button>
            </div>
          )}
          {url !== null && (
            <div className={loading ? `${styles.shown} ${styles.updating}` : styles.shown}>
              <figure className={styles.qrFigure}>
                <QrCode text={url} label="QR code for your add-me link" />
              </figure>
              <p className={styles.link}>{url}</p>
              <div className={styles.buttonRow}>
                <Button size="sm" disabled={loading} onClick={() => void saveQr()}>
                  Save QR
                </Button>
                <Button
                  size="sm"
                  className={copied ? styles.copied : undefined}
                  disabled={loading}
                  onClick={() => void copy()}
                >
                  {copied ? 'Copied' : 'Copy link'}
                </Button>
                <Button size="sm" disabled={loading} onClick={() => setResetting(true)}>
                  Reset link
                </Button>
              </div>
              {saveError !== null && (
                <p role="alert" className={styles.error}>
                  {saveError}
                </p>
              )}
              {copyError !== null && (
                <>
                  <p role="alert" className={styles.error}>
                    {copyError}
                  </p>
                  <p ref={linkEl} className={styles.link}>
                    {url}
                  </p>
                </>
              )}
              <p className={styles.note}>
                Anyone with this link can send you a friend request. You decide whether to accept.
              </p>
            </div>
          )}
          {failed && (
            <>
              <p role="alert" className={styles.error}>
                Couldn&apos;t load your add-me link. Try again.
              </p>
              <div>
                <Button size="sm" onClick={() => void load(false)}>
                  Try again
                </Button>
              </div>
            </>
          )}
        </>
      )}
      <p role="status" className="visually-hidden">
        {note}
      </p>

      <ConfirmDialog
        open={resetting}
        title="Reset your add-me link?"
        message="The old link and QR stop working at once. Requests already sent stay, and your friends stay friends."
        confirmLabel="Reset link"
        onCancel={() => setResetting(false)}
        onConfirm={() => {
          setResetting(false);
          void load(true);
        }}
      />
    </section>
  );
}
