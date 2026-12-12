const path = require('path');
const express = require('express');

// Builds the Express app. `pool` is a mysql2/promise-like pool (or null when no DB is configured).
function createApp({ pool, distDir } = {}) {
  const app = express();
  app.use(express.json());

  const ready = pool
    ? pool.query(`CREATE TABLE IF NOT EXISTS notes (
        id INT AUTO_INCREMENT PRIMARY KEY,
        text VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )`).catch((e) => console.error('DB init failed:', e.message))
    : Promise.resolve();

  const needDb = (req, res, next) =>
    pool ? next() : res.status(503).json({ error: 'Database not configured' });
  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

  app.get('/api/health', async (req, res) => {
    let db = false;
    if (pool) {
      try { await pool.query('SELECT 1'); db = true; } catch (e) { /* db stays false */ }
    }
    res.json({ ok: true, node: process.version, db, time: new Date().toISOString() });
  });

  app.get('/api/notes', needDb, wrap(async (req, res) => {
    await ready;
    const [rows] = await pool.query('SELECT id, text, created_at FROM notes ORDER BY id DESC LIMIT 100');
    res.json(rows);
  }));

  app.post('/api/notes', needDb, wrap(async (req, res) => {
    await ready;
    const text = String((req.body && req.body.text) || '').trim().slice(0, 255);
    if (!text) return res.status(400).json({ error: 'text required' });
    const [r] = await pool.query('INSERT INTO notes (text) VALUES (?)', [text]);
    res.status(201).json({ id: r.insertId, text });
  }));

  app.delete('/api/notes/:id', needDb, wrap(async (req, res) => {
    await ready;
    await pool.query('DELETE FROM notes WHERE id = ?', [Number(req.params.id)]);
    res.status(204).end();
  }));

  const dist = distDir || path.join(__dirname, '../client/dist');
  app.use(express.static(dist));
  app.get('*', (req, res) => res.sendFile(path.join(dist, 'index.html')));

  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  });

  return app;
}

module.exports = { createApp };
