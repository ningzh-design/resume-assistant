# Triage Standard (workflow v3)

Five minutes per job, before any writing, right after the Requirement Inventory (`templates/evidence-analysis.md`, Part 1). Triage decides whether a job gets materials at all and how much effort they get. Knockouts are read from the inventory rows, wherever in the posting they appeared. It replaces the E/S/A priority score for new applications (`templates/legacy/application-priority-scoring.md` remains the reference for v2 folders).

Triage serves the one goal of this workspace, an interview (`AGENTS.md`, The One Goal: An Interview): it sends time to the jobs where an interview is most likely and stops work on jobs where a knockout makes one out of reach. The scores are a local effort heuristic, not a calculated interview probability; nobody here can compute one. Recalibrate them with `npm run funnel` once 30 or more triaged applications have outcomes.

## Why these six signals

Broad applications to popular titles mostly end in silence or a fast rejection in favour of candidates whose experience "more closely aligned". Advances cluster where the central work matches verified evidence and where the candidate brings something a typical applicant does not. A detailed fit score that adds up many small factors does not separate those outcomes.

So triage asks: does the core work match verified evidence, and does this employer have a reason to prefer the candidate over a typical applicant?

## Lanes

Pick the lane whose base resume is the closest starting point. The lane is about what the employer needs, not the job title.

The four lanes below are the starter's examples; each lane is a folder under `base/lanes/` and a name `npm run triage` accepts (the list is in `scripts/triage.mjs`). A lane should stand for a distinct kind of work with its own lead evidence.

| Lane | Typical titles | Lead evidence in the base (what the lane leads with) |
| --- | --- | --- |
| `ai-product` | AI Product Designer, AI Designer, Product/UX Designer at AI or small product companies, AI workflow/enablement roles with design or content output, Associate PM where design and analysis both count | A shipped product or app, recent AI-assisted design and development work |
| `learning-content` | E-learning Developer, Training/Learning Content Specialist, Instructional Technologist, Digital Content Specialist, UX Writer/Content Designer, Knowledge Content roles, Technical Writer/Documentation Specialist | Training simulations and modules, quick-reference guides, peer QA, onboarding material |
| `design-comms` | Graphic/Digital/Marketing Designer, Communications & Design Coordinator, Multimedia/Content Producer, Web Designer (marketing sites), web and email production (CMS, Email Marketing Specialist, Web Content Coordinator), Proposal Coordinator/Presentation Designer | Campaign work, a brand identity for a real client, photo and video, an accessible CMS site |
| `ip-analysis` (side track; example of a lane built on an earlier career) | Patent Analyst, IP Analyst, Technology/Competitive Intelligence Analyst, Patent Search Specialist, IP Operations at tech companies | The earlier-career analysis work. This is the lane listed in `restrictedExperience.exemptLanes` in the starter config, so restricted experience is core evidence here |

A posting that fits no lane exactly (for example an administration or coordinator role) takes the closest base by what the posting asks for. A dedicated base for a new kind of role is built only on the user's request.

Popular generalist titles at large brands usually land in Tier C or skip. Apply to them only when fresh, or when a warm path exists.

## Knockouts (any `true` → skip unless the user overrides)

Resolve each to `true` or `false` from the posting. Quote the line in `knockoutNotes` for every `true`.

| Key | `true` when |
| --- | --- |
| `postingClosed` | The official posting is closed, expired or not accepting applications |
| `frenchRequired` | A language the candidate does not work in is mandatory or essential for core duties (as an asset it is `false`). The key is named after the starter's example, French in Canada; use it for any such language |
| `citizenshipOrClearance` | Citizen-only, or a security clearance the candidate cannot hold or obtain (a basic screening every hire passes is `false`) |
| `driverLicenceOrVehicle` | A driver's licence or vehicle is mandatory and `profile.md` shows the candidate does not have it |
| `workAuthorization` | Requires a status the candidate lacks (check the authorization and its expiry in `profile.md`) |
| `locationInfeasible` | Location or schedule the user has not accepted and cannot reasonably accept |
| `directExperienceGap` | A hard screen the candidate cannot pass: a required credential or licence the candidate lacks (for example a professional registration), or a firm minimum of years clearly beyond the verified experience. With the entry-level gate on (`workflows/job-search.md`, Defaults) the years rule is fixed: `true` when any required experience statement starts at 3 years or more ("3 years", "3+", "3–5", "5+"), in any field and even with "or equivalent", or a range goes past 3 years, or the title names a level above entry (senior, lead, manager, intermediate, II/III). Years named only as an asset do not count. `npm run search-jobs -- screen <posting text>` gives a first reading; quote the line. |

