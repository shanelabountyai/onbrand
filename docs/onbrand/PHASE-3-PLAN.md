# onbrand Phase 3 plan: UI and review queue

Written at the Phase 2 gate. Not started. Phase 3 begins in its own session after Shane has merged Phase 2 (it carries
migrations, D-007) and reviewed D-059 to D-067. Branch `phase-3` from the merged Phase 2.

## Start conditions

1. Phase 2 merged and CI green on it, both RLS legs.
2. `DECISIONS.md` read for rows added since this plan. A change to D-059 (where resubmitted facts live) changes the
   submission page's history view; settle it first.
3. Postgres local and migrated (`npm run db:migrate:test`); Playwright browsers installed.

## Scope

Pages under `src/app/o/[org]/brand/`, each awaiting `requireOrg` first, reading only through `src/app/brand/store.ts`,
writing only through the Phase 2 actions:

| Page | Holds |
|---|---|
| `brand/` | My submissions (a requester) or all (reviewer, legal, manager), each with its replayed state as a word |
| `brand/new` | Submit: asset name, the layout manifest (JSON file or text), optional PNG (hashed in the browser? see Decision 2), channel and campaign come from the manifest |
| `brand/[id]` | Verdict as a word; each rule's status, reason rendered from `code` and `metrics` by templates, evidence region drawn over the asset canvas (SVG of the manifest's boxes); the event trail including rejected events; only the actions the lifecycle would accept for the viewer |
| `brand/queue` | `in_review` items, oldest first by `check_recorded`, split `brand` and `legal` (PRD section 7) |
| `brand/rules` | The current rule-set version read-only, its history, and (desk manager) publish by uploading a validated document |
| `brand/people` | Desk roles (members-managers only), using `setDeskRole` |

The store gains read functions the pages need (queue, rule-set history); still no stored state. Reason templates live
in the presentation layer (PRD section 4.2), one per rule code, with a test that every code the engines can emit has one.

## Order of work

| Step | What |
|---|---|
| 3.1 | Reason templates and their completeness test, failing first |
| 3.2 | Store reads: queue (oldest first, two queues), rule-set history; tests against the golden lifecycle data |
| 3.3 | Pages: list, new, detail (evidence overlay), queue, rules, people; each guarded |
| 3.4 | e2e (production build): the Phase 3 exit journey; axe scan per page; 390 px width check |
| 3.5 | Assist on and off: the page labels assist notes as coming from a fake model; the app works with it off |
| 3.6 | `PHASE-4-PLAN.md`, `NEXT.md`, `DECISIONS.md`; stop |

## Exit criteria

As `IMPLEMENTATION_PLAN.md` Phase 3. Plus: no page or component writes an event except through a Phase 2 action; the
structure tests from Phase 2 still pass unchanged.

## Decisions for Shane (Phase 3)

1. **Evidence overlay.** (a) An SVG drawn from the manifest's boxes, with the PNG behind it when one was uploaded in this
   session (default; the bytes are never stored, D-045). (b) Boxes only, never the image.
2. **PNG hash.** (a) The server hashes the uploaded PNG and discards the bytes (default). (b) The browser hashes it and
   sends only the hash and size.
3. **Queue order ties.** (a) Oldest `check_recorded`, then submission id (default). (b) Legal queue first regardless of age.
4. **Rule-set editing.** (a) Upload a whole JSON document of the six parts, validated by `parseRules` (default). (b) A form
   per rule family.
