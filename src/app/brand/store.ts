import { createHash } from 'node:crypto';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import assistDoc from '../../../config/brand/assist-fixtures.json';
import brandDoc from '../../../config/brand/brand.json';
import channelsDoc from '../../../config/brand/channels.json';
import copyDoc from '../../../config/brand/copy-rules.json';
import paletteDoc from '../../../config/brand/palette.json';
import typographyDoc from '../../../config/brand/typography.json';
import { audit } from '@/core/audit';
import { can } from '@/core/authz/permissions';
import { now } from '@/core/clock';
import { withOrg, type Tx } from '@/core/db/rls';
import { Refused } from '@/core/errors';
import type { Prisma, Submission as Sub, SubmissionEvent as Row } from '@/generated/prisma/client';
import type { Role } from '@/generated/prisma/enums';
import { FakeModel } from '@/lib/brand/assist';
import { canonicalJson } from '@/lib/brand/canonical';
import { checkSubmission, parseFacts, type CheckOutcome } from '@/lib/brand/check';
import { ConfigError, parseRules, type RuleDocs } from '@/lib/brand/config';
import { replay, type Code, type DeskRole, type EventIn, type Replay } from '@/lib/brand/lifecycle';
import type { Rules } from '@/lib/brand/types';

// onbrand's one writer of submission events (Phase 2 plan, step 2.4). Every event is appended with "now" from the
// clock, its result code decided by replaying the whole log through the pure lifecycle; state, verdict and queue are
// never stored. A check_recorded event keeps only the SHA-256 of its canonical report, so a read can prove it recomputed
// the same report under the same rule-set version, facts and day.

export type Actor = { orgId: string; userId: string; role: Role };

/** The rule documents in config/brand/, loaded as an org's first version (D-062). */
export const CONFIG_DOCS: RuleDocs = { brand: brandDoc, channels: channelsDoc, palette: paletteDoc, typography: typographyDoc, copy: copyDoc, assist: assistDoc };

const DESK_ROLES = ['requester', 'reviewer', 'legal', 'manager'] as const;
export type Desk = (typeof DESK_ROLES)[number];
export const isDesk = (v: string): v is Desk => (DESK_ROLES as readonly string[]).includes(v);

// PRD section 9, D-037: the template role is the floor. A desk role the floor does not allow falls back to requester.
const floorAllows = (role: Role, desk: Desk): boolean =>
  desk === 'requester' || (desk === 'manager' ? role === 'owner' || role === 'admin' : can(role, 'results.write'));

export async function deskRole(tx: Tx, a: Actor): Promise<Desk> {
  const p = await tx.brandProfile.findUnique({ where: { orgId_userId: { orgId: a.orgId, userId: a.userId } }, select: { deskRole: true } });
  const desk = p && isDesk(p.deskRole) ? p.deskRole : 'requester';
  return floorAllows(a.role, desk) ? desk : 'requester';
}

/** A member's desk role. Members-managers only; the target must be a member of this org and the floor must allow it. */
export async function setDeskRole(a: Actor, userId: string, desk: Desk): Promise<void> {
  await withOrg(a, async (tx) => {
    const m = await tx.membership.findUnique({ where: { orgId_userId: { orgId: a.orgId, userId } }, select: { role: true } });
    if (!m) notFound();
    if (!floorAllows(m.role, desk)) throw new Refused(`A ${m.role} cannot hold the ${desk} desk role.`);
    await tx.brandProfile.upsert({ where: { orgId_userId: { orgId: a.orgId, userId } }, create: { orgId: a.orgId, userId, deskRole: desk }, update: { deskRole: desk } });
    await audit(a, 'brand.desk_role.set', { targetType: 'User', targetId: userId, data: { deskRole: desk } }, tx);
  });
}

// ---- rule sets (D-051): immutable rows, the newest is current

/** A stored version, read as it was accepted (D-102): checks added later do not make an old version unreadable. */
function rulesOf(docs: unknown): Rules {
  return parseRules(docs as RuleDocs, { stored: true });
}

export async function currentRuleSet(tx: Tx, orgId: string) {
  const newest = () => tx.ruleSetVersion.findFirst({ where: { orgId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] });
  const found = await newest();
  if (found) return found;
  const docs = CONFIG_DOCS as unknown as Prisma.InputJsonValue;
  await tx.ruleSetVersion.createMany({ data: [{ orgId, version: rulesOf(CONFIG_DOCS).version, docs, createdAt: now() }], skipDuplicates: true });
  return (await newest())!;
}

