# CouncilConnect (MVP)

A tablet-first portal for council meetings. Councillors open the **meeting pack** on their tablets instead of receiving printed bundles. The Council Secretary creates meetings, builds agendas, uploads papers from Word/PDF and records resolutions.

> **This is a demonstration MVP.** The portal carries the name of Mansa Municipal Council, but every record is sample data: the notices and papers belong to a fictional "Mwamba Municipal Council". There is no database, sign-in has no passwords, and uploads are not kept permanently. See [MVP limitations](#mvp-limitations) before showing it to anyone as a real system.

## What it does

| Area | For | Highlights |
|---|---|---|
| **Home** | Everyone | Next meeting with a large *Open meeting pack* button, newly published or revised papers, outstanding resolutions, announcements |
| **Meetings & Archive** | Everyone | Upcoming and past meetings with search and filters (type, year, status). Each meeting has *Overview*, *Agenda & Papers*, *Minutes*, *Resolutions* and *Attendance* tabs |
| **Meeting pack reader** | Everyone | Agenda outline, the paper in the middle (browser's own PDF viewer), previous/next, zoom, download, open in new tab, version history, private notes. Word/Excel/PowerPoint get a clear download card |
| **Resolutions** | Everyone | Register with filters (status, department, meeting, year); each resolution links back to its meeting and agenda item; overdue items flagged; draft vs recorded kept distinct |
| **Budgets** | Everyone | Document library: approved and supplementary budgets, allocations, estimates, expenditure and performance reports (fictional ZMW figures) |
| **Search** | Everyone | Meeting titles, paper titles and categories, departments, agenda items and resolution wording. It does **not** search inside PDFs |
| **Secretary Desk** | Secretary, Admin | Create/edit/publish meetings; add, edit, reorder and remove agenda items; 3-step upload with Word→PDF guidance; publish/unpublish; new versions (old ones kept as *Superseded*); resolutions; attendance |
| **System overview** | Admin | Demo users, storage notes, counts, reset demo data |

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
│   │   ├── api/v1/          auth, meetings (agenda, attendance), documents, records
│   │   ├── core/            settings, security (sessions, roles, CSRF, rate limit), headers, errors
│   │   ├── schemas/         request/response models
│   │   ├── services/        in-memory store, upload validation
│   │   └── sample_data/     seed.py + generated sample files
│   ├── scripts/build_sample_data.py
│   ├── tests/               pytest
│   └── uploads/             development uploads (git-ignored)
├── docs/                    architecture.md, user-guide.md, deployment.md
├── netlify.toml             frontend build, SPA fallback, security headers, optional /api proxy
├── render.yaml              optional backend blueprint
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

Pick a person on the sign-in screen. No passwords.

| Person | Role | Can |
|---|---|---|
| Cllr. Yellow | Councillor | Read published meetings, papers, minutes, resolutions, budgets; private notes |
| Mrs. Blue | Council Secretary | All of the above + Secretary Desk |
| Mr. Brown | Management | Read meetings, packs, reports, resolution progress |
| Mr. White | System Administrator | Everything + System overview |

Use the name menu at the top right to sign out and switch role.

## Tests and checks

```powershell
# backend (from backend/)
python -m pytest
python -m pip_audit -r requirements.txt

# frontend (from frontend/)
npm test
npm run build      # type-check + production build
npm audit
```

Results at the time of writing (10 December 2026): backend **42 passed**, pip-audit **no known vulnerabilities**; frontend **19 passed**, build clean, npm audit **0 vulnerabilities**.

## Sample data

`backend/app/sample_data/seed.py` is the single source. After changing it run:

```powershell
cd backend
python scripts/build_sample_data.py
```

This regenerates the sample PDFs/Word/Excel files (stamped *fictional sample data*), copies them to `frontend/public/sample-docs/`, and writes `frontend/src/data/seed.json`. A backend test fails if the two copies drift apart.

## Uploads and storage

- **API mode:** records live in server memory and reset when the backend restarts. Uploaded files go to `backend/uploads/` under random names, outside any web root, and are only served through the API after a role check. They are lost on redeploy with most hosts.
- **Demo mode:** records live in the browser's localStorage and uploaded files in its IndexedDB. Nothing is sent anywhere. *System overview → Reset demo data* restores the sample records.
- Accepted: PDF (preferred for publishing), .docx, .xlsx, .pptx, PNG, JPG. Limit: 15 MB (`MAX_UPLOAD_MB`). Type is checked from the file's content, not just its name. Word files are **not** converted to PDF; the interface says so.

## Security in this MVP

What is real, even in the demo:

- **Server-side authorisation.** Every API route declares its allowed roles (deny by default). Councillors and Management get `403` on any write and `404` for drafts, so drafts are not revealed. Tests prove this.
- **Sessions:** signed HS256 token (fixed algorithm, 60 min) in an `HttpOnly`, `SameSite=Lax` cookie (`Secure` in production). Nothing sensitive is in localStorage in API mode.
- **CSRF:** state-changing requests must carry `X-Requested-With`, which cross-site forms cannot send.
- **CORS allow-list** from settings (no `*`), `TrustedHostMiddleware`, security headers (nosniff, frame-ancestors, Referrer-Policy, Permissions-Policy, HSTS when HTTPS).
- **Uploads:** extension allow-list + magic-byte check that must agree, size enforced while streaming, random names, path-traversal-safe display names, no orphan files on failure, non-PDF files always download rather than display.
- **Errors:** generic 500 with a reference ID (details only in logs); validation errors list fields without echoing input; API docs off in production.
- **Rate limit** on demo sign-in; Pydantic limits on every field; pinned dependencies, audited.

The frontend's demo mode repeats the same role rules for the demonstration only: anyone can edit their own browser storage.

## MVP limitations

- No database: data resets on restart (API) or lives per browser (demo).
- No real accounts: demo sign-in only. Must be switched off (`DEMO_LOGIN_ENABLED=false`) and replaced before any real use.
- Uploads are not persistent or backed up; no antivirus scanning.
- Search covers metadata, not PDF text. Notes are per device and not synced.
- Quorum, notice periods and voting rules are not configured. Attendance is a summary only, pending the council's approved Standing Orders.
- Nothing here is an official council record.

## Before production (phase 2)

Following the App MVP Launch Plan: PostgreSQL with migrations and least-privilege user; real accounts with Argon2id hashing and MFA for staff; private object storage for papers with daily off-site backups and a tested restore; audit logging of sign-ins and admin actions; uptime and certificate monitoring; staging environment; CI running tests and audits on every pull request; Data Protection Act No. 3 of 2021 obligations (privacy notice, breach reporting); Standing Orders configured for quorum/attendance. See `docs/deployment.md` and `docs/architecture.md`.

## Deployment

Short version (details in [docs/deployment.md](docs/deployment.md)):

1. Push the repository to GitHub (private). Never commit `.env` files or real council documents.
2. **Netlify:** *Add new site → Import from Git*, pick the repo. `netlify.toml` already sets base `frontend`, command `npm ci && npm run build`, publish `dist` and the SPA fallback. With no backend connected it runs in demo mode.
3. **Backend (optional):** deploy `backend/` to Render or Railway (`render.yaml` provided), then uncomment the `/api/*` proxy in `netlify.toml` with your backend URL and redeploy.
