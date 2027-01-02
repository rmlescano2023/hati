import { describe, expect, it } from 'vitest';
import {
  WHATS_NEW_NOTES,
  WHATS_NEW_VERSION,
  whatsNewDue,
  whatsNewNotes,
  whatsNewPreviewChoices,
} from './whatsNew';

describe('whatsNewDue', () => {
  const onboarded = '2026-11-01T00:00:00.000Z';

  it('is never due before onboarding, so a new account gets the tour instead', () => {
    expect(whatsNewDue(null, null)).toBe(false);
    expect(whatsNewDue(undefined, null)).toBe(false);
  });

  it('is due to an onboarded account that has seen nothing, or an older release', () => {
    expect(whatsNewDue(onboarded, null)).toBe(true);
    expect(whatsNewDue(onboarded, 0)).toBe(true);
  });

  it('is on release 4', () => {
    expect(WHATS_NEW_VERSION).toBe(4);
  });

  it('is due to an account that saw version 3', () => {
    expect(whatsNewDue(onboarded, 3)).toBe(true);
  });

  it('is not due once the current release has been seen', () => {
    expect(whatsNewDue(onboarded, 4)).toBe(false);
    expect(whatsNewDue(onboarded, 5)).toBe(false);
  });

  it('is due to an account that saw version 2', () => {
    expect(whatsNewDue(onboarded, 2)).toBe(true);
  });

  it('is due to an account that saw version 1 (AC-TG11.5)', () => {
    expect(whatsNewDue(onboarded, 1)).toBe(true);
  });

  it('counts an unreadable version as unseen', () => {
    expect(whatsNewDue(onboarded, '1')).toBe(true);
  });
});

describe('WHATS_NEW_NOTES', () => {
  it('ends at the release the app is on, so a bump without notes is caught', () => {
    expect(WHATS_NEW_VERSION).toBe(Math.max(...WHATS_NEW_NOTES.map((n) => n.version)));
  });

  it('keeps each release as it shipped, newest release first (BR-WC3, OQ-3)', () => {
    expect(WHATS_NEW_NOTES).toEqual([
      {
        version: 4,
        title: 'How to pay.',
        body: "Add your GCash, Maya, bank account or payment QR in Profile. When a session is finished, the SOA lists how to pay everyone who's owed, and members who joined can tap “How to pay” on what they owe.",
      },
      {
        version: 4,
        title: 'Notifications.',
        body: "The bell at the top tells you when someone says they've paid you, when your payment is confirmed or declined, when someone joins your session, and when you get a friend request.",
      },
      {
        version: 4,
        title: 'Friends.',
        body: "Open Friends in your account menu to add people you've shared a session with, or share your add-me link. Send a finished session straight to a friend from “Share with members”, and keep payment details for people who aren't on Hati as saved contacts.",
      },
      {
        version: 3,
        title: 'Joined sessions.',
        body: 'On a finished session, tap “Share with members” and share the link. Each person signs in, picks who they are, and follows what they owe or are owed in their own Collection.',
      },
      {
        version: 3,
        title: "“I've paid.”",
        body: "Members who joined can tell you they've paid. It waits until you confirm or decline it, so you both end up with the same figures.",
      },
      {
        version: 3,
        title: 'Collection and History.',
        body: "Collection now shows only what's still being paid; settled sessions are in History.",
      },
      {
        version: 3,
        title: 'New Collection.',
        body: 'Got an invite link or a picture of its QR? On a computer, click + New Collection in Collection. On a phone, tap New and choose Collection. Then paste the link or upload the picture.',
      },
      {
        version: 3,
        title: 'Payment due dates.',
        body: 'When you finish a session, you can set the date everyone should pay by. It shows on the SOA and on the Collection card, and turns red once it has passed.',
      },
      {
        version: 2,
        title: 'Receipts, item by item.',
        body: "In Custom Amounts, type a receipt the way it's printed: what each person had, dishes people shared, discounts like PWD or senior, and service charges. Hati works out each person's share.",
      },
      {
        version: 2,
        title: 'Guides.',
        body: 'Tap “Need help?” on Expenses or Collection for a quick practice run, or open Tutorials in your account menu.',
        showMeHow: true,
      },
      {
        version: 1,
        title: 'Collection.',
        body: 'A new tab for finished sessions: see who owes you and who you owe, and record payments as they come in, even part payments.',
      },
      {
        version: 1,
        title: 'Your name.',
        body: 'Set it in Profile, in your account menu, so Hati knows which member is you.',
      },
    ]);
  });
});

