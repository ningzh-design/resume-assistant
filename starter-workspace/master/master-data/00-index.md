# Master Data Index

> Sample data for the fictional candidate Alex Morgan. Replace it with your own verified facts during setup.

This directory is the modular source of truth for tailoring target resumes.

## Core Files

| File | Use |
| --- | --- |
| `profile.md` | Identity, contact, location, authorization, target roles and summary themes. |
| `skills.md` | Verified skills, tools, methods and proficiency notes. |
| `evidence-map.md` | Fast mapping from job requirements to supported evidence. |
| `education-certification.md` | Diploma, conditional degrees, certifications and training. |
| `career-story.md` | Career-change narrative and positioning notes. |

## Detailed Evidence Modules

| File | Use |
| --- | --- |
| `projects/featured-project.md` | Cedar Street Bakery: client website, Figma prototypes and visual identity (Feb. – Apr. 2024). |
| `projects/loomboard.md` | Loomboard: independent browser-based storyboard planner and its templates (Mar. 2026 – Present). |
| `projects/volunteer-campaign.md` | Client course project: multi-format volunteer recruitment campaign for Seawall Food Share (Fall 2024). |
| `experience/current-role.md` | Harbourline Credit Union co-op: Captivate simulations, quick-reference guides, peer QA (Jan. – Aug. 2025). |
| `experience/northwind-studio-coop.md` | Northwind Studio co-op: social graphics, web banners, Figma ad templates, short videos (May – Aug. 2024). |
| `experience/previous-role.md` | Logistics and operations analysis in Manchester, UK, 2014–2022. Restricted experience: off the resume by default. |
| `experience/additional-background.md` | Trailhead Notes: independent AI-assisted field report web app (Sep. 2025 – Present). |

## Loading Guidance

- Start here, then search relevant headings and aliases in `profile.md`, `skills.md`, and `evidence-map.md`; read only matching sections plus enough context to verify the claim.
- Search every module with `npm run find-evidence` before choosing evidence; open only the matched headings.
- Load one or two detailed modules needed for the target role. Expand only for a distinct high-priority evidence gap.
- Do not load the complete evidence map, career story, or long detail module by default.
- Use only verified facts from these files or user-confirmed additions.
- If evidence is missing, mark it as a gap instead of inventing it.
