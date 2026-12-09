# onbrand

**Brand Compliance Checker.** Reviewers upload creative (an image's layout and colours, and its copy) with its channel and
campaign. A check runs it against brand rules held as data: logo size, aspect and clear space, an approved colour palette
with a tolerance, typography, required disclaimers, banned and unsubstantiated claims, tone words. Each rule returns pass,
warn or fail with the reason and the region it points at. Flagged items go to a human review queue where a person
approves, requests changes, or overrides with a written reason, and every step lands in an append-only audit trail.

> **onbrand is a learning and portfolio project. It is not deployed and nobody has used it.** Every person, company,
> brand, campaign and address in it is invented; the brand ("Brindlewood Goods") is fictional and no trademark search was
> run on the name. Every rule value in it (a size, a colour tolerance, a band, a phrase list) is an illustrative value
> chosen for the examples, not a benchmark or a recommendation. The AI assist runs on a fake model with fixed fixture
> responses: this repository makes no model call and holds no API key. Nothing is sent: no email, SMS or chat message
> leaves it. Built by Lab Intelligence as a build-log project.

## Status

Phase 1 (the pure checks, 77 golden cases and a Python oracle) and Phase 2 (schema, append-only event log, store and server actions; no UI) are built, each on its own branch and pull request; Phases 3 and 4 are not started. The
product requirements, with 77 worked examples derived by hand, are in [docs/onbrand/PRD.md](docs/onbrand/PRD.md). What
was decided and why is in [docs/onbrand/DECISIONS.md](docs/onbrand/DECISIONS.md); the phases and their gates are in
[docs/onbrand/IMPLEMENTATION_PLAN.md](docs/onbrand/IMPLEMENTATION_PLAN.md).

## How it is meant to work

- **Every check that can be pure is.** Colour distance is a squared integer distance in RGB; sizes, aspect and clear
  space are integer arithmetic in pixels and basis points; copy rules match whole ASCII tokens. `now` is an argument.
- **Rules are data.** Brand, channels, palette, fonts, phrases and thresholds live in `config/brand/` and are validated on
  load.
- **Judgment sits behind a fake.** Whether a logo sits on a busy background or a headline reads on-voice goes through a
  fake model with a fixed fixture response and a template fallback. It can only add an advisory warning; it cannot fail an
  asset or change another rule.
- **People decide.** A flagged asset waits in a queue. A failure cannot simply be approved; it needs an override with a
  reason, and a claims failure needs the legal reviewer. A reviewer cannot act on their own submission.
- **Nothing derived is stored.** A submission stores its events; state, verdict and queue are computed on read.

## Commands

| Command | What it does |
|---|---|
| `npm test` | vitest against the local test database: unit, integration and invariants |
| `npm run test:brand` | the engine tests; no database needed (Phase 1) |
| `npm run brand:eval` / `brand:lint` / `fixtures:check` | golden cases, engine purity, fixture checksums (Phase 1) |
| `npm test` (includes `tests/brand-db/`) | Phase 2: the store against a migrated local database, structure tests, migration equals schema |
| `npm run test:e2e` | Playwright against a production build |
| `npm run lint` / `typecheck` | ESLint and `tsc` |
| `npm run foundation:drift` | fails if a template-owned file was edited without an entry in `FOUNDATION_PATCHES.md` |

Local setup needs Node 22 and a local Postgres 17: `npm ci`, `npm run db:setup`, `npm run seed:demo`, `npm run dev`
(port **9300**, `http://localhost:9300/demo`).

## Where things are

`src/lib/brand/` pure checks · `config/brand/` illustrative rule data · `fixtures/`, `tests/`, `tools/` checks and the
Python oracle · `docs/onbrand/` PRD, decisions and plans.

Built on a tree copy of saas-foundation v1.7.0 (Next.js 16, Prisma 7, PostgreSQL 17), which supplies sign-in, orgs and
roles, the audit log and the security invariants. The template's own README, spec and changelog are kept in the tree
(`FOUNDATION_SPEC.md`, `IMPLEMENTATION_PLAN.md`, `CHANGELOG.md`). `billing` was removed (D-005).
