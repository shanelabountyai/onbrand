# onbrand Phase 1 plan: pure checks and fixtures

Written at the Phase 0 gate. Branch `phase-1` from `kickoff`; one draft pull request into `kickoff`. Nothing in this
phase touches Prisma, a route, the database or the UI. No dependency is added: the engines use `zod`, which the template
already has. Image fixtures use Python's standard library only.

## Start conditions

1. `kickoff` holds the PRD, `DECISIONS.md` and this plan (or Shane has changed a default, in which case the affected PRD
   examples are re-derived in the PRD, with a new `DECISIONS.md` row, before any fixture is written).
2. `DECISIONS.md` has been read for rows added since this plan; a decision there beats this plan.

## Order of work

Fixtures first, then the failing test, then the code. One commit per step, naming its files.

| Step | What | Files |
|---|---|---|
| 1.1 | Scripts in `package.json`: `test:brand`, `brand:lint`, `brand:eval`, `fixtures:check`. `brand:eval` prints `0 cases` and exits 0 until 1.11 | `package.json`, `scripts/brand/lint.ts`, `scripts/brand/eval.ts`, `scripts/brand/fixtures-check.ts` |
| 1.2 | Illustrative configuration, exactly as PRD section 3 states it | `config/brand/brand.json`, `channels.json`, `palette.json`, `typography.json`, `copy-rules.json`, `assist-fixtures.json` |
| 1.3 | **Golden fixtures, committed before any engine code.** One JSON file per family, each case carrying its PRD id, inputs and expected output; a manifest with each file's SHA-256 | `fixtures/golden/{logo,color,type,copy,assist,verdict,submission,lifecycle}.json`, `fixtures/golden/MANIFEST.json`, `fixtures/README.md` |
| 1.4 | `idiv`, `ratioBp`, `band`, canonical JSON (sorted keys, no whitespace) | `src/lib/brand/num.ts`, `src/lib/brand/canonical.ts` |
| 1.5 | Types and zod schemas for facts, rule results and configuration; load-time validation | `src/lib/brand/types.ts`, `src/lib/brand/config.ts` |
| 1.6 | Text: tokenise, phrase match with offsets | `src/lib/brand/text.ts` |
| 1.7 | Logo rules: `LOGO-PRESENT`, `-ASPECT`, `-MIN-SIZE`, `-CLEAR-SPACE` (LP, LA, LS, LC) | `src/lib/brand/logo.ts` |
| 1.8 | Colour: `histogramFromPixels`, `COLOR-PALETTE` (HG-01, CP) | `src/lib/brand/color.ts` |
| 1.9 | Type: `TYPE-FONT`, `TYPE-SIZE` (TF, TS) | `src/lib/brand/type.ts` |
| 1.10 | Copy: `COPY-DISCLAIMER`, `-BANNED`, `-CLAIM`, `-TONE` (CD, CB, CC, CT) | `src/lib/brand/copy.ts` |
| 1.11 | Assist: `ModelPort`, `FakeModel`, response check, template fallback (AS); verdict and `checkSubmission` (VD, FS); `brand:eval` now runs every golden case except lifecycle | `src/lib/brand/assist.ts`, `src/lib/brand/verdict.ts`, `src/lib/brand/check.ts`, `scripts/brand/eval.ts` |
| 1.12 | Lifecycle: event schema, the transition table as data inside the module, `replay` returning state, version and a code per event (LF); `brand:eval` runs everything | `src/lib/brand/lifecycle.ts` |
| 1.13 | Oracle: a second implementation of the arithmetic rules and the text matcher in Python stdlib; a seeded case generator; a vitest that runs the generated cases through the engines and compares with the oracle's committed answers | `tools/oracle.py`, `tools/gen_cases.py`, `tools/test_oracle.py`, `fixtures/generated/cases.json`, `fixtures/generated/expected.json`, `tests/brand/oracle.test.ts` |
| 1.14 | Image fixtures: `tools/gen_images.py` writes small PNGs (a PNG writer from `zlib` and `struct`, fixed seed) for the HG-01 grid and the CP cases, with the same grids in JSON; a vitest decodes each PNG with `node:zlib` and checks the pixels equal the grid. Test code only; the engines still read no file | `tools/gen_images.py`, `fixtures/images/*.png`, `fixtures/images/grids.json`, `tests/brand/images.test.ts` |
| 1.15 | Shuffle and determinism tests; `brand:lint` complete | `tests/brand/determinism.test.ts`, `scripts/brand/lint.ts` |
| 1.16 | CI: add the Phase 1 commands to the existing workflow as extra steps (no step removed or reordered) and a Python step for the oracle's tests | `.github/workflows/ci.yml` |
| 1.17 | `PHASE-2-PLAN.md`, `NEXT.md`, `DECISIONS.md`; stop | docs |

## How the fixtures are made

- Each golden case is transcribed from PRD section 10 by hand: the inputs as the PRD states them, the expected values as
  the PRD prints them. A case states only what the PRD states.
