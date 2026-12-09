import { idiv } from './num';
import { result } from './result';
import type { Bbox, Evidence, Facts, Rgb, RuleResult, Rules } from './types';

export type HistogramEntry = { rgb: Rgb; px: number; bbox: Bbox };

// PRD 5.2. rgb is a flat row-major list of w * h * 3 integers 0 to 255. Entries sorted by (r, g, b).
export function histogramFromPixels(w: number, h: number, rgb: number[]): HistogramEntry[] {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1) throw new RangeError('w and h must be positive integers');
  if (rgb.length !== w * h * 3) throw new RangeError(`rgb needs ${w * h * 3} values, got ${rgb.length}`);
  const seen = new Map<number, { px: number; x0: number; y0: number; x1: number; y1: number }>();
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 3;
      const r = rgb[i]!;
      const g = rgb[i + 1]!;
      const b = rgb[i + 2]!;
      for (const v of [r, g, b]) if (!Number.isInteger(v) || v < 0 || v > 255) throw new RangeError('rgb values must be integers 0 to 255');
      const key = r * 65536 + g * 256 + b;
      const e = seen.get(key);
      if (e === undefined) seen.set(key, { px: 1, x0: x, y0: y, x1: x, y1: y });
      else {
        e.px += 1;
        if (x < e.x0) e.x0 = x;
        if (x > e.x1) e.x1 = x;
        if (y < e.y0) e.y0 = y;
        if (y > e.y1) e.y1 = y;
      }
    }
  }
  return [...seen.keys()]
    .sort((a, b) => a - b)
    .map((key) => {
      const e = seen.get(key)!;
      return { rgb: [idiv(key, 65536), idiv(key, 256) % 256, key % 256] as Rgb, px: e.px, bbox: { x: e.x0, y: e.y0, w: e.x1 - e.x0 + 1, h: e.y1 - e.y0 + 1 } };
    });
}

export const squaredDistance = (a: Rgb, b: Rgb): number => (a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]) + (a[2] - b[2]) * (a[2] - b[2]);

export function checkColorPalette(facts: Facts, rules: Rules): RuleResult {
  const entries = facts.colors.entries;
  let total = 0;
  for (const e of entries) total += e.px;
  const matchD2 = rules.colour.matchDistance * rules.colour.matchDistance;
  const nearD2 = rules.colour.nearDistance * rules.colour.nearDistance;
  let match = 0;
  let near = 0;
  let off = 0;
  let noise = 0;
  const flagged: Evidence[] = [];
  for (const e of entries) {
    if (idiv(e.px * 10000, total) < rules.colour.noiseBp) {
      noise += e.px;
      continue;
    }
    let bestId = rules.palette[0]!.id;
    let bestD = squaredDistance(e.rgb, rules.palette[0]!.rgb);
    for (const p of rules.palette) {
      const d = squaredDistance(e.rgb, p.rgb);
      if (d < bestD) {
        bestD = d;
        bestId = p.id;
      }
    }
    if (bestD <= matchD2) match += e.px;
    else {
      if (bestD <= nearD2) near += e.px;
      else off += e.px;
      flagged.push({ kind: 'color', ref: bestId, rgb: e.rgb, px: e.px, bbox: e.bbox });
    }
  }
  const offBp = idiv(off * 10000, total);
  const nearBp = idiv(near * 10000, total);
  const metrics = { total_px: total, match_px: match, near_px: near, off_px: off, noise_px: noise, off_bp: offBp, near_bp: nearBp };
  if (offBp >= rules.colour.failOffBp) return result('COLOR-PALETTE', 'fail', 'PALETTE_OFF_MAJOR', metrics, { evidence: flagged });
  if (off > 0) return result('COLOR-PALETTE', 'warn', 'PALETTE_OFF_MINOR', metrics, { evidence: flagged });
  if (near > 0) return result('COLOR-PALETTE', 'warn', 'PALETTE_NEAR', metrics, { evidence: flagged });
  return result('COLOR-PALETTE', 'pass', 'PALETTE_OK', metrics);
}
