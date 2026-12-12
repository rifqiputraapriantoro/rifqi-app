// FTP deploy. Usage: FTP_HOST=... FTP_USER=... FTP_PASS=... node deploy/deploy.js [--dry-run]
const ftp = require('basic-ftp');
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const root = path.resolve(__dirname, '..');
const dry = process.argv.includes('--dry-run');
const REMOTE_DIR = process.env.REMOTE_DIR || ''; // '' = FTP account root (set that to /home/rifg4821/rifqiputra-app)

const ask = (q, hidden) => new Promise((res) => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  if (hidden) rl._writeToOutput = () => {};
  process.stdout.write(q);
  rl.question('', (a) => { rl.close(); if (hidden) console.log(); res(a); });
});

(async () => {
  const dist = path.join(root, 'client/dist');
  if (!fs.existsSync(dist)) throw new Error('client/dist missing - run "npm run build" first');

  // Remote layout mirrors local: app.js (startup shim), server/app.js, package.json, client/dist/*
  const files = [
    ['app.js', 'app.js'],
    ['server/app.js', 'server/app.js'],
    ['server/createApp.js', 'server/createApp.js'],
    ['server/auth.js', 'server/auth.js'],
    ['server/migrate.js', 'server/migrate.js'],
    ['package.json', 'package.json'],
  ];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  for (const f of walk(path.join(root, 'server/migrations'))) files.push([path.relative(root, f), path.relative(root, f)]);
  for (const f of walk(dist)) files.push([path.relative(root, f), path.relative(root, f)]);

  if (dry) {
    console.log(`Would upload to FTP root/${REMOTE_DIR}:`);
    files.forEach(([, r]) => console.log('  ' + r));
    console.log('  tmp/restart.txt (touch)');
    return;
  }

  const host = process.env.FTP_HOST || await ask('FTP host: ');
  const user = process.env.FTP_USER || await ask('FTP user: ');
  const password = process.env.FTP_PASS || await ask('FTP password: ', true);

  const client = new ftp.Client();
  try {
    try {
      await client.access({ host, user, password, secure: true, secureOptions: { rejectUnauthorized: false } });
    } catch (e) {
      console.log(`FTPS failed (${e.message}), retrying plain FTP as ${user}@${host} ...`);
      await client.access({ host, user, password, secure: false });
    }
    for (const [local, remote] of files) {
      const target = path.posix.join(REMOTE_DIR || '.', remote);
      await client.ensureDir(path.posix.dirname(target));
      await client.cd('/');
      await client.uploadFrom(path.join(root, local), target);
      console.log('uploaded', remote);
    }
    await client.ensureDir(path.posix.join(REMOTE_DIR || '.', 'tmp'));
    await client.cd('/');
    await client.uploadFrom(require('stream').Readable.from([String(Date.now())]), path.posix.join(REMOTE_DIR || '.', 'tmp/restart.txt'));
    console.log('Done. Passenger will restart the app.');
  } finally {
    client.close();
  }
})().catch((e) => { console.error(e.message); process.exit(1); });
