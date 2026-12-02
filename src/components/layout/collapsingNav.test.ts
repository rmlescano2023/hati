import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NavTabs } from './NavTabs';
import { SessionTabs } from './SessionTabs';
import styles from './NavTabs.module.css';

const renderNav = (counts?: Record<string, number>, keepExpanded?: boolean) =>
  renderToStaticMarkup(
    createElement(NavTabs, {
      active: 'home',
      onChange: () => {},
      counts: counts as never,
      keepExpanded,
      actions: createElement('button', { id: 'new' }, 'New'),
    }),
  ).replace(/<!-- -->/g, '');

const renderSession = () =>
  renderToStaticMarkup(
    createElement(SessionTabs, { active: 'expenses', onChange: () => {} }),
  ).replace(/<!-- -->/g, '');

const count = (text: string, part: string) => text.split(part).length - 1;

/** The collapsed bar's button, from its opening tag to its closing one. */
const logoButton = (markup: string, label: string) => {
  const start = markup.indexOf(`aria-label="${label}`);
  return markup.slice(markup.lastIndexOf('<button', start), markup.indexOf('</button>', start));
};

describe('NavTabs logo button', () => {
  const markup = renderNav();

  it('has exactly one "Show navigation" button', () => {
    expect(count(markup, 'aria-label="Show navigation"')).toBe(1);
  });

  it("sits after the bar's controls, at the bar's place in the Tab order (AC-9.1)", () => {
    const logo = markup.indexOf('aria-label="Show navigation"');
    expect(logo).toBeGreaterThan(markup.indexOf('</nav>'));
    expect(logo).toBeGreaterThan(markup.indexOf('id="new"'));
  });

  it('is no tour target', () => {
    expect(logoButton(markup, 'Show navigation')).not.toContain('data-tour');
  });

  it('keeps the Hati mark from being read on its own (AC-9.2)', () => {
    const logo = logoButton(markup, 'Show navigation');
    const wrapper = logo.slice(0, logo.indexOf('<svg'));
    expect(wrapper).toMatch(/<span[^>]*aria-hidden="true"[^>]*>$/);
  });

  it('shows no dot when nothing is waiting (AC-6.2)', () => {
    expect(markup).not.toContain('logoDot');
    expect(renderNav({ collection: 0 })).not.toContain('logoDot');
  });
});

