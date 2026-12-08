// Phase 2 exit criterion 1 (CLAUDE.md non-negotiables 3 and 4): onbrand's tables hold facts, never a derived value;
// every org-owned table has orgId, an RLS policy, an export entry and a harness row; and only the store writes events.
// Scans the files, so a new column or a second writer is judged the day it is added.
import { execFileSync } from 'node:child_process';
import { globSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { exportTables } from '@/app/export-hooks';
import { seedApp } from '../fixtures/app';
import { resetAuthTables } from '../helpers/auth';
import { addMember, makeOrg } from '../helpers/org';

const MODELS = ['RuleSetVersion', 'BrandProfile', 'Submission', 'SubmissionEvent'];
const schema = readFileSync('prisma/schema/brand.prisma', 'utf8');
const models = [...schema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)].map(([, name, body]) => ({
  name: name!,
  fields: body!.split('\n').map((l) => l.trim()).filter((l) => /^\w/.test(l)).map((l) => l.split(/\s+/)[0]!),
}));

// A stored state, verdict, queue, due date or age would be derived (PRD section 2: replayed, never stored).
const DERIVED = /verdict|status|state|queue|due|overdue|^age|Age$|outcome|cleared|approved|overridden|current/i;
const camel = (m: string) => m[0]!.toLowerCase() + m.slice(1);

describe('brand schema holds facts only', () => {
  it('finds the four brand tables', () => {
    expect(models.map((m) => m.name)).toEqual(MODELS);
  });

  it('no column is named like a derived value', () => {
    expect(models.flatMap((m) => m.fields.filter((f) => DERIVED.test(f)).map((f) => `${m.name}.${f}`))).toEqual([]);
  });

  it('the scan would catch one', () => {
    for (const bad of ['verdict', 'status', 'state', 'queue', 'dueOn', 'overdueDays', 'ageDays', 'queueAge', 'isApproved', 'currentState']) expect(DERIVED.test(bad), bad).toBe(true);
  });

  it('every table has orgId, an export entry and an RLS policy', () => {
    const migrations = globSync('prisma/migrations/*/migration.sql').map((f) => readFileSync(f, 'utf8')).join('\n');
    for (const m of models) {
      expect(m.fields, m.name).toContain('orgId');
      expect(exportTables.map((t) => t.name), m.name).toContain(m.name);
      expect(migrations, m.name).toContain(`ALTER TABLE "${m.name}" FORCE ROW LEVEL SECURITY;`);
    }
  });
});

describe('state changes only through the one lifecycle function', () => {
  const src = globSync('src/**/*.{ts,tsx}').filter((f) => !f.startsWith('src/generated/')).map((f) => ({ f, text: readFileSync(f, 'utf8') }));

  it('only the store writes submission events', () => {
    const writers = src.filter(({ text }) => /submissionEvent\.(create|createMany|update|updateMany|upsert|delete|deleteMany)\b/.test(text)).map(({ f }) => f);
    expect(writers).toEqual(['src/app/brand/store.ts']);
  });

  it('castEvents (golden cases written as given) is used by tests only', () => {
    expect(src.filter(({ f, text }) => f !== 'src/app/brand/store.ts' && /\bcastEvents\b/.test(text)).map(({ f }) => f)).toEqual([]);
  });

  it('only the store (and the engines) call replay', () => {
    const callers = src.filter(({ f, text }) => !f.startsWith('src/lib/brand/') && /\breplay\(/.test(text)).map(({ f }) => f);
    expect(callers).toEqual(['src/app/brand/store.ts']);
  });
});

describe('harness rows and the migrated schema', () => {
  let rows: Record<string, string> = {};
  beforeAll(async () => {
    await resetAuthTables();
    const orgId = (await makeOrg('structure')).id;
    rows = await seedApp({ orgId, userId: (await addMember(orgId, 'owner', 'owner@example.com')).id }, 'a');
  });

  it('seedApp returns a row of every brand table', () => {
    for (const m of MODELS) expect(rows[camel(m)], m).toMatch(/^[0-9a-f-]{36}$/);
  });

  // Migration equals schema: the migrated database differs from prisma/schema only by the two tables the billing
  // removal recipe leaves behind (D-005; D-060). Anything else, a brand table above all, fails here.
  it('the migrated database matches prisma/schema', () => {
    const out = execFileSync('npx', ['prisma', 'migrate', 'diff', '--from-config-datasource', '--to-schema', 'prisma/schema'], { encoding: 'utf8', env: { ...process.env, DIRECT_URL: process.env.DATABASE_URL_SYSTEM ?? process.env.DATABASE_URL } });
    const lines = out.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('Loaded Prisma config'));
    expect(lines).toEqual(['[-] Removed tables', '- BillingAccount', '- StripeEvent', '[*] Changed the `BillingAccount` table', '[-] Removed foreign key on columns (orgId)']);
  });
});
