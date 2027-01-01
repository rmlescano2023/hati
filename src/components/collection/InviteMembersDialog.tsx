import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Button } from '../shared/Button';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import { ModalDialog } from '../shared/ModalDialog';
import { QrCode } from './QrCode';
import { canShareFile, makeQrPng } from './saveQr';
import { useFriends } from '../../hooks/useFriends';
import { useInvites } from '../../hooks/useInvites';
import { useProfile } from '../../context/ProfileContext';
import { useSessionsStore } from '../../context/SessionsStoreContext';
import { downloadBlob } from '../../lib/downloadBlob';
import { matchMember } from '../../lib/collection';
import { compareNames } from '../../lib/format';
import {
  inviteIntro,
  joinedRowLine,
  organizerMember,
  removeMessage,
} from '../../lib/joinedSessions';
import { inviteUrl } from '../../lib/joinLink';
import { sessionDisplayTitle } from '../../lib/sessionLabel';
import { qrFileName } from '../../lib/soaName';
import type { Participant, Session } from '../../types';
import confirmStyles from '../shared/ConfirmDialog.module.css';
import pickerStyles from './MePicker.module.css';
import styles from './InviteMembersDialog.module.css';

type Props = {
  /** An owned, finished session. */
  session: Session;
  onClose: () => void;
};

const COPIED_MS = 2000;

/**
 * The organizer's invite dialog: the private link to copy, who has joined as which member, and
 * the two controls that take access back, Remove and Reset (US-1 to US-4). It shows each joiner's
 * Hati profile name and join date and nothing else (D3).
 *
 * The two confirmations are siblings of the dialog, not children, so a click or Escape inside one
 * never reaches the dialog under it.
 */
