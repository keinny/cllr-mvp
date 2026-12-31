# Architecture

## Overview

```text
Browser (tablet)              Render: one service                             Supabase
┌─────────────────┐  HTTPS  ┌──────────────────────────────────┐       ┌──────────────────────┐
│ React SPA       │ ──────▶ │ FastAPI                          │ ────▶ │ PostgreSQL (records) │
│  HttpApi        │         │  /api/v1: roles, rules, sessions │       │ Auth (passwords)     │
│  or MockApi     │         │  all else: the built website     │       │ Storage (papers)     │
└─────────────────┘         └──────────────────────────────────┘       └──────────────────────┘
```

The browser never talks to Supabase.

The API is reached on the **same origin** as the site (`/api/v1`): Vite proxies it in development, and in production FastAPI serves the built website itself (`core/website.py`, switched on by `WEBSITE_DIR`). This keeps the session cookie first-party (Safari and other browsers block third-party cookies) and removes the need for CORS in the normal setup. CORS is still configured with an explicit allow-list for direct cross-origin use.

## Frontend

- **One data interface** (`src/services/api.ts`, `CouncilApi`). Pages call it and never import sample data.
- **HttpApi** talks to FastAPI with `credentials: "same-origin"` and the `X-Requested-With` header. A 401 on a data call raises a session-expired event and the user is returned to sign-in.
- **MockApi** mirrors the server's behaviour (visibility rules, versioning, references, validation) on top of localStorage and IndexedDB, seeded from `src/data/seed.json`, which is generated from the backend seed. It exists so the public demo works with no server.
- **Mode selection** at start-up (`src/services/index.ts`): `VITE_API_MODE=auto|api|mock`. Auto probes `/api/v1/health` and checks the JSON body, so a page answered in its place (a static host returns HTML) is not mistaken for an API.
- **PDF viewing** uses the browser's native viewer in an `<iframe>` with PDF open parameters for zoom, plus *Open in new tab* and *Download* fallbacks. No PDF.js worker, so nothing breaks in the build.
- **Role gating** in the UI (`RequireRole`, nav filtering) only avoids dead ends. Security is enforced by the API.
- Per-device state (read/unread for "New" badges, private notes) is in localStorage, keyed by user.

## Backend

| Layer | Files | Notes |
|---|---|---|
| Settings | `core/config.py` | `pydantic-settings`; fails fast on unsafe production config (no SECRET_KEY, `*` CORS, SameSite=None without Secure) |
| Security | `core/security.py` | HS256 session cookie that only says who the person is; role and account state are read on every request; `require_roles(...)` dependencies; CSRF header guard; sliding-window sign-in limiter |
| Middleware | `core/middleware.py`, `main.py` | TrustedHost → CORS → security headers; generic 500 handler with reference ID; tidy 422s |
| Website | `core/website.py` | Serves `frontend/dist` with its own content policy; unknown addresses get `index.html`, so links into the app work |
| Routes | `api/v1/*.py` | Thin: validate with Pydantic, call the store, map errors (404/409) |
| Rules | `services/store.py` | The council's rules and the visibility rules, on plain lists. Methods marked `@writes` change records |
| Records | `services/records.py`, `db/` | Where the lists come from: PostgreSQL, or memory for development. See below |
| Accounts | `services/accounts.py` | Accounts table plus an identity service that keeps the passwords (`services/supabase.py`) |
| Files | `services/storage.py`, `services/supabase.py` | Private Supabase bucket, or a local folder for development |
| Uploads | `services/files.py` | Stream to a temp file with a size cap, magic-byte detection must match the extension, random final name |

### How records are read and changed

A council has few records (hundreds of meetings, thousands of papers over the years), so each server process keeps a read-only copy in memory. One row in the database, `app_state`, holds a revision number.

- **Read:** ask for the revision (one small query). Reload the copy only if the number has moved on.
- **Change:** lock that row, apply the rule to a copy, save only the rows that differ, add the activity log entry, raise the revision, commit. A refused change leaves nothing behind, and two servers can never overwrite each other.

This keeps every rule in one place for the live version and the tests. It would need replacing with direct queries if the records grew to many tens of thousands.

Tables live in the `councilconnect` schema (`db/tables.py`) and change only through migrations: `alembic revision --autogenerate -m "what changed"`. New tables also need `ENABLE ROW LEVEL SECURITY`; a test checks both.

### Visibility rules (server-side)

