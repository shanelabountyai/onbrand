import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as store from '@/app/brand/store';
import { sealSecret } from '@/core/auth/secret-box';
import { advanceClock, now } from '@/core/clock';
import { db } from '@/core/db'; // importing it is what refuses a cloud database (INV-18)
import { asSystem } from '@/core/db/rls';
import type { Role } from '@/generated/prisma/enums';
import { DEMO_TOTP_SECRET } from '../seed-demo';
import { loadCases } from './cases';

// Phase 4, step 4.1 (D-079, D-080, D-081): the brand demo. One invented company, its people at each desk role, and
// submissions resting in every lifecycle state that can rest (D-082), written through the store's one event writer with
// the clock pinned to 2026-12-08. Idempotent: a submission is keyed by its asset name in the org and skipped if present
// (events are append-only, so nothing is ever rewritten). Synthetic data only; DEMO_MODE=1 for /demo sign-in.

export const ORG = { slug: 'brindlewood', name: 'Brindlewood Goods' };
const DOMAIN = 'brindlewood.example.com';
export const PEOPLE = {
  manager: { email: `manager@${DOMAIN}`, name: 'Maren Holt (brand manager)', role: 'owner', desk: 'manager' },
  requester: { email: `requester@${DOMAIN}`, name: 'Robin Ashe (requester)', role: 'member', desk: 'requester' },
  reviewer: { email: `reviewer@${DOMAIN}`, name: 'Avery Lund (reviewer)', role: 'scorekeeper', desk: 'reviewer' },
  legal: { email: `legal@${DOMAIN}`, name: 'Jules Okafor (legal)', role: 'scorekeeper', desk: 'legal' },
} as const satisfies Record<string, { email: string; name: string; role: Role; desk: store.Desk }>;
type Who = keyof typeof PEOPLE;

const DAY = '2026-12-08'; // D-080: the golden cases' day
const at = (hhmm: string) => advanceClock(Date.parse(`${DAY}T${hhmm}:00Z`) - Date.now());

const golden = (id: string) => {
  const f = structuredClone(loadCases().find((x) => x.family === 'submission')!.cases.find((c) => c.id === id)!.facts) as Record<string, unknown>;
  delete f.asset_id; // the store fills both (D-053, D-064)
  delete f.today;
  return f;
};
const PASS = golden('FS-01'); // verdict pass
const LEGAL_FAIL = golden('FS-02'); // verdict fail, legal_failed: the legal queue
const WARN = golden('FS-01'); // one discouraged word in the body copy: COPY-TONE warns, the brand queue
(WARN.text_runs as { text: string }[])[1]!.text = 'Small-batch mugs, amazing for slow starts.';

const png = readFileSync(join(import.meta.dirname, '..', '..', 'fixtures', 'images', 'fs-01.png'));
const withImage = { assetSha256: createHash('sha256').update(png).digest('hex'), assetBytes: png.length }; // the hash only (D-069)

type Step = [hhmm: string, who: Who, act: store.Act];
type Plan = { name: string; facts: Record<string, unknown>; image: boolean; at: string; steps: Step[] };
const changes = { type: 'changes_requested', reason: 'Drop the word amazing from the body copy.' } as const;

