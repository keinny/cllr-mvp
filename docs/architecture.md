# Architecture

## Overview

```text
Browser (tablet)              Netlify                   Render                        Supabase
┌─────────────────┐  HTTPS  ┌──────────────┐  /api/*  ┌─────────────────────┐       ┌──────────────────────┐
│ React SPA       │ ──────▶ │ static files │ ───────▶ │ FastAPI             │ ────▶ │ PostgreSQL (records) │
│  HttpApi        │         │ + SPA        │          │  roles, council     │       │ Auth (passwords)     │
│  or MockApi     │         │   fallback   │          │  rules, sessions    │       │ Storage (papers)     │
└─────────────────┘         └──────────────┘          └─────────────────────┘       └──────────────────────┘
```

The browser never talks to Supabase.

The API is reached on the **same origin** as the site (`/api/v1`): Vite proxies it in development and Netlify proxies it in production. This keeps the session cookie first-party (Safari and other browsers block third-party cookies) and removes the need for CORS in the normal setup. CORS is still configured with an explicit allow-list for direct cross-origin use.

## Frontend

- **One data interface** (`src/services/api.ts`, `CouncilApi`). Pages call it and never import sample data.
- **HttpApi** talks to FastAPI with `credentials: "same-origin"` and the `X-Requested-With` header. A 401 on a data call raises a session-expired event and the user is returned to sign-in.
- **MockApi** mirrors the server's behaviour (visibility rules, versioning, references, validation) on top of localStorage and IndexedDB, seeded from `src/data/seed.json`, which is generated from the backend seed. It exists so the Netlify demo works with no server.
- **Mode selection** at start-up (`src/services/index.ts`): `VITE_API_MODE=auto|api|mock`. Auto probes `/api/v1/health` and checks the JSON body, so Netlify's SPA fallback (which returns HTML) is not mistaken for an API.
- **PDF viewing** uses the browser's native viewer in an `<iframe>` with PDF open parameters for zoom, plus *Open in new tab* and *Download* fallbacks. No PDF.js worker, so nothing breaks in Vite or Netlify builds.
- **Role gating** in the UI (`RequireRole`, nav filtering) only avoids dead ends. Security is enforced by the API.
- Per-device state (read/unread for "New" badges, private notes) is in localStorage, keyed by user.

## Backend

| Layer | Files | Notes |
|---|---|---|
| Settings | `core/config.py` | `pydantic-settings`; fails fast on unsafe production config (no SECRET_KEY, `*` CORS, SameSite=None without Secure) |
| Security | `core/security.py` | HS256 session cookie that only says who the person is; role and account state are read on every request; `require_roles(...)` dependencies; CSRF header guard; sliding-window sign-in limiter |
| Middleware | `core/middleware.py`, `main.py` | TrustedHost → CORS → security headers; generic 500 handler with reference ID; tidy 422s |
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
- A signature is stored with the attendance record. Everyone sees who signed and when; only its owner, Secretary and Admin receive the signature. Only the member can create it, and it is removed if the Secretary changes them from *Present*.
- ICT keeps the committees, their members and the councillors in Settings; the first list is in `app/sample_data/seed.py`. A committee's code is part of its meeting references, so it is fixed. A new name also goes on its earlier meetings. A committee with meetings on record cannot be removed. The Local Government Act No. 2 of 2019 (Third Schedule, paragraph 10) requires only a finance committee and lets each council set up others; the ministry's Standing Orders for Councils in Zambia (2021) add a required Audit Committee and give terms of reference for the other standing committees. The labels follow Mongu Municipal Council's Standing Committees page, which combines legal, planning and engineering in one committee. The CDF Act No. 1 of 2024 sets up the CDF committee.
- At a committee meeting only members marked *Present* can propose or second. Names already on the record are not checked again when attendance is corrected later.
- Councillors' phone numbers and emails are personal data: they are kept apart from the councillor list and returned only by the attendance register, to Secretary and Admin. The sample ones are made up. In the live version they are in their own table, `councillor_contacts`.
- Except for signing in, only Secretary and Admin can write. Only Admin can open Settings and change committees, councillors and accounts.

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
| GET, POST | `/meetings` | all / editors |
| GET, PATCH | `/meetings/{id}` | all / editors |
| GET, POST, PUT (reorder) | `/meetings/{id}/agenda` | all / editors |
| PATCH, DELETE | `/meetings/{id}/agenda/{itemId}` | editors |
| GET, PUT | `/meetings/{id}/attendance` | all / editors |
| GET | `/meetings/{id}/register` (who attended, with ward, phone and email) | editors |
| PUT | `/meetings/{id}/attendance/lock` (unlock or lock "Attend meeting") | admin |
| POST | `/meetings/{id}/sign-in` (tick present and sign) | committee members |
| GET | `/documents`, `/documents/{id}`, `/documents/{id}/versions`, `/documents/{id}/download` | all |
| POST | `/documents/upload` (multipart) | editors |
| PATCH | `/documents/{id}` | editors |
| GET, POST | `/resolutions` · GET, PATCH `/resolutions/{id}` | all / editors |
| GET | `/archive?q=` (metadata search) | all |
| GET | `/councillors`, `/committees`, `/announcements` | all |
| POST, PUT | `/councillors`, `/councillors/{id}` | admin |
| POST, PUT, DELETE | `/committees`, `/committees/{code}` (name, kind and members together) | admin |
| GET | `/councillors/{id}/profile` (committees, motions, decisions at meetings attended) | all |
| GET | `/admin/overview`, `/admin/activity` | admin |

"Editors" = Council Secretary and System Administrator.

## Next

1. Two-step verification for staff (Supabase Auth supports it) and password reset by email.
2. Virus scanning of uploads; uptime and certificate monitoring.
3. A least-privilege database user for the server.
4. Several councils: add a `councilId` to every record and to the account, and filter in `db/repository.py`.