- Councillors and Management see meetings that are not *Draft* / *Awaiting approval*, agenda items that are not *Draft*, documents that are *Published*, *Superseded* or *Archived*, and resolutions of visible meetings.
- Anything hidden returns **404**, not 403, so its existence is not revealed.
- **Committee meetings are read first and attended later.** Councillors can read a published meeting's agenda and papers at any time ("Read through"). "Attend meeting" stays locked until ICT (the Admin role) unlocks it, which the server allows only from the meeting's date and start time. A member then ticks present and signs. Until they do, the meeting's resolutions are hidden from them everywhere (meeting, register, profiles, search). When the meeting is over (*Completed*, *Archived* or a past date) it opens to every councillor. Staff are never locked out. The status *In progress* does not unlock anything.
- A signature is stored with the attendance record. Everyone sees who signed and when; only its owner, Secretary and Admin receive the signature, and the clerk for committee meetings. Only the member can create it, and it is removed if the Secretary changes them from *Present*.
- **Council type** (Town, Municipal, City: the three kinds in section 3 of the Local Government Act No. 2 of 2019) is chosen by ICT and is part of the council's stored name, so the two cannot disagree. The interface derives the principal officer's title from it (`councilWords` in `AppContext.tsx`). The role is `secretary` in the code whatever the title, and has the same rights.
- ICT keeps the committees, their members and the councillors in Settings; the first list is in `app/sample_data/seed.py`. A committee's code is part of its reference numbers, so it is fixed. A new name also goes on its earlier meetings. A committee with meetings on record cannot be removed, only made inactive, which stops new meetings. Membership is kept as dated terms (`committee_terms`), and a meeting's members are those whose term covers its date, so later changes never touch earlier meetings. People who attend without a vote are listed on the committee (`others`) and cannot propose or second. The Local Government Act No. 2 of 2019 (Third Schedule, paragraph 10) requires only a finance committee and lets each council set up others; the ministry's Standing Orders for Councils in Zambia (2021) add a required Audit Committee and give terms of reference for the other standing committees. The labels follow Mongu Municipal Council's Standing Committees page, which combines legal, planning and engineering in one committee. The CDF Act No. 1 of 2024 sets up the CDF committee.
- **Reference numbers** (`services/numbering.py`, and `lib/numbering.ts` for the demo) come from a pattern for each kind of record: meetings, minutes and resolutions. One rule is for everyone and a committee can have its own. Each committee, Full Council, Special Council and Management counts separately, within a period: a year starting in a chosen month, a meeting (resolutions only), or for ever. Rules that could repeat a number are refused, for example a yearly restart without the year in the pattern. The next number is one more than the highest in the register `issued_numbers` for that period, or the start ICT set in `numbering_starts`, so it is worked out inside the same locked transaction as the record itself. Numbers are never removed or reused: a draft meeting that moves to another committee or numbering year gets a new number, and the old one is voided with the reason. A published meeting keeps its number when postponed and cannot change committee. Minutes are numbered when first sent to members. Every change of a rule needs a reason and is kept in `numbering_changes`. The starting patterns are examples; no source says how Mansa numbers its records.
- At a committee meeting only members marked *Present* can propose or second. Names already on the record are not checked again when attendance is corrected later.
- A councillor is elected for a ward or by proportional representation, never both (the database checks this too). The Electoral Process (Amendment) Act No. 12 of 2026 shares a council's proportional representation seats among women, youth and persons with disabilities (s. 36E(2)); those seats belong to no ward. Everyone sees that a councillor was elected this way. The category is returned only to Secretary, Admin and the councillor, because a disability is sensitive personal data. The app does not check how many seats each category has.
- Council equipment given to councillors is kept by Admin. A councillor's profile returns it only to that councillor, Secretary and Admin (`null` for others). An item with a serial number can be out with one councillor at a time.
- Councillors' phone numbers and emails are personal data: they are kept apart from the councillor list and returned only by the attendance register, to Secretary and Admin, and to the clerk for committee meetings. The sample ones are made up. In the live version they are in their own table, `councillor_contacts`.
- **The committee clerk** (role `clerk`) keeps the record of *Committee Meeting*s only: agenda, attendance, minutes, resolutions and recommendations, and uploads in the categories *Draft minutes*, *Confirmed minutes* and *Committee report*. Anything else gets 403, except the calendar below.
- **Council Calendar.** Only the clerk and Admin (`schedulers`) make meetings of any type, and change a meeting's title, type, committee, date, time and venue (`MEETING_SETUP` in `services/store.py`). So a clerk also sees every draft meeting. Secretary keeps the chairperson, description, notice and status. A clerk may publish a draft but not change the status in any other way, and cannot change a meeting whose minutes are confirmed. The interface warns, but does not refuse, when a Council meeting of any type is under 14 days away (`shortNotice` in `lib/calendar.ts`; Local Government Act, Third Schedule, paragraph 2(1) as replaced by Act No. 76 of 2026). What is not a meeting is in `calendar_events`; everyone signed in sees events, only schedulers write them.
- **Minutes** of a committee meeting go *Draft* → *Circulated* → *Confirmed*. Drafts are seen only by the clerk, Secretary and Admin; from *Circulated* on, by everyone who may see the meeting's resolutions. Confirming needs a date and who signed, records every draft resolution of the meeting, and locks the minutes, agenda, attendance and movers for good. Saving carries a version number, so two people cannot overwrite each other.
- **Recommendations** are resolutions of kind *Recommendation*, made only by committees. Council's decision on one (*Adopted*, *Adopted with changes*, *Not adopted*, *Referred back*) is stored with the Council meeting that made it, held on or after the committee's meeting.
- Basis: the Local Government Act No. 2 of 2019, Third Schedule (as replaced by Act No. 76 of 2026): members present are recorded, and minutes are confirmed and signed by the person presiding at the same or next meeting (paragraphs 9 and 13); a committee's proceedings are reported to one of the Council's next two ordinary meetings (paragraph 15). The layout follows published minutes of Chibombo and Serenje councils. Mansa's own Standing Orders have not been checked.
- Except for signing in and the clerk's work above, only Secretary and Admin can write. Only Admin can open Settings and change committees, councillors and accounts.

