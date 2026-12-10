# Cold Read (replaces the scored recruiter review)

A fresh reader who did not write the resume reads it the way a recruiter screens: the posting first, then a quick pass over the resume. The point is to find out what the resume actually communicates, and compare that with what the analysis intended. It does not score, does not reassess fit and does not block export.

Why not a score: a scored self-review passes most resumes, including ones with unrelated entries, project names throughout the summary and unconnected bullets; its scores do not track outcomes; and `check-analysis` covers the structural checks. What only an outside reader can do is notice that the page reads differently from what the writer meant.

## When

- Tier A: by default, after the writing checks and before export.
- Tier B and C: when the user asks.
- After a large rewrite of a resume that already had one, when the user asks.

## Part 1 — The reader (a subagent or fresh agent with no other context)

Give it only two paths: the application's `job-posting.txt` and the resume HTML. It reads nothing else in the workspace and edits nothing. It answers in this order, quoting the resume's exact words:

1. **First scan (about ten seconds: header, Profile, summary labels):** who is this person, in one sentence, and for what kind of job.
2. **Top three capabilities** a recruiter would take away, each with the resume line that gave it.
3. **Noise and doubts:** anything unclear, irrelevant to this posting, confusing (unknown names, abbreviations, unexplained entries) or that raises a question (overstatement, gaps, seniority, relocation). Quote the text.
4. **Key requirements:** the two or three requirements that matter most in the posting, and for each: shown clearly / shown but hard to find / not shown, with where it was found.
5. **Would read on:** yes or no, and the one thing that most decided it.

Output: plain Markdown with those five headings, no score, no rewrite suggestions beyond one line per doubt. The main agent saves it as `cold-read.md` in the application folder.

## Part 2 — The comparison (main agent)

Add `### Cold Read` under `## Resume Plan` in `job-analysis.md`:

- **Positioning:** the reader's one-sentence read vs the intended positioning (header role and Summary Map). Match / mismatch.
- **Capabilities:** the reader's top three vs Q1–Q4 and the entry claims. Anything the plan meant to lead with that the reader did not see is a mismatch.
- **Noise:** each doubt the reader raised → change (what) / keep (why).
- **Key requirements:** each "hard to find" or "not shown" → change, or confirm it is a recorded gap.
- **Decision:** changes made, or none, in one line.

Fix mismatches through the normal plan (Summary Map, entry claims, bullets), then rerun the writing checks. A cold read is not repeated after small fixes. The user decides whether to act on a doubt the plan already considered.
