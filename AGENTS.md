# AGENTS.md

Instructions for AI coding agents working in this repo. **Keep this file current** (see "Standing rules").

## Standing rules
1. **Update this file in the same change** whenever a module, file, route, env var, script or deploy step is added, removed or renamed. Update the "Module map" and "API" sections below.
2. **Write or update unit tests for every change that touches app flow** (routes, DB access, React behaviour, deploy logic). No flow change is done until `npm test` passes.
3. Never commit secrets (`.env`, FTP/DB passwords). Never print them in chat or logs.
4. **Every database change goes through a migration**: table/column/index changes AND seed or config data. Never create or alter tables in app code, by hand in phpMyAdmin, or by editing an existing migration. Add a new file `server/migrations/NNN_description.js` (next number, exports `async up(db)`, written to be safe to re-run where practical, e.g. `IF NOT EXISTS`). Migrations run automatically on service start and are recorded in `schema_migrations`. Add a test for each new migration.
5. Keep the server CommonJS (Passenger startup is most reliable with it).

## Overview
React (Vite) frontend + Express API + MySQL, hosted on cPanel shared hosting (CloudLinux Passenger, Node 22) at https://rifqiputra.com. Deployed over FTP into `/home/rifg4821/rifqiputra-app` (outside `public_html`).

## Module map
| Path | Role |
|---|---|
| `app.js` | Passenger startup shim: `require('./server/app.js')` |
| `server/app.js` | Wiring only: builds MySQL pool from env, calls `createApp`, listens |
| `server/migrate.js` | Migration runner (ordered, tracked in `schema_migrations`, DB lock) |
| `server/migrations/` | `NNN_name.js` migrations (`up(db)`); run automatically on startup |
| `server/test/migrate.test.js` | Migration runner tests |
| `docker-compose.yml` | Local MySQL (matches `.env.example`) |
| `server/createApp.js` | Express app factory `createApp({pool, distDir})`: routes, static + SPA fallback, error handler |
| `server/auth.js` | PIN hashing, config-table session helpers, cookie parse/set |
| `server/test/app.test.js` | Server tests (`node:test`, fake pool, no real DB needed) |
| `server/test/pwa.test.js` | Checks the install manifest, icons, and service worker |
| `client/src/App.jsx` | React UI: PIN setup/login, home menus, nested screens, notes |
| `client/src/menu.js` | Home menu tree (Pelajaran → Kimia/Matematika, Catatan). Kimia includes Materi → Tabel periodik |
| `client/src/periodic.js` | Element data, golongan mnemonics, and table cell layout |
| `client/src/PeriodicTable.jsx` | Periodic table plus “Cara hafal” tab |
| `client/src/style.css` | Mobile-first youthful layout |
| `client/src/__tests__/App.test.jsx` | Client tests (Vitest + Testing Library, mocked `fetch`) |
| `client/public/manifest.webmanifest` | Install manifest (standalone, home-screen icons) |
| `client/public/sw.js` | Service worker so phones can install the app; API calls stay on the network |
| `client/public/icons/` | Home-screen icons (192, 512, maskable, Apple touch icon) |
| `client/vite.config.js` | Vite config, `/api` dev proxy to :3000, Vitest jsdom env |
| `deploy/deploy.js` | FTP uploader (`basic-ftp`); `--dry-run` lists files |
| `README.md` | Human setup/deploy guide |

## API
- `GET /api/health` → `{ok, node, db, time}` (`db` false if no/failed DB)
- `GET /api/auth/status` → `{db, needsSetup, authenticated}`
- `POST /api/auth/setup {pin, confirm}` · `POST /api/auth/login {pin}` · `POST /api/auth/logout` (PIN is 4–6 digits, hashed in `config.pin_hash`; session cookie `sid`; `config` table from migration `002_create_config.js`)
- `GET /api/notes` · `POST /api/notes {text}` · `DELETE /api/notes/:id` (503 if DB not configured; 401 if not logged in; `notes` table created by migration `001_create_notes.js`)

## Environment variables
`DB_HOST` (default `localhost`), `DB_PORT` (default 3306; local Docker MySQL uses 3307), `DB_USER`, `DB_PASS`, `DB_NAME` (server, set in cPanel Node.js app). Deploy: `FTP_HOST`, `FTP_USER`, `FTP_PASS`, optional `REMOTE_DIR` (read from `.env` by `npm run deploy`; shell env vars also work). Locally these load from a git-ignored `.env` (see `.env.example`) via `node --env-file-if-exists=.env` in `dev`/`start`; on the host cPanel provides them. `PORT` (local, default 3000), `NODE_ENV` set by cPanel.

## Commands
- `docker compose up -d` – local MySQL on port 3307 (then `cp .env.example .env`)
- `npm run dev` – API (:3000) + Vite dev server
- `npm test` – server + client tests (`test:server`, `test:client`)
- `npm run build` – build React into `client/dist`
- `npm run deploy` – build, then FTP upload (prompts for password if `FTP_PASS` unset)
- `npm run deploy:dry` – list files that would upload

## Deploy notes
- Uploaded: `app.js`, `server/app.js`, `server/createApp.js`, `server/auth.js`, `server/migrate.js`, `server/migrations/**`, `package.json`, `client/dist/**`, `tmp/restart.txt`. **If a new server file is added, add it to the `files` list in `deploy/deploy.js`.**
- If dependencies changed, run **Run NPM Install** in cPanel → Setup Node.js App, then Restart.
- Debug server errors via `stderr.log` in the app root.