/** A new rule-set version, validated by parseRules first. Desk managers only. */
export async function publishRuleSet(a: Actor, docs: unknown): Promise<{ id: string; version: string }> {
  return withOrg(a, async (tx) => {
    if ((await deskRole(tx, a)) !== 'manager') throw new Refused('Only a brand manager can publish rules.');
    let next: Rules;
    try {
      next = parseRules(docs as RuleDocs); // a new version: every check, strictly
    } catch (e) {
      if (e instanceof ConfigError) throw new Refused(`The rules are not valid: ${e.message}`);
      throw e;
    }
    const version = next.version;
    const current = rulesOf((await currentRuleSet(tx, a.orgId)).docs); // the config version stays first in the history
    // D-065: the lifecycle replays every log under the current reason minimums, so changing them would re-decide old events.
    if (canonicalJson(next.reasonMinChars) !== canonicalJson(current.reasonMinChars)) throw new Refused('Reason minimums cannot change between rule-set versions.');
    // D-087: which rules are legal decides who may override a failure (D-018, D-041), and the manager who publishes is the
    // person that limit binds. The set is compared, not the order. D-102: against the shipped config, not the current
    // version, so an org whose stored list was altered before this check can publish the right one back.
    const legal = (r: Rules) => canonicalJson([...r.legalRules].sort());
    if (legal(next) !== legal(parseRules(CONFIG_DOCS))) throw new Refused('Legal rules cannot change between rule-set versions.');
    if (await tx.ruleSetVersion.findUnique({ where: { orgId_version: { orgId: a.orgId, version } } })) throw new Refused(`Version ${version} already exists.`);
    const row = await tx.ruleSetVersion.create({ data: { orgId: a.orgId, version, docs: docs as Prisma.InputJsonValue, createdById: a.userId, createdAt: now() } });
    return { id: row.id, version };
  });
}

// ---- facts, checks and reports

const utcDay = (d: Date): string => d.toISOString().slice(0, 10); // D-064: the day a check runs, in UTC
const sha256 = (s: string): string => createHash('sha256').update(s).digest('hex');
const obj = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Upload facts: the requester's manifest, with asset_id and today filled by the store (D-053, D-064). */
function validFacts(raw: unknown, assetId: string, at: Date, rules: Rules): Record<string, unknown> {
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      throw new Refused('The layout manifest is not valid JSON.');
    }
  }
  const p = parseFacts({ ...obj(raw), asset_id: assetId, today: utcDay(at) }, rules);
  if (!p.ok) throw new Refused(`The layout manifest is not valid: ${p.issues.slice(0, 5).join('; ')}`);
  return p.facts as unknown as Record<string, unknown>;
}

function runCheck(facts: unknown, docs: unknown, at: Date): CheckOutcome {
  const rules = rulesOf(docs);
  return checkSubmission({ ...obj(facts), today: utcDay(at) }, rules, new FakeModel(rules.assist.fixtures));
}

const reportOf = (o: Extract<CheckOutcome, { ok: true }>) => canonicalJson({ results: o.results, verdict: o.verdict });

/** The facts a check at position `seq` judged: version 1's are on the submission, a resubmission's on its event (D-059). */
function factsBefore(sub: Sub, rows: Row[], codes: Code[], seq: number): unknown {
  let facts: unknown = sub.factsJson;
  rows.forEach((r, i) => {
    if (r.seq < seq && r.type === 'resubmitted' && codes[i] === 'ACCEPTED') facts = obj(r.payload).facts;
  });
  return facts;
}

// ---- the log

const toEvent = (r: { actorId: string | null; actorRole: string; type: string; payload: unknown }): EventIn => ({ actor: { id: r.actorId ?? 'system', role: r.actorRole }, type: r.type, payload: r.payload });
const reasonRules = (rules: Rules) => ({ reasonMinChars: rules.reasonMinChars });

/** Loads a submission this actor may see, or notFound() (identical for another org's id, another person's, a missing one). */
async function visible(tx: Tx, a: Actor, id: string, desk: Desk): Promise<Sub> {
  if (!z.uuid().safeParse(id).success) notFound(); // D-090: a malformed id answers as a missing one, not a database error
  const sub = await tx.submission.findFirst({ where: { id, orgId: a.orgId } });
  if (!sub || (desk === 'requester' && sub.requesterId !== a.userId)) notFound();
  return sub;
}

