# Deployment

| Part | Where | Notes |
|---|---|---|
| Website (React) | Netlify | Forwards `/api/*` to the server, so the browser sees one address and the session cookie is first-party |
| Server (FastAPI) | Render | The only part that can reach Supabase |
| Records, passwords, papers | Supabase | PostgreSQL, Auth and a private Storage bucket |
| Public demo | GitHub Pages | Separate. No server, no accounts; data stays in each visitor's browser |

Use an email address the council controls for all three services, and turn on two-step verification on each.

> **Sample records only, for now.** Section 70 of the Data Protection Act No. 3 of 2021 says personal data must be stored in Zambia unless an exception applies, and Supabase has no African region. Do not enter real councillors, contacts or council papers until the council has settled this. See [Before real council records](#before-real-council-records).

## 1. Supabase

1. New project, region **Central EU (Frankfurt)**. Save the database password in a password manager.
2. **Connect → Session pooler**: copy the connection string and put the database password in it. This is `DATABASE_URL`. (Render cannot use the direct connection, which is IPv6 only.) If the password has characters such as `@`, `:` or `/`, choose one with letters and digits only.
3. **Project Settings → API Keys**: copy a **secret** key (`sb_secret_…`). This is `SUPABASE_SECRET_KEY`. It can do anything in the project, so it goes in Render and nowhere else.
4. The project URL (`https://….supabase.co`) is `SUPABASE_URL`.
5. **Authentication → Sign In / Providers**: turn off **Allow new users to sign up**. ICT makes the accounts, in the app.

Nothing else is set up by hand: the server makes its own tables and the private `papers` bucket.

## 2. Server on Render

1. **New → Blueprint**, choose the repository. `render.yaml` describes the service.
2. Fill in the values Render asks for: the three from Supabase, and `FIRST_ADMIN_EMAIL`, `FIRST_ADMIN_NAME` and `FIRST_ADMIN_PASSWORD` for the first ICT account (at least 10 characters; it must be changed at first sign-in).
3. Wait for the deploy, then open `https://<service>.onrender.com/health`. It should show `"status":"ok"`.
4. If Render gave the service another address, set `ALLOWED_HOSTS` to it and use it in `netlify.toml`.
5. After the first sign-in, delete `FIRST_ADMIN_PASSWORD` in Render.

On every deploy `python -m app.prepare` runs first. It applies new migrations; the first time, it also loads the sample records and makes the first account.

The free plan sleeps after 15 minutes and takes about a minute to wake. Move the service to a paid plan before showing it to anyone.

## 3. Website on Netlify

1. **Add new site → Import an existing project → GitHub**, choose the repository. `netlify.toml` holds the settings.
2. Check the server's address in the `/api/*` rule in `netlify.toml`.
3. Open the site, sign in as ICT, choose a new password, then add everyone else in **Settings**: councillors first, then their committees, then **Accounts**.

## 4. Check it

- Sign in as each role on a tablet and a phone.
- Upload a paper, restart the server in Render, and open the paper again.
- As a councillor, open `/desk` and `/settings`: both must refuse.
- `https://<service>.onrender.com/docs` must return 404.

## Settings

See `backend/.env.example` for every setting. The server refuses to start in production without `SECRET_KEY`, or with a database but no Supabase keys. When `DATABASE_URL` is set, demo sign-in is always off.

`VITE_*` values are compiled into public JavaScript. Never put secrets in them.

## Going back

- **Bad release:** Render → the service → **Rollback**; Netlify → **Deploys** → publish the earlier one.
- **Database change:** add a new migration that reverses it. Take a copy first with `pg_dump "$DATABASE_URL" --schema councilconnect`.
- The free Supabase plan has **no automatic backups**.

## Before real council records

1. Where the data may be kept: an approved route under section 71 of the Act, or a server in Zambia. The app needs PostgreSQL and Supabase Auth and Storage, all of which can be [self-hosted](https://supabase.com/docs/guides/self-hosting). Also registration as a data controller (section 19) and a privacy notice.
2. Daily backups, kept somewhere else, and a tested restore.
3. Two-step verification for staff.
4. A database user with only the rights the server needs.
5. Virus scanning of uploads, uptime monitoring, and a separate test copy.
