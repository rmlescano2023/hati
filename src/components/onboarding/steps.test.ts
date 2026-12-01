import { describe, expect, it } from 'vitest';
import { TOUR_STEPS, screenMatches, wentToNextStep } from './steps';

describe('screenMatches', () => {
  it('matches a top-level screen by kind', () => {
    expect(screenMatches({ kind: 'home' }, { kind: 'home' })).toBe(true);
    expect(screenMatches({ kind: 'home' }, { kind: 'history' })).toBe(false);
  });

  it('matches a session screen only on the same tab', () => {
    const step = { kind: 'session', tab: 'breakdown' } as const;
    expect(screenMatches(step, { kind: 'session', tab: 'breakdown' })).toBe(true);
    expect(screenMatches(step, { kind: 'session', tab: 'summary' })).toBe(false);
  });

  it('does not match a session step against a top-level screen', () => {
    expect(screenMatches({ kind: 'session', tab: 'expenses' }, { kind: 'home' })).toBe(false);
  });
});

describe('the tour sequence', () => {
  it('starts on Home, so a fresh account sees it immediately', () => {
    expect(TOUR_STEPS[0].screen).toEqual({ kind: 'home' });
  });

  it('ends on History', () => {
    expect(TOUR_STEPS[TOUR_STEPS.length - 1].screen).toEqual({ kind: 'history' });
  });

  it('visits every part of the app', () => {
    const seen = new Set(
      TOUR_STEPS.map((s) =>
        s.screen.kind === 'session' ? `session:${s.screen.tab}` : s.screen.kind,
      ),
    );
    expect([...seen].sort()).toEqual([
      'collection',
      'history',
      'home',
      'session:breakdown',
      'session:expenses',
      'session:summary',
    ]);
  });

  it('shows Collection after leaving the workspace and before History', () => {
    const collection = TOUR_STEPS.findIndex((s) => s.target === 'nav-collection');
    const back = TOUR_STEPS.findIndex((s) => s.target === 'workspace-back');
    expect(collection).toBe(back + 1);
    expect(collection).toBe(TOUR_STEPS.length - 2);
  });

  it('enters and leaves the session workspace exactly once', () => {
    // Home appears twice on purpose — the tour goes in, then comes back out to
    // show that leaving keeps the session. But bouncing in and out of the
    // workspace would read as the app navigating at random.
    const inSession = TOUR_STEPS.map((s) => s.screen.kind === 'session');
    const entries = inSession.filter((v, i) => v && !inSession[i - 1]).length;
    expect(entries).toBe(1);
  });

  it('moves through the session tabs in the order the app presents them', () => {
    const tabs = TOUR_STEPS.flatMap((s) => (s.screen.kind === 'session' ? [s.screen.tab] : []));
    const order = ['expenses', 'breakdown', 'summary'] as const;
    const firstSeen = order.map((t) => tabs.indexOf(t));
    expect(firstSeen.every((n) => n >= 0)).toBe(true);
    expect([...firstSeen].sort((a, b) => a - b)).toEqual(firstSeen);
  });

  it('never points at a screen the reader is not on yet', () => {
    // The targets named after navigation say which screen they belong to:
    // `tab-summary` is the Summary tab, `nav-history` the History tab. A step
    // highlighting one of those while the reader is somewhere else describes a
    // page that is not in front of them — which is what pointing at the
    // Breakdown tab from the Expenses page used to do.
    for (const step of TOUR_STEPS) {
      const tab = /^tab-(.+)$/.exec(step.target)?.[1];
      if (tab) {
        expect(step.screen).toEqual({ kind: 'session', tab });
        continue;
      }
      const nav = /^nav-(.+)$/.exec(step.target)?.[1];
      if (nav) expect(step.screen).toEqual({ kind: nav });
    }
  });

  it('gives every step a target and some words', () => {
    for (const step of TOUR_STEPS) {
      expect(step.target).toMatch(/^[a-z-]+$/);
      expect(step.title.length).toBeGreaterThan(0);
      expect(step.content.length).toBeGreaterThan(20);
    }
  });
});

describe('wentToNextStep', () => {
  it('treats tapping the highlighted New Session on the first step as pressing Next', () => {
    // The tap opens the new session on Expenses, which is where Next goes.
    expect(TOUR_STEPS[0].target).toBe('new-session');
    expect(wentToNextStep(0, { kind: 'session', tab: 'expenses' })).toBe(true);
  });

  it('does not count going anywhere else as following the tour', () => {
    expect(wentToNextStep(0, { kind: 'history' })).toBe(false);
    expect(wentToNextStep(0, { kind: 'session', tab: 'summary' })).toBe(false);
  });

  it('has no next step to go to from the last one', () => {
    expect(wentToNextStep(TOUR_STEPS.length - 1, { kind: 'home' })).toBe(false);
  });
});

describe('the Summary step', () => {
  it('says finishing downloads the statement, and still points at the Summary tab (AC-1.11)', () => {
    const step = TOUR_STEPS.find((s) => s.target === 'tab-summary');
    expect(step?.content).toBe(
      'Summary works out who pays whom, cancelling debts that run both ways. When the numbers are final, finish the session: it downloads the statement as a PDF and starts collecting.',
    );
  });
});