async function append(tx: Tx, sub: Sub, ev: { actorId: string | null; actorRole: DeskRole; type: string; payload: Prisma.InputJsonValue }, rules: Rules, check?: { ruleSetVersionId: string; reportSha256: string }, at: Date = now()) {
  const rows = await tx.submissionEvent.findMany({ where: { submissionId: sub.id, orgId: sub.orgId }, orderBy: { seq: 'asc' } });
  const r = replay([...rows.map(toEvent), toEvent(ev)], reasonRules(rules));
  const code = r.entries.at(-1)!.code;
  await tx.submissionEvent.create({ data: { orgId: sub.orgId, submissionId: sub.id, seq: rows.length + 1, at, ...ev, resultCode: code, ...(check ?? {}) } });
  return { code, replay: r };
}

/** After an accepted submitted or resubmitted: run the checks under the current rule set and record them as system. */
async function recordCheck(tx: Tx, sub: Sub, facts: unknown) {
  const rs = await currentRuleSet(tx, sub.orgId);
  const at = now();
  const o = runCheck(facts, rs.docs, at);
  if (!o.ok) throw new Refused(`These facts no longer fit the current rules (version ${rs.version}): ${o.issues.slice(0, 5).join('; ')}`);
  const payload = { status: o.verdict.status, legal_failed: o.verdict.legal_failed };
  // D-088: the row is stamped with the instant the check ran, so a recompute from row.at uses the same day (D-064).
  return append(tx, sub, { actorId: null, actorRole: 'system', type: 'check_recorded', payload }, rulesOf(rs.docs), { ruleSetVersionId: rs.id, reportSha256: sha256(reportOf(o)) }, at);
}

export type Outcome = { id: string; code: Code; state: Replay['state']; version: number };
const outcome = (id: string, r: { code: Code; replay: Replay }): Outcome => ({ id, code: r.code, state: r.replay.state, version: r.replay.version });

/** `facts` is the manifest, as an object or as JSON text. */
export type Upload = { assetName: string; facts: unknown; assetSha256?: string | null; assetBytes?: number | null };

function checkHash(u: Upload): void {
  if (u.assetSha256 != null && !/^[0-9a-f]{64}$/.test(u.assetSha256)) throw new Refused('The hash must be 64 lowercase hex characters.');
}

/** `created`: the submission row with its version-1 facts and its first event, in one transaction. */
export async function createSubmission(a: Actor, u: Upload): Promise<Outcome> {
  return withOrg(a, async (tx) => {
    checkHash(u);
    const rs = await currentRuleSet(tx, a.orgId);
    const rules = rulesOf(rs.docs);
    const id = crypto.randomUUID();
    const at = now();
    const facts = validFacts(u.facts, id, at, rules);
    const campaign = obj(facts.campaign);
    const sub = await tx.submission.create({
      data: { id, orgId: a.orgId, requesterId: a.userId, channel: String(facts.channel), campaignRef: String(campaign.id), assetName: u.assetName, assetSha256: u.assetSha256 ?? null, assetBytes: u.assetBytes ?? null, factsJson: facts as Prisma.InputJsonValue, createdAt: at },
    });
    return outcome(id, await append(tx, sub, { actorId: a.userId, actorRole: 'requester', type: 'created', payload: { requester_id: a.userId } }, rules));
  });
}

export type Act =
  | { type: 'submitted' | 'withdrawn' | 'approved' }
  | { type: 'changes_requested' | 'override_approved'; reason: string }
  | { type: 'resubmitted'; upload: Upload };

const REQUESTER_EVENTS = new Set(['submitted', 'withdrawn', 'resubmitted']);

/**
 * Every lifecycle event after `created`. Requester events act in the requester desk role; review events in the
 * actor's desk role (D-063). A rejected event is appended with its code and changes nothing (PRD section 2).
 */
export async function act(a: Actor, submissionId: string, e: Act): Promise<Outcome> {
  return withOrg(a, async (tx) => {
    const desk = await deskRole(tx, a);
    const sub = await visible(tx, a, submissionId, desk);
    await tx.$queryRaw`SELECT 1 FROM "Submission" WHERE "id" = ${sub.id}::uuid FOR UPDATE`; // one appender at a time per log
    const rules = rulesOf((await currentRuleSet(tx, a.orgId)).docs);
    let payload: Record<string, unknown> = {};
    if (e.type === 'changes_requested' || e.type === 'override_approved') payload = { reason: e.reason };
    if (e.type === 'resubmitted') {
      const u = e.upload;
      checkHash(u);
      payload = { facts: validFacts(u.facts, sub.id, now(), rules), asset_name: u.assetName, asset_sha256: u.assetSha256 ?? null, asset_bytes: u.assetBytes ?? null };
    }
    const role: DeskRole = REQUESTER_EVENTS.has(e.type) ? 'requester' : desk;
    const r = await append(tx, sub, { actorId: a.userId, actorRole: role, type: e.type, payload: payload as Prisma.InputJsonValue }, rules);
    if (r.code !== 'ACCEPTED' || (e.type !== 'submitted' && e.type !== 'resubmitted')) return outcome(sub.id, r);
    return outcome(sub.id, await recordCheck(tx, sub, e.type === 'resubmitted' ? payload.facts : sub.factsJson));
  });
}

