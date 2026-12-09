// Phase 2, step 2.6: the store against a real database. The append-only trigger, notFound() for another org's or another
// person's submission, self-review refused and recorded, the full lifecycle through the actions' store calls, and a
// report recomputed under an older rule-set version equal to its stored hash.
import { beforeEach, describe, expect, it } from 'vitest';
import * as store from '@/app/brand/store';
import { advanceClock } from '@/core/clock';
import { dbSystem as db } from '@/core/db/system';
import type { Role } from '@/generated/prisma/enums';
import { resetAuthTables } from '../helpers/auth';
import { NavSignal } from '../helpers/next';
import { addMember, makeOrg } from '../helpers/org';
import { loadCases } from '../../scripts/brand/cases';

const golden = (id: string) => structuredClone(loadCases().find((f) => f.family === 'submission')!.cases.find((c) => c.id === id)!.facts) as Record<string, unknown>;
const PASS = golden('FS-01'); // verdict pass
const FAIL_LEGAL = golden('FS-02'); // verdict fail, legal_failed
const WARN = golden('FS-01'); // the body copy gains one discouraged word: COPY-TONE warns, nothing fails
(WARN.text_runs as { id: string; text: string }[])[1]!.text = 'Small-batch mugs, amazing for slow starts.';

type Who = store.Actor;
let org = { a: '', b: '' };
let p: Record<'owner' | 'req' | 'other' | 'rev' | 'leg' | 'mgr' | 'bReq', Who>;

async function person(orgId: string, role: Role, email: string, desk: store.Desk | null, owner?: Who): Promise<Who> {
  const u = await addMember(orgId, role, email);
  const who = { orgId, userId: u.id, role };
  if (desk && owner) await store.setDeskRole(owner, u.id, desk);
  return who;
}

beforeEach(async () => {
  await resetAuthTables();
  org = { a: (await makeOrg('brand-a')).id, b: (await makeOrg('brand-b')).id };
  const owner = await person(org.a, 'owner', 'owner@example.com', null);
  const bOwner = await person(org.b, 'owner', 'b-owner@example.com', null);
  p = {
    owner,
    req: await person(org.a, 'member', 'req@example.com', 'requester', owner),
    other: await person(org.a, 'member', 'other@example.com', null), // no profile: requester by default (D-063)
    rev: await person(org.a, 'scorekeeper', 'rev@example.com', 'reviewer', owner),
    leg: await person(org.a, 'scorekeeper', 'leg@example.com', 'legal', owner),
    mgr: await person(org.a, 'admin', 'mgr@example.com', 'manager', owner),
    bReq: await person(org.b, 'member', 'b-req@example.com', 'requester', bOwner),
  };
});

const upload = (facts: unknown, name = 'mug-banner.png'): store.Upload => ({ assetName: name, facts, assetSha256: 'a'.repeat(64), assetBytes: 2048 });
const notFound = (x: Promise<unknown>) => expect(x).rejects.toEqual(new NavSignal('notFound'));

describe('the append-only trigger', () => {
  it('refuses UPDATE and DELETE of events, submissions and rule-set versions, from raw SQL too', async () => {
    const { id } = await store.createSubmission(p.req, upload(PASS));
    await store.act(p.req, id, { type: 'submitted' });
    const ev = await db.submissionEvent.findFirstOrThrow({ where: { submissionId: id, seq: 3 } });
    const rows: [string, string][] = [['SubmissionEvent', ev.id], ['Submission', id], ['RuleSetVersion', ev.ruleSetVersionId!]];
    for (const [table, rowId] of rows) {
      await expect(db.$executeRawUnsafe(`UPDATE "${table}" SET "orgId" = "orgId" WHERE "id" = $1::uuid`, rowId)).rejects.toThrow(`${table} is append-only`);
      await expect(db.$executeRawUnsafe(`DELETE FROM "${table}" WHERE "id" = $1::uuid`, rowId)).rejects.toThrow(`${table} is append-only`);
    }
    await expect(db.submissionEvent.update({ where: { id: ev.id }, data: { resultCode: 'REJECTED_ROLE' } })).rejects.toThrow(/append-only/);
    expect((await db.submissionEvent.findUniqueOrThrow({ where: { id: ev.id } })).resultCode).toBe('ACCEPTED');
  });

  it("the workspace's deletion cascades through every brand table", async () => {
    const { id } = await store.createSubmission(p.req, upload(PASS));
    await store.act(p.req, id, { type: 'submitted' });
    await db.org.delete({ where: { id: org.a } });
    for (const t of ['RuleSetVersion', 'BrandProfile', 'Submission', 'SubmissionEvent'])
      expect(await db.$queryRawUnsafe<unknown[]>(`SELECT 1 FROM "${t}" WHERE "orgId" = $1::uuid`, org.a), t).toHaveLength(0);
  });
});

