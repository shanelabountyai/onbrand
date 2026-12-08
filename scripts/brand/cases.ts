// Loads configuration and golden fixtures and runs one golden case. Shared by `brand:eval` and the vitest files.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { FakeModel } from '../../src/lib/brand/assist';
import { RULES, parseFacts } from '../../src/lib/brand/check';
import { canonicalJson } from '../../src/lib/brand/canonical';
import { histogramFromPixels } from '../../src/lib/brand/color';
import { parseRules } from '../../src/lib/brand/config';
import { replay } from '../../src/lib/brand/lifecycle';
import { buildVerdict } from '../../src/lib/brand/verdict';
import type { Rules, RuleResult } from '../../src/lib/brand/types';

type Run = { error: string } | { result: RuleResult };

const ROOT = join(import.meta.dirname, '..', '..');
const readJson = (...p: string[]): unknown => JSON.parse(readFileSync(join(ROOT, ...p), 'utf8'));

export function loadRules(dir = join('config', 'brand')): Rules {
  return parseRules({
    brand: readJson(dir, 'brand.json'),
    channels: readJson(dir, 'channels.json'),
    palette: readJson(dir, 'palette.json'),
    typography: readJson(dir, 'typography.json'),
    copy: readJson(dir, 'copy-rules.json'),
    assist: readJson(dir, 'assist-fixtures.json'),
  });
}

export type Case = { id: string; kind: string; [k: string]: unknown };
export const FAMILIES = ['logo', 'color', 'type', 'copy', 'assist', 'verdict', 'submission', 'lifecycle'] as const;

export function loadCases(): { family: string; cases: Case[] }[] {
  return FAMILIES.map((family) => ({ family, cases: (readJson('fixtures', 'golden', `${family}.json`) as { cases: Case[] }).cases }));
}
export const loadBase = (): Record<string, unknown> => readJson('fixtures', 'golden', 'base-facts.json') as Record<string, unknown>;
export const goldenFiles = (): string[] => readdirSync(join(ROOT, 'fixtures', 'golden')).filter((f) => f.endsWith('.json')).sort();

const same = (a: unknown, b: unknown): boolean => canonicalJson(a) === canonicalJson(b);

// Each key present in `expected` must equal the engine's value exactly; keys the PRD is silent on are not asserted.
function diffKeys(label: string, expected: Record<string, unknown>, actual: Record<string, unknown>): string[] {
  const out: string[] = [];
  for (const k of Object.keys(expected)) {
    if (!same(expected[k], actual[k])) out.push(`${label}.${k}: expected ${canonicalJson(expected[k])}, got ${canonicalJson(actual[k] ?? null)}`);
  }
  return out;
}

export function runCase(c: Case, rules: Rules, base: Record<string, unknown>): string[] {
  const model = new FakeModel(rules.assist.fixtures);
  const runRule = (ruleId: string, patch: unknown): Run => {
    const parsed = parseFacts({ ...base, ...(patch as object) }, rules);
    if (!parsed.ok) return { error: `input invalid: ${parsed.issues.join('; ')}` };
    const rule = RULES.find((r) => r.id === ruleId);
    if (!rule) return { error: `unknown rule ${ruleId}` };
    return { result: rule.run(parsed.facts, rules, model) };
  };
  switch (c.kind) {
    case 'rule': {
      const r = runRule(c.rule as string, c.facts);
      if ('error' in r) return [r.error];
      return diffKeys(c.id, c.expected as Record<string, unknown>, r.result as unknown as Record<string, unknown>);
    }
    case 'rule_multi': {
      const out: string[] = [];
      for (const ruleId of c.rules as string[]) {
        const r = runRule(ruleId, c.facts);
        if ('error' in r) out.push(r.error);
        else out.push(...diffKeys(`${c.id}/${ruleId}`, (c.expected_by_rule as Record<string, Record<string, unknown>>)[ruleId]!, r.result as unknown as Record<string, unknown>));
      }
      return out;
    }
    case 'histogram': {
      const i = c.input as { w: number; h: number; rgb: number[] };
      return diffKeys(c.id, c.expected as Record<string, unknown>, { entries: histogramFromPixels(i.w, i.h, i.rgb) });
    }
    case 'verdict':
      return diffKeys(c.id, c.expected as Record<string, unknown>, buildVerdict(c.statuses as { rule_id: string; status: 'pass' | 'warn' | 'fail' | 'na' }[], rules) as unknown as Record<string, unknown>);
    case 'submission': {
      const parsed = parseFacts({ ...base, ...(c.facts as object) }, rules);
      if (!parsed.ok) return [`${c.id}: input invalid: ${parsed.issues.join('; ')}`];
      const results = RULES.map((r) => r.run(parsed.facts, rules, model));
      const exp = c.expected as { results: Record<string, unknown>[]; verdict: Record<string, unknown> };
      const out: string[] = [];
      if (results.length !== exp.results.length) out.push(`${c.id}: expected ${exp.results.length} results, got ${results.length}`);
      for (const e of exp.results) {
        const a = results.find((r) => r.rule_id === e.rule_id);
        out.push(...(a ? diffKeys(`${c.id}/${String(e.rule_id)}`, e, a as unknown as Record<string, unknown>) : [`${c.id}: no result for ${String(e.rule_id)}`]));
      }
      out.push(...diffKeys(`${c.id}/verdict`, exp.verdict, buildVerdict(results, rules) as unknown as Record<string, unknown>));
      return out;
    }
    case 'lifecycle': {
      const r = replay(c.events as Parameters<typeof replay>[0], rules);
      const exp = c.expected as { codes: string[]; state: string; version: number };
      return diffKeys(c.id, exp, { codes: r.entries.map((e) => e.code), state: r.state, version: r.version });
    }
    default:
      return [`${c.id}: unknown case kind ${c.kind}`];
  }
}
