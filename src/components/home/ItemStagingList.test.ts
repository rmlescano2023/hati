import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ItemStagingList } from './ItemStagingList';
import { equalExampleA, exampleB } from '../../lib/billExamples';
import type { StagedItem } from '../../lib/staging';
import type { PurchaseItem } from '../../types';

const staged = (item: PurchaseItem): StagedItem => ({
  item,
  date: '2026-12-02',
  payorMode: 'single',
  payors: [{ member: 'Ana', amount: 0 }],
});

const noop = () => {};
const render = (item: PurchaseItem) =>
  renderToStaticMarkup(
    createElement(ItemStagingList, {
      items: [staged(item)],
      editingId: null,
      onEdit: noop,
      onRemove: noop,
    }),
  );

/** The text of every pill in a row, in order. */
const pills = (html: string) =>
  [...html.matchAll(/<span class="[^"]*pill[^"]*">([^<]*)<\/span>/g)].map((m) =>
    m[1].replace(/&#x27;/g, "'"),
  );

describe('the staged list for an Equal Split item (BR-ES23, AC-ES6.1)', () => {
  it('shows ES-A at its net price, with owner names and then one pill per discount and charge', () => {
    const html = render(equalExampleA());
    expect(html).toContain('₱3,000.00');
    expect(pills(html)).toEqual([
      'Ana',
      'Ben',
      'Cy',
      'Dan',
      'Eve',
      'Fay',
      'PWD −₱300.00 · Ana',
      'Service charge ₱300.00 · split 6 ways',
    ]);
  });

  it('shows the net price when only a discount is priced', () => {
    const html = render(equalExampleA({ charge: false }));
    expect(html).toContain('₱2,700.00');
    expect(pills(html).slice(-1)).toEqual(['PWD −₱300.00 · Ana']);
  });

  it('shows a plain Equal Split item with names only', () => {
    const html = render({
      id: 'e',
      mode: 'equal',
      name: 'Taxi',
      totalPrice: 100,
      owners: ['Ana', 'Ben'],
    });
    expect(pills(html)).toEqual(['Ana', 'Ben']);
  });

  it('shows a Custom item with a bill as its receipt, as before', () => {
    expect(pills(render(exampleB()))[0]).toBe('Ana · Sisig ₱280.00');
    expect(pills(render(exampleB())).at(-1)).toBe('Service charge ₱245.55 · split 6 ways');
  });

  it('shows an amounts-only Custom item with each amount', () => {
    const html = render({ id: 'c', mode: 'custom', name: 'Gin', amounts: { Ana: 120, Ben: 80 } });
    expect(pills(html)).toEqual(['Ana: ₱120.00', 'Ben: ₱80.00']);
  });
});
