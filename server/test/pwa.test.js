const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const client = path.join(__dirname, '../../client');

function pngSize(file) {
  const buf = fs.readFileSync(file);
  assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

test('the page is set up to install on a phone', () => {
  const html = fs.readFileSync(path.join(client, 'index.html'), 'utf8');
  assert.match(html, /rel="manifest" href="\/manifest\.webmanifest"/);
  assert.match(html, /apple-mobile-web-app-capable" content="yes"/);
  assert.match(html, /rel="apple-touch-icon"/);

  const manifest = JSON.parse(fs.readFileSync(path.join(client, 'public/manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, '/');
  assert.ok(manifest.icons.some((icon) => icon.sizes === '192x192'));
  assert.ok(manifest.icons.some((icon) => icon.sizes === '512x512'));

  const sw = fs.readFileSync(path.join(client, 'public/sw.js'), 'utf8');
  assert.match(sw, /addEventListener\('fetch'/);
  assert.match(sw, /\/api\//);

  const main = fs.readFileSync(path.join(client, 'src/main.jsx'), 'utf8');
  assert.match(main, /serviceWorker\.register\('\/sw\.js'\)/);

  assert.deepEqual(pngSize(path.join(client, 'public/icons/icon-192.png')), { width: 192, height: 192 });
  assert.deepEqual(pngSize(path.join(client, 'public/icons/icon-512.png')), { width: 512, height: 512 });
  assert.deepEqual(pngSize(path.join(client, 'public/icons/apple-touch-icon.png')), { width: 180, height: 180 });
});
