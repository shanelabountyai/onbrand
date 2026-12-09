# onbrand Phase 2 plan: schema and persistence

Written at the Phase 1 gate. Not started. Phase 2 begins in its own session after Shane has reviewed Phase 1 (or left the
defaults standing). Branch `phase-2` from the merged Phase 1 (or from `phase-1` if Shane says so). **The pull request
touches Prisma migrations, so Shane merges it** (D-007).

## Start conditions

1. Phase 1's exit criteria pass in CI, not only in the cloud session (the cloud session cannot generate the Prisma client, D-009).
2. `DECISIONS.md` read for rows added since this plan. A change to a PRD default (section 14) is a new row first.
3. The local session can run `npm ci`, `npm run db:setup` and the whole template gate. Phase 2 cannot be verified without it.

## Scope

`prisma/schema/brand.prisma` (clone-owned; back-relations in `core.prisma` only on lines ending `// app`):

| Model | Holds | Notes |
|---|---|---|
| `RuleSetVersion` | `orgId`, `version`, the six configuration documents as JSON, `createdAt`, `createdById` | Immutable once written; a change is a new row. Validated by `parseRules` before insert |
| `BrandProfile` | `orgId`, `memberId`, `deskRole` (`requester`, `reviewer`, `legal`, `manager`) | What a person does on the desk; the template role is the floor (PRD section 9) |
| `Submission` | `orgId`, `requesterId`, `channel`, `campaignRef`, `assetName`, `assetSha256`, `assetBytes` (size only), `ruleSetVersionId`, `factsJson`, `submittedAt` | Facts are inputs (a layout manifest, colour histogram, copy), not derived values. **No** verdict, status, queue or due column |
| `SubmissionEvent` | `orgId`, `submissionId`, `seq`, `at`, `actorId`, `actorRole`, `type`, `payload`, `resultCode`, and for `check_recorded` `reportSha256` | Append-only: a trigger refuses UPDATE and DELETE; unique `(submissionId, seq)` |

Not stored: the uploaded bytes (PRD Decision 9), the report, the state, the verdict, the queue.

`src/app/brand/store.ts`: appends an event with "now" from `src/core/clock.ts`, then reads state by replaying through
`replay` and the verdict by re-running `checkSubmission` under the submission's `ruleSetVersionId` and `factsJson`. A
`check_recorded` event stores only the report's SHA-256 (of `canonicalJson`), so a read can prove it recomputed the same report.
Server actions built by `orgAction`, one per event type, each with `ref('<model>')` ids. RLS policies via `npm run rls:policies`,
export hooks, harness rows in `tests/fixtures/app.ts`.

## Order of work

Failing test first, then code. One commit per step.

| Step | What |
|---|---|
| 2.1 | Structure tests (no model has a verdict, status, queue or due column; every org-owned table has `orgId`, an RLS policy, an export entry and a harness row), failing |
| 2.2 | `brand.prisma`, back-relation lines, migration with the append-only trigger, `prisma validate` |
| 2.3 | RLS policies, export hooks (the export never includes `factsJson` of another org; `assetSha256` is included, bytes do not exist), harness rows |
| 2.4 | Store: append, replay, recompute; the golden lifecycle cases cast through it |
| 2.5 | Server actions for every event; role and ownership checks from PRD sections 2 and 9 |
| 2.6 | Integration tests: trigger refusal, cross-org `notFound()`, requester sees only their own submissions, self-review refused, a report recomputed under an older rule-set version equals its stored hash |
| 2.7 | `PHASE-3-PLAN.md`, `NEXT.md`, `DECISIONS.md`; stop |

## Exit criteria

As `IMPLEMENTATION_PLAN.md` Phase 2, plus: the golden lifecycle cases through the store give `brand:eval`'s output; the
template's invariants pass with the new actions discovered by the harness; CI green including migration-equals-schema.

## Decisions for Shane (Phase 2)

1. **Facts as JSON on the submission.** (a) `factsJson` holds the validated facts (default: they are inputs, and a recompute
   needs them). (b) Normalise logos, runs and colours into tables (more queryable, much more schema). **Default (a).**
2. **Rule-set storage.** (a) One immutable row per version holding the six documents (default). (b) A table per rule family.
3. **Retention.** (a) Keep everything (default; the audit trail is the point). (b) A retention window (needs a deletion path, which conflicts with append-only).
4. **Who may upload a layout manifest.** (a) The requester, validated by `parseFacts` (default). (b) Only a reviewer.
