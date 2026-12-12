const crypto = require('crypto');

const PIN_RE = /^\d{4,6}$/;
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;

function isValidPin(pin) {
  return PIN_RE.test(String(pin || ''));
}

function hashPin(pin) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(pin), salt, 32).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

function verifyPin(pin, stored) {
  const [algo, salt, hash] = String(stored || '').split('$');
  if (algo !== 'scrypt' || !salt || !hash) return false;
  const check = crypto.scryptSync(String(pin), salt, 32);
  const expected = Buffer.from(hash, 'hex');
  return expected.length === check.length && crypto.timingSafeEqual(expected, check);
}

function newToken() {
  return crypto.randomBytes(32).toString('hex');
}

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function tokensMatch(token, storedHash) {
  if (!token || !storedHash) return false;
  const hashed = Buffer.from(hashToken(token), 'hex');
  const expected = Buffer.from(String(storedHash), 'hex');
  return expected.length === hashed.length && crypto.timingSafeEqual(expected, hashed);
}

function readCookie(req, name) {
  const raw = String((req.headers && req.headers.cookie) || '');
  for (const part of raw.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) return decodeURIComponent(rest.join('='));
  }
  return '';
}

function sessionCookie(token, { clear = false, secure = false } = {}) {
  const parts = [
    `sid=${clear ? '' : token}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    clear ? 'Max-Age=0' : `Max-Age=${Math.floor(SESSION_MS / 1000)}`,
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

async function getConfig(pool, key) {
  const [rows] = await pool.query('SELECT `value` FROM config WHERE `key` = ?', [key]);
  return rows[0] ? rows[0].value : null;
}

async function setConfig(pool, key, value) {
  await pool.query(
    'INSERT INTO config (`key`, `value`) VALUES (?, ?) ON DUPLICATE KEY UPDATE `value` = VALUES(`value`)',
    [key, String(value)]
  );
}

async function clearConfig(pool, key) {
  await pool.query('DELETE FROM config WHERE `key` = ?', [key]);
}

async function createSession(pool) {
  const token = newToken();
  await setConfig(pool, 'session_hash', hashToken(token));
  await setConfig(pool, 'session_expires', String(Date.now() + SESSION_MS));
  return token;
}

async function clearSession(pool) {
  await clearConfig(pool, 'session_hash');
  await clearConfig(pool, 'session_expires');
}

async function isAuthenticated(req, pool) {
  const token = readCookie(req, 'sid');
  const stored = await getConfig(pool, 'session_hash');
  const expires = Number(await getConfig(pool, 'session_expires') || 0);
  if (!token || !stored || !expires || Date.now() > expires) return false;
  return tokensMatch(token, stored);
}

module.exports = {
  PIN_RE,
  SESSION_MS,
  isValidPin,
  hashPin,
  verifyPin,
  newToken,
  hashToken,
  tokensMatch,
  readCookie,
  sessionCookie,
  getConfig,
  setConfig,
  clearConfig,
  createSession,
  clearSession,
  isAuthenticated,
};
