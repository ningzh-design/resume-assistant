# Fixed Resume Layout And Reusable Blocks

Use with Start From The Lane Base in `workflows/resume-finalize.md` (v2 folders: Fixed Layout Reuse in `workflows/legacy/resume-finalize-v2.md`). The existing filename is retained for workflow compatibility. These blocks use the approved lane bases under `base/lanes/` and the shared `base/styles.css`; `.private-rules.md` remains the authority for writing and rendered line limits.

## Copy And Call The Existing Styles

Run from `starter-workspace/` after triage (and the Tier A confirmation), using the real, already imported application folder. The helper copies the triaged lane base and its stylesheet with the standard filename and never overwrites an existing resume:

```bash
npm run start-resume -- "applications/{folder}"
```

If a resume already exists, edit it in place and preserve user changes.

Keep this in the target HTML head. It calls the full local style sheet, including tokens, page geometry and print rules:

```html
<link rel="stylesheet" href="styles.css" />
```

The HTML blocks below replace the corresponding existing block; do not append duplicate sections. Keep `.page-shell > .resume` and `.resume-body > section.section` from the copied base. Replace every `{{...}}` authoring placeholder manually with verified, HTML-escaped text or a verified URL; there is no template engine. Update the document `<title>` and visible bridge role for the target job.

CSS blocks are excerpts already present in the approved base, not a second style sheet. Normally the full copy is sufficient. When restoring a missing rule, use the current base declaration in the matching local rule; do not append all excerpts or insert inline `<style>`. The current base wins if an excerpt becomes stale. Contact and qualification facts also follow confirmed updates rather than a stale snippet.

## Centered Header (default for every lane)

Keep the centered single-column header of the copied base on every application, one page or two; do not choose another header style per job. Only the `.role` line (a truthful target or bridge role) and the first contact item change with the job. Name, contact details and styles are reused as they are; when a contact fact has a confirmed update, the current fact base and base files win over this snippet.

The first contact item is the header location. Its value follows the header-location rule: the `workspace.config.json` → `headerLocation` value for the job's area, the configured default for a remote or unspecified job, or `<City, Prov> (Self-relocating)` / `Relocating to <City, Prov> in <Month>` for a job elsewhere (`.private-rules.md`, Entry And Header Layout). No `Location:`, `Portfolio:`, `LinkedIn:`, `Email:` or `Phone:` labels.

```html
<header class="resume-header">
  <h1>Alex Morgan</h1>
  <p class="role">{{TRUTHFUL_BRIDGE_ROLE}}</p>
  <ul class="contact-list" aria-label="Contact information">
    <li class="contact-location">Vancouver, BC</li>
    <li>604-555-0134</li>
    <li><a href="mailto:alex.morgan@example.com">alex.morgan@example.com</a></li>
    <li><a href="https://www.linkedin.com/in/alex-morgan-example/">linkedin.com/in/alex-morgan-example</a></li>
    <li><a href="https://alexmorgan.example">alexmorgan.example</a></li>
  </ul>
</header>
```

The header's CSS (centered name, Semibold `.role`, one-line `.contact-list` separated by `|`, and `.contact-list-compact` for a long location item) lives in `base/styles.css`; it is not excerpted here. Layout rules for the row are in `workflows/resume-finalize.md`, Start From The Lane Base.

## Profile And Qualification Blocks

Use the Profile block only when `job-analysis.md` records `keep`; place it first inside `.resume-body`. Write the distinct background-to-role connection under `.private-rules.md`: two short plain-text sentences, one untitled paragraph, at most two lines in the final PDF. For `omit`, remove the entire block with no empty container or hidden text. The placeholders are not suggested resume prose.

```html
<section class="section section-profile">
  <p class="summary">{{PROFILE_TEXT}}</p>
</section>
```

Place Qualifications immediately after a retained Profile, or first inside `.resume-body` when Profile is omitted. Fill the four items from the Summary Map in `job-analysis.md` (`templates/evidence-analysis.md`, Part 3; older folders: their requirement matrix). Meet the standing line limits through evidence selection and actual rendering, not filler or fixed element heights.

```html
<section class="section section-skills">
  <h2>Summary of Qualifications</h2>
  <div class="entry">
    <ul>
      <li><strong>{{CAPABILITY_1}}:</strong> {{EVIDENCE_AND_VALUE_1}}</li>
      <li><strong>{{CAPABILITY_2}}:</strong> {{EVIDENCE_AND_VALUE_2}}</li>
      <li><strong>{{CAPABILITY_3}}:</strong> {{EVIDENCE_AND_VALUE_3}}</li>
      <li><strong>{{CAPABILITY_4}}:</strong> {{EVIDENCE_AND_VALUE_4}}</li>
    </ul>
  </div>
</section>
```

