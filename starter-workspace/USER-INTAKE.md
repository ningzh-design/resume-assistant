# User Intake Form

Collect this information before filling the master fact base.

## How To Use This File

Use this file as the source checklist when the user does not already have a complete resume, or as a gap-check when the user provides an existing resume PDF, Word/DOCX file, screenshot, image, Figma reference, or HTML/CSS template.

The user can either fill this file directly or paste rough notes into a Claude (or Codex) conversation. Convert only confirmed facts into `master/master-data/`; do not invent missing dates, titles, tools, metrics, or outcomes.

Before the first tailoring task, make sure the workspace has:

- A fact source: existing resume, completed intake answers, or pasted work history.
- A template choice: built-in ATS-friendly template or custom template.
- A page target for the resume and cover letter.
- A decision about ATS risk if the preferred template is visually complex.

## Basic Information

- Full professional name:
- Preferred role title:
- Current location (city and province/state):
- Email:
- Phone:
- LinkedIn:
- Portfolio / website / GitHub:
- Work authorization or location constraints:

## Target Roles

- Main target role:
- Secondary target roles:
- Target industries:
- Target seniority:
- Target locations:
- Remote / hybrid / onsite preference:
- Cover letter usually needed: yes / no / only when required
- Preferred cover letter length (default 160–260 words on one Letter page):
- Preferred cover letter tone:

## Template Preferences

- Resume template: default / custom
- Template source type: HTML / PDF / Word or DOCX / screenshot or image / Figma / exported CSS / design notes
- Template source files or links:
- Resume page target: 1 Letter page / 2 pages / other explicit limit
- Strict one-page resume required: yes / no
- Cover letter template: default / custom
- Cover letter page target: 1 Letter page unless stated otherwise
- Custom resume template files provided or edited:
- Custom cover letter template files provided or edited:
- ATS risk choice if the preferred design is complex: ATS-first adaptation / visual-faithful template / default template
- ATS risk notes, such as heavy icons, two columns, sidebar, tables, charts, skill bars, image-based text, portraits, QR codes, low contrast, or complex decorative layout:
- Header style: default centered single-column header / another option from `templates/header-style-options.md`
- Template notes for the agent, such as section class names, heading structure, contact row structure, or special layout constraints:

## Workspace Settings

These answers go into `workspace.config.json` and `.private-rules.md` (`FIRST-TIME-SETUP.md`, steps 2–3).

- Header location for local, remote and unspecified jobs (for example `Vancouver, BC`):
- Nearby areas that should show a different header location (for example `Burnaby, BC` for the rest of the metro area):
- Willing to relocate at your own cost: yes / no; earliest start after an offer:
- Experience to keep off the resume by default (for example an earlier career in another country or an unrelated field), and the lanes where it may appear:
- Degrees to list only when a posting calls for them:
- Portfolio domain(s) and separate project hosts:
- Mail accounts the agent may read to reconcile the application log, if any:

## Lanes And Search Directions

- What each of the four lanes means for you (role family and lead evidence):
- Search directions (a handful), with example titles and keywords for each:
- Locations and date window to search:
- Hard exclusions (for example language requirements, clearances, licences, experience ceilings, role types out of scope):

## Professional Summary Inputs

- What kind of work do you want to be known for?
- What are your strongest 3-5 skills?
- What kinds of users, clients, customers, or teams have you supported?
- What makes your background different from other candidates?

## Experience

For each role, collect:

- Organization:
- Role title:
- Location:
- Dates:
- Employment type:
- Main responsibilities:
- Key projects:
- Tools used:
- Collaborators or stakeholders:
- Measurable results:
- Observable outcomes if metrics are unavailable:
- Awards, recognition, or promotions:
- 3-5 resume-ready bullet ideas:

## Projects

For each project, collect:

- Project name:
- Link:
- User's role:
- Problem or context:
- Target users or customers:
- Process:
- Tools and methods:
- Key decisions:
- Deliverables:
- Results:
- Screenshots, artifacts, or portfolio links:

## Education And Certification

- School:
- Program:
- Dates:
- Honours / GPA:
- Relevant coursework:
- Certifications:
- Licenses:
- Languages:

## Evidence Map Prompts

For each target job family, ask:

- Which keywords appear repeatedly in job postings?
- Which experiences prove those keywords?
- Which keywords are risky or unsupported?
- Which facts should always be included?
- Which facts should only be used for specific roles?

## Cover Letter Prompts

- Why is the user interested in the target role family?
- What career story should be mentioned briefly, if any?
- Which 2-3 proof points should be reused most often?
- Are there topics the user does not want mentioned?
- What signoff should be used?
- Candidate-owned English writing sample or local path for Humanizer voice calibration:
- Voice traits to preserve or avoid:
- Contractions: prefer / avoid / match the writing sample
