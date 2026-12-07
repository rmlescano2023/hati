import { describe, expect, it } from 'vitest';
import { closeOnly, stageAfterPreview } from '../../lib/friendLink';

describe('stageAfterPreview (AC-F4.61, AC-F4.62)', () => {
  it('asks an unnamed account to set a name only where a request would be sent', () => {
    expect(stageAfterPreview('open', false)).toBe('no_name');
    expect(stageAfterPreview('open', true)).toBe('open');
  });

  it('leaves every other outcome as it is, so Accept works with no name', () => {
    for (const outcome of ['asked_you', 'requested', 'friends', 'own'] as const) {
      expect(stageAfterPreview(outcome, false)).toBe(outcome);
      expect(stageAfterPreview(outcome, true)).toBe(outcome);
    }
  });
});

describe('closeOnly (AC-F4.51, A21)', () => {
  it('offers Close alone on own and friends when opened from Add friend', () => {
    expect(closeOnly('own', 'friends')).toBe(true);
    expect(closeOnly('friends', 'friends')).toBe(true);
  });

  it('keeps Open Friends when opened from a link, and on every other stage', () => {
    expect(closeOnly('own', 'link')).toBe(false);
    expect(closeOnly('friends', 'link')).toBe(false);
    expect(closeOnly('open', 'friends')).toBe(false);
    expect(closeOnly('dead_link', 'friends')).toBe(false);
  });
});
