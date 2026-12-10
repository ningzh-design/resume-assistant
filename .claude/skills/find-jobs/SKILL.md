---
name: find-jobs
description: Search for new jobs in one search direction per batch and show a triaged shortlist. Directions and their queries come from the user's reports/job-search-query-library.md. Use for "find jobs", "search for jobs", "job search", or checking recent postings.
argument-hint: [direction, location or date window, optional]
model: sonnet
effort: medium
---

# Find jobs

Rules: root `CLAUDE.md`, `starter-workspace/workflows/job-search.md`, the user's `starter-workspace/reports/job-search-query-library.md` and `starter-workspace/reports/job-search-rotation.md`, `starter-workspace/templates/triage.md`.

If the query library or the rotation file does not exist yet, stop and help the user create them from `starter-workspace/templates/job-search-directions-template.md` (`starter-workspace/FIRST-TIME-SETUP.md`); do not invent directions.

1. **One direction per batch** (`job-search.md`, "One direction per batch"). Use the direction the user named. When none is named, read `reports/job-search-rotation.md`, take the core direction searched longest ago (table order breaks ties), and say which one in the first line of the reply; do not stop to ask. Run only that direction's queries from the query library; never add another direction's queries to the same batch.
2. **Run the direction's queries** one after another, not in parallel: `npm --prefix starter-workspace run search-jobs -- search -q '<query>' -l '<location>' --sources linkedin --format json` (default window 7 days). Save each result under `starter-workspace/tmp/<round>/`. Stop early at 8–10 good leads.
3. **Other sources.** Cover any other board or employer-direct source the query library lists for this direction by the route `job-search.md` gives for it, within the limits written there. Never solve a verification or CAPTCHA page and never work around a block: stop that source for the round and say so. If a connector the workflow names is not connected, say so and use the fallback it names.
4. **Read the whole candidate pool** (`results`, `remainingCandidates`, `appliedCandidates`, plus verified leads from other sources). Apply the hard gates in `job-search.md` (Defaults) before anything reaches the shortlist; when an experience-level gate is set there, run `npm --prefix starter-workspace run search-jobs -- screen <the round's search JSON files> --out tmp/<round>/screen.json`, drop every `SKIP` and read the body of every `UNKNOWN` yourself. Then open the remaining plausible leads on the employer's site to confirm they are open and to read the requirements.
5. **Show the shortlist in chat** as the table in `job-search.md` (tier, company and role, lane, posted date, location, why the candidate stands out, main gap, link), strongest tier first, then one line naming the roles worth analyzing today. Skipped leads appear only as a count with reasons. A role that fails a hard gate never appears in the table unless the user named it and asked for it. No interview, networking or portfolio advice.
6. **Record the batch.** Write today's date into the direction's row in `reports/job-search-rotation.md`, and end the reply with one line naming the direction that is next in the rotation.
7. Do not create application folders or reports from search results. When the user picks a role, use the `analyze-job` steps.
