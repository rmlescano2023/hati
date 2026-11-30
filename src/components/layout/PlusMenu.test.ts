import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PlusMenu } from './PlusMenu';

const markup = renderToStaticMarkup(
  createElement(PlusMenu, {
    onNew: () => {},
    onJoin: () => {},
    onClose: () => {},
    toggleId: 'new-session-plus',
  }),
);

describe('PlusMenu markup', () => {
  it('is a named menu', () => {
    expect(markup).toContain('role="menu"');
    expect(markup).toContain('id="plus-menu"');
    expect(markup).toContain('aria-label="New or join a session"');
  });

  it('has two items, New session before Join a session, kept out of the tab order', () => {
    const items = markup.match(/<button[^>]*role="menuitem"[^>]*>[^<]*<\/button>/g) ?? [];
    expect(items).toHaveLength(2);
    expect(items[0]).toContain('>New session<');
    expect(items[1]).toContain('>Join a session<');
    for (const item of items) expect(item).toContain('tabindex="-1"');
  });

  it('has a backdrop that is hidden from assistive technology', () => {
    expect(markup).toMatch(/<div[^>]*aria-hidden="true"[^>]*><\/div>/);
  });

  it('adds no tour target', () => {
    expect(markup).not.toContain('data-tour');
  });
});
