import { useId, useState } from 'react';
import { Button } from '../shared/Button';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import { MethodDetails } from '../payments/MethodDetails';
import { useProfile } from '../../context/ProfileContext';
import { replyCode, useFriendActions, useFriends } from '../../hooks/useFriends';
import { formatLocalDate, joinNames } from '../../lib/format';
import type { Friend } from '../../types';
import { AddMeBlock } from './AddMeBlock';
import { RequestActions } from './RequestActions';
import styles from './FriendsOnHati.module.css';

const NO_NAME = 'A Hati user';
const TOO_MANY =
  'You have 50 friend requests waiting for an answer. Wait for some to be accepted before sending more.';
const SEND_FAILED = "Couldn't send the request. Check your connection and try again.";

type Props = {
  /** Closes Friends and opens Profile, for the add-me block and the name-first note. */
  onOpenProfile: () => void;
  /** A line to announce when the page loads, such as the result of an add-me flow. */
  announce?: string;
};

const NAME_FIRST = "Set your name in Profile first, so people can see who's asking to be friends.";

/**
 * The Friends page's "Friends on Hati": requests, friends, sent requests, suggestions and the
 * add-me link, in that order, each part only when it has something in it (AC-F4.2). Everything it
 * holds, shown payment details included, is local state, so reopening the page masks it all again
 * (AC-M5). A friend's details can't be changed here; the only action on a friend is Remove.
 */
