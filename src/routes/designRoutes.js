import { requireUser } from '../middleware/auth.js';
import { FORMAT_SPECS } from '../services/sceneValidator.js';
import { getClientIp, readJsonBody, sendJson, sendText } from '../utils/http.js';

/**
 * Handles `/api/designs*`, `/api/presets`, `/api/formats`, `/api/jobs*`, and `/api/events`.
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {URL} url
 * @param {{ authService: import('../services/authService.js').AuthService, designService: import('../services/designService.js').DesignService, eventBus: import('../services/eventBus.js').EventBus }} ctx
 * @returns {Promise<boolean>}
 */
export async function handleDesignRoutes(req, res, url, ctx) {
  const { authService, designService, eventBus, rateLimiter } = ctx;
  const { pathname, searchParams } = url;

  if (req.method === 'GET' && pathname === '/api/formats') {
    sendJson(res, 200, { formats: Object.values(FORMAT_SPECS) });
    return true;
  }

  if (req.method === 'GET' && pathname === '/api/presets') {
    sendJson(res, 200, { presets: designService.listPresets() });
    return true;
  }

  if (req.method === 'GET' && pathname === '/api/events') {
    const user = requireUser(req, authService);
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive'
    });
    res.write(`event: connected\ndata: ${JSON.stringify({ userId: user.id })}\n\n`);
    const unsubscribe = eventBus.subscribe(user.id, res);
    req.on('close', unsubscribe);
    return true;
  }

  if (req.method === 'GET' && pathname === '/api/designs') {
    const user = requireUser(req, authService);
    const category = searchParams.get('category') || undefined;
    const designs = designService.listDesigns(user.id, category);
    sendJson(res, 200, { designs });
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/designs/generate') {
    const user = requireUser(req, authService);
    if (rateLimiter) rateLimiter.check(`gen:${user.id}`, 30);
    const body = await readJsonBody(req);

    const result = await designService.generateDesign(user.id, {
      prompt: body.prompt,
      title: body.title,
      formatKey: body.formatKey,
      style: body.style,
      engineMode: body.engineMode,
      ipAddress: getClientIp(req)
    });
    sendJson(res, result.job.status === 'queued' || result.job.status === 'processing' ? 202 : 201, result);
    return true;
  }

  const refineMatch = pathname.match(/^\/api\/designs\/([^/]+)\/refine$/);
  if (req.method === 'POST' && refineMatch) {
    const user = requireUser(req, authService);
    if (rateLimiter) rateLimiter.check(`gen:${user.id}`, 30);
    const body = await readJsonBody(req);

    const result = await designService.refineDesign(user.id, decodeURIComponent(refineMatch[1]), {
      prompt: body.prompt,
      engineMode: body.engineMode
    });
    sendJson(res, result.job.status === 'queued' || result.job.status === 'processing' ? 202 : 200, result);
    return true;
  }

  const versionsMatch = pathname.match(/^\/api\/designs\/([^/]+)\/versions$/);
  if (req.method === 'GET' && versionsMatch) {
    const user = requireUser(req, authService);
    const versions = designService.listVersions(user.id, decodeURIComponent(versionsMatch[1]));
    sendJson(res, 200, { versions });
    return true;
  }

  const restoreMatch = pathname.match(/^\/api\/designs\/([^/]+)\/versions\/([^/]+)\/restore$/);
  if (req.method === 'POST' && restoreMatch) {
    const user = requireUser(req, authService);
    const design = designService.restoreVersion(
      user.id,
      decodeURIComponent(restoreMatch[1]),
      decodeURIComponent(restoreMatch[2])
    );
    sendJson(res, 200, { design });
    return true;
  }

  const exportSvgMatch = pathname.match(/^\/api\/designs\/([^/]+)\/export\.svg$/);
  if (req.method === 'GET' && exportSvgMatch) {
    const user = requireUser(req, authService);
    const svg = designService.exportSvg(user.id, decodeURIComponent(exportSvgMatch[1]));
    sendText(res, 200, svg, 'image/svg+xml; charset=utf-8', {
      'Content-Disposition': `attachment; filename="kdesigner-${decodeURIComponent(exportSvgMatch[1]).replace(/[^a-zA-Z0-9_-]/g, '')}.svg"`,
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'"
    });
    return true;
  }

  const singleMatch = pathname.match(/^\/api\/designs\/([^/]+)$/);
  if (singleMatch) {
    const designId = decodeURIComponent(singleMatch[1]);
    const user = requireUser(req, authService);

    if (req.method === 'GET') {
      const design = designService.getDesign(user.id, designId);
      sendJson(res, 200, { design });
      return true;
    }

    if (req.method === 'PATCH') {
      const body = await readJsonBody(req, 2_097_152);
      const design = designService.updateDesign(user.id, designId, body);
      sendJson(res, 200, { design });
      return true;
    }

    if (req.method === 'DELETE') {
      const result = designService.deleteDesign(user.id, designId);
      sendJson(res, 200, result);
      return true;
    }
  }

  const jobMatch = pathname.match(/^\/api\/jobs\/([^/]+)$/);
  if (req.method === 'GET' && jobMatch) {
    const user = requireUser(req, authService);
    const job = designService.getJob(user.id, decodeURIComponent(jobMatch[1]));
    sendJson(res, 200, { job });
    return true;
  }

  return false;
}
