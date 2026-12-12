const path = require('path');
const express = require('express');
const { runMigrations } = require('./migrate');
const {
  isValidPin,
  hashPin,
  verifyPin,
  sessionCookie,
  getConfig,
  setConfig,
  createSession,
  clearSession,
  isAuthenticated,
} = require('./auth');

// Builds the Express app. `pool` is a mysql2/promise-like pool (or null when no DB is configured).
function createApp({ pool, distDir, migrationsDir } = {}) {
  const app = express();
  app.use(express.json());

  // Schema changes live in server/migrations and run automatically before DB routes are used.
  const ready = pool
    ? runMigrations(pool, migrationsDir || path.join(__dirname, 'migrations'))
        .catch((e) => console.error('Migration failed:', e.message))
    : Promise.resolve();

  const needDb = (req, res, next) =>
    pool ? next() : res.status(503).json({ error: 'Database not configured' });
  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
  const cookieSecure = process.env.NODE_ENV === 'production';

  const requireAuth = wrap(async (req, res, next) => {
    await ready;
    if (!(await isAuthenticated(req, pool))) return res.status(401).json({ error: 'Login required' });
    next();
  });

  app.get('/api/health', async (req, res) => {
    let db = false;
    if (pool) {
      try { await pool.query('SELECT 1'); db = true; } catch (e) { /* db stays false */ }
    }
    res.json({ ok: true, node: process.version, db, time: new Date().toISOString() });
  });

  app.get('/api/auth/status', wrap(async (req, res) => {
    if (!pool) return res.json({ db: false, needsSetup: false, authenticated: false });
    await ready;
    const pinHash = await getConfig(pool, 'pin_hash');
    res.json({
      db: true,
      needsSetup: !pinHash,
      authenticated: pinHash ? await isAuthenticated(req, pool) : false,
    });
  }));

  app.post('/api/auth/setup', needDb, wrap(async (req, res) => {
    await ready;
    const pin = String((req.body && req.body.pin) || '');
    const confirm = String((req.body && req.body.confirm) || '');
    if (!isValidPin(pin)) return res.status(400).json({ error: 'PIN must be 4-6 digits' });
    if (pin !== confirm) return res.status(400).json({ error: 'PIN confirmation does not match' });
    if (await getConfig(pool, 'pin_hash')) return res.status(409).json({ error: 'PIN already set' });
    await setConfig(pool, 'pin_hash', hashPin(pin));
    const token = await createSession(pool);
    res.setHeader('Set-Cookie', sessionCookie(token, { secure: cookieSecure }));
    res.status(201).json({ ok: true });
  }));

  app.post('/api/auth/login', needDb, wrap(async (req, res) => {
    await ready;
    const pin = String((req.body && req.body.pin) || '');
    const pinHash = await getConfig(pool, 'pin_hash');
    if (!pinHash) return res.status(409).json({ error: 'PIN not set' });
    if (!isValidPin(pin) || !verifyPin(pin, pinHash)) {
      return res.status(401).json({ error: 'Wrong PIN' });
    }
    const token = await createSession(pool);
    res.setHeader('Set-Cookie', sessionCookie(token, { secure: cookieSecure }));
    res.json({ ok: true });
  }));

  app.post('/api/auth/logout', needDb, wrap(async (req, res) => {
    await ready;
    await clearSession(pool);
    res.setHeader('Set-Cookie', sessionCookie('', { clear: true, secure: cookieSecure }));
    res.status(204).end();
  }));

  app.get('/api/notes', needDb, requireAuth, wrap(async (req, res) => {
    await ready;
    const [rows] = await pool.query('SELECT id, text, created_at FROM notes ORDER BY id DESC LIMIT 100');
    res.json(rows);
  }));

  app.post('/api/notes', needDb, requireAuth, wrap(async (req, res) => {
    await ready;
    const text = String((req.body && req.body.text) || '').trim().slice(0, 255);
    if (!text) return res.status(400).json({ error: 'text required' });
    const [r] = await pool.query('INSERT INTO notes (text) VALUES (?)', [text]);
    res.status(201).json({ id: r.insertId, text });
  }));

  app.delete('/api/notes/:id', needDb, requireAuth, wrap(async (req, res) => {
    await ready;
    await pool.query('DELETE FROM notes WHERE id = ?', [Number(req.params.id)]);
    res.status(204).end();
  }));

  const dist = distDir || path.join(__dirname, '../client/dist');
  app.use(express.static(dist, {
    setHeaders(res, filePath) {
      if (filePath.endsWith('.webmanifest')) res.type('application/manifest+json');
      if (filePath.endsWith(`${path.sep}sw.js`)) res.setHeader('Cache-Control', 'no-cache');
    },
  }));
  app.get('*', (req, res) => res.sendFile(path.join(dist, 'index.html')));

  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  });

  return app;
}

module.exports = { createApp };
