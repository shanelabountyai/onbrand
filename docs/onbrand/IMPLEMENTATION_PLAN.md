# onbrand: implementation plan

Implements `PRD.md`. `DECISIONS.md` outranks both. One phase per session; each stops at its gate, writes the next
phase's plan, and waits for review. No phase starts while the previous phase's exit criteria fail.

Sizes are in sessions and are a guess, not a measurement.

| Phase | Scope | Branch | Guess |
|---|---|---|---|
| 0 | Clone setup | `kickoff` | done in the kickoff run |
| 1 | Pure checks and golden fixtures | `phase-1` | 1 |
| 2 | Schema and persistence | `phase-2` | 1 to 2 |
| 3 | UI and review queue | `phase-3` | 2 |
| 4 | Demo seed, e2e and closeout | `phase-4` | 1 |

## Phase 0: clone setup

**Scope.** Copy the saas-foundation v1.7.0 tree (no shared history, D-003). `npm run new-project -- onbrand 9300`.
Remove `billing` by the template's recipe (D-005). Keep CI as the template ships it. Kickoff kit and scope-honesty block in place.

**Exit criteria.**

1. CI on the pull request is green: job `ci (off)` (lint, typecheck, migrate, vitest, Playwright against a production
   build) and job `modules-removed` (`foundation:check-modules`, which includes drift against the scratch base).
2. `npm run foundation:drift` prints clean against v1.7.0 with `billing` removed.
3. `git ls-files | grep -iE "\.env|secret|credential|\.pem$|\.key$"` lists only `.env.example` and template source
   files whose names contain those words.
4. No template-owned path differs from the tag except by the removal recipe.

## Phase 1: pure checks and fixtures

**Scope.** Everything under `src/lib/brand/`: config loading and validation, text tokenising and matching, histogram from
pixels, every rule in PRD section 5, the fake assist and fallback, the verdict, the lifecycle replay. Illustrative
configuration under `config/brand/`. Golden fixtures transcribed from PRD section 10 before any engine code. A Python
stdlib oracle for the arithmetic rules and a seeded generator. Generated image fixtures. No database, no route, no schema, no UI.

Detail: `PHASE-1-PLAN.md`.

**Exit criteria.**

1. `npm run brand:eval` reproduces every golden case exactly and prints the count.
2. `npm run brand:lint` is clean.
3. `npm run fixtures:check` is clean.
4. The oracle agrees with the engines on every generated case; the count and the seed are printed.
5. The shuffle test passes: configuration documents with their keys reordered give byte-identical output.
6. The template's gate is unchanged and green in CI: lint, typecheck, test, build, drift, check-modules.
7. `PHASE-2-PLAN.md` is written. Stop.

## Phase 2: schema and persistence

**Scope.** `prisma/schema/brand.prisma`: `Submission`, `SubmissionEvent` (append-only, trigger), `BrandProfile` (desk
profile per member), `RuleSetVersion` (versioned configuration documents), `AssetRef` (hash and size, not bytes).
Back-relations in `core.prisma` on lines ending `// app`. RLS policies, export hooks, harness rows. A store that appends
events with "now" from `src/core/clock.ts` and reads state and verdict by replaying through the Phase 1 engines. Server
actions built by `orgAction` for every event. The role checks of PRD section 9. No UI beyond what tests need.

**Exit criteria.**

1. Structure tests: no model has a verdict, status or due column; state changes only through the one lifecycle function;
   every org-owned table has `orgId`, an RLS policy, an export entry and a harness row.
2. `SubmissionEvent` refuses UPDATE and DELETE.
3. Every golden lifecycle case, cast through the store and read back, gives the same output as `brand:eval`.
4. A requester reading another person's submission gets `notFound()`, identical to a missing id.
5. The template's invariants pass with the new actions discovered by the harness.
6. CI green, including the migration-equals-schema check.
7. `PHASE-3-PLAN.md` written. Stop. The pull request touches migrations, so Shane merges it.

## Phase 3: UI and review queue

**Scope.** Under `src/app/o/[org]/brand/`: submit (channel, campaign, manifest and optional PNG), my submissions, the
submission page (verdict, each rule with reason and evidence region drawn over the asset, the event trail, the actions the
viewer may take), the review queue (`brand` and `legal`), the rule-set view (read-only; editing by upload of a validated
document), the audit trail page.

**Exit criteria.**

1. e2e: a requester submits, a flagged asset reaches the queue, a reviewer requests changes, the requester resubmits, a
   clean result is cleared; an override needs a reason and, for a legal failure, the legal reviewer.
2. Every status is a word, not colour alone; pages fit 390 px wide with no sideways page scroll; an automated
   accessibility scan reports no violations on each page (it is a scan, not an audit, and is described as such).
3. The app works with the assist off; with it on, the page labels the note as coming from a fake model.
4. `PHASE-4-PLAN.md` written. Stop.

## Phase 4: demo seed, e2e and closeout

**Scope.** A synthetic demo org (invented company, invented people on `example.com`) with submissions in every state,
generated deterministically from a fixed "today" and from generated image fixtures. `docs/DEMO.md` click-through. README
rewritten around the product, the scope-honesty block unchanged. A closeout note: what was built, how it was verified, what was not.

**Exit criteria.**

1. `npm run seed:brand` is idempotent and refuses a cloud database.
2. The demo script works end to end on the seeded data in e2e.
3. Every number in the README and the demo script was printed by a command in the repository, named beside it.
4. Full gate green in CI.

## Risks

| Risk | Mitigation |
|---|---|
| A hand-derived expected value is wrong | Arithmetic shown in the PRD; recomputed by script at kickoff; the Phase 1 oracle is a second implementation; a disagreement stops the run. Review by a stronger model is recommended (D-011) |
| The rules are internally consistent but not what a real brand wants | Every rule value is data and labelled illustrative; the numbered Decisions for Shane |
| Squared RGB distance is a poor stand-in for perception | Named in PRD "Not verified"; Decision 2 offers other metrics |
| A layout manifest is trusted but could be wrong | Named in "Not verified"; the fake vision assist only advises |
| Token matching misses paraphrase and non-English copy | Non-goal and "Not verified"; Decision 7 |
| The cloud session cannot generate the Prisma client | Record it; CI is the gate; Phase 1 tests need no client |
| The template moves on | `foundation:status` at the start of each phase; upgrades are hand ports with no shared history |
