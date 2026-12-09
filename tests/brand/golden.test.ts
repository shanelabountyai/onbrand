import { describe, expect, it } from 'vitest';
import { loadBase, loadCases, loadRules, runCase } from '../../scripts/brand/cases';

const rules = loadRules();
const base = loadBase();
const families = loadCases();

describe('golden cases (PRD section 10)', () => {
  for (const { family, cases } of families) {
    describe(family, () => {
      for (const c of cases) it(c.id, () => expect(runCase(c, rules, base)).toEqual([]));
    });
  }
  it('has the case ids the PRD lists, once each', () => {
    const ids = families.flatMap((f) => f.cases.map((c) => c.id));
    expect(new Set(ids).size).toBe(ids.length);
    console.log(`golden cases in fixtures/golden: ${ids.length}`);
    expect(ids.length).toBe(77);
  });
});
