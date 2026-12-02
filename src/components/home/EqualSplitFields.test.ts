import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EqualSplitFields } from './EqualSplitFields';

const noop = () => {};

const render = (members: string[], selectedCount: number, price = '', adjusted = false) =>
  renderToStaticMarkup(
    createElement(EqualSplitFields, {
      members,
      price,
      owners: {},
      allSelected: false,
      onToggleAll: noop,
      onToggleOwner: noop,
      selectedCount,
      adjusted,
    }),
  );

const stripTags = (html: string) => html.replace(/<[^>]+>/g, '');

describe('Equal Split no longer hints at Custom Amounts (BR-ES14)', () => {
  it('has no hint with none, one or two members picked', () => {
    for (const picked of [0, 1, 2]) {
      const text = stripTags(render(['Ana', 'Ben'], picked));
      expect(text).not.toContain('Need a discount');
      expect(text).not.toContain('Custom Amounts');
    }
  });

  it('holds no button at all: the owners grid is checkboxes', () => {
    const html = render(['Ana', 'Ben'], 2);
    expect(html).not.toContain('<button');
    expect(html).not.toContain('link-action');
  });

  it('leaves only "Add group members first." when there are no members', () => {
    const html = render([], 0);
    expect(html).toContain('Add group members first.');
    expect(html).not.toContain('<button');
  });
});

describe('Equal Split "(₱X each)" (BR-ES17, AC-ES3.1, AC-ES3.2)', () => {
  it('shows with a price, while nothing is adjusted', () => {
    expect(stripTags(render(['Ana', 'Ben'], 2, '300'))).toContain('(₱150.00 each)');
  });

  it('goes while a discount or charge is priced', () => {
    expect(stripTags(render(['Ana', 'Ben'], 2, '300', true))).not.toContain('each');
  });
});
