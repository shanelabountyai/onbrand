import { band, ratioBp } from './num';
import { bboxEvidence, result } from './result';
import { normalizeFont } from './text';
import type { Evidence, Facts, RuleResult, Rules } from './types';

export function checkTypeFont(facts: Facts, rules: Rules): RuleResult {
  const runs = facts.text_runs;
  if (runs.length === 0) return result('TYPE-FONT', 'na', 'NO_TEXT_RUNS', { runs_checked: 0, runs_bad: 0 });
  const bad: Evidence[] = [];
  for (const r of runs) {
    if (!rules.allowedFonts[r.role].includes(normalizeFont(r.font))) bad.push(bboxEvidence(r.id, r.bbox));
  }
  const metrics = { runs_checked: runs.length, runs_bad: bad.length };
  return bad.length > 0 ? result('TYPE-FONT', 'fail', 'FONT_DISALLOWED', metrics, { evidence: bad }) : result('TYPE-FONT', 'pass', 'FONT_OK', metrics);
}

export function checkTypeSize(facts: Facts, rules: Rules): RuleResult {
  const runs = facts.text_runs;
  if (runs.length === 0) return result('TYPE-SIZE', 'na', 'NO_TEXT_RUNS', {});
  const mins = rules.channels[facts.channel]!.min_size_px;
  let worst = runs[0]!;
  let worstRatio = Number.MAX_SAFE_INTEGER;
  for (const r of runs) {
    const ratio = ratioBp(r.size_px, mins[r.role]);
    if (ratio < worstRatio) {
      worstRatio = ratio;
      worst = r;
    }
  }
  const status = band(worstRatio, rules.bands.typeSizeWarnBp);
  const code = status === 'pass' ? 'TSIZE_OK' : status === 'warn' ? 'TSIZE_NEAR' : 'TSIZE_SMALL';
  return result('TYPE-SIZE', status, code, { size_px: worst.size_px, min_px: mins[worst.role], ratio_bp: worstRatio }, { evidence: status === 'pass' ? [] : [bboxEvidence(worst.id, worst.bbox)] });
}
