import type { ComponentType } from 'react';
import { useCollapsingNav } from '../../hooks/useCollapsingNav';
import { BreakdownIcon, ExpensesIcon, SummaryIcon } from '../shared/icons';
import { NavLogoButton } from './NavLogoButton';
import styles from './NavTabs.module.css';

export type SessionTabId = 'expenses' | 'breakdown' | 'summary';

const TABS: { id: SessionTabId; label: string; Icon: ComponentType<{ className?: string }> }[] = [
  { id: 'expenses', label: 'Expenses', Icon: ExpensesIcon },
  { id: 'breakdown', label: 'Breakdown', Icon: BreakdownIcon },
  { id: 'summary', label: 'Summary', Icon: SummaryIcon },
];

type Props = {
  active: SessionTabId;
  onChange: (tab: SessionTabId) => void;
  /** Keeps the phone pill expanded: while the tour points at it, and in a guide's practice (BR-11). */
  keepExpanded?: boolean;
};

/**
 * The workspace's inner nav. Shares NavTabs' styling so both read as one system,
 * including the `.row` wrapper that carries the spacing below the tabs.
 */
export function SessionTabs({ active, onChange, keepExpanded = false }: Props) {
  const { collapsed, barRef, logoRef, expand } = useCollapsingNav(active, keepExpanded);
  return (
    <>
      <div
        ref={barRef}
        className={`${styles.row} ${styles.rowCentered} ${collapsed ? styles.collapsed : ''}`}
      >
        <nav className={styles.nav} role="tablist" aria-label="Session">
          {TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active === id}
              data-tour={`tab-${id}`}
              className={`${styles.tab} ${active === id ? styles.active : ''}`}
              onClick={() => onChange(id)}
            >
              <Icon className={styles.tabIcon} />
              <span className={styles.tabLabel} data-label={label}>
                {label}
              </span>
            </button>
          ))}
        </nav>
      </div>
      <NavLogoButton
        buttonRef={logoRef}
        shown={collapsed}
        onExpand={expand}
        label="Show session tabs"
      />
    </>
  );
}
