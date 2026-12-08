# fixtures

`fixtures/golden/` holds the golden cases transcribed from `docs/onbrand/PRD.md` section 10, one JSON file per family,
plus `base-facts.json` and `MANIFEST.json` (the SHA-256 of each file's bytes). They were committed **before** any engine
code and are frozen: `npm run fixtures:check` fails if a file differs from the manifest or has an uncommitted change.
An expected value is never edited to make a test pass (CLAUDE.md, non-negotiable 9).

- Every case carries its PRD id. A case states only what the PRD states; a field the PRD is silent on is not asserted.
- A `rule` case calls one rule with `base-facts.json` plus the case's `facts`, which replaces whole top-level keys.
- Expected values are compared key by key: each key present in `expected` must equal the engine's value exactly.
- Brand, people and data are invented; every value is illustrative.
