import { describe, expect, it } from 'vitest';
import {
  initialSaveMessage,
  saveMessageReducer,
  saveMessageView,
  type SaveMessageAction,
  type SaveMessageState,
} from './saveMessage';

/** Runs actions from the initial state, as the component's dispatches would. */
function run(...actions: SaveMessageAction[]): SaveMessageState {
  return actions.reduce(saveMessageReducer, initialSaveMessage);
}

const text = (state: SaveMessageState) => saveMessageView(state).text;

describe('saveMessageReducer and saveMessageView', () => {
  it('starts empty', () => {
    expect(text(initialSaveMessage)).toBe('');
  });

  it('reads Saving… on click, then Saved once confirmed', () => {
    const saving = run({ type: 'start', save: 1 });
    expect(saveMessageView(saving)).toEqual({ text: 'Saving…', tone: 'muted' });
    const saved = saveMessageReducer(saving, { type: 'settled', save: 1, saved: true });
    expect(saveMessageView(saved)).toEqual({
      text: 'Saved to Breakdown.',
      tone: 'accent',
    });
  });

  it('turns Saving… into Still saving… when the slow timer fires (AC-D3.1)', () => {
    const state = run({ type: 'start', save: 1 }, { type: 'slow', save: 1 });
    expect(saveMessageView(state)).toEqual({ text: 'Still saving…', tone: 'muted' });
    expect(text(saveMessageReducer(state, { type: 'settled', save: 1, saved: true }))).toBe(
      'Saved to Breakdown.',
    );
  });

  it('never shows Still saving… after an outcome, whichever fires first (AC-D3.5)', () => {
    const saved = run({ type: 'start', save: 1 }, { type: 'settled', save: 1, saved: true });
    expect(text(saveMessageReducer(saved, { type: 'slow', save: 1 }))).toBe('Saved to Breakdown.');
    const failed = run({ type: 'start', save: 1 }, { type: 'settled', save: 1, saved: false });
    expect(text(saveMessageReducer(failed, { type: 'slow', save: 1 }))).toBe('Not saved.');
  });

  it("ignores an earlier click's timer and outcome (BR-4, BR-D4)", () => {
    const state = run(
      { type: 'start', save: 1 },
      { type: 'start', save: 2 },
      { type: 'slow', save: 1 },
      { type: 'settled', save: 1, saved: true },
    );
    expect(text(state)).toBe('Saving…');
    expect(text(saveMessageReducer(state, { type: 'settled', save: 2, saved: false }))).toBe(
      'Not saved.',
    );
  });

  it('shows Not saved in error colour on a failure, from Saving… or Still saving… (AC-D4.1, AC-D4.2)', () => {
    expect(
      saveMessageView(run({ type: 'start', save: 1 }, { type: 'settled', save: 1, saved: false })),
    ).toEqual({ text: 'Not saved.', tone: 'error' });
    const late = run(
      { type: 'start', save: 1 },
      { type: 'slow', save: 1 },
      { type: 'settled', save: 1, saved: false },
    );
    expect(text(late)).toBe('Not saved.');
  });

  it('keeps Saved and Not saved final, so neither turns into the other (AC-D4.4)', () => {
    const failed = run({ type: 'start', save: 1 }, { type: 'settled', save: 1, saved: false });
    expect(text(saveMessageReducer(failed, { type: 'settled', save: 1, saved: true }))).toBe(
      'Not saved.',
    );
    const saved = run({ type: 'start', save: 1 }, { type: 'settled', save: 1, saved: true });
    expect(text(saveMessageReducer(saved, { type: 'settled', save: 1, saved: false }))).toBe(
      'Saved to Breakdown.',
    );
  });

  it('clears Not saved to empty when the banner clears, never to Saved (AC-D4.7)', () => {
    const failed = run({ type: 'start', save: 1 }, { type: 'settled', save: 1, saved: false });
    const cleared = saveMessageReducer(failed, { type: 'bannerCleared' });
    expect(text(cleared)).toBe('');
    expect(text(saveMessageReducer(cleared, { type: 'settled', save: 1, saved: true }))).toBe('');
  });

  it('leaves every other state alone when the banner clears', () => {
    const saving = run({ type: 'start', save: 1 });
    expect(saveMessageReducer(saving, { type: 'bannerCleared' })).toBe(saving);
    const saved = saveMessageReducer(saving, { type: 'settled', save: 1, saved: true });
    expect(saveMessageReducer(saved, { type: 'bannerCleared' })).toBe(saved);
  });

  it('replaces Not saved with Saving… on the next click (AC-D4.5)', () => {
    const state = run(
      { type: 'start', save: 1 },
      { type: 'settled', save: 1, saved: false },
      { type: 'start', save: 2 },
    );
    expect(text(state)).toBe('Saving…');
  });

  it('clears Saved when an item is added, but keeps Saving… and Not saved (Q1, BR-D9)', () => {
    const saved = run({ type: 'start', save: 1 }, { type: 'settled', save: 1, saved: true });
    expect(text(saveMessageReducer(saved, { type: 'itemAdded' }))).toBe('');
    const saving = run({ type: 'start', save: 1 });
    expect(text(saveMessageReducer(saving, { type: 'itemAdded' }))).toBe('Saving…');
    const failed = saveMessageReducer(saving, { type: 'settled', save: 1, saved: false });
    expect(text(saveMessageReducer(failed, { type: 'itemAdded' }))).toBe('Not saved.');
  });
});
