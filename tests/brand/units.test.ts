import { describe, expect, it, vi } from 'vitest';
import { FakeModel, checkAssist, type ModelPort } from '../../src/lib/brand/assist';
import { canonicalJson } from '../../src/lib/brand/canonical';
import { RULES, checkSubmission, parseFacts } from '../../src/lib/brand/check';
import { histogramFromPixels } from '../../src/lib/brand/color';
import { ConfigError, parseRules } from '../../src/lib/brand/config';
import { band, idiv, ratioBp } from '../../src/lib/brand/num';
import { findPhrase, normalizeFont, phraseTokens, tokenize } from '../../src/lib/brand/text';
import { loadBase, loadRules } from '../../scripts/brand/cases';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const rules = loadRules();
const base = loadBase();
const doc = (n: string) => JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', 'config', 'brand', n), 'utf8'));
const docs = () => ({ brand: doc('brand.json'), channels: doc('channels.json'), palette: doc('palette.json'), typography: doc('typography.json'), copy: doc('copy-rules.json'), assist: doc('assist-fixtures.json') });

describe('integer arithmetic', () => {
  it('idiv floors and refuses what it is not defined for', () => {
    expect(idiv(7, 2)).toBe(3);
    expect(idiv(0, 5)).toBe(0);
    expect(() => idiv(-1, 2)).toThrow(RangeError);
    expect(() => idiv(1, 0)).toThrow(RangeError);
    expect(() => idiv(1.5, 2)).toThrow(RangeError);
  });
  it('band at its edges', () => {
    expect(band(10000, 1000)).toBe('pass');
    expect(band(9999, 1000)).toBe('warn');
    expect(band(9000, 1000)).toBe('warn');
    expect(band(8999, 1000)).toBe('fail');
    expect(ratioBp(107, 120)).toBe(8916);
  });
  it('canonicalJson sorts keys and refuses floats', () => {
    expect(canonicalJson({ b: 1, a: [2, { d: null, c: 'x' }] })).toBe('{"a":[2,{"c":"x","d":null}],"b":1}');
    expect(() => canonicalJson({ a: 1.5 })).toThrow(RangeError);
  });
});

describe('text matching', () => {
  it('tokenises ASCII alphanumerics and lowercases', () => {
    expect(tokenize('A risk-free trial.').map((t) => [t.text, t.start, t.end])).toEqual([['a', 0, 1], ['risk', 2, 6], ['free', 7, 11], ['trial', 12, 17]]);
  });
  it('keeps UTF-16 offsets right after a non-ASCII character', () => {
    expect(findPhrase('é risk free', ['risk', 'free'])).toEqual([{ start: 2, end: 11, matched: 'risk free' }]);
    expect(findPhrase('café risk free', ['risk', 'free'])[0]!.start).toBe(5);
    expect(tokenize('café').map((t) => t.text)).toEqual(['caf']);
  });
  it('matches whole tokens, non-overlapping', () => {
    expect(findPhrase('unguaranteed', ['guaranteed'])).toEqual([]);
    expect(findPhrase('aa aa aa', ['aa', 'aa'])).toEqual([{ start: 0, end: 5, matched: 'aa aa' }]);
  });
  it('normalises font names', () => {
    expect(normalizeFont('  Brindle   SANS ')).toBe('brindle sans');
    expect(phraseTokens('Risk-Free!')).toEqual(['risk', 'free']);
  });
});

describe('configuration is validated on load', () => {
  it('accepts the shipped files', () => expect(rules.palette.length).toBe(5));
  it('refuses a missing channel minimum', () => {
    const d = docs();
    delete d.channels.channels.web_banner.min_logo_width_px;
    expect(() => parseRules(d)).toThrow(ConfigError);
  });
  it('refuses an empty palette, a duplicate id and an empty phrase', () => {
    let d = docs();
    d.palette.palette = [];
    expect(() => parseRules(d)).toThrow(ConfigError);
    d = docs();
    d.copy.banned.push({ id: 'B-001', phrase: 'again' });
    expect(() => parseRules(d)).toThrow(/duplicate id "B-001"/);
    d = docs();
    d.copy.banned.push({ id: 'B-009', phrase: '!!!' });
    expect(() => parseRules(d)).toThrow(/no tokens/);
  });
});

