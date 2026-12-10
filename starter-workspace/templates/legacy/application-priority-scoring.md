# Application Priority Scoring Standard

Use this standard after the Evidence And Placement Matrix and risk analysis are complete, but before asking the user to confirm the job analysis. The score is a workflow node, not an extra confirmation gate.

## Purpose

Keep three conclusions separate:

- `E — Evidence Fit`: What verified evidence proves the candidate can do the job's most important work?
- `S — Screenability`: How likely is the application to survive explicit title, tenure, tool, portfolio, domain, and logistics screens?
- `A — Strategic Alignment`: Does the role strengthen the candidate's confirmed target direction and next-step evidence?
- `Candidate Fit`: What do E and S say about the candidate before any resume is drafted?
- `Application Priority`: How much application effort is justified after A is added?
- `Resume Execution`: Does the current resume make the supported fit visible? This is assessed later and never silently rewrites Candidate Fit or Application Priority.

Do not call a Priority Band a fit tier, or treat a later `REVISE` as evidence that the candidate is unsuitable.

These numeric weights, caps and effort bands are local decision heuristics. They are not validated hiring probabilities, employer ATS scores or precise market measurements. Show the band, reasons and uncertainties before the exact number. Do not create five distinct signals by splitting one requirement, or let a high score conceal an unresolved mandatory screen.

## Scoring Context

Record:

- `analysisDate`: date of this analysis.
- `factCutoffDate`: latest fact date allowed in the score.
- `scoringMode`: `current-fit` for a new application or `historical-at-application` for a retrospective score.
- `targetLane`: the role lane used for strategic alignment.
- `tailoringMode`: `full`, `light-reuse`, or `title-only`.

For a historical score, do not use facts confirmed after the original application date. Tailoring mode affects Resume Execution expectations, not the candidate or priority scores.

## Hard Gates

Every completed score must resolve these fields to `true` or `false`:

- `postingUsable`: complete enough to identify the role, central responsibilities, and must-haves.
- `roleActionable`: still open/actionable for a real application, not blocked, cancelled, or research-only.
- `workAuthorization`: verified authorization satisfies the posting.
- `locationFeasible`: location, onsite/hybrid schedule, travel, and start conditions are acceptable.
- `requiredLanguageLicenseSchedule`: mandatory language, licence, clearance, or schedule is satisfied.
- `nonnegotiableCorePlatform`: any explicitly non-substitutable daily platform is supported.

Any `false` value creates a hard stop on action. It does not rewrite the diagnostic Fit Tier or Priority Band. An unknown hard gate keeps the score pending. Check the posting and verified profile first, then ask only for a remaining material fact the user can supply; unresolved employer policy remains Verify. A user may explicitly request a stretch application, but the hard stop and risk remain recorded; use `userOverride: true` and do not mark the role as regular-pool eligible.

## E — Evidence Fit

Choose exactly five top hiring signals. Weight them by job importance:

- `3`: explicit must-have, core daily responsibility, repeated requirement, or likely screen.
- `2`: important supporting responsibility or method.
- `1`: meaningful differentiator or nice-to-have.

Assign one verified evidence type to each signal:

| Evidence type | Credit | Boundary |
| --- | ---: | --- |
| `direct-professional` | 100 | Direct professional/team delivery in a closely matching context |
| `shipped-independent-or-coop` | 80 | Shipped independent work, co-op, or real client/community delivery with a verifiable artifact/result |
| `transferable` | 50 | Adjacent evidence that proves relevant thinking, collaboration, or delivery but not the same role/context |
| `coursework-or-familiarity` | 25 | Course work, foundational knowledge, or confirmed tool exposure without a strong matching delivery |
| `unsupported` | 0 | No verified evidence |

Each signal must include a source file and heading anchor, or an explicit `No verified evidence` note. Do not upgrade nine years of adjacent technology analysis into nine years of UX/Product Design.

The checker calculates:

`E = round(sum(signal weight × evidence credit) / sum(signal weights))`

## S — Screenability

Start at 100. Record each root gap once; do not penalize the same missing evidence under several labels.

Allowed deduction rules:

