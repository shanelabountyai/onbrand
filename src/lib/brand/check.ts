import { checkAssist, type ModelPort } from './assist';
import { checkColorPalette } from './color';
import { checkCopyBanned, checkCopyClaim, checkCopyDisclaimer, checkCopyTone } from './copy';
import { checkLogoAspect, checkLogoClearSpace, checkLogoMinSize, checkLogoPresent } from './logo';
import { checkTypeFont, checkTypeSize } from './type';
import { buildVerdict } from './verdict';
import { FactsSchema, type Bbox, type Facts, type RuleResult, type Rules, type Verdict } from './types';

export type RuleFn = (facts: Facts, rules: Rules, model: ModelPort | null) => RuleResult;

// Rule order, used for every list of results (PRD section 3).
export const RULES: { id: string; run: RuleFn }[] = [
  { id: 'LOGO-PRESENT', run: checkLogoPresent },
  { id: 'LOGO-ASPECT', run: checkLogoAspect },
  { id: 'LOGO-MIN-SIZE', run: checkLogoMinSize },
  { id: 'LOGO-CLEAR-SPACE', run: checkLogoClearSpace },
  { id: 'COLOR-PALETTE', run: checkColorPalette },
  { id: 'TYPE-FONT', run: checkTypeFont },
  { id: 'TYPE-SIZE', run: checkTypeSize },
  { id: 'COPY-DISCLAIMER', run: checkCopyDisclaimer },
  { id: 'COPY-BANNED', run: checkCopyBanned },
  { id: 'COPY-CLAIM', run: checkCopyClaim },
  { id: 'COPY-TONE', run: checkCopyTone },
  { id: 'ASSIST-VISION', run: (f, r, m) => checkAssist('vision', f, r, m) },
  { id: 'ASSIST-LANGUAGE', run: (f, r, m) => checkAssist('language', f, r, m) },
];

export type CheckOutcome =
  | { ok: true; facts: Facts; results: RuleResult[]; verdict: Verdict }
  | { ok: false; code: 'INPUT_INVALID'; issues: string[] };

const inside = (b: Bbox, w: number, h: number): boolean => b.x + b.w <= w && b.y + b.h <= h;

// Shape and meaning checks on facts. A failure is an input error: no rule runs.
export function parseFacts(raw: unknown, rules: Rules): { ok: true; facts: Facts } | { ok: false; code: 'INPUT_INVALID'; issues: string[] } {
  const parsed = FactsSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, code: 'INPUT_INVALID', issues: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) };
  const f = parsed.data;
  const issues: string[] = [];
  // D-091: own keys only, so an inherited Object.prototype name is not a channel.
  if (!Object.hasOwn(rules.channels, f.channel)) issues.push(`channel: unknown channel "${f.channel}"`);
  const seen = new Set<string>();
  const ids = [...f.logos.map((l) => l.id), ...f.elements.map((e) => e.id), ...f.text_runs.map((t) => t.id), ...f.copy_blocks.map((c) => c.id)];
  for (const id of ids) {
    if (seen.has(id)) issues.push(`ids: duplicate id "${id}"`);
    seen.add(id);
  }
  const boxes: [string, Bbox][] = [...f.logos.map((l): [string, Bbox] => [l.id, l.bbox]), ...f.elements.map((e): [string, Bbox] => [e.id, e.bbox]), ...f.text_runs.map((t): [string, Bbox] => [t.id, t.bbox])];
  for (const [id, b] of boxes) if (!inside(b, f.canvas.w, f.canvas.h)) issues.push(`${id}: bbox outside the canvas`);
  let total = 0;
  for (const e of f.colors.entries) {
    total += e.px;
    if (!inside(e.bbox, f.colors.raster.w, f.colors.raster.h)) issues.push('colors: an entry bbox is outside the raster');
    if (e.px > e.bbox.w * e.bbox.h) issues.push('colors: an entry has more pixels than its bbox holds'); // D-092
  }
  if (total !== f.colors.raster.w * f.colors.raster.h) issues.push(`colors: px sum ${total} is not the raster area ${f.colors.raster.w * f.colors.raster.h}`);
  return issues.length > 0 ? { ok: false, code: 'INPUT_INVALID', issues } : { ok: true, facts: f };
}

export function checkSubmission(raw: unknown, rules: Rules, model: ModelPort | null): CheckOutcome {
  const p = parseFacts(raw, rules);
  if (!p.ok) return p;
  const results = RULES.map((r) => r.run(p.facts, rules, model));
  return { ok: true, facts: p.facts, results, verdict: buildVerdict(results, rules) };
}
