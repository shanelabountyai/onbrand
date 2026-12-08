import { describe, expect, it } from 'vitest';
import { FakeModel } from '../../src/lib/brand/assist';
import { canonicalJson } from '../../src/lib/brand/canonical';
import { checkSubmission } from '../../src/lib/brand/check';
import { band, ratioBp } from '../../src/lib/brand/num';
import { findPhrase } from '../../src/lib/brand/text';
import { parseRules } from '../../src/lib/brand/config';
import { loadBase, loadCases, loadRules } from '../../scripts/brand/cases';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const rules = loadRules();
const base = loadBase();
const doc = (n: string) => JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', 'config', 'brand', n), 'utf8'));

// Rebuilds every object with its keys in reverse order (arrays keep their order).
const reverseKeys = (v: unknown): unknown => Array.isArray(v) ? v.map(reverseKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, reverseKeys(x)])) : v;

const submissions = loadCases().find((f) => f.family === 'submission')!.cases;
const run = (r: typeof rules, facts: unknown) => canonicalJson(checkSubmission(facts, r, new FakeModel(r.assist.fixtures)));

describe('deterministic output', () => {
  for (const c of submissions) {
    const facts = { ...base, ...(c.facts as object) };
    it(`${c.id}: two runs give identical bytes`, () => expect(run(rules, facts)).toBe(run(rules, facts)));
    it(`${c.id}: reordering configuration and facts keys gives identical bytes`, () => {
      const shuffled = parseRules(reverseKeys({ brand: doc('brand.json'), channels: doc('channels.json'), palette: doc('palette.json'), typography: doc('typography.json'), copy: doc('copy-rules.json'), assist: doc('assist-fixtures.json') }) as Parameters<typeof parseRules>[0]);
      expect(run(shuffled, reverseKeys(facts))).toBe(run(rules, facts));
    });
  }
});

// A small seeded generator (mulberry32) for the properties; counts are printed.
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % 1_000_000;
  };
}

describe('properties (seed 20261208)', () => {
  const next = rng(20261208);
  const N = 500;
  it('ratioBp and band are monotone in the value', () => {
    for (let i = 0; i < N; i += 1) {
      const min = 1 + (next() % 400);
      const v = next() % 800;
      expect(ratioBp(v + 1, min)).toBeGreaterThanOrEqual(ratioBp(v, min));
      const order = { fail: 0, warn: 1, pass: 2 } as const;
      expect(order[band(ratioBp(v + 1, min), 1000)]).toBeGreaterThanOrEqual(order[band(ratioBp(v, min), 1000)]);
    }
    console.log(`monotone checks: ${N}`);
  });
  it('moving an obstacle further right never lowers the clear-space ratio', () => {
    let ok = 0;
    for (let i = 0; i < N; i += 1) {
      const x = 260 + (next() % 500);
      const ratio = (ox: number) => {
        const r = checkSubmission({ ...base, logos: [{ id: 'l', bbox: { x: 50, y: 50, w: 200, h: 50 } }], elements: [{ id: 'e', bbox: { x: ox, y: 60, w: 100, h: 30 } }] }, rules, null);
        if (!r.ok) throw new Error('bad');
        return r.results.find((q) => q.rule_id === 'LOGO-CLEAR-SPACE')!.metrics.ratio_bp!;
      };
      expect(ratio(x + 1 + (next() % 50))).toBeGreaterThanOrEqual(ratio(x));
      ok += 1;
    }
    console.log(`clear-space monotone checks: ${ok}`);
  });
  it('matches never overlap and stay in order', () => {
    const words = ['risk', 'free', 'a', 'guaranteed', '-', '!', ' ', 'x1'];
    for (let i = 0; i < N; i += 1) {
      let s = '';
      for (let k = 0; k < 12; k += 1) s += words[next() % words.length]! + (next() % 2 === 0 ? ' ' : '');
      const m = findPhrase(s, ['risk', 'free']);
      for (let k = 1; k < m.length; k += 1) expect(m[k]!.start).toBeGreaterThanOrEqual(m[k - 1]!.end);
    }
    console.log(`non-overlap checks: ${N}`);
  });
});
