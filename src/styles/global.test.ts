import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./global.css', import.meta.url), 'utf8');

/** The body of the phone media block that holds the 16px field rule. */
function phoneFieldBlock(): string {
  const start = css.indexOf('@media (max-width: 640px) {\n  input:not([type])');
  expect(start).toBeGreaterThan(-1);
  return css.slice(start, css.indexOf('\n}\n', start));
}

describe('phone field text size (iOS focus zoom)', () => {
  it('keeps every text-entry field at 16px, over any component rule', () => {
    const block = phoneFieldBlock();
    for (const selector of [
      'input:not([type])',
      "input[type='text']",
      "input[type='number']",
      "input[type='date']",
      "input[type='search']",
      "input[type='email']",
      "input[type='tel']",
      "input[type='url']",
      "input[type='password']",
      'select',
      'textarea',
    ]) {
      expect(block).toContain(selector);
    }
    expect(block).toContain('font-size: 16px !important;');
  });

  it('leaves checkboxes and radios out', () => {
    const block = phoneFieldBlock();
    expect(block).not.toContain('checkbox');
    expect(block).not.toContain('radio');
  });

  it('keeps the desktop field text at 13px', () => {
    expect(css).toMatch(/select \{\n {2}height: 38px;[\s\S]*?font-size: 13px;/);
  });
});
