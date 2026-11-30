import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HomePage } from './HomePage';
import { PracticeSessionsProvider } from '../context/SessionsStoreContext';

const render = (onJoinSession?: () => void) =>
  renderToStaticMarkup(
    createElement(PracticeSessionsProvider, {
      seed: [],
      children: createElement(HomePage, {
        onOpenSession: () => {},
        onNewSession: () => {},
        onJoinSession,
      }),
    }),
  );

const count = (text: string, part: string) => text.split(part).length - 1;

describe('Home empty state', () => {
  it('offers + New Collection under + New Session, and tags only + New Session for the tour', () => {
    const markup = render(() => {});
    expect(markup).toContain('No sessions in progress');
    const newAt = markup.indexOf('+ New Session');
    const joinAt = markup.indexOf('+ New Collection');
    expect(newAt).toBeGreaterThan(-1);
    expect(joinAt).toBeGreaterThan(newAt);
    expect(count(markup, 'data-tour="new-session"')).toBe(1);
    const join = markup.slice(markup.lastIndexOf('<button', joinAt), joinAt);
    expect(join).toContain('id="home-join"');
    expect(join).not.toContain('data-tour');
  });

  it('offers only + New Session without onJoinSession, as during the tour', () => {
    const markup = render();
    expect(markup).toContain('+ New Session');
    expect(markup).not.toContain('New Collection');
  });
});
