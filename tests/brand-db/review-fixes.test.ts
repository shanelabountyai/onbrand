// Five-lens review, 2026-12-15 (docs/reviews/five-lens-2026-12-15.md): the store-level fixes, each written failing first.
// D-086 TRUNCATE guard, D-087 legal rules frozen across versions, D-088 one clock read per check, D-089 the queue keeps
// what it cannot verify, D-090 a malformed id is notFound().
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The clock is the store's one source of "now". Unset, it is the real clock; set, each read is one second after the last,
// so a test can place a check on either side of UTC midnight.
const clock = vi.hoisted(() => ({ base: 0, n: 0 }));
vi.mock('@/core/clock', () => ({
  now: () => (clock.base ? new Date(clock.base + 1000 * clock.n++) : new Date()),
  advanceClock: () => {},
}));

import * as store from '@/app/brand/store';
import { dbSystem as db } from '@/core/db/system';
import type { Role } from '@/generated/prisma/enums';
import { resetAuthTables } from '../helpers/auth';
import { NavSignal } from '../helpers/next';
import { addMember, makeOrg } from '../helpers/org';
import { loadCases } from '../../scripts/brand/cases';

const golden = (id: string) => structuredClone(loadCases().find((f) => f.family === 'submission')!.cases.find((c) => c.id === id)!.facts) as Record<string, unknown>;
const PASS = golden('FS-01');
const FAIL_LEGAL = golden('FS-02');
const WARN = golden('FS-01');
(WARN.text_runs as { id: string; text: string }[])[1]!.text = 'Small-batch mugs, amazing for slow starts.';
// Illustrative: a claim backed by SUB-200, valid through 2026-12-31 in config/brand/copy-rules.json. On 2026-12-31 COPY-CLAIM
// passes; on 2027-01-01 the substantiation has expired, so the report depends on the day the check ran.
const DAY_BOUND = golden('FS-01');
(DAY_BOUND.text_runs as { id: string; text: string }[])[1]!.text = 'Sustainably sourced mugs for slow starts.';
(DAY_BOUND.campaign as { substantiation_ids: string[] }).substantiation_ids = ['SUB-200'];

let org = { a: '', b: '' };
let p: Record<'req' | 'rev' | 'mgr' | 'bReq', store.Actor>;

async function person(orgId: string, role: Role, email: string, desk: store.Desk, owner: store.Actor): Promise<store.Actor> {
  const u = await addMember(orgId, role, email);
  await store.setDeskRole(owner, u.id, desk);
  return { orgId, userId: u.id, role };
}

beforeEach(async () => {
  clock.base = 0;
  await resetAuthTables();
  org = { a: (await makeOrg('fix-a')).id, b: (await makeOrg('fix-b')).id };
  const ownerA = { orgId: org.a, userId: (await addMember(org.a, 'owner', 'owner@example.com')).id, role: 'owner' as Role };
  const ownerB = { orgId: org.b, userId: (await addMember(org.b, 'owner', 'b-owner@example.com')).id, role: 'owner' as Role };
  p = {
    req: await person(org.a, 'member', 'req@example.com', 'requester', ownerA),
    rev: await person(org.a, 'scorekeeper', 'rev@example.com', 'reviewer', ownerA),
    mgr: await person(org.a, 'admin', 'mgr@example.com', 'manager', ownerA),
    bReq: await person(org.b, 'member', 'b-req@example.com', 'requester', ownerB),
  };
});

const upload = (facts: unknown, name = 'mug-banner.png'): store.Upload => ({ assetName: name, facts, assetSha256: null, assetBytes: null });

describe('D-086: TRUNCATE cannot empty the append-only brand tables', () => {
  it('is refused outside a test database unless the session opts in, as for AuditEvent (template A-12)', async () => {
    const { id } = await store.createSubmission(p.req, upload(PASS));
    await store.act(p.req, id, { type: 'submitted' });
    const truncate = (table: string, ...settings: string[]) =>
      db.$transaction([...settings.map((s) => db.$executeRawUnsafe(`SET LOCAL ${s}`)), db.$executeRawUnsafe(`TRUNCATE "${table}" CASCADE`)]);
    for (const table of ['SubmissionEvent', 'Submission', 'RuleSetVersion']) {
      await expect(truncate(table, `app.truncate_guard = 'strict'`), table).rejects.toThrow(/TRUNCATE refused/);
    }
    expect(await db.submissionEvent.count()).toBe(3);
    await truncate('Submission', `app.truncate_guard = 'strict'`, `app.allow_truncate = 'on'`);
    expect(await db.submissionEvent.count()).toBe(0);
  });
});

