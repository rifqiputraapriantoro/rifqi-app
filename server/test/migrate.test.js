const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const fs = require('fs');
const path = require('path');
const { runMigrations } = require('../migrate');

function setup(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mig-'));
  for (const [name, body] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), body);
  return dir;
}

function memoryPool(initiallyApplied = []) {
  const applied = [...initiallyApplied];
  const log = [];
  const conn = {
    async query(sql, params) {
      log.push(sql.trim().split(/\s+/).slice(0, 3).join(' '));
      if (/^SELECT name FROM schema_migrations/.test(sql)) return [applied.map((name) => ({ name }))];
      if (/^INSERT INTO schema_migrations/.test(sql)) applied.push(params[0]);
      return [[]];
    },
    release() { log.push('release'); },
  };
  return { applied, log, getConnection: async () => conn };
}

const mig = (tag) => `module.exports={async up(db){await db.query('${tag}')}}`;

test('applies pending migrations in filename order and records them', async () => {
  const dir = setup({ '002_b.js': mig('B'), '001_a.js': mig('A') });
  const pool = memoryPool();
  const ran = await runMigrations(pool, dir);
  assert.deepEqual(ran, ['001_a.js', '002_b.js']);
  assert.deepEqual(pool.applied, ['001_a.js', '002_b.js']);
  assert.ok(pool.log.indexOf('A') < pool.log.indexOf('B'));
});

test('skips already-applied migrations (idempotent)', async () => {
  const dir = setup({ '001_a.js': mig('A'), '002_b.js': mig('B') });
  const pool = memoryPool(['001_a.js']);
  assert.deepEqual(await runMigrations(pool, dir), ['002_b.js']);
  assert.deepEqual(await runMigrations(pool, dir), []);
});

test('stops at a failing migration, does not record it, still releases the connection', async () => {
  const dir = setup({
    '001_ok.js': mig('OK'),
    '002_bad.js': 'module.exports={async up(){throw new Error("nope")}}',
    '003_never.js': mig('NEVER'),
  });
  const pool = memoryPool();
  await assert.rejects(runMigrations(pool, dir), /nope/);
  assert.deepEqual(pool.applied, ['001_ok.js']);
  assert.ok(!pool.log.includes('NEVER'));
  assert.equal(pool.log.at(-1), 'release');
});

test('the real notes migration creates the notes table', async () => {
  const sqls = [];
  await require('../migrations/001_create_notes.js').up({ query: async (s) => sqls.push(s) });
  assert.match(sqls[0], /CREATE TABLE IF NOT EXISTS notes/);
});

test('the real config migration creates the config table', async () => {
  const sqls = [];
  await require('../migrations/002_create_config.js').up({ query: async (s) => sqls.push(s) });
  assert.match(sqls[0], /CREATE TABLE IF NOT EXISTS config/);
  assert.match(sqls[0], /`key` VARCHAR\(64\) PRIMARY KEY/);
});
