/**
 * What finishing a session does about its statement, with no React, DOM or
 * `fetch` in it so the ordering rules can be tested directly. Summary unmounts
 * the moment the session is finished, so the work lives here, outside any
 * component, and the screen the app lands on reads its progress.
 */

import { WRITE_TIMEOUT_MS } from './writeQueue';

export type FinishSoaOutcome = 'withQr' | 'noQr' | 'noLinkNeeded' | 'failed';
export type FinishSoaStatus = 'preparing' | FinishSoaOutcome;

/**
 * Waits for the close to save, then asks for the invite link, then downloads
 * the statement. The link is asked for only after the server accepted the
 * close, because it answers 404 for a session it still holds as a draft. A
 * link that can't be had never stops the statement, and finishing itself is
 * never held up by any of this. Never rejects.
 */
export async function runFinishSoa({
  needsLink,
  closeSaved,
  getInviteUrl,
  download,
  closeWaitMs = WRITE_TIMEOUT_MS,
}: {
  /** False for a session with nothing to collect, or a practice session. */
  needsLink: boolean;
  /** Resolves true once the server has accepted the save that closes the session. */
  closeSaved: Promise<boolean>;
  /** Resolves the invite URL, or null when it can't be had. */
  getInviteUrl: () => Promise<string | null>;
  /** Builds and downloads the PDF; rejects when the PDF can't be made. */
  download: (inviteUrl: string | undefined) => Promise<void>;
  /** How long to wait for `closeSaved`; the write deadline by default. */
  closeWaitMs?: number;
}): Promise<FinishSoaOutcome> {
  let url: string | null = null;

  if (needsLink) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const saved = await Promise.race([
      closeSaved,
      new Promise<boolean>((resolve) => {
        timer = setTimeout(() => resolve(false), closeWaitMs);
      }),
    ]);
    clearTimeout(timer);
    if (saved) {
      try {
        url = await getInviteUrl();
      } catch {
        url = null;
      }
    }
  }

  try {
    await download(url ?? undefined);
  } catch {
    return 'failed';
  }
  if (!needsLink) return 'noLinkNeeded';
  return url ? 'withQr' : 'noQr';
}

/**
 * Each session's finish statement job, outside React so it outlives the screen
 * that started it. A finished job's outcome is kept only while a screen that
 * shows it is subscribed: with nobody looking it is dropped, and so is one
 * left behind when the last such screen goes away.
 */
export function createFinishSoaJobs(): {
  /** Runs `run` unless this session already has a job preparing; returns whether it started. */
  start(sessionId: string, run: () => Promise<FinishSoaOutcome>): boolean;
  status(sessionId: string): FinishSoaStatus | null;
  /** Returns the unsubscribe. */
  subscribe(sessionId: string, listener: () => void): () => void;
  /** Forgets a finished outcome (not a running job), e.g. when Download SOA is tapped. */
  dismiss(sessionId: string): void;
} {
  const statuses = new Map<string, FinishSoaStatus>();
  const listeners = new Map<string, Set<() => void>>();

  const notify = (sessionId: string) => {
    listeners.get(sessionId)?.forEach((listener) => listener());
  };

  return {
    start(sessionId, run) {
      if (statuses.get(sessionId) === 'preparing') return false;
      statuses.set(sessionId, 'preparing');
      notify(sessionId);
      void run().then(
        (outcome) => settle(outcome),
        () => settle('failed'),
      );
      return true;

      function settle(outcome: FinishSoaOutcome) {
        if (listeners.has(sessionId)) statuses.set(sessionId, outcome);
        else statuses.delete(sessionId);
        notify(sessionId);
      }
    },
    status: (sessionId) => statuses.get(sessionId) ?? null,
    subscribe(sessionId, listener) {
      const set = listeners.get(sessionId) ?? new Set();
      set.add(listener);
      listeners.set(sessionId, set);
      return () => {
        set.delete(listener);
        if (set.size > 0) return;
        listeners.delete(sessionId);
        if (statuses.get(sessionId) !== 'preparing') statuses.delete(sessionId);
      };
    },
    dismiss(sessionId) {
      const status = statuses.get(sessionId);
      if (status === undefined || status === 'preparing') return;
      statuses.delete(sessionId);
      notify(sessionId);
    },
  };
}
