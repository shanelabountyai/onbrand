import { result } from './result';
import { exclamationOffsets, findPhrase } from './text';
import type { Evidence, Facts, RuleResult, Rules, TextRole } from './types';

type Unit = { id: string; role: TextRole; text: string };
type Hit = { unitIndex: number; unit: Unit; start: number; end: number; matched: string; ref: string; owner: string };

// Copy blocks as listed, then text runs as listed (PRD 4.1).
const unitsOf = (facts: Facts): Unit[] => [
  ...facts.copy_blocks.map((c) => ({ id: c.id, role: c.role, text: c.text })),
  ...facts.text_runs.map((t) => ({ id: t.id, role: t.role, text: t.text })),
];

const byPosition = (a: Hit, b: Hit): number => a.unitIndex - b.unitIndex || a.start - b.start;

function hitsFor(units: Unit[], phrase: string[], ref: string, owner: string): Hit[] {
  const out: Hit[] = [];
  units.forEach((unit, unitIndex) => {
    for (const m of findPhrase(unit.text, phrase)) out.push({ unitIndex, unit, start: m.start, end: m.end, matched: m.matched, ref, owner });
  });
  return out;
}

const toEvidence = (h: Hit): Evidence => ({ kind: 'text', ref: h.ref, unit: h.unit.id, start: h.start, end: h.end, matched: h.matched });

export function checkCopyDisclaimer(facts: Facts, rules: Rules): RuleResult {
  const units = unitsOf(facts);
  const applicable = rules.disclaimers.filter((d) => d.offerTypes.some((o) => facts.campaign.offer_types.includes(o)));
  if (applicable.length === 0) return result('COPY-DISCLAIMER', 'na', 'DISCLAIMER_NOT_REQUIRED', { required: 0, found: 0, wrong_role: 0, missing: 0 });
  let found = 0;
  let wrongRole = 0;
  let missing = 0;
  const evidence: Evidence[] = [];
  for (const d of applicable) {
    const hits = hitsFor(units, d.phrase, d.id, d.id);
    const legal = hits.find((h) => h.unit.role === 'legal');
    const other = hits[0];
    if (legal) {
      found += 1;
      evidence.push(toEvidence(legal));
    } else if (other) {
      wrongRole += 1;
      evidence.push(toEvidence(other));
    } else missing += 1;
  }
  const metrics = { required: applicable.length, found, wrong_role: wrongRole, missing };
  if (missing > 0) return result('COPY-DISCLAIMER', 'fail', 'DISCLAIMER_MISSING', metrics, { evidence });
  if (wrongRole > 0) return result('COPY-DISCLAIMER', 'warn', 'DISCLAIMER_WRONG_ROLE', metrics, { evidence });
  return result('COPY-DISCLAIMER', 'pass', 'DISCLAIMER_OK', metrics, { evidence });
}

export function checkCopyBanned(facts: Facts, rules: Rules): RuleResult {
  const units = unitsOf(facts);
  const hits: Hit[] = [];
  for (const b of rules.banned) hits.push(...hitsFor(units, b.phrase, b.id, b.id));
  hits.sort(byPosition);
  const distinct = new Set(hits.map((h) => h.owner)).size;
  const metrics = { matches: hits.length, distinct_phrases: distinct };
  return hits.length > 0 ? result('COPY-BANNED', 'fail', 'BANNED_FOUND', metrics, { evidence: hits.map(toEvidence) }) : result('COPY-BANNED', 'pass', 'BANNED_NONE', metrics);
}

export function checkCopyClaim(facts: Facts, rules: Rules): RuleResult {
  const units = unitsOf(facts);
  const hits: Hit[] = [];
  for (const c of rules.claims) for (const p of c.phrases) hits.push(...hitsFor(units, p, c.id, c.id));
  hits.sort(byPosition);
  const judge = (claimId: string): 'substantiated' | 'expired' | 'unsubstantiated' => {
    const claim = rules.claims.find((c) => c.id === claimId)!;
    let anyPast = false;
    for (const id of facts.campaign.substantiation_ids) {
      if (!claim.accepted.includes(id)) continue;
      const sub = rules.substantiations.find((s) => s.id === id);
      if (!sub) continue;
      if (sub.validThrough >= facts.today) return 'substantiated';
      anyPast = true;
    }
    return anyPast ? 'expired' : 'unsubstantiated';
  };
  let unsub = 0;
  let expired = 0;
  let subst = 0;
  for (const h of hits) {
    const j = judge(h.owner);
    if (j === 'substantiated') subst += 1;
    else if (j === 'expired') expired += 1;
    else unsub += 1;
  }
  const metrics = { matches: hits.length, unsubstantiated: unsub, expired, substantiated: subst };
  const evidence = hits.map(toEvidence);
  if (unsub > 0) return result('COPY-CLAIM', 'fail', 'CLAIM_UNSUBSTANTIATED', metrics, { evidence });
  if (expired > 0) return result('COPY-CLAIM', 'fail', 'CLAIM_EXPIRED', metrics, { evidence });
  if (hits.length > 0) return result('COPY-CLAIM', 'pass', 'CLAIM_SUBSTANTIATED', metrics, { evidence });
  return result('COPY-CLAIM', 'pass', 'CLAIM_NONE', metrics);
}

export function checkCopyTone(facts: Facts, rules: Rules): RuleResult {
  const units = unitsOf(facts);
  const words: Hit[] = [];
  for (const w of rules.discouraged) words.push(...hitsFor(units, w, 'TONE-WORD', 'TONE-WORD'));
  words.sort(byPosition);
  const bangs: Evidence[] = [];
  let count = 0;
  for (const u of units) {
    for (const at of exclamationOffsets(u.text)) {
      count += 1;
      bangs.push({ kind: 'text', ref: 'TONE-EXCLAIM', unit: u.id, start: at, end: at + 1, matched: '!' });
    }
  }
  const tooMany = count > rules.toneMaxExclamations;
  const metrics = { discouraged: words.length, exclamations: count };
  const evidence = [...words.map(toEvidence), ...(tooMany ? bangs : [])];
  if (words.length > 0) return result('COPY-TONE', 'warn', 'TONE_WORDS', metrics, { evidence });
  if (tooMany) return result('COPY-TONE', 'warn', 'TONE_EXCLAIM', metrics, { evidence });
  return result('COPY-TONE', 'pass', 'TONE_OK', metrics);
}