### Versioning

Documents share a `versionGroupId`. Uploading with `replacesId` creates version *n+1*; if it is published, the previous live version becomes *Superseded*. A draft revision leaves the live version alone until the draft is published. Superseded versions cannot be republished or replaced again.

### API

Versioned under `/api/v1` (plus `/health`). Swagger UI at `/docs` in development only.

| Method | Path | Roles |
|---|---|---|
| GET | `/health`, `/api/v1/health` | public |
| GET | `/auth/options` · POST `/auth/login`, `/auth/demo-login`, `/auth/logout` | public |
| GET | `/auth/me` · POST `/auth/password` | signed-in |
| GET, POST | `/accounts` · PATCH `/accounts/{id}` · POST `/accounts/{id}/reset-password` | admin |
| GET, POST | `/meetings` | all / schedulers |
| GET, PATCH | `/meetings/{id}` | all / minute takers, each for their own part |
| GET, POST | `/events` | all / schedulers |
| PUT, DELETE | `/events/{id}` | schedulers |
| GET, POST, PUT (reorder) | `/meetings/{id}/agenda` | all / minute takers |
| PATCH, DELETE | `/meetings/{id}/agenda/{itemId}` | minute takers |
| PUT | `/meetings/{id}/minutes`, `/meetings/{id}/minutes/status` · GET `/minutes` | minute takers |
| GET, PUT | `/meetings/{id}/attendance` | all / minute takers |
| GET | `/meetings/{id}/register` (who attended, with ward, phone and email) | minute takers |
| PUT | `/meetings/{id}/attendance/lock` (unlock or lock "Attend meeting") | admin |
| POST | `/meetings/{id}/sign-in` (tick present and sign) | committee members |
| GET | `/documents`, `/documents/{id}`, `/documents/{id}/versions`, `/documents/{id}/download` | all |
| POST | `/documents/upload` (multipart) | minute takers |
| PATCH | `/documents/{id}` | minute takers |
| GET, POST | `/resolutions` · GET, PATCH `/resolutions/{id}` | all / minute takers |
| GET | `/archive?q=` (metadata search) | all |
| GET | `/council` (name and type) · PUT `/council` | public / admin |
| GET | `/councillors`, `/committees`, `/announcements` | all |
| POST, PUT | `/councillors`, `/councillors/{id}` | admin |
| POST, PUT, DELETE | `/committees`, `/committees/{code}` (details and members together) | admin |
| GET | `/committees/{code}/history` (who sat on it, and when) | all |
| GET | `/numbering` · PUT `/numbering/rules`, `/numbering/next`, `/numbering/council-code` · POST `/numbering/rules/remove` | admin |
| GET, POST | `/equipment` | admin |
| PUT, DELETE | `/equipment/{id}` | admin |
| GET | `/councillors/{id}/profile` (committees, equipment for those who may see it, motions, decisions at meetings attended) | all |
| GET | `/admin/overview`, `/admin/activity` | admin |

"Editors" = Council Secretary and System Administrator. "Minute takers" = editors, and the committee clerk within the limits above. "Schedulers" = committee clerk and System Administrator.

## Next

1. Two-step verification for staff (Supabase Auth supports it) and password reset by email.
2. Virus scanning of uploads; uptime and certificate monitoring.
3. A least-privilege database user for the server.
4. Several councils: add a `councilId` to every record and to the account, and filter in `db/repository.py`.
