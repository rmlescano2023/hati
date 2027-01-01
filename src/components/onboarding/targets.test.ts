import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { TOUR_STEPS } from './steps';
import { EXPENSES_STEPS } from './guides/expensesSteps';
import { COLLECTION_STEPS } from './guides/collectionSteps';

const GUIDE_STEPS = [...EXPENSES_STEPS, ...COLLECTION_STEPS];

/**
 * The tour finds its targets by `data-tour` attribute. Renaming one in the UI
 * would break a step silently — the tooltip would simply never appear — so
 * this checks the two sides still agree.
 */
const SRC = resolve(__dirname, '../..');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return sources(full);
    return /\.tsx?$/.test(full) && !full.endsWith('.test.ts') ? [full] : [];
  });
}

/** The conditional form, which puts a guide's target on one instance of a repeated element. */
const CONDITIONAL_TARGET = /data-tour=\{[^{}]*\?\s*'([a-z-]+)'\s*:\s*undefined\s*\}/g;

/** A target chosen between two instances of a repeated element, e.g. the two Collection groups. */
const BRANCH_TARGETS = /data-tour=\{[^{}]*\?\s*'([a-z-]+)'\s*:\s*'([a-z-]+)'\s*\}/g;

/** Every `data-tour` value present in the UI, including template-literal ones. */
function declaredTargets(): Set<string> {
  const found = new Set<string>();
  for (const file of sources(SRC)) {
    const text = readFileSync(file, 'utf8');
    for (const [, value] of text.matchAll(/data-tour="([a-z-]+)"/g)) found.add(value);
    // e.g. data-tour={`tab-${id}`} over a known union
    for (const [, prefix] of text.matchAll(/data-tour=\{`([a-z-]+)-\$\{/g)) {
      found.add(`${prefix}-*`);
    }
    // e.g. data-tour={m === tourBlock ? 'sub-items' : undefined}, one instance of a repeated element
    for (const [, value] of text.matchAll(CONDITIONAL_TARGET)) found.add(value);
    for (const [, a, b] of text.matchAll(BRANCH_TARGETS)) {
      found.add(a);
      found.add(b);
    }
  }
  return found;
}

describe('tour targets', () => {
  const declared = declaredTargets();

  it('finds data-tour attributes in the UI at all', () => {
    expect(declared.size).toBeGreaterThan(0);
  });

  it.each(TOUR_STEPS.map((s) => s.target))('has an element for "%s"', (target) => {
    const prefixed = [...declared].some(
      (d) => d.endsWith('-*') && target.startsWith(d.slice(0, -1)),
    );
    expect(declared.has(target) || prefixed).toBe(true);
  });
});

describe('guide targets', () => {
  const declared = declaredTargets();

  it.each(GUIDE_STEPS.map((s) => s.target))('has an element for "%s"', (target) => {
    const prefixed = [...declared].some(
      (d) => d.endsWith('-*') && target.startsWith(d.slice(0, -1)),
    );
    expect(declared.has(target) || prefixed).toBe(true);
  });

  /** How many places in the source declare `target`, by any of the three forms. */
  function declarations(target: string): number {
    let count = 0;
    for (const file of sources(SRC)) {
      const text = readFileSync(file, 'utf8');
      count += [...text.matchAll(/data-tour="([a-z-]+)"/g)].filter((m) => m[1] === target).length;
      count += [...text.matchAll(CONDITIONAL_TARGET)].filter((m) => m[1] === target).length;
      count += [...text.matchAll(BRANCH_TARGETS)].filter(
        (m) => m[1] === target || m[2] === target,
      ).length;
      count += [...text.matchAll(/data-tour=\{`([a-z-]+)-\$\{/g)].filter((m) =>
        target.startsWith(`${m[1]}-`),
      ).length;
    }
    return count;
  }

  it.each([...new Set(GUIDE_STEPS.map((s) => s.target))])(
    'declares "%s" in exactly one source location',
    (target) => {
      expect(declarations(target)).toBe(1);
    },
  );
});

describe('the new-session target (AC-5.13)', () => {
  const declaredIn = (file: string) =>
    [...readFileSync(file, 'utf8').matchAll(/data-tour="new-session"/g)].length;

  it('is declared once in App.tsx (the + in the nav row) and once in HomePage.tsx (the empty state)', () => {
    expect(declaredIn(resolve(SRC, 'App.tsx'))).toBe(1);
    expect(declaredIn(resolve(SRC, 'pages/HomePage.tsx'))).toBe(1);
  });

  it('is declared nowhere else, so the + menu and the Join controls are never targets', () => {
    const others = sources(SRC).filter(
      (f) => !f.endsWith('/App.tsx') && !f.endsWith('/pages/HomePage.tsx'),
    );
    expect(others.filter((f) => declaredIn(f) > 0)).toEqual([]);
  });

  it('is not declared by the New menu or the New Collection dialog', () => {
    for (const file of [
      'components/layout/PlusMenu.tsx',
      'components/join/JoinSessionDialog.tsx',
    ]) {
      expect(readFileSync(resolve(SRC, file), 'utf8')).not.toContain('data-tour');
    }
  });
});
