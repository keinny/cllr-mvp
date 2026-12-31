# CouncilConnect (MVP)

A tablet-first portal for council meetings. Councillors open the **meeting pack** on their tablets instead of receiving printed bundles. The Council Secretary creates meetings, builds agendas, uploads papers from Word/PDF and records resolutions.

> **Sample records only.** The portal carries the name of Mansa Municipal Council, but every record is made-up sample data, not a council record; each sample paper is stamped as such. It runs in two ways: the **live version** has a database, accounts with passwords and private storage for papers (see [docs/deployment.md](docs/deployment.md)), and the **demo** has none of these. See [MVP limitations](#mvp-limitations) before showing it to anyone as a real system.

## What it does

| Area | For | Highlights |
|---|---|---|
| **Home** | Everyone | Next meeting with a large *Open meeting pack* button, newly published or revised papers, outstanding resolutions, announcements |
| **Meetings & Archive** | Everyone | Upcoming and past meetings with search and filters (type, year, status). Each meeting has *Overview*, *Agenda & Papers*, *Minutes*, *Resolutions* and *Attendance* tabs |
| **Council Calendar** | Everyone reads; Clerk and Admin write | Meetings and other events by month. Committee clerks and ICT set up every meeting here and add events such as training, public holidays and deadlines |
| **Meeting pack reader** | Everyone | Agenda outline, the paper in the middle (browser's own PDF viewer), previous/next, zoom, download, open in new tab, version history, private notes. Word/Excel/PowerPoint get a clear download card |
| **Resolutions** | Everyone | Register with filters (status, department, meeting, year); each resolution links back to its meeting and agenda item; overdue items flagged; draft vs recorded kept distinct |
| **Budgets** | Everyone | Document library: approved and supplementary budgets, allocations, estimates, expenditure and performance reports (fictional ZMW figures) |
| **Search** | Everyone | Meeting titles, paper titles and categories, departments, agenda items and resolution wording. It does **not** search inside PDFs |
| **Town Clerk's Desk** (Council Secretary's Desk in a town council) | Secretary, Admin | Publish meetings, write their notice; add, edit, reorder and remove agenda items; 3-step upload with Word→PDF guidance; publish/unpublish; new versions (old ones kept as *Superseded*); resolutions; attendance |
| **Committee Clerk** | Clerk, Secretary, Admin | Write the minutes of committee meetings in the council layout, send them to members, confirm and lock them, print or save as PDF; upload signed minutes; record recommendations and what Council decided on them |
| **Settings** | Admin (ICT) | Accounts, committees and their members over time, how meetings, minutes and resolutions are numbered, councillors (for a ward or by proportional representation), council equipment they hold, the council type (Town, Municipal or City), activity log, and system details: counts, storage and upload limit. In the demo: the sample people, and reset demo data |

## Repository layout

```text
councilconnect/
├── frontend/                React 19 + TypeScript + Vite 8 + Tailwind 4 + React Router + Lucide
│   ├── public/sample-docs/  sample papers for the stand-alone demo
│   └── src/
│       ├── app/             routes, app context (session, role checks)
│       ├── components/      design system: buttons, badges, dialogs, tabs, toasts, empty states
│       ├── features/        domain components: document viewer, desk forms, rows/cards
│       ├── layouts/         app shell (sidebar, header, global search)
│       ├── pages/           one file per screen
│       ├── services/        API interface + HttpApi (FastAPI) + MockApi (browser demo store)
│       ├── lib/             formatting (Africa/Lusaka, ZMW), file checks, per-user state
│       ├── data/seed.json   sample data (generated from the backend; do not edit by hand)
│       └── test/            Vitest + Testing Library
├── backend/                 FastAPI + Pydantic v2
│   ├── app/
│   │   ├── api/v1/          auth, accounts, meetings (agenda, attendance), documents, records
│   │   ├── core/            settings, security (sessions, roles, CSRF, rate limit), headers, errors
│   │   ├── schemas/         request/response models
│   │   ├── db/              tables, and loading and saving records
│   │   ├── services/        council rules (store), records, accounts, Supabase, uploads
│   │   ├── prepare.py       run before each start: migrations, first records, first account
│   │   └── sample_data/     seed.py + generated sample files
│   ├── migrations/          database changes (Alembic)
│   ├── scripts/build_sample_data.py
│   ├── tests/               pytest
│   └── uploads/             development uploads (git-ignored)
├── docs/                    architecture.md, user-guide.md, deployment.md
├── render.yaml              the live service on Render: website and server together
└── CHANGELOG.md
```

## Requirements

- Node.js 20.19+ (built and tested with Node 24) and npm
- Python 3.12+ (built and tested with Python 3.14)

## Run it locally

**1. Backend** (PowerShell, from `councilconnect\backend`):

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000
```

API docs (development only): http://127.0.0.1:8000/docs

**2. Frontend** (from `councilconnect\frontend`):

```powershell
npm ci
npm run dev
```

Open http://localhost:5173. The dev server proxies `/api` to `http://127.0.0.1:8000`, so the browser sees one origin.

**Frontend only (no backend):** just run the frontend. It detects that no API is answering and switches to **demo mode**, where data is stored in your browser (a banner says so). Force a mode with `VITE_API_MODE=mock` or `VITE_API_MODE=api` (see `frontend/.env.example`). Start the backend *before* opening the page if you want API mode.

## Demo sign-in

Without a database, pick a person on the sign-in screen. No passwords.

| Person | Role | Can |
|---|---|---|
| Cllr. Yellow | Councillor | Read published meetings, papers, minutes, resolutions, budgets; private notes |
| Mrs. Blue | Town Clerk (role "secretary") | All of the above + the Town Clerk's Desk |
| Ms. Olive | Committee Clerk | Read as above + sets up meetings and events in the Council Calendar; minutes, attendance, resolutions and recommendations of committee meetings |
| Mr. Brown | Management | Read meetings, packs, reports, resolution progress |
| Mr. White | System Administrator | Everything + Settings |

Use the name menu at the top right to sign out and switch role.

## Tests and checks

```powershell
# backend (from backend/)
python -m pytest          # set TEST_DATABASE_URL to an empty PostgreSQL database to run the database tests too
python -m pip_audit -r requirements.txt

# frontend (from frontend/)
npm test
npm run build      # type-check + production build
npm audit
```

The database named in `TEST_DATABASE_URL` is wiped by the tests. GitHub runs all of this on every push (`.github/workflows/tests.yml`).

## Sample data

`backend/app/sample_data/seed.py` is the single source. After changing it run:

```powershell
cd backend
python scripts/build_sample_data.py
```

This regenerates the sample PDFs/Word/Excel files (stamped *fictional sample data*), copies them to `frontend/public/sample-docs/`, and writes `frontend/src/data/seed.json`. A backend test fails if the two copies drift apart.

## Uploads and storage

- **Live:** records are in PostgreSQL and papers in a private Supabase bucket, only served through the API after a role check.
- **API mode without a database** (development): records live in server memory and reset on restart; uploads go to `backend/uploads/`.
- **Demo mode:** records live in the browser's localStorage and uploaded files in its IndexedDB. Nothing is sent anywhere. *Settings → System → Reset demo data* restores the sample records.
- Accepted: PDF (preferred for publishing), .docx, .xlsx, .pptx, PNG, JPG. Limit: 15 MB (`MAX_UPLOAD_MB`). Type is checked from the file's content, not just its name. Word files are **not** converted to PDF; the interface says so.

## Security

- **Accounts (live version):** only ICT makes them. Supabase Auth keeps the passwords; the app never stores one. A temporary password must be changed at first sign-in, and until then the server refuses everything else. Changing or resetting a password, or switching an account off, ends its open sessions at once. Eight wrong passwords for one account stop sign-in to it for up to 15 minutes. Wrong email, wrong password and switched-off accounts all get the same answer.
- **Activity log (live version):** sign-ins, failed sign-ins, account changes and every change to a record, with who and when. Changes to records are logged in the same transaction as the change.
- **Database:** its own schema with row level security and no policies, so Supabase's public API cannot reach it. Only the server holds a key.

- **Server-side authorisation.** Every API route declares its allowed roles (deny by default). Councillors and Management get `403` on any write and `404` for drafts, so drafts are not revealed. Tests prove this.
- **Sessions:** signed HS256 token (fixed algorithm, 60 min by default) in an `HttpOnly`, `SameSite=Lax` cookie (`Secure` in production). Nothing sensitive is in localStorage in API mode.
- **CSRF:** state-changing requests must carry `X-Requested-With`, which cross-site forms cannot send.
- **CORS allow-list** from settings (no `*`), `TrustedHostMiddleware`, security headers (nosniff, frame-ancestors, Referrer-Policy, Permissions-Policy, HSTS when HTTPS).
- **Uploads:** extension allow-list + magic-byte check that must agree, size enforced while streaming, random names, path-traversal-safe display names, no orphan files on failure, non-PDF files always download rather than display.
- **Errors:** generic 500 with a reference ID (details only in logs); validation errors list fields without echoing input; API docs off in production.
- **Rate limit** on sign-in; Pydantic limits on every field; pinned dependencies, audited.

The frontend's demo mode repeats the same role rules for the demonstration only: anyone can edit their own browser storage.

## MVP limitations

- The demo has no database and no real accounts.
- No two-step verification, password reset by email or antivirus scanning yet.
- Search covers metadata, not PDF text. Notes are per device and not synced.
- Quorum, notice periods and voting rules are not configured. Attendance is a summary only, pending the council's approved Standing Orders.
- Nothing here is an official council record.

## Before real council records

See the list at the end of [docs/deployment.md](docs/deployment.md#before-real-council-records). The first item is where personal data may be stored under the Data Protection Act No. 3 of 2021.

## Deployment

Render (website and server) and Supabase (database, passwords, papers): follow [docs/deployment.md](docs/deployment.md). Every push to `main` also publishes the demo to GitHub Pages.
