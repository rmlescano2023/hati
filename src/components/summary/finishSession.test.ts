import { createElement } from 'react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FinishSessionDialog } from './FinishSessionDialog';
import { PracticeProfileProvider } from '../../context/ProfileContext';

const source = (path: string) => readFileSync(resolve(__dirname, path), 'utf8');

describe('the Finish Session dialog (AC-1.3)', () => {
  // renderToStaticMarkup can't open a <dialog>, but ModalDialog still prints its content.
  const markup = renderToStaticMarkup(
    createElement(PracticeProfileProvider, {
      children: createElement(FinishSessionDialog, {
        members: ['Ana', 'Ben'],
        onCancel: () => {},
        onConfirm: () => {},
      }),
    }),
  ).replace(/&#x27;/g, "'");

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

describe('where the SOA goes (AC-1.1, A3)', () => {
  it('has no Download SOA on Summary', () => {
    expect(source('../../pages/SummaryPage.tsx')).not.toContain('ExportSoaButton');
  });

  it('hints at the download and hands the close save to the statement job', () => {
    const button = source('./CloseSessionButton.tsx');
    expect(button).toContain('Locks the numbers, downloads the SOA and starts collecting.');
    expect(button).toContain('closeSession(me, resolve)');
    expect(button).toContain('onClosed(closeSaved)');
  });

  it("has no page-footer layout left now that Summary's button is gone", () => {
    expect(source('./ExportSoaButton.tsx')).not.toContain("'block'");
  });
});
