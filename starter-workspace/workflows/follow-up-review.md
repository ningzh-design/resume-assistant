# Submission, Interview And Outcome Review

Read only when the user asks for one of these: a contact/outreach message, a submission check, a follow-up, interview preparation, or a results review. Never fold this content into a job-analysis or resume reply (Reply Contract in the root `AGENTS.md`). This adds a feedback loop to the existing files; it does not authorize sending messages, submitting forms or creating recurring automations.

## Submission Readiness

Before handoff, check the official posting is still actionable, the deadline/time zone if stated, the required file format and requested attachments. Confirm the employer/role/requisition, current PDF, relevant portfolio link and any screening-question answers. Do not upload diagnostic PDFs or generic drafts. If an employer requires another format, flag it and produce it only within the current request.

Distinguish ready-to-submit artifacts from confirmed submission. The user submits or explicitly instructs the submission. Record status only under `workflows/application-log.md`; do not create another tracking spreadsheet. Preserve the actual final filename/version in the authorized log note.

## Warm Path

After a Tier A resume is exported the agent may offer this in one line; it runs only when the user says yes (or asks for it for any tier). It takes about 15 minutes and fits best before or on the day of submission. Most applications go in cold, so for many candidates this is the largest untested lever.

1. **Find one person, in this order:** someone the user already knows at the employer; an alumnus of the candidate's school or program there; the hiring manager or team lead for the role (LinkedIn search: company + team + a word for the function, such as "design" or "learning"); the recruiter named on the posting. Public sources only. Never guess an email address.
2. **Record** the person's role and the source link under `## Outreach` in `job-analysis.md`. Set `tracking.warmContact` in `workflow-state.json` to `found`.
3. **Draft one short message** (under 90 words) and save it under `## Outreach`. Structure: who the candidate is in one line; the specific role; one concrete, verified piece of evidence that fits their team; one small ask (a 15-minute chat, or whether the team is still hiring). No attachment in the first message. Use `templates/outreach-message.md`.
4. **The user sends it.** Do not send messages, connection requests or emails without an explicit instruction for that message. When the user confirms it was sent, set `tracking.warmContact` to `messaged`; when someone replies, `replied`; a referral, `referral`.
5. **Follow up once** after about 5–7 business days if there is no reply. Then stop.

`npm run funnel` groups results by `tracking.warmContact`, so the effect of this step becomes visible after a few weeks.

## Follow-Up After Applying

Use the employer's stated timeline first. Where none is given, one polite follow-up after about 7–10 business days is reasonable when a legitimate contact exists. Respect no-contact instructions. Silence is not a rejection, and follow-ups are never automatic.

## Interview Preparation

Use the actual submitted resume/letter and posting, not a newer generic base. Prepare 3–5 relevant STAR examples with verified personal contributions and results, one honest answer to each material gap, a concise transition explanation and 2–3 informed questions for the interviewer. For portfolio work, identify the exact case, the candidate’s contribution and the decision/outcome worth discussing.

Confirm interview format, time zone and required task. Draft practice notes only in the active application when requested. After an interview, record feedback or next steps only from supplied evidence; a thank-you draft is not permission to send it.

## Outcome Review

Start with:

```bash
npm run funnel                      # all confirmed applications
npm run funnel -- --since 2026-01-01  # only applications from a date
```

Portfolio visits per resume: every application PDF links to the portfolio with `utm_source=resume` (or `cover-letter`), `utm_medium=pdf`, `utm_campaign=<application folder name>` and `utm_content=<page clicked>`. `npm run portfolio-campaigns -- --csv <file>` lists each campaign with company, role, lane, tier and stage; join it with the analytics export (GA4: Traffic acquisition by Session campaign; Umami: UTM report). Count a campaign as "opened" only for sessions with more than a few seconds or more than one page, since mail scanners and link previews also open links. A visit shows that someone clicked, not who or why; untagged clicks (a typed URL) still count as Direct.

It reads the log and each folder's `workflow-state.json` and reports conversion by lane, channel, posting age, tier, warm contact and month. It writes nothing unless `--out` is given. If the user keeps a reconciled outcome summary, check its source and as-of date before using its totals. Do not treat prepared folders as applications, receipts as positive responses, or unknown outcomes as rejections.

Keep denominators explicit:

- Confirmed submissions in a defined application-date cohort.
- Ever reached recruiter screen/assessment/interview, including later rejections, with evidence in notes.
- Currently active positive stages, separately from historical progression.
- Interviews and offers, separately; volunteer, talent-pool and paid vacancy applications should be identifiable.
- Missing outcomes, application dates and channel/role classifications remain unknown.

For requested reviews, compare similar role families, seniority, channels and time-since-application. Recent submissions have had less observation time; small or unbalanced cohorts cannot establish that wording caused an outcome. Start with observed gaps in targeting, evidence, portfolio relevance or interview preparation, not universal ATS claims.

Choose one testable adjustment for the next batch and state what result would support or weaken it. Revisit the triage weights in `templates/triage.md` once 30 or more triaged applications have outcomes; for example, if Tier C never advances, stop applying at Tier C. Reuse the current files; do not create dashboards, bulk rewrite historical applications or silently reclassify their strategy. A review can be done on request or after meaningful new outcomes; it does not create an automation.

## Sources

Current [Job Bank guidance](https://www.jobbank.gc.ca/career-planning/resources/stand-out) covers research, networking, tailored applications and interview evidence; most college and university career centres publish similar guides on relationships, tracking a search and interview preparation. Cadence and batch-review suggestions above are workflow judgments, not empirically validated success thresholds.
