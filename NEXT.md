# NEXT

## ▶ 2026-12-15 (scheduled cloud run, nobody watching): **five-lens review of `main` at `0475741`, and fixes** on branch `review/five-lens-2026-12-15`, one draft PR

onbrand stays closed and **not deployed**. This is a review run on synthetic data. Report: `docs/reviews/five-lens-2026-12-15.md`. Decisions:
D-086 to D-102 (D-085 came from PR #9, since merged into `main` and merged into this branch on 2026-12-18; D-101 and D-102 are follow-ups).

**2026-12-24 follow-up (D-102):** the pre-merge review found two regressions this PR introduced, and both are now fixed with tests. Stored rule-set versions are read leniently, so an older inconsistent version no longer breaks the queue. The legal-rules freeze now compares with the shipped config, so an org can restore the right list. `npm test` on the branch: 570 passed, 1 failed (the schema-engine test that cannot run here), 24 skipped.

**This PR adds a migration** (`20261215000000_brand_no_truncate`), so the nightly loop must not merge it.

### Verdict and counts

`main` is sound for a closed portfolio piece, with two broken records. The append-only log could be emptied by TRUNCATE,
and a published rule set could drop the legal-override rule. A third defect: a check across UTC midnight showed a false
hash mismatch.

After merging duplicates: **4 MUST-FIX, 15 SHOULD-FIX, 12 NICE**.

| Fixed | Items |
|---|---|
| 3 MUST-FIX | TRUNCATE guard (D-086); legal rules frozen across versions (D-087); one clock read per check (D-088) |
| 15 SHOULD-FIX, 2 of them in part | queue keeps unverifiable items (D-089); malformed id is `notFound()` (D-090); own channel keys only (D-091); colour px within its box (D-092, in part); real dates (D-093); consistent rule sets (D-094); forms keep input after a refusal and state reason minimums (D-095); example manifest (D-096); desk roles page for non-managers (D-097); seed never takes over a real account (D-098); five doc fixes; the Ledger wording (corrected below, in part) |

Left for you (options in the report, D-100):

- the real typeface name in golden TF-02 (the fourth MUST-FIX);
- refusing duplicate colour entries (one generated oracle case has one);
- desk role after leaving;
- clear space at 0;
- composite org foreign keys and an index;
- the Ledger's sharing;
- dark scheme, overlay legibility, unbounded reads, template issues, Prisma CLI advisories.

### Corrections to the records below (history left as written)

- **2026-12-12 entry, "shipped":** read it as "closed, not deployed".
- **"The Ledger posts stay private":** the Ledger artifact read as shared by link on 2026-12-15, and `docs/RELEASE_NOTES.md` links it. The brief read as private.

### Gate output, as printed

Sandbox only, nothing committed:

- **Prisma client:** `npm ci` exits 1 because `binaries.prisma.sh` returns HTTP 403. `node_modules` is installed. The client was generated with `PRISMA_SCHEMA_ENGINE_BINARY` pointed at a stub.
- **Database:** Postgres 16 (not 17). Migrations were applied in order with `psql -1`, plus a `_prisma_migrations` stand-in table.
- **Env:** a local `.env.test` with the CI values.

| Command | `main` (`0475741`) | Branch |
|---|---|---|
| `npm ci` | exit 1 (`prisma generate`, 403) | same |
| `npm run lint` | exit 0, 1 warning (`org-hooks.ts`) | exit 0, same 1 warning |
| `npm run typecheck` | exit 0 | exit 0 |
| `npm run brand:lint` | `0 problems (14 files under src/lib/brand/)` | same |
| `npm run brand:eval` | `77 cases, 77 match, 0 differ` | same |
| `npm run fixtures:check` | `0 problems (9 golden files match MANIFEST.json, fixtures/ committed)` | same |
| `npm run test:brand` | 7 files, 128 passed | 8 files, **136 passed** |
| `python3 -I -m unittest discover tools` | 8 tests, OK | same |
| `npm test` | 54 files: 552 passed, 1 failed, 24 skipped | 56 files: **567 passed**, 1 failed, 24 skipped |
| `npm run build` | exit 1 (no env file: `Invalid environment`) | not re-run |
| `npm run build:test` | exit 0 | exit 0 |
| `npm run foundation:drift` | `clean against v1.7.0 (modules removed: billing)` | same |
| `npx dotenv -e .env.test -- npx playwright test` | not run on `main` | **17 passed** (16 before + 1 new) |

- **The one `npm test` failure** is `tests/brand-db/structure.test.ts > the migrated database matches prisma/schema`. It runs `prisma migrate diff`, which needs the schema engine (403), so it fails the same way on `main`. CI is its gate.
- **The first branch e2e run** had 1 failure: the new form announced a lifecycle refusal as an alert where the existing test reads a status. The form was changed, not the test.
- **Not run here:** `foundation:check-modules`, and the RLS enforce leg (CI runs it only with `RLS_ENFORCE=1`).

### Open

- You: review the draft PR and merge it by hand (it touches a migration).
- You: decide items A to F in the report (`docs/reviews/five-lens-2026-12-15.md`, "Decisions for Shane"). Each has a recommendation.
- You: whether the Ledger artifact stays shared by link (decision F).

---

## ▶ 2026-12-12 (local, Shane present): **onbrand is closed**; closeout PR #7 merged (`5172449`)

- Build log row added: onbrand, rank 31, shipped, with repo, PRD, write-up (`CLOSEOUT.md`), demo and brief links
  (https://claude.ai/artifact/28KeGV3xfBwcBuoMEQjFMj, version 62).
- `AGENTS.md` committed: `next dev` writes it, so committing it keeps the tree clean.
- Nothing open. The brief and the Ledger posts stay private until you share them.

---

## ▶ 2026-12-11 (local, Shane present): **closure done** on branch `closeout`; onbrand is closed

All four closure items exist; URLs and the re-run gate are in `docs/RELEASE_NOTES.md`.

- **Exec brief:** *onbrand in Brief*, https://claude.ai/artifact/L4u1YNbTRGwGXSKChPFHrJ, matching *intake-sla in Brief*.
  Screenshots taken from a production build on `seed:brand:test` data.
- **LinkedIn drafts:** Ledger posts 199 (AI) and 200 (MarTech), queued last after a Scale post. Shane picked angles A + B.
- **Cost review:** D-084, 0 billable resources (no Vercel project, no Neon project, no model or mail key, CI on
  push/PR only).
- **Demo script:** `docs/DEMO.md` (Phase 4). No live verification: not deployed.
- **Gate (re-run):** `test:brand` 128 passed; `brand:eval` 77/77; `brand:lint` and `fixtures:check` 0 problems.

### Open

- You: the brief and the Ledger posts are private until you share them; the brief links the public repo only.
- You: review and merge the `closeout` pull request (docs only, no migration).
- You: optional, add onbrand's row to the build log artifact (https://claude.ai/artifact/28KeGV3xfBwcBuoMEQjFMj).

---

## ▶ 2026-12-11 (local, Shane present): PR #6 merged into `main` (`0420bfe`); closure items listed (now done, above)


Shane approved the merge in session (CI green, run 48792446772; no migration), which also accepts D-082 and D-083 as they
stand. All four phases are built. Closure items, none started:

1. Exec brief, `onbrand in Brief`, via the `exec-brief` skill; match the sibling briefs; scope honesty near the top.
2. LinkedIn drafts into the Lab Intelligence Ledger, tagged to onbrand and a pillar; mine `CLOSEOUT.md` and the "found
   by the gate" notes in this file first.
3. Cost review: list what can bill (expected: nothing; not deployed, no cron, no model key, no Neon project) and record
   keep / slow / off in `DECISIONS.md`.
4. `docs/DEMO.md` exists (Phase 4). Record every artifact URL in `docs/RELEASE_NOTES.md` or here.

---

## ▶ 2026-12-11 (local, Shane present): Phase 4 built on `phase-4`, draft PR into `main`. Demo seed, e2e, docs. **Not deployed.**

A portfolio piece on synthetic data, not live. No migration in this phase.

### Built (Phase 4)

- `npm run seed:brand` / `seed:brand:test` (`scripts/brand/seed.ts`): Brindlewood Goods at `/o/brindlewood`, four people on
  `brindlewood.example.com` (manager, requester, reviewer, legal), nine submissions through the store with the clock
  pinned to 2026-12-08. Seven resting states; `submitted` only in trails (D-082). Shape and the `cross-org.ts` entry: D-083.
- `tests/brand-db/seed.test.ts`: a second run adds no row to any table, every resting state and both queues, every report
  hash recomputes, a cloud URL is refused.
- `e2e/brand.spec.ts` seeds with `seed:brand:test`; the SQL desk seats in Acme are gone (D-077 replaced). A third test walks
  the seeded demo path.
- `docs/DEMO.md` (every command run once against the dev database), README rewritten (scope block unchanged),
  `docs/onbrand/CLOSEOUT.md`.

### Gate output, local, as printed

| Command | Result |
|---|---|
| `npm run test:brand` | 7 files, **128 passed** |
| `npm run brand:eval` | `77 cases, 77 match, 0 differ` |
| `npm run brand:lint` | `0 problems (14 files under src/lib/brand/)` |
| `npm run fixtures:check` | `0 problems (9 golden files match MANIFEST.json, fixtures/ committed)` |
| `python3 -I -m unittest discover tools` | 8 tests, OK |
| `npm run foundation:drift` | first exit 1 (`M src/core/db/cross-org.ts`); after marking the clone entry `// app`: `clean against v1.7.0 (modules removed: billing)` |
| `npm run typecheck` | first exit 2 (`seed.ts: 's.state' is possibly 'null'`, also failed the e2e build); then exit 0 |
| `npm run lint` | 0 errors, 1 warning (`org-hooks.ts`, as before) |
| `npm test` (RLS off) | 54 files, **553 passed, 24 skipped** (577) |
| `npm run test:e2e -- e2e/brand.spec.ts` | first run 2 passed, 1 failed (a test locator matched two badges); after `.first()`: **3 passed** |
| `npm run seed:brand` (dev DB), twice | `9 new submissions, 9 in all`, then `0 new submissions, 9 in all` |

Not run here: the full e2e sweep and the RLS enforce leg. CI decides.

### CI result

PR #6 (run 48792446772): `ci (off)` **pass** (3m12s), `modules-removed` **pass** (1m1s).

### Open

- You: review D-082 and D-083 (defaults) and merge the PR when CI is green.
- You: closure items, not started: the exec brief (`onbrand in Brief`), LinkedIn drafts into the Ledger, the cost review
  (likely nothing to bill: not deployed, no cron, no model key). `/clear`, then `go` picks them up.

---

## ▶ 2026-12-09 (local, Shane present): PR #5 merged into `main` (`83f53f1`); next is **Phase 4** on branch `phase-4`

Shane approved the merge in session (CI green: `ci (off)` and `modules-removed`, run 48203808214; no migration).
Phase 4's three decisions are settled as the defaults: D-079 (new invented org), D-080 (today = 2026-12-08),
D-081 (`/demo` sign-in). Phase 4 builds on **Sonnet** (Shane's pick). Start at `docs/onbrand/PHASE-4-PLAN.md` step 4.1;
its preconditions are local Postgres migrated (`npm run db:migrate:test`) and Playwright browsers installed.

---


## ▶ 2026-12-08 (local, Shane present): Phase 3 built on `phase-3`, draft PR into `main`. UI and review queue. **Not deployed.**

A portfolio piece on synthetic data, not live. No migration in this phase. Phase 4 is planned in
`docs/onbrand/PHASE-4-PLAN.md`; it waits for this merge and for Shane on its three decisions.

### Built (Phase 3)

- `src/app/brand/reasons.ts`: one reason template per engine code (41), words for every state and result code.
  `tests/brand/reasons.test.ts` reads the code set from the engine sources, so a new code without wording fails.
- Store reads: `readQueue` (in review, oldest check first, ties by id, brand and legal apart, D-070), `ruleSetHistory`,
  `myDesk`, `deskRoster`, and each viewer's `allowed` next actions (replayed, D-073). Still nothing derived is stored.
- Six pages under `src/app/o/[org]/brand/`: list, new, detail (verdict, evidence overlay SVG, results with reasons,
  only the allowed actions, the full trail with refused events), queue, rules (publish by upload, D-071), people.
  "Brand desk" link in the org nav (D-078).
- Uploads: the server hashes the PNG and discards it (D-069, D-074); the PNG shows behind the boxes only in the tab that
  uploaded it (D-068). Assist results are labelled as a fixed fixture table standing in for a model.
- `e2e/brand.spec.ts`: the exit journey plus the desk-roles page, axe-core WCAG 2.1 A/AA scan and a 390 px no-sideways-
  scroll check on every page visited. axe-core 4.13.0 pinned as a devDependency (D-072, Shane's pick).

### Gate output, local, as printed

| Command | Result |
|---|---|
| `npm run test:brand` | 7 files, **128 passed** |
| `npm run brand:eval` | `77 cases, 77 match, 0 differ` |
| `npm run brand:lint` | `0 problems (14 files under src/lib/brand/)` |
| `npm run fixtures:check` | `0 problems (9 golden files match MANIFEST.json, fixtures/ committed)` |
| `npm run foundation:drift` | `clean against v1.7.0 (modules removed: billing)` |
| `npm run foundation:check-modules` | validate, generate, typecheck, unit tests, build and drift all pass |
| `npm run lint` | 0 errors, 1 warning (`org-hooks.ts`, as before) |
| `npm run typecheck` | exit 0 |
| `npm test` (RLS off) | 53 files, **549 passed, 24 skipped** (573) |
| `npm run build` | `Compiled successfully` |
| `npm run test:e2e` | **15 passed** (13 template + 2 brand), twice in a row |

Found by the gate and fixed: two pages failed the template's guard-first invariant (the detail page awaited `params`
before `requireOrg`; the brand layout lacked its `// public:` marker); the axe scan flagged the rules page's scrollable
`<pre>` as not keyboard-focusable; the full sweep showed `demo.spec.ts` and `brand.spec.ts` racing on the demo seed
(D-077). The RLS enforce leg was not rerun this session.

### What the tests do and do not show

They show the journey in exit criterion 1 works in a production build, that the scan reports no WCAG 2.1 A/AA violation
on the pages visited, and that those pages do not scroll sideways at 390 px. A scan is not an audit. They say nothing
about whether the rules fit a real brand (PRD section 13).

### CI result

PR #5 (run 48203808214): `ci (off)` **pass** (4m0s), `modules-removed` **pass** (1m19s).

### Open

- You: review D-073 to D-078 (defaults) and merge the PR when CI is green.
- You: pick Phase 4's three decisions (`PHASE-4-PLAN.md`), or let the defaults stand.

---

## ▶ 2026-12-08 (local, Shane present): PRs #1 to #4 merged into `main`; next is **Phase 3** (`docs/onbrand/PHASE-3-PLAN.md`)

Shane approved the merges in this session (covering D-007 for #4's two migrations). Each merge used a merge commit, in
order #1, #2, #3, #4, with each PR retargeted to `main` first. CI was green on all four (`ci (off)` and `modules-removed`;
#4 at run 48199042001). `main` is at `481bef1`. Phase 3 (UI and review queue) starts from `main` on branch `phase-3`, on
Sonnet (Shane's pick). D-068 to D-071 settle its plan decisions.

---

## ▶ 2026-12-08 (local session, Shane present): Phase 2 built on `phase-2`, draft PR into `decisions-chat-2026-12-08`. Schema and persistence, no UI. **Not deployed.**

A portfolio piece on synthetic data, not live. **The pull request carries two Prisma migrations: Shane merges it (D-007).**
Before merging, check **D-059** (it changes the planned schema): a resubmission's facts ride on its `resubmitted` event,
and the rule-set version that judged a check is pinned on its `check_recorded` event, not on `Submission`.

### Phase 1 gate, run locally before starting (as printed)

`test:brand` 6 files, 123 passed; `brand:eval` `77 cases, 77 match, 0 differ`; `brand:lint` `0 problems (14 files under
src/lib/brand/)`; `fixtures:check` `0 problems (9 golden files match MANIFEST.json, fixtures/ committed)`; typecheck exit 0;
`npm test` 49 files, 508 passed, 20 skipped; build `Compiled successfully`; lint 0 errors, 1 warning (`org-hooks.ts`).
`foundation:drift` first exited 1 (`fatal: bad revision 'v1.7.0'`: the tag was not in this checkout); after
`git fetch --no-tags https://github.com/shanelabountyai/saas-foundation tag v1.7.0` (read-only, D-010) it printed
`clean against v1.7.0 (modules removed: billing)`.

### Built (Phase 2)

- `prisma/schema/brand.prisma`: `RuleSetVersion`, `BrandProfile`, `Submission`, `SubmissionEvent`; four `// app`
  back-relation lines in `core.prisma` (drift clean). Migration `20261208000000_brand_init` (tables, CHECKs for the
  closed sets, the `brand_append_only` trigger on three tables, D-061) and `20261208000001_rls_policies_brand`
  (generated by `npm run rls:policies`, 22 tables).
- `src/app/brand/store.ts`: the one event writer. Appends with `now()` from the clock, decides each code by replaying the
  whole log through `replay`, runs the checks after an accepted `submitted`/`resubmitted` and stores only the report's
  SHA-256; reads replay state and recompute every report under its pinned rule-set version, facts and day.
- `src/app/o/[org]/brand/actions.ts`: 9 actions by `orgAction` (7 lifecycle events, desk role, publish a rule set),
  ids by `ref()`. Export hooks for the 4 tables; harness rows in `tests/fixtures/app.ts`.
- `tests/brand-db/` (3 files, 32 tests): structure (no derived column, orgId/RLS/export/harness per table, one event
  writer, `castEvents` kept out of `src/`, migration equals schema), the 8 golden lifecycle cases through the store, and
  the store against the database.
- `test:brand` is now `vitest run tests/brand/`: without the slash it also ran `tests/brand-db/` and failed for want of a
  database (found by this session's gate).

### Gate output, local, as printed (head of `phase-2` before the docs commit)

| Command | Result |
|---|---|
| `npm run test:brand` | first run exit 1 (`Invalid environment: DATABASE_URL, AUTH_SECRET, APP_URL` from the 3 `tests/brand-db/` files); after the slash fix: 6 files, **123 passed** |
| `npm run brand:eval` | `77 cases, 77 match, 0 differ` |
| `npm run brand:lint` | `0 problems (14 files under src/lib/brand/)` |
| `npm run fixtures:check` | `0 problems (9 golden files match MANIFEST.json, fixtures/ committed)` |
| `npm run foundation:drift` | `clean against v1.7.0 (modules removed: billing)` |
| `npm run foundation:check-modules` | `modules removed (billing, notifications, sso, apikeys): validate, generate, typecheck, unit tests, build and drift all pass` |
| `npx prisma validate`, `db:status:test` | valid; `Database schema is up to date!` |
| `npm run lint` | 0 errors, 1 warning (`org-hooks.ts`, as before) |
| `npm run typecheck` | exit 0 |
| `npm test` (RLS off) | 52 files, **540 passed, 24 skipped** (564) |
| `npm run build` | `Compiled successfully` |
| RLS enforce leg, local (`RLS_MODE=enforce`, `DATABASE_URL` = the app role): `vitest run tests/brand-db tests/invariants` | 28 files: 247 passed, 1 skipped, **1 failed**: template-owned `inv-40-41-apikeys` "the 121st read in a minute is 429" got 200. Rerun alone twice in enforce mode: 32 passed, 32 passed. Read as a minute-window timing flake in a template test (not edited). CI's matrix runs only `rls: off`, so this local run is the only enforce-leg run |
| `npm run test:e2e` | **not run** this session (Phase 2 adds no page); CI runs it |

### CI result

PR #4 at `540179a` (run 48156066800), read with `gh pr checks 4 --watch`: `ci (off)` **pass** (4m32s), `modules-removed`
**pass** (1m10s). The matrix has only `rls: off`; the enforce leg ran only locally (table above). This NEXT.md commit
triggers one more docs-only run that this file does not record.

The INV-01..04/22 harness discovered the 9 new actions. Its first run found `resubmitSubmission` answering an org-B id
with a hash-format error before `notFound()` (INV-02); fixed in the store (D-066). The 8 golden lifecycle cases matched
through the store on the first run.

### What the tests do and do not show

They show the store reproduces the PRD's lifecycle cases, that the database refuses edits to events, submissions and
rule sets, that ids outside a person's view get `notFound()`, and that a report recomputes to its stored hash after a new
rule set is published. They say nothing about whether the rules fit a real brand (PRD section 13). There is no UI yet.

### Decided (defaults awaiting Shane; `DECISIONS.md` D-059 to D-067)

Resubmitted facts on the event and the rule set pinned per check (D-059); migration-equals-schema as a test allowing the
two billing tables (D-060); three immutable tables (D-061); config as an org's first rule set (D-062); which desk role an
event carries and the template floor (D-063); `asset_id` and a UTC `today` filled by the store (D-064); reason minimums
fixed across versions (D-065); input errors refused before any write (D-066); `castEvents` for the golden cases (D-067).

### You:

- **You:** read D-059 to D-067, then review and merge the Phase 2 PR (migrations). Its base is
  `decisions-chat-2026-12-08` (PR #3), stacked on `phase-1` (PR #2) and `kickoff` (PR #1); merge those first.
- Done 2026-12-08: the four PHASE-3-PLAN decisions are settled, all option (a), recorded as D-068 to D-071 (`f1fdfd5`). The onbrand row for port 9300 is now in the `~/.claude/CLAUDE.md` port table.
- **You:** CI runs only the `rls: off` leg unless the repo variable `RLS_ENFORCE` is `1` (`.github/workflows/ci.yml` line 17); set it if you want the enforce leg on every PR. If `inv-40-41-apikeys` flakes again in an enforce run, it is a template test: report it to saas-foundation rather than editing it here.

---


## ▶ 2026-12-08 (cloud, scheduled, unattended): Phase 1 built on `phase-1`, draft PR #2 into `kickoff`. Pure checks and 77 golden cases. **Not deployed.**

A portfolio piece on synthetic data, not live. Next: **Phase 2** (`docs/onbrand/PHASE-2-PLAN.md`) in a local session once
you have reviewed this; it touches migrations, so you merge it (D-007). Phase 1 touched no schema, route or UI.

### Built (Phase 1)

- `config/brand/` (6 files, illustrative) and `fixtures/golden/` (77 cases transcribed from PRD section 10, hashed in
  `MANIFEST.json`), committed **before** any engine code.
- `src/lib/brand/` (14 files, pure, `zod` is the only import): integer helpers, canonical JSON, config validation,
  whole-token text matching, 4 logo rules, colour (`histogramFromPixels`, `COLOR-PALETTE`), 2 type rules, 4 copy rules,
  the fake assist with template fallback, the verdict, `checkSubmission`, the lifecycle `replay`.
- `scripts/brand/` (`brand:eval`, `brand:lint`, `fixtures:check`), 6 vitest files, `tools/` (Python stdlib oracle,
  seeded generator, image generator, 8 oracle tests), `fixtures/generated/` (2,000 cases and answers),
  `fixtures/images/` (4 synthetic PNGs rendered from golden grids), CI steps added (none removed or reordered).

### Gate output, local (cloud session), as printed

| Command | Result |
|---|---|
| `npm run brand:eval` | `77 cases, 77 match, 0 differ` |
| `npm run brand:lint` | `brand:lint: 0 problems (14 files under src/lib/brand/)` |
| `npm run fixtures:check` | `fixtures:check: 0 problems (9 golden files match MANIFEST.json, fixtures/ committed)` |
| `npm run test:brand` | `Test Files 6 passed (6)`, `Tests 123 passed (123)` (needs no database). Printed counts: `golden cases in fixtures/golden: 77`; `oracle agreement: seed 20261208, 2000 cases, 2000 agree, 0 differ`; monotone, clear-space-monotone and non-overlap properties, 500 each, seed 20261208 |
| `python3 -I -m unittest discover tools` | `Ran 8 tests ... OK` |
| `npm run foundation:drift` | `clean against v1.7.0 (modules removed: billing)` |
| `npm run lint` | 0 errors, 1 warning (`src/app/org-hooks.ts`, from the billing-removal recipe, as on `kickoff`) |
| `tsc` on my files | 0 errors in `src/lib/brand`, `scripts/brand`, `tests/brand`. `npm run typecheck` as a whole still prints 177 errors, all from the missing generated Prisma client (D-009) |
| `npm ci`, `npm test` (template), `npm run build`, `npm run foundation:check-modules` | **could not run here**, same causes as on `kickoff` (Prisma engine 403, `rsync` missing); CI decides |

### CI result

CI on `7cb4a0e` (the head of `phase-1` when PR #2 opened, run 48112129384), read with `gh api` (check runs and job steps):
`ci (off)` **success**, `modules-removed` **success**. In `ci (off)` every step succeeded, including the added ones:
`npm run brand:lint`, `npm run fixtures:check`, `npm run brand:eval`, `npm run test:brand`, the oracle's Python unit
tests and the regenerate-and-compare of the oracle answers; then `npx vitest run` (the whole suite) and Playwright.
`kickoff` at `b242dbf`: both jobs **success**. The log text was not read, only conclusions; the `brand:eval` count is
the one printed locally. This commit (NEXT.md only) triggers one more docs-only run that this file does not record.

### What the checks do and do not show

- 77 golden cases match the engines. The PRD derived them; this is the first run of the engines against them, and all 77
  matched on the first run. A deliberate one-value fixture edit was shown to produce `DIFF` and then reverted.
- The Python oracle agrees on 2,000 generated cases (seed 20261208). **On its first comparison it differed on 4**, from an
  oracle reporting error for a gap of exactly 0, not an engine defect (D-033). Both implementations are by the same
  author from the same PRD, so this is two readings of one text.
- Nothing here measures whether the rules are right for a real brand, or how well a real model would judge an asset
  (there is no model). See PRD section 13.

### Decided (all defaults awaiting Shane; `DECISIONS.md` D-031 to D-036)

`worst` is null except for clear space (D-031); four lifecycle details the PRD left open (D-032); the oracle discrepancy
and its cause (D-033); what `fixtures:check` covers (D-034); commit order (D-035); the case count (D-036).

### Decisions for Shane

The twelve in PRD section 14 stand, plus five Phase 1 choices (D-030) and four Phase 2 choices in `PHASE-2-PLAN.md`.

### You:

- **You:** review PRD section 10 against `fixtures/golden/` once; the engines agreeing with the fixtures shows they were transcribed consistently, not that the PRD's derivations are right.
- **You:** review the pull request (`phase-1` into `kickoff`) after the kickoff pull request; accept or change the defaults in D-014 to D-025 and D-030.
- **You:** add port **9300** to the port table in `~/.claude/CLAUDE.md` and onbrand's row to the template's `CLONES.md` (text in the kickoff section below).
- **You:** start Phase 2 locally (it needs `npm ci`, Postgres and the Prisma engine); merge it yourself, it carries migrations.

---

## ▶ 2026-12-08 (cloud, scheduled, unattended): kickoff. PRD, kickoff kit, Phase 0 clone and the Phase 1 plan written on `kickoff`. **Not deployed.**

A portfolio piece on synthetic data, not live. Shane chose the project in chat on 2026-12-07 at about 12:40 PM CT
(recorded in `docs/onbrand/DECISIONS.md`). The run could not ask questions, so every judgment call is a numbered row,
D-001 to D-030, and a default awaiting Shane.

### Built

- Phase 0: the v1.7.0 tree copy (`af4dc99`), `new-project onbrand 9300`, `billing` removed by the template's recipe
  (17 files), `foundation:drift` clean (D-005).
- `docs/onbrand/PRD.md`: personas, the lifecycle state machine with a seven-code result precedence, the rule set as data,
  every deterministic check defined exactly, the fake assist and its fallback, queue, audit trail, role mapping, 77 worked
  examples (golden cases), acceptance criteria, non-goals, "Not verified", and 12 numbered Decisions for Shane.
- `CLAUDE.md`, `README.md` (with the scope-honesty block), `docs/onbrand/DECISIONS.md`, `IMPLEMENTATION_PLAN.md`,
  `PHASE-1-PLAN.md`.

### Gate output, local (cloud session), as printed

| Command | Result |
|---|---|
| `npm ci` | **exit 1**: postinstall `prisma generate` failed: `Failed to fetch sha256 checksum at https://binaries.prisma.sh/all_commits/d1b3f377ca83.../schema-engine.sha256 - 403 Forbidden (agent proxy: no rule or network setting allows this host)`. `node_modules/` installed (400 entries). No workaround tried (D-009) |
| `npm run lint` | exit 0: 0 errors, 1 warning (`src/app/org-hooks.ts` 8:39, `orgId` unused; an effect of the billing removal in a template-recipe file) |
| `npm run typecheck` | **exit 2**: 177 errors, e.g. `scripts/seed-demo.ts(7,27): Cannot find module '@/generated/prisma/enums'`. The generated client is missing because of the `npm ci` failure |
| `npm test` | **exit 1**: 39 test files failed to load (`Cannot find package '@/generated/prisma/client' imported from src/core/db/index.ts`), 4 files passed, 95 tests passed |
| `npm run build` | **exit 1**: `Module not found: Can't resolve '@/generated/prisma/client'` |
| `npm run foundation:drift` | exit 0: `clean against v1.7.0 (modules removed: billing)` (local tag `493840685c35` fetched read-only, D-010) |
| `npm run foundation:check-modules` | **exit 1**: `spawnSync rsync ENOENT` (the session has no `rsync`) |

CI decides the rest; its result is in the section below once the run finishes.

### CI result

CI on `b0eb63c` (the head of `kickoff`, run 48109451920), read with `gh api .../commits/<sha>/check-runs`:
`ci (off)` **success**; `modules-removed` **success** (that job runs `foundation:check-modules`, which includes drift
against the scratch base). So the commands that failed in the cloud session (typecheck, `npm test`, build,
`check-modules`) passed in CI, where `npm ci` can download the Prisma engine. `ci (off)` includes lint, typecheck,
migrate, vitest and Playwright against a production build; the log was not read line by line, only the conclusions.

### Decided (all defaults awaiting Shane; see `DECISIONS.md`)

D-001 stack, D-002 port 9300 (not verified against his port table), D-005 `billing` removed and the other modules kept,
D-007 draft stacked PRs and nothing merged by this run, D-011 the model-fit check could not wait for a pick,
D-014 to D-025 the PRD's twelve product defaults, D-026 a `na` status, D-027 the assist can never fail an asset,
D-028 the event result codes, D-030 the Phase 1 plan defaults.

### Not run, or not read

- `npm ci`'s postinstall, and so typecheck, `npm test` (39 files), `build`: the Prisma engine download is refused here.
- `foundation:check-modules`: no `rsync`.
- Not read in full: the template's `FOUNDATION_SPEC.md` (headings and `permissions.ts` only) and intake-sla's `PRD.md`.
  **uptake** was not attached to this run (HTTP 403 from `gh api`), so nothing was taken from it (D-013).
- The PRD's worked examples were recomputed by two throwaway scripts that are not committed. The lifecycle cases and the
  verdict counts were checked by reading.

### Decisions for Shane

Twelve, with options and a default each, in `docs/onbrand/PRD.md` section 14 and as D-014 to D-025. The ones most likely
to change the build: **2** (the colour metric, squared RGB distance), **3** (layout supplied as data rather than detected),
**7** (English ASCII token matching) and **1** (roles). Plus the five Phase 1 choices in `PHASE-1-PLAN.md`.

### You:

- **You:** review `docs/onbrand/PRD.md` section 10 (the 77 worked examples) before Phase 1's fixtures are trusted. D-011 recommends a stronger model for that review, because a wrong expected value freezes into a fixture.
- **You:** accept or change the twelve defaults in PRD section 14 and the five in `PHASE-1-PLAN.md`; record a change as a new `DECISIONS.md` row.
- **You:** add port **9300** to the port table in `~/.claude/CLAUDE.md` (onbrand -> 9300); D-002 could not check it.
- **You:** add onbrand's row to the template's `CLONES.md` (this run could not write the template): `| onbrand | [shanelabountyai/onbrand](https://github.com/shanelabountyai/onbrand) (public) | v1.7.0 | 2026-12-08 (Phase 0: clone of v1.7.0, \`billing\` removed); brand compliance checker (pure integer checks, fake vision/language assist, human review queue, audit trail); port 9300; not deployed, synthetic only; \`tools/\`, \`fixtures/\`, \`config/brand/\` are clone-owned |`
- **You:** decide whether to rename "Brindlewood Goods" (D-025); no trademark search was run on it.
- **You:** if `npm ci` should work in the cloud, allow `binaries.prisma.sh` for scheduled runs; otherwise CI stays the only full gate.
