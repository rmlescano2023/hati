import { describe, expect, it, vi } from 'vitest';
import { createUnreadCount } from './unreadCount';

describe('the unread count store', () => {
  it('takes a count from the server and tells listeners', () => {
    const store = createUnreadCount(() => 100);
    const listener = vi.fn();
    store.subscribe(listener);
    store.fromServer(4, 50);
    expect(store.get()).toBe(4);
    expect(listener).toHaveBeenCalledTimes(1);
    store.fromServer(4, 60);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('clears at once when a read begins (AC-F2.8)', () => {
    const store = createUnreadCount(() => 100);
    store.fromServer(5, 1);
    store.beginRead();
    expect(store.get()).toBe(0);
  });

  it('drops a check sent before the read and applies one sent after', () => {
    const store = createUnreadCount(() => 100);
    store.beginRead();
    store.fromServer(5, 99);
    expect(store.get()).toBe(0);
    store.fromServer(2, 100);
    expect(store.get()).toBe(2);
  });

  it('sets the count the read answered with', () => {
    const store = createUnreadCount(() => 100);
    store.beginRead();
    store.fromRead(1);
    expect(store.get()).toBe(1);
  });

  it('ignores anything that is not a non-negative integer, and stops after unsubscribe', () => {
    const store = createUnreadCount(() => 100);
    store.fromServer(3, 1);
    for (const bad of [-1, 1.5, NaN, '4', null, undefined]) {
      store.fromServer(bad, 200);
      store.fromRead(bad);
    }
    expect(store.get()).toBe(3);
    const listener = vi.fn();
    const off = store.subscribe(listener);
    off();
    store.fromServer(7, 200);
    expect(listener).not.toHaveBeenCalled();
  });
});