export type CastEvent = { actorId: string | null; actorRole: DeskRole; type: string; payload?: unknown };

/**
 * Phase 2 exit criterion 3: a golden lifecycle case written as given (actor, role, type, payload), event by event
 * through the same append path, including events no action can express (one before `created`, an unknown type, a
 * check from a non-system actor). Tests only: no file under src/ imports it (structure test).
 */
export async function castEvents(orgId: string, requesterId: string, facts: unknown, events: CastEvent[]): Promise<string> {
  return withOrg({ orgId }, async (tx) => {
    const rules = rulesOf((await currentRuleSet(tx, orgId)).docs);
    const id = crypto.randomUUID();
    const at = now();
    const valid = validFacts(facts, id, at, rules);
    const campaign = obj(valid.campaign);
    const sub = await tx.submission.create({ data: { id, orgId, requesterId, channel: String(valid.channel), campaignRef: String(campaign.id), assetName: 'golden', factsJson: valid as Prisma.InputJsonValue, createdAt: at } });
    for (const e of events) await append(tx, sub, { ...e, payload: (e.payload ?? {}) as Prisma.InputJsonValue }, rules);
    return id;
  });
}

// ---- reads

export type Report = { seq: number; ruleSetVersionId: string; ruleSetVersion: string; storedSha256: string; recomputedSha256: string; outcome: CheckOutcome };

/** Replays a log and re-runs every accepted check under its own rule-set version, facts and day. */
async function readBack(tx: Tx, sub: Sub, rows: Row[]) {
  const rules = rulesOf((await currentRuleSet(tx, sub.orgId)).docs);
  const r = replay(rows.map(toEvent), reasonRules(rules));
  const codes = r.entries.map((x) => x.code);
  const reports: Report[] = [];
  for (const [i, row] of rows.entries()) {
    if (row.type !== 'check_recorded' || codes[i] !== 'ACCEPTED' || !row.ruleSetVersionId || !row.reportSha256) continue;
    const rs = await tx.ruleSetVersion.findFirstOrThrow({ where: { id: row.ruleSetVersionId, orgId: sub.orgId } });
    const o = runCheck(factsBefore(sub, rows, codes, row.seq), rs.docs, row.at);
    reports.push({ seq: row.seq, ruleSetVersionId: rs.id, ruleSetVersion: rs.version, storedSha256: row.reportSha256, recomputedSha256: o.ok ? sha256(reportOf(o)) : '', outcome: o });
  }
  // The newest version's upload: version 1's is on the submission, a resubmission's on its event (D-059).
  let current = { facts: sub.factsJson as unknown, assetName: sub.assetName, assetSha256: sub.assetSha256 };
  rows.forEach((row, i) => {
    const p = obj(row.payload);
    if (row.type === 'resubmitted' && codes[i] === 'ACCEPTED') current = { facts: p.facts, assetName: String(p.asset_name), assetSha256: typeof p.asset_sha256 === 'string' ? p.asset_sha256 : null };
  });
  return { submission: sub, replay: r, events: rows, reports, report: reports.at(-1) ?? null, current };
}

const ACTIONS = ['submitted', 'withdrawn', 'resubmitted', 'approved', 'changes_requested', 'override_approved'] as const;
export type ActionType = (typeof ACTIONS)[number];

/**
 * The events the lifecycle would accept from this viewer next (PRD section 7): each is tried by replaying the log with
 * it appended, so the page never restates a lifecycle rule. A reason is assumed long enough; its length is checked on
 * the real event.
 */
function allowedFor(rows: Row[], a: Actor, desk: Desk, rules: Rules): ActionType[] {
  const log = rows.map(toEvent);
  const longReason = { reason: 'x'.repeat(10_000) };
  return ACTIONS.filter((type) => {
    const role = REQUESTER_EVENTS.has(type) ? 'requester' : desk;
    const r = replay([...log, { actor: { id: a.userId, role }, type, payload: longReason }], reasonRules(rules));
    return r.entries.at(-1)!.code === 'ACCEPTED';
  });
}