describe('D-087: the legal rules cannot change between rule-set versions', () => {
  it('refuses a version whose legal_rules differ, so a manager cannot route a legal failure to themselves', async () => {
    const docs = structuredClone(store.CONFIG_DOCS) as { brand: { version: string; legal_rules: string[] } };
    docs.brand.version = 'illustrative-legal-typo';
    docs.brand.legal_rules = ['COPY-BANND'];
    await expect(store.publishRuleSet(p.mgr, docs)).rejects.toThrow('Legal rules cannot change');
    expect(await db.ruleSetVersion.count({ where: { orgId: org.a, version: 'illustrative-legal-typo' } })).toBe(0);
    // The same list in another order is the same rules.
    docs.brand.version = 'illustrative-reordered';
    docs.brand.legal_rules = [...(store.CONFIG_DOCS.brand as { legal_rules: string[] }).legal_rules].reverse();
    await expect(store.publishRuleSet(p.mgr, docs)).resolves.toMatchObject({ version: 'illustrative-reordered' });
  });
});

describe('D-088: a check and its row share one instant', () => {
  it('a check run just before UTC midnight recomputes to its stored hash', async () => {
    // Calibrate: which clock read stamps the check row, counted from the moment the clock is set. The count depends on how
    // many times createSubmission and act read the clock, so it is measured here on a probe run rather than hard-coded; if
    // the store's clock reads change, the probe moves with them. The probe and the real run must start from the same state
    // (a fresh org with no rule set yet), which is why they use org B and org A.
    clock.base = Date.parse('2026-06-01T00:00:00Z');
    clock.n = 0;
    const probe = await store.createSubmission(p.bReq, upload(DAY_BOUND));
    await store.act(p.bReq, probe.id, { type: 'submitted' });
    const row = await db.submissionEvent.findFirstOrThrow({ where: { submissionId: probe.id, type: 'check_recorded' } });
    const i = (row.at.getTime() - clock.base) / 1000;
    // Place read i half a second after midnight and read i - 1 half a second before it, then run the same steps in a
    // fresh org (org A, as org B was before the probe).
    clock.base = Date.parse('2027-01-01T00:00:00Z') - i * 1000 + 500;
    clock.n = 0;
    const { id } = await store.createSubmission(p.req, upload(DAY_BOUND));
    await store.act(p.req, id, { type: 'submitted' });
    clock.base = 0;
    const back = await store.readSubmission(p.req, id);
    expect(back.report!.recomputedSha256).toBe(back.report!.storedSha256);
  });
});

describe('D-089: the queue keeps what it cannot verify', () => {
  // Tampering needs the append-only trigger off; session_replication_role does that for this test's own transaction only.
  const tamper = (sql: string, ...args: unknown[]) =>
    db.$transaction([db.$executeRawUnsafe(`SET LOCAL session_replication_role = replica`), db.$executeRawUnsafe(sql, ...args)]);

  it('an item whose stored hash differs from its recomputation is listed and flagged', async () => {
    const { id } = await store.createSubmission(p.req, upload(WARN));
    await store.act(p.req, id, { type: 'submitted' });
    await tamper(`UPDATE "SubmissionEvent" SET "reportSha256" = $1 WHERE "submissionId" = $2::uuid AND "type" = 'check_recorded'`, '0'.repeat(64), id);
    const q = await store.readQueue(p.rev);
    expect(q.brand.map((x) => [x.submission.id, x.hashMatches])).toEqual([[id, false]]);
  });

  it('an item whose recomputation fails is listed apart, not dropped', async () => {
    const ok = await store.createSubmission(p.req, upload(WARN, 'ok.png'));
    await store.act(p.req, ok.id, { type: 'submitted' });
    const bad = await store.createSubmission(p.req, upload(FAIL_LEGAL, 'bad.png'));
    await store.act(p.req, bad.id, { type: 'submitted' });
    await tamper(`UPDATE "Submission" SET "factsJson" = '{}'::jsonb WHERE "id" = $1::uuid`, bad.id);
    const q = await store.readQueue(p.rev);
    expect(q.brand.map((x) => [x.submission.assetName, x.hashMatches])).toEqual([['ok.png', true]]);
    expect(q.legal).toEqual([]);
    expect(q.unverified.map((x) => x.submission.assetName)).toEqual(['bad.png']);
    expect(q.unverified[0]!.issues.length).toBeGreaterThan(0);
  });
});

