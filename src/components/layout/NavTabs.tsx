import type { ComponentType, ReactNode } from 'react';
import { useCollapsingNav } from '../../hooks/useCollapsingNav';
import { toConfirmCountLine } from '../../lib/joinedSessions';
import { CollectionIcon, HistoryIcon, HomeIcon } from '../shared/icons';
import { NavLogoButton } from './NavLogoButton';
import styles from './NavTabs.module.css';

export type TabId = 'home' | 'collection' | 'history';

const TABS: { id: TabId; label: string; Icon: ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Home', Icon: HomeIcon },
  { id: 'collection', label: 'Collection', Icon: CollectionIcon },
  { id: 'history', label: 'History', Icon: HistoryIcon },
];

type Props = {
  active: TabId;
  onChange: (tab: TabId) => void;
  /** The nav slot's controls: New (the "+ New Session" button on desktop) and "+ New Collection".
      At phone width the row is the tab bar and New is its last item. */
  actions?: ReactNode;
  /** A small count on a tab, such as the payments waiting for this account's answer on Collection. */
  counts?: Partial<Record<TabId, number>>;
  /** Keeps the phone bar expanded: while the tour points at it, and while New's menu is open above
      it (BR-7, BR-11). */
  keepExpanded?: boolean;
};

export function NavTabs({ active, onChange, actions, counts = {}, keepExpanded = false }: Props) {
  const { collapsed, barRef, logoRef, expand } = useCollapsingNav(active, keepExpanded);
  const waiting = counts.collection ?? 0;
  return (
    <>
      <div
        ref={barRef}
        className={`${styles.row} ${styles.bar} ${collapsed ? styles.collapsed : ''}`}
      >
        <nav className={styles.nav} role="tablist" aria-label="Pages">
          {TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active === id}
              data-tour={`nav-${id}`}
              className={`${styles.tab} ${active === id ? styles.active : ''}`}
              onClick={() => onChange(id)}
            >
              <Icon className={styles.tabIcon} />
              <span className={styles.tabLabel} data-label={label}>
                {label}
              </span>
              {(counts[id] ?? 0) > 0 && (
                <>
                  <span className={styles.count} aria-hidden="true">
                    {(counts[id] ?? 0) > 99 ? '99+' : counts[id]}
                  </span>
                  <span className="visually-hidden">{`, ${toConfirmCountLine(counts[id] ?? 0)}`}</span>
                </>
              )}
            </button>
          ))}
        </nav>
        {actions}
      </div>
      {/* The name uses the real count, as the tab's hidden text does; the "99+" cap is visual only. */}
      <NavLogoButton
        buttonRef={logoRef}
        shown={collapsed}
        dot={waiting > 0}
        onExpand={expand}
        label={`Show navigation${waiting > 0 ? `, ${toConfirmCountLine(waiting)}` : ''}`}
      />
    </>
  );
}
