import type { RefObject } from 'react';
import { HatiLogo } from './HatiLogo';
import styles from './NavTabs.module.css';

type Props = {
  /** The accessible name, which says what the button does (AC-9.2). */
  label: string;
  /** Whether the bar is collapsed, so the button is on screen. */
  shown: boolean;
  /** The green dot for payments waiting on Collection (BR-8); never on the session pill (Q3). */
  dot?: boolean;
  onExpand: () => void;
  buttonRef: RefObject<HTMLButtonElement>;
};

/**
 * The round Hati button a phone bottom bar collapses into. It is a sibling of the bar, not a child,
 * so it never sits inside the tablist; and it is transparent, because the bar's shrunk surface
 * draws the circle. Hidden by CSS while the bar is expanded, which takes it out of the Tab order
 * and the accessibility tree too.
 */
export function NavLogoButton({ label, shown, dot = false, onExpand, buttonRef }: Props) {
  return (
    <button
      ref={buttonRef}
      type="button"
      className={`${styles.logoButton} ${shown ? styles.logoShown : ''}`}
      aria-label={label}
      onClick={onExpand}
    >
      {/* The button's own name says what it does, so the mark isn't read as "Hati" as well. */}
      <span className={styles.logoMark} aria-hidden="true">
        <HatiLogo />
      </span>
      {dot && <span className={styles.logoDot} aria-hidden="true" />}
    </button>
  );
}
