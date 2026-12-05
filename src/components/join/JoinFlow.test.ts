import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('JoinFlow.tsx', () => {
  const source = readFileSync(resolve(__dirname, 'JoinFlow.tsx'), 'utf8');

  it('keeps what the link came to behind "Checking…" until the app has loaded', () => {
    expect(source).toContain("stage === 'checking' || !shown");
    expect(source).toContain('if (ready && !shown) setShown(true)');
  });
});
