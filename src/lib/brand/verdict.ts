import type { Rules, Status, Verdict } from './types';

// PRD 4.3. na counts nothing; legal_failed means a legal-class rule failed; the queue is "legal" when any
// legal-class rule is not a pass (and not na), else "brand".
export function buildVerdict(results: { rule_id: string; status: Status }[], rules: Pick<Rules, 'legalRules'>): Verdict {
  const counts = { pass: 0, warn: 0, fail: 0, na: 0 };
  for (const r of results) counts[r.status] += 1;
  const status = counts.fail > 0 ? 'fail' : counts.warn > 0 ? 'warn' : 'pass';
  const legal = results.filter((r) => rules.legalRules.includes(r.rule_id));
  const legalFailed = legal.some((r) => r.status === 'fail');
  const legalFlagged = legal.some((r) => r.status === 'warn' || r.status === 'fail');
  return { status, counts, needs_review: status !== 'pass', queue: status === 'pass' ? null : legalFlagged ? 'legal' : 'brand', legal_failed: legalFailed };
}