describe('who sees what (acceptance criterion 5)', () => {
  it("another org's id, another requester's id and a missing id all get notFound()", async () => {
    const mine = await store.createSubmission(p.req, upload(PASS));
    const theirs = await store.createSubmission(p.bReq, upload(PASS));
    await notFound(store.readSubmission(p.req, theirs.id)); // another org
    await notFound(store.readSubmission(p.mgr, theirs.id)); // another org, even for a manager
    await notFound(store.readSubmission(p.other, mine.id)); // another person in the same org
    await notFound(store.readSubmission(p.req, crypto.randomUUID())); // missing
    await notFound(store.act(p.other, mine.id, { type: 'withdrawn' }));
    await notFound(store.act(p.rev, theirs.id, { type: 'approved' }));
    expect(await db.submissionEvent.count({ where: { submissionId: { in: [mine.id, theirs.id] } } })).toBe(2); // the two created events, nothing else
  });

  it('a requester lists only their own; reviewers, legal and managers list all', async () => {
    await store.createSubmission(p.req, upload(PASS, 'req.png'));
    await store.createSubmission(p.other, upload(PASS, 'other.png'));
    await store.createSubmission(p.bReq, upload(PASS, 'b.png'));
    expect((await store.listSubmissions(p.req)).map((s) => s.assetName)).toEqual(['req.png']);
    expect((await store.listSubmissions(p.other)).map((s) => s.assetName)).toEqual(['other.png']);
    for (const who of [p.rev, p.leg, p.mgr]) expect((await store.listSubmissions(who)).map((s) => [s.assetName, s.state])).toEqual([['req.png', 'draft'], ['other.png', 'draft']]);
  });
});

