// Five-lens review, 2026-12-15 (docs/reviews/five-lens-2026-12-15.md): input and rule-set validation the engine was
// missing. None of these changes a rule value, a score or a golden case; each refuses input that the PRD already rules out.
// D-091 own channel keys only, D-092 a colour entry within its box, D-093 real calendar dates, D-094 consistent rule sets.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkSubmission, parseFacts } from '../../src/lib/brand/check';
import { ConfigError, parseRules, type RuleDocs } from '../../src/lib/brand/config';
import { isIsoDate } from '../../src/lib/brand/types';
import { loadBase, loadRules } from '../../scripts/brand/cases';

const rules = loadRules();
const base = loadBase();
const docs = (): RuleDocs & Record<string, Record<string, unknown>> => {
  const read = (n: string) => JSON.parse(readFileSync(join('config', 'brand', `${n}.json`), 'utf8'));
  return { brand: read('brand'), channels: read('channels'), palette: read('palette'), typography: read('typography'), copy: read('copy-rules'), assist: read('assist-fixtures') };
};

describe('D-091: a channel must be one the rules define, not an inherited object key', () => {
  it('refuses an Object.prototype name as input, before any rule runs', () => {
    for (const channel of ['toString', 'constructor', 'hasOwnProperty', '__proto__']) {
      const p = parseFacts({ ...base, channel }, rules);
      expect(p.ok, channel).toBe(false);
      expect(() => checkSubmission({ ...base, channel }, rules, null)).not.toThrow();
    }
  });
});

describe('D-092: a colour entry cannot hold more pixels than its own box', () => {
  it('refuses px larger than the entry bbox area', () => {
    const b = base as { colors: { raster: { w: number; h: number }; entries: { rgb: number[]; px: number; bbox: { x: number; y: number; w: number; h: number } }[] } };
    const colors = structuredClone(b.colors);
    const e = colors.entries[0]!;
    e.bbox = { x: 0, y: 0, w: 1, h: 1 };
    const p = parseFacts({ ...base, colors }, rules);
    expect(e.px).toBeGreaterThan(1);
    expect(p.ok).toBe(false);
    expect(!p.ok && p.issues.join(' ')).toMatch(/more pixels than its bbox/);
  });
});

describe('D-093: a date is a real calendar day', () => {
  it('accepts real days, leap days included, and refuses impossible ones', () => {
    for (const d of ['2026-12-08', '2026-12-31', '2028-02-29', '2000-02-29', '2026-01-01']) expect(isIsoDate(d), d).toBe(true);
    for (const d of ['2026-99-99', '2026-00-10', '2026-13-01', '2026-02-29', '1900-02-29', '2026-04-31', '2026-12-00', '2026-1-01']) expect(isIsoDate(d), d).toBe(false);
  });
});

describe('D-094: a rule set must be internally consistent', () => {
  it('the shipped config still parses', () => {
    expect(() => parseRules(docs())).not.toThrow();
  });
  it('refuses an aspect pass band wider than its warn band', () => {
    const d = docs();
    const bands = (d.brand as { bands: Record<string, number> }).bands;
    bands.aspect_pass_bp = bands.aspect_warn_bp! + 1;
    expect(() => parseRules(d)).toThrow(ConfigError);
  });
  it('refuses a colour match distance larger than the near distance', () => {
    const d = docs();
    const c = (d.brand as { colour: Record<string, number> }).colour;
    c.match_distance = c.near_distance! + 1;
    expect(() => parseRules(d)).toThrow(ConfigError);
  });
  it('refuses a claim that accepts a substantiation the rules do not define', () => {
    const d = docs();
    (d.copy as { claims: { accepted_substantiations: string[] }[] }).claims[0]!.accepted_substantiations.push('SUB-999');
    expect(() => parseRules(d)).toThrow(/SUB-999/);
  });
});

describe('D-096: the example manifest on the New submission page', () => {
  it('is labelled illustrative and, with the two fields the store fills, passes every check', () => {
    const ex = JSON.parse(readFileSync(join('config', 'brand', 'example-manifest.json'), 'utf8')) as { _note: string; manifest: Record<string, unknown> };
    expect(ex._note).toMatch(/Illustrative/);
    const o = checkSubmission({ ...ex.manifest, asset_id: 'example', today: '2026-12-08' }, rules, null);
    expect(o.ok && o.verdict.status).toBe('pass');
  });
});
