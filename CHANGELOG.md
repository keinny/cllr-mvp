# Changelog

| Date | Change | Who | How to undo |
|---|---|---|---|
| 10 December 2026 | Initial MVP: React frontend (meetings, meeting pack reader, resolutions, budgets, search, Secretary Desk, demo mode) and FastAPI backend (in-memory store, server-side roles, validated uploads, versioning), tests and docs | Claude for Ken | Delete the `councilconnect` folder; nothing is deployed |
| 10 December 2026 | Simpler Home dashboard (next meeting, new papers, big shortcuts, search box, notices) and a bottom menu bar on phones | Claude for Ken | `git revert` this commit |
| 10 December 2026 | GitHub Pages demo deploy (workflow, sub-path support) | Claude for Ken | Delete `.github/workflows/pages.yml`, or turn Pages off in Settings |
| 12 December 2026 | Councillor profile (committees, motions proposed and seconded, resolutions of meetings attended); proposer and seconder on resolutions | Claude for Ken | `git revert` this commit |
| 12 December 2026 | No side panel on phones and tablets; the bottom bar is the only menu there | Claude for Ken | `git revert` this commit |
| 13 December 2026 | Sample people renamed to colours (Cllr. Yellow, Mrs. Blue) and wards to fruits (Banana Ward); positions and meetings unchanged. Saved demo data in browsers restarts from the new sample | Claude for Ken | `git revert` this commit |
| 14 December 2026 | Committees: Finance, Planning, Human Resource Management, Audit, Engineering, plus special CDFC and Disaster Management, each with sample meetings, members, papers and resolutions; committee filter on Meetings; committee choice for the Secretary | Claude for Ken | `git revert` this commit |
| 22 December 2026 | Council look: Mansa Municipal Council name, website colours (blue #336EBA, navy #13294B) and fonts (Rubik, Roboto, hosted with the app), new sign-in page, two-column Home on computers, shorter demo notes. Tests use a fixed date | Claude for Ken | `git revert` this commit |
| 22 December 2026 | Sample notices and papers name Mansa Municipal Council instead of the fictional Mwamba; each paper keeps its "sample document" stamp. Saved demo data in browsers restarts from the new sample | Claude for Ken | `git revert` this commit |
| 22 December 2026 | Real council logo on the sign-in page, side panel, header, browser tab and home-screen icon | Claude for Ken | `git revert` this commit |
| 22 December 2026 | Committee meetings have an Items & Resolutions tab: each item with its resolution, proposer and seconder, written by the Secretary. Movers must be members of the committee; the wording of a recorded decision is locked | Claude for Ken | `git revert` this commit |
| 22 December 2026 | Committee meetings have Read through (agenda and papers, any time) and Attend meeting, which ICT unlocks when the meeting starts. Members tick present and sign to open the items and resolutions; only members marked present can propose or second | Claude for Ken | `git revert` this commit |
| 22 December 2026 | Attendance register for each meeting: name, ward, phone number, email and signature of everyone who attended, for the Secretary and ICT only. Sample contact details are made up | Claude for Ken | `git revert` this commit |
