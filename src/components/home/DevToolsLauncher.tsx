import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { DevToolsIcon } from '../shared/icons';
import styles from './DevToolsLauncher.module.css';

type Props = {
  /**
   * The page's tools. `close` shuts the panel and puts focus back on the icon. Every tool calls it once it
   * has run, so a dialog the tool opens hands focus back to the icon when it closes.
   */
  children: (close: () => void) => ReactNode;
};

/**
 * Dev-only launcher: one small icon fixed at the centre right of the viewport, which opens a panel of the
 * page's dev tools beside it. It floats because the inline "Dev only" bars it replaces pushed the real page
 * down, so the layout being checked was not the layout users get.
 *
 * Never in a production build: only the lazy, `import.meta.env.DEV`-gated bars import it, so the bundler
 * drops it with them.
 */
export function DevToolsLauncher({ children }: Props) {
  const [open, setOpen] = useState(false);
  const iconRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  // Focusing the icon explicitly, rather than relying on the click, keeps focus there in Safari, which
  // doesn't focus a button when it is clicked.
  const close = () => {
    setOpen(false);
    iconRef.current?.focus();
  };

  useEffect(() => {
    if (open) panelRef.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
  }, [open]);

  // The icon is never shown over a dialog or the tour, so nothing else needs this Escape and no document
  // listener is wanted.
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && open) close();
  };

  return (
    <div className={styles.root} onKeyDown={onKeyDown}>
      <button
        ref={iconRef}
        type="button"
        className={styles.icon}
        aria-label="Dev tools"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <DevToolsIcon />
      </button>
      <div ref={panelRef} id={panelId} className={styles.panel} hidden={!open}>
        <span className={styles.label}>Dev only</span>
        {/* Rendering the tools only while open sends the What's new sub-list back to collapsed each time. */}
        {open && children(close)}
      </div>
    </div>
  );
}
