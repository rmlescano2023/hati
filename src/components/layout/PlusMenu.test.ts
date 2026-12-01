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
    expect(markup).toContain('aria-label="New"');
  });

  it('has two items, Session before Collection, kept out of the tab order', () => {
    const items = markup.match(/<button[^>]*role="menuitem"[\s\S]*?<\/button>/g) ?? [];
    expect(items).toHaveLength(2);
    for (const item of items) expect(item).toContain('tabindex="-1"');
    expect(items[0]).toContain('aria-labelledby="plus-menu-session"');
    expect(items[1]).toContain('aria-labelledby="plus-menu-collection"');
  });

  it('names each item by its title and describes it by its subtitle, with a hidden icon', () => {
    const items = markup.match(/<button[^>]*role="menuitem"[\s\S]*?<\/button>/g) ?? [];
    const rows = [
      ['session', 'Session', 'Log what everyone spent'],
      ['collection', 'Collection', 'Track a shared bill'],
    ];
    rows.forEach(([id, title, note], i) => {
      expect(items[i]).toContain(`aria-describedby="plus-menu-${id}-note"`);
      expect(items[i]).toContain(`>${title}<`);
      expect(items[i]).toContain(`>${note}<`);
      expect(items[i].indexOf(`>${title}<`)).toBeLessThan(items[i].indexOf(`>${note}<`));
      expect(items[i]).toMatch(/<svg[^>]*aria-hidden="true"/);
    });
  });

  it('has a backdrop that is hidden from assistive technology', () => {
    expect(markup).toMatch(/<div[^>]*aria-hidden="true"[^>]*><\/div>/);
  });

  it('adds no tour target', () => {
    expect(markup).not.toContain('data-tour');
  });
});
