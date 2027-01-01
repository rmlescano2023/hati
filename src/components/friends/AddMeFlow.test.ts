import { describe, expect, it } from 'vitest';
import {
  closeOnly,
  resumeAfterName,
  stageAfterPreview,
  stageAfterSend,
} from '../../lib/friendLink';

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

describe('stageAfterSend', () => {
  it('confirms an accepted request as friends, and anything else as sent', () => {
    expect(stageAfterSend('accepted')).toBe('accepted');
    expect(stageAfterSend('pending')).toBe('sent');
    expect(stageAfterSend(undefined)).toBe('sent');
  });
});

describe('resumeAfterName', () => {
  const link = { kind: 'link', raw: 'tok' } as const;
  const paste = { kind: 'friends', adding: 'paste' } as const;

  it('resumes the same place once a name is saved', () => {
    expect(resumeAfterName(link, 'Ana')).toBe(link);
    expect(resumeAfterName(paste, 'Ana')).toBe(paste);
    expect(resumeAfterName({ kind: 'friends', adding: { token: 'tok' } }, 'Ana')).toEqual({
      kind: 'friends',
      adding: { token: 'tok' },
    });
  });

  it('does nothing when Profile closed without a name, or there was nothing to resume', () => {
    expect(resumeAfterName(link, null)).toBeNull();
    expect(resumeAfterName(null, 'Ana')).toBeNull();
  });
});