export function InviteMembersDialog({ session, onClose }: Props) {
  const { getLink } = useInvites();
  const { removeParticipant } = useSessionsStore();
  const title = sessionDisplayTitle(session);
  const fileName = qrFileName(session.name, (session.closedAt ?? session.createdAt).slice(0, 10));

  const [link, setLink] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [linkError, setLinkError] = useState(false);
  // Null until fetched, so the store's copy shows meanwhile.
  const [list, setList] = useState<Participant[] | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  // Shown under the button row, not down with the other errors.
  const [copyError, setCopyError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  // The QR image, drawn as soon as the link loads so the Save QR tap can share it at once. It
  // remembers which link it shows, so a reset can never save the old code.
  const [qr, setQr] = useState<{ link: string; file: File } | null>(null);
  const qrFile = qr !== null && qr.link === link ? qr.file : null;
  const [busy, setBusy] = useState(false);
  // True while a new link is being fetched, so the old link and QR read as updating.
  const [updating, setUpdating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [removing, setRemoving] = useState<Participant | null>(null);

  const linkEl = useRef<HTMLParagraphElement>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout>>();
  // An answer that lands after the dialog has closed is dropped.
  const alive = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLinkError(false);
    const result = await getLink(session.id, false);
    if (!alive.current) return;
    if (result) {
      setLink(inviteUrl(window.location.origin, result.token));
      setList(result.participants);
    } else {
      setLinkError(true);
    }
    setLoading(false);
  }, [getLink, session.id]);

  useEffect(() => {
    alive.current = true;
    void load();
    return () => {
      alive.current = false;
      clearTimeout(copiedTimer.current);
    };
  }, [load]);

  useEffect(() => {
    if (link === null) return;
    let live = true;
    makeQrPng(link, title, fileName).then(
      (file) => {
        if (live && alive.current) setQr({ link, file });
      },
      // Left for the tap to try again, which reports it if it fails too.
      () => {},
    );
    return () => {
      live = false;
    };
  }, [link, title, fileName]);

  // The link only exists in the page after a failed copy, so it can be selected only once it renders.
  useEffect(() => {
    if (copyError !== null && linkEl.current) {
      window.getSelection()?.selectAllChildren(linkEl.current);
    }
  }, [copyError]);

  const participants = [...(list ?? session.participants ?? [])].sort((a, b) =>
    compareNames(a.member, b.member),
  );

  const copy = async () => {
    if (link === null) return;
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setNote('Link copied');
      clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), COPIED_MS);
    } catch {
      // No clipboard, or it refused: the link is shown, and selected by the effect below once it
      // is on screen, for the user to copy.
      setCopyError("Couldn't copy. Select the link below and copy it yourself.");
    }
  };

  const saveQr = async () => {
    if (link === null) return;
    setSaveError(null);
    // The first await is the share itself, so it still counts as the tap's own action on iOS.
    if (qrFile !== null && canShareFile(qrFile)) {
      try {
        await navigator.share({ files: [qrFile], title });
        return;
      } catch (err) {
        // Dismissing the sheet is a choice, not a failure. Anything else falls back to a download.
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }
    try {
      downloadBlob(qrFile ?? (await makeQrPng(link, title, fileName)), fileName);
      setNote('QR image downloaded');
    } catch {
      setSaveError("Couldn't save the QR. Try again.");
    }
  };

  /** Replaces the link. Resolves whether it worked, and says so itself when it didn't. */
  const reset = async (): Promise<boolean> => {
    setUpdating(true);
    const result = await getLink(session.id, true);
    if (!alive.current) return false;
    setUpdating(false);
    if (!result) {
      setError("Couldn't reset the link. Try again.");
      return false;
    }
    setLink(inviteUrl(window.location.origin, result.token));
    setList(result.participants);
    setNote('Invite link reset.');
    return true;
  };

  const confirmReset = async () => {
    setResetting(false);
    setError(null);
    setBusy(true);
    await reset();
    if (alive.current) setBusy(false);
  };

  const confirmRemove = async (participant: Participant, alsoReset: boolean) => {
    setRemoving(null);
    setError(null);
    setBusy(true);
    // The whole remove-then-reset reads as one "Resetting…", not only the second request, so the
    // old link is dimmed for the seconds the removal takes too.
    if (alsoReset) setUpdating(true);
    if (await removeParticipant(session.id, participant.member)) {
      if (!alive.current) return;
      setList((current) =>
        (current ?? session.participants ?? []).filter((p) => p.member !== participant.member),
      );
      // Two requests (A5): if the reset fails after the removal went through, the row is already
      // gone and the dialog says so.
      if (alsoReset) await reset();
    } else if (alive.current) {
      // The link was never replaced, so it is shown as it was.
      if (alsoReset) setUpdating(false);
      setError(`Couldn't remove ${participant.member}. Try again.`);
    }
    if (alive.current) setBusy(false);
  };

  return (
    <>
      <ModalDialog labelledBy="invite-members-title" onCancel={onClose}>
        <div className={confirmStyles.body}>
          <h2 id="invite-members-title" className={confirmStyles.title}>
            Share with members
          </h2>
          <p className={confirmStyles.message}>{inviteIntro(title)}</p>

          {loading && <p className={confirmStyles.message}>Getting the link…</p>}
          {linkError && (
            <div className={styles.linkError}>
              <p role="alert" className={styles.error}>
                Couldn&apos;t get the invite link. Check your connection and try again.
              </p>
              <Button size="sm" onClick={() => void load()}>
                Try again
              </Button>
            </div>
          )}
          {link !== null && !loading && (
            <div
              className={updating ? `${styles.linkBlock} ${styles.updating}` : styles.linkBlock}
              aria-busy={updating}
            >
              <figure className={styles.qrFigure}>
                <figcaption className={styles.qrCaption}>
                  Scan this QR code to join the session.
                </figcaption>
                <QrCode text={link} label={`QR code for the invite link to ${title}`} />
              </figure>
              <p className={styles.qrCaption}>
                Not together? Send the QR or the invite link instead.
              </p>
              <div className={styles.buttonRow}>
                <Button
                  className={styles.rowButton}
                  disabled={updating}
                  onClick={() => void saveQr()}
                >
                  Save QR
                </Button>
                <Button
                  className={copied ? `${styles.rowButton} ${styles.copied}` : styles.rowButton}
                  disabled={updating}
                  onClick={() => void copy()}
                >
                  {copied ? 'Copied' : 'Copy invite link'}
                </Button>
              </div>
              {saveError !== null && (
                <p role="alert" className={`${styles.error} ${styles.actionError}`}>
                  {saveError}
                </p>
              )}
              {copyError !== null && (
                <>
                  <p role="alert" className={`${styles.error} ${styles.actionError}`}>
                    {copyError}
                  </p>
                  <p ref={linkEl} className={styles.link}>
                    {link}
                  </p>
                </>
              )}
            </div>
          )}

          <SendToFriend
            session={session}
            joined={participants.map((p) => p.member)}
            onParticipants={setList}
          />

          <h3 className={styles.heading}>Tracking on Hati</h3>
          {participants.length === 0 ? (
            <p className={confirmStyles.message}>Nobody has joined yet.</p>
          ) : (
            <ul className={styles.list}>
              {participants.map((p) => (
                <li key={p.member} className={styles.row}>
                  <span className={styles.rowText}>
                    <strong className={styles.member}>{p.member}</strong>
                    <span className={styles.rowMeta}>{joinedRowLine(p)}</span>
                  </span>
                  <Button
                    size="sm"
                    disabled={busy}
                    aria-label={`Remove ${p.member}'s account from ${title}`}
                    onClick={() => setRemoving(p)}
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          )}

          {error !== null && (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          )}
          <div className={confirmStyles.actions}>
            <Button disabled={busy || updating || link === null} onClick={() => setResetting(true)}>
              {updating ? 'Resetting…' : 'Reset link'}
            </Button>
            <Button variant="primary" onClick={onClose}>
              Done
            </Button>
          </div>
          <p role="status" className="visually-hidden">
            {note}
          </p>
        </div>
      </ModalDialog>

      <ConfirmDialog
        open={resetting}
        title="Reset the invite link?"
        message="The current link, and the QR on any statement you've already shared, will stop working. Members who already joined keep tracking. You'll get a new link to share."
        confirmLabel="Reset link"
        destructive
        onCancel={() => setResetting(false)}
        onConfirm={() => void confirmReset()}
      />

      {removing !== null && (
        <RemoveParticipantDialog
          participant={removing}
          title={title}
          hasPending={(session.claims ?? []).some((c) => c.debtor === removing.member)}
          onCancel={() => setRemoving(null)}
          onConfirm={(alsoReset) => void confirmRemove(removing, alsoReset)}
        />
      )}
    </>
  );
}

/**
 * "Send to a friend" (US-F4.5): picks an accepted friend and the member they are, and sends the
 * session to their bell, where the ordinary join flow opens with that member preselected. The
 * "As" list is the members nobody has joined as and who aren't the organizer, the same rule the
 * server applies. It holds nothing: the first friend to join takes the member.
 */
function SendToFriend({
  session,
  joined,
  onParticipants,
}: {
  session: Session;
  /** The members someone has joined as, as the dialog last heard from the server. */
  joined: string[];
  onParticipants: (participants: Participant[]) => void;
}) {
  const { send } = useInvites();
  const friends = useFriends();
  const profile = useProfile();
  const [friendId, setFriendId] = useState('');
  const [member, setMember] = useState('');
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const baseId = useId();

  const organizer = organizerMember({ me: session.me, members: session.members }, joined, {
    displayName: profile.displayName,
    nicknames: profile.nicknames,
  });
  const asList = session.members
    .filter((m) => m !== organizer && !joined.includes(m))
    .sort(compareNames);
  // Every member has joined: nothing is left to send, so the block isn't shown (AC-F4.27).
  if (asList.length === 0) return null;

  // A member that was picked and has since been taken is no longer chosen.
  const asValue = asList.includes(member) ? member : '';
  const named = friends.friends
    .filter((f): f is typeof f & { name: string } => f.name !== null)
    .sort((a, b) => compareNames(a.name, b.name));
  const friend = named.find((f) => f.id === friendId);

  const pick = (id: string) => {
    setFriendId(id);
    setMessage(null);
    const f = named.find((n) => n.id === id);
    setMember(
      f ? (matchMember(asList, { displayName: f.name, nicknames: f.nicknames })?.member ?? '') : '',
    );
  };

  const submit = async () => {
    if (!friend || asValue === '') return;
    setSending(true);
    setMessage(null);
    const result = await send(session.id, friend.id, asValue);
    setSending(false);
    switch (result.result) {
      case 'sent':
        setMessage({
          text: `Sent to ${friend.name}. They'll join as ${asValue} once they confirm.`,
          ok: true,
        });
        setFriendId('');
        setMember('');
        break;
      case 'already_joined':
        setMessage({ text: `${friend.name} has already joined this session.`, ok: false });
        break;
      case 'taken':
        setMessage({
          text: `Someone has already joined as ${asValue}. Pick another member.`,
          ok: false,
        });
        // The refreshed participants shorten "As" and "Tracking on Hati".
        onParticipants(result.participants);
        break;
      case 'all_paid':
        setMessage({ text: "Everyone has paid, so there's nothing left to share.", ok: false });
        break;
      case 'gone':
        setMessage({ text: "Couldn't send. Close this and try again.", ok: false });
        break;
      case 'failed':
        setMessage({
          text: "Couldn't send. Check your connection and try again.",
          ok: false,
        });
        break;
    }
  };

  return (
    <section className={styles.send} aria-labelledby={`${baseId}-heading`}>
      <h3 id={`${baseId}-heading`} className={styles.heading}>
        Send to a friend
      </h3>
      {friends.status === 'loading' && (
        <p role="status" className={confirmStyles.message}>
          Loading your friends…
        </p>
      )}
      {friends.status === 'error' && (
        <div className={styles.linkError}>
          <p role="alert" className={styles.error}>
            Couldn&apos;t load your friends.
          </p>
          <Button size="sm" onClick={friends.retry}>
            Try again
          </Button>
        </div>
      )}
      {friends.status === 'ready' && named.length === 0 && (
        <p className={confirmStyles.message}>
          No friends on Hati yet. Add them from Friends in your account menu.
        </p>
      )}
      {friends.status === 'ready' && named.length > 0 && (
        <div className={styles.sendRow}>
          <div className={styles.sendField}>
            <label htmlFor={`${baseId}-friend`}>Friend</label>
            <select id={`${baseId}-friend`} value={friendId} onChange={(e) => pick(e.target.value)}>
              <option value="">Choose a friend</option>
              {named.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.sendField}>
            <label htmlFor={`${baseId}-as`}>As</label>
            <select
              id={`${baseId}-as`}
              value={asValue}
              onChange={(e) => {
                setMember(e.target.value);
                setMessage(null);
              }}
            >
              <option value="">Choose a member</option>
              {asList.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <Button
            size="sm"
            variant="primary"
            className={styles.sendButton}
            disabled={friend === undefined || asValue === '' || sending}
            onClick={() => void submit()}
          >
            {sending ? 'Sending…' : 'Send'}
          </Button>
        </div>
      )}
      {message !== null &&
        (message.ok ? (
          <p role="status" className={confirmStyles.message}>
            {message.text}
          </p>
        ) : (
          <p role="alert" className={styles.error}>
            {message.text}
          </p>
        ))}
    </section>
  );
}

/**
 * Confirms taking a joined account out of the session, with the option to reset the link in the
 * same step, for when the link may have reached someone it shouldn't have. Cancel carries the
 * emphasis and Remove stays quiet, as in a destructive `ConfirmDialog`.
 */
function RemoveParticipantDialog({
  participant,
  title,
  hasPending,
  onCancel,
  onConfirm,
}: {
  participant: Participant;
  title: string;
  /** That account has said they paid something that is still waiting, which removing them withdraws. */
  hasPending: boolean;
  onCancel: () => void;
  onConfirm: (alsoReset: boolean) => void;
}) {
  const [alsoReset, setAlsoReset] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  // A destructive dialog opens on its way out, as `ConfirmDialog` does. The dialog's own first
  // focus lands on the checkbox, and Enter there must never be one keystroke from removing.
  useEffect(() => {
    body.current?.querySelector<HTMLButtonElement>('[data-cancel]')?.focus();
  }, []);
  return (
    <ModalDialog labelledBy="remove-participant-title" onCancel={onCancel}>
      <div ref={body} className={confirmStyles.body}>
        <h2 id="remove-participant-title" className={confirmStyles.title}>
          Remove {participant.member}?
        </h2>
        <p className={confirmStyles.message}>{removeMessage(participant, title, hasPending)}</p>
        <label className={pickerStyles.option}>
          <input
            type="checkbox"
            checked={alsoReset}
            onChange={(e) => setAlsoReset(e.target.checked)}
          />
          <span className={pickerStyles.optionLabel}>Also reset the invite link</span>
        </label>
        <div className={confirmStyles.actions}>
          <Button data-cancel="" variant="primary" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => onConfirm(alsoReset)}>
            Remove
          </Button>
        </div>
      </div>
    </ModalDialog>
  );
}
