/**
 * The message beside Save to Breakdown: what to say about the latest click.
 * It is pure, so the component only dispatches and renders, and the rules are
 * tested directly.
 */

/** How long a save may run before "Saving…" admits it is slow. */
export const SLOW_SAVE_MS = 10_000;

export type SaveStatus = 'idle' | 'saving' | 'stillSaving' | 'saved' | 'notSaved';

export type SaveMessageState = {
  /** The latest click that saved, so an earlier click's timer or outcome can be told apart. */
  save: number;
  status: SaveStatus;
};

export type SaveMessageAction =
  /** A click that saves what is staged. */
  | { type: 'start'; save: number }
  /** `SLOW_SAVE_MS` has passed since click `save`. */
  | { type: 'slow'; save: number }
  /** The server accepted click `save`'s purchase, or a failure was reported for it. */
  | { type: 'settled'; save: number; saved: boolean }
  /** "+ Add Item", which has always cleared the message. */
  | { type: 'itemAdded' }
  /** The error banner has gone, so nothing is left explaining "Not saved." */
  | { type: 'bannerCleared' };

export const initialSaveMessage: SaveMessageState = { save: 0, status: 'idle' };

const isWaiting = (status: SaveStatus) => status === 'saving' || status === 'stillSaving';

/**
 * Returns `state` itself when nothing changes, so a stale timer costs no
 * render. Save to Breakdown is disabled while nothing is staged, so there is no
 * click to answer with a message about a missing item.
 */
export function saveMessageReducer(
  state: SaveMessageState,
  action: SaveMessageAction,
): SaveMessageState {
  switch (action.type) {
    case 'start':
      return { save: action.save, status: 'saving' };
    case 'slow':
      return action.save === state.save && state.status === 'saving'
        ? { ...state, status: 'stillSaving' }
        : state;
    case 'settled':
      // Saved and Not saved are final: only a click still waiting takes an outcome.
      return action.save === state.save && isWaiting(state.status)
        ? { ...state, status: action.saved ? 'saved' : 'notSaved' }
        : state;
    case 'itemAdded':
      // "Saving…" and "Not saved" stay, so the user still learns how the last
      // purchase went, and isn't told nothing is wrong when it might be.
      return { ...state, status: state.status === 'saved' ? 'idle' : state.status };
    case 'bannerCleared':
      return state.status === 'notSaved' ? { ...state, status: 'idle' } : state;
  }
}

const SAVE_TEXT: Record<SaveStatus, string> = {
  idle: '',
  saving: 'Saving…',
  stillSaving: 'Still saving…',
  saved: 'Saved to Breakdown.',
  notSaved: 'Not saved.',
};

export type SaveMessageTone = 'muted' | 'accent' | 'error';

const SAVE_TONE: Record<SaveStatus, SaveMessageTone> = {
  idle: 'muted',
  saving: 'muted',
  stillSaving: 'muted',
  saved: 'accent',
  notSaved: 'error',
};

/** The one message to show: what to say about the latest save. */
export function saveMessageView(state: SaveMessageState): { text: string; tone: SaveMessageTone } {
  return { text: SAVE_TEXT[state.status], tone: SAVE_TONE[state.status] };
}
