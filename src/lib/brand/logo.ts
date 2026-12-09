import { band, idiv, ratioBp } from './num';
import { bboxEvidence, result } from './result';
import type { Bbox, Facts, RuleResult, Rules } from './types';

const gapOf = (a: Bbox, b: Bbox): number => {
  const gx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w));
  const gy = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
  return Math.max(gx, gy);
};

export function checkLogoPresent(facts: Facts, rules: Rules): RuleResult {
  const n = facts.logos.length;
  const channel = rules.channels[facts.channel]!;
  if (!channel.logo_required) return result('LOGO-PRESENT', 'na', 'LOGO_NOT_REQUIRED', { logos: n });
  if (n === 0) return result('LOGO-PRESENT', 'fail', 'LOGO_MISSING', { logos: 0 });
  return result('LOGO-PRESENT', 'pass', 'LOGO_PRESENT', { logos: n });
}

export function checkLogoAspect(facts: Facts, rules: Rules): RuleResult {
  if (facts.logos.length === 0) return result('LOGO-ASPECT', 'na', 'LOGO_ABSENT', {});
  const { w: mw, h: mh } = rules.logoMaster;
  let worst = -1;
  let worstLogo = facts.logos[0]!;
  for (const logo of facts.logos) {
    const { w, h } = logo.bbox;
    const dev = idiv(Math.abs(w * mh - h * mw) * 10000, h * mw);
    if (dev > worst) {
      worst = dev;
      worstLogo = logo;
    }
  }
  const status = worst <= rules.bands.aspectPassBp ? 'pass' : worst <= rules.bands.aspectWarnBp ? 'warn' : 'fail';
  const code = status === 'pass' ? 'ASPECT_OK' : status === 'warn' ? 'ASPECT_WARN' : 'ASPECT_FAIL';
  return result('LOGO-ASPECT', status, code, { deviation_bp: worst }, { evidence: status === 'pass' ? [] : [bboxEvidence(worstLogo.id, worstLogo.bbox)] });
}

export function checkLogoMinSize(facts: Facts, rules: Rules): RuleResult {
  if (facts.logos.length === 0) return result('LOGO-MIN-SIZE', 'na', 'LOGO_ABSENT', {});
  const min = rules.channels[facts.channel]!.min_logo_width_px;
  let worstRatio = Number.MAX_SAFE_INTEGER;
  let worstLogo = facts.logos[0]!;
  for (const logo of facts.logos) {
    const r = ratioBp(logo.bbox.w, min);
    if (r < worstRatio) {
      worstRatio = r;
      worstLogo = logo;
    }
  }
  const status = band(worstRatio, rules.bands.logoSizeWarnBp);
  const code = status === 'pass' ? 'SIZE_OK' : status === 'warn' ? 'SIZE_NEAR' : 'SIZE_SMALL';
  return result('LOGO-MIN-SIZE', status, code, { width: worstLogo.bbox.w, min, ratio_bp: worstRatio }, { evidence: status === 'pass' ? [] : [bboxEvidence(worstLogo.id, worstLogo.bbox)] });
}

type Candidate = { worst: string; gap: number; evidence: ReturnType<typeof bboxEvidence> };

export function checkLogoClearSpace(facts: Facts, rules: Rules): RuleResult {
  if (facts.logos.length === 0) return result('LOGO-CLEAR-SPACE', 'na', 'LOGO_ABSENT', {});
  const W = facts.canvas.w;
  const H = facts.canvas.h;
  let best: { ratio: number; required: number; cand: Candidate } | null = null;
  for (const logo of facts.logos) {
    const b = logo.bbox;
    const required = idiv(b.h * rules.clearSpaceBp, 10000);
    const cands: Candidate[] = [
      { worst: 'canvas_left', gap: b.x, evidence: bboxEvidence(logo.id, b) },
      { worst: 'canvas_top', gap: b.y, evidence: bboxEvidence(logo.id, b) },
      { worst: 'canvas_right', gap: W - b.x - b.w, evidence: bboxEvidence(logo.id, b) },
      { worst: 'canvas_bottom', gap: H - b.y - b.h, evidence: bboxEvidence(logo.id, b) },
    ];
    const obstacles = [
      ...facts.elements.map((e) => ({ id: e.id, bbox: e.bbox })),
      ...facts.text_runs.map((t) => ({ id: t.id, bbox: t.bbox })),
      ...facts.logos.filter((l) => l.id !== logo.id).map((l) => ({ id: l.id, bbox: l.bbox })),
    ];
    for (const o of obstacles) cands.push({ worst: `element:${o.id}`, gap: gapOf(b, o.bbox), evidence: bboxEvidence(o.id, o.bbox) });
    let worst = cands[0]!;
    for (const c of cands) if (c.gap < worst.gap) worst = c;
    const ratio = required === 0 ? 10000 : worst.gap <= 0 ? 0 : idiv(worst.gap * 10000, required);
    if (best === null || ratio < best.ratio) best = { ratio, required, cand: worst };
  }
  const b = best!;
  const status = band(b.ratio, rules.bands.clearSpaceWarnBp);
  const code = status === 'pass' ? 'SPACE_OK' : status === 'warn' ? 'SPACE_NEAR' : 'SPACE_TIGHT';
  return result('LOGO-CLEAR-SPACE', status, code, { required_px: b.required, worst_gap_px: b.cand.gap, ratio_bp: b.ratio }, { worst: b.cand.worst, evidence: status === 'pass' ? [] : [b.cand.evidence] });
}
