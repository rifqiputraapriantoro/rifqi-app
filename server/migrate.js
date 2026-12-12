const fs = require('fs');
const path = require('path');

// Runs pending migrations from `dir` in filename order. Each file exports `async up(db)`.
// Applied names are stored in `schema_migrations`. A DB-level lock keeps concurrent
// processes (Passenger can start several) from running the same migration twice.
async function runMigrations(pool, dir) {
  const conn = await pool.getConnection();
  try {
    await conn.query("SELECT GET_LOCK('app_migrations', 60)");
    await conn.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name VARCHAR(255) PRIMARY KEY,
      applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);
    const [rows] = await conn.query('SELECT name FROM schema_migrations');
    const applied = new Set(rows.map((r) => r.name));
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort();
    const ran = [];
    for (const file of files) {
      if (applied.has(file)) continue;
      await require(path.join(dir, file)).up(conn);
      await conn.query('INSERT INTO schema_migrations (name) VALUES (?)', [file]);
      console.log('Migration applied:', file);
      ran.push(file);
    }
    return ran;
  } finally {
    try { await conn.query("SELECT RELEASE_LOCK('app_migrations')"); } catch (e) { /* ignore */ }
    conn.release();
  }
}

module.exports = { runMigrations };
