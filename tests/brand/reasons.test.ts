import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CODE_WORDS, REASONS, STATE_WORDS, reasonFor } from '../../src/app/brand/reasons';
import { loadCases } from '../../scripts/brand/cases';
import type { RuleResult } from '../../src/lib/brand/types';

// Phase 3, step 3.1 (PRD section 4.2): reasons are rendered from code and metrics in the presentation layer, one
// template per rule code. The set of codes is read from the engines' source, so a new code without a template fails here.
const ENGINES = ['logo', 'type', 'color', 'copy', 'assist'];
const engineCodes = [...new Set(ENGINES.flatMap((f) => readFileSync(join(import.meta.dirname, '..', '..', 'src', 'lib', 'brand', `${f}.ts`), 'utf8').match(/'[A-Z]+(?:_[A-Z]+)+'/g) ?? []))]
  .map((s) => s.slice(1, -1))
  .sort();

const asResult = (rule_id: string, e: { status: RuleResult['status']; code: string; metrics?: Record<string, number>; worst?: string | null; note?: string | null }): RuleResult => ({
  rule_id, status: e.status, code: e.code, metrics: e.metrics ?? {}, worst: e.worst ?? null, evidence: [], advisory: false, source: null, note: e.note ?? null,
});

describe('reason templates', () => {
  it('reads a plausible number of codes from the engines', () => {
    expect(engineCodes.length).toBeGreaterThan(30);
  });

  it('has a template for every code an engine can emit, and none for a code no engine emits', () => {
    expect(Object.keys(REASONS).sort()).toEqual(engineCodes);
  });

  it('renders every golden rule result with no placeholder left unfilled', () => {
    let n = 0;
    for (const { cases } of loadCases()) {
      for (const c of cases) {
        const exp = c.expected as Record<string, unknown> | undefined;
        if (c.kind !== 'rule' || !exp || typeof exp.code !== 'string' || !exp.metrics) continue;
        const text = reasonFor(asResult(String(c.rule), exp as Parameters<typeof asResult>[1]));
        expect(text, c.id).not.toMatch(/undefined|NaN|\{|\}/);
        expect(text.length, c.id).toBeGreaterThan(10);
        n += 1;
      }
    }
    expect(n).toBeGreaterThan(30);
  });

  it('names an unknown code instead of throwing', () => {
    expect(reasonFor(asResult('X', { status: 'warn', code: 'NOT_A_CODE' }))).toContain('NOT_A_CODE');
  });

  it('has a word for every lifecycle state and result code', () => {
    expect(Object.keys(STATE_WORDS).sort()).toEqual(['approved', 'changes_requested', 'cleared', 'draft', 'in_review', 'overridden', 'submitted', 'withdrawn']);
    expect(Object.keys(CODE_WORDS).sort()).toEqual(['ACCEPTED', 'REJECTED_BAD_STATE', 'REJECTED_REASON', 'REJECTED_ROLE', 'REJECTED_SELF_REVIEW', 'REJECTED_UNKNOWN_EVENT', 'REJECTED_VERDICT']);
  });
});
