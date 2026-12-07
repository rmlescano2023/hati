import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react';
import type { NotificationItem } from '../../types';
import { useNotifications, useUnreadCount } from '../../hooks/useNotifications';
import {
  badgeText,
  bellLabel,
  notificationText,
  notificationTime,
  requestLine,
} from '../../lib/notifications';
import { RequestActions } from '../friends/RequestActions';
import { BellIcon } from '../shared/icons';
import styles from './NotificationBell.module.css';

const BELL_ID = 'notifications-bell';

type BellButtonProps = {
  count: number;
  inert: boolean;
  expanded: boolean;
  onClick: () => void;
  id: string;
};

/**
 * The bell itself, with no hooks so a static render can check it. Inert, during the first-run tour
 * and the guides, it shows no badge and does nothing (BR-NT10); it stays focusable, and
 * `aria-disabled` says why a press does nothing.
 */
export function BellButton({ count, inert, expanded, onClick, id }: BellButtonProps) {
  return (
    <button
      type="button"
      id={id}
      className={styles.bell}
      data-tour="notifications-bell"
      aria-label={bellLabel(count, inert)}
      aria-haspopup="dialog"
      aria-expanded={expanded}
      aria-disabled={inert || undefined}
      onClick={inert ? undefined : onClick}
    >
      <BellIcon className={styles.icon} />
      {!inert && count > 0 && (
        <span className={styles.badge} aria-hidden="true">
          {badgeText(count)}
        </span>
      )}
    </button>
  );
}

type Props = {
  /** The first-run tour or a guide is on screen. */
  inert: boolean;
  /** Goes where the notification points. False means it couldn't, and the panel stays open. */
  onOpen: (item: NotificationItem) => boolean;
};

/** The bell and, when it is open, the panel under it. */
export function NotificationBell({ inert, onOpen }: Props) {
  const count = useUnreadCount();
  const list = useNotifications();
  const [open, setOpen] = useState(false);

  const close = (refocus: boolean) => {
    setOpen(false);
    list.close();
    if (refocus) document.getElementById(BELL_ID)?.focus();
  };
  const toggle = () => {
    if (open) {
      close(true);
      return;
    }
    setOpen(true);
    void list.open();
  };

  // A guide starting while the panel is open closes it, so nothing in it can be marked read from
  // inside the guide.
  const { close: closeList } = list;
  useEffect(() => {
    if (inert && open) {
      setOpen(false);
      closeList();
    }
  }, [inert, open, closeList]);

  return (
    <div className={styles.wrap}>
      <BellButton
        id={BELL_ID}
        count={open ? 0 : count}
        inert={inert}
        expanded={open}
        onClick={toggle}
      />
      {open && !inert && (
        <NotificationPanel
          state={list.state}
          onRetry={() => void list.open()}
          onClose={close}
          onTap={(item) => {
            const went = onOpen(item);
            // A successful move lands somewhere else, which takes focus itself.
            if (went) close(false);
            return went;
          }}
        />
      )}
    </div>
  );
}

type PanelProps = {
  state: ReturnType<typeof useNotifications>['state'];
  onRetry: () => void;
  onClose: (refocus: boolean) => void;
  /** Goes where the row points and closes the panel; false when it can't, so the row says so. */
  onTap: (item: NotificationItem) => boolean;
};

function NotificationPanel({ state, onRetry, onClose, onTap }: PanelProps) {
  const ref = useRef<HTMLDivElement>(null);
  /** The rows whose target is gone, which show the message under them (AC-F2.15). */
  const [gone, setGone] = useState<Set<string>>(new Set());

  useEffect(() => {
    ref.current?.focus();
  }, []);

  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose(true);
    }
  };
  // Focus moving out of the panel closes it, except onto the bell, whose own click toggles. A null
  // target (a tap on iOS) is ignored, because the backdrop handles taps.
  const leave = (e: FocusEvent) => {
    const to = e.relatedTarget;
    if (!(to instanceof Node)) return;
    if (ref.current?.contains(to) || to === document.getElementById(BELL_ID)) return;
    onClose(false);
  };

  const now = new Date();

  return (
    <>
      <div className={styles.backdrop} aria-hidden="true" onClick={() => onClose(true)} />
      <div
        ref={ref}
        role="dialog"
        aria-label="Notifications"
        tabIndex={-1}
        className={styles.panel}
        onKeyDown={keys}
        onBlur={leave}
      >
        <h2 className={styles.heading}>Notifications</h2>
        {state === 'loading' && (
          <p className={styles.note} role="status">
            Loading notifications…
          </p>
        )}
        {state === 'error' && (
          <div className={styles.note}>
            <p>Couldn&apos;t load notifications.</p>
            <button type="button" className={styles.retry} onClick={onRetry}>
              Try again
            </button>
          </div>
        )}
        {typeof state === 'object' && state.items.length === 0 && (
          <p className={styles.note}>
            No notifications yet. Payments, friend requests and people joining your sessions show up
            here.
          </p>
        )}
        {typeof state === 'object' && state.items.length > 0 && (
          <ul className={styles.list}>
            {state.items.map((item) => {
              const unread = state.wasUnread.has(item.id);
              return (
                <li key={item.id} className={styles.item}>
                  <button
                    type="button"
                    className={styles.row}
                    onClick={() => {
                      if (!onTap(item)) setGone((g) => new Set(g).add(item.id));
                    }}
                  >
                    {unread && <span className={styles.dot} aria-hidden="true" />}
                    <span className={styles.body}>
                      <span className={unread ? styles.textUnread : styles.text}>
                        {unread && <span className={styles.srOnly}>Unread: </span>}
                        {notificationText(item)}
                      </span>
                      <span className={styles.time}>{notificationTime(item.createdAt, now)}</span>
                    </span>
                  </button>
                  {item.type === 'friend_request' &&
                    (item.requestStatus === 'pending' ? (
                      <div className={styles.line}>
                        <RequestActions
                          id={item.friendshipId}
                          name={item.actorName ?? 'A Hati user'}
                        />
                      </div>
                    ) : (
                      <p className={styles.line}>{requestLine(item)}</p>
                    ))}
                  {gone.has(item.id) && 'title' in item && (
                    <p className={styles.line} role="alert">
                      &ldquo;{item.title}&rdquo; isn&apos;t in your Collection or History any more.
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
