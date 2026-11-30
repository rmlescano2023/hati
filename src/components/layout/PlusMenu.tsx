import { useEffect, useRef, type FocusEvent, type KeyboardEvent } from 'react';
import styles from './PlusMenu.module.css';

type Props = {
  onNew: () => void;
  onJoin: () => void;
  /** `refocus` puts focus back on the + (Escape, Tab); a tap outside or focus leaving doesn't. */
  onClose: (refocus: boolean) => void;
  /** The +'s id. Focus moving to it isn't "leaving", because its own click toggles the menu. */
  toggleId: string;
};

/**
 * What the phone's + opens: "New session" or "Join a session". It sits above the + and the tab
 * pill, with a backdrop that closes it. It is no tour target, because the tour's new-session target is
 * the + itself.
 */
export function PlusMenu({ onNew, onJoin, onClose, toggleId }: Props) {
  const menuRef = useRef<HTMLDivElement>(null);
  const items = () =>
    Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);

  // Opening from the keyboard puts focus on the first item. It also means Escape always reaches
  // this menu's handler, and a tap shows no ring because script focus after a pointer press
  // doesn't match :focus-visible.
  useEffect(() => {
    items()[0]?.focus();
  }, []);

  const keys = (e: KeyboardEvent) => {
    const list = items();
    const at = list.indexOf(document.activeElement as HTMLElement);
    const go = (i: number) => {
      e.preventDefault();
      list[(i + list.length) % list.length]?.focus();
    };
    if (e.key === 'ArrowDown') go(at + 1);
    else if (e.key === 'ArrowUp') go(at - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(list.length - 1);
    else if (e.key === 'Escape' || e.key === 'Tab') {
      // Tab closes rather than moving on from an item that is about to be removed, which would
      // lose the browser's starting point.
      e.preventDefault();
      onClose(true);
    }
  };

  // A modal dialog opening (What's new, a guide offer) takes focus, and the menu goes with it.
  // A null target (a tap on iOS) is ignored, because the backdrop handles taps.
  const leave = (e: FocusEvent) => {
    const to = e.relatedTarget;
    if (!(to instanceof Node)) return;
    if (menuRef.current?.contains(to) || to === document.getElementById(toggleId)) return;
    onClose(false);
  };

  return (
    <>
      {/* Under the tab pill and the + (z 20), over everything else, so a tap outside closes the
          menu and does nothing else, while a tab or the + still works. A click rather than a
          pointer-down, so the tap's click can't land on whatever is underneath. */}
      <div className={styles.backdrop} aria-hidden="true" onClick={() => onClose(false)} />
      <div
        id="plus-menu"
        ref={menuRef}
        role="menu"
        aria-label="New or join a session"
        className={styles.menu}
        onKeyDown={keys}
        onBlur={leave}
      >
        <button type="button" role="menuitem" tabIndex={-1} className={styles.item} onClick={onNew}>
          New session
        </button>
        <button
          type="button"
          role="menuitem"
          tabIndex={-1}
          className={styles.item}
          onClick={onJoin}
        >
          Join a session
        </button>
      </div>
    </>
  );
}
