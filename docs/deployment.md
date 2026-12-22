# Deployment

Netlify hosts the **static frontend only**. The FastAPI backend is a separate service (for example Render or Railway). The frontend works on its own in demo mode, so you can deploy it first and connect the backend later.

## 1. Push to GitHub

From the `councilconnect` folder (a local repository is already initialised):

```powershell
git status
git remote add origin https://github.com/<your-account>/councilconnect.git
git push -u origin main
```

Create the GitHub repository as **private** first. Check that no `.env` file and no real council documents are included (`.gitignore` already excludes `.env`, `backend/uploads/`, `node_modules/` and build output).

## 2. Frontend on Netlify

1. Netlify → **Add new site → Import an existing project → GitHub** → choose the repository.
2. Netlify reads `netlify.toml`: base directory `frontend`, build command `npm ci && npm run build`, publish directory `dist`, Node 24, SPA fallback (`/* → /index.html 200`) so nested routes work after a refresh, and security headers.
3. Deploy. With no backend connected, the site runs in **demo mode** (banner at the top; data stays in each visitor's browser).

Environment variables (Site settings → Environment variables), all optional:

| Variable | Default | Meaning |
|---|---|---|
| `VITE_API_MODE` | `auto` | `auto`, `api` or `mock` |
| `VITE_API_BASE_URL` | `/api/v1` | Keep the default and use the proxy below |

`VITE_*` values are compiled into public JavaScript. Never put secrets in them.

## 2b. Or: demo on GitHub Pages

The repository includes `.github/workflows/pages.yml`, which builds the frontend in demo mode and publishes it to GitHub Pages on every push to `main`.

1. GitHub → the repository → **Settings → Pages** → **Source: GitHub Actions**.
2. Push to `main` (or run the workflow from the **Actions** tab).
3. The site appears at `https://<account>.github.io/<repository>/`.

Notes: GitHub Pages on a **private** repository needs a paid GitHub plan; on the free plan the repository must be public. Pages serves static files only, so the site always runs in demo mode (data stays in each visitor's browser). The build sets `VITE_BASE=/<repository>/` so links work under the sub-path, and copies `index.html` to `404.html` so deep links work after a refresh. The security headers in `netlify.toml` do not apply on Pages.

## 3. Backend on Render (or Railway)

1. Render → **New → Blueprint** and select the repository (uses `render.yaml`), or **New → Web Service** with root directory `backend`.
2. Build command: `pip install -r requirements.txt`
3. Start command (several workers, no auto-reload, proxy headers for correct client IPs, no server banner):

   ```text
   uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 2 --proxy-headers --forwarded-allow-ips="*" --no-server-header
   ```

4. Environment variables:

| Variable | Example | Notes |
|---|---|---|
| `ENVIRONMENT` | `production` | Turns off `/docs`; requires `SECRET_KEY` |
| `SECRET_KEY` | (generated) | 32+ random characters; Render can generate it |
| `COOKIE_SECURE` | `true` | Required over HTTPS; also enables HSTS |
| `COOKIE_SAMESITE` | `lax` | Keep `lax` when using the Netlify proxy |
| `ALLOWED_HOSTS` | `councilconnect-api.onrender.com` | Hostnames the API answers to |
| `CORS_ORIGINS` | `https://your-site.netlify.app` | Exact origins; only needed for direct cross-origin calls |
| `DEMO_LOGIN_ENABLED` | `true` | **Demo only.** Set `false` for any real use |
| `MAX_UPLOAD_MB` | `15` | Upload limit |

5. Check `https://<backend>/health` returns `{"status":"ok", ...}`.

> Note: with `--workers 2`, each worker keeps its own in-memory data and rate-limit counters. That is acceptable for a demo; it is one of the reasons a database is required before real use. For a consistent demo, use `--workers 1`.

## 4. Connect Netlify to the backend

In `netlify.toml`, uncomment the proxy block and set your backend URL:

```toml
[[redirects]]
  from = "/api/*"
  to = "https://councilconnect-api.onrender.com/api/:splat"
  status = 200
  force = true
```

Keep it **above** the SPA fallback. Commit, push, and Netlify redeploys. The site now detects the API automatically (no demo banner). Because the browser only ever talks to the Netlify domain, the session cookie is first-party and works on iPad/Safari too.

## 5. After deploying

- Open the site on a tablet and a phone; sign in as each role; open a meeting pack; upload a PDF as the Secretary; refresh on a nested page.
- Check headers at securityheaders.com and that `/docs` on the backend returns 404 in production.

## Going live for real (not the MVP)

Do not use this MVP for real council records until the phase 2 items in the README are done: database with backups and a tested restore, real accounts with MFA, private document storage, audit logging, monitoring, a staging site, and Data Protection Act No. 3 of 2021 obligations. Then follow the go-live runbook in the App MVP Launch Plan (quiet weekday morning, smoke test, rollback trigger).
