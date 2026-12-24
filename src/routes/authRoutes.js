import { extractSessionToken, requireUser, SESSION_COOKIE_NAME } from '../middleware/auth.js';
import { getClientIp, readJsonBody, sendJson, serializeCookie } from '../utils/http.js';

/**
 * Handles `/api/auth/*` endpoints.
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {URL} url
 * @param {{ authService: import('../services/authService.js').AuthService, rateLimiter: import('../middleware/rateLimit.js').RateLimiter, config: object }} ctx
 * @returns {Promise<boolean>}
 */
export async function handleAuthRoutes(req, res, url, ctx) {
  const { authService, rateLimiter, config } = ctx;
  const { pathname } = url;
  const ipAddress = getClientIp(req);
  const userAgent = req.headers['user-agent'] || null;

  if (req.method === 'POST' && pathname === '/api/auth/register') {
    rateLimiter.check(`auth:${ipAddress}`, 20);
    const body = await readJsonBody(req);
    const result = authService.register({
      email: body.email,
      name: body.name,
      password: body.password,
      ipAddress,
      userAgent
    });
    const cookie = serializeCookie(SESSION_COOKIE_NAME, result.token, {
      maxAgeSeconds: result.maxAgeSeconds,
      secure: config.cookieSecure
    });
    sendJson(res, 201, { user: result.user, token: result.token, expiresAt: result.expiresAt }, { 'Set-Cookie': cookie });
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/auth/login') {
    rateLimiter.check(`auth:${ipAddress}`, 20);
    const body = await readJsonBody(req);
    const result = authService.login({
      email: body.email,
      password: body.password,
      ipAddress,
      userAgent
    });
    const cookie = serializeCookie(SESSION_COOKIE_NAME, result.token, {
      maxAgeSeconds: result.maxAgeSeconds,
      secure: config.cookieSecure
    });
    sendJson(res, 200, { user: result.user, token: result.token, expiresAt: result.expiresAt }, { 'Set-Cookie': cookie });
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/auth/demo') {
    rateLimiter.check(`auth:${ipAddress}`, 30);
    const result = authService.loginDemo({ ipAddress, userAgent });
    const cookie = serializeCookie(SESSION_COOKIE_NAME, result.token, {
      maxAgeSeconds: result.maxAgeSeconds,
      secure: config.cookieSecure
    });
    sendJson(res, 200, { user: result.user, token: result.token, expiresAt: result.expiresAt }, { 'Set-Cookie': cookie });
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/auth/logout') {
    const token = extractSessionToken(req);
    authService.logout(token);
    const cleared = serializeCookie(SESSION_COOKIE_NAME, '', {
      maxAgeSeconds: 0,
      secure: config.cookieSecure
    });
    sendJson(res, 200, { ok: true }, { 'Set-Cookie': cleared });
    return true;
  }

  if (req.method === 'GET' && pathname === '/api/auth/me') {
    const user = requireUser(req, authService);
    sendJson(res, 200, { user });
    return true;
  }

  return false;
}