A user override records `userOverride: true` and a reason; the tier is capped at C.

## Signals (0 / 1 / 2 each, total 0–12)

| Signal | 2 | 1 | 0 |
| --- | --- | --- | --- |
| `coreMatch` | Central daily work is backed by direct or shipped evidence in the fact base | Central work is backed only by transferable or partial evidence | Central work has no supporting evidence → skip |
| `differentiator` | The posting values something the candidate has and few applicants bring (the list is in `.private-rules.md`, Differentiators; for example AI tools and workflows, a second working language, a shipped product, e-learning production, a public-sector campaign) | One such asset is relevant but secondary | None of these matter here |
| `seniorityFit` | Entry, junior, associate, new-grad, 0–1 year, or no years stated (with the entry-level gate off: the required years are fully met by verified experience) | 2 years, or a range topping out at 3 ("1–3", "2–3") (gate off: the required years are within about a year of the verified experience) | With the entry-level gate on, not used: a requirement of 3+ years sets `directExperienceGap` (knockout). Gate off: the required years are well beyond the verified experience |
| `freshness` | Posted 0–3 days before triage | 4–10 days | 11+ days, or unknown with no recency signal |
| `competition` | Niche, local, small company, specialized domain, or employer site only | Mid-size or specialized but widely posted | Big-brand design/marketing role on LinkedIn or Indeed, or "over 100 applicants" |
| `warmPath` | Referral, former colleague, alumni or community contact at the employer | A named hiring manager/recruiter/team member can be contacted, or a school or community connection is likely | None found in two minutes |

`freshness` is checked by the script against `postedDate`. With no date, the score cannot be 2.

For `differentiator`, an asset counts only when the posting names it in the duties, requirements or tools, and only current evidence counts. An asset that rests on restricted experience counts only in the lanes listed in `restrictedExperience.exemptLanes`, because that experience stays off other resumes by default (`.private-rules.md`, Restricted Experience). For AI in particular, a statement that the employer uses AI to screen applications does not count.

## Tiers and effort

| Tier | Rule | Tailoring | Time | Cover letter | Outreach | Cold read |
| --- | --- | --- | --- | --- | --- | --- |
| A | total ≥ 9 and `coreMatch` = 2 | full, from the lane base | 60–90 min | recommended when accepted | offered in one line after export | default |
| B | total ≥ 6 | full: header, Q1–Q4 and up to three bullets | 30–45 min | only if required | on request | on request |
| C | total ≥ 4 and `freshness` ≥ 1 | light-reuse: header role, the Q lines a supported Must needs, keywords | 15–25 min | only if required | none | on request |
| skip | any knockout, `coreMatch` = 0, or below C | none | 0 | none | none | no |

Apply Tier A and B roles within 48 hours of triage. Tier C is only worth it while fresh.

Times include the evidence cards: every Must and Core requirement gets a card at Tiers A, B and C (`templates/evidence-analysis.md`). `npm run find-evidence` keeps the search fast.

After the cards, re-check `coreMatch` and `directExperienceGap` against them. If a card changes a signal, update this block, rerun the command and say so in the verdict.

## Channel

Record `plannedChannel`: `company-ats`, `linkedin-easy-apply`, `indeed-apply`, `email`, `referral` or `other`. Prefer the employer's own site when one exists; quick-apply boards trigger a warning, not a block. The channel and warm-contact fields feed `npm run funnel`.

## Command

```bash
npm run triage -- "applications/yyyy-mm-dd-company-role/job-analysis.md" --update-state
```