describe('the lifecycle through the store', () => {
  it('a clean asset is cleared automatically, with its report hash stored (D-040)', async () => {
    const { id } = await store.createSubmission(p.req, upload(PASS));
    expect(await store.act(p.req, id, { type: 'submitted' })).toMatchObject({ code: 'ACCEPTED', state: 'cleared', version: 1 });
    const back = await store.readSubmission(p.req, id);
    expect(back.events.map((e) => [e.type, e.actorRole, e.resultCode])).toEqual([['created', 'requester', 'ACCEPTED'], ['submitted', 'requester', 'ACCEPTED'], ['check_recorded', 'system', 'ACCEPTED']]);
    expect(back.events[2]!.actorId).toBeNull();
    expect(back.report!.storedSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(back.report!.recomputedSha256).toBe(back.report!.storedSha256);
  });

  it('self-review is refused and recorded (D-042)', async () => {
    const { id } = await store.createSubmission(p.rev, upload(WARN)); // a reviewer requesting creative acts as requester
    expect(await store.act(p.rev, id, { type: 'submitted' })).toMatchObject({ state: 'in_review' });
    expect(await store.act(p.rev, id, { type: 'approved' })).toMatchObject({ code: 'REJECTED_SELF_REVIEW', state: 'in_review' });
    expect(await store.act(p.leg, id, { type: 'approved' })).toMatchObject({ code: 'ACCEPTED', state: 'approved' });
    expect((await store.readSubmission(p.mgr, id)).events.map((e) => e.resultCode)).toEqual(['ACCEPTED', 'ACCEPTED', 'ACCEPTED', 'REJECTED_SELF_REVIEW', 'ACCEPTED']);
  });

  it('a requester cannot review: their approve is REJECTED_ROLE, recorded', async () => {
    const { id } = await store.createSubmission(p.req, upload(WARN));
    await store.act(p.req, id, { type: 'submitted' });
    expect(await store.act(p.req, id, { type: 'approved' })).toMatchObject({ code: 'REJECTED_ROLE', state: 'in_review' });
  });

  it('a legal failure needs legal to override, with a reason of 20 or more (D-041, D-047)', async () => {
    const { id } = await store.createSubmission(p.req, upload(FAIL_LEGAL));
    expect(await store.act(p.req, id, { type: 'submitted' })).toMatchObject({ state: 'in_review' });
    expect(await store.act(p.rev, id, { type: 'approved' })).toMatchObject({ code: 'REJECTED_VERDICT' });
    expect(await store.act(p.mgr, id, { type: 'override_approved', reason: 'Legal accepts the evidence on file' })).toMatchObject({ code: 'REJECTED_ROLE' });
    expect(await store.act(p.leg, id, { type: 'override_approved', reason: 'Short' })).toMatchObject({ code: 'REJECTED_REASON' });
    expect(await store.act(p.leg, id, { type: 'override_approved', reason: 'Claim evidence SUB-100 on file' })).toMatchObject({ code: 'ACCEPTED', state: 'overridden' });
  });

  it('changes requested, then a resubmission with new facts is version 2 with its own report', async () => {
    const { id } = await store.createSubmission(p.req, upload(WARN));
    await store.act(p.req, id, { type: 'submitted' });
    expect(await store.act(p.rev, id, { type: 'changes_requested', reason: 'Drop the word amazing.' })).toMatchObject({ state: 'changes_requested' });
    expect(await store.act(p.req, id, { type: 'resubmitted', upload: upload(PASS, 'mug-banner-v2.png') })).toMatchObject({ code: 'ACCEPTED', state: 'cleared', version: 2 });
    const back = await store.readSubmission(p.req, id);
    expect(back.reports.map((r) => (r.outcome.ok ? r.outcome.verdict.status : 'input'))).toEqual(['warn', 'pass']);
    for (const r of back.reports) expect(r.recomputedSha256).toBe(r.storedSha256);
  });

  it('bad input is refused before anything is written', async () => {
    await expect(store.createSubmission(p.req, upload('{not json'))).rejects.toThrow('not valid JSON');
    await expect(store.createSubmission(p.req, upload({ ...PASS, channel: 'billboard' }))).rejects.toThrow('unknown channel');
    await expect(store.createSubmission(p.req, { ...upload(PASS), assetSha256: 'XYZ' })).rejects.toThrow('64 lowercase hex');
    expect(await db.submission.count()).toBe(0);
  });
});

describe('rule-set versions (D-046, D-051)', () => {
  const v2 = () => {
    const docs = structuredClone(store.CONFIG_DOCS) as { brand: { version: string }; copy: { banned: { id: string; phrase: string }[] } };
    docs.brand.version = 'illustrative-2';
    docs.copy.banned.push({ id: 'B-005', phrase: 'slow' }); // illustrative: makes PASS's body copy fail COPY-BANNED
    return docs;
  };

  it('a report recomputed under the older version equals its stored hash after a new version is published', async () => {
    const { id } = await store.createSubmission(p.req, upload(PASS));
    await store.act(p.req, id, { type: 'submitted' });
    const before = await store.readSubmission(p.req, id);
    expect(await store.publishRuleSet(p.mgr, v2())).toMatchObject({ version: 'illustrative-2' });
    const after = await store.readSubmission(p.req, id);
    expect(after.report!.ruleSetVersionId).toBe(before.report!.ruleSetVersionId);
    expect(after.report!.recomputedSha256).toBe(before.report!.storedSha256);
    expect(after.report!.outcome.ok && after.report!.outcome.verdict.status).toBe('pass');
    // The same facts submitted now are judged under version 2 and fail.
    const again = await store.createSubmission(p.req, upload(PASS));
    expect(await store.act(p.req, again.id, { type: 'submitted' })).toMatchObject({ state: 'in_review' });
    const r = (await store.readSubmission(p.req, again.id)).report!;
    expect(r.ruleSetVersionId).not.toBe(before.report!.ruleSetVersionId);
    expect(r.outcome.ok && r.outcome.verdict.legal_failed).toBe(true);
  });

  it('only a desk manager publishes; invalid rules, a duplicate version and changed reason minimums are refused (D-065)', async () => {
    await expect(store.publishRuleSet(p.rev, v2())).rejects.toThrow('Only a brand manager');
    await expect(store.publishRuleSet(p.mgr, { ...v2(), palette: { palette: [] } })).rejects.toThrow('not valid');
    await expect(store.publishRuleSet(p.mgr, store.CONFIG_DOCS)).rejects.toThrow('already exists');
    const docs = v2() as unknown as { brand: { reason_min_chars: { changes_requested: number } } };
    docs.brand.reason_min_chars.changes_requested = 5;
    await expect(store.publishRuleSet(p.mgr, docs)).rejects.toThrow('Reason minimums');
    expect(await db.ruleSetVersion.count({ where: { orgId: org.a } })).toBe(0); // each refusal rolls its whole transaction back
  });
});

describe('desk roles (PRD section 9, D-037)', () => {
  it('the template role is the floor: a member cannot be a reviewer, a scorekeeper cannot be a manager', async () => {
    await expect(store.setDeskRole(p.owner, p.req.userId, 'reviewer')).rejects.toThrow('A member cannot hold the reviewer desk role');
    await expect(store.setDeskRole(p.owner, p.rev.userId, 'manager')).rejects.toThrow('A scorekeeper cannot hold the manager desk role');
    await notFound(store.setDeskRole(p.owner, p.bReq.userId, 'requester')); // a member of another org
  });

  it('a profile above the floor after a demotion falls back to requester', async () => {
    await db.membership.update({ where: { orgId_userId: { orgId: org.a, userId: p.rev.userId } }, data: { role: 'member' } });
    const demoted = { ...p.rev, role: 'member' as const };
    const { id } = await store.createSubmission(p.req, upload(WARN));
    await store.act(p.req, id, { type: 'submitted' });
    await notFound(store.act(demoted, id, { type: 'approved' })); // as a requester, another person's submission is invisible
  });
});

describe('Phase 3 reads: the queue, the next actions, the rule-set history', () => {
  it('the queue holds only in_review items, oldest check first, split brand and legal (D-070); requesters are refused', async () => {
    const at = async (ms: number, facts: unknown, name: string) => {
      advanceClock(ms);
      const { id } = await store.createSubmission(p.req, upload(facts, name));
      await store.act(p.req, id, { type: 'submitted' });
      return id;
    };
    try {
      await at(2 * 3600_000, WARN, 'late-warn.png');
      await at(1 * 3600_000, WARN, 'early-warn.png');
      await at(3 * 3600_000, FAIL_LEGAL, 'legal.png');
      await at(0, PASS, 'cleared.png');
      const drafted = await store.createSubmission(p.req, upload(WARN, 'draft.png'));
      expect(drafted.state).toBe('draft');
    } finally {
      advanceClock(0);
    }
    const q = await store.readQueue(p.rev);
    expect(q.brand.map((i) => i.submission.assetName)).toEqual(['early-warn.png', 'late-warn.png']);
    expect(q.legal.map((i) => [i.submission.assetName, i.verdict.status, i.verdict.legal_failed])).toEqual([['legal.png', 'fail', true]]);
    expect(q.brand[0]!.results.map((r) => r.rule_id)).toContain('COPY-TONE');
    await expect(store.readQueue(p.req)).rejects.toThrow('review queue is for');
    expect((await store.readQueue(p.mgr)).brand).toHaveLength(2);
  });

  it("each viewer's next actions are exactly the ones the lifecycle would accept", async () => {
    const { id } = await store.createSubmission(p.req, upload(FAIL_LEGAL));
    expect((await store.readSubmission(p.req, id)).allowed).toEqual(['submitted', 'withdrawn']);
    expect((await store.readSubmission(p.leg, id)).allowed).toEqual([]);
    await store.act(p.req, id, { type: 'submitted' });
    expect((await store.readSubmission(p.req, id)).allowed).toEqual(['withdrawn']);
    expect((await store.readSubmission(p.rev, id)).allowed).toEqual(['changes_requested']); // a fail cannot be approved
    expect((await store.readSubmission(p.mgr, id)).allowed).toEqual(['changes_requested']); // legal_failed: only legal overrides
    expect((await store.readSubmission(p.leg, id)).allowed).toEqual(['changes_requested', 'override_approved']);
    await store.act(p.leg, id, { type: 'changes_requested', reason: 'Add the substantiation reference.' });
    expect((await store.readSubmission(p.req, id)).allowed).toEqual(['withdrawn', 'resubmitted']);
    // Reading never writes an event.
    expect(await db.submissionEvent.count({ where: { submissionId: id } })).toBe(4);
  });

  it('a reviewer working their own submission is offered nothing', async () => {
    const { id } = await store.createSubmission(p.rev, upload(WARN));
    await store.act(p.rev, id, { type: 'submitted' });
    expect((await store.readSubmission(p.rev, id)).allowed).toEqual(['withdrawn']);
  });

  it('the rule-set history lists the config version first and the newest last as current', async () => {
    const h0 = await store.ruleSetHistory(p.req);
    expect(h0.versions.map((v) => v.version)).toEqual([h0.current.version]);
    const docs = structuredClone(store.CONFIG_DOCS) as { brand: { version: string } };
    docs.brand.version = 'illustrative-2';
    await store.publishRuleSet(p.mgr, docs);
    const h1 = await store.ruleSetHistory(p.req);
    expect(h1.versions.map((v) => v.version)).toEqual([h0.current.version, 'illustrative-2']);
    expect(h1.current.version).toBe('illustrative-2');
    expect(h1.desk).toBe('requester');
  });
});