- The transcription is committed in step 1.3, before `src/lib/brand/` exists, so no expected value can be shaped by what
  the code produces. The manifest's hashes make a later edit visible; `fixtures:check` fails on one.
- If the engine and a golden case disagree: stop. Write both derivations in `NEXT.md`. The PRD's derivation is presumed
  right until Shane says otherwise; if it is the PRD that is wrong, the fix is a PRD edit plus a `DECISIONS.md` row plus
  regenerated manifest hashes, in one commit that says so.
- The case count printed by `brand:eval` is the number of cases in the fixture files, not the PRD's "77": if they
  differ, `NEXT.md` says so.

## The oracle

- `tools/oracle.py` implements, with Python's `re` and integer arithmetic and no shared code with the engines: banding,
  aspect deviation, clear-space gap, colour classification, token matching with offsets, and `histogramFromPixels`.
- `tools/gen_cases.py --seed 20261208 --count 2000` writes generated cases (random bboxes inside canvases, random
  histograms, random strings drawn from a fixed word list with punctuation). The seed and count are printed. The
  oracle's answers are committed; the vitest compares and needs no Python. CI regenerates the answers to prove the
  committed file is what the oracle prints.
- Agreement between two implementations by the same author from the same text is two readings of one PRD. It is
  reported as a count, never as proof.

## `brand:lint`

Fails on any of these under `src/lib/brand/`: an import that is not relative-within-the-directory or `zod`; `Date`,
`Date.now`, `new Date`, `Math.random`, `Math.sqrt`, `process.env`, `fetch`, `parseFloat`, `toFixed`, `Number.EPSILON`;
a `/` division outside the module's one `idiv` helper; `require(`; the strings `prisma`, `@/core`, `@/modules`,
`@/app`, `anthropic`, `openai`, `@ai-sdk`.

## Tests

- Golden: one vitest per family reads its fixture file and asserts every stated field (status, code, metrics, worst,
  evidence, and for assist `source` and `note`).
- Known answers: `idiv` throws on a negative dividend or non-positive divisor; the tokenizer on `"A risk-free trial."`;
  `band` at 10000, 9000 and 8999.
- Config validation: a missing channel minimum, an empty palette, a duplicate id, a phrase that tokenises to nothing,
  each refused with a named error.
- Lifecycle: every cell of the PRD's event table (each event from each state, each actor role) against the expected
  code, generated from the table, so a missing transition cannot hide.
- Properties (seeded, counts printed): `ratioBp` is non-decreasing in its value; `band` is monotone; a bbox moved
  further from a logo never lowers `LOGO-CLEAR-SPACE`'s ratio; overlapping matches never occur.
- Determinism: canonical output is byte-identical across two runs and across reordered configuration keys.
- Assist: with `assist.enabled` false no `ModelPort` method is called (a spy); a response with verdict `fail` never
  yields a `fail` result.

## Exit criteria

As `IMPLEMENTATION_PLAN.md` Phase 1: `brand:eval` reproduces every golden case and prints the count; `brand:lint` and
`fixtures:check` clean; the oracle agrees on every generated case, count and seed printed; the shuffle test passes; the
template's gate is green in CI; `PHASE-2-PLAN.md` written. Then stop.

## What may not run in a cloud session

`npm ci` ends with exit 1 there because its `postinstall` (`prisma generate`) cannot download the engine (D-009). The
Phase 1 engine tests import nothing from Prisma, so `npx vitest run tests/brand`, `brand:eval`, `brand:lint`,
`fixtures:check` and the Python oracle are expected to run locally. Typecheck of the whole tree, the template's tests
and the build need the generated client: record the error and let CI decide.

## Risks

- **A transcription slip between the PRD and a fixture.** Each case carries its PRD id; a second pass reads every
  fixture against the PRD before step 1.4; the manifest freezes them.
- **Offsets for evidence regions** are UTF-16 offsets into the original text; a test with a non-ASCII character before a
  match pins that tokens after it keep correct offsets.
- **`idiv` on a negative value** (`worst_gap` can be negative; the PRD clamps the ratio first). `idiv` throws on a
  negative dividend, so the clamp is a test.
- **Evidence shape drift** between the PRD and the code. The zod schema for `RuleResult` is the one definition, and the
  golden test validates every expected value against it too.

## Decisions for Shane (Phase 1)

Defaults are in force; accepting them needs no reply.

1. **Oracle language.** (a) Python stdlib in `tools/`; a different language and library make the second reading more
   independent. (b) TypeScript only. **Default: (a).**
2. **Fixture form.** (a) JSON files under `fixtures/golden/` with a hashed manifest. (b) A fenced block inside a Markdown
   document. **Default: (a).**
3. **How many generated cases.** (a) A fixed 2,000; the number is a choice, not a coverage claim. (b) Another number.
   **Default: (a).**
4. **Image fixtures.** (a) Small PNGs rendered from the golden grids by a checked-in script. (b) JSON grids only, no PNG
   until Phase 4. **Default: (a).**
5. **CI for Phase 1.** (a) Add steps to the existing `ci` job. (b) A separate `brand` job. **Default: (a)**, which keeps
   the check-run names the merge rule already knows.
