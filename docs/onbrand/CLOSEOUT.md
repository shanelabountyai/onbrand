# onbrand closeout note

Written 2026-12-11 at the end of Phase 4. A learning and portfolio project on synthetic data. **Not deployed; nobody has
used it.** Every number under "How it was checked" was printed by the command named beside it, on a laptop against a
local Postgres; the counts under "What was built" (tables, pages, people, submissions, states) are counted from the code.
The five-lens review of 2026-12-15 is in [`docs/reviews/five-lens-2026-12-15.md`](../reviews/five-lens-2026-12-15.md).

## What was built

| Phase | What | Where |
|---|---|---|
| 1 | Pure, integer-only checks: logo size, aspect and clear space; palette distance with a tolerance; typography; copy rules (required disclaimers, banned and unsubstantiated claims, tone words); the verdict and queue routing; the lifecycle as a replay of events; a fake assist that can only warn. 77 worked examples from the PRD as golden cases, and a Python stdlib oracle | `src/lib/brand/`, `config/brand/`, `fixtures/`, `tools/` |
| 2 | Four tables, an append-only trigger on the event log, row-level security policies, the store as the one event writer (state, verdict and queue computed on read, each report stored only as its hash) | `prisma/schema/brand.prisma`, `src/app/brand/store.ts` |
| 3 | Six pages: submissions, new, detail (verdict, evidence boxes, reasons, only the allowed actions, the full trail including refused events), review queue (brand and legal), rules (publish by upload), desk roles | `src/app/o/[org]/brand/` |
| 4 | `seed:brand`: Brindlewood Goods, four desk people, nine submissions in seven resting states; the e2e moved onto it; the demo script | `scripts/brand/seed.ts`, `e2e/brand.spec.ts`, `docs/DEMO.md` |

## How it was checked

| Command | Printed (2026-12-11) |
|---|---|
| `npm run brand:eval` | `77 cases, 77 match, 0 differ` |
| `npm run test:brand` | 7 files, 128 passed |
| `npm run brand:lint` | `0 problems (14 files under src/lib/brand/)` |
| `npm run fixtures:check` | `0 problems (9 golden files match MANIFEST.json, fixtures/ committed)` |
| `python3 -I -m unittest discover tools` | 8 tests, OK |
| `npm test` | 54 files, 553 passed, 24 skipped |
| `npm run test:e2e -- e2e/brand.spec.ts` | 3 passed |
| `npm run foundation:drift` | `clean against v1.7.0 (modules removed: billing)` |
| `npm run seed:brand`, twice | `9 new submissions, 9 in all`, then `0 new submissions, 9 in all` |

The full e2e sweep and the RLS enforce leg are left to CI for this phase (the pull request records the run).

## What the checks show, and what they do not

They show that the engine reproduces the 77 hand-derived examples, that the pure code imports nothing impure, that the
store never writes a derived value and its log cannot be edited, that the journeys in `docs/DEMO.md` work in a
production build, and that the pages visited pass an automated WCAG 2.1 A/AA scan (a scan, not an audit) without
scrolling sideways at 390 px.

They do not show that any rule value matches a real brand guide, that squared RGB distance matches what a person sees,
that a layout manifest matches its image, that phrase matching catches a real unsubstantiated claim, or anything about
how a real model would behave in place of the fixture table. PRD section 13 lists these.

## What was left out

- A real model. The assist is a fixed fixture table, permanently in this repository.
- Image analysis. The server hashes an upload and discards it; the checks read the manifest.
- `submitted` as a resting state in the seed (D-082).
- Reopening a terminal submission (a v1 non-goal).
- Deployment, email and any outbound message.
- A rule-impact preview (which past results a rule change would alter). The PRD's week-three reason names it as design
  intent only; it was not built.
