import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import pg from 'pg';

// Phase 3 exit criteria 1 to 3, against the production build: a requester submits, a flagged asset reaches the queue, a
// reviewer requests changes, the requester resubmits and a clean result is cleared; a legal failure offers the override
// only to legal, and a short reason is refused and recorded. Every page visited gets an automated accessibility scan
// (axe-core, WCAG 2.1 A and AA rules: a scan, not an audit) and a 390 px width check.
// Seeds: `seed:brand` (D-079): Brindlewood Goods, its four desk people, and nine submissions resting in every state.
const db = new pg.Pool({ connectionString: process.env.DATABASE_URL_SYSTEM ?? process.env.DATABASE_URL, max: 1 });
test.afterAll(() => db.end());

const golden = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'fixtures', 'golden', 'submission.json'), 'utf8')) as { cases: { id: string; facts: Record<string, unknown> }[] };
const facts = (id: string, edit: (f: Record<string, unknown>) => void = () => {}) => {
  const f = structuredClone(golden.cases.find((c) => c.id === id)!.facts);
  delete f.asset_id;
  delete f.today;
  edit(f);
  return JSON.stringify(f);
};
const assistOff = (f: Record<string, unknown>) => void (f.assist = { enabled: false });
const PASS = facts('FS-01', assistOff);
const WARN = facts('FS-01', (f) => {
  assistOff(f);
  (f.text_runs as { text: string }[])[1]!.text = 'Small-batch mugs, amazing for slow starts.'; // COPY-TONE warns
});
const LEGAL_FAIL = facts('FS-02'); // assist on: the fake model's fixture answers

const RUN = Date.now().toString(36);
const ORG = '/o/brindlewood/brand';
const PEOPLE = { req: 'requester@brindlewood.example.com', rev: 'reviewer@brindlewood.example.com', leg: 'legal@brindlewood.example.com', mgr: 'manager@brindlewood.example.com' };

test.beforeAll(async () => {
  execSync('npm run seed:brand:test', { stdio: 'pipe' }); // idempotent: a second run adds nothing
  await db.query('DELETE FROM "RateLimit"'); // the server sees every local run as one IP
});

const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');

/** The accessibility scan and the 390 px check, on whatever page is open. */
async function scan(page: Page) {
  await page.addScriptTag({ content: AXE });
  const violations = await page.evaluate(async () => {
    const r = await (window as unknown as { axe: { run: (c: unknown, o: unknown) => Promise<{ violations: { id: string; nodes: { target: string[] }[] }[] }> } }).axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    });
    return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  });
  expect(violations, page.url()).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth), `${page.url()} scrolls sideways at 390 px`).toBeLessThanOrEqual(390);
}

