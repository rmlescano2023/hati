import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PasteLinkDialog } from '../join/PasteLinkDialog';
import { ADD_FRIEND_MESSAGES, JOIN_INPUT_MESSAGES } from '../../lib/joinInput';
import { addFriendInputFrom } from '../../lib/friendLink';
import { NameFirstStep } from './NameFirstStep';

const markup = renderToStaticMarkup(
  createElement(PasteLinkDialog, {
    idPrefix: 'add-friend',
    title: 'Add friend',
    hint: 'Paste the add-me link a friend sent you, or upload their QR code.',
    fieldLabel: 'Add-me link',
    read: addFriendInputFrom,
    messages: ADD_FRIEND_MESSAGES,
    onFound: () => {},
    onCancel: () => {},
  }),
).replace(/<!-- -->/g, '');

const tagWith = (part: string) => {
  const at = markup.indexOf(part);
  return markup.slice(markup.lastIndexOf('<', at), markup.indexOf('>', at) + 1);
};

describe('the Add friend dialog (AC-F4.45, AC-F4.59)', () => {
  it('is named by its title, with the hint and field label verbatim', () => {
    expect(markup).toContain('aria-labelledby="add-friend-title"');
    expect(markup).toMatch(/id="add-friend-title"[^>]*>Add friend<\/h2>/);
    expect(markup).toContain('Paste the add-me link a friend sent you, or upload their QR code.');
    expect(markup).toMatch(/<label for="add-friend-link"[^>]*>Add-me link<\/label>/);
    expect(markup).not.toContain('Track a shared bill');
  });

  it('points the field at its message, and keeps the message as a status', () => {
    const input = tagWith('id="add-friend-link"').toLowerCase();
    expect(input).toContain('aria-describedby="add-friend-message"');
    expect(input).toContain('inputmode="url"');
    expect(input).toContain('autocapitalize="none"');
    expect(input).toContain('autocorrect="off"');
    expect(input).toContain('spellcheck="false"');
    expect(markup).toMatch(/<p id="add-friend-message" role="status"[^>]*><\/p>/);
  });

  it('offers Upload QR code before Cancel and a disabled Continue, and adds no tour target', () => {
    expect(markup.indexOf('Upload QR code')).toBeLessThan(markup.indexOf('>Cancel<'));
    expect(markup).toMatch(/<button[^>]*type="submit"[^>]*disabled=""[^>]*>Continue<\/button>/);
    expect(markup).not.toContain('data-tour');
  });
});

describe('ADD_FRIEND_MESSAGES (A19)', () => {
  it('words the two link messages for add-me links', () => {
    expect(ADD_FRIEND_MESSAGES.notInviteLink).toBe(
      "That isn't a Hati add-me link. Paste the whole link, or upload the QR code.",
    );
    expect(ADD_FRIEND_MESSAGES.notInviteQr).toBe("That QR code isn't a Hati add-me link.");
  });

  it("keeps the picture messages identical to the Join dialog's", () => {
    for (const key of ['noQr', 'badImage', 'tooLarge', 'readerFailed', 'reading'] as const) {
      expect(ADD_FRIEND_MESSAGES[key]).toBe(JOIN_INPUT_MESSAGES[key]);
    }
  });
});

describe('NameFirstStep (AC-F4.55, AC-F4.61)', () => {
  const step = renderToStaticMarkup(
    createElement(NameFirstStep, {
      idPrefix: 'add-friend',
      title: 'Add friend',
      onCancel: () => {},
      onOpenProfile: () => {},
    }),
  );

  it('says to set a name, offers Cancel and Open Profile, and has no field', () => {
    expect(step).toContain(
      'Set your name in Profile first, so people can see who&#x27;s asking to be friends.',
    );
    expect(step).toContain('>Cancel<');
    expect(step).toContain('>Open Profile<');
    expect(step).not.toContain('<input');
  });
});
