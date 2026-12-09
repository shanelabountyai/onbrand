import type { Bbox, Evidence, RuleResult, Status } from './types';

export function result(
  rule_id: string,
  status: Status,
  code: string,
  metrics: Record<string, number>,
  extra: Partial<Pick<RuleResult, 'worst' | 'evidence' | 'advisory' | 'source' | 'note'>> = {},
): RuleResult {
  return { rule_id, status, code, metrics, worst: extra.worst ?? null, evidence: extra.evidence ?? [], advisory: extra.advisory ?? false, source: extra.source ?? null, note: extra.note ?? null };
}

export const bboxEvidence = (ref: string, bbox: Bbox): Evidence => ({ kind: 'bbox', ref, bbox });