export function FriendsOnHati({ onOpenProfile, announce }: Props) {
  const friends = useFriends();
  const profile = useProfile();
  // No name: nothing here can send a request, whichever way it is sent (BR-FR13).
  const unnamed = profile.status === 'ready' && profile.displayName === null;
  const actions = useFriendActions();
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [sending, setSending] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [removing, setRemoving] = useState<Friend | null>(null);
  const [note, setNote] = useState(announce ?? '');
  const baseId = useId();

  const setRowError = (key: string, text: string | null) =>
    setRowErrors((e) => {
      const next = { ...e };
      if (text === null) delete next[key];
      else next[key] = text;
      return next;
    });

  const toggle = (id: string) =>
    setExpanded((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const addFriend = async (ref: string, name: string) => {
    setSending(ref);
    setRowError(ref, null);
    const reply = await actions.request({ ref });
    setSending(null);
    const code = replyCode(reply);
    const status = (reply?.body as { status?: unknown } | null)?.status;
    if ((reply?.status === 201 || reply?.status === 200) && status === 'accepted') {
      setNote(`You're now friends with ${name}.`);
      friends.reload();
    } else if (reply?.status === 201 || reply?.status === 200) {
      setNote(`Friend request sent to ${name}.`);
      friends.reload();
    } else if (reply?.status === 404 && code === 'not_found') {
      setRowError(ref, `${name} can't be added from here any more. Ask for their add-me link.`);
      friends.dropSuggestion(ref);
      friends.reload();
    } else if (reply?.status === 409 && code === 'no_name') {
      setRowError(ref, NAME_FIRST);
    } else if (reply?.status === 409 && code === 'too_many_requests') {
      setRowError(ref, TOO_MANY);
    } else if (reply?.status === 409 && code === 'already_friends') {
      friends.reload();
    } else {
      setRowError(ref, SEND_FAILED);
    }
  };

  const confirmRemove = async (friend: Friend) => {
    setRemoving(null);
    const name = friend.name ?? 'this friend';
    setRowError(friend.id, null);
    const reply = await actions.remove(friend.id);
    if (reply?.status === 200) {
      setNote(`${name} removed from your friends.`);
      friends.reload();
    } else {
      setRowError(friend.id, `Couldn't remove ${name}. Try again.`);
    }
  };

  const empty =
    friends.status === 'ready' &&
    friends.friends.length === 0 &&
    friends.incoming.length === 0 &&
    friends.outgoing.length === 0 &&
    friends.suggestions.length === 0;

  return (
    <section className={styles.section} aria-labelledby={`${baseId}-heading`}>
      <h3 id={`${baseId}-heading`} className={styles.heading}>
        Friends on Hati
      </h3>

      {friends.status === 'loading' && (
        <p role="status" className={styles.note}>
          Loading your friends…
        </p>
      )}
      {friends.status === 'error' && (
        <>
          <p role="alert" className={styles.note}>
            Couldn&apos;t load your friends.
          </p>
          <div>
            <Button size="sm" onClick={friends.retry}>
              Try again
            </Button>
          </div>
        </>
      )}

      {friends.status === 'ready' && (
        <>
          {empty && (
            <p className={styles.note}>
              No friends yet. Share your add-me link below. People you&apos;ve shared a session with
              also show up here.
            </p>
          )}

          {friends.incoming.length > 0 && (
            <div className={styles.part}>
              <h4 className={styles.subheading}>Requests</h4>
              <ul className={styles.list}>
                {friends.incoming.map((r) => (
                  <li key={r.id} className={styles.item}>
                    <span className={styles.name}>{r.name ?? NO_NAME} wants to be friends</span>
                    <RequestActions
                      id={r.id}
                      name={r.name ?? NO_NAME}
                      onAnswered={friends.reload}
                    />
                  </li>
                ))}
              </ul>
            </div>
          )}

          {friends.friends.length > 0 && (
            <div className={styles.part}>
              <h4 className={styles.subheading}>Your friends</h4>
              <ul className={styles.list}>
                {friends.friends.map((f) => {
                  const name = f.name ?? 'this friend';
                  const open = expanded.has(f.id);
                  const detailsId = `${baseId}-details-${f.id}`;
                  return (
                    <li key={f.id} className={styles.item}>
                      <span className={styles.name}>{f.name ?? 'No name set'}</span>
                      {f.nicknames.length > 0 && (
                        <span className={styles.note}>Also goes by {joinNames(f.nicknames)}</span>
                      )}
                      <span className={styles.note}>Friends since {formatLocalDate(f.since)}</span>
                      {f.payMethods.length === 0 ? (
                        <span className={styles.note}>No payment details yet.</span>
                      ) : (
                        <>
                          <div>
                            <Button
                              size="sm"
                              variant="ghost"
                              className={`link-action ${styles.touch}`}
                              aria-expanded={open}
                              aria-controls={detailsId}
                              onClick={() => toggle(f.id)}
                            >
                              {open ? 'Hide payment details' : 'Show payment details'}
                            </Button>
                          </div>
                          {open && (
                            <div id={detailsId}>
                              <MethodDetails
                                methods={f.payMethods}
                                member={name}
                                preferredTag
                                masked
                              />
                            </div>
                          )}
                        </>
                      )}
                      <div>
                        <Button
                          size="sm"
                          variant="ghost"
                          className={styles.touch}
                          aria-label={`Remove ${name} from your friends`}
                          onClick={() => setRemoving(f)}
                        >
                          Remove friend
                        </Button>
                      </div>
                      {rowErrors[f.id] !== undefined && (
                        <p role="alert" className={styles.error}>
                          {rowErrors[f.id]}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {friends.outgoing.length > 0 && (
            <div className={styles.part}>
              <h4 className={styles.subheading}>Sent requests</h4>
              <ul className={styles.list}>
                {friends.outgoing.map((r) => (
                  <li key={r.id} className={`${styles.item} ${styles.row}`}>
                    <span className={styles.name}>{r.name ?? NO_NAME}</span>
                    <span className={styles.chip}>Requested</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {friends.suggestions.length > 0 && (
            <div className={styles.part}>
              <h4 className={styles.subheading}>People you may know</h4>
              {unnamed && (
                <>
                  <p className={styles.note}>{NAME_FIRST}</p>
                  <div>
                    <Button size="sm" className={styles.touch} onClick={onOpenProfile}>
                      Open Profile
                    </Button>
                  </div>
                </>
              )}
              <ul className={styles.list}>
                {friends.suggestions.map((s) => (
                  <li key={s.ref} className={styles.item}>
                    <div className={styles.row}>
                      <span className={styles.name}>{s.name}</span>
                      {!unnamed && (
                        <Button
                          size="sm"
                          className={styles.touch}
                          disabled={sending !== null}
                          aria-label={`Add ${s.name} as a friend`}
                          onClick={() => void addFriend(s.ref, s.name)}
                        >
                          {sending === s.ref ? 'Sending…' : 'Add friend'}
                        </Button>
                      )}
                    </div>
                    {rowErrors[s.ref] !== undefined && (
                      <p role="alert" className={styles.error}>
                        {rowErrors[s.ref]}
                      </p>
                    )}
                    {rowErrors[s.ref] === NAME_FIRST && !unnamed && (
                      <div>
                        <Button size="sm" className={styles.touch} onClick={onOpenProfile}>
                          Open Profile
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      {note !== '' && (
        <p role="status" className={styles.note}>
          {note}
        </p>
      )}

      <AddMeBlock onOpenProfile={onOpenProfile} />

      <ConfirmDialog
        open={removing !== null}
        destructive
        title={`Remove ${removing?.name ?? 'this friend'}?`}
        message={`You'll stop seeing each other's payment details, and Hati won't fill in ${removing?.name ?? 'this friend'}'s details when you finish a session. ${removing?.name ?? 'this friend'} isn't told. Sessions already finished keep the details on their SOA. To be friends again, one of you sends a new request.`}
        confirmLabel="Remove"
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (removing) void confirmRemove(removing);
        }}
      />
    </section>
  );
}
