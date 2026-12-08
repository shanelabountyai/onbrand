// Compares the engines with the Python oracle's committed answers (fixtures/generated/, seed and count printed).
// Needs no Python: the answers are data. CI regenerates them with tools/gen_cases.py and fails on a difference.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { canonicalJson } from '../../src/lib/brand/canonical';
import { parseFacts } from '../../src/lib/brand/check';
import { checkColorPalette, histogramFromPixels } from '../../src/lib/brand/color';
import { checkLogoAspect, checkLogoClearSpace, checkLogoMinSize } from '../../src/lib/brand/logo';
import { findPhrase, phraseTokens } from '../../src/lib/brand/text';
import { loadBase, loadRules } from '../../scripts/brand/cases';
import type { Facts } from '../../src/lib/brand/types';

// Generated inputs and answers are plain JSON whose shape tools/gen_cases.py defines.
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const rules = loadRules();
const base = loadBase();
const read = (n: string) => JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', 'fixtures', 'generated', n), 'utf8'));
const { seed, count, cases } = read('cases.json') as { seed: number; count: number; cases: { id: string; kind: string; input: Json }[] };
const { expected } = read('expected.json') as { expected: Record<string, Json> };

const facts = (patch: object): Facts => {
  const p = parseFacts({ ...base, ...patch }, rules);
  if (!p.ok) throw new Error(p.issues.join('; '));
  return p.facts;
};

function engine(kind: string, i: Json): Record<string, unknown> {
  switch (kind) {
    case 'size': {
      const r = checkLogoMinSize(facts({ logos: [{ id: 'l', bbox: { x: 10, y: 10, w: i.width, h: 50 } }] }), rules);
      return { ratio_bp: r.metrics.ratio_bp, status: r.status };
    }
    case 'aspect': {
      const r = checkLogoAspect(facts({ logos: [{ id: 'l', bbox: { x: 10, y: 10, w: i.w, h: i.h } }] }), rules);
      return { deviation_bp: r.metrics.deviation_bp, status: r.status };
    }
    case 'clear': {
      const r = checkLogoClearSpace(facts({ logos: [{ id: 'l', bbox: i.logo }], elements: i.obstacles.map((b: unknown, k: number) => ({ id: `e${k}`, bbox: b })) }), rules);
      return { required_px: r.metrics.required_px, ratio_bp: r.metrics.ratio_bp, status: r.status, worst_gap_px: r.metrics.worst_gap_px, worst: r.worst };
    }
    case 'color': {
      const r = checkColorPalette(facts({ colors: { raster: i.raster, entries: i.entries.map((e: Json) => ({ ...e, bbox: { x: 0, y: 0, w: i.raster.w, h: i.raster.h } })) } }), rules);
      return { metrics: r.metrics, status: r.status, code: r.code, flagged_refs: r.evidence.map((e) => e.ref) };
    }
    case 'text':
      return { matches: findPhrase(i.text, phraseTokens(i.phrase.join(' '))) };
    case 'hist':
      return { entries: histogramFromPixels(i.w, i.h, i.rgb) };
  }
  throw new Error(kind);
}

describe(`engines against the oracle (seed ${seed}, ${count} cases)`, () => {
  it('has the generated cases and answers', () => {
    expect(cases.length).toBe(count);
    expect(Object.keys(expected).length).toBe(count);
  });
  it('agrees on every case', () => {
    const differ: string[] = [];
    for (const c of cases) {
      const e = expected[c.id]!;
      const a = engine(c.kind, c.input);
      let want: Record<string, unknown> = e;
      let got: Record<string, unknown> = a;
      if (c.kind === 'clear') {
        // When the logo overlaps an obstacle the oracle reports no gap: compare the ratio and status only.
        const keys = e.overlap ? ['required_px', 'ratio_bp', 'status'] : ['required_px', 'ratio_bp', 'status', 'worst_gap_px', 'worst'];
        if (e.overlap && (a.worst_gap_px as number) > 0) differ.push(`${c.id}: oracle saw an overlap, engine saw a positive gap`);
        want = Object.fromEntries(keys.map((k) => [k, e[k]]));
        got = Object.fromEntries(keys.map((k) => [k, a[k]]));
      }
      if (canonicalJson(want) !== canonicalJson(got)) differ.push(`${c.id} (${c.kind}): oracle ${canonicalJson(want)} engine ${canonicalJson(got)}`);
    }
    console.log(`oracle agreement: seed ${seed}, ${cases.length} cases, ${cases.length - differ.length} agree, ${differ.length} differ`);
    expect(differ.slice(0, 5)).toEqual([]);
  });
});
