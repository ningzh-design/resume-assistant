# Application Log Phase

Read this file when the user requests tracking, supplies an application status, asks to inspect `application-log.md`, or when the mandatory pre-analysis historical duplicate check runs. The historical check is read-only and does not authorize any log update.

## Authorization And Status

Application-log work is not a mandatory workflow confirmation gate. Treat the user's explicit tracking request or supplied status as authorization for the matching narrow update. If neither exists, leave the log unchanged and report `Not updated`.

The mandatory history preflight may always read the log, but it must not change the hash, rows, statuses, notes, or outcomes. If it finds a match, the user decision controls whether analysis continues; it does not authorize a log write.

Never infer `Submitted` from a generated resume, PDF, cover letter, link, or completed analysis. Use `Submitted` only after the user explicitly states that submission occurred. Preserve `Pending`, `Draft`, `Interview`, `Rejected`, `Offer`, `Withdrawn`, or another status exactly when supplied.

## Preserve Manual Edits

Before modifying a hashed log:

1. read the full file;
2. remove the `agent-log-hash` comment line from the hash input;
3. compute SHA-256 and compare it with the stored hash;
4. if it differs, preserve the file and warn about possible manual edits before changing overlapping content;
5. make the smallest requested update;
6. recompute and store the hash.

Do not normalize unrelated rows, rewrite notes globally, or repair historical paths unless that is the requested task.

## Useful Learning Fields

When the log schema supports them and the information is known, retain concise:

- strategy/positioning tag;
- evidence emphasized or deliberately omitted;
- application channel and status;
- outcome such as recruiter screen, interview, rejection, offer, or withdrawn;
- learning note when repeated outcomes suggest a useful tailoring adjustment.

Do not invent missing outcomes or retroactively label a strategy. Keep private notes private.

## Review The Funnel

For a requested outcomes review, follow `workflows/follow-up-review.md`. Separate confirmed submissions from prepared folders, current positive statuses from ever-advanced applications, and recent pending applications from mature cohorts. Do not invent rejection reasons from silence or an automated rejection.

## Completion

Report whether the log changed, which status was recorded, whether the hash matched before the change, and any unresolved path/history issue. Do not introduce a new confirmation prompt after a fully authorized narrow update.
