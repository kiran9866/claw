# Claw — Website + Backend

A small, self-contained Express + SQLite backend behind the static `claw.html` site. No build step, no framework on the frontend, no TypeScript.

## Prerequisites

- **Node.js 20+** (see `engines` in `package.json`). `better-sqlite3` ships prebuilt binaries for current LTS versions on macOS, Linux, and Windows.

## Quick start

```bash
npm install
npm start
```

Then open [http://localhost:3000](http://localhost:3000).

For auto-reload during development:

```bash
npm run dev
```

## What runs where

```
outputs/
├── claw.html          the marketing site (fetches products, posts forms)
├── server.js          Express server — routes, validation, static files
├── db.js              SQLite setup + prepared statements
├── package.json       deps: express, better-sqlite3
├── render.yaml        Render deploy blueprint
├── start.command      double-click launcher for macOS
├── .gitignore         ignores node_modules, *.db, .env, etc.
├── README.md          this file
└── claw.db            SQLite database (created on first run, WAL mode)
```

The DB location is controlled by `DB_PATH` (defaults to `./claw.db` locally).

## Endpoints

| Method | Path                       | Purpose                                          |
| ------ | -------------------------- | ------------------------------------------------ |
| GET    | `/`                        | Serves `claw.html`                               |
| GET    | `/api/products`            | JSON list of featured boutique products          |
| POST   | `/api/contact`             | General inquiry — persists to `contacts`         |
| POST   | `/api/appointments`        | Booking request — persists to `appointments`     |
| GET    | `/api/admin/submissions`   | All contacts + appointments (bearer-protected)   |
| GET    | `/api/health`              | `{ ok: true, ts }`                               |

### Form routing

The site has one visit/contact form. The frontend dispatches it as follows:

- Service is **"Just saying hi"** or **"Boutique Inquiry"** → `POST /api/contact`
- Service is **"Spa & Grooming"**, **"Daycare & Boarding"**, or **"Wellness Counsel"** → `POST /api/appointments`

A "preferred date" field on the form is optional and passes through to the appointment record when present.

### Validation

Required fields for `/api/contact`: `name`, `email` (valid format).
Required fields for `/api/appointments`: `name`, `email`, `service` (must be one of the five allowed).
`preferred_date`, if provided, must be `YYYY-MM-DD`.

Validation failures return `400` with `{ ok: false, errors: { field: "message" } }`.

## Admin — viewing submissions

The admin endpoint is protected by a bearer token read from the `ADMIN_TOKEN` env var.

- **In development** (`NODE_ENV` unset): if `ADMIN_TOKEN` is missing, the server falls back to the placeholder `claw-dev-token-change-me` and logs a warning. This is purely for zero-config local work.
- **In production** (`NODE_ENV=production`): `ADMIN_TOKEN` is **required**. If it's missing the server refuses to start and exits with a clear error. There is no production fallback — set the variable.

Set a token before running:

```bash
ADMIN_TOKEN='your-secret-here' npm start
```

Then curl:

```bash
curl -H 'Authorization: Bearer your-secret-here' \
     http://localhost:3000/api/admin/submissions | jq
```

Example response:

```json
{
  "ok": true,
  "contacts": [
    {
      "id": 1,
      "name": "Jamie Rivers",
      "email": "jamie@example.com",
      "pet": "Fern",
      "service": "Boutique Inquiry",
      "message": "Love the cedar bed — is it in stock?",
      "created_at": "2026-04-19 18:22:04"
    }
  ],
  "appointments": [
    {
      "id": 1,
      "name": "Theo L.",
      "email": "theo@example.com",
      "pet": "Olive",
      "service": "Spa & Grooming",
      "preferred_date": "2026-04-25",
      "notes": "Olive prefers the quiet room.",
      "status": "requested",
      "created_at": "2026-04-19 18:30:11"
    }
  ]
}
```

## Database

- **SQLite** via `better-sqlite3`. Location is controlled by the `DB_PATH` env var — defaults to `./claw.db` locally.
- **WAL mode** for concurrent reads alongside writes.
- Schema is created idempotently on boot (`CREATE TABLE IF NOT EXISTS ...`), so first run just works.
- The parent directory of `DB_PATH` is auto-created if missing, so you can point at a mounted disk (e.g. `DB_PATH=/opt/render/project/src/data/claw.db`) and the folder will be there when the server boots.

To inspect data directly (adjust path if `DB_PATH` is set):

```bash
sqlite3 claw.db 'SELECT id, name, email, service, created_at FROM contacts ORDER BY id DESC LIMIT 10;'
sqlite3 claw.db 'SELECT id, name, service, preferred_date, created_at FROM appointments ORDER BY id DESC LIMIT 10;'
```

To reset:

```bash
rm claw.db claw.db-journal claw.db-wal claw.db-shm 2>/dev/null
```

## Environment variables

| Var            | Required | Default              | Notes                                                 |
| -------------- | -------- | -------------------- | ----------------------------------------------------- |
| `PORT`         | no       | `3000`               | Render (and most hosts) inject this automatically.    |
| `NODE_ENV`     | no       | (unset)              | Set to `production` to enable fail-closed behaviors.  |
| `ADMIN_TOKEN`  | **yes in prod** | dev placeholder | Required when `NODE_ENV=production` or the server exits. |
| `DB_PATH`      | no       | `./claw.db`          | Point at a mounted disk for persistent storage.       |

## Deploy to Render

This repo ships with a `render.yaml` Blueprint, so you can deploy in a few clicks.

1. **Push to GitHub.** Initialize a repo in this folder and push it up:

   ```bash
   git init
   git add .
   git commit -m "Initial commit — Claw site + backend"
   git remote add origin git@github.com:<you>/claw.git
   git push -u origin main
   ```

   `.gitignore` already excludes `node_modules`, `*.db`, `.env`, and `package-lock.json`.

2. **Create the service on Render.**

   - Go to [dashboard.render.com](https://dashboard.render.com/) → **New** → **Blueprint**.
   - Connect the GitHub repo. Render reads `render.yaml` and proposes a free-tier web service.
   - Click **Apply**.

3. **Set the `ADMIN_TOKEN` secret.**

   Because `render.yaml` marks `ADMIN_TOKEN` as `sync: false`, Render won't let the service start until you provide a value.

   - In the service's **Environment** tab, add `ADMIN_TOKEN` with a long random string (e.g. the output of `openssl rand -hex 32`).
   - Save. Render will redeploy automatically.

4. **Hit Deploy** (if not auto-triggered) and wait for the build/start logs to go green. You'll see:

   ```
   Claw is open for business → http://localhost:10000
     · env:    production
     · db:     ./data/claw.db
     ✓  ADMIN_TOKEN loaded from env.
   ```

5. **Verify.**

   ```bash
   curl https://<your-service>.onrender.com/api/health
   curl -H 'Authorization: Bearer <your-admin-token>' \
        https://<your-service>.onrender.com/api/admin/submissions | jq
   ```

### Free-tier trade-offs (what to expect)

The blueprint ships on Render's **free** plan, which keeps costs at $0 but has two behaviors worth knowing before you point real customers at it:

- **The SQLite DB is ephemeral.** Free-tier web services don't get a persistent disk, so `data/claw.db` is wiped on every deploy, manual restart, and any time Render recycles the underlying container. Contacts and appointments submitted via the form will be lost whenever the service restarts. This is fine for a demo or preview site — not for anything you care about keeping.
- **The service spins down after ~15 minutes of inactivity.** The first request after a sleep wakes it back up, which takes roughly 30–60 seconds. Subsequent requests are fast. If the site gets steady traffic, this rarely matters; if it's quiet, the first visitor of the day will wait. You can paper over this with an external uptime pinger (UptimeRobot, Cron-job.org, etc.) hitting `/api/health` every ~10 minutes — Render's Terms allow it as long as it isn't abusive.

### Upgrading to persistent storage

When you're ready for real data durability, edit `render.yaml`:

1. Change `plan: free` → `plan: starter` (currently $7/mo — the cheapest tier that supports disks).
2. Add back a disk block and point `DB_PATH` at the mount:

   ```yaml
       envVars:
         - key: DB_PATH
           value: /opt/render/project/src/data/claw.db
       disk:
         name: claw-data
         mountPath: /opt/render/project/src/data
         sizeGB: 1
   ```

3. Commit, push, and let Render redeploy. Starter services also run 24/7 (no spin-down), so cold starts go away too.

One caveat: the upgrade doesn't migrate data that was written on the free tier — anything submitted before the switch is gone. If you need to preserve early submissions, curl `/api/admin/submissions` and save the JSON before flipping the plan.

### Migrating away from SQLite

For small, single-node deployments SQLite on a mounted disk is perfectly fine. If you outgrow it, swap `db.js` for a client against a managed Postgres (Render offers one) — the prepared-statement shape already lines up closely.

## Notes & limits

- No auth beyond the admin bearer token. Fine for a single-operator studio; swap for session auth if it ever grows.
- No outbound email — submissions sit in SQLite until someone curls `/api/admin/submissions` or opens the DB. Add Nodemailer (or a transactional provider) when you want inbox notifications.
- No rate limiting. Add `express-rate-limit` on `/api/contact` and `/api/appointments` if the form starts getting spammed.
- Products are defined in `server.js` as an inline array — easiest to edit, no admin UI required.

## Changing the port

```bash
PORT=4000 npm start
```
