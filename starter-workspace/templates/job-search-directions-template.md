# Job Search Directions Template

Fill this in once, with the agent's help, before the first search. It becomes two private files that `workflows/job-search.md` reads (both git-ignored):

- everything under "File 1" → `reports/job-search-query-library.md`
- the table under "File 2" → `reports/job-search-rotation.md`

Keep the section headings as written; the workflow cites them. Replace the worked example with your own directions. Two to five core directions are enough: each batch searches one direction, so a long list slows the rotation.

---

## File 1 — `reports/job-search-query-library.md`

### Search defaults

- Areas, in search order: <city or region 1>; <city or region 2>; <province or country>; remote (must allow residence in <place>)
- Work modes accepted: onsite / hybrid / remote
- Date window: 7 days (3 for daily checks)
- Entry level only: yes / no (yes = the entry-level gate in `workflows/job-search.md`, Defaults)
- Languages: working language(s) <…>; skip postings where <language> is mandatory
- Standing exclusions (conditions you cannot meet or have ruled out): <for example a security clearance, a mandatory driver's licence>
- Other hard gates: <for example full-time only, pay floor>
- Out of scope (kinds of work you do not want): <…>
- Job Bank browser search: not decided / yes on YYYY-MM-DD / no (see `workflows/job-search.md`, Job Bank; the agent asks before the first use)
- Job Bank area id (`mid`) for <city>: <id>

### Directions and batches

One row per direction. "Includes / skips" is what the agent uses to screen titles and bodies. Mark a direction `core` (in the rotation) or `on demand` (run only when you ask).

| # | Direction | Includes / skips | Base lane for triage | Rotation |
| --- | --- | --- | --- | --- |
| 1 | Learning content and training production | Includes e-learning developer, training content specialist, instructional technologist, help-centre and knowledge-base content. Skips roles that are mainly classroom facilitation and roles requiring a teaching licence. | `learning-content` | core |
| 2 | <your direction> | <…> | <lane or "by posting content"> | core / on demand |

### Queries per direction

Repeat this block for each direction. The block below is the worked example for direction 1.

**Direction 1 — Learning content and training production**

- LinkedIn (CLI `search-jobs`, one location per query, in this order):
  1. `"E-learning Developer" OR "eLearning Developer" OR "Learning Content Developer"`: Vancouver, BC
  2. `("Instructional Designer" OR "Learning Designer") AND (Storyline OR Captivate OR Rise)`: Canada
  3. `"Training Content Specialist" OR "Knowledge Base Specialist" OR "Help Center Content"`: Canada
- Differentiator term group (optional): `AI OR "generative AI"`
- Indeed keywords (connector, at most 3 searches per batch): `e-learning developer`; `instructional designer storyline`; `training content specialist`
- Indeed alert queries (set up once on Indeed, for the alert-email route): `e-learning developer`; `instructional designer`
- Job Bank keywords and NOC codes (only with a recorded yes above): `instructional designer`; `e-learning`
- Title words for board screening: learning, e-learning, training, instructional, curriculum, knowledge, documentation
- Direction-specific condition (optional): content production is at least half of the duties; below that, ask me
- Employer-direct boards: suits this direction: yes / no

### Indeed browser queries

Used only when you ask for a browser search on Indeed. One row per direction; follow the query rules in `workflows/job-search.md` (Indeed, Route 3).

| Direction | Query (`q=`) | Location (`l=`) |
| --- | --- | --- |
| 1 | `title:("e-learning developer" OR "instructional designer" OR "learning designer" OR "training content")` | Canada |
| 1 (body tools) | `"Articulate Storyline" OR "Adobe Captivate"` | Canada |

### Local and sector boards

Boards for your city, region or sector that post jobs employers do not put on the large sites. Add one only after it has produced at least one readable lead.

| Board | Start URL | How to read it | Directions it suits |
| --- | --- | --- | --- |
| <board name> | <URL> | <whole list / by type / by region> | <#> |

### Employer watchlist

Employers whose own careers pages are worth checking directly.

| Employer | Careers URL | Direction | Note |
| --- | --- | --- | --- |
| <employer> | <URL> | <#> | <why> |

---

## File 2 — `reports/job-search-rotation.md`

The agent takes the core direction with the oldest date when you do not name one, and writes the date after each batch.

| # | Direction | Rotation | Last searched | Sources run | Shortlisted | Notes (boards, counts, what was not run) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Learning content and training production | core | never | | | |
| 2 | <your direction> | core | never | | | |
