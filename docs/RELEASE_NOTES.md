# onbrand release notes

## Closure, 2026-12-11

A learning and portfolio project on synthetic data. **Not deployed; nobody has used it.** All four phases are merged
into `main` (last: PR #6, `0420bfe`).

### Closure artifacts

| Item | Where |
|---|---|
| Demo script | [`docs/DEMO.md`](DEMO.md) (Phase 4; every command run once against the dev database) |
| Exec brief, *onbrand in Brief* | https://claude.ai/artifact/L4u1YNbTRGwGXSKChPFHrJ (private until shared) |
| LinkedIn drafts in the Lab Intelligence Ledger | https://claude.ai/artifact/Ai5xKScgT2sWtqXRQ1ZA8i, posts **199** (AI: "I let AI flag a brand review. I didn't let it fail one.") and **200** (MarTech: "Most of a brand guide is arithmetic. We still enforce it by eye."), queued last, unposted |
| Cost review | `docs/onbrand/DECISIONS.md` D-084: 0 billable resources |
| Closeout note | [`docs/onbrand/CLOSEOUT.md`](onbrand/CLOSEOUT.md) |

### Gate, re-run for the brief (2026-12-11)

| Command | Printed |
|---|---|
| `npm run test:brand` | 7 files, 128 passed |
| `npm run brand:eval` | `77 cases, 77 match, 0 differ` |
| `npm run brand:lint` | `0 problems (14 files under src/lib/brand/)` |
| `npm run fixtures:check` | `0 problems (9 golden files match MANIFEST.json, fixtures/ committed)` |

The brief's two screenshots were taken from a production build (`build:test`, `start:test`) on the `seed:brand:test`
data: *Candle banner* (in review, a warning) and *Kettle claims banner, v1* (a refused one-word override in the trail).
No live verification applies: there is nothing deployed.
