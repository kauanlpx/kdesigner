import { sendJson } from '../utils/http.js';

/**
 * Handles `/api/health` diagnostics endpoint.
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {URL} url
 * @param {{ db: import('node:sqlite').DatabaseSync }} ctx
 * @returns {boolean}
 */
export function handleHealthRoutes(req, res, url, ctx) {
  if (req.method === 'GET' && url.pathname === '/api/health') {
    const row = ctx.db.prepare('SELECT 1 AS ok').get();
    sendJson(res, 200, {
      status: row?.ok === 1 ? 'healthy' : 'degraded',
      service: 'kdesigner',
      apiVersion: 'v1',
      timestamp: new Date().toISOString()
    });
    return true;
  }
  return false;
}