describe('NavTabs logo button with payments waiting', () => {
  it('names the count and shows a dot without a number (AC-6.1, AC-9.2)', () => {
    const markup = renderNav({ collection: 2 });
    expect(markup).toContain('aria-label="Show navigation, 2 payments to confirm"');
    expect(count(markup, 'logoDot')).toBe(1);
    const logo = logoButton(markup, 'Show navigation');
    const dot = logo.slice(logo.indexOf('<span class="'), logo.length);
    expect(dot).toMatch(/<span class="[^"]*logoDot[^"]*" aria-hidden="true"><\/span>/);
  });

  it('reads a single payment in the singular', () => {
    expect(renderNav({ collection: 1 })).toContain(
      'aria-label="Show navigation, 1 payment to confirm"',
    );
  });

  it('keeps the real number in the name beyond 99, with no text in the dot', () => {
    const markup = renderNav({ collection: 120 });
    expect(markup).toContain('aria-label="Show navigation, 120 payments to confirm"');
    expect(markup).toMatch(/logoDot[^"]*" aria-hidden="true"><\/span>/);
  });
});

describe('the bar starts expanded (BR-9, BR-10)', () => {
  it('draws neither the collapsed class nor the shown logo, kept open or not', () => {
    for (const markup of [
      renderNav(),
      renderNav({ collection: 2 }, true),
      renderNav({}, false),
      renderSession(),
    ]) {
      expect(markup).not.toContain(styles.collapsed);
      expect(markup).not.toContain(styles.logoShown);
    }
  });
});

describe('tour targets stay on their own elements (AC-8.8)', () => {
  const dataTours = (markup: string) =>
    [...markup.matchAll(/data-tour="([^"]+)"/g)].map((m) => m[1]);

  it('mounts each main bar target once', () => {
    const markup = renderNav();
    for (const id of ['nav-home', 'nav-collection', 'nav-history']) {
      expect(count(markup, `data-tour="${id}"`)).toBe(1);
    }
    expect(dataTours(markup).sort()).toEqual(['nav-collection', 'nav-history', 'nav-home']);
  });

  it('mounts each session tab target once', () => {
    const markup = renderSession();
    for (const id of ['tab-expenses', 'tab-breakdown', 'tab-summary']) {
      expect(count(markup, `data-tour="${id}"`)).toBe(1);
    }
    expect(dataTours(markup).sort()).toEqual(['tab-breakdown', 'tab-expenses', 'tab-summary']);
  });
});

describe('SessionTabs logo button', () => {
  const markup = renderSession();

  it('has exactly one "Show session tabs" button, after the tab list', () => {
    expect(count(markup, 'aria-label="Show session tabs"')).toBe(1);
    expect(markup.indexOf('aria-label="Show session tabs"')).toBeGreaterThan(
      markup.indexOf('</nav>'),
    );
  });

  it('never shows a dot (AC-6.6, Q3)', () => {
    expect(markup).not.toContain('logoDot');
  });
});

const read = (file: string) =>
  readFileSync(resolve(__dirname, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const navCss = read('NavTabs.module.css');

/** The CSS with every balanced phone block cut out; the reduced-motion phone block counts as one. */
const outsidePhoneBlocks = () => {
  const phone = '@media (max-width: 640px)';
  let rest = navCss;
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

/** The collapse block, which comes last in the file and holds the rules the logo button needs. */
const collapseCss = navCss.slice(navCss.indexOf('.bar::before,'));

/** The body of the first rule in `css` that starts with exactly this selector. */
const rule = (selector: string, css = navCss) => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  const found = css.match(new RegExp(`(?:^|[{}])\\s*${escaped}\\s*\\{([^}]*)\\}`));
  return found?.[1] ?? '';
};

describe('the collapse styles are phone-only (AC-10.1, BR-1)', () => {
  const rest = outsidePhoneBlocks();

  it('keeps every collapse rule out of desktop', () => {
    for (const name of [
      '.collapsed',
      '.logoShown',
      '.logoMark',
      '.logoDot',
      '::before',
      '.rowCentered',
    ]) {
      expect(rest).not.toContain(name);
    }
  });

  it('hides the logo button on desktop and nothing else about it', () => {
    const rules = [...rest.matchAll(/\.logoButton\s*\{([^}]*)\}/g)].map((m) => m[1].trim());
    expect(rules).toEqual(['display: none;']);
  });
});

describe('the slimmer phone bars (AC-1.1, AC-1.2)', () => {
  it('makes the main bar 5px of padding and a 1px border, so 1 + 5 + 48 + 5 + 1 is 60', () => {
    const bar = rule('.bar');
    expect(bar).toContain('padding: 5px;');
    expect(bar).toContain('border: 1px solid transparent;');
  });

  it('makes the tabs and New 48px, with 20px icons and 10px labels', () => {
    expect(rule('.bar .tab,\n  button.newItem')).toContain('min-height: 48px;');
    expect(rule('.bar .tabIcon')).toMatch(/width: 20px;\s*height: 20px;/);
    expect(rule('.bar .tabLabel,\n  .bar .newShort')).toContain('font-size: 10px;');
  });

  it('makes the session pill the same height', () => {
    const pill = rule('.rowCentered');
    expect(pill).toContain('padding: 5px;');
    expect(pill).toContain('border: 1px solid transparent;');
    expect(navCss).toMatch(/@media \(max-width: 640px\) \{[^@]*\.tab \{[^}]*min-height: 48px;/);
  });
});

describe('the bars draw their surface on a ::before (S2)', () => {
  it('gives each the border, pill radius and shadow the bar had', () => {
    for (const selector of ['.bar::before,\n  .rowCentered::before']) {
      const surface = rule(selector, collapseCss);
      expect(surface).toContain('border: 1px solid var(--border);');
      expect(surface).toContain('border-radius: var(--radius-pill);');
      expect(surface).toContain('box-shadow: var(--shadow-md);');
    }
  });

  it('keeps each bar its own colour', () => {
    expect(rule('.bar::before', collapseCss)).toContain('background: var(--surface);');
    expect(rule('.rowCentered::before', collapseCss)).toContain('background: var(--surface2);');
  });

  it('shrinks to 60px, 30px either side of the centre, when collapsed (AC-4.8)', () => {
    const collapsed = rule('.collapsed::before', collapseCss);
    expect(collapsed).toContain('left: calc(50% - 30px);');
    expect(collapsed).toContain('right: calc(50% - 30px);');
  });
});

describe('the logo button (AC-4.7, AC-4.8, AC-6.1)', () => {
  it('is a 60px circle with a 32px mark', () => {
    expect(rule('.logoButton', collapseCss)).toMatch(/width: 60px;\s*height: 60px;/);
    expect(rule('.logoMark', collapseCss)).toMatch(/width: 32px;\s*height: 32px;/);
  });

  it("carries a 10px dot in the count's green", () => {
    const dot = rule('.logoDot', collapseCss);
    expect(dot).toMatch(/width: 10px;\s*height: 10px;/);
    expect(dot).toContain('var(--accent)');
  });
});

describe('hiding what is collapsed (AC-2.3, AC-9.1, AC-9.6)', () => {
  it('takes the tabs and New out of the Tab order, the accessibility tree and hit testing', () => {
    for (const selector of ['.collapsed .nav', '.collapsed button.newItem']) {
      expect(rule(selector, collapseCss)).toContain('visibility: hidden;');
      expect(rule(selector, collapseCss)).toContain('opacity: 0;');
    }
  });

  it('lets a tap beside the logo reach the page', () => {
    expect(rule('.collapsed', collapseCss)).toContain('pointer-events: none;');
  });

  it('keeps the logo out of reach until the bar is collapsed', () => {
    expect(rule('.logoButton', collapseCss)).toContain('visibility: hidden;');
    expect(rule('.logoButton', collapseCss)).toContain('pointer-events: none;');
    expect(rule('.logoShown', collapseCss)).toContain('visibility: visible;');
  });
});

describe('motion (AC-5.1, AC-5.2, AC-5.5, AC-5.6)', () => {
  const phoneBlock = navCss.slice(navCss.lastIndexOf('@media (max-width: 640px) {'));
  const collapseBlock = phoneBlock.slice(0, phoneBlock.indexOf('@media (max-width: 640px) and'));

  it('morphs every opacity, left, right and transform in 280ms', () => {
    const durations = [
      ...collapseBlock.matchAll(/\b(?:opacity|left|right|transform) (\d+)ms\b/g),
    ].map((m) => Number(m[1]));
    expect(durations.length).toBeGreaterThan(0);
    for (const ms of durations) {
      expect(ms).toBeGreaterThanOrEqual(250);
      expect(ms).toBeLessThanOrEqual(300);
    }
  });

  it('switches at once under reduced motion', () => {
    const block = navCss.slice(
      navCss.indexOf('@media (max-width: 640px) and (prefers-reduced-motion: reduce)'),
    );
    expect(block).toContain('transition-duration: 0s;');
    expect(block).toContain('transition-delay: 0s;');
    for (const selector of [
      '.bar::before',
      '.rowCentered::before',
      '.collapsed .nav',
      '.collapsed button.newItem',
      '.logoButton',
      '.logoShown',
      '.logoMark',
    ]) {
      expect(block).toContain(selector);
    }
  });

  it('never animates a size or an offset from the bottom, so the page cannot shift', () => {
    expect(navCss).not.toMatch(/transition:[^;]*\b(?:width|height|bottom)\b/);
  });
});

describe('the offsets follow the 60px bar (AC-7.2, AC-7.3, AC-7.6)', () => {
  it('clears the bar by 92px, the same in both states', () => {
    const css = read('PageShell.module.css');
    expect(css).toContain('calc(92px + env(safe-area-inset-bottom))');
    expect(css).not.toContain('104px');
  });

  it("sits New's menu 8px above the bar", () => {
    const css = read('PlusMenu.module.css');
    expect(css).toContain('+ 84px)');
    expect(css).not.toContain('96px');
  });

  it('keeps the dev panel clear of the bar', () => {
    const css = read('../home/DevToolsLauncher.module.css');
    expect(css).toContain('84px');
    expect(css).not.toContain('96px');
  });
});
