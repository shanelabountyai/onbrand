import { z } from 'zod';
import { BboxSchema, type Evidence, type Facts, type RuleResult, type Rules } from './types';
import { result } from './result';

export type AssistKind = 'vision' | 'language';

// The only model port in this repository is FakeModel: a table of fixed fixture responses. There is no provider
// SDK, no key and no network call. `review` returns the raw fixture (so an invalid one is caught here) or throws.
export interface ModelPort {
  readonly source: 'fake-model';
  review(kind: AssistKind, key: string): unknown;
}

export class NoFixture extends Error {}

export class FakeModel implements ModelPort {
  readonly source = 'fake-model' as const;
  constructor(private readonly fixtures: Record<string, unknown>) {}
  review(_kind: AssistKind, key: string): unknown {
    if (!Object.hasOwn(this.fixtures, key)) throw new NoFixture(key);
    return this.fixtures[key];
  }
}

// The model can say "no concern" or "concern" and nothing else: it cannot fail an asset (CLAUDE.md, non-negotiable 7).
const ResponseSchema = z.object({ verdict: z.enum(['no_concern', 'concern']), note: z.string().max(280), region: BboxSchema.optional() }).strict();

const RULE: Record<AssistKind, string> = { vision: 'ASSIST-VISION', language: 'ASSIST-LANGUAGE' };

export function checkAssist(kind: AssistKind, facts: Facts, rules: Rules, model: ModelPort | null): RuleResult {
  const id = RULE[kind];
  const base = { advisory: true } as const;
  if (!facts.assist.enabled || model === null) return result(id, 'na', 'ASSIST_OFF', {}, base);
  const key = kind === 'vision' ? facts.assist.vision_key : facts.assist.language_key;
  const fallbackNote = rules.assist.fallbackNotes[kind];
  const fallback = (code: string) => result(id, 'warn', code, {}, { ...base, source: 'template-fallback', note: fallbackNote });
  if (key === undefined) return fallback('ASSIST_FALLBACK');
  let raw: unknown;
  try {
    raw = model.review(kind, key);
  } catch {
    return fallback('ASSIST_FALLBACK');
  }
  const parsed = ResponseSchema.safeParse(raw);
  if (!parsed.success) return fallback('ASSIST_INVALID_RESPONSE');
  const r = parsed.data;
  if (r.verdict === 'no_concern') return result(id, 'pass', 'ASSIST_NO_CONCERN', {}, { ...base, source: model.source, note: r.note });
  const evidence: Evidence[] = r.region ? [{ kind: 'bbox', ref: 'assist', bbox: r.region }] : [];
  return result(id, 'warn', 'ASSIST_CONCERN', {}, { ...base, source: model.source, note: r.note, evidence });
}
