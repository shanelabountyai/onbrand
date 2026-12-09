# NEXT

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