| Rule | Deduction | Use when |
| --- | ---: | --- |
| `transferable-only-must` | 15 | A must-have has only adjacent/transferable evidence |
| `material-screening-gap` | 10 | A meaningful tenure, portfolio, direct-domain, delivery-scale, research, or required-tool risk may screen the resume out |
| `minor-or-preferred-gap` | 5 | A supported nice-to-have, secondary tool, or non-central domain signal is missing |

Apply the lowest relevant cap after deductions when the verified fact base does not satisfy the stated screen:

| Cap | Trigger |
| ---: | --- |
| 40 | A core daily production platform is unsupported but not classified as an absolute hard gate |
| 45 | Staff/Principal scope or a hard 5+ years of direct design experience is unsupported |
| 55 | Native-mobile portfolio is mandatory and only responsive-web evidence exists |
| 60 | A hard 3+ years of direct UX/Product Design experience is unsupported |

The checker calculates:

`S = min(max(0, 100 - deductions), screenability cap if present)`

Unknown work authorization, location acceptance, language, licence, clearance, or non-negotiable platform is not a deduction. Resolve it as a hard gate before scoring.

## A — Strategic Alignment

Score 0–100 against the confirmed career direction in `master/master-data/profile.md`:

- `90–100`: directly strengthens the primary target lane and compounds scarce evidence.
- `75–89`: strong adjacent lane with a credible next-role path.
- `60–74`: viable work, but it partly diffuses the main positioning.
- `40–59`: opportunistic or safety-path role that needs a separate resume/funnel.
- `0–39`: materially off-strategy.

Industry interest belongs in A, not E. Location feasibility belongs in hard gates; location preference may affect A only when it does not duplicate a gate or S deduction.

## Candidate Fit, Application Priority, And Action

The checker calculates and rounds to the nearest whole number:

`Candidate Fit = round((5E + 3S) / 8)`

Assign `fitTier` only when its total and both component floors pass:

| Fit Tier | Candidate Fit | E floor | S floor |
| --- | ---: | ---: | ---: |
| `A` | 80 | 80 | 70 |
| `B` | 70 | 70 | 60 |
| `C` | 60 | 60 | 50 |
| `Low` | Below the C total or either C component floor | - | - |

Then calculate:

`Application Priority = round(0.50E + 0.30S + 0.20A)`

Assign `priorityBand` from that number: A `80–100`, B `70–79`, C `60–69`, or Low below `60`. Hard gates do not change the diagnostic band.

Rank A above B above C above Low. The lower of `fitTier` and `priorityBand` determines the normal action. A hard stop overrides that action. Regular-pool eligibility requires no hard stop and both bands at least B. Do not raise components because strategic alignment is high or the user still wants to apply.

Actions and time budgets below are maximum planning allowances, not time that must be spent. Stop once the material is ready; portfolio, outreach and interview preparation also compete for the candidate’s time.

Actions and time budgets:

| Action | Condition | Time budget |
| --- | --- | --- |
| `priority-apply` | Lower band A, no hard stop | 45–90 minutes |
| `targeted-apply` | Lower band B, no hard stop | 30–45 minutes |
| `conditional` | Lower band C, no hard stop | 0–20 minutes |
| `skip` | Lower band Low or a hard stop | 0 minutes |
| `user-override` | User explicitly applies despite a recorded hard stop | 0–20 minutes |

## Unscored Versus Skip

- `Unscored`: the posting or a critical fact is incomplete, blocked, unknown, or awaiting user confirmation. Do not treat this as Low fit and do not proceed to resume rewriting.
- `skip`: the information is sufficient and a hard gate fails or the lower completed band is Low.

## Required Workflow Command

After filling the `analysis-score` block and score rationale in `job-analysis.md`, run:

```bash
npm run check-priority -- "applications/{folder}/job-analysis.md" --update-state
```

For new analyses use `analysis-score` version 2. The command recalculates E, S, Candidate Fit/Fit Tier, Application Priority/Priority Band, hard-stop status, pool eligibility, action, and time budget. It fails on placeholders, unsupported schema values, arithmetic differences, or contradictory decisions. Existing v1 application folders remain valid and require no migration. When `workflow-state.json` exists, `--update-state` mirrors the verified result without changing the main workflow stage.

Only present the analysis confirmation gate after this check passes. Waiving the confirmation pause does not waive scoring.
