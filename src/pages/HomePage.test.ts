import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HomePage } from './HomePage';
import { PracticeSessionsProvider } from '../context/SessionsStoreContext';

const render = () =>
  renderToStaticMarkup(
    createElement(PracticeSessionsProvider, {
      seed: [],
      children: createElement(HomePage, {
        onOpenSession: () => {},
        onNewSession: () => {},
      }),
    }),
  );

const count = (text: string, part: string) => text.split(part).length - 1;

describe('Home empty state', () => {
  it('offers only + New Session, tagged once for the tour (round 2)', () => {
    const markup = render();
    expect(markup).toContain('No sessions in progress');
    expect(markup).toContain('+ New Session');
    expect(count(markup, 'data-tour="new-session"')).toBe(1);
    expect(markup).not.toContain('New Collection');
    expect(markup).not.toContain('home-join');
  });
});
