# NEXT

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
