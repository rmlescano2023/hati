import { useCallback, useSyncExternalStore } from 'react';
import { createFinishSoaJobs, type FinishSoaStatus } from '../lib/finishSoa';

/** The app's one set of finish statement jobs; see `createFinishSoaJobs`. */
export const finishSoaJobs = createFinishSoaJobs();

const noUnsubscribe = () => {};

/** What became of the SOA that finishing this session started, or null when there is none to show. */
export function useFinishSoa(sessionId: string | null): FinishSoaStatus | null {
  const subscribe = useCallback(
    (listener: () => void) =>
      sessionId === null ? noUnsubscribe : finishSoaJobs.subscribe(sessionId, listener),
    [sessionId],
  );
  const getSnapshot = () => (sessionId === null ? null : finishSoaJobs.status(sessionId));
  // The same getter serves a static render, which has no store to subscribe to.
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
