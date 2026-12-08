# onbrand: Brand Compliance Checker. Product requirements

Status: **DRAFT for Shane's review**, written 2026-12-08 in an unattended scheduled run. `DECISIONS.md` outranks this
file where they differ. Every number below that is a rule value (a size, a tolerance, a band) is **illustrative**, chosen
so the examples can be worked by hand. None is a benchmark or a recommendation.

> onbrand is a learning and portfolio project. It is not deployed and nobody has used it. The brand in it ("Brindlewood
> Goods") is invented; no trademark search was run on the name. The AI assist runs on a fake model with fixed fixture
> responses and a template fallback: no model call, no API key, ever.

## At a glance

- **Who it is for.** Brand and marketing-operations reviewers, and the people who request creative from them. As a
  portfolio piece it is for hiring managers and Lab Intelligence clients who want to see how a brand rule becomes a
  checkable, explainable result. It is the vision side of the applied-AI track.
- **What was decided.** Rules are data. Every check that can be pure is a pure integer function with hand-derived golden
  cases. Anything that needs vision or language judgment sits behind a fake model with a template fallback and can only
  raise a warning, never fail an asset. A person decides every flagged item; every decision is an append-only event.
- **What was left out.** No real image analysis (layout is supplied as data, section 5.1), no live model, no real brand,
  no upload to storage, no email or chat notice, no deployment, no perceptual colour science, no non-English copy.
- **The complete journey.** A requester uploads creative with its channel and campaign, the checks run, a clean asset is
  cleared, a flagged one lands in a review queue, a reviewer approves, requests changes or overrides with a written
  reason, the requester resubmits, and the audit trail shows every step.
- **Why someone comes back in week three.** A reviewer would return for the queue and for the audit trail; a brand manager
  would return to change a rule and see which past results it would have changed. This is design intent. Nobody has used
  it, so there is no observation behind it.
- **Design.** A queue-first review desk. Every result is a word (pass, warn, fail), never colour alone, with the reason
  and the region it points at.

## 1. Personas

| Persona | Wants | Template role (default of Decision 1) | Desk profile |
|---|---|---|---|
| **Campaign requester** | Submit creative with channel and campaign, see what failed and why, resubmit | `member` | `requester` |
| **Marketing-ops reviewer** | Work the queue: approve, request changes, override with a reason | `scorekeeper` | `reviewer` |
| **Legal / claims reviewer** | Decide anything touching claims, disclaimers or banned words | `scorekeeper` | `legal` |
| **Brand manager** | Own the rule set, see queue age and outcomes, override non-legal failures | `admin` or `owner` | `manager` |

The template role is the security floor (what the platform lets a person do); the desk profile says what they do on the
desk. The pure lifecycle engine sees only the desk role (`requester`, `reviewer`, `legal`, `manager`, `system`).

## 2. Submission and review lifecycle

State is replayed from an append-only event log; it is never stored (non-negotiable 3 in `CLAUDE.md`).

States: `draft`, `submitted`, `in_review`, `changes_requested`, `cleared`, `approved`, `overridden`, `withdrawn`.
`cleared`, `approved`, `overridden` and `withdrawn` are terminal. Reopening a terminal item is a non-goal for v1.

| State | Event | Allowed actors | Next state |
|---|---|---|---|
| (none) | `created` | `requester` | `draft` |
| `draft` | `submitted` | owning `requester` | `submitted` |
| `draft`, `submitted`, `in_review`, `changes_requested` | `withdrawn` | owning `requester` | `withdrawn` |
| `submitted` | `check_recorded` | `system` | `cleared` if status `pass`, else `in_review` |
| `in_review` | `approved` | `reviewer`, `legal`, `manager`; only when check status is `warn` | `approved` |
| `in_review` | `changes_requested` (reason) | `reviewer`, `legal`, `manager` | `changes_requested` |
| `in_review` | `override_approved` (reason); only when check status is `fail` | `legal`, `manager`; only `legal` when `legal_failed` | `overridden` |
| `changes_requested` | `resubmitted` | owning `requester` | `submitted`, version + 1 |

Event payloads: `created {requester_id}`; `check_recorded {status, legal_failed}`; `changes_requested {reason}`;
`override_approved {reason}`. Every event carries `actor {id, role}`.

**One result code per event, closed set, first match wins in this order** (a new code needs a `DECISIONS.md` row first):

| # | Code | When |
|---|---|---|
| 1 | `REJECTED_UNKNOWN_EVENT` | the event type is not in the table |
| 2 | `REJECTED_BAD_STATE` | the event is not allowed from the current state (including any event before `created`, or after a terminal state) |
| 3 | `REJECTED_ROLE` | the actor's role is not allowed, or a requester event comes from someone who is not the owner (`requester_id`), or an override of a `legal_failed` item is not by `legal` |
| 4 | `REJECTED_SELF_REVIEW` | `approved`, `changes_requested` or `override_approved` where `actor.id` equals `requester_id` |
| 5 | `REJECTED_VERDICT` | `approved` when the check status is `fail`; `override_approved` when it is not `fail` |
| 6 | `REJECTED_REASON` | the trimmed reason is shorter than the minimum (`changes_requested` 10 characters, `override_approved` 20, illustrative) |
| 7 | `ACCEPTED` | none of the above |

A rejected event is still appended (with its code) and changes nothing. `seq` is the 1-based position in the log.
Reason length counts characters after trimming ASCII spaces; fixtures use ASCII only.

## 3. The rule set as data

Rule data lives in `config/brand/` (illustrative, Phase 1). No rule value is written in an engine. Rule order, used for
every list of results, is:

`LOGO-PRESENT`, `LOGO-ASPECT`, `LOGO-MIN-SIZE`, `LOGO-CLEAR-SPACE`, `COLOR-PALETTE`, `TYPE-FONT`, `TYPE-SIZE`,
`COPY-DISCLAIMER`, `COPY-BANNED`, `COPY-CLAIM`, `COPY-TONE`, `ASSIST-VISION`, `ASSIST-LANGUAGE`.

**Brand (invented):** Brindlewood Goods, a fictional maker of mugs and linens. Brand guide, all values illustrative:

| Key | Value |
|---|---|
| Logo master | 400 by 100 px (aspect 4:1) |
| Clear space | 5000 bp (50 %) of the placed logo's height, on every side |
| Palette (RGB) | `brindle-green` 31,94,66; `oat` 240,230,210; `ink` 20,24,28; `copper` 184,92,48; `white` 255,255,255 |
| Colour tolerance | match at squared distance at most 12 squared (144); near at most 30 squared (900); beyond that, off |
| Colour noise / fail share | a colour under 100 bp of pixels is noise; off colours totalling 500 bp or more fail |
| Aspect | deviation at most 200 bp passes, at most 500 bp warns, more fails |
| Size bands | a value at 10000 bp of its minimum passes; at 9000 bp or more warns; below fails |
| Fonts | heading `brindle serif`; body `brindle sans`; legal `brindle sans` or `brindle mono` |
| Banned phrases | B-001 `guaranteed`, B-002 `miracle`, B-003 `risk free`, B-004 `number one` |
| Claims | C-001 `clinically proven` accepts SUB-100; C-002 `sustainably sourced`, `responsibly sourced` accepts SUB-200 |
| Substantiations | SUB-100 valid through 2027-03-31; SUB-200 valid through 2026-12-31 |
| Disclaimers | D-001 offer `price_discount` needs `terms apply`; D-002 `sweepstakes` needs `no purchase necessary`; D-003 `sustainability` needs `see impact report for details` |
| Tone | discouraged words `amazing`, `revolutionary`, `cheap`, `hurry`; at most 1 exclamation mark; tone can only warn |

| Channel | Logo required | Min logo width (px) | Min text size (px) heading / body / legal |
|---|---|---|---|
| `web_banner` | yes | 120 | 24 / 14 / 10 |
| `social_post` | yes | 160 | 36 / 20 / 14 |
| `email_header` | no | 100 | 22 / 14 / 10 |

Rules are validated when loaded (zod): unknown channels, a missing minimum, an empty palette, duplicate ids, or a phrase
that tokenises to nothing are load errors, not check results.

## 4. Inputs and outputs

### 4.1 Submission facts (what the pure checks read)

```
Facts {
  asset_id: string, channel: string, today: "YYYY-MM-DD",
  campaign: { id, offer_types: string[], substantiation_ids: string[] },
  canvas: { w, h },                                  // positive integers, px
  logos: [ { id, bbox } ],
  elements: [ { id, bbox } ],                        // other layers: images, shapes
  text_runs: [ { id, role: heading|body|legal, font, size_px, bbox, text } ],
  copy_blocks: [ { id, role: heading|body|legal, text } ],   // copy with no position (an email body)
  colors: { raster: { w, h }, entries: [ { rgb: [r,g,b], px, bbox } ] },
  assist: { enabled: boolean, vision_key?: string, language_key?: string }
}
bbox = { x, y, w, h }   // integers, origin top-left, w and h positive, inside its canvas or raster
```

A **text unit** is a `copy_block` or a `text_run`; units are read in the order copy blocks (as listed) then text runs
(as listed). Facts that break these shapes are an **input error** (`INPUT_INVALID`, with the list of problems); no rule
runs. Facts that are well formed but make a rule inapplicable give status `na`.

### 4.2 Rule result

```
RuleResult { rule_id, status: pass|warn|fail|na, code, metrics: {name: integer},
             worst: string|null, evidence: Evidence[], advisory: boolean,
             source: null|"fake-model"|"template-fallback", note: string|null }
Evidence = { kind:"bbox", ref, bbox } | { kind:"text", ref, unit, start, end, matched }
         | { kind:"color", ref, rgb, px, bbox }
```

`start` and `end` are UTF-16 offsets into the unit's original text, `end` exclusive. `advisory` and `source` are set
only on the two assist rules. Reasons shown to people are rendered from `code` and `metrics` by templates in the
presentation layer; the golden cases freeze status, code, metrics, worst and evidence, not wording.

### 4.3 Verdict

`verdict = { status, counts: {pass,warn,fail,na}, needs_review, queue, legal_failed }`.
`status` is `fail` if any result is `fail`, else `warn` if any is `warn`, else `pass`; `na` counts nothing.
`needs_review` is true when status is not `pass`. `legal_failed` is true when any of `COPY-DISCLAIMER`, `COPY-BANNED`,
`COPY-CLAIM` is `fail`. `queue` is `null` when status is `pass`; else `"legal"` when any of those three rules is not
`pass` and not `na`; else `"brand"`.

## 5. The deterministic checks, defined exactly

**Arithmetic.** All values are integers. `idiv(a, b)` is floor division, defined for `a >= 0` and `b > 0`, and throws
otherwise. `ratio_bp(value, minimum) = idiv(value * 10000, minimum)`. `band(r, warn_bp)` is `pass` if `r >= 10000`,
`warn` if `r >= 10000 - warn_bp`, else `fail`. No float, no `Math.sqrt`, no `Date` in `src/lib/brand/`. Dates are
`YYYY-MM-DD` strings compared lexicographically (valid because they are zero padded).
When a rule finds several candidates, the **worst** is the lowest `ratio_bp` (or the worst status), ties going to the
first in input order.

### 5.1 Where the layout comes from

The pure checks never read pixels except through `histogramFromPixels`. Logo placement, other layers and text runs come
as data in `Facts`. v1 takes them from a layout manifest supplied with the upload (the kind of data a design-tool export
holds). A fake vision assist may *suggest* a placement for a reviewer to confirm; it never sets one (Decision 3).

### 5.2 `histogramFromPixels(w, h, rgb)`

`rgb` is a flat list of `w * h * 3` integers 0 to 255, row-major. Output entries, one per distinct colour, sorted by
`(r, g, b)` ascending, each `{rgb, px, bbox}` where `bbox` is the smallest rectangle holding every pixel of that colour.

### 5.3 LOGO-PRESENT

Not required for the channel: `na`, `LOGO_NOT_REQUIRED`. Required and no logo: `fail`, `LOGO_MISSING`. Otherwise `pass`,
`LOGO_PRESENT`. Metrics `{logos}`. The next three rules are `na` with code `LOGO_ABSENT` when there is no logo.

### 5.4 LOGO-ASPECT

Per logo, with master `mw` by `mh`: `deviation_bp = idiv(abs(w*mh - h*mw) * 10000, h*mw)`. At most 200 `pass`
(`ASPECT_OK`); at most 500 `warn` (`ASPECT_WARN`); else `fail` (`ASPECT_FAIL`). Worst logo is the largest deviation.
Metrics `{deviation_bp}`. Evidence on warn and fail: the logo's bbox.

### 5.5 LOGO-MIN-SIZE

Per logo, `ratio = ratio_bp(bbox.w, channel.min_logo_width_px)`, banded with `warn_bp` 1000: `SIZE_OK`, `SIZE_NEAR`,
`SIZE_SMALL`. Worst logo is the lowest ratio. Metrics `{width, min, ratio_bp}`. Evidence on warn and fail: that logo's bbox.

### 5.6 LOGO-CLEAR-SPACE

For each logo: `required = idiv(bbox.h * 5000, 10000)`. Candidates: the four canvas margins, in the order left, top,
right, bottom (`x`, `y`, `W - x - w`, `H - y - h`), then each obstacle in the order `elements`, `text_runs`, other
logos. An obstacle's gap is `max(gx, gy)` where `gx = max(o.x - (l.x + l.w), l.x - (o.x + o.w))` and `gy` likewise on y;
a negative gap means overlap. This equals "the obstacle intersects the logo box grown by `required` on every side with
positive area" being false exactly when the gap is at least `required`.
`worst_gap` is the smallest candidate (first wins ties). `ratio = 10000` if `required = 0`, else `0` if
`worst_gap <= 0`, else `idiv(worst_gap * 10000, required)`; banded with `warn_bp` 1000: `SPACE_OK`, `SPACE_NEAR`,
`SPACE_TIGHT`. Across logos the lowest ratio is reported. Metrics `{required_px, worst_gap_px, ratio_bp}`; `worst` is
`canvas_left`, `canvas_top`, `canvas_right`, `canvas_bottom` or `element:<id>`. Evidence on warn and fail: the logo's
bbox for a canvas margin, the obstacle's bbox for an obstacle; `ref` is the logo or obstacle id.

### 5.7 COLOR-PALETTE

`total = sum(px)` must equal `raster.w * raster.h` (else input error). An entry is **noise** if
`idiv(px * 10000, total) < 100`, and is then ignored except in `noise_px`. For every other entry find the palette colour
with the least squared distance `d2 = (r-r')^2 + (g-g')^2 + (b-b')^2` (ties to the earlier palette entry). `d2 <= 144`
**match**; `d2 <= 900` **near**; else **off**. `off_bp = idiv(off_px * 10000, total)`,
`near_bp = idiv(near_px * 10000, total)`.
`off_bp >= 500`: `fail`, `PALETTE_OFF_MAJOR`. Else any off: `warn`, `PALETTE_OFF_MINOR`. Else any near: `warn`,
`PALETTE_NEAR`. Else `pass`, `PALETTE_OK`. Metrics `{total_px, match_px, near_px, off_px, noise_px, off_bp, near_bp}`.
Evidence on warn and fail: one `color` item per near or off entry, in histogram order, `ref` the nearest palette id.

### 5.8 TYPE-FONT and TYPE-SIZE

A font name is **normalised** by lowercasing ASCII letters, trimming and collapsing runs of spaces to one. No text runs:
`na`, `NO_TEXT_RUNS`. `TYPE-FONT`: any run whose normalised font is not in its role's list: `fail`, `FONT_DISALLOWED`;
else `pass`, `FONT_OK`. Metrics `{runs_checked, runs_bad}`; evidence is each bad run's bbox.
`TYPE-SIZE`: per run `ratio_bp(size_px, channel.min_size_px[role])`, banded with `warn_bp` 1000: `TSIZE_OK`,
`TSIZE_NEAR`, `TSIZE_SMALL`; worst run is the lowest ratio. Metrics `{size_px, min_px, ratio_bp}`; evidence on warn and
fail is that run's bbox.

### 5.9 Text matching (all copy rules)

**Tokens** are maximal runs of ASCII letters and digits in the original text; every other character, including accented
letters, apostrophes and hyphens, separates tokens. Tokens are compared in lowercase. A **phrase** is its own tokens;
a **match** is the same tokens contiguous in one unit, found by scanning left to right, non-overlapping, and
reported as `start` (offset of the first token), `end` (offset after the last token) and `matched` (the lowercase tokens
joined by one space). Matching is by whole token, never by substring ("unguaranteed" does not match "guaranteed").
The limit (English, ASCII only) is Decision 7.

### 5.10 COPY-DISCLAIMER

Applicable disclaimers are those whose `offer_types` intersect the campaign's. None: `na`, `DISCLAIMER_NOT_REQUIRED`.
For each, find matches in all units: found in a `legal` unit counts as **found**; only in other units, **wrong role**;
nowhere, **missing**. Any missing: `fail`, `DISCLAIMER_MISSING`. Else any wrong role: `warn`, `DISCLAIMER_WRONG_ROLE`.
Else `pass`, `DISCLAIMER_OK`. Metrics `{required, found, wrong_role, missing}`. Evidence, in disclaimer order: the first
legal match, else the first non-legal match, else nothing.

### 5.11 COPY-BANNED

All matches of all banned phrases, in unit order then offset. Any: `fail`, `BANNED_FOUND`; none: `pass`, `BANNED_NONE`.
Metrics `{matches, distinct_phrases}`. Evidence: every match, `ref` the phrase id.

### 5.12 COPY-CLAIM

Every match of a claim phrase is judged by its claim: **substantiated** if the campaign lists an accepted id whose
`valid_through >= today`; else **expired** if it lists an accepted id that is past; else **unsubstantiated**. Any
unsubstantiated: `fail`, `CLAIM_UNSUBSTANTIATED`; else any expired: `fail`, `CLAIM_EXPIRED`; else any: `pass`,
`CLAIM_SUBSTANTIATED`; none: `pass`, `CLAIM_NONE`. Metrics `{matches, unsubstantiated, expired, substantiated}`.
Evidence: every match, `ref` the claim id. A substantiated claim passes the machine; it is still the legal reviewer's
call whether the evidence supports it (Not verified).

### 5.13 COPY-TONE

`discouraged` is the count of discouraged-word matches across units; `exclamations` is the count of `!` characters.
`discouraged > 0`: `warn`, `TONE_WORDS`. Else `exclamations > 1`: `warn`, `TONE_EXCLAIM`. Else `pass`, `TONE_OK`.
Tone never fails. Metrics `{discouraged, exclamations}`. Evidence: every discouraged word (`ref` `TONE-WORD`); and, only
when `exclamations > 1`, every `!` as a one-character span (`ref` `TONE-EXCLAIM`).

## 6. The fake assist and its fallback

`ASSIST-VISION` (is the logo on a busy background, recoloured, or crowded by imagery) and `ASSIST-LANGUAGE` (does the
copy read on-voice) need judgment. They go through `ModelPort`; the only implementation in this repository is
`FakeModel`, which looks `vision_key` or `language_key` up in a fixture table (`config/brand/assist-fixtures.json`) and
returns that fixed response. There is no provider SDK, no key and no network call, locally or in CI.

- Assist disabled: both rules `na`, `ASSIST_OFF`.
- A fixture response is valid only as `{verdict: "no_concern" | "concern", note: string up to 280 characters, region?: bbox}`.
  `no_concern`: `pass`, `ASSIST_NO_CONCERN`. `concern`: `warn`, `ASSIST_CONCERN`, evidence the region if any.
- No key, an unknown key, or an invalid response (including a verdict of `fail`, which the model may not give):
  **template fallback**: `warn`, `ASSIST_FALLBACK` (no fixture) or `ASSIST_INVALID_RESPONSE`, `source: "template-fallback"`,
  with the fixed note for that rule.
- Always `advisory: true`. An assist result can never be `fail` and never changes another rule's result. A `pass` here
  means "the fixture raised no concern", and the interface says so; it is not an assessment of the asset.

Fixture table (illustrative text): `fx-vision-ok` and `fx-language-ok` give `no_concern` with note
"Fixture response: no concern raised."; `fx-vision-concern` gives `concern`, note "Fixture response: logo sits over a
busy photo region.", region `{x:40,y:40,w:220,h:70}`; `fx-language-concern` gives `concern`, note "Fixture response:
the headline reads pushy for this brand voice."; `fx-bad-verdict` gives verdict `fail`. Fallback notes: vision
"Automated visual review unavailable; a person should look at this asset."; language "Automated language review
unavailable; a person should read this copy."

## 7. Review queue

A flagged item is a request in state `in_review`. The queue lists them oldest first by the `check_recorded` event, by
queue (`brand`, `legal`). Each row shows the asset, channel, campaign, verdict, the failing rules with reason and
evidence region, and only the actions the lifecycle would accept for the viewer. A reviewer cannot work their own
submission (code 4). A `fail` cannot be plainly approved; it needs an override with a written reason (code 5, 6).

## 8. Audit trail

Every event is a row: `seq`, `at` (supplied by the caller from the clock, never read inside an engine), actor id and
role, type, payload, result code, and for `check_recorded` the rule-set version and a SHA-256 of the canonical report.
No code edits or deletes an event (from Phase 2 a database trigger refuses it). The trail page shows rejected events too.

## 9. Roles mapped to the template

The template's four roles (`owner`, `admin`, `member`, `scorekeeper`) are unchanged and template-owned. The mapping is
section 1. Phase 2 stores a clone-owned desk profile per member. `scorekeeper` carries `results.write`, which the
template checks nowhere in core, so reviewing needs the desk profile as well as the role.

## 10. Worked examples (golden cases)

Each case is a call of one pure function. Inputs not stated are not read by that rule. Arithmetic is shown. These are
transcribed into `fixtures/golden/` **before** any engine code (Phase 1), and then frozen. Authorship: derived with the
arithmetic shown, then recomputed independently by a throwaway script in the author's scratch space (not committed); all
values agreed. The Phase 1 Python oracle is a further, committed check.

Shorthand: `ev=[]` is empty evidence; `bb(x,y,w,h)` is a bbox.

### 10.1 LOGO-PRESENT

| Id | Input | Expected |
|---|---|---|
| LP-01 | `web_banner`, `logos=[]` | `fail`, `LOGO_MISSING`, `{logos:0}`, ev=[] |
| LP-02 | `web_banner`, one logo | `pass`, `LOGO_PRESENT`, `{logos:1}`, ev=[] |
| LP-03 | `email_header`, `logos=[]` | `na`, `LOGO_NOT_REQUIRED`, `{logos:0}` |
| LP-04 | `LOGO-MIN-SIZE` with `logos=[]` | `na`, `LOGO_ABSENT`, `{}` |

### 10.2 LOGO-MIN-SIZE (`web_banner`, minimum 120)

| Id | Logo width | Arithmetic | Expected |
|---|---|---|---|
| LS-01 | 120 | `idiv(1 200 000, 120)` = 10000 | `pass`, `SIZE_OK`, `{width:120,min:120,ratio_bp:10000}` |
| LS-02 | 110 | `idiv(1 100 000, 120)` = 9166 (9166.67), at least 9000 | `warn`, `SIZE_NEAR`, `{110,120,9166}`, ev=[bbox of logo-1] |
| LS-03 | 108 | `idiv(1 080 000, 120)` = 9000, at least 9000 | `warn`, `SIZE_NEAR`, `{108,120,9000}` |
| LS-04 | 107 | `idiv(1 070 000, 120)` = 8916 (8916.67), below 9000 | `fail`, `SIZE_SMALL`, `{107,120,8916}` |
| LS-05 | `social_post` (min 160), logos `logo-1` width 200, `logo-2` width 150 | 200: `idiv(2 000 000, 160)` = 12500; 150: `idiv(1 500 000, 160)` = 9375 | `warn`, `SIZE_NEAR`, `{150,160,9375}`, ev=[bbox of logo-2] |

Logo bboxes for LS-01 to LS-04: `logo-1` = `bb(50,50,W,50)` with `W` the width above; LS-05: `logo-1` `bb(50,50,200,50)`,
`logo-2` `bb(400,50,150,50)`.

### 10.3 LOGO-ASPECT (master 400 by 100)

| Id | Logo w by h | Arithmetic | Expected |
|---|---|---|---|
| LA-01 | 200 by 50 | `200*100=20000`; `50*400=20000`; diff 0 | `pass`, `ASPECT_OK`, `{deviation_bp:0}` |
| LA-02 | 200 by 51 | `20000` vs `20400`; diff 400; `idiv(4 000 000, 20400)` = 196 | `pass`, `ASPECT_OK`, `{196}` |
| LA-03 | 200 by 52 | `20000` vs `20800`; diff 800; `idiv(8 000 000, 20800)` = 384 | `warn`, `ASPECT_WARN`, `{384}`, ev=[logo bbox] |
| LA-04 | 200 by 55 | `20000` vs `22000`; diff 2000; `idiv(20 000 000, 22000)` = 909 | `fail`, `ASPECT_FAIL`, `{909}` |
| LA-05 | 210 by 50 | `21000` vs `20000`; diff 1000; `idiv(10 000 000, 20000)` = 500, at most 500 | `warn`, `ASPECT_WARN`, `{500}` |

Logo bbox is `bb(50,50,w,h)` as above.

### 10.4 LOGO-CLEAR-SPACE (canvas 1000 by 500, logo `logo-1`)

Logo is `bb(X,50,200,50)`; `required = idiv(50*5000, 10000)` = 25. Margins: left `X`, top 50, right `1000-X-200`,
bottom `500-100` = 400.

| Id | X | Obstacle | Gaps | Ratio | Expected |
|---|---|---|---|---|---|
| LC-01 | 50 | `t` `bb(300,40,300,60)` | `gx=max(300-250, 50-600)=50`; `gy=max(40-100, 50-100)=-50`; gap 50. Candidates 50,50,750,400,50; first minimum is left | `idiv(500 000, 25)` = 20000 | `pass`, `SPACE_OK`, `{25,50,20000}`, worst `canvas_left`, ev=[] |
| LC-02 | 23 | same | left 23; obstacle `gx=300-223=77`, gap 77 | `idiv(230 000, 25)` = 9200 | `warn`, `SPACE_NEAR`, `{25,23,9200}`, worst `canvas_left`, ev=[bbox of logo, ref `logo-1`] |
| LC-03 | 22 | same | left 22 | `idiv(220 000, 25)` = 8800 | `fail`, `SPACE_TIGHT`, `{25,22,8800}`, worst `canvas_left` |
| LC-04 | 50 | `e` `bb(260,60,100,30)` | `gx=max(260-250, 50-360)=10`; `gy=max(60-100, 50-90)=-40`; gap 10; others 50,50,750,400 | `idiv(100 000, 25)` = 4000 | `fail`, `SPACE_TIGHT`, `{25,10,4000}`, worst `element:e`, ev=[bbox of `e`, ref `e`] |
| LC-05 | 50 | `e` `bb(200,60,100,30)` | `gx=max(200-250, 50-300)=-50`; `gy=max(60-100, 50-90)=-40`; gap -40 | gap not above 0, so 0 | `fail`, `SPACE_TIGHT`, `{25,-40,0}`, worst `element:e` |
| LC-06 | 50 | `e` `bb(260,130,50,20)` | `gx=10`; `gy=max(130-100, 50-150)=30`; gap 30 (corner outside the grown box: it ends at y 125) | `idiv(300 000, 25)` = 12000 | `pass`, `SPACE_OK`, `{25,30,12000}`, worst `element:e`, ev=[] |
| LC-07 | 50 | `e` `bb(260,110,50,20)` | `gx=10`; `gy=110-100=10`; gap 10 (the corner enters the grown box, which reaches x 275 and y 125) | `idiv(100 000, 25)` = 4000 | `fail`, `SPACE_TIGHT`, `{25,10,4000}`, worst `element:e` |

### 10.5 COLOR-PALETTE (raster 100 by 100, total 10000, `B`=31,94,66, `O`=240,230,210, `W`=255,255,255, `M`=200,40,200)

Bboxes in the raster; for these cases entry bboxes are listed below and are copied into evidence.

| Id | Entries (px) | Distances and shares | Expected |
|---|---|---|---|
| CP-01 | `B` 6000, `O` 3000, `W` 1000 | all `d2 = 0`: match | `pass`, `PALETTE_OK`, `{10000,10000,0,0,0,0,0}`, ev=[] |
| CP-02 | `(40,100,72)` 6000, `O` 4000 | to `B`: `9²+6²+6² = 81+36+36 = 153`; 144 < 153 <= 900 near; `O` exact. `near_bp = idiv(60 000 000, 10000)` = 6000 | `warn`, `PALETTE_NEAR`, `{10000,4000,6000,0,0,0,6000}`, ev=[color item for `(40,100,72)`, ref `brindle-green`] |
| CP-03 | `(43,94,66)` 5000, `ink` (20,24,28) 5000 | `12²+0+0 = 144`: at most 144, match | `pass`, `PALETTE_OK`, `{10000,10000,0,0,0,0,0}` |
| CP-04 | `(44,94,66)` 5000, `ink` 5000 | `13² = 169`: near. `near_bp` 5000 | `warn`, `PALETTE_NEAR`, `{10000,5000,5000,0,0,0,5000}` |
| CP-05 | `B` 5400, `O` 4000, `M` 600 | `M` to `B` 49433; `O` 37800; `ink` 62240; `copper` `16²+52²+152² = 256+2704+23104 = 26064`; `white` 52275. Nearest `copper`, 26064 > 900: off. Share `idiv(6 000 000, 10000)` = 600, at least 100. `off_bp = 600`, at least 500 | `fail`, `PALETTE_OFF_MAJOR`, `{10000,9400,0,600,0,600,0}`, ev=[color `M`, 600 px, ref `copper`] |
| CP-06 | `B` 5600, `O` 4000, `M` 400 | `M` off; `off_bp = idiv(4 000 000, 10000)` = 400, under 500 | `warn`, `PALETTE_OFF_MINOR`, `{10000,9600,0,400,0,400,0}` |
| CP-07 | `B` 5950, `O` 4000, `M` 50 | `M` share `idiv(500 000, 10000)` = 50, under 100: noise | `pass`, `PALETTE_OK`, `{10000,9950,0,0,50,0,0}`, ev=[] |

Entry bboxes: for CP-02 `bb(0,0,100,60)` for the near colour and `bb(0,60,100,40)` for `O`; for CP-05 and CP-06 `M`
is `bb(0,0,100,6)` (CP-06: `bb(0,0,100,4)`) with `B` and `O` filling the rest as `bb(0,6,100,54)` and `bb(0,60,100,40)`
(CP-06: `bb(0,4,100,56)`); other cases use `bb(0,0,100,100)` for each colour, which the rule does not read when the
entry is not near or off.

| Id | Input | Expected |
|---|---|---|
| HG-01 | 4 by 4 grid, rows top to bottom: `B B B B` / `B B M M` / `B B O O` / `B O O B` (flat RGB, row-major) | entries `[{rgb:(31,94,66), px:10, bbox bb(0,0,4,4)}, {rgb:(200,40,200), px:2, bbox bb(2,1,2,1)}, {rgb:(240,230,210), px:4, bbox bb(1,2,3,2)}]`. Count: row 0 has 4 `B`; row 1 has 2 `B`, 2 `M`; row 2 has 2 `B`, 2 `O`; row 3 has 2 `B`, 2 `O`. `B` spans x 0 to 3, y 0 to 3; `M` is x 2 to 3 on y 1; `O` is x 2,3 on y 2 and x 1,2 on y 3 |
| CP-08 | the HG-01 histogram, raster 4 by 4 | total 16; `M` share `idiv(20 000, 16)` = 1250, significant; off; `off_bp = idiv(20 000, 16)` = 1250 at least 500. `B` and `O` exact. Expected `fail`, `PALETTE_OFF_MAJOR`, `{16,14,0,2,0,1250,0}`, ev=[color `M`, 2 px, `bb(2,1,2,1)`, ref `copper`] |

### 10.6 TYPE-FONT and TYPE-SIZE (`web_banner`)

| Id | Runs | Expected |
|---|---|---|
| TF-01 | `h1` heading "Brindle Serif"; `b1` body "  brindle   SANS " | `pass`, `FONT_OK`, `{runs_checked:2, runs_bad:0}` |
| TF-02 | `h1` heading "Brindle Serif"; `b1` body "Helvetica" at `bb(300,120,400,40)` | `fail`, `FONT_DISALLOWED`, `{2,1}`, ev=[bbox of `b1`] |
| TF-03 | `h1` heading "Brindle Mono" at `bb(300,40,300,60)`; `l1` legal "Brindle Mono" | heading may not use mono: `fail`, `FONT_DISALLOWED`, `{2,1}`, ev=[bbox of `h1`] (the legal run is allowed mono) |
| TF-04 | `text_runs=[]` | `na`, `NO_TEXT_RUNS`, `{runs_checked:0, runs_bad:0}` |
| TS-01 | `h1` 24, `b1` 14, `l1` 10 | ratios 10000, 10000, 10000; worst is the first, `h1`: `pass`, `TSIZE_OK`, `{24,24,10000}` |
| TS-02 | `h1` 24, `b1` 13, `l1` 10 | `b1`: `idiv(130 000, 14)` = 9285: warn. `pass`/`warn`/`pass`: `warn`, `TSIZE_NEAR`, `{13,14,9285}`, ev=[bbox of `b1`] |
| TS-03 | `h1` 24, `b1` 13, `l1` 9 | `b1` 9285; `l1`: `idiv(90 000, 10)` = 9000, at least 9000: warn; lowest is `l1`: `warn`, `TSIZE_NEAR`, `{9,10,9000}`, ev=[bbox of `l1`] |
| TS-04 | `h1` 24, `b1` 14, `l1` 8 | `l1`: `idiv(80 000, 10)` = 8000: fail: `fail`, `TSIZE_SMALL`, `{8,10,8000}` |

Run bboxes: `h1` `bb(300,40,300,60)`, `b1` `bb(300,120,400,40)`, `l1` `bb(50,450,400,30)`.

### 10.7 COPY-DISCLAIMER

| Id | Input | Expected |
|---|---|---|
| CD-01 | offers `[price_discount]`; unit `t1` legal "Terms apply. See store." | match tokens `terms apply` at offsets 0 to 11. `pass`, `DISCLAIMER_OK`, `{1,1,0,0}`, ev=[text `t1` 0..11 "terms apply" ref D-001] |
| CD-02 | offers `[price_discount]`; units `h1` heading "Save big", `l1` legal "Photo is illustrative." | no match: `fail`, `DISCLAIMER_MISSING`, `{1,0,0,1}`, ev=[] |
| CD-03 | offers `[price_discount]`; unit `b1` body "Terms apply to all orders" | match in a body unit only: `warn`, `DISCLAIMER_WRONG_ROLE`, `{1,0,1,0}`, ev=[text `b1` 0..11 "terms apply" ref D-001] |
| CD-04 | offers `[]` | `na`, `DISCLAIMER_NOT_REQUIRED`, `{0,0,0,0}` |
| CD-05 | offers `[price_discount, sweepstakes]`; unit `l1` legal "TERMS APPLY. No purchase necessary." | `TERMS APPLY` is 11 characters, offsets 0 to 11; the full stop is 11, the space 12, `No` starts at 13; `No purchase necessary` is 2+1+8+1+9 = 21 characters, so 13 to 34. `pass`, `DISCLAIMER_OK`, `{2,2,0,0}`, ev=[text `l1` 0..11 "terms apply" D-001; text `l1` 13..34 "no purchase necessary" D-002] |

### 10.8 COPY-BANNED

| Id | Input | Expected |
|---|---|---|
| CB-01 | `h1` heading "Guaranteed to love it" | `fail`, `BANNED_FOUND`, `{1,1}`, ev=[text `h1` 0..10 "guaranteed" B-001] |
| CB-02 | `b1` body "A risk-free trial. Truly risk free!" | tokens `a risk free trial truly risk free`; `risk-free`: A=0, space=1, `risk` 2..5, `-`=6, `free` 7..10, so 2 to 11; second: `risk` 25..29, space 29, `free` 30..34, so 25 to 34. `fail`, `BANNED_FOUND`, `{2,1}`, ev=[`b1` 2..11 "risk free" B-003; `b1` 25..34 "risk free" B-003] |
| CB-03 | `b1` body "Warm mugs for cold mornings" | `pass`, `BANNED_NONE`, `{0,0}`, ev=[] |
| CB-04 | `b1` body "Unguaranteed results are not a thing" | token `unguaranteed` is not `guaranteed`: `pass`, `BANNED_NONE`, `{0,0}` |

### 10.9 COPY-CLAIM

| Id | Input | Expected |
|---|---|---|
| CC-01 | `b1` body "Clinically proven comfort"; ids `[]`; today 2026-12-08 | `clinically` 10 + space + `proven` 6 = 17. `fail`, `CLAIM_UNSUBSTANTIATED`, `{1,1,0,0}`, ev=[`b1` 0..17 "clinically proven" C-001] |
| CC-02 | same text; ids `[SUB-100]`; today 2026-12-08 | `2027-03-31 >= 2026-12-08`. `pass`, `CLAIM_SUBSTANTIATED`, `{1,0,0,1}`, ev=[same match] |
| CC-03 | `b1` "Sustainably sourced cotton"; ids `[SUB-200]`; today 2027-01-05 | `2026-12-31 < 2027-01-05`: expired. `fail`, `CLAIM_EXPIRED`, `{1,0,1,0}`, ev=[`b1` 0..19 "sustainably sourced" C-002] (`sustainably` 11 + 1 + `sourced` 7 = 19) |
| CC-04 | same text and ids; today 2026-12-31 | `2026-12-31 >= 2026-12-31`: valid. `pass`, `CLAIM_SUBSTANTIATED`, `{1,0,0,1}`, same evidence |
| CC-05 | same text; ids `[SUB-100]`; today 2026-12-08 | SUB-100 is not accepted for C-002: `fail`, `CLAIM_UNSUBSTANTIATED`, `{1,1,0,0}` |
| CC-06 | `b1` "Soft cotton" | `pass`, `CLAIM_NONE`, `{0,0,0,0}`, ev=[] |

### 10.10 COPY-TONE

| Id | Input | Expected |
|---|---|---|
| CT-01 | `h1` heading "An amazing, revolutionary mug!" | `amazing` 3..10; the comma is 10, the space 11; `revolutionary` (13 letters) 12..25; one `!`, not above 1. `warn`, `TONE_WORDS`, `{2,1}`, ev=[`h1` 3..10 "amazing" TONE-WORD; `h1` 12..25 "revolutionary" TONE-WORD] |
| CT-02 | `b1` body "Warm mugs. Great gifts! Cozy nights!" | no discouraged word; `!` at offsets 22 and 35. `warn`, `TONE_EXCLAIM`, `{0,2}`, ev=[`b1` 22..23 "!" TONE-EXCLAIM; `b1` 35..36 "!" TONE-EXCLAIM] |
| CT-03 | `b1` body "Warm mugs for cold mornings." | `pass`, `TONE_OK`, `{0,0}`, ev=[] |
| CT-04 | `h1` heading "Hurry in today" | `hurry` 0..5. `warn`, `TONE_WORDS`, `{1,0}`, ev=[`h1` 0..5 "hurry" TONE-WORD] |

### 10.11 Assist (`ASSIST-VISION` unless stated)

| Id | Input | Expected |
|---|---|---|
| AS-01 | enabled, `vision_key=fx-vision-ok` | `pass`, `ASSIST_NO_CONCERN`, advisory, source `fake-model`, note "Fixture response: no concern raised.", ev=[] |
| AS-02 | enabled, `fx-vision-concern` | `warn`, `ASSIST_CONCERN`, source `fake-model`, note as fixture, ev=[bbox `40,40,220,70` ref `assist`] |
| AS-03 | enabled, `vision_key=fx-missing` | `warn`, `ASSIST_FALLBACK`, source `template-fallback`, note "Automated visual review unavailable; a person should look at this asset." |
| AS-04 | enabled, `fx-bad-verdict` | the fixture's verdict `fail` is invalid: `warn`, `ASSIST_INVALID_RESPONSE`, source `template-fallback`, same note as AS-03 |
| AS-05 | disabled | both assist rules `na`, `ASSIST_OFF`, source null, note null |
| AS-06 | `ASSIST-LANGUAGE`, enabled, `fx-language-concern` | `warn`, `ASSIST_CONCERN`, `fake-model`, note "Fixture response: the headline reads pushy for this brand voice.", ev=[] |

### 10.12 Verdict

| Id | Rule statuses in rule order | Expected |
|---|---|---|
| VD-01 | pass, pass, **warn** (LOGO-MIN-SIZE), pass, pass, pass, pass, na (COPY-DISCLAIMER), pass, pass, pass, pass, pass | counts `{pass:11,warn:1,fail:0,na:1}`; `warn`; `needs_review` true; `legal_failed` false; queue `brand` (the warn is not a legal rule) |
| VD-02 | LOGO-CLEAR-SPACE **fail**, COPY-CLAIM **fail**, COPY-TONE **warn**, others pass (13 results, no na) | counts `{pass:10,warn:1,fail:2,na:0}`; `fail`; `legal_failed` true (COPY-CLAIM); queue `legal` |
| VD-03 | all pass, ASSIST-VISION and ASSIST-LANGUAGE `na` | counts `{pass:11,warn:0,fail:0,na:2}`; `pass`; `needs_review` false; queue `null`; `legal_failed` false |
| VD-04 | COPY-DISCLAIMER **warn**, others pass | `warn`; `legal_failed` false; queue `legal` (a legal rule is not pass) |

### 10.13 Full submissions

**FS-01** (`web_banner`): campaign `cmp-1`, offers `[]`, ids `[]`, today 2026-12-08; canvas 1000 by 500; logo `logo-1`
`bb(50,50,200,50)`; no elements; text runs `t-head` heading "Brindle Serif" 28 px `bb(300,40,300,60)` "Warm mornings,
simply made"; `t-body` body "Brindle Sans" 16 px `bb(300,120,400,40)` "Small-batch mugs for slow starts.";
`t-legal` legal "Brindle Sans" 11 px `bb(50,450,400,30)` "Photo is illustrative."; no copy blocks; colours raster 100 by
100: `B` 6000 `bb(0,0,100,60)`, `O` 3000 `bb(0,60,100,30)`, `W` 1000 `bb(0,90,100,10)`; assist enabled with
`fx-vision-ok`, `fx-language-ok`.

| Rule | Status | Code | Metrics and notes |
|---|---|---|---|
| LOGO-PRESENT | pass | `LOGO_PRESENT` | `{logos:1}` |
| LOGO-ASPECT | pass | `ASPECT_OK` | `{deviation_bp:0}` |
| LOGO-MIN-SIZE | pass | `SIZE_OK` | `{200,120, idiv(2 000 000,120) = 16666}` |
| LOGO-CLEAR-SPACE | pass | `SPACE_OK` | required 25; margins 50, 50, 750, 400; `t-head` gap 50; `t-body` `gx=50`, `gy=120-100=20`, gap 50; `t-legal` `gx=max(50-250, 50-450)=-200`, `gy=max(450-100, 50-480)=350`, gap 350. Worst 50, first is left. `{25,50,20000}`, worst `canvas_left` |
| COLOR-PALETTE | pass | `PALETTE_OK` | `{10000,10000,0,0,0,0,0}` |
| TYPE-FONT | pass | `FONT_OK` | `{3,0}` |
| TYPE-SIZE | pass | `TSIZE_OK` | ratios 11666 (`idiv(280 000,24)`), 11428 (`idiv(160 000,14)`), 11000; lowest is `t-legal`: `{11,10,11000}` |
| COPY-DISCLAIMER | na | `DISCLAIMER_NOT_REQUIRED` | `{0,0,0,0}` |
| COPY-BANNED | pass | `BANNED_NONE` | `{0,0}` |
| COPY-CLAIM | pass | `CLAIM_NONE` | `{0,0,0,0}` |
| COPY-TONE | pass | `TONE_OK` | `{0,0}` |
| ASSIST-VISION | pass | `ASSIST_NO_CONCERN` | `fake-model` |
| ASSIST-LANGUAGE | pass | `ASSIST_NO_CONCERN` | `fake-model` |

Verdict: counts `{pass:12,warn:0,fail:0,na:1}`, status `pass`, `needs_review` false, queue `null`, `legal_failed` false.

**FS-02**: FS-01 with offers `[price_discount]`, `t-head` text "Clinically proven, amazing mornings!", ids `[]`.
Rules 1 to 7 and 12 to 13 are unchanged (the heading text is not read by them; the run's bbox, font and size are the
same). `COPY-DISCLAIMER`: `terms apply` is nowhere: `fail`, `DISCLAIMER_MISSING`, `{1,0,0,1}`. `COPY-BANNED`: pass,
`BANNED_NONE`. `COPY-CLAIM`: `clinically proven` at 0..17, no ids: `fail`, `CLAIM_UNSUBSTANTIATED`, `{1,1,0,0}`,
ev=[`t-head` 0..17 C-001]. `COPY-TONE`: `Clinically proven,` is 17 characters, the comma is 17, the space 18, so
`amazing` is 19..26; one `!`, not above 1: `warn`, `TONE_WORDS`, `{1,1}`, ev=[`t-head` 19..26 "amazing" TONE-WORD].
Verdict: statuses are 10 pass, 1 warn, 2 fail, 0 na; `fail`; `legal_failed` true; queue `legal`.

### 10.14 Lifecycle

Actors: `u-req` requester (the owner), `u-rev` reviewer, `u-leg` legal, `u-mgr` manager, `sys` system. Each event is
listed as `actor: type (payload) -> code`.

| Id | Events and expected codes | Final |
|---|---|---|
| LF-01 | 1 `u-req`: created -> ACCEPTED; 2 `u-req`: submitted -> ACCEPTED; 3 `sys`: check_recorded (pass, legal_failed false) -> ACCEPTED | `cleared`, version 1 |
| LF-02 | 1, 2 as LF-01; 3 `sys`: check_recorded (warn, false) -> ACCEPTED; 4 `u-rev`: approved -> ACCEPTED | `approved`, version 1 |
| LF-03 | 1, 2 as LF-01; 3 `sys`: check_recorded (fail, true) -> ACCEPTED; 4 `u-rev`: approved -> REJECTED_VERDICT; 5 `u-mgr`: override_approved ("Legal accepts the evidence on file") -> REJECTED_ROLE (legal failure needs `legal`); 6 `u-leg`: override_approved ("Short") -> REJECTED_REASON (5 < 20); 7 `u-leg`: override_approved ("Claim evidence SUB-100 on file", 30 characters) -> ACCEPTED | `overridden`, version 1 |
| LF-04 | 1, 2 as LF-01; 3 `sys`: check_recorded (warn, false) -> ACCEPTED; 4 `u-rev`: changes_requested ("") -> REJECTED_REASON; 5 `u-rev`: changes_requested ("Logo is too small.", 18 characters) -> ACCEPTED; 6 `u-req`: resubmitted -> ACCEPTED; 7 `sys`: check_recorded (pass, false) -> ACCEPTED | `cleared`, version 2 |
| LF-05 | 1 `u-req`: created -> ACCEPTED; 2 `u-req` (role requester): approved -> REJECTED_BAD_STATE (state is `draft`; rule 2 before rule 3); 3 `u-req`: submitted -> ACCEPTED; 4 `sys`: check_recorded (warn, false) -> ACCEPTED; 5 `u-req` (role requester): approved -> REJECTED_ROLE (rule 3 before rule 4); 6 `u-rev`: approved -> ACCEPTED | `approved`, version 1 |
| LF-06 | 1 `u-dual` (role requester): created -> ACCEPTED; 2 `u-dual` (requester): submitted -> ACCEPTED; 3 `sys`: check_recorded (warn, false) -> ACCEPTED; 4 `u-dual` (role reviewer): approved -> REJECTED_SELF_REVIEW; 5 `u-rev`: approved -> ACCEPTED | `approved`, version 1 |
| LF-07 | 1 `u-req`: submitted -> REJECTED_BAD_STATE (no `created` yet); 2 `u-req`: "deleted" -> REJECTED_UNKNOWN_EVENT; 3 `u-req`: created -> ACCEPTED; 4 `u-other` (role requester): submitted -> REJECTED_ROLE (not the owner); 5 `u-req`: submitted -> ACCEPTED; 6 `u-rev` (role reviewer): check_recorded (pass, false) -> REJECTED_ROLE (system only) | `submitted`, version 1 |
| LF-08 | LF-01 then 4 `u-rev`: approved -> REJECTED_BAD_STATE (terminal) | `cleared`, version 1 |

In LF-03 event 4, the actor is a reviewer who is not the owner, so rules 3 and 4 pass and rule 5 rejects. The
`created` payload in every case is `{requester_id}` with the owner's id (`u-dual` in LF-06).

**Count: 77 cases**, by table: LP 4, LS 5, LA 5, LC 7, COLOR-PALETTE 7 plus HG-01 and CP-08 (9), TF 4, TS 4,
CD 5, CB 4, CC 6, CT 4, AS 6, VD 4, FS 2, LF 8. Phase 1 recounts from the fixture files and prints the real number.

## 11. Acceptance criteria

1. Every golden case in section 10 is reproduced exactly by the engines; `npm run brand:eval` prints one line per case and
   the totals, and exits non-zero on any difference.
2. `npm run brand:lint` is clean: nothing under `src/lib/brand/` imports anything but itself and `zod`, or uses a clock,
   randomness, `Date`, network, environment, float parsing or a provider SDK.
3. The same facts, configuration and `now` give byte-identical canonical JSON, including after the configuration's keys
   are reordered.
4. A second implementation (Python standard library, `tools/oracle.py`) agrees with the engines on a seeded set of
   generated cases; the seed and count are printed.
5. Phase 2 and later: no model stores a result, state or verdict column; events cannot be updated or deleted; a reviewer
   cannot act on their own submission; a requester sees only their own submissions (another org's or another person's id
   is `notFound()`); every org-owned table has `orgId`, an RLS policy, an export entry and a harness row.
6. Phase 3 and later: every status is a word as well as colour; pages fit 390 px wide without sideways scroll; an
   automated accessibility scan reports no violations (it is a scan, not an audit); the app works with the assist off.

## 12. Non-goals

Real image analysis (logo detection, OCR, font identification); a live or hosted model; billing; email, SMS, chat or
webhook notices (a notice would be a row a person reads); real brand assets, logos or trademarks; deployment; brand-asset
management (a library of approved assets); non-English copy; accessibility auditing of the creative itself (contrast of
the creative's text is not checked); legal advice (the claims rules route to a person, they do not decide a claim is lawful);
reopening a terminal item; multi-brand tenants inside one org; version diffing of creative.

## 13. Not verified

- That any rule value here matches what a real brand guide would say. All are invented for hand arithmetic.
- That squared RGB distance tracks what a person sees as the same colour. It does not model perception; ΔE-style metrics
  would, and need non-integer maths (Decision 2).
- That a layout manifest exported from a design tool is accurate. The checks trust it.
- That the token-matching rules catch real banned or unsubstantiated claims. They catch the listed phrases in English
  ASCII text, no paraphrase.
- That the fake model's behaviour says anything about a real model. It is a fixed table.
- The brand name "Brindlewood Goods" has had no trademark search.
- Nothing in this repository has been used by anyone, deployed, or measured for accuracy.

## 14. Decisions for Shane

Each has a default in force until he says otherwise; the matching `D-` row is in `DECISIONS.md`.

| # | Decision | Options | Recommended default |
|---|---|---|---|
| 1 | Roles | (a) template role is the floor, clone-owned desk profile says what a person does (section 1); (b) template roles only, coarser; (c) new roles upstream in saas-foundation | **(a)** |
| 2 | Colour metric | (a) squared RGB distance, integers only; (b) the "redmean" weighted RGB distance, still integers; (c) a CIELAB distance, which needs a float cube root and breaks the integer rule | **(a)**: the simplest to derive by hand; the limit is in Not verified |
| 3 | Where logo, layer and text positions come from | (a) a layout manifest supplied with the upload; the fake vision assist may only suggest one; (b) the assist sets it (would make a fake model decide a result); (c) a real detector later | **(a)** |
| 4 | A clean asset | (a) `cleared` automatically; (b) always goes to a reviewer; (c) a manager-set sample goes to review | **(a)**; (c) is a later option |
| 5 | Override authority | (a) `legal` or `manager`, and only `legal` when a legal rule failed; (b) manager only; (c) any reviewer with a reason | **(a)** |
| 6 | Self-review | (a) forbidden (code 4); (b) allowed with a reason | **(a)** |
| 7 | Copy matching | (a) whole ASCII tokens, English; (b) substring (would match inside words); (c) Unicode-aware with stemming | **(a)** |
| 8 | Template modules | (a) remove `billing` only; keep `notifications`, `sso`, `apikeys`, unwired; (b) also remove `notifications` so "nothing is sent" is structural | **(a)** |
| 9 | Uploads in v1 | (a) a layout manifest plus an optional PNG whose bytes are not stored (hash and size only); (b) store the file; (c) the manifest only | **(a)**: nothing real is uploaded, and storing binaries invites real brand assets |
| 10 | Rule-set versioning | (a) a submission is judged under the rule-set version in force when it was submitted, a resubmission under the then-current one; (b) always the current one (rewrites history) | **(a)** |
| 11 | Reason minimums | (a) 10 characters for changes, 20 for an override; (b) other numbers; (c) none | **(a)**, illustrative |
| 12 | Brand name | (a) "Brindlewood Goods", invented, no search run; (b) a name you choose | **(a)** |