describe('input errors', () => {
  const bad = (patch: object) => checkSubmission({ ...base, ...patch }, rules, null);
  it('refuses an unknown channel, a bbox off the canvas, a wrong pixel sum, a duplicate id', () => {
    expect(bad({ channel: 'billboard' })).toMatchObject({ ok: false, code: 'INPUT_INVALID' });
    expect(bad({ logos: [{ id: 'l', bbox: { x: 990, y: 0, w: 50, h: 50 } }] })).toMatchObject({ ok: false });
    expect(bad({ colors: { raster: { w: 10, h: 10 }, entries: [{ rgb: [0, 0, 0], px: 99, bbox: { x: 0, y: 0, w: 1, h: 1 } }] } })).toMatchObject({ ok: false });
    expect(bad({ logos: [{ id: 'x', bbox: { x: 0, y: 0, w: 5, h: 5 } }], elements: [{ id: 'x', bbox: { x: 9, y: 9, w: 5, h: 5 } }] })).toMatchObject({ ok: false });
  });
  it('runs no rule when the input is invalid', () => {
    const r = bad({ today: '08-12-2026' });
    expect(r.ok).toBe(false);
  });
  it('parses the base facts', () => expect(parseFacts(base, rules).ok).toBe(true));
});

describe('histogram', () => {
  it('refuses a wrong length and an out-of-range value', () => {
    expect(() => histogramFromPixels(2, 2, [0, 0, 0])).toThrow(RangeError);
    expect(() => histogramFromPixels(1, 1, [0, 256, 0])).toThrow(RangeError);
  });
});

describe('the assist can only advise', () => {
  const facts = (a: object) => { const p = parseFacts({ ...base, assist: a }, rules); if (!p.ok) throw new Error('bad'); return p.facts; };
  it('does not call the model when disabled', () => {
    const spy = vi.fn();
    const model: ModelPort = { source: 'fake-model', review: spy };
    expect(checkAssist('vision', facts({ enabled: false, vision_key: 'fx-vision-ok' }), rules, model).code).toBe('ASSIST_OFF');
    expect(spy).not.toHaveBeenCalled();
  });
  it('turns a fixture verdict of fail, or any extra field, into the template fallback', () => {
    const m = new FakeModel({ a: { verdict: 'fail', note: 'x' }, b: { verdict: 'concern', note: 'x', extra: 1 }, c: { verdict: 'concern', note: 'y'.repeat(281) } });
    for (const key of ['a', 'b', 'c']) {
      const r = checkAssist('language', facts({ enabled: true, language_key: key }), rules, m);
      expect([r.status, r.code, r.source]).toEqual(['warn', 'ASSIST_INVALID_RESPONSE', 'template-fallback']);
    }
  });
  it('treats an inherited property name as no fixture', () => {
    const r = checkAssist('vision', facts({ enabled: true, vision_key: 'constructor' }), rules, new FakeModel({}));
    expect(r.code).toBe('ASSIST_FALLBACK');
  });
  it('never returns fail for any assist rule', () => {
    const m = new FakeModel(rules.assist.fixtures);
    for (const key of Object.keys(rules.assist.fixtures).concat(['nope'])) {
      for (const kind of ['vision', 'language'] as const) expect(checkAssist(kind, facts({ enabled: true, vision_key: key, language_key: key }), rules, m).status).not.toBe('fail');
    }
  });
  it('rule list ends with the two advisory rules', () => expect(RULES.slice(-2).map((r) => r.id)).toEqual(['ASSIST-VISION', 'ASSIST-LANGUAGE']));
});