// Ordered by first event; the queue shows the two in-review items oldest check first.
export const PLANS: Plan[] = [
  { name: 'Mug banner, autumn', facts: PASS, image: true, at: '09:00', steps: [['09:05', 'requester', { type: 'submitted' }]] },
  { name: 'Mug banner, holiday', facts: WARN, image: true, at: '09:20', steps: [['09:25', 'requester', { type: 'submitted' }], ['10:10', 'reviewer', { type: 'approved' }]] },
  {
    name: 'Gift set banner',
    facts: WARN,
    image: true,
    at: '09:40',
    steps: [['09:45', 'requester', { type: 'submitted' }], ['10:20', 'reviewer', changes], ['11:00', 'requester', { type: 'resubmitted', upload: { assetName: 'Gift set banner', facts: PASS, ...withImage } }]],
  },
  {
    name: 'Kettle claims banner, v1',
    facts: LEGAL_FAIL,
    image: false,
    at: '10:00',
    steps: [
      ['10:05', 'requester', { type: 'submitted' }],
      ['11:30', 'legal', { type: 'override_approved', reason: 'Fine.' }], // refused, too short, and recorded
      ['11:35', 'legal', { type: 'override_approved', reason: 'Substantiation SUB-100 is on file with legal for this claim.' }],
    ],
  },
  { name: 'Tea towel promo', facts: WARN, image: true, at: '10:30', steps: [['10:35', 'requester', { type: 'submitted' }], ['12:00', 'reviewer', changes]] },
  { name: 'Spring teaser', facts: PASS, image: true, at: '11:10', steps: [['11:15', 'requester', { type: 'withdrawn' }]] },
  { name: 'Kettle claims banner, v2', facts: LEGAL_FAIL, image: false, at: '13:00', steps: [['13:05', 'requester', { type: 'submitted' }]] }, // legal queue
  { name: 'Candle banner', facts: WARN, image: true, at: '13:30', steps: [['13:35', 'requester', { type: 'submitted' }]] }, // brand queue
  { name: 'Candle banner, winter', facts: PASS, image: true, at: '14:00', steps: [] }, // draft
];

/** The org and its four people, as the system role: the org does not exist before this runs (cross-org.ts). */
const seedPeople = () =>
  asSystem(async (sys) => {
    const org = await sys.org.upsert({ where: { slug: ORG.slug }, create: ORG, update: {} });
    const actors = {} as Record<Who, store.Actor>;
    for (const [key, p] of Object.entries(PEOPLE) as [Who, (typeof PEOPLE)[Who]][]) {
      const mfa = p.role === 'owner'; // owners and admins are TOTP-enrolled, as the guard requires
      const data = { isDemo: true, name: p.name, ...(mfa && { totpSecretSealed: sealSecret(DEMO_TOTP_SECRET, 'totp'), totpEnrolledAt: now(), totpLastStep: null }) };
      // D-098: never turn an existing real account into a demo one (the template's /demo lock relies on isDemo).
      const existing = await sys.user.findUnique({ where: { email: p.email }, select: { isDemo: true } });
      if (existing && !existing.isDemo) throw new Error(`Refusing to change ${p.email}: it exists and is not a demo account.`);
      const user = await sys.user.upsert({ where: { email: p.email }, create: { email: p.email, ...data }, update: data });
      await sys.membership.upsert({ where: { orgId_userId: { orgId: org.id, userId: user.id } }, create: { orgId: org.id, userId: user.id, role: p.role }, update: { role: p.role } });
      await sys.brandProfile.upsert({ where: { orgId_userId: { orgId: org.id, userId: user.id } }, create: { orgId: org.id, userId: user.id, deskRole: p.desk }, update: { deskRole: p.desk } });
      actors[key] = { orgId: org.id, userId: user.id, role: p.role };
    }
    return actors;
  });

export async function seedBrand(): Promise<string[]> {
  const actors = await seedPeople();
  const have = new Set((await store.listSubmissions(actors.manager)).map((s) => s.assetName));
  const out: string[] = [];
  try {
    for (const p of PLANS) {
      if (have.has(p.name)) continue;
      // ponytail: a run killed mid-plan leaves that submission short of its last step; reseed into a fresh database
      at(p.at);
      const { id } = await store.createSubmission(actors.requester, { assetName: p.name, facts: p.facts, ...(p.image ? withImage : {}) });
      for (const [hhmm, who, e] of p.steps) {
        at(hhmm);
        await store.act(actors[who], id, e);
      }
      out.push(p.name);
    }
  } finally {
    advanceClock(0);
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const added = await seedBrand();
  const subs = await store.listSubmissions((await seedPeople()).manager);
  console.log(`Seeded ${ORG.name} (/o/${ORG.slug}), ${added.length} new submissions, ${subs.length} in all. Sign in at /demo (DEMO_MODE=1):`);
  for (const p of Object.values(PEOPLE)) console.log(`  ${p.email}  ${p.desk} desk (${p.role})${p.role === 'owner' ? '  (TOTP)' : ''}`);
  for (const s of subs) console.log(`  ${(s.state ?? "none").padEnd(17)} ${s.assetName}`);
  await db.$disconnect();
}
