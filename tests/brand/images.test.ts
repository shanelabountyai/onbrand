// The PNG fixtures are renderings of golden grids. Decode each with node:zlib (test code only; the engines read no
// file) and check its histogram equals the golden case's colours, pixel counts and bounding boxes.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { checkColorPalette, histogramFromPixels } from '../../src/lib/brand/color';
import { parseFacts } from '../../src/lib/brand/check';
import { loadBase, loadCases, loadRules } from '../../scripts/brand/cases';

const dir = join(import.meta.dirname, '..', '..', 'fixtures', 'images');
const specs = (JSON.parse(readFileSync(join(dir, 'grids.json'), 'utf8')) as { images: { file: string; golden: string; w: number; h: number }[] }).images;
const rules = loadRules();
const base = loadBase();
const golden = Object.fromEntries(loadCases().flatMap((f) => f.cases.map((c) => [c.id, c])));

function decode(file: string): { w: number; h: number; rgb: number[] } {
  const b = readFileSync(join(dir, file));
  expect([...b.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  let off = 8;
  let w = 0;
  let h = 0;
  const idat: Buffer[] = [];
  while (off < b.length) {
    const len = b.readUInt32BE(off);
    const tag = b.toString('latin1', off + 4, off + 8);
    const data = b.subarray(off + 8, off + 8 + len);
    if (tag === 'IHDR') {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      expect([data[8], data[9]]).toEqual([8, 2]); // 8-bit RGB
    } else if (tag === 'IDAT') idat.push(data);
    off += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const rgb: number[] = [];
  for (let y = 0; y < h; y += 1) {
    expect(raw[y * (w * 3 + 1)]).toBe(0); // filter type 0
    for (let i = 0; i < w * 3; i += 1) rgb.push(raw[y * (w * 3 + 1) + 1 + i]!);
  }
  return { w, h, rgb };
}

describe('image fixtures', () => {
  for (const s of specs) {
    it(`${s.file} decodes to ${s.w} by ${s.h} and matches ${s.golden}`, () => {
      const img = decode(s.file);
      expect([img.w, img.h]).toEqual([s.w, s.h]);
      const hist = histogramFromPixels(img.w, img.h, img.rgb);
      const g = golden[s.golden]!;
      if (g.kind === 'histogram') expect(hist).toEqual((g.expected as { entries: unknown }).entries);
      else if (g.kind === 'rule') {
        // The golden case lists its entries in file order; compare as sets of (rgb, px).
        const want = (g.facts as { colors: { entries: { rgb: number[]; px: number; bbox: unknown }[] } }).colors.entries;
        const key = (e: { rgb: number[]; px: number }) => `${e.rgb.join(',')}:${e.px}`;
        expect(hist.map(key).sort()).toEqual(want.map(key).sort());
        for (const e of hist) expect(want.find((x) => key(x) === key(e))!.bbox).toEqual(e.bbox);
        // And the rule gives the golden case's answer when fed the decoded histogram.
        const p = parseFacts({ ...base, colors: { raster: { w: img.w, h: img.h }, entries: hist } }, rules);
        if (!p.ok) throw new Error(p.issues.join('; '));
        const exp = g.expected as { status: string; code: string; metrics: unknown };
        const r = checkColorPalette(p.facts, rules);
        expect([r.status, r.code, r.metrics]).toEqual([exp.status, exp.code, exp.metrics]);
      }
    });
  }
});
