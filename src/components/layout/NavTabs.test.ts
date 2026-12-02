import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NavTabs } from './NavTabs';

const render = (counts?: Record<string, number>) =>
  renderToStaticMarkup(
    createElement(NavTabs, {
      active: 'home',
      onChange: () => {},
      counts: counts as never,
    }),
  ).replace(/<!-- -->/g, '');

const count = (text: string, part: string) => text.split(part).length - 1;

/** The Collection tab's button, from its opening tag to its closing one. */
const collectionTab = (markup: string) => {
  const start = markup.indexOf('data-tour="nav-collection"');
  return markup.slice(markup.lastIndexOf('<button', start), markup.indexOf('</button>', start));
};

describe('NavTabs counts (round 3)', () => {
  it('shows the count inside the Collection tab, read with its meaning', () => {
    const tab = collectionTab(render({ collection: 2 }));
    expect(tab).toContain('aria-hidden="true">2<');
    expect(tab).toContain(', 2 payments to confirm');
    expect(tab).toContain('Collection');
  });

  it('caps a large count at 99+', () => {
    expect(collectionTab(render({ collection: 120 }))).toContain('>99+<');
  });

  it('reads a single claim in the singular', () => {
    expect(collectionTab(render({ collection: 1 }))).toContain(', 1 payment to confirm');
  });

  it('leaves each nav target on its own button, once, with nav-collection on the tab holding the count', () => {
    const markup = render({ collection: 2 });
    for (const id of ['nav-home', 'nav-collection', 'nav-history']) {
      expect(count(markup, `data-tour="${id}"`)).toBe(1);
    }
    expect(collectionTab(markup)).toContain('data-tour="nav-collection"');
  });

  it("is exactly today's markup with no counts, or a zero count", () => {
    const plain = render();
    expect(render({ collection: 0 })).toBe(plain);
    expect(plain).not.toContain('to confirm');
  });
});

/** The CSS with comments stripped and every balanced phone block cut out. */
const outsidePhoneBlocks = () => {
  const css = readFileSync(resolve(__dirname, 'NavTabs.module.css'), 'utf8').replace(
    /\/\*[\s\S]*?\*\//g,
    '',
  );
  const phone = '@media (max-width: 640px)';
  let rest = css;
  for (let at = rest.indexOf(phone); at !== -1; at = rest.indexOf(phone)) {
    let depth = 0;
    let end = rest.indexOf('{', at);
    for (; end < rest.length; end++) {
      if (rest[end] === '{') depth++;
      if (rest[end] === '}' && --depth === 0) break;
    }
    rest = rest.slice(0, at) + rest.slice(end + 1);
  }
  return rest;
};

describe('NavTabs phone tab bar', () => {
  it("keeps the tab bar's styles phone-only, so desktop is unchanged", () => {
    const rest = outsidePhoneBlocks();
    expect(rest).not.toMatch(/\.bar\b/);
    expect(rest).not.toMatch(/\.newItem\b/);
    expect(rest).not.toMatch(/\.newWide\b/);
  });

  it('gives the active tab a saturated icon on a light green tint, with the label on --accent-text to keep 4.5:1', () => {
    const css = readFileSync(resolve(__dirname, 'NavTabs.module.css'), 'utf8').replace(
      /\/\*[\s\S]*?\*\//g,
      '',
    );
    const active = css.match(/\.bar \.active \{([^}]*)\}/)?.[1] ?? '';
    expect(active).toContain('background: #29413b;');
    expect(active).toContain('background: color-mix(in srgb, var(--accent) 25%, var(--surface));');
    expect(active).toContain('color: var(--accent-strong);');
    expect(active).toContain('font-weight: 600;');
    expect(css).toMatch(/\.bar \.active \.tabLabel \{\s*color: var\(--accent-text\);/);
    expect(css).toMatch(/\.bar \.active \.tabIcon \{\s*stroke-width: 2\.25;/);
  });
});

describe('tabs keep their width when selected', () => {
  const css = readFileSync(resolve(__dirname, 'NavTabs.module.css'), 'utf8').replace(
    /\/\*[\s\S]*?\*\//g,
    '',
  );

  it('labels each tab for the CSS that reserves its bold width, without changing its text', () => {
    const markup = render();
    for (const label of ['Home', 'Collection', 'History']) {
      expect(markup).toContain(`data-label="${label}">${label}</span>`);
    }
    expect(markup.replace(/<[^>]+>/g, '')).toBe('HomeCollectionHistory');
  });

  it('reserves the active weight on desktop and the phone bar, hidden from a screen reader', () => {
    const after = css.match(/\.tabLabel::after \{([^}]*)\}/)?.[1] ?? '';
    expect(after).toContain('content: attr(data-label);');
    expect(after).toContain('height: 0;');
    expect(after).toContain('visibility: hidden;');
    expect(after).toContain('font-weight: 500;');
    expect(css).toMatch(/\.bar \.tabLabel::after \{\s*font-weight: 600;/);
  });

  it('animates only colour, background and shadow, never the weight or width', () => {
    expect(css).not.toContain('transition: all');
    const tab = css.match(/\.tab \{([^}]*)\}/)?.[1] ?? '';
    expect(tab).toMatch(/transition:\s*color 0\.15s,\s*background 0\.15s,\s*box-shadow 0\.15s;/);
  });
});
