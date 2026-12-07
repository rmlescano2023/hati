import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { Button } from '../components/shared/Button';
import { EmptyState } from '../components/shared/EmptyState';
import { useSessionsStore } from './SessionsStoreContext';
import type { ItemRef } from '../lib/includeMember';
import type { StagedItem } from '../lib/staging';
import type { NewPurchaseRecord, PayTo, PurchaseRecord } from '../types';

/**
 * The shape every page and component inside a session workspace consumes. It is
 * deliberately unchanged from when the app had a single global session, so
 * `MemberList`, `PurchaseItemCard`, `DevDataBar`, Breakdown and Summary need to
 * know nothing about sessions at all.
 */
type AppDataValue = {
  members: string[];
  records: PurchaseRecord[];
  addMember: (rawName: string, include?: ItemRef[]) => boolean;
  removeMember: (name: string) => void;
  clearMembers: () => void;
  /** `onSettled` hears whether the server accepted the purchases; see the store's `addRecords`. */
  addRecords: (inputs: NewPurchaseRecord[], onSettled?: (saved: boolean) => void) => void;
  removeRecord: (recordId: string) => void;
  removeItem: (recordId: string, itemId: string) => void;
  /** Writes an edited saved item back in one change; see the store's `saveItemEdit`. */
  saveItemEdit: (ref: ItemRef, next: StagedItem) => void;
  /**
   * Finishes the session; `me` is who the user said they are in it, or null for no pick, and
   * `dueDate` the day chosen to be paid by, or null for none, and `payTo` the receivers' payment
   * details, or null for none. `onSettled` hears whether the server accepted the close; see the
   * store's `closeSession`.
   */
  closeSession: (
    me: string | null,
    dueDate: string | null,
    payTo: PayTo | null,
    onSettled?: (saved: boolean) => void,
  ) => void;
  replaceData: (data: { members: string[]; records: PurchaseRecord[] }) => void;
  resetAll: () => void;
};

const AppDataContext = createContext<AppDataValue | null>(null);

/**
 * Binds the sessions store to one open session. Mounted by the session
 * workspace rather than at the app root, so which session `useAppData()` refers
 * to is decided purely by which provider is wrapping the tree.
 */
export function AppDataProvider({
  sessionId,
  onBack,
  children,
}: {
  sessionId: string;
  /** Where "Back to Home" goes when the session has gone, since the workspace's own bar goes with it. */
  onBack: () => void;
  children: ReactNode;
}) {
  const store = useSessionsStore();
  const session = store.sessions.find((s) => s.id === sessionId);

  const value = useMemo<AppDataValue | null>(() => {
    if (!session) return null;
    return {
      members: session.members,
      records: session.records,
      addMember: (name, include) => store.addMember(sessionId, name, include),
      removeMember: (name) => store.removeMember(sessionId, name),
      clearMembers: () => store.clearMembers(sessionId),
      addRecords: (inputs, onSettled) => store.addRecords(sessionId, inputs, onSettled),
      removeRecord: (recordId) => store.removeRecord(sessionId, recordId),
      removeItem: (recordId, itemId) => store.removeItem(sessionId, recordId, itemId),
      saveItemEdit: (ref, next) => store.saveItemEdit(sessionId, ref, next),
      closeSession: (me, dueDate, payTo, onSettled) =>
        store.closeSession(sessionId, me, dueDate, payTo, onSettled),
      replaceData: (data) => store.replaceSessionData(sessionId, data),
      // Scoped to this session on purpose: the dev Reset button should not be
      // able to wipe other drafts or anything already filed into History.
      resetAll: () => store.replaceSessionData(sessionId, { members: [], records: [] }),
    };
  }, [session, store, sessionId]);

  if (!value) {
    return (
      <EmptyState title="Session not found" description="It may have been closed elsewhere.">
        <Button onClick={onBack}>← Back to Home</Button>
      </EmptyState>
    );
  }

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAppData(): AppDataValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used inside <AppDataProvider>');
  return ctx;
}

/**
 * The same context, but tolerant of there being no open session. History
 * renders the read-only Breakdown cards outside any session workspace, so the
 * components behind them must be able to render without a provider — their
 * editing callbacks are unreachable there anyway.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function useAppDataOptional(): AppDataValue | null {
  return useContext(AppDataContext);
}
