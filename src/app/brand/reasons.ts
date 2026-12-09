import type { Code, State } from '@/lib/brand/lifecycle';
import type { RuleResult } from '@/lib/brand/types';

// The words people read (PRD section 4.2): every reason is rendered here from a result's code and metrics, never stored
// and never produced by an engine. One template per code the engines can emit (tests/brand/reasons.test.ts checks it).

type M = Record<string, number>;
const pct = (bp: number): string => `${Math.floor(bp / 100)}.${String(bp % 100).padStart(2, '0')} %`; // basis points, integer maths
const where = (w: string | null): string => (w === null ? 'its nearest edge' : w.startsWith('element:') ? `layer ${w.slice(8)}` : `the ${w.replace('canvas_', '')} edge of the canvas`);

export const REASONS: Record<string, (m: M, r: RuleResult) => string> = {
  LOGO_NOT_REQUIRED: () => 'This channel does not require a logo.',
  LOGO_MISSING: () => 'This channel requires a logo, and none was found in the layout.',
  LOGO_PRESENT: (m) => `A logo is present (${m.logos} found).`,
  LOGO_ABSENT: () => 'No logo in the layout, so this rule does not apply.',
  ASPECT_OK: (m) => `The logo keeps its proportions (off by ${pct(m.deviation_bp!)}).`,
  ASPECT_WARN: (m) => `The logo is slightly stretched or squashed: ${pct(m.deviation_bp!)} off its master proportions.`,
  ASPECT_FAIL: (m) => `The logo is distorted: ${pct(m.deviation_bp!)} off its master proportions.`,
  SIZE_OK: (m) => `The logo is ${m.width} px wide; the minimum is ${m.min} px.`,
  SIZE_NEAR: (m) => `The logo is ${m.width} px wide, just under the ${m.min} px minimum (${pct(m.ratio_bp!)} of it).`,
  SIZE_SMALL: (m) => `The logo is ${m.width} px wide, too small for the ${m.min} px minimum (${pct(m.ratio_bp!)} of it).`,
  SPACE_OK: (m) => `The logo has its clear space: ${m.worst_gap_px} px at the tightest side, ${m.required_px} px required.`,
  SPACE_NEAR: (m, r) => `The logo is a little crowded by ${where(r.worst)}: ${m.worst_gap_px} px of clear space, ${m.required_px} px required.`,
  SPACE_TIGHT: (m, r) => `The logo is crowded by ${where(r.worst)}: ${m.worst_gap_px} px of clear space, ${m.required_px} px required.`,
  PALETTE_OK: (m) => `Every significant colour is on the palette (${m.match_px} of ${m.total_px} pixels match).`,
  PALETTE_NEAR: (m) => `Some colours are close to, but not on, the palette: ${pct(m.near_bp!)} of pixels.`,
  PALETTE_OFF_MINOR: (m) => `Some colours are off the palette: ${pct(m.off_bp!)} of pixels, under the failure threshold.`,
  PALETTE_OFF_MAJOR: (m) => `Too much colour is off the palette: ${pct(m.off_bp!)} of pixels.`,
  NO_TEXT_RUNS: () => 'No positioned text in the layout, so this rule does not apply.',
  FONT_OK: (m) => `All ${m.runs_checked} text runs use an allowed font for their role.`,
  FONT_DISALLOWED: (m) => `${m.runs_bad} of ${m.runs_checked} text runs use a font not allowed for their role.`,
  TSIZE_OK: (m) => `All text meets its minimum size (smallest: ${m.size_px} px against ${m.min_px} px).`,
  TSIZE_NEAR: (m) => `Some text is just under its minimum size: ${m.size_px} px against ${m.min_px} px.`,
  TSIZE_SMALL: (m) => `Some text is too small: ${m.size_px} px against a ${m.min_px} px minimum.`,
  DISCLAIMER_NOT_REQUIRED: () => "This campaign's offers need no disclaimer.",
  DISCLAIMER_OK: (m) => `All ${m.required} required disclaimers are present in legal copy.`,
  DISCLAIMER_WRONG_ROLE: (m) => `${m.wrong_role} required disclaimer(s) appear, but not in legal copy.`,
  DISCLAIMER_MISSING: (m) => `${m.missing} of ${m.required} required disclaimer(s) are missing.`,
  BANNED_NONE: () => 'No banned phrase found.',
  BANNED_FOUND: (m) => `Banned wording found: ${m.matches} match(es) of ${m.distinct_phrases} phrase(s).`,
  CLAIM_NONE: () => 'No controlled claim found.',
  CLAIM_SUBSTANTIATED: (m) => `${m.substantiated} claim(s) found, each with a current substantiation on the campaign.`,
  CLAIM_EXPIRED: (m) => `${m.expired} claim(s) rely on a substantiation that has expired.`,
  CLAIM_UNSUBSTANTIATED: (m) => `${m.unsubstantiated} claim(s) have no accepted substantiation on the campaign.`,
  TONE_OK: () => 'No discouraged words and no excess exclamation marks.',
  TONE_WORDS: (m) => `${m.discouraged} discouraged word(s) found${m.exclamations ? `, and ${m.exclamations} exclamation mark(s)` : ''}.`,
  TONE_EXCLAIM: (m) => `Too many exclamation marks: ${m.exclamations}.`,
  ASSIST_OFF: () => 'The assist is off for this submission.',
  ASSIST_NO_CONCERN: () => 'The fake model’s fixture raised no concern. This is not an assessment of the asset.',
  ASSIST_CONCERN: () => 'The fake model’s fixture raised a concern for a person to look at.',
  ASSIST_FALLBACK: () => 'No fixture response was available, so the template fallback asks a person to look.',
  ASSIST_INVALID_RESPONSE: () => 'The fixture response was not valid, so the template fallback asks a person to look.',
};

export function reasonFor(r: RuleResult): string {
  const t = REASONS[r.code];
  return t ? t(r.metrics, r) : `Result ${r.code} (no wording for this code yet).`;
}

export const STATE_WORDS: Record<State, string> = {
  draft: 'Draft',
  submitted: 'Submitted',
  in_review: 'In review',
  changes_requested: 'Changes requested',
  cleared: 'Cleared',
  approved: 'Approved',
  overridden: 'Approved by override',
  withdrawn: 'Withdrawn',
};

export const CODE_WORDS: Record<Code, string> = {
  ACCEPTED: 'Accepted',
  REJECTED_UNKNOWN_EVENT: 'Refused: unknown event',
  REJECTED_BAD_STATE: 'Refused: not allowed in this state',
  REJECTED_ROLE: 'Refused: not allowed for this role',
  REJECTED_SELF_REVIEW: 'Refused: cannot review your own submission',
  REJECTED_VERDICT: 'Refused: does not fit the check result',
  REJECTED_REASON: 'Refused: reason too short',
};

export const STATUS_WORDS = { pass: 'Pass', warn: 'Warning', fail: 'Fail', na: 'Not applicable' } as const;
