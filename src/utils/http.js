import { BadRequestError, PayloadTooLargeError } from './errors.js';

/**
 * Reads and parses a JSON request body with strict byte size enforcement.
 * @param {import('node:http').IncomingMessage} req
 * @param {number} [maxBytes=262144]
 * @returns {Promise<Record<string, any>>}
 */
export async function readJsonBody(req, maxBytes = 262_144) {
  const chunks = [];
  let total = 0;

  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      throw new PayloadTooLargeError(`Corpo da requisição excede ${maxBytes} bytes.`);
    }
    chunks.push(chunk);
  }

  if (chunks.length === 0) {
    return {};
  }

  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) {
    return {};
  }

  try {
    const parsed = JSON.parse(raw);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new BadRequestError('O corpo JSON deve ser um objeto.');
    }
    return parsed;
  } catch (err) {
    if (err instanceof BadRequestError) {
      throw err;
    }
    throw new BadRequestError('JSON malformado no corpo da requisição.');
  }
}

/**
 * Sends a JSON HTTP response.
 * @param {import('node:http').ServerResponse} res
 * @param {number} statusCode
 * @param {unknown} payload
 * @param {Record<string, string | string[]>} [extraHeaders]
 */
export function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...extraHeaders
  });
  res.end(body);
}

/**
 * Sends a plain text or SVG HTTP response.
 * @param {import('node:http').ServerResponse} res
 * @param {number} statusCode
 * @param {string} content
 * @param {string} contentType
 * @param {Record<string, string>} [extraHeaders]
 */
export function sendText(res, statusCode, content, contentType = 'text/plain; charset=utf-8', extraHeaders = {}) {
  res.writeHead(statusCode, {
    'Content-Type': contentType,
    'Content-Length': Buffer.byteLength(content),
    ...extraHeaders
  });
  res.end(content);
}

/**
 * Parses Cookie header safely into a key-value map.
 * @param {string | undefined} header
 * @returns {Record<string, string>}
 */
export function parseCookies(header) {
  const result = {};
  if (!header || typeof header !== 'string') {
    return result;
  }
  for (const part of header.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }
    const name = part.slice(0, eqIndex).trim();
    const val = part.slice(eqIndex + 1).trim();
    try {
      result[name] = decodeURIComponent(val);
    } catch {
      result[name] = val;
    }
  }
  return result;
}

/**
 * Serializes an HttpOnly SameSite=Lax session cookie.
 * @param {string} name
 * @param {string} value
 * @param {{ maxAgeSeconds?: number, secure?: boolean }} [options]
 * @returns {string}
 */
export function serializeCookie(name, value, options = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax'];
  if (typeof options.maxAgeSeconds === 'number') {
    parts.push(`Max-Age=${Math.max(0, Math.floor(options.maxAgeSeconds))}`);
  }
  if (options.secure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

/**
 * Extracts client IP address from socket or forwarded header (when behind localhost/proxy).
 * @param {import('node:http').IncomingMessage} req
 * @returns {string}
 */
export function getClientIp(req) {
  return req.socket?.remoteAddress || 'unknown';
}
