# onbrand Phase 4 plan: demo seed, e2e and closeout

Written at the Phase 3 gate. Not started. Phase 4 begins in its own session after Shane has merged Phase 3 and reviewed
D-072 to D-078. Branch `phase-4` from the merged Phase 3.

## Start conditions

1. Phase 3 merged; CI green on it.
2. `DECISIONS.md` read for rows added since this plan.
3. Postgres local and migrated (`npm run db:migrate:test`); Playwright browsers installed.

## Scope

- `npm run seed:brand` (and `seed:brand:test`): one invented company on `example.com`, its people at each desk role, and
  submissions in every lifecycle state (draft, submitted, in review in both queues, changes requested, cleared, approved,
  overridden, withdrawn), built from the golden facts and `fixtures/images/`, at a fixed "today" passed to the clock.
  Idempotent; refuses a cloud database (the template's `@/core/db` guard).
- Replace the e2e's SQL-seated desk users (D-077) with the seed.
- `docs/DEMO.md`: the click-through on the seeded data, each command run once before it ships, accounts named, what to
  concede (PRD section 13) before being asked.
- README rewritten around the product, the scope-honesty block unchanged. Every number printed by a named command.
- Closeout note: what was built, how it was verified, what was not.

## Order of work

| Step | What |
|---|---|
| 4.1 | Seed script and its test: idempotent (run twice, same rows), every state present, refuses a non-local URL |
| 4.2 | e2e: the demo script's path on the seeded data; the Phase 3 journey moved onto the seed |
| 4.3 | `docs/DEMO.md`, every command run |
| 4.4 | README and closeout note |
| 4.5 | `NEXT.md`, `DECISIONS.md`; stop for closure items (exec brief, LinkedIn drafts, cost review) |

## Exit criteria

As `IMPLEMENTATION_PLAN.md` Phase 4.

## Decisions for Shane (Phase 4)

1. **Where the demo lives.** (a) A new invented org seeded by `seed:brand`, alongside the template's Acme and Globex
   (default). (b) Brand data added to Acme Studio.
2. **Fixed "today".** (a) 2026-12-08, the golden cases' day (default; SUB-200 still valid). (b) A day after 2026-12-31, so
   the seed shows an expired substantiation as well.
3. **Demo sign-in.** (a) The template's `/demo` page with `DEMO_MODE=1` (default). (b) Magic links to the local mail log.