describe('D-090: a malformed submission id is notFound(), like a missing one', () => {
  it('answers notFound() before the database sees the id', async () => {
    for (const id of ['not-a-uuid', '1', '']) {
      await expect(store.readSubmission(p.req, id)).rejects.toEqual(new NavSignal('notFound'));
      await expect(store.act(p.rev, id, { type: 'approved' })).rejects.toEqual(new NavSignal('notFound'));
    }
  });
});

// D-102, from the 2026-12-24 pre-merge review: the stricter checks (D-087, D-093, D-094) judge what is published, not what
// is already stored. A version written before them must still be readable, and an org must be able to publish its way
// back to a sound rule set.
describe('D-102: rule sets stored before the stricter checks', () => {
  // Rule-set versions accept inserts (only UPDATE, DELETE and TRUNCATE are refused), so an older version can be written
  // directly, as it would have been published before this PR.
  const stored = async (version: string, edit: (d: Record<string, Record<string, unknown>>) => void) => {
    const docs = structuredClone(store.CONFIG_DOCS) as Record<string, Record<string, unknown>>;
    (docs.brand as { version: string }).version = version;
    edit(docs);
    await store.ruleSetHistory(p.mgr); // the config version first, as in any org
    await db.ruleSetVersion.create({ data: { orgId: org.a, version, docs: docs as object, createdById: p.mgr.userId, createdAt: new Date(Date.now() + 1000) } });
  };

  it('an inconsistent stored version still reads, and a corrected version can be published', async () => {
    await stored('illustrative-old-inverted', (d) => {
      const bands = (d.brand as { bands: Record<string, number> }).bands;
      bands.aspect_pass_bp = bands.aspect_warn_bp! + 1;
      (d.copy as { claims: { accepted_substantiations: string[] }[] }).claims[0]!.accepted_substantiations.push('SUB-999');
    });
    await expect(store.readQueue(p.rev)).resolves.toMatchObject({ brand: [], legal: [], unverified: [] });
    const { id } = await store.createSubmission(p.req, upload(WARN));
    expect(await store.act(p.req, id, { type: 'submitted' })).toMatchObject({ state: 'in_review' });
    const fixed = structuredClone(store.CONFIG_DOCS) as { brand: { version: string } };
    fixed.brand.version = 'illustrative-corrected';
    await expect(store.publishRuleSet(p.mgr, fixed)).resolves.toMatchObject({ version: 'illustrative-corrected' });
  });

  it('a new version is still judged strictly', async () => {
    const bad = structuredClone(store.CONFIG_DOCS) as { brand: { version: string; colour: Record<string, number> } };
    bad.brand.version = 'illustrative-inverted-new';
    bad.brand.colour.match_distance = bad.brand.colour.near_distance! + 1;
    await expect(store.publishRuleSet(p.mgr, bad)).rejects.toThrow('not valid');
  });

  it('an org whose stored legal rules were altered can publish the shipped list back, and no other', async () => {
    await stored('illustrative-old-legal-typo', (d) => void ((d.brand as { legal_rules: string[] }).legal_rules = ['COPY-BANND']));
    const other = structuredClone(store.CONFIG_DOCS) as { brand: { version: string; legal_rules: string[] } };
    other.brand.version = 'illustrative-still-wrong';
    other.brand.legal_rules = ['COPY-BANND', 'COPY-CLAIM'];
    await expect(store.publishRuleSet(p.mgr, other)).rejects.toThrow('Legal rules cannot change');
    const restored = structuredClone(store.CONFIG_DOCS) as { brand: { version: string } };
    restored.brand.version = 'illustrative-legal-restored';
    await expect(store.publishRuleSet(p.mgr, restored)).resolves.toMatchObject({ version: 'illustrative-legal-restored' });
  });
});
