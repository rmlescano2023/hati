import { createElement } from 'react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { FinishSessionDialog } from './FinishSessionDialog';
import { PracticeProfileProvider } from '../../context/ProfileContext';

// The dialog reads the account's saved contacts, which needs Clerk's token. A static render has no
// provider, and no request is made (effects don't run), so a stand-in is all that is needed.
vi.mock('@clerk/clerk-react', () => ({ useAuth: () => ({ getToken: async () => null }) }));

const source = (path: string) => readFileSync(resolve(__dirname, path), 'utf8');

// renderToStaticMarkup can't open a <dialog>, but ModalDialog still prints its content.
const render = (offerDueDate: boolean) =>
  renderToStaticMarkup(
    createElement(PracticeProfileProvider, {
      children: createElement(FinishSessionDialog, {
        members: ['Ana', 'Ben'],
        records: [],
        offerDueDate,
        onCancel: () => {},
        onConfirm: () => {},
      }),
    }),
  ).replace(/&#x27;/g, "'");

describe('the Finish Session dialog (AC-1.3)', () => {
  const markup = render(false);

  it('is titled for the download and says what the SOA carries', () => {
    expect(markup).toContain('Finish Session and Download SOA?');
    expect(markup).toContain(
      'The numbers become final and can no longer be edited. The SOA downloads with an invite QR members can scan to track what they owe. You can track who has paid in Collection, and the session is filed in History.',
    );
  });

  it('confirms with Finish & Download SOA and still offers Cancel', () => {
    expect(markup).toContain('Finish &amp; Download SOA');
    expect(markup).toContain('>Cancel<');
  });
});

describe('the Payment due group in the Finish dialog (AC-1.1, AC-1.3, AC-1.11, AC-1.14)', () => {
  const markup = render(true);

  it('offers the group, with the four chips in order and none pressed', () => {
    expect(markup).toContain('Payment due (optional)');
    const labels = ['In 3 days', 'In 1 week', 'In 2 weeks', 'Pick a date'];
    const at = labels.map((label) => markup.indexOf(`>${label}<`));
    expect(at.every((i) => i > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(markup.match(/aria-pressed="false"/g)).toHaveLength(4);
    expect(markup).not.toContain('aria-pressed="true"');
  });

  it('shows no date input until "Pick a date" is pressed', () => {
    expect(markup).not.toContain('type="date"');
  });

  it('puts the group before the "Which one are you?" picker, so Tab goes chips first', () => {
    // The practice profile matches a member, so the picker isn't rendered here and the order is
    // read from the source.
    const dialog = source('./FinishSessionDialog.tsx');
    expect(dialog.indexOf('Payment due (optional)')).toBeGreaterThan(0);
    expect(dialog.indexOf('Payment due (optional)')).toBeLessThan(dialog.indexOf('<MePicker'));
  });

  it('blocks Finish while the chosen date is out of range', () => {
    const dialog = source('./FinishSessionDialog.tsx');
    expect(dialog).toContain('disabled={dueProblem !== null}');
    expect(dialog).toContain('if (dueProblem !== null) return;');
  });

  it('leaves Finish enabled with no date chosen', () => {
    expect(markup).toMatch(/<button type="submit"[^>]*>Finish &amp; Download SOA/);
    expect(markup).not.toMatch(/<button type="submit"[^>]*disabled/);
  });

  it('shows no group when the session has no settlement line (A10)', () => {
    const none = render(false);
    expect(none).not.toContain('Payment due');
    expect(none).not.toContain('In 3 days');
  });
});

describe('where the SOA goes (AC-1.1, A3)', () => {
  it('has no Download SOA on Summary', () => {
    expect(source('../../pages/SummaryPage.tsx')).not.toContain('ExportSoaButton');
  });

  it('hints at the download and hands the close save to the statement job', () => {
    const button = source('./CloseSessionButton.tsx');
    expect(button).toContain('Locks the numbers, downloads the SOA and starts collecting.');
    expect(button).toContain('closeSession(me, dueDate, payTo, resolve)');
    expect(button).toContain('onClosed(closeSaved, dueDate, payTo)');
  });

  it('offers the due date only for a session that has a settlement line (A10)', () => {
    const button = source('./CloseSessionButton.tsx');
    expect(button).toContain('offerDueDate={settlementPairs({ members, records }).length > 0}');
  });

  it("has no page-footer layout left now that Summary's button is gone", () => {
    expect(source('./ExportSoaButton.tsx')).not.toContain("'block'");
  });
});
