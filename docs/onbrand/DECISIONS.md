# onbrand: decisions

This file outranks the PRD and the plans where they differ. Rows are never edited or renumbered; a change is a new row
that names the row it replaces.

Rows D-001 to D-029 were made by Claude on 2026-12-08 in a scheduled run with nobody watching. Shane asked for no
questions: each row is the most reasonable reading, and a row marked **default awaiting Shane** stays in force until he
says otherwise. "Run prompt" means the stored prompt of that scheduled task. Shane chose the project in chat on
2026-12-07 at about 12:40 PM CT; that choice is recorded here as a decision made in chat (CLAUDE.md rule), and no
other chat decision is assumed.

## Set-up and run decisions

| ID | Decision | Why | Option not taken |
|---|---|---|---|
| D-001 | **Stack: a clone of saas-foundation v1.7.0** (Next.js 16, Prisma 7, PostgreSQL 17, vitest, Playwright, Node 22). **Default awaiting Shane.** | Run prompt. | A different stack. |
| D-002 | **Port 9300, recorded but not verified against the owner's port table.** The cloud session cannot read `~/.claude/CLAUDE.md`. The run prompt lists the ports already taken (4600 to 5900, 6100, 6200, 6500, 7200 to 7800, 8100 to 8400, 8600, 9100, 9200) and names 9300. `scripts/new-project.ts` accepted it. **Default awaiting Shane.** | Run prompt. | Stopping to confirm: the owner said not to ask. |
| D-003 | **The v1.7.0 tree is copied; onbrand shares no git history with the template.** `main` already had its own root commit (`6a0435a`, a README). The tree was taken with `git archive` from the tag, fetched read-only (`git fetch ... tag v1.7.0`, then `git archive`); nothing was pushed to saas-foundation. Later template releases are hand ports. | Run prompt; joining histories would need a force-push. | Rebuilding `main` on the template's history. |
| D-004 | **Phase 0 uses the tag v1.7.0 (`493840685c35`), not saas-foundation `main` (`b3805a8`, the run prompt's preflight).** `FOUNDATION_VERSION` says `v1.7.0` and `foundation:drift` compares against it. | The version file and the drift check name the release a clone started from. | Copying `main`, which would drift from its own version file. |
| D-005 | **`billing` is removed by the template's own recipe** (`removeModule('.', 'billing')` in `scripts/foundation-modules.ts`): 17 files changed (13 insertions, 620 deletions). That recipe deletes `tests/invariants/inv-12-webhooks.test.ts` and `e2e/billing.spec.ts`, which test the removed module, and removes one marked line from the template-owned `src/core/db/cross-org.ts`; `foundation:drift` accepts exactly this and printed `clean against v1.7.0 (modules removed: billing)`. No other test was touched. The `STRIPE_*` names stay in `.env.example` because INV-14 ties that file to `src/core/env.ts`. `notifications`, `sso` and `apikeys` stay, unwired (PRD Decision 8). **Default awaiting Shane.** | Run prompt ("billing expected"). | Removing `notifications` too, which would make "nothing is sent" structural. |
| D-006 | **This repository's copy of `CLONES.md` is left as the template wrote it.** The template's checklist asks for a row in the template's own `CLONES.md`, which this run may not write (the template is read-only). The row text is a "You:" step in `NEXT.md`. | The copy is a snapshot of the template's registry. | Adding a row to the copy, which would then disagree with the template's file. |
| D-007 | **Pull requests are drafts, stacked, and this run merges nothing.** `kickoff` into `main`; `phase-1` into `kickoff`. The nightly merge loop handles merge-if-green under Shane's policy. For what "green" means here, the conditions in intake-sla's D-009 are used as a working definition (no unfixed must-fix review item; every check run on the head commit succeeded; mergeable; the head is the pushed commit; a merge commit, never a squash or rebase; a pull request that touches Prisma migrations waits for Shane). **That is an assumption: the policy text itself was not available to this run.** | Run prompt. | Merging when CI is green. |
| D-008 | **Commit order: tree copy, Phase 0, then the kit and PRD, then the Phase 1 plan; Phase 1 on its own branch.** The run prompt's scope order is the order of work products, not of commits. | CI is the only place the whole gate can run (D-009). | |
| D-009 | **`npm ci` exits 1 in the cloud session: its `postinstall` (`prisma generate`) is refused by the network policy** (`binaries.prisma.sh`, HTTP 403, "agent proxy: no rule or network setting allows this host"). `node_modules/` is installed (400 entries). No workaround was tried: no checksum-ignore variable, no stub engine, no other mirror. The local gate then fails only for the missing generated client (`@/generated/prisma/*`; 177 typecheck errors, 39 failed test files with 95 tests passing, the build's module-not-found) and for the missing `rsync` binary (`foundation:check-modules`). CI decides. The printed results are in `NEXT.md`. | Run prompt: record, do not work around beyond what the template documents. | Stand-ins for the engine. |
| D-010 | **Local `foundation:drift` ran against the real v1.7.0 tag**, fetched read-only into the local repository (`git fetch https://github.com/shanelabountyai/saas-foundation tag v1.7.0`, ref `493840685c35`). No tag was pushed. | The run prompt allows the template tag to be fetched locally. | |
| D-011 | **Shane's standing "model-fit check" was not run as a pause.** His preferences ask for a recommendation among Fable, Opus, Sonnet and Haiku, and a wait for his pick, before a multi-step build. A scheduled run has nobody to wait for and the run prompt says not to ask. The run used its configured model. Recorded recommendation: **Fable** for reviewing the PRD's hand-derived expected values (a wrong expected value is expensive and freezes into a fixture); **Opus** for Phase 1 engine code (ordinary code work); Sonnet for the mechanical steps. | Run prompt over standing preference. | Stopping to ask. |
| D-012 | **Kit layout.** `CLAUDE.md`, `NEXT.md`, `README.md` at the root; everything else under `docs/onbrand/`. Planned code homes: `src/lib/brand/` (pure checks), `config/brand/` (illustrative rule data), `fixtures/` (golden cases and image fixtures), `tests/brand/`, `tools/` (Python stdlib oracle and image generator), `scripts/brand/`, and from Phase 2 `prisma/schema/brand.prisma` and `src/app/o/[org]/brand/`. | Shape of intake-sla. | |
| D-013 | **Sources read.** Read in full: template README, `scripts/new-project.ts`, `CLONES.md`, `IMPLEMENTATION_PLAN.md`; intake-sla `CLAUDE.md`, `README.md`, `IMPLEMENTATION_PLAN.md`, `PHASE-1-PLAN.md`, the head of `DECISIONS.md` and the top of `NEXT.md`. **Not read in full:** the template's `FOUNDATION_SPEC.md` (headings only, plus `src/core/authz/permissions.ts` for the roles) and intake-sla's `PRD.md` (line count only). **uptake could not be read:** the repository was not attached to this run and `gh api` returned HTTP 403, so no reference was taken from it. | Honesty rule 8. | |

## Product defaults from the PRD's "Decisions for Shane"

Each is a **default awaiting Shane**. The number in brackets is the PRD's decision number.

| ID | Default in force | Options offered |
|---|---|---|
| D-014 | **[1] Roles: the template role is the security floor, and a clone-owned desk profile says what a person does.** Requester = `member`; reviewer and legal reviewer = `scorekeeper` plus a desk profile; brand manager = `admin` or `owner`. | (b) template roles only; (c) new roles upstream. |
| D-015 | **[2] Colour metric: squared RGB distance, integers only.** Match at most 12 squared, near at most 30 squared. | (b) redmean weighted RGB; (c) a CIELAB distance (breaks the integer rule). |
| D-016 | **[3] Layout comes from a manifest supplied with the upload; the fake vision assist may only suggest.** | (b) the assist sets it; (c) a real detector later. |
| D-017 | **[4] A clean asset is `cleared` automatically.** | (b) always reviewed; (c) a sample reviewed. |
| D-018 | **[5] Override: `legal` or `manager`; only `legal` when a legal rule failed.** | (b) manager only; (c) any reviewer. |
| D-019 | **[6] Self-review is forbidden** (event result code `REJECTED_SELF_REVIEW`). | (b) allowed with a reason. |
| D-020 | **[7] Copy matching is by whole ASCII token, English.** | (b) substring; (c) Unicode-aware with stemming. |
| D-021 | **[8] Remove `billing` only.** (As D-005.) | (b) also remove `notifications`. |
| D-022 | **[9] v1 upload is a manifest plus an optional PNG whose bytes are not stored (hash and size only).** | (b) store the file; (c) manifest only. |
| D-023 | **[10] A submission is judged under the rule-set version in force when it was submitted; a resubmission under the then-current one.** | (b) always the current one. |
| D-024 | **[11] Reason minimums: 10 characters for `changes_requested`, 20 for `override_approved`** (illustrative). | (b) other numbers; (c) none. |
| D-025 | **[12] The brand is "Brindlewood Goods", invented; no trademark search was run.** | (b) a name Shane chooses. |

## Judgment calls made while writing the PRD

| ID | Decision | Why | Option not taken |
|---|---|---|---|
| D-026 | **A fifth rule status, `na`, for a rule that does not apply** (no logo required, no disclaimer required, assist off). The run prompt asks for "pass / warn / fail per rule". `na` counts in no verdict. | A rule that does not apply should not read as a pass. | Reporting `pass` with a "not applicable" code. |
| D-027 | **The assist rules can only return `pass` ("no concern raised by the fixture") or `warn`, never `fail`, and never change another rule's result.** A fixture verdict outside the closed set is invalid and falls back. The interface must say a fake-model `pass` is not an assessment. | CLAUDE.md rules 5 and 7 (code decides; the fake stays a fake). | Letting the fake model fail an asset. |
| D-028 | **Event result codes: seven, in the PRD's section 2 precedence** (`REJECTED_UNKNOWN_EVENT`, `_BAD_STATE`, `_ROLE`, `_SELF_REVIEW`, `_VERDICT`, `_REASON`, `ACCEPTED`). A new code needs a row here first. | Non-negotiable 5. | |
| D-029 | **The PRD's expected values were derived with the arithmetic shown, then recomputed by two throwaway scripts kept outside the repository (colour, size, aspect and clear-space arithmetic; text offsets, ratios and date comparisons). Every value agreed on the first pass; the lifecycle cases and the verdict counts were checked by reading only. The committed oracle is a Phase 1 deliverable and is a further check, not proof (two readings of one text). The golden fixtures are not hand-derived independently of the author of the engines. | Honesty rule 7. | |

## Phase 1 plan defaults

| ID | Default in force | Options offered |
|---|---|---|
| D-030 | **Phase 1 plan defaults (`PHASE-1-PLAN.md`, Decisions 1 to 5):** the oracle is Python standard library in `tools/`; golden fixtures are JSON files under `fixtures/golden/` with a hashed manifest; 2,000 generated oracle cases (a choice, not a coverage claim); small PNG fixtures rendered from the golden grids by a checked-in script; the Phase 1 commands are added as steps to the existing `ci` job. **Default awaiting Shane.** | An oracle in TypeScript; fixtures in a Markdown block; another case count; JSON grids only; a separate CI job. |

## Judgment calls made while building Phase 1

| ID | Decision | Why | Option not taken |
|---|---|---|---|
| D-031 | **`worst` is `null` for every rule except `LOGO-CLEAR-SPACE`**, where it is `canvas_left`, `canvas_top`, `canvas_right`, `canvas_bottom` or `element:<id>`. The golden cases assert `worst` only where the PRD states it. | The PRD defines `worst` for clear space only; for other rules the worst item is named by the evidence `ref`. | Filling `worst` with a logo or run id. |
| D-032 | **Lifecycle details the PRD leaves open.** (a) `created` sets the owner to the actor; a `payload.requester_id` that differs from `actor.id` is `REJECTED_ROLE` (nobody creates a submission in another person's name). (b) A `check_recorded` payload that is not `{status: pass\|warn\|fail, legal_failed: boolean}` is `REJECTED_VERDICT`. (c) A substantiation id that is not in the registry is ignored when judging a claim. (d) Reason length counts code points after `String.prototype.trim`. None is exercised by a golden case; (a) and (b) have unit tests. | The seven-code set is closed (D-028) and these are the nearest existing codes. | A new code for each. |
| D-033 | **The oracle disagreed with the engines on 4 of 2,000 generated cases on the first run; the engines were right.** Two cases had a logo touching a canvas edge or an obstacle exactly (gap 0, not an overlap), and the oracle reported "no gap" instead of 0. The oracle's reporting was changed (`tools/oracle.py`, with a unit test) and the answers regenerated; no engine or golden value changed. The first comparison also failed on key order in the test harness, fixed by comparing canonical JSON. | Honesty rule 8: the discrepancy is recorded rather than smoothed over. | Editing the engine to match the oracle. |
| D-034 | **What `fixtures:check` covers.** The golden files (hashed in `MANIFEST.json`) and "no uncommitted change under `fixtures/`". The generated oracle cases and answers are proven by CI regenerating them and comparing bytes; the PNGs are proven by decoding them (PNG bytes may differ between zlib versions, decoded pixels may not). | Each artefact is checked in the way that cannot go stale. | Hashing every file under `fixtures/`. |
| D-035 | **Commit order inside Phase 1:** configuration and golden fixtures (1.2, 1.3) were committed before the scripts of step 1.1; no engine code existed at either point. | The fixtures-first rule is about engine code. | |
| D-036 | **The PRD's example count is 77 and the fixture files hold 77**; `brand:eval` prints `77 cases`. | CLAUDE.md rule 7. | |

## Decisions made in chat (2026-12-08, about 2:00 to 2:12 PM CT)

Shane walked the twelve PRD "Decisions for Shane" one at a time in a chat with Claude and chose the recommended default
for each. Each row confirms the row it names; no earlier row is edited, and nothing in the PRD, config or fixtures
changes. Rows D-030 and the Phase 2 plan's choices were not part of this chat and stay defaults awaiting Shane.

| ID | Decision | Why | Option not taken |
|---|---|---|---|
| D-037 | **Confirms D-014 (PRD decision 1, roles):** the template role is the security floor and a clone-owned desk profile says what a person does. | Shane's choice in chat. | Template roles only; new roles upstream in saas-foundation. |
| D-038 | **Confirms D-015 (decision 2, colour metric):** squared RGB distance, integers only. | Shane's choice in chat. | Redmean weighted RGB; CIELAB. |
| D-039 | **Confirms D-016 (decision 3, position data):** a layout manifest supplied with the upload; the fake vision assist may only suggest one. | Shane's choice in chat. | The assist sets positions; a real detector later. |
| D-040 | **Confirms D-017 (decision 4, a clean asset):** `cleared` automatically. | Shane's choice in chat. | Always to a reviewer; a manager-set sample to review. |
| D-041 | **Confirms D-018 (decision 5, override authority):** `legal` or `manager`, and only `legal` when a legal rule failed. | Shane's choice in chat. | Manager only; any reviewer with a reason. |
| D-042 | **Confirms D-019 (decision 6, self-review):** forbidden. | Shane's choice in chat. | Allowed with a reason. |
| D-043 | **Confirms D-020 (decision 7, copy matching):** whole ASCII tokens, English. | Shane's choice in chat. | Substring; Unicode-aware with stemming. |
| D-044 | **Confirms D-021 (decision 8, template modules):** remove `billing` only. | Shane's choice in chat. | Also remove `notifications`. |
| D-045 | **Confirms D-022 (decision 9, uploads in v1):** a manifest plus an optional PNG; hash and size only are stored. | Shane's choice in chat. | Store the file; manifest only. |
| D-046 | **Confirms D-023 (decision 10, rule-set versioning):** a submission is judged under the version in force when it was submitted. | Shane's choice in chat. | Always the current version. |
| D-047 | **Confirms D-024 (decision 11, reason minimums):** 10 characters for changes, 20 for an override (illustrative). | Shane's choice in chat. | Other numbers; no minimum. |
| D-048 | **Confirms D-025 (decision 12, brand name):** "Brindlewood Goods", invented; still no trademark search run. | Shane's choice in chat. | A name Shane chooses. |

## Phase 1 and Phase 2 plan choices made in chat (2026-12-08, about 2:14 to 2:20 PM CT)

Shane walked the five Phase 1 and four Phase 2 "Decisions for Shane" in the same chat and chose the recommended default
for each. No earlier row is edited; no plan, config, fixture or code changes.

| ID | Decision | Why | Option not taken |
|---|---|---|---|
| D-049 | **Confirms D-030 (`PHASE-1-PLAN.md`, Decisions 1 to 5):** Python standard-library oracle in `tools/`; JSON golden fixtures with a hashed manifest; a fixed 2,000 generated cases (a choice, not a coverage claim); small PNG fixtures rendered from the golden grids by a checked-in script; Phase 1 commands added as steps to the existing `ci` job. | Shane's choice in chat. | A TypeScript oracle; fixtures in Markdown; another case count; JSON grids only; a separate CI job. |
| D-050 | **`PHASE-2-PLAN.md` Decision 1:** a submission's validated facts are held as JSON (`factsJson`) on the submission. | Shane's choice in chat. | Normalising logos, runs and colours into tables. |
| D-051 | **`PHASE-2-PLAN.md` Decision 2:** rule sets are stored as one immutable row per version holding the six documents. | Shane's choice in chat. | A table per rule family. |
| D-052 | **`PHASE-2-PLAN.md` Decision 3:** keep everything; no retention window (the audit trail is append-only). | Shane's choice in chat. | A retention window, which needs a deletion path. |
| D-053 | **`PHASE-2-PLAN.md` Decision 4:** the requester uploads the layout manifest, validated by `parseFacts`. | Shane's choice in chat. | Only a reviewer. |

## Independent review of PRD section 10, and gaps it found (2026-12-08, about 2:16 to 2:21 PM CT)

In chat, Claude re-derived every golden case from PRD sections 2 to 6 and `config/brand/` with a separate scratch
implementation (not committed), without reading `src/lib/brand/` or `tools/`. Shane said "go" on the fixes below
(D-055 to D-058). No PRD text, fixture, config or code changes here; these rows outrank the PRD where they differ.

| ID | Decision | Why | Option not taken |
|---|---|---|---|
| D-054 | **Review record: 77 cases, 77 agree, 0 differ** with the frozen expected values (status, code, metrics, `worst`, evidence, assist fields, verdicts, lifecycle codes). Three deliberately wrong values planted in a copy of the fixtures were all reported, so the comparison was not vacuous. The PRD's stated arithmetic was rechecked (CP-02 153; CP-05 49433, 37800, 62240, 26064, 52275; offsets 13, 25, 22 and 35, 19). Limit: a third reading of the same PRD text, by a model like the author's; it shows the fixtures follow the rules as written, not that the rules fit a real brand (PRD section 13). | Honesty rule 7: say what the check shows. | Treating agreement as proof of correctness. |
| D-055 | **Reason length (resolves PRD section 2 vs D-032(d)):** count Unicode code points after a full whitespace trim (`String.prototype.trim`), as D-032 says. The PRD's "characters after trimming ASCII spaces" is superseded. No golden case changes (all fixture reasons are ASCII with no tabs). | The two texts disagreed for tabs and non-ASCII reasons; D-032 already outranks the PRD. | ASCII spaces and UTF-16 units. |
| D-056 | **COPY-TONE evidence order:** every discouraged-word match first (unit order, then offset), then, when `exclamations > 1`, every `!` (unit order, then offset). | The PRD did not say; no golden case has both. | One list in text order. |
| D-057 | **COPY-CLAIM evidence order:** unit order, then offset, the same rule as COPY-BANNED. | The PRD did not say for two claims in one unit; no golden case has that. | Claim-table order. |
| D-058 | **Two small gaps:** TYPE-SIZE with no text runs returns `na`, `NO_TEXT_RUNS`, metrics `{}`; LOGO-ASPECT ties between logos go to the first in input order (the PRD's general worst-candidate rule, section 5). | Unstated in the rule text; no golden case exercises either. | Zero-valued metrics; last-wins ties. |

## Judgment calls made while building Phase 2 (2026-12-08, local session)

Made by Claude in a local session Shane started ("build Phase 2 exactly as PHASE-2-PLAN.md says"). Each is a default
awaiting Shane. **D-059 changes the planned schema and lands in a migration: check it before merging.**

| ID | Decision | Why | Option not taken |
|---|---|---|---|
| D-059 | **A resubmission's facts ride on its event, and the rule-set version that judged a check is pinned on that check.** `Submission` keeps the version-1 facts (`factsJson`, D-050) and never changes; it has **no** `ruleSetVersionId` column (the plan's table had one). An accepted `resubmitted` event's payload holds `{facts, asset_name, asset_sha256, asset_bytes}`; each `check_recorded` event holds `ruleSetVersionId` and `reportSha256` as columns (PRD section 8). A read recomputes each report from the facts of the latest accepted `submitted`/`resubmitted` before it, under that event's rule set and day. **Default awaiting Shane.** | LF-04 resubmits, and D-046 judges a resubmission under the version current then: one rule-set column and one facts column on `Submission` would need an UPDATE, and an older report could no longer be recomputed to its stored hash. | Overwriting the submission's facts (loses the audit); a `SubmissionVersion` table (a fifth table the plan did not list). |
| D-060 | **Migration-equals-schema is a structure test, since the template has no such check.** `tests/brand-db/structure.test.ts` runs `prisma migrate diff` from the migrated database to `prisma/schema` and allows exactly the two tables the billing removal recipe leaves (`BillingAccount`, `StripeEvent`; D-005). It runs in CI's `npx vitest run`, after `prisma migrate deploy`. The brand migration does not drop the billing tables. | Plan exit criterion; dropping template-created tables is a template decision. | Dropping the billing tables in onbrand's migration. |
| D-061 | **Three tables are immutable, one is not.** One trigger function (`brand_append_only`) refuses UPDATE and DELETE on `SubmissionEvent`, `Submission` and `RuleSetVersion`, except a DELETE whose org is already gone (the workspace's own deletion cascades) and TRUNCATE (tests), as uptake and the template's `AuditEvent` do. `BrandProfile` is mutable (a desk role changes); each change writes a core audit event `brand.desk_role.set`. CHECK constraints hold the closed sets (desk and actor roles, the seven result codes), hash formats, and "`ruleSetVersionId` and `reportSha256` only on `check_recorded`". | Non-negotiables 3 and 4; D-051, D-052. | A trigger on the event table only. |
| D-062 | **An org's first rule set is `config/brand/`, inserted on first use** (`createdById` null, `INSERT ... ON CONFLICT DO NOTHING`). The newest row by `createdAt` is current. A new version comes only from `publishRuleSet` (desk manager, template `org.update`), validated by `parseRules`, with a version string not used before in the org. | Every org needs a version before its first check; the config is the illustrative brand. | Seeding versions only from a script. |
| D-063 | **Which desk role an event carries.** Requester events (`submitted`, `withdrawn`, `resubmitted`, and `created`) always act as `requester`; review events act in the member's desk role. No profile means `requester`; a profile above the template floor counts as `requester` (reviewer and legal need `results.write`, so owner, admin or scorekeeper; manager needs owner or admin). `setDeskRole` needs `members.manage` and refuses a role above the target's floor. A requester-desk member sees only their own submissions; reviewer, legal and manager see the org's. | PRD sections 1 and 9 (D-037); this makes LF-05 and LF-06 reachable through the actions. | One role per person for every event (a reviewer could never request creative). |
| D-064 | **`asset_id` and `today` are filled by the store.** `asset_id` is the submission id. A check's `today` is the UTC date of its `check_recorded` event's `at` (from `src/core/clock.ts`), and a recompute uses the same date, so it is reproducible. UTC because no org time zone exists in the template. | Non-negotiable 2: the engines take `today` as an argument. | The requester's own `today`; an org time zone. |
| D-065 | **Reason minimums cannot change between rule-set versions.** `publishRuleSet` refuses a `reason_min_chars` different from the current one. Replay decides every log under the current rule set's minimums, so a change would re-decide past events. | Stored result codes must equal replayed ones (tested). | Pinning minimums per event (would change the Phase 1 `replay` signature). |
| D-066 | **Input errors are refused before anything is written; they are not lifecycle events.** Invalid JSON, facts that fail `parseFacts` (at upload, at resubmission, or under the current rules at submit), and a malformed hash throw `Refused`; the transaction rolls back, so no event and no code are recorded. The check runs in the same transaction as the accepted `submitted` or `resubmitted` it follows. A requester or reviewer acting on a submission they may not see gets `notFound()` before any input is read (the INV-02 harness found the opposite order on its first run; fixed in step 2.5). | The seven codes are for lifecycle decisions (D-028); an unparseable manifest is not one. | A new result code for input errors (needs its own row, non-negotiable 5). |
| D-067 | **`castEvents` writes a golden lifecycle case as given**, through the same `append` path, so LF-07's events that no action can express (one before `created`, an unknown type, a check from a reviewer) can be cast. A structure test fails if any file under `src/` other than the store names it. `Submission.createdAt` replaces the plan's `submittedAt` (the row is written at `created`; submission times are on events); `channel` and `campaignRef` are copied from the validated facts so they cannot disagree. | Exit criterion 3 says every golden lifecycle case. | Casting only the cases the actions can express. |
| D-068 | **Evidence overlay: an SVG of the manifest's boxes, with the PNG behind it only when uploaded in the same session.** The bytes are never stored (D-045), so after a reload the page shows boxes only. Shane chose this in a local session on 2026-12-08 (PHASE-3-PLAN Decision 1, option a). | Shows the asset when there is one and stores nothing derived. | (b) Boxes only, never the image. |
| D-069 | **The server hashes an uploaded PNG and discards the bytes.** The hash is computed on the side that is trusted, and there is one code path. Shane, 2026-12-08, local session (Decision 2, option a). | A client-supplied hash cannot be trusted. | (b) Browser hashes and sends only the hash and size. |
| D-070 | **Queue order: oldest `check_recorded` first, ties broken by submission id; brand and legal are separate lists.** Shane, 2026-12-08, local session (Decision 3, option a). | Deterministic, and follows PRD section 7's age order. | (b) Legal queue first regardless of age. |
| D-071 | **A new rule-set version is published by uploading the whole six-part JSON document, validated by `parseRules`.** Shane, 2026-12-08, local session (Decision 4, option a). | One validator for both config and uploads, and little new UI. | (b) A form per rule family. |
| D-072 | **axe-core 4.13.0 is a pinned devDependency for the Phase 3 accessibility scan, injected with `page.addScriptTag`.** It was already installed through `eslint-plugin-jsx-a11y`; pinning it removes the reliance on eslint's internals and adds nothing new to the lockfile. Shane, 2026-12-08, local session. | Exit criterion 2 needs a scan per page. | Use the transitive copy unpinned; add `@axe-core/playwright`. |