async function signIn(page: Page, email: string) {
  await page.context().clearCookies();
  await page.goto('/demo');
  await page.getByRole('button', { name: email, exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Your orgs' })).toBeVisible();
}

const notice = (page: Page) => page.getByRole('status').filter({ hasText: /Accepted|Refused/ });

async function create(page: Page, name: string, manifest: string, png?: string) {
  await page.goto(`${ORG}/new`);
  await scan(page);
  await page.getByLabel('Asset name').fill(name);
  await page.getByLabel(/Layout manifest/).fill(manifest);
  if (png) await page.getByLabel(/Asset image/).setInputFiles(join(import.meta.dirname, '..', 'fixtures', 'images', png));
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  await expect(page.getByText('Draft', { exact: true })).toBeVisible();
}

test.use({ viewport: { width: 390, height: 900 } });

test('flagged, changes requested, resubmitted, cleared; a legal failure overridden only by legal with a reason', async ({ page }) => {
  test.setTimeout(120_000);
  const warnName = `mug-banner-${RUN}`;
  const legalName = `claims-banner-${RUN}`;

  // Requester: a warning goes to the brand queue; the assist is off and the page still works.
  await signIn(page, PEOPLE.req);
  await create(page, warnName, WARN, 'fs-01.png');
  await expect(page.locator('figure svg image')).toHaveCount(1); // D-068: the PNG behind the boxes, in this session only
  await page.getByRole('button', { name: 'Submit for checks' }).click();
  await expect(page.getByText('In review', { exact: true })).toBeVisible();
  await expect(page.getByText('Routed to the brand queue.')).toBeVisible();
  await expect(page.getByText('The assist is off for this submission.').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve with warnings' })).toHaveCount(0); // a requester cannot review
  await scan(page);
  const warnUrl = page.url();
  await page.reload();
  await expect(page.locator('figure svg image')).toHaveCount(0); // the bytes were never stored (D-045, D-069)
  await expect(page.locator('figure svg rect').first()).toBeVisible();

  // Requester: a legal failure, assist on.
  await create(page, legalName, LEGAL_FAIL);
  await page.getByRole('button', { name: 'Submit for checks' }).click();
  await expect(page.getByText('Routed to the legal queue.')).toBeVisible();
  await expect(page.getByText(/fixed fixture table standing in for a model/).first()).toBeVisible(); // criterion 3
  const legalUrl = page.url();
  await page.goto(ORG);
  await expect(page.getByRole('link', { name: warnName })).toBeVisible();
  await scan(page);
  await page.goto(`${ORG}/rules`);
  await expect(page.getByRole('heading', { name: /^Current: version/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Publish version' })).toHaveCount(0);
  await scan(page);

  // Reviewer: the queue holds both, apart; changes requested on the warning.
  await signIn(page, PEOPLE.rev);
  await page.goto(`${ORG}/queue`);
  await expect(page.locator('section', { has: page.getByRole('heading', { name: /^Brand queue/ }) }).getByRole('link', { name: warnName })).toBeVisible();
  await expect(page.locator('section', { has: page.getByRole('heading', { name: /^Legal queue/ }) }).getByRole('link', { name: legalName })).toBeVisible();
  await scan(page);
  await page.goto(legalUrl);
  await expect(page.getByRole('button', { name: 'Approve by override' })).toHaveCount(0); // a legal failure: legal only
  await expect(page.getByRole('button', { name: 'Approve with warnings' })).toHaveCount(0); // a fail is never plainly approved
  await page.goto(warnUrl);
  await page.getByLabel(/Changes needed/).fill('Drop the word amazing from the body copy.');
  await page.getByRole('button', { name: 'Request changes' }).click();
  await expect(page.getByText('Changes requested', { exact: true }).first()).toBeVisible();
  await scan(page);

  // Requester: resubmits clean facts; version 2 is cleared without review.
  await signIn(page, PEOPLE.req);
  await page.goto(warnUrl);
  await page.getByLabel(/Layout manifest/).fill(PASS);
  await page.getByRole('button', { name: 'Resubmit' }).click();
  await expect(page.getByText('Cleared', { exact: true })).toBeVisible();
  await expect(page.getByText(/Version 2/)).toBeVisible();
  await expect(page.getByText('Cleared without review.')).toBeVisible();
  await expect(page.getByText(/matches the stored report hash/)).toBeVisible();

  // Legal: a short reason is refused and recorded; a written one overrides.
  await signIn(page, PEOPLE.leg);
  await page.goto(legalUrl);
  await page.getByLabel(/Why the failure is acceptable/).fill('Fine.');
  await page.getByRole('button', { name: 'Approve by override' }).click();
  await expect(notice(page)).toHaveText('Refused: reason too short');
  await expect(page.getByRole('list').filter({ hasText: 'override approved' }).getByText('Refused: reason too short')).toBeVisible();
  await page.getByLabel(/Why the failure is acceptable/).fill('Substantiation SUB-100 is on file with legal for this claim.');
  await page.getByRole('button', { name: 'Approve by override' }).click();
  await expect(page.getByText('Approved by override', { exact: true })).toBeVisible();
  await scan(page);
});

test('desk roles page: the owner sees each member with only the desk roles their workspace role allows', async ({ page }) => {
  await signIn(page, PEOPLE.mgr);
  await page.goto(`${ORG}/people`);
  await expect(page.getByRole('heading', { name: 'Desk roles' })).toBeVisible();
  const reqRow = page.getByRole('combobox', { name: `Desk role for ${PEOPLE.req}` });
  await expect(reqRow.locator('option')).toHaveText(['Requester']); // a member can only request
  await expect(page.getByRole('combobox', { name: `Desk role for ${PEOPLE.leg}` })).toHaveValue('legal');
  await scan(page);
});

test('the seeded demo: both queues, a refused event in a trail, and the manager-only publish', async ({ page }) => {
  await signIn(page, PEOPLE.rev);
  await page.goto(`${ORG}/queue`);
  await expect(page.locator('section', { has: page.getByRole('heading', { name: /^Brand queue/ }) }).getByRole('link', { name: 'Candle banner', exact: true })).toBeVisible();
  await expect(page.locator('section', { has: page.getByRole('heading', { name: /^Legal queue/ }) }).getByRole('link', { name: 'Kettle claims banner, v2' })).toBeVisible();
  await page.goto(ORG);
  await page.getByRole('link', { name: 'Kettle claims banner, v1' }).click();
  await expect(page.getByText('Approved by override', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('list').filter({ hasText: 'override approved' }).getByText('Refused: reason too short')).toBeVisible();
  await expect(page.getByText(/matches the stored report hash/).first()).toBeVisible();
  await scan(page);

  await signIn(page, PEOPLE.mgr);
  await page.goto(`${ORG}/rules`);
  await expect(page.getByRole('button', { name: 'Publish version' })).toBeVisible();
  await scan(page);
});

// Five-lens review 2026-12-15 (D-095, D-096, D-097): a refused form keeps what was typed, the example manifest reaches a
// verdict without the repository open, and a non-manager's deep link to desk roles gets a sentence, not the error page.
test('a refused manifest keeps the typed text; the example manifest saves a draft; desk roles answers a non-manager', async ({ page }) => {
  await signIn(page, PEOPLE.req);
  await page.goto(`${ORG}/new`);
  const name = `typo-${RUN}`;
  const typo = PASS.slice(0, -1); // one character short: not valid JSON
  await page.getByLabel('Asset name').fill(name);
  await page.getByLabel(/Layout manifest/).fill(typo);
  await page.getByRole('button', { name: 'Save draft' }).click();
  const alert = page.getByRole('form', { name: 'New submission' }).getByRole('alert');
  await expect(alert).toHaveText('The layout manifest is not valid JSON.');
  await expect(alert).toBeFocused();
  await expect(page.getByLabel('Asset name')).toHaveValue(name);
  await expect(page.getByLabel(/Layout manifest/)).toHaveValue(typo);
  await scan(page);
  await page.getByRole('button', { name: 'Use the example manifest' }).click();
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Submit for checks' }).click();
  await expect(page.getByText('Cleared without review.')).toBeVisible();

  const res = await page.goto(`${ORG}/people`);
  expect(res?.status()).toBe(200);
  await expect(page.getByText(/Desk roles are set by people who manage/)).toBeVisible();
  await scan(page);
});
