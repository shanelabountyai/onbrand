// Phase 4, step 4.1 (exit criterion 1): `seed:brand` is idempotent, leaves every state that can rest (D-082), and
// refuses a cloud database.
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import * as store from '@/app/brand/store';
import { dbSystem as db } from '@/core/db/system';
import { allTables, resetAuthTables } from '../helpers/auth';
import { ORG, PEOPLE, PLANS, seedBrand } from '../../scripts/brand/seed';

const counts = async () => Object.fromEntries(await Promise.all((await allTables()).map(async (t) => [t, (await db.$queryRawUnsafe<{ n: bigint }[]>(`SELECT count(*) AS n FROM "${t}"`))[0]!.n] as const)));

async function actor(who: keyof typeof PEOPLE): Promise<store.Actor> {
  const org = await db.org.findUniqueOrThrow({ where: { slug: ORG.slug } });
  const user = await db.user.findUniqueOrThrow({ where: { email: PEOPLE[who].email } });
  return { orgId: org.id, userId: user.id, role: PEOPLE[who].role };
}

describe('seed:brand', () => {
  it('a second run adds no row to any table', async () => {
    await resetAuthTables();
    expect(await seedBrand()).toHaveLength(PLANS.length);
    const first = await counts();
    expect(await seedBrand()).toEqual([]);
    expect(await counts()).toEqual(first);
  }, 60_000);

  it('leaves every resting state, with one item in each review queue', async () => {
    const states = (await store.listSubmissions(await actor('manager'))).map((s) => s.state);
    expect(new Set(states)).toEqual(new Set(['draft', 'in_review', 'changes_requested', 'cleared', 'approved', 'overridden', 'withdrawn']));
    const q = await store.readQueue(await actor('reviewer'));
    expect([q.brand.map((i) => i.submission.assetName), q.legal.map((i) => i.submission.assetName)]).toEqual([['Candle banner'], ['Kettle claims banner, v2']]);
  });

  it('every stored report hash matches its recomputation on the seeded day', async () => {
    const mgr = await actor('manager');
    for (const s of await store.listSubmissions(mgr)) {
      const back = await store.readSubmission(mgr, s.id);
      for (const r of back.reports) expect(r.recomputedSha256, s.assetName).toBe(r.storedSha256);
      for (const e of back.events) expect(e.at.toISOString().slice(0, 10)).toBe('2026-12-08');
    }
  });

  it('refuses a cloud database', () => {
    const neon = 'postgresql://u:p@ep-x.us-east-2.aws.neon.tech/db';
    const env = { ...process.env, DATABASE_URL: neon, DATABASE_URL_SYSTEM: neon, DIRECT_URL: neon, ALLOW_CLOUD_DB: '', VERCEL_ENV: '' };
    const r = spawnSync('npx', ['tsx', 'scripts/brand/seed.ts'], { env, encoding: 'utf8' });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/Refusing a cloud database/);
  }, 30_000);

  // D-098: the template says only its own demo seed marks accounts as demo (src/core/auth/demo.ts). This seed creates its
  // four people, or updates them when they are already demo accounts; it never turns a real account into one.
  it('refuses to take over an existing account that is not a demo account', async () => {
    await resetAuthTables();
    await db.user.create({ data: { email: PEOPLE.reviewer.email, name: 'A real person', isDemo: false } });
    await expect(seedBrand()).rejects.toThrow(/not a demo account/);
    expect(await db.user.findUniqueOrThrow({ where: { email: PEOPLE.reviewer.email } })).toMatchObject({ isDemo: false, name: 'A real person' });
  });
});
