# Job Discovery Phase (workflow v3)

Read this file when the user asks to find jobs or to update the search strategy. This file holds the method: how a search batch runs, which sources may be used and how, and how results are shown. The choice of what to search for belongs to the user and lives in two private, git-ignored files the user creates from `templates/job-search-directions-template.md`:

- `reports/job-search-query-library.md`: the search directions, their queries per source, the search defaults and the hard gates;
- `reports/job-search-rotation.md`: when each direction was last searched.

If either file is missing, do not invent directions. Help the user fill in the template first (two to five directions are enough), then search. Triage rules live in `templates/triage.md`.

Discovery favours fresh postings, reads the full body before judging a lead and ends in a triage preview for every shortlisted lead. Broad coverage with no date limit produces volume, not interviews.

## One direction per batch

A job search runs in batches, and each batch covers exactly one direction. Run every query of that direction, screen and triage its leads, show its shortlist and stop. Never mix directions in one batch, and do not append another direction's queries to "use up" a batch.

A direction is one kind of work the candidate can credibly apply for (a group of related titles and duties), with the lane base its leads are triaged against. The directions and their queries are in `reports/job-search-query-library.md`, "Directions and batches". Each row names the direction, what it includes and skips, and its base lane.

- **Which direction.** The one the user names. When none is named, take the core direction with the oldest "Last searched" date in `reports/job-search-rotation.md` (table order breaks ties; a direction marked `on demand` runs only on explicit request), say which one in the first line of the reply, and run it; do not stop to ask. After the batch, write the date into that file.
- **How many directions.** Keep the list short. Every extra direction slows the rotation, so fresh postings in the others are missed. Three to five core directions is a workable range. Merge directions whose queries return the same postings, and retire a direction that produces no usable leads over two or three batches (`workflows/follow-up-review.md`, Outcome Review).
- **Batch size.** A batch is the direction's LinkedIn queries (one location each, in the listed order), at most 3 Indeed connector searches with that direction's keywords (or its row in the Indeed browser table), and at most 4 Job Bank search pages when the library lists Job Bank keywords for it. Stop early at 8–10 good leads. A batch produces a shortlist, not a quota of applications.

The user can name a direction, change the order or narrow a batch at any time; an explicit instruction wins.

## Lanes

The lanes are the base resumes and the triage categories (`templates/triage.md`, Lanes). The starter ships four example lanes: `ai-product`, `learning-content`, `design-comms` and `ip-analysis`. A direction is a search scope; a lane is a resume starting point. Several directions can share one lane, and a direction whose postings vary can say "by posting content".

- **Lane for triage.** Use the lane whose base is the closest starting point for what the posting asks. `coreMatch` is scored against verified evidence only; a job title never creates experience.
- A lane without its own direction stays available for a matching posting the user brings in.

## Defaults

The values come from "Search defaults" in `reports/job-search-query-library.md`. Where that section is silent, use these:

