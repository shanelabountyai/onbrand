# onbrand demo script

A click-through on seeded, synthetic data. Brindlewood Goods is an invented brand; every person, email and asset here is
made up. onbrand is not deployed: this runs on a laptop against a local Postgres. Anything that looks like model output
comes from a fixed fixture table standing in for a model, and the page labels it as that.

## Before you start (once)

| Step | Command | What it prints |
|---|---|---|
| 1 | `npm ci` | installs dependencies |
| 2 | `npm run db:setup` | creates and migrates the local dev and test databases (`onbrand_test: migrated`) |
| 3 | `npm run seed:demo` | the template's demo orgs (Acme Studio, Globex Labs); needed for `/demo` itself |
| 4 | `npm run seed:brand` | `Seeded Brindlewood Goods (/o/brindlewood), 9 new submissions, 9 in all`, then the four accounts and each submission's state |
| 5 | `npm run dev` | the app on `http://localhost:9300` |

`DEMO_MODE=1` must be set in `.env.local` (the name is in `.env.example`); without it `/demo` is a 404. Run
`npm run seed:brand` again at any time: it adds only what is missing (a second run prints `0 new submissions, 9 in all`).

## Accounts

All sign in from `http://localhost:9300/demo` with one click. No password, no email.

| Account | Workspace role | Desk role | Use it to show |
|---|---|---|---|
| `requester@brindlewood.example.com` | member | requester | submitting, resubmitting, seeing only your own submissions |
| `reviewer@brindlewood.example.com` | scorekeeper | reviewer | the brand queue, request changes, approve a warning |
| `legal@brindlewood.example.com` | scorekeeper | legal | the legal queue, override a legal failure with a reason |
| `manager@brindlewood.example.com` | owner | manager | publishing a rule set, setting desk roles |

## The seeded submissions

All events are dated 2026-12-08, the day the golden cases were written for (D-080). `npm run seed:brand` prints this list.

| Submission | State | What its trail shows |
|---|---|---|
| Mug banner, autumn | cleared | a clean check, cleared without review |
| Mug banner, holiday | approved | a warning (one discouraged word), approved by the reviewer |
| Gift set banner | cleared | changes requested, then resubmitted as version 2 and cleared |
| Kettle claims banner, v1 | overridden | a legal failure; a one-word override refused and recorded, then a written one accepted |
| Tea towel promo | changes requested | waiting on the requester |
| Spring teaser | withdrawn | withdrawn from draft |
| Kettle claims banner, v2 | in review | the legal queue |
| Candle banner | in review | the brand queue |
| Candle banner, winter | draft | not yet submitted |

`submitted` appears in every trail but never as a resting state: the check runs in the same step (D-082).

## Click-through

1. **Sign in as the reviewer.** Open "Brand desk", then "Review queue". Two queues, oldest check first: *Candle banner* in
   the brand queue, *Kettle claims banner, v2* in the legal queue.
   Say: the queue, state and verdict are worked out from the event log every time the page loads; none of them is stored.
2. **Open *Kettle claims banner, v2*.** The verdict, each rule's result with its reason, and the evidence boxes. Note
   there is no override button: a legal failure can be overridden only by legal.
   Say: the checks are pure functions on integers. The same facts, rules and day give byte-identical results.
3. **Open *Kettle claims banner, v1*** (from "Submissions"). Approved by override. In the trail, the first
   override is marked *Refused: reason too short* and stays in the log.
   Say: every event gets exactly one result code, and a refused event is still recorded. Nothing is edited or deleted;
   the database refuses it.
   Point at *matches the stored report hash*: the page re-ran the check under the rule set that judged it and got the
   same report.
4. **Open *Gift set banner*.** Version 2, cleared. The trail shows the change request and the resubmission.
5. **Sign in as the requester.** The submission list shows only their own. Open *Tea towel promo*, paste the clean
   manifest (the one in step 6), resubmit: it is cleared.
6. **Create a new one.** "New submission": an asset name, a layout manifest (JSON), optionally `fixtures/images/fs-01.png`.
   A manifest to paste is the `FS-01` case's `facts` in `fixtures/golden/submission.json`, minus `asset_id` and `today`.
   Save the draft, then "Submit for checks". The image shows behind the boxes in this tab only; the server keeps its
   hash, never the bytes (reload to see).
7. **Sign in as the manager.** "Rules": the version history and "Publish version". "Desk roles": each member's desk role,
   limited to what their workspace role allows.

## What to say before you are asked

- **The data is invented.** One invented brand, invented people, generated images. No real brand, asset or customer.
- **The rule values are illustrative.** Chosen so the PRD's worked examples can be checked by hand, not taken from a
  real brand guide.
- **Colour distance is squared RGB distance.** It does not model what a person perceives as the same colour; a
  perceptual metric needs non-integer maths, which the engine refuses by design.
- **The checks trust the layout manifest.** Nothing here reads a real design file or verifies the manifest against the
  image.
- **The copy rules match listed phrases**, in English ASCII text. No paraphrase, no language understanding.
- **The assist is a fake.** A fixed table keyed by asset; it can only add an advisory warning and can never fail an
  asset. It says nothing about how a real model would behave.
- **Not deployed, not used, not measured for accuracy.** The tests show that the 77 golden cases match
  (`npm run brand:eval`) and that the journeys above work in a production build (`npm run test:e2e`). They do not show
  the rules fit any real brand.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `/demo` is a 404 | `DEMO_MODE` is not `1` in `.env.local` | set it, restart `npm run dev` |
| `/demo` lists no Brindlewood accounts | the brand seed has not run against the dev database | `npm run seed:brand` |
| `Refusing a cloud database` | `DATABASE_URL` points at a hosted database | point it at the local Postgres; the seed never writes to a cloud database |
| Port 9300 in use | another dev server | `lsof -ti :9300` and stop it |
| A submission is missing its last step | a seed run was killed part-way | reseed into a fresh database (`npm run db:setup` on a new one) |
