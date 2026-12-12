const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const fs = require('fs');
const path = require('path');
const { createApp } = require('../createApp');

const distDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dist-'));
fs.writeFileSync(path.join(distDir, 'index.html'), '<html>spa</html>');

function fakePool() {
  const calls = [];
  const pool = {
    calls,
    async getConnection() { return { query: (s, p) => pool.query(s, p), release() {} }; },
    async query(sql, params) {
      calls.push([sql, params]);
      if (/^SELECT id/.test(sql)) return [[{ id: 1, text: 'hi' }]];
      if (/^INSERT/.test(sql)) return [{ insertId: 7 }];
      return [[]];
    },
  };
  return pool;
}

async function withServer(pool, fn) {
  const server = createApp({ pool, distDir }).listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  try { await fn(base); } finally { server.close(); }
}

test('health without DB reports db:false', () =>
  withServer(null, async (base) => {
    const body = await (await fetch(base + '/api/health')).json();
    assert.equal(body.ok, true);
    assert.equal(body.db, false);
  }));

test('health with DB reports db:true', () =>
  withServer(fakePool(), async (base) => {
    assert.equal((await (await fetch(base + '/api/health')).json()).db, true);
  }));

test('notes endpoints return 503 without DB', () =>
  withServer(null, async (base) => {
    assert.equal((await fetch(base + '/api/notes')).status, 503);
  }));

test('GET /api/notes lists rows', () =>
  withServer(fakePool(), async (base) => {
    assert.deepEqual(await (await fetch(base + '/api/notes')).json(), [{ id: 1, text: 'hi' }]);
  }));

test('POST /api/notes validates and inserts (trimmed, parameterised)', () => {
  const pool = fakePool();
  return withServer(pool, async (base) => {
    const post = (body) => fetch(base + '/api/notes', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    assert.equal((await post({ text: '   ' })).status, 400);
    const ok = await post({ text: '  hello  ' });
    assert.equal(ok.status, 201);
    assert.deepEqual(await ok.json(), { id: 7, text: 'hello' });
    const insert = pool.calls.find(([s]) => /^INSERT INTO notes/.test(s));
    assert.deepEqual(insert[1], ['hello']);
  });
});

test('DELETE /api/notes/:id deletes by numeric id', () => {
  const pool = fakePool();
  return withServer(pool, async (base) => {
    assert.equal((await fetch(base + '/api/notes/5', { method: 'DELETE' })).status, 204);
    const del = pool.calls.find(([s]) => /^DELETE/.test(s));
    assert.deepEqual(del[1], [5]);
  });
});

test('DB errors become 500 JSON', () => {
  const pool = fakePool();
  const orig = pool.query;
  pool.query = async (sql, p) => { if (/^SELECT id/.test(sql)) throw new Error('boom'); return orig(sql, p); };
  return withServer(pool, async (base) => {
    const r = await fetch(base + '/api/notes');
    assert.equal(r.status, 500);
    assert.deepEqual(await r.json(), { error: 'Server error' });
  });
});

test('unknown routes fall back to the SPA index', () =>
  withServer(null, async (base) => {
    assert.match(await (await fetch(base + '/some/page')).text(), /spa/);
  }));
