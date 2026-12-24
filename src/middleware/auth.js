import { parseCookies } from '../utils/http.js';
import { UnauthorizedError } from '../utils/errors.js';

export const SESSION_COOKIE_NAME = 'kd_session';

/**
 * Extracts bearer token from Authorization header or HttpOnly session cookie.
 * @param {import('node:http').IncomingMessage} req
 * @returns {string | null}
 */
export function extractSessionToken(req) {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE_NAME] || null;
}

/**
 * Authenticates the current HTTP user via session cookie or Bearer token.
 * @param {import('node:http').IncomingMessage} req
 * @param {import('../services/authService.js').AuthService} authService
 */
export function requireUser(req, authService) {
  const token = extractSessionToken(req);
  const user = token ? authService.verifySessionToken(token) : null;
  if (!user) {
    throw new UnauthorizedError('Faça login para acessar o KDesigner Studio.');
  }
  return user;
}

/**
 * Authenticates an external Antigravity worker via `x-antigravity-token` or Bearer `kd_agy_...`.
 * @param {import('node:http').IncomingMessage} req
 * @param {import('../services/antigravityBridge.js').AntigravityBridgeService} bridgeService
 */
export function requireBridgeAuth(req, bridgeService) {
  const headerToken = req.headers['x-antigravity-token'];
  let token = typeof headerToken === 'string' ? headerToken.trim() : '';

  if (!token) {
    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    }
  }

  const verified = token ? bridgeService.verifyBridgeToken(token) : null;
  if (!verified) {
    throw new UnauthorizedError('Bridge token inválido ou revogado.');
  }
  return verified;
}
