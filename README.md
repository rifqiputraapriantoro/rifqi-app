# rifqiputra.com – React + Express + MySQL

A personal mobile-first web app for cPanel shared hosting (CloudLinux Passenger, Node 22):
a **React (Vite)** frontend, an **Express** API and a **MySQL** database. Open with a PIN, then use the home menus
(Pelajaran, Catatan). Kimia includes Materi → Tabel periodik, with school jembatan keledai for groups 1A–8A and periods 2–3.

Live at https://rifqiputra.com. Agent and contributor rules are in [AGENTS.md](AGENTS.md).

## Project structure
| Path | Purpose |
|---|---|
| `app.js` | Passenger startup file, loads `server/app.js` |
| `server/app.js` | Entry point: MySQL pool from env vars, starts the server |
| `server/migrate.js`, `server/migrations/` | Migration runner and migration files (run automatically on startup) |
| `docker-compose.yml` | Local MySQL for development |
| `server/createApp.js` | Express app factory: routes, static files, SPA fallback, error handler |
| `server/auth.js` | PIN hash + session cookie helpers (`config` table) |
| `server/test/` | Server tests (`node:test`, fake DB pool) |
| `client/` | Vite + React app (`src/App.jsx`, `src/menu.js`, tests in `src/__tests__/`) |
| `deploy/deploy.js` | FTP deploy script (`--dry-run` supported) |
| `AGENTS.md` / `CLAUDE.md` | Instructions for AI agents (CLAUDE.md imports AGENTS.md) |
| `.env.example` | Example environment variables |

## API
| Method & path | Description |
|---|---|
| `GET /api/health` | `{ok, node, db, time}`; `db` is false without a working database |
| `GET /api/auth/status` | `{db, needsSetup, authenticated}` |
| `POST /api/auth/setup` | First launch: body `{"pin":"1234","confirm":"1234"}` (4–6 digits). Stores a hash in `config` |
| `POST /api/auth/login` | Body `{"pin":"..."}`. Sets an HttpOnly `sid` cookie |
| `POST /api/auth/logout` | Clears the session, returns 204 |
| `GET /api/notes` | List the latest 100 notes (login required) |
| `POST /api/notes` | Body `{"text": "..."}`, max 255 chars; returns 201, or 400 if empty |
| `DELETE /api/notes/:id` | Delete a note, returns 204 |

The notes routes return 503 if no database is configured and 401 if the PIN session is missing. The `notes` and `config` tables are created by migrations.

## Environment variables
| Variable | Used by | Notes |
|---|---|---|
| `DB_HOST` | server | Default `localhost` |
| `DB_PORT` | server | Default 3306. Local Docker MySQL uses 3307 |
| `DB_USER`, `DB_PASS`, `DB_NAME` | server | Set in cPanel (Node.js app → Environment variables); the `rifg4821_` prefix applies on the host |
| `PORT` | server | Local only, default 3000 |
| `FTP_HOST`, `FTP_USER`, `FTP_PASS` | deploy | Prompted if not set. Never commit them |
| `REMOTE_DIR` | deploy | Optional subfolder inside the FTP root |

## Run locally
```bash
npm install && npm --prefix client install    # first time only
npm run dev                                   # http://localhost:5173 (React) + API on :3000
```
Local settings go in a git-ignored `.env` file (loaded automatically by `npm run dev` and `npm start`):
```bash
cp .env.example .env    # then edit DB_HOST, DB_USER, DB_PASS, DB_NAME
```
Local database (recommended, via Docker): `docker compose up -d` (MySQL on **port 3307**). The defaults in `.env.example` match it.

