import { readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { JoinSessionDialog } from './JoinSessionDialog';

const markup = renderToStaticMarkup(
  createElement(JoinSessionDialog, { onInvite: () => {}, onCancel: () => {} }),
).replace(/<!-- -->/g, '');

/** The opening tag that contains `part`. */
const tagWith = (part: string) => {
  const at = markup.indexOf(part);
  return markup.slice(markup.lastIndexOf('<', at), markup.indexOf('>', at) + 1);
};

describe('JoinSessionDialog markup', () => {
  it('is a dialog named by its title', () => {
    expect(markup).toContain('<dialog');
    expect(markup).toContain('aria-labelledby="join-session-title"');
    expect(tagWith('id="join-session-title"')).toContain('tabindex="-1"');
    expect(markup).toMatch(/id="join-session-title"[^>]*>New Collection<\/h2>/);
  });

  it('highlights the title as the join prompt does the sharer, and keeps the subtitle grey', () => {
    const css = readFileSync(resolve(__dirname, 'JoinSessionDialog.module.css'), 'utf8');
    const rule = (name: string) =>
      new RegExp(`\\.${name}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';
    expect(rule('title')).toContain('color: var(--accent-text);');
    expect(rule('title')).toContain('font-weight: 600;');
    expect(rule('title')).toContain('font-size: 18px;');
    expect(rule('subtitle')).toContain('color: var(--text2);');
    const joinFlow = readFileSync(resolve(__dirname, 'JoinFlow.module.css'), 'utf8');
    expect(/\.sharer\s*\{([^}]*)\}/.exec(joinFlow)?.[1]).toContain('color: var(--accent-text);');
  });

  it('puts "Track a shared bill" under the title and above the hint', () => {
    const sub = markup.indexOf('>Track a shared bill</p>');
    expect(sub).toBeGreaterThan(markup.indexOf('</h2>'));
    expect(sub).toBeLessThan(markup.indexOf('Paste the invite link'));
  });

  it('explains the two ways in, and labels the field', () => {
    expect(markup).toContain('Paste the invite link you were sent, or upload the QR code.');
    expect(markup).toMatch(/<label for="join-session-link"[^>]*>Invite link<\/label>/);
    expect(tagWith('id="join-session-link"')).toContain('<input');
  });

  it('offers Upload QR image, Cancel and a disabled Continue', () => {
    expect(markup).toContain('Upload QR image');
    expect(markup).toContain('>Cancel<');
    expect(markup).toMatch(/<button[^>]*type="submit"[^>]*disabled=""[^>]*>Continue<\/button>/);
  });

  it('has a hidden file input that takes any image', () => {
    const file = tagWith('type="file"');
    expect(file).toContain('accept="image/*"');
    expect(file).toContain('hidden');
  });

  it('keeps an empty status for messages to appear in, and adds no tour target', () => {
    expect(markup).toMatch(/<p id="join-session-message" role="status"[^>]*><\/p>/);
    expect(markup).not.toContain('data-tour');
  });
});

describe('jsQR loading', () => {
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = resolve(dir, name);
      return statSync(path).isDirectory() ? files(path) : [path];
    });

  it('is imported statically nowhere, so it stays out of the main bundle', () => {
    const offenders = files(resolve(__dirname, '../..')).filter(
      (f) => /\.tsx?$/.test(f) && /from ['"]jsqr['"]/.test(readFileSync(f, 'utf8')),
    );
    expect(offenders).toEqual([]);
  });

  it('is imported on demand by readQrImage', () => {
    expect(readFileSync(resolve(__dirname, './readQrImage.ts'), 'utf8')).toContain(
      "await import('jsqr')",
    );
  });
});
