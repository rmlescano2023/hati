import { parsePath, samePlace, screenToPath, type HatiEntry, type RealScreen } from './route';

/** A session's status as this account's list holds it, or undefined when it isn't in the list. */
export type StatusOf = (id: string) => 'draft' | 'closed' | undefined;

const HOME: RealScreen = { kind: 'home' };

/**
 * The screen to show for an address or entry that names a session whose state has moved on: a
 * finished session's tab becomes its Collection card, a draft's History detail or card becomes
 * its Expenses tab, and a card that isn't there is dropped. It returns the same object when
 * nothing changes, so callers can tell (BR-BH15, BR-BH16).
 */
export function fixScreen(screen: RealScreen, statusOf: StatusOf, how: 'load' | 'pop'): RealScreen {
  switch (screen.kind) {
    case 'session':
      return statusOf(screen.sessionId) === 'closed'
        ? { kind: 'collection', openSessionId: screen.sessionId, arrival: 'open' }
        : screen;
    case 'historyDetail':
      return statusOf(screen.sessionId) === 'draft'
        ? { kind: 'session', sessionId: screen.sessionId, tab: 'expenses' }
        : screen;
    case 'collection': {
      if (screen.openSessionId === undefined) return screen;
      const status = statusOf(screen.openSessionId);
      if (status === 'draft') {
        return { kind: 'session', sessionId: screen.openSessionId, tab: 'expenses' };
      }
      if (status === undefined) return { kind: 'collection', restored: true };
      // A finished card is opened on a load, which lets Collection send a settled one on to its
      // detail (it needs the profile to know). A pop leaves it to the page's own landing.
      return how === 'load' && screen.arrival !== 'open'
        ? { kind: 'collection', openSessionId: screen.openSessionId, arrival: 'open' }
        : screen;
    }
    default:
      return screen;
  }
}

/**
 * Whether an entry reached by Back or Forward shows something that can't be shown any more, so
 * it should be skipped over (BR-BH8). Asked only once the sessions have loaded.
 */
export function isStale(entry: HatiEntry, statusOf: StatusOf): boolean {
  if (entry.owner !== undefined) return true;
  const { screen } = entry;
  switch (screen.kind) {
    case 'session':
      return statusOf(screen.sessionId) !== 'draft';
    case 'historyDetail':
      return statusOf(screen.sessionId) === undefined;
    case 'collection':
      return screen.openSessionId !== undefined && statusOf(screen.openSessionId) === undefined;
    default:
      return false;
  }
}

export type PopInput = {
  /** `readEntry(event.state)`. */
  entry: HatiEntry | null;
  /** `location.pathname`. */
  path: string;
  cur: number;
  /** The highest idx written or seen. */
  top: number;
  /** The idx a traversal the app started is heading to. */
  expecting: number | null;
  /** The app's "Leave without saving?" is open. */
  leaveOpen: boolean;
  /** There's unsaved work on Expenses and no bypass is set. */
  unsaved: boolean;
  /** Any `<dialog>` is open. */
  dialogOpen: boolean;
  /** A running tour or guide: the idx of its entry, and the path it ends on. */
  owned: { idx: number; endPath: string } | null;
  /** The real screen on view, so an entry that only repeats it can be told from one that moves on. */
  shown: RealScreen;
  loaded: boolean;
  statusOf: StatusOf;
};

export type PopDecision =
  | { type: 'arrived' }
  | { type: 'none' }
  /** `history.go(delta)` puts the entry back, and the pop is ignored. */
  | { type: 'undo'; delta: number }
  /** Undo by `delta`, then ask; Discard does `history.go(target)`. */
  | { type: 'ask'; delta: number; target: number }
  | { type: 'endTutorial'; landed: number; accept: boolean }
  | { type: 'skip'; landed: number; step: 1 | -1 }
  | { type: 'show'; landed: number; screen: RealScreen; write: boolean };

/**
 * What a `popstate` means, as one decision. The rules are in order, and the first that applies
 * wins. An entry Hati didn't write is Clerk's leftover sign-in hash entry, which sits below
 * Hati's first one, so it's numbered one below the current entry.
 */
export function decidePop(i: PopInput): PopDecision {
  const { entry } = i;
  const landed = entry ? entry.idx : i.cur - 1;
  const delta = landed - i.cur;

  if (entry && landed === i.expecting) return { type: 'arrived' };
  if (entry && landed === i.cur) return { type: 'none' };
  // One prompt, with its first destination (BR-BH12).
  if (i.leaveOpen) return { type: 'undo', delta: -delta };

  const parsed = parsePath(i.path) ?? HOME;
  const landedPath = screenToPath(entry ? entry.screen : parsed);
  if (i.owned) return { type: 'endTutorial', landed, accept: landedPath === i.owned.endPath };
  if (i.unsaved && landedPath !== screenToPath(i.shown)) {
    // With a dialog already open, Back is undone and no second one stacks: the work is kept and
    // the prompt is never bypassed (BR-BH11).
    return i.dialogOpen
      ? { type: 'undo', delta: -delta }
      : { type: 'ask', delta: -delta, target: delta };
  }

  if (!entry) {
    const screen = i.loaded ? fixScreen(parsed, i.statusOf, 'load') : parsed;
    return { type: 'show', landed, screen, write: true };
  }

  const step = delta < 0 ? -1 : 1;
  // Idx 0 is the first entry Hati wrote in this tab, so a stale entry there never sends the user
  // out of Hati; at the far end there's nothing to skip to either (BR-BH8).
  const room = step < 0 ? landed > 0 : landed < i.top;
  // An entry that only repeats the screen on view is no move at all, so it is skipped too while
  // there's somewhere to skip to. Going forward at the end of the stack the browser is put back
  // instead, so Forward never lands on a copy of the screen it left; going back at idx 0 the
  // entry is shown, because the next Back is the user's way out of Hati.
  const nothingNew = (screen: RealScreen, write: boolean): PopDecision =>
    step > 0 && samePlace(screen, i.shown)
      ? { type: 'undo', delta: -delta }
      : { type: 'show', landed, screen, write };

  if (i.loaded && isStale(entry, i.statusOf)) {
    if (room) return { type: 'skip', landed, step };
    return nothingNew(fixScreen(entry.screen, i.statusOf, 'load'), true);
  }

  const fixed = i.loaded ? fixScreen(entry.screen, i.statusOf, 'pop') : entry.screen;
  if (samePlace(fixed, i.shown)) {
    if (room) return { type: 'skip', landed, step };
    return nothingNew(fixed, fixed !== entry.screen);
  }
  const screen: RealScreen = fixed.kind === 'collection' ? { ...fixed, restored: true } : fixed;
  return { type: 'show', landed, screen, write: fixed !== entry.screen };
}

/**
 * How a tutorial's entry is used up once it ends at `end`: by going back when it ends where it
 * started, so a later Back goes to the screen before; otherwise by replacing it with the end
 * screen (AC-BH10.5, AC-BH10.6).
 */
export function releaseBy(belowPath: string, end: RealScreen): 'back' | 'replace' {
  return screenToPath(end) === belowPath ? 'back' : 'replace';
}

/**
 * What a failed create does with the session's entry. When it was made from Home, going back
 * returns to the Home entry under it, so Home isn't left twice in a row; from anywhere else the
 * entry becomes Home, as that is where the app lands.
 */
export function failedCreateBy(from: RealScreen): 'back' | 'replace' {
  return from.kind === 'home' ? 'back' : 'replace';
}
