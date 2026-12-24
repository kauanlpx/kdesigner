import crypto from 'node:crypto';

const SCRYPT_KEYLEN = 64;

/**
 * Generates a cryptographically strong UUIDv4 identifier.
 * @returns {string}
 */
export function generateId() {
  return crypto.randomUUID();
}

/**
 * Generates an opaque URL-safe random token.
 * @param {number} [bytes=32]
 * @returns {string}
 */
export function generateRandomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

/**
 * Computes a SHA-256 hex digest for storing bearer/session tokens at rest.
 * @param {string} value
 * @returns {string}
 */
export function hashToken(value) {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

/**
 * Hashes a user password with per-user random salt using scrypt.
 * @param {string} password
 * @returns {string} Format `saltHex:derivedHex`
 */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return `${salt}:${derived}`;
}

/**
 * Verifies a plaintext password against a stored `salt:hash` string using constant-time comparison.
 * @param {string} password
 * @param {string} storedHash
 * @returns {boolean}
 */
export function verifyPassword(password, storedHash) {
  if (typeof storedHash !== 'string' || !storedHash.includes(':')) {
    return false;
  }
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) {
    return false;
  }
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const actualBuf = crypto.scryptSync(password, salt, SCRYPT_KEYLEN);
  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

/**
 * Signs a payload with HMAC-SHA256.
 * @param {string} payload
 * @param {string} secret
 * @returns {string}
 */
export function signHmac(payload, secret) {
  return crypto.createHmac('sha256', secret).update(payload, 'utf8').digest('hex');
}

/**
 * Verifies an HMAC-SHA256 signature in constant time.
 * @param {string} payload
 * @param {string} signatureHex
 * @param {string} secret
 * @returns {boolean}
 */
export function verifyHmac(payload, signatureHex, secret) {
  if (typeof signatureHex !== 'string' || !/^[0-9a-f]{64}$/i.test(signatureHex)) {
    return false;
  }
  const expected = Buffer.from(signHmac(payload, secret), 'hex');
  const actual = Buffer.from(signatureHex, 'hex');
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}