Without a database the page asks you to start MySQL. On first launch you create a 4–6 digit PIN; later visits ask for that PIN. To use the app, run MySQL
(local or Docker) and fill in `.env`, or pass the settings inline:
```bash
DB_HOST=127.0.0.1 DB_PORT=3307 DB_USER=rifqi DB_PASS=devpass DB_NAME=rifqi_dev npm run dev
```
Production-style run (one server on http://localhost:3000): `npm run build && npm start`

## Install on a phone
After a deploy to https://rifqiputra.com, open the site in the phone browser. Android Chrome shows **Install app** (or the browser menu → Add to Home screen). On iPhone, use **Share → Add to Home Screen**. The installed icon opens the app without the browser address bar. The service worker is registered only in the production build, so `npm run dev` does not install a worker.

## Scripts
| Command | What it does |
|---|---|
| `npm run dev` | API (:3000) + Vite dev server (:5173) with `/api` proxy |
| `npm run build` | Build the React app into `client/dist` |
| `npm start` | Start the server |
| `npm test` | Server and client tests (`test:server`, `test:client`) |
| `npm run deploy` | Build, then upload over FTP |
| `npm run deploy:dry` | List the files that would be uploaded |

## Database migrations
All schema changes and seed/config data go through migrations in `server/migrations/`. Never edit tables by hand
or change an old migration. To change the database, add a new file with the next number:
```js
// server/migrations/002_add_note_color.js
module.exports = {
  async up(db) {
    await db.query("ALTER TABLE notes ADD COLUMN color VARCHAR(20) NOT NULL DEFAULT 'yellow'");
  },
};
```
Pending migrations run automatically, in filename order, whenever the service starts (locally and on the host),
and are recorded in the `schema_migrations` table. A failing migration stops the run and is retried on the next start.
Deploy uploads the migration files; **Restart** the app in cPanel to apply them.

## Tests
`npm test` runs the server tests (node:test, including the migration runner) and the client tests (Vitest + Testing Library). They need no real database.
Every change to app flow must come with new or updated tests.

## Deploying to cPanel

### One-time setup
1. **FTP Accounts**: create an account (for example `rifqiftp@rifqiputra.com`) with the directory
   `rifqiputra-app`. This places the FTP root at `/home/rifg4821/rifqiputra-app`, outside `public_html`.
   Avoid `$ ! \` and quotes in the password.
2. **Manage My Databases**: create a database and a user, then add the user to the database with all privileges.
3. **Setup Node.js App → Create Application**:
   - Node.js version: 22 (not the default 10.x)
   - Mode: Production
   - Application root: `rifqiputra-app`
   - Application URL: `rifqiputra.com`, path empty
   - Startup file: `app.js`
   - Environment variables: `DB_HOST=localhost`, `DB_USER`, `DB_NAME`, `DB_PASS`. Click **DONE** on each row, then **SAVE**.
4. Rename `public_html/index.php` (the placeholder page) to `index.php.bak`.

### Each deploy
```bash
# one-time: put FTP_HOST, FTP_USER (and optionally FTP_PASS) in your git-ignored .env
npm run deploy      # builds React, uploads, touches tmp/restart.txt
# FTP_PASS not in .env? The script asks for it (hidden)
```
The script uploads `app.js`, `server/app.js`, `server/createApp.js`, `server/auth.js`, `server/migrate.js`,
`server/migrations/**`, `package.json`, `client/dist/**` and `tmp/restart.txt`. It never uploads `node_modules` or secrets.
After the **first** deploy, or whenever dependencies change, open the Node.js app page in cPanel, click
**Run NPM Install**, then **Restart**.

When you add a new server file, add it to the `files` list in `deploy/deploy.js`.

## Troubleshooting
| Problem | Fix |
|---|---|
| `530 Login authentication failed` | Wrong FTP username or password. The username must be the full `name@domain`. Reset the password in cPanel and export it |
| FTP connects but the files are in the wrong place | Check the FTP account's directory is `rifqiputra-app` |
| "package.json file is required" in cPanel | Nothing is uploaded yet; run the deploy |
| Old placeholder page still shows | Rename `public_html/index.php` and restart the app |
| App error or 503 page | Read `stderr.log` in `/home/rifg4821/rifqiputra-app` |
| Page says database is not ready | Check the `DB_*` variables, the user's privileges on the database, then Restart |