These existing selectors style the Profile container and qualification labels. Keep Profile text plain; do not use the extra `.summary strong` or `.summary span` decoration rules for candidate prose.

```css
.summary {
  width: 100%;
  padding: 8px;
  border-radius: var(--md-sys-shape-corner-medium);
  background: var(--md-sys-color-surface-container-low);
  box-shadow: none;
  color: var(--md-sys-color-on-surface);
  font-size: var(--resume-type-body-size);
  line-height: var(--resume-type-body-line-height);
  letter-spacing: var(--resume-type-body-tracking);
}

.section-skills li strong {
  font-weight: 600;
}
```

## Stable Education And Certification Blocks

Copy Education and Certification in the section order of the lane base (some lanes place Experience before Education). Their content is taken from the approved base; check a confirmed fact update before reusing a stale value. Do not add education or certificates from other fact modules merely to fill space.

```html
<section class="section section-education">
  <h2>Education</h2>
  <div class="entry">
    <div class="entry-heading">
      <h3>Diploma in Interactive Media Design</h3>
      <p>{{GRADUATION_DATE}}</p>
    </div>
    <div class="entry-meta">
      <p>Pacific Coast College</p>
      <p>Vancouver, BC</p>
    </div>
  </div>
</section>
```

```html
<section class="section section-certification">
  <h2>Certification</h2>
  <div class="entry">
    <div class="entry-heading">
      <h3>{{CERTIFICATE_NAME}} <span class="cert-issuer">— {{ISSUER}}</span></h3>
      <p>{{VERIFIED_DATE}}</p>
    </div>
  </div>
</section>
```

## Experience Entry Block

Place where the lane base has its experience sections. Prefer retaining an existing entry's metadata and links from the base. Use this shape for a selected entry that needs reconstruction; repeat only the supported bullets and entries selected in the analysis, within the limits in `.private-rules.md`. The organization row may retain its verified project links. Do not replace formal titles with target-job titles.

```html
<section class="section section-experience">
  <h2>{{TRUTHFUL_EXPERIENCE_GROUP}}</h2>
  <div class="entry">
    <div class="entry-heading">
      <h3>{{FORMAL_TITLE}}</h3>
      <p>{{VERIFIED_DATES}}</p>
    </div>
    <div class="entry-meta">
      <p>{{ORGANIZATION_OR_PROJECT}}</p>
      <p>{{VERIFIED_LOCATION}}</p>
    </div>
    <ul>
      <li>{{CONTRIBUTION_RECIPIENT_AND_ROLE_RELEVANT_VALUE}}</li>
    </ul>
  </div>
</section>
```

The existing entry alignment is shared with Education. The full base CSS also supplies type styles and date/location wrapping rules; this excerpt alone is not a complete template.

```css
.entry {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.entry-heading,
.entry-meta {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
```

## Permitted Local Spacing Adjustment

Preserve the copied CSS first. Only after content passes the Writing Checks and wording compression is insufficient, this optional rule can reduce spacing between experience bullets in the application's `styles.css`:

```css
.section-experience ul {
  gap: 2px;
}
```

Edit the matching local rule or add one clearly scoped override; record the selector, before/after value and reason in `job-analysis.md`. Restore from the base when unnecessary. The allowed vertical gap adjustments do not replace fixed horizontal header/entry gaps. Do not change side padding, font size, page target or print scaling to force a fit; do not clip content or add a one-page footer. The only vertical-position change is the `@page resume` top margin that `export-pdf` sets to make top and bottom whitespace equal (`.private-rules.md`, Entry And Header Layout).

## Verify The Filled Result

Before validation, confirm the stable blocks match the current base/facts, all authoring placeholders are replaced, and every experience bullet passes the purpose/value check after compression. Keep the declared page target and normal workflow gates.

Run:

```bash
npm run verify-layout -- "applications/{folder}/resume.html" -v
```

Use the real named path and the declared page/template options from `workflows/resume-finalize.md`. Then rerun ATS if wording changed, export a fresh PDF, and confirm the actual page count, strict line counts and visual alignment. The code blocks do not certify the fit of replacement text.
