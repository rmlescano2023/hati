import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BellButton } from './NotificationBell';

const render = (over: Partial<Parameters<typeof BellButton>[0]> = {}) =>
  renderToStaticMarkup(
    createElement(BellButton, {
      count: 0,
      inert: false,
      expanded: false,
      onClick: () => {},
      id: 'notifications-bell',
      ...over,
    }),
  );

describe('BellButton markup', () => {
  it('is the one notifications-bell tour target, a named dialog opener', () => {
    const markup = render();
    expect(markup.match(/data-tour="notifications-bell"/g)).toHaveLength(1);
    expect(markup).toContain('aria-label="Notifications"');
    expect(markup).toContain('aria-haspopup="dialog"');
    expect(markup).toContain('aria-expanded="false"');
    expect(markup).toContain('aria-hidden="true"');
  });

  it('shows no badge at 0, the count to 9, and 9+ above, with the real number in the name', () => {
    expect(render({ count: 0 })).not.toContain('aria-hidden="true">');
    expect(render({ count: 3 })).toContain('>3</span>');
    expect(render({ count: 3 })).toContain('aria-label="Notifications, 3 unread"');
    expect(render({ count: 120 })).toContain('>9+</span>');
    expect(render({ count: 120 })).toContain('aria-label="Notifications, 120 unread"');
  });

  it('shows no badge and is aria-disabled when inert (AC-F2.6)', () => {
    const markup = render({ count: 5, inert: true });
    expect(markup).not.toContain('>5</span>');
    expect(markup).not.toContain('unread');
    expect(markup).toContain('aria-disabled="true"');
    expect(render()).not.toContain('aria-disabled');
  });

  it('reports expanded while the panel is open', () => {
    expect(render({ expanded: true })).toContain('aria-expanded="true"');
  });
});