- **Date window:** `--jobage 7` is the CLI default. Use `--jobage 3` for daily checks. Use `--jobage 0` only on explicit request or for employer careers pages; older leads rarely justify tailoring.
- **Geography:** the areas and work modes the user lists, in the listed order, checked against `master/master-data/profile.md`. A remote role must allow the candidate's place of residence.
- **Language:** exclude a posting only when a language the candidate does not work in is mandatory or essential for core duties; keep it when that language is an asset; unclear wording is `Verify`.
- **Entry-level gate (optional; on when the user's defaults say `Entry level only: yes`):** keep a posting only when every required experience statement asks for at most 2 years, or a range that tops out at 3 ("1–3 years", "2–3 years"). Skip it when the requirement starts at 3 years or more ("3 years", "3+", "3–5", "5+"), whatever the field is called and even with "or equivalent", and when the title names a level above entry (senior, lead, principal, manager, supervisor, intermediate, II/III, director, head of). Years named only as an asset or preference do not count. The CLI applies this: `search` sets above-entry titles apart (kept in `aboveEntryCandidates`), and `screen` reads each body and applies the year rule; a lead the script marks `unknown` is checked by reading its body. With the gate off, run `search` with `--include-senior`, skip the `screen` step and judge years in triage (`seniorityFit`).
- **Standing exclusions:** the hard conditions the user cannot meet or has ruled out (for example citizenship-only roles, a security clearance, a mandatory driver's licence or vehicle, travel the candidate cannot do). They are listed in the user's defaults and mirror the knockouts in `templates/triage.md`.
- **Out of scope:** the kinds of work the user has ruled out, listed in the user's defaults.
- **Differentiator keywords (optional):** a direction may carry a term group for something few applicants bring (for example AI tools). Job boards often use such terms for ranking, not as a strict filter, so when reading bodies tag each lead `in duties` (named in responsibilities, requirements or tools), `only in hiring disclaimer` or `not named`. Within each tier, present the `in duties` leads first. The other leads stay in the pool and are triaged normally, but the term cannot earn them the `differentiator` point.

## Execution

```bash
npm run search-jobs -- search -q '"Product Designer" OR "UX Designer"' -l "Vancouver, BC" --format json
npm run search-jobs -- search -q '("Learning Designer" OR "Instructional Designer") AND (Storyline OR Captivate)' -l Canada --jobage 14 --format json
npm run search-jobs -- careers "https://employer.example/careers" --max-pages 1
npm run search-jobs -- screen tmp/<round>/q*.json --out tmp/<round>/screen.json
npm run search-jobs -- screen tmp/<slug>-visible.txt
```

LinkedIn paging: LinkedIn's guest search gives 10 results per page. The CLI fetches the next page while a page comes back full, up to `--pages` (default 3, at most 5, with a 1.5 s pause), so one query can return up to 30 leads; `--limit` (default 30, at most 50) caps the primary list. `meta.sourceStats.linkedin.upstreamLimitReached: true` means more pages exist. The `screen` step reads one detail page per lead, so a long round can mean a few hundred LinkedIn requests: run queries one after another, not in parallel, and use `--pages 1` for narrow or repeat checks.

1. **One batch (default):** every query of the chosen direction from the query library, each with one location. Stop early when there are 8–10 good leads. Run the CLI with `--sources linkedin` and cover Indeed through one of the routes under "Indeed" below. Add up to four Job Bank searches (see "Job Bank" below) when the library lists Job Bank keywords for the direction.
2. **Read the whole candidate pool:** `results`, `remainingCandidates` and `appliedCandidates`. Print compact identity/location/age lines first. With the entry-level gate on, run the screen over the round's JSON files: `npm run search-jobs -- screen tmp/<round>/q*.json --out tmp/<round>/screen.json` (one LinkedIn detail request per lead, paused; bodies are saved in the `--out` file for the next steps). Drop `SKIP`, read `UNKNOWN` bodies yourself. Indeed and Job Bank leads are screened the same way from their saved posting text (`screen tmp/<slug>-visible.txt`) and join the pool after the screening steps below.
3. **Official check:** open each plausible lead on the employer's site or ATS (Crawl4AI `careers --detail` first when a body is missing; a browser tool if blocked). The official page decides open/closed, location and requirements.
4. **Deduplicate:** confirmed prior submissions go in a separate list. Similar titles are not proof of a duplicate.
5. **Quick triage in chat:** for each lead give lane, knockouts, the six signal scores and the tier from `templates/triage.md`. This is a preview; the binding triage runs after import.
6. **Bounded recovery:** if the direction returns mostly noise, try one simpler title query or one relevant employer's careers page, inside the same direction. At most two extra searches per batch. Report coverage gaps honestly.

### Indeed

Indeed blocks the CLI's scripted search with HTTP 403 (its anti-bot protection). The CLI reports this as `INDEED_BLOCKED`, keeps the LinkedIn results, and skips Indeed for 24 hours (`--sources linkedin,indeed` retries sooner). Do not try to get around the 403 with other headers, keys, proxies or scraping services. Indeed coverage comes from the three routes below.

**Route 1 — Indeed connector (when the agent's app offers one).** Indeed publishes a connector for some AI assistants; its tools are `search_jobs` and `get_job_details`. If the tools are not available, do not stop at "not connected": look at the session's connector list, find out why and fix it in the same turn.

- Listed but disabled: enable it; the tools usually arrive on the next turn.
- Listed as failed: reconnect it and check again on the next turn.
- Needs authentication, or not installed on the account: this is the user's action, because it signs in to Indeed. Say which step is needed.
- Tell the user which of these it was. Run the other sources of the batch meanwhile, and run the Indeed part once the tools are available. Use Route 2 or 3 when the user chooses not to connect.

**Account quota.** Indeed limits the connector per Indeed account, across every session and app, and sessions cannot see each other's calls. The exact rule is not published. Observed behaviour: a first refusal can come after as few as a dozen calls in a day; once a call is refused with "Rate limit exceeded … Try again in N seconds", every later call is refused too, whatever N says, for hours; retrying only extends the lockout.

Rules, enforced through a shared ledger (`npm run indeed-connector`, file `.tmp/indeed-connector.json`, timestamps and counts only):

- Before the first connector call of a session run `npm run indeed-connector -- status`. If it says locked, make no connector call; cover Indeed with Route 2 for this round and tell the user until when.
- Send connector calls one at a time, never in parallel. At most 3 `search_jobs` calls per batch and 24 calls in 24 hours (the ledger counts them). Choose the searches before starting; widen the location rather than adding phrases.
- Do not call `get_job_details` in a normal round. Read each posting in a browser (step 3). It is only the fallback in step 5.
- After the calls run `npm run indeed-connector -- log --ok <n>`.
- On the first "Rate limit exceeded" answer: stop, do not retry, run `npm run indeed-connector -- log --limited` (this locks every session for 3 hours), keep the results already returned, and finish Indeed coverage with Route 2. After the lock, the next session sends one search as a probe and logs the result.

1. **Search:** `search_jobs` with `search` = a short keyword phrase from the direction's Indeed keywords in the query library, `location` = one of the user's areas, the province, the country or `remote`, and the matching `country_code` (for example `CA`). Each call returns at most about 10 results sorted by relevance, with no paging and no date filter; Boolean strings are accepted but mostly change ranking. A narrow phrase in one city can return 0–1 results, so widen the location before changing the phrase.
2. **Screen the list:** drop leads by title, location and the standing exclusions. The `Posted on` date is the only date control: drop leads older than the date window unless the title is a strong match (sponsored postings keep an old date while still open).
3. **Verify in a browser:** open each remaining lead's `View Job URL` (one posting page at a time, one tab, about 10–15 per round). Read from the page:
   - the employer name. The connector's company field can be wrong; the page decides.
   - open or closed, location and work mode, and the body for knockouts and the differentiator tag.
   - the apply control. "Apply on company site" means the employer's own posting exists: follow it, and that page is the official posting. "Apply with Indeed" or "Apply now" means the Indeed page is the posting.
4. **Canonical link:** the short `to.indeed.com` link changes on every search and must not be stored. Take `jk` from the opened page's URL and use `https://ca.indeed.com/viewjob?jk=<jk>` (or the same form on the user's country domain) in the shortlist and in the history check: `npm run check-history -- --company "<employer>" --role "<title>" --url "<canonical link>"`.
5. **If the browser shows a verification or CAPTCHA page:** do not solve it. Stop opening Indeed pages for this round, read the remaining bodies with `get_job_details` (job ids are valid only in the session that searched) and tell the user which leads were not verified in a browser.

**Route 2 — job-alert emails (when no connector is available; also a complement, because the connector may not return every posting).**

1. The user keeps daily Indeed job alerts for each direction (set up once on Indeed; suggested alert queries belong in the query library). Indeed also sends "could be a match" emails without any alert.
2. The user saves the new alert emails as `.eml` or `.html` in `tmp/job-alerts/`, or the agent finds them with a mail connector the user has connected (search for senders `jobalert.indeed.com` and `match.indeed.com` within the date window) and saves them there. These emails only cover the alert queries and Indeed's own matching, so a direction without an alert has no Route 2 coverage; say so when Route 2 is the only Indeed source.
3. Run `npm run search-jobs -- alerts tmp/job-alerts --format json`. It extracts title, company, location and the canonical Indeed link, removes duplicates and flags jobs already in the application log. No request goes to Indeed.
4. Open each shortlisted posting in a browser as in Route 1 step 3; the employer's own posting is preferred when one exists.

**Route 3 — browser search on Indeed (only when the user asks for it).**

Use this route when the user asks to search Indeed directly in a browser, for one direction's batch or, on explicit request, a sweep of several directions within one date window. The user's queries live in `reports/job-search-query-library.md`, "Indeed browser queries" (one row per direction). The examples use the Canadian site.

1. **URL and window parameters:**
   - Base URL: `https://ca.indeed.com/jobs?q=<encoded_query>&l=<location>&fromage=<days>&sort=date`
   - Date window: `fromage=1` for 24-hour checks (best run on a weekday late afternoon or evening, after the day's postings are indexed), `fromage=3` for 3-day checks or Monday morning sweeps (to cover Friday afternoon postings). Always include `sort=date`.
   - Geography: the country by default; a city or province for a high-volume direction. For country-wide remote filtering, prefer Indeed's own Remote attribute filter (take the `sc=` value from the URL after ticking Remote in Indeed's interface) over `l=Remote`.
2. **Query-construction rules:**
   - **Title grouping:** use a single group `title:(A OR B OR ...)` for high-recall searches within a direction, so one search page covers related titles without extra page loads. Avoid bare generic nouns (`designer`, `analyst`, `coordinator`); use specific phrases so unrelated fields do not crowd out page 1.
   - **Avoid long two-group `AND` chains:** Indeed's parser often returns 0 or overly narrow results on long parenthesized `AND` conjunctions. Prefer a single `title:(...)` group, or a clean body `OR` string.
   - **Body-only search for non-title requirements:** for requirements that sit in the posting body rather than the title (a named tool, a language), search the body terms directly without `title:`.
   - **Never use `-` exclusion operators** (`-senior`, `-engineer`): Indeed evaluates `-` against the entire posting body and drops valid jobs. Filter out senior or unrelated roles by eye after loading the list.
   - **Adjust when results are abnormal or thin:** if a query returns 0 or very few relevant results, test alternative forms before concluding that supply is low: (a) run a broad baseline keyword to check real volume in that window; (b) relax `title:(...)` to quoted phrases without `title:`; (c) split long `OR` chains into shorter groups; (d) check the Remote filter. Stop when the results are verified as reasonable or genuine low supply is confirmed (weekends, holidays).
3. **Pacing, reading and anti-bot limits:**
   - One tab, one query at a time, never in parallel; pause between queries.
   - Read the full posting text in Indeed's right-hand preview pane by clicking plausible job cards in the left list (fewer full-page loads).
   - Check at most 2 pages of results inside the date window per query (stop earlier when results roll past the `fromage` window).
   - **Hard stop on verification / CAPTCHA:** if a "verify you are human" page of any kind appears, stop at once. Never solve it, click through it, wait it out or bypass it. Keep the leads already collected and report which queries did not run.
4. **Result hygiene and screening:**
   - **Exclude padded recommendations:** when a query returns 0 or few results, Indeed appends "Similar to jobs you explored" or older postings. Exclude those from the counts and verify recency (`Just posted`, `Today`, `1 day ago` under `fromage=1`).
   - **Title screen first:** skip titles outside the direction, titles in a language the candidate does not work in and, with the entry-level gate on, above-entry titles (`Senior`, `Sr.`, `Lead`, `Principal`, `Manager`, `Director`, `Head of`, `Supervisor`, `Intermediate`, `II/III/IV`, `Staff`, `VP`). Record skipped counts and reasons.
   - **Body screen against the hard gates:** read every plausible lead in the right pane and check the gates in the user's defaults (for example employment type, pay floor, entry level, mandatory language, licence or vehicle, citizenship or clearance, student-only internships).
   - **Tag and apply method:** add the differentiator tag when the direction has one; record whether the button is "Apply on company site" (the employer's ATS is preferred) or "Apply with Indeed".
5. **Canonical link and history check:**
   - Take `jk` from the card's `data-jk` or the URL (`vjk=`/`jk=`) and store `https://ca.indeed.com/viewjob?jk=<jk>`. Never store temporary `to.indeed.com` redirect links.
   - Run `npm run check-history -- --company "<employer>" --role "<title>" --url "<canonical link>"` for every shortlisted lead before presenting or importing.
   - When the user picks a lead to import, capture the complete visible posting text word for word (including pay, hours, schedule, application questions and footer) and import with `npm run import-job -- "<canonical link>" --company "<employer>" --role "<title>" --browser-text "<path>"`.

### Job Bank (browser only)

Job Bank (jobbank.gc.ca, Canada's national job board) is searched by opening its search pages in a browser tool and reading them. The CLI, Crawl4AI and scraping services are not used on Job Bank.

**Terms conflict: the user decides first.** Job Bank's job-seeker Terms of Use prohibit "any script, robot, spider, Web crawler, screen scraper, automated query program, artificial intelligence or other automated device, software, or process" from accessing its services. Before the first Job Bank search, show the user this and ask whether to use browser search anyway. Record the answer and its date under "Search defaults" in the query library. Without a recorded yes, do not open Job Bank; use Job Bank's own job-alert emails instead. The limits below keep the use small; they do not make it permitted. If the user withdraws the decision, stop using this route.

**Limits (every batch):**

- At most four search pages and ten posting pages; one tab; a pause between pages.
- Never sign in. Never click "Show how to apply", Direct Apply, "Save to favourites" or "Create alert"; these are the user's actions.
- If a verification, CAPTCHA, error or blocked page appears, stop using Job Bank for the round, do not work around it, and tell the user.

**Search URL:** `https://www.jobbank.gc.ca/jobsearch/jobsearch?searchstring=<keywords>&mid=<area id>&fage=30&sort=D`

| Parameter | Effect |
| --- | --- |
| `searchstring` | Keywords. Matching is broad: Job Bank adds related occupations, so `designer` also returns retail sales roles. Use a specific title and screen by title. |
| `mid=<area id>` | Near one city (about 50 km). Take the id from the URL after choosing the city in Job Bank's own search form and record it in the query library; a `locationstring=<City, Prov>` parameter alone is ignored. |
| `fprov=<province code>` | Whole province (for example `BC`), instead of `mid`. |
| `fage=2` / `fage=30` | Posted in the last 48 hours / 30 days. Use 30 for one city, 2 for a whole province. |
| `sort=D` | Newest first. |
| `fn21=<NOC>` | Narrow to one occupation by its NOC code (for example `52120` graphic designers and illustrators, `21233` web designers). List the codes that fit a direction in the query library. |

Each page lists 25 results with title, employer, location, pay, posting date and source. More results need the "more results" button; one page per search is normally enough with `sort=D`.

**Reading a result:**

1. **Source "Job Bank"** (posted directly by the employer): the Job Bank page is the posting. It carries tasks, education, experience, "Who can apply", and "Advertised until". Link: `https://www.jobbank.gc.ca/jobsearch/jobposting/<id>`.
2. **Any other source** (another job board or an employer site): the Job Bank page is only a summary. Follow "View the full job posting on <source>" and treat that page as the official posting. For an Indeed original, apply the canonical-link rule from Route 1.
3. Run the history check with the employer, title and the link from step 1 or 2.

Job Bank's search RSS feed is not used: it does not apply the keyword reliably.

Search output is a lead, not evidence. Do not create applications from search results alone, and do not write persistent search reports unless the user asks.

### Employer-direct boards (browser only)

Many non-profits, arts and heritage organisations, associations and smaller employers publish postings on sector boards and their own sites and never put them on LinkedIn or Indeed. This route reads those boards. Run it when the user asks for employer-direct sources or names one of the boards.

**Scope.** One direction per batch still applies; say which direction the batch covers. The query library marks the directions this route suits. Public pages only, in a browser tool: no sign-in, no account, no alert sign-up, no apply button, no file download without the user's yes. Social-media groups and other pages behind a login are out of scope. Stop a board on any verification or blocked page and say so. LinkedIn, Indeed and Job Bank are not part of this route; say they were not run.

**Boards, in this order.** The first row and the last two are Canada-wide examples; the user's own boards come from "Local and sector boards" in the query library.

| Board | Start URL | How to read it | What to expect |
| --- | --- | --- | --- |
| CharityVillage (non-profit sector, Canada) | `https://www.charityvillage.com/jobs/<type>?page=N`, with `<type>` = `full-time`, `contract-full-time`, `part-time`, `contract-part-time` | Page through the paid types the user accepts and collect title, organisation, location and link; then screen by title. Do not use `?search=<keyword>`: it is a fuzzy match and most of its results are unpaid volunteer roles. | Several hundred paid postings nationwide; a small share pass the title screen. |
| Local and sector boards the user lists | From the query library | Read the whole list when it is short (under about 50); otherwise page through by employment type or region. A posting that is only a PDF: ask the user before downloading, or ask them to attach it. | Few leads, often good quality and low competition. |
| Eluta (gap check, Canada) | `https://www.eluta.ca/search?q=<term>&l=<City+Prov>&sort=post&pg=N`; posting page `https://www.eluta.ca/spl/<slug>` | Run it last, as a gap check only. See "Eluta gap check" below. | Mid-size and large employers' own postings with the full body and usually the pay. High overlap with LinkedIn and Indeed. |
| Employer's own careers page | From the user, the query library's employer watchlist, or a lead found above | Read every open posting on the page. | Confirms open status, deadline and how to apply. |

**Steps.**

1. Collect each board's list into `tmp/<round>/` (one file per board) and count it.
2. Title screen with the direction's title words from the query library. Drop titles outside the direction, volunteer and board roles, titles that require a language the candidate does not work in and, with the entry-level gate on, director, manager, senior and lead titles.
3. Read the full body of every remaining lead on its own page and save it to `tmp/<slug>-visible.txt`. With the entry-level gate on, apply it with `npm run search-jobs -- screen tmp/<slug>-visible.txt` and read every `UNKNOWN` yourself. A board's own experience tag can disagree with the body; the body decides.
4. Check each survivor against the direction's own conditions in the query library (for example the share of the role that is the direction's core work; below the stated share, show it as a question for the user), the standing exclusions, pay and hours, the deadline, and the employer's own page for open status.
5. Run `check-history` on each lead, then show the shortlist with the table under "Presenting results". Give skipped leads as a count with reasons.
6. Record the batch in `reports/job-search-rotation.md`: boards, counts, shortlist, what was not run.

**Eluta gap check.** Eluta indexes postings from employers' own careers pages. Use it after the boards above, to catch roles they missed.

- Terms: specific job titles only, one per search (for example `graphic designer`, `video editor`). Do not run broad two-word terms such as `communications coordinator`: sorted by date they are a fuzzy match and most results are unrelated.
- Location and sort: `l=<City+Prov>` (the default radius is about 50 km); `sort=post` for newest first; `pg=N` for the next page. Read until the listed age passes 14 days, at most four pages per term and about twelve search pages per round.
- Dates: the age shown is the day Eluta indexed the posting, usually a few days after the employer published it.
- Reading: the `spl/` page carries the full posting. Open at most about fifteen per round. Do not click "Apply Now" or "Email".
- Terms of Service: personal browsing is allowed; copying material from the site or storing it in a database is not. So Eluta is the exception to steps 1 and 3: do not save its result lists or posting text to `tmp/`. Keep only the lead's title, employer, pay, the requirement that decides the screen, and the link, in the chat and in the rotation record. When the user picks a role, capture the posting from the employer's own careers page for import, not from Eluta.
- The site carries a reCAPTCHA notice. Stop Eluta for the round on any verification or blocked page and say so.
- Run `check-history` before reading a body when the employer and title already look familiar; most passing leads are repeats.

**Adjusting the search while it runs.** If a board's title screen returns mostly noise or nothing, change the way the board is read before changing the keywords: switch from keyword search to full listing by type, or from the national list to a regional filter. If a board gives fewer than two leads worth reading, go to the next board; do not widen the direction. Add a board only when a lead or the user points to it, and add it to the query library after it has produced at least one readable lead.

**How to apply.** These employers often take applications by email with a cover letter, and state a deadline. Record the address, the subject line the posting asks for and the deadline in `job-analysis.md`, and include them in the shortlist.

## Presenting results

Show results in chat, strongest tier first. Reply in the user's language; keep company names, titles and links as they are.

| Tier | Company — Role | Lane | Posted | Location / mode | Why the candidate stands out | Main gap | Link |
| --- | --- | --- | --- | --- | --- | --- | --- |

Put the lead's differentiator tag in the "Why the candidate stands out" cell. Then a one-line recommendation: which Tier A/B roles to import today. No interview, networking or portfolio advice (Reply Contract in the root `AGENTS.md`). Skipped leads appear only as a count with the main reasons (for example "6 skipped: 3 above entry level, 2 language required, 1 closed"). A lead that fails a hard gate is never shown in the table, not even as Tier C.

## Route into the application workflow

When the user picks a role:

1. Open the official posting in a browser tool and save the complete visible job text. Do not use a summarizing fetch tool for the posting text: it returns a summary, not the posting.
2. Load `workflows/import-analysis.md` and import with `--browser-text`.
3. Run the history check, then the binding triage.