describe('whatsNewNotes', () => {
  const titles = (notes: { title: string }[]) => notes.map((n) => n.title);
  const latest = ['How to pay.', 'Notifications.', 'Friends.'];
  const v3 = [
    'Joined sessions.',
    "“I've paid.”",
    'Collection and History.',
    'New Collection.',
    'Payment due dates.',
  ];
  const earlierAll = [...v3, 'Receipts, item by item.', 'Guides.', 'Collection.', 'Your name.'];

  it.each([null, 0])('gives everything to an account that has seen %s (AC-WC1.1)', (seen) => {
    const r = whatsNewNotes(seen);
    expect(titles(r.latest)).toEqual(latest);
    expect(titles(r.earlier)).toEqual(earlierAll);
    expect(r.showMeHow).toBe(true);
  });

  it('gives release 1 an account that saw 1 only the notes after it (AC-WC1.2)', () => {
    const r = whatsNewNotes(1);
    expect(titles(r.latest)).toEqual(latest);
    expect(titles(r.earlier)).toEqual([...v3, 'Receipts, item by item.', 'Guides.']);
    expect(r.showMeHow).toBe(true);
  });

  it('gives an account that saw 2 the current notes, with release 3 under Earlier and no guide button (AC-WC1.3)', () => {
    const r = whatsNewNotes(2);
    expect(titles(r.latest)).toEqual(latest);
    expect(titles(r.earlier)).toEqual(v3);
    expect(r.showMeHow).toBe(false);
  });

  it('gives an account that saw 3 the three new notes and nothing under Earlier (AC-X1)', () => {
    const r = whatsNewNotes(3);
    expect(titles(r.latest)).toEqual(latest);
    expect(r.earlier).toEqual([]);
    expect(r.showMeHow).toBe(false);
  });

  it.each([4, 5])('gives nothing to an account that saw %s (AC-WC1.4)', (seen) => {
    expect(whatsNewNotes(seen)).toEqual({ latest: [], earlier: [], showMeHow: false });
  });

  it.each(['1', undefined, {}])('reads %j as unseen (AC-WC1.5)', (seen) => {
    expect(whatsNewNotes(seen)).toEqual(whatsNewNotes(0));
  });

  it.each([null, 0, 1, 2, 3, 4, 5, '1'])(
    'lists a note exactly when whatsNewDue says it is due, for seen %j (BR-WC2)',
    (seen) => {
      const r = whatsNewNotes(seen);
      expect(whatsNewDue('2026-11-01T00:00:00.000Z', seen)).toBe(
        r.latest.length + r.earlier.length > 0,
      );
    },
  );

  describe('with a later release (AC-WC4.1)', () => {
    const v5 = [
      { version: 5, title: 'Five A.', body: 'a' },
      { version: 5, title: 'Five B.', body: 'b' },
    ];

    it('puts the new notes under Latest and the old current ones under Earlier', () => {
      const r = whatsNewNotes(3, [...v5, ...WHATS_NEW_NOTES], 5);
      expect(titles(r.latest)).toEqual(['Five A.', 'Five B.']);
      expect(titles(r.earlier)).toEqual(latest);
    });

    it('shows only the new notes to an account that saw 4', () => {
      const r = whatsNewNotes(4, [...v5, ...WHATS_NEW_NOTES], 5);
      expect(titles(r.latest)).toEqual(['Five A.', 'Five B.']);
      expect(r.earlier).toEqual([]);
    });
  });

  it('never shows a note written ahead of the release bump (BR-WC1)', () => {
    const ahead = [{ version: 5, title: 'Five A.', body: 'a' }, ...WHATS_NEW_NOTES];
    const r = whatsNewNotes(3, ahead);
    expect(titles(r.latest)).toEqual(latest);
    expect(r.earlier).toEqual([]);
  });
});

describe('whatsNewPreviewChoices', () => {
  const today = [
    { seen: 0, label: 'Seen nothing' },
    { seen: 1, label: 'Seen v1' },
    { seen: 2, label: 'Seen v2' },
    { seen: 3, label: 'Seen v3' },
  ];

  it('offers Seen nothing, then each older release, in order (AC-DT3.1, BR-DT1)', () => {
    expect(whatsNewPreviewChoices()).toEqual(today);
  });

  it('adds a choice for the old current release when a later one ships (AC-DT3.6)', () => {
    const v5 = [
      { version: 5, title: 'Five A.', body: 'a' },
      { version: 5, title: 'Five B.', body: 'b' },
    ];
    expect(whatsNewPreviewChoices([...v5, ...WHATS_NEW_NOTES], 5)).toEqual([
      ...today,
      { seen: 4, label: 'Seen v4' },
    ]);
  });

  it('adds nothing for a note written ahead of the release bump (AC-DT3.6, BR-DT1)', () => {
    const ahead = [{ version: 5, title: 'Five A.', body: 'a' }, ...WHATS_NEW_NOTES];
    expect(whatsNewPreviewChoices(ahead)).toEqual(today);
  });

  it('never offers the current release, which would show nothing (BR-DT1)', () => {
    expect(whatsNewPreviewChoices().map((c) => c.seen)).not.toContain(WHATS_NEW_VERSION);
  });
});
