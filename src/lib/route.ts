import type { SessionTabId } from '../components/layout/SessionTabs';
import { isPracticeId } from './practiceId';

/**
 * Top level is three tabs, Home, Collection and History; opening a session
 * swaps the whole shell for that session's workspace, which carries its own
 * inner tabs. Collection can be landed on with one session open, which is
 * where finishing a session goes.
 */
export type RealScreen =
  | { kind: 'home' }
  | {
      kind: 'collection';
      openSessionId?: string;
      previewSettled?: boolean;
      /** How it was reached for `openSessionId`; only an arrival may redirect a settled card (BR-A2). */
      arrival?: 'finish' | 'join' | 'open';
      /**
       * Shown as an entry or link recorded it (Back or Forward, or a link to a card that isn't
       * there), so the page opens no card by itself (owner's answers Q4 and Q5).
       */
      restored?: true;
    }
  | { kind: 'history' }
  | {
      kind: 'historyDetail';
      sessionId: string;
      back: 'history' | 'collection';
      notice?: 'nothingToDo';
    }
  | { kind: 'session'; sessionId: string; tab: SessionTabId };

const TABS: readonly SessionTabId[] = ['expenses', 'breakdown', 'summary'];

/** The server's own limit on an id (`isShortText` in `api/_validate.ts`). */
const ID_MAX = 200;

/**
 * An id as the address carries it. It isn't matched against the `session_` shape: every id the
 * server could have stored has to be reachable, so it only has to be readable, short enough and
 * not a practice id, which never reaches an address (BR-BH18).
 */
function readId(segment: string): string | null {
  let id: string;
  try {
    id = decodeURIComponent(segment);
  } catch {
    return null;
  }
  if (id === '' || id.length > ID_MAX || isPracticeId(id)) return null;
  return id;
}

export function screenToPath(screen: RealScreen): string {
  switch (screen.kind) {
    case 'home':
      return '/';
    case 'collection':
      return screen.openSessionId === undefined
        ? '/collection'
        : `/collection/${encodeURIComponent(screen.openSessionId)}`;
    case 'history':
      return '/history';
    case 'historyDetail':
      return `/history/${encodeURIComponent(screen.sessionId)}`;
    case 'session':
      return `/session/${encodeURIComponent(screen.sessionId)}/${screen.tab}`;
  }
}

/**
 * The screen an address names, or null when it names none. Null always becomes Home, and the load
 * replaces the address with the canonical path, so there's no separate "canonical" flag.
 */
export function parsePath(pathname: string): RealScreen | null {
  const path = pathname !== '/' && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
  const segments = path.split('/').slice(1);
  if (segments.length === 1 && segments[0] === '') return { kind: 'home' };
  const [section, rawId, rawTab, ...rest] = segments;
  if (rest.length > 0) return null;

  if (section === 'collection' || section === 'history') {
    if (rawId === undefined) return { kind: section };
    if (rawTab !== undefined) return null;
    const id = readId(rawId);
    if (id === null) return null;
    return section === 'collection'
      ? { kind: 'collection', openSessionId: id }
      : { kind: 'historyDetail', sessionId: id, back: 'history' };
  }
  if (section === 'session' && rawId !== undefined) {
    const id = readId(rawId);
    if (id === null) return null;
    // An unknown tab falls back to Expenses, as a link to a tab that has gone should (BR-BH17).
    const tab = TABS.find((t) => t === rawTab) ?? 'expenses';
    return { kind: 'session', sessionId: id, tab };
  }
  return null;
}

/**
 * The screen as the address and the stored entry hold it: a fixed key order, and none of the
 * fields that never go in either (AB-a).
 */
export function storedScreen(screen: RealScreen): RealScreen {
  switch (screen.kind) {
    case 'home':
      return { kind: 'home' };
    case 'collection':
      return screen.openSessionId === undefined
        ? { kind: 'collection' }
        : { kind: 'collection', openSessionId: screen.openSessionId };
    case 'history':
      return { kind: 'history' };
    case 'historyDetail':
      return { kind: 'historyDetail', sessionId: screen.sessionId, back: screen.back };
    case 'session':
      return { kind: 'session', sessionId: screen.sessionId, tab: screen.tab };
  }
}

/** Whether two screens are the same place, so moving between them adds no Back step (BR-BH2). */
export function samePlace(a: RealScreen, b: RealScreen): boolean {
  // Safe because `storedScreen` fixes the key order.
  return JSON.stringify(storedScreen(a)) === JSON.stringify(storedScreen(b));
}

/** The session id a screen names, or null. */
export function screenId(screen: RealScreen): string | null {
  switch (screen.kind) {
    case 'collection':
      return screen.openSessionId ?? null;
    case 'historyDetail':
    case 'session':
      return screen.sessionId;
    default:
      return null;
  }
}

/** What Hati writes into `history.state` for each entry it makes. It stays in the tab. */
export type HatiEntry = {
  hati: 1;
  /** Position in this tab's Hati entries: the direction of travel, and how a pop is undone. */
  idx: number;
  /** What the path can't hold, such as History detail's `back`. Always `storedScreen`. */
  screen: RealScreen;
  /** Set on the one entry the first-run tour or a guide holds while it runs (5.6). */
  owner?: 'tour' | 'guide';
};

export function entryFor(screen: RealScreen, idx: number, owner?: 'tour' | 'guide'): HatiEntry {
  const entry: HatiEntry = { hati: 1, idx, screen: storedScreen(screen) };
  if (owner !== undefined) entry.owner = owner;
  return entry;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** An id as a stored entry holds it: a string that passes the same checks as one in an address. */
function storedId(v: unknown): string | null {
  if (typeof v !== 'string' || v === '' || v.length > ID_MAX || isPracticeId(v)) return null;
  return v;
}

function readScreen(raw: unknown): RealScreen | null {
  if (!isRecord(raw)) return null;
  switch (raw.kind) {
    case 'home':
    case 'history':
      return { kind: raw.kind };
    case 'collection': {
      if (raw.openSessionId === undefined) return { kind: 'collection' };
      const id = storedId(raw.openSessionId);
      return id === null ? null : { kind: 'collection', openSessionId: id };
    }
    case 'historyDetail': {
      const id = storedId(raw.sessionId);
      if (id === null || (raw.back !== 'history' && raw.back !== 'collection')) return null;
      return { kind: 'historyDetail', sessionId: id, back: raw.back };
    }
    case 'session': {
      const id = storedId(raw.sessionId);
      const tab = TABS.find((t) => t === raw.tab);
      return id === null || tab === undefined ? null : { kind: 'session', sessionId: id, tab };
    }
    default:
      return null;
  }
}

/** A stored entry Hati wrote, or null for anything else, which is handled as one it didn't. */
export function readEntry(raw: unknown): HatiEntry | null {
  if (!isRecord(raw) || raw.hati !== 1 || !Number.isInteger(raw.idx)) return null;
  if (raw.owner !== undefined && raw.owner !== 'tour' && raw.owner !== 'guide') return null;
  const screen = readScreen(raw.screen);
  if (screen === null) return null;
  return entryFor(screen, raw.idx as number, raw.owner);
}