/** One submission, its replayed state, its recomputed reports and the viewer's next actions. notFound() unless visible. */
export async function readSubmission(a: Actor, id: string) {
  return withOrg(a, async (tx) => {
    const desk = await deskRole(tx, a);
    const sub = await visible(tx, a, id, desk);
    const rows = await tx.submissionEvent.findMany({ where: { submissionId: sub.id, orgId: a.orgId }, orderBy: { seq: 'asc' } });
    const back = await readBack(tx, sub, rows);
    const rules = rulesOf((await currentRuleSet(tx, a.orgId)).docs);
    return { ...back, desk, allowed: allowedFor(rows, a, desk, rules), reasonMinChars: rules.reasonMinChars };
  });
}

/**
 * The review queue (PRD section 7, D-070): every `in_review` submission with its recomputed verdict, oldest
 * check_recorded first, ties by submission id, split into the brand and legal queues. Reviewers, legal and managers only.
 * D-089: an item whose recomputed report differs from its stored hash stays in its queue, flagged; an item whose report
 * cannot be recomputed at all is listed apart (`unverified`), so nothing in review disappears from every list.
 */
export async function readQueue(a: Actor) {
  return withOrg(a, async (tx) => {
    if ((await deskRole(tx, a)) === 'requester') throw new Refused('The review queue is for reviewers, legal and brand managers.');
    const rules = rulesOf((await currentRuleSet(tx, a.orgId)).docs);
    const subs = await tx.submission.findMany({ where: { orgId: a.orgId }, include: { events: { orderBy: { seq: 'asc' } } } });
    // ponytail: recomputes every in-review report per read; fine at demo scale, page it if the queue grows past hundreds
    const items = [];
    const unverified = [];
    for (const { events, ...sub } of subs) {
      if (replay(events.map(toEvent), reasonRules(rules)).state !== 'in_review') continue;
      const back = await readBack(tx, sub, events);
      const report = back.report;
      if (!report) continue; // in_review always follows an accepted check; nothing to show without one
      const checkedAt = events.find((e) => e.seq === report.seq)!.at;
      if (!report.outcome.ok) {
        unverified.push({ submission: sub, version: back.replay.version, checkedAt, issues: report.outcome.issues });
        continue;
      }
      items.push({ submission: sub, version: back.replay.version, checkedAt, verdict: report.outcome.verdict, results: report.outcome.results, hashMatches: report.recomputedSha256 === report.storedSha256 });
    }
    const order = (x: { checkedAt: Date; submission: { id: string } }, y: { checkedAt: Date; submission: { id: string } }) =>
      x.checkedAt.getTime() - y.checkedAt.getTime() || (x.submission.id < y.submission.id ? -1 : x.submission.id > y.submission.id ? 1 : 0);
    items.sort(order);
    unverified.sort(order);
    return { brand: items.filter((i) => i.verdict.queue === 'brand'), legal: items.filter((i) => i.verdict.queue === 'legal'), unverified };
  });
}

/** Every rule-set version, oldest first; the last is current (D-051). Visible to every member. */
export async function ruleSetHistory(a: Actor) {
  return withOrg(a, async (tx) => {
    await currentRuleSet(tx, a.orgId); // the config version exists before anyone reads the history
    const rows = await tx.ruleSetVersion.findMany({ where: { orgId: a.orgId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
    return { versions: rows, current: rows.at(-1)!, desk: await deskRole(tx, a) };
  });
}

/** The submissions this actor may see: a requester their own (acceptance criterion 5), a reviewer, legal or manager all. */
export async function listSubmissions(a: Actor) {
  return withOrg(a, async (tx) => {
    const desk = await deskRole(tx, a);
    const rules = rulesOf((await currentRuleSet(tx, a.orgId)).docs);
    const subs = await tx.submission.findMany({
      where: { orgId: a.orgId, ...(desk === 'requester' ? { requesterId: a.userId } : {}) },
      include: { events: { orderBy: { seq: 'asc' } } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return subs.map(({ events, ...s }) => ({ ...s, state: replay(events.map(toEvent), reasonRules(rules)).state }));
  });
}

/** The viewer's desk role, for pages that show or hide links. */
export const myDesk = (a: Actor): Promise<Desk> => withOrg(a, (tx) => deskRole(tx, a));

/** Every member with their effective desk role (the floor applied). Members-managers only, as setDeskRole. */
export async function deskRoster(a: Actor) {
  return withOrg(a, async (tx) => {
    const members = await tx.membership.findMany({ where: { orgId: a.orgId }, select: { userId: true, role: true, user: { select: { email: true } } }, orderBy: { createdAt: 'asc' } });
    const out = [];
    for (const m of members) out.push({ userId: m.userId, email: m.user.email, role: m.role, desk: await deskRole(tx, { orgId: a.orgId, userId: m.userId, role: m.role }), allowed: DESK_ROLES.filter((d) => floorAllows(m.role, d)) });
    return out;
  });
}
