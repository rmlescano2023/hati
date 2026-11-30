import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFinishSoaJobs, runFinishSoa, type FinishSoaOutcome } from './finishSoa';
import { WRITE_TIMEOUT_MS } from './writeQueue';

/** A promise the test settles by hand, so the order of calls can be asserted. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

const URL_ = 'https://hati.example/join#token';

afterEach(() => {
  vi.useRealTimers();
});

describe('runFinishSoa', () => {
  it('asks for the link only once the close has saved, then downloads with it', async () => {
    const calls: string[] = [];
    const closeSaved = deferred<boolean>();
    const getInviteUrl = vi.fn(async () => {
      calls.push('link');
      return URL_;
    });
    const download = vi.fn(async () => {
      calls.push('download');
    });

    const run = runFinishSoa({ needsLink: true, closeSaved: closeSaved.promise, getInviteUrl, download });
    await Promise.resolve();
    expect(getInviteUrl).not.toHaveBeenCalled();

    closeSaved.resolve(true);
    await expect(run).resolves.toBe('withQr');
    expect(calls).toEqual(['link', 'download']);
    expect(download).toHaveBeenCalledWith(URL_);
  });

  it('downloads without a link, and never asks for one, when the close did not save', async () => {
    const getInviteUrl = vi.fn(async () => URL_);
    const download = vi.fn(async () => {});
    const outcome = await runFinishSoa({
      needsLink: true,
      closeSaved: Promise.resolve(false),
      getInviteUrl,
      download,
    });
    expect(outcome).toBe('noQr');
    expect(getInviteUrl).not.toHaveBeenCalled();
    expect(download).toHaveBeenCalledWith(undefined);
  });

  it('stops waiting for the close after the write deadline', async () => {
    vi.useFakeTimers();
    const getInviteUrl = vi.fn(async () => URL_);
    const download = vi.fn(async () => {});
    const run = runFinishSoa({
      needsLink: true,
      closeSaved: new Promise<boolean>(() => {}),
      getInviteUrl,
      download,
    });
    await vi.advanceTimersByTimeAsync(WRITE_TIMEOUT_MS - 1);
    expect(download).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await expect(run).resolves.toBe('noQr');
    expect(getInviteUrl).not.toHaveBeenCalled();
    expect(download).toHaveBeenCalledWith(undefined);
  });

  it('downloads without the QR when the link comes back null or rejects', async () => {
    for (const getInviteUrl of [async () => null, async () => Promise.reject(new Error('offline'))]) {
      const download = vi.fn(async () => {});
      const outcome = await runFinishSoa({
        needsLink: true,
        closeSaved: Promise.resolve(true),
        getInviteUrl,
        download,
      });
      expect(outcome).toBe('noQr');
      expect(download).toHaveBeenCalledWith(undefined);
    }
  });

  it('neither waits nor asks for a link when there is nothing to collect', async () => {
    const getInviteUrl = vi.fn(async () => URL_);
    const download = vi.fn(async () => {});
    const outcome = await runFinishSoa({
      needsLink: false,
      closeSaved: new Promise<boolean>(() => {}),
      getInviteUrl,
      download,
    });
    expect(outcome).toBe('noLinkNeeded');
    expect(getInviteUrl).not.toHaveBeenCalled();
    expect(download).toHaveBeenCalledWith(undefined);
  });

  it('reports failed when the PDF cannot be made, whatever happened to the link', async () => {
    const outcome = await runFinishSoa({
      needsLink: true,
      closeSaved: Promise.resolve(true),
      getInviteUrl: async () => URL_,
      download: async () => {
        throw new Error('fonts');
      },
    });
    expect(outcome).toBe('failed');
  });
});

describe('createFinishSoaJobs', () => {
  it('sets preparing, notifies, and keeps the outcome while someone is subscribed', async () => {
    const jobs = createFinishSoaJobs();
    const listener = vi.fn();
    jobs.subscribe('s1', listener);
    const run = deferred<FinishSoaOutcome>();

    expect(jobs.start('s1', () => run.promise)).toBe(true);
    expect(jobs.status('s1')).toBe('preparing');
    expect(listener).toHaveBeenCalledTimes(1);

    run.resolve('withQr');
    await run.promise;
    await Promise.resolve();
    expect(jobs.status('s1')).toBe('withQr');
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('refuses a second start while one is preparing, and never runs it', () => {
    const jobs = createFinishSoaJobs();
    jobs.start('s1', () => new Promise<FinishSoaOutcome>(() => {}));
    const second = vi.fn(async () => 'withQr' as FinishSoaOutcome);
    expect(jobs.start('s1', second)).toBe(false);
    expect(second).not.toHaveBeenCalled();
  });

  it('drops an outcome nobody is looking at', async () => {
    const jobs = createFinishSoaJobs();
    await Promise.resolve(jobs.start('s1', async () => 'noQr'));
    await Promise.resolve();
    await Promise.resolve();
    expect(jobs.status('s1')).toBeNull();
  });

  it('drops an outcome when the last subscriber leaves, but keeps a job still preparing', async () => {
    const jobs = createFinishSoaJobs();
    const run = deferred<FinishSoaOutcome>();
    const off = jobs.subscribe('s1', () => {});
    jobs.start('s1', () => run.promise);
    off();
    expect(jobs.status('s1')).toBe('preparing');

    const again = jobs.subscribe('s1', () => {});
    run.resolve('failed');
    await run.promise;
    await Promise.resolve();
    expect(jobs.status('s1')).toBe('failed');
    again();
    expect(jobs.status('s1')).toBeNull();
  });

  it('dismisses an outcome but not a job that is preparing', async () => {
    const jobs = createFinishSoaJobs();
    jobs.subscribe('s1', () => {});
    const run = deferred<FinishSoaOutcome>();
    jobs.start('s1', () => run.promise);
    jobs.dismiss('s1');
    expect(jobs.status('s1')).toBe('preparing');

    run.resolve('noQr');
    await run.promise;
    await Promise.resolve();
    expect(jobs.status('s1')).toBe('noQr');
    jobs.dismiss('s1');
    expect(jobs.status('s1')).toBeNull();
  });

  it('counts a rejected run as failed', async () => {
    const jobs = createFinishSoaJobs();
    jobs.subscribe('s1', () => {});
    jobs.start('s1', () => Promise.reject(new Error('boom')));
    await Promise.resolve();
    await Promise.resolve();
    expect(jobs.status('s1')).toBe('failed');
  });
});
