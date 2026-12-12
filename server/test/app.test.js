const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const fs = require('fs');
const path = require('path');
const { createApp } = require('../createApp');
const { hashPin } = require('../auth');

const distDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dist-'));
fs.writeFileSync(path.join(distDir, 'index.html'), '<html>spa</html>');

function fakePool(opts = {}) {
  const calls = [];
  const config = { ...(opts.config || {}) };
  const notes = opts.notes || [{ id: 1, text: 'hi' }];
  const pool = {
    calls,
    config,
    notes,
    async getConnection() { return { query: (s, p) => pool.query(s, p), release() {} }; },
    async query(sql, params) {
      calls.push([sql, params]);
      if (/SELECT `value` FROM config/.test(sql)) {
        const value = config[params[0]];
        return [value == null ? [] : [{ value }]];
      }
      if (/INSERT INTO config/.test(sql)) {
        config[params[0]] = params[1];
        return [{ affectedRows: 1 }];
      }
      if (/DELETE FROM config/.test(sql)) {
        delete config[params[0]];
        return [{ affectedRows: 1 }];
      }
      if (/^SELECT id/.test(sql)) return [notes];
      if (/^INSERT INTO notes/.test(sql)) return [{ insertId: 7 }];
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

function cookieFrom(res) {
  const raw = res.headers.get('set-cookie') || '';
  return raw.split(';')[0];
}

async function setupPin(base, pin = '1234') {
  const res = await fetch(base + '/api/auth/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin, confirm: pin }),
  });
  return { res, cookie: cookieFrom(res) };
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

test('auth status without DB reports db:false', () =>
  withServer(null, async (base) => {
    assert.deepEqual(await (await fetch(base + '/api/auth/status')).json(), {
      db: false, needsSetup: false, authenticated: false,
    });
  }));

test('auth status asks for PIN setup when config has no pin_hash', () =>
  withServer(fakePool(), async (base) => {
    const body = await (await fetch(base + '/api/auth/status')).json();
    assert.equal(body.db, true);
    assert.equal(body.needsSetup, true);
    assert.equal(body.authenticated, false);
  }));

test('PIN setup stores a hash in config and starts a session', () => {
  const pool = fakePool();
  return withServer(pool, async (base) => {
    const bad = await fetch(base + '/api/auth/setup', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: '12', confirm: '12' }),
    });
    assert.equal(bad.status, 400);

    const { res, cookie } = await setupPin(base, '2468');
    assert.equal(res.status, 201);
    assert.match(pool.config.pin_hash, /^scrypt\$/);
    assert.notEqual(pool.config.pin_hash, '2468');
    assert.ok(cookie.startsWith('sid='));

    const status = await (await fetch(base + '/api/auth/status', { headers: { cookie } })).json();
    assert.equal(status.needsSetup, false);
    assert.equal(status.authenticated, true);

    const again = await fetch(base + '/api/auth/setup', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: '1111', confirm: '1111' }),
    });
    assert.equal(again.status, 409);
  });
});

test('login rejects a wrong PIN and accepts the stored PIN', () => {
  const pool = fakePool({ config: { pin_hash: hashPin('135790') } });
  return withServer(pool, async (base) => {
    const wrong = await fetch(base + '/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: '0000' }),
    });
    assert.equal(wrong.status, 401);

    const ok = await fetch(base + '/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: '135790' }),
    });
    assert.equal(ok.status, 200);
    const cookie = cookieFrom(ok);
    const status = await (await fetch(base + '/api/auth/status', { headers: { cookie } })).json();
    assert.equal(status.authenticated, true);
  });
});

test('logout clears the session', () => {
  const pool = fakePool();
  return withServer(pool, async (base) => {
    const { cookie } = await setupPin(base);
    const out = await fetch(base + '/api/auth/logout', { method: 'POST', headers: { cookie } });
    assert.equal(out.status, 204);
    const status = await (await fetch(base + '/api/auth/status', { headers: { cookie } })).json();
    assert.equal(status.authenticated, false);
  });
});

test('notes endpoints return 503 without DB', () =>
  withServer(null, async (base) => {
    assert.equal((await fetch(base + '/api/notes')).status, 503);
  }));

test('notes endpoints return 401 when not logged in', () =>
  withServer(fakePool({ config: { pin_hash: hashPin('1234') } }), async (base) => {
    assert.equal((await fetch(base + '/api/notes')).status, 401);
  }));

test('GET /api/notes lists rows after login', () => {
  const pool = fakePool();
  return withServer(pool, async (base) => {
    const { cookie } = await setupPin(base);
    assert.deepEqual(await (await fetch(base + '/api/notes', { headers: { cookie } })).json(), [{ id: 1, text: 'hi' }]);
  });
});

test('POST /api/notes validates and inserts (trimmed, parameterised)', () => {
  const pool = fakePool();
  return withServer(pool, async (base) => {
    const { cookie } = await setupPin(base);
    const post = (body) => fetch(base + '/api/notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', cookie },
      body: JSON.stringify(body),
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
    const { cookie } = await setupPin(base);
    assert.equal((await fetch(base + '/api/notes/5', { method: 'DELETE', headers: { cookie } })).status, 204);
    const del = pool.calls.find(([s]) => /^DELETE FROM notes/.test(s));
    assert.deepEqual(del[1], [5]);
  });
});

test('DB errors become 500 JSON', () => {
  const pool = fakePool();
  const orig = pool.query;
  pool.query = async (sql, p) => { if (/^SELECT id/.test(sql)) throw new Error('boom'); return orig(sql, p); };
  return withServer(pool, async (base) => {
    const { cookie } = await setupPin(base);
    const r = await fetch(base + '/api/notes', { headers: { cookie } });
    assert.equal(r.status, 500);
    assert.deepEqual(await r.json(), { error: 'Server error' });
  });
});

test('install files are served with install-friendly headers', () => {
  fs.writeFileSync(path.join(distDir, 'manifest.webmanifest'), '{}');
  fs.writeFileSync(path.join(distDir, 'sw.js'), '/* sw */');
  return withServer(null, async (base) => {
    const manifest = await fetch(base + '/manifest.webmanifest');
    assert.match(manifest.headers.get('content-type'), /application\/manifest\+json/);
    const sw = await fetch(base + '/sw.js');
    assert.equal(sw.headers.get('cache-control'), 'no-cache');
    assert.match(await sw.text(), /sw/);
  });
});

test('unknown routes fall back to the SPA index', () =>
  withServer(null, async (base) => {
    assert.match(await (await fetch(base + '/some/page')).text(), /spa/);
  }));
