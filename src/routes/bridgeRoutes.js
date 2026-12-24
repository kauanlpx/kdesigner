import { requireBridgeAuth, requireUser } from '../middleware/auth.js';
import { getClientIp, readJsonBody, sendJson } from '../utils/http.js';

/**
 * Handles `/api/bridge/*` routes for connecting external Antigravity agents & workers.
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {URL} url
 * @param {{ authService: import('../services/authService.js').AuthService, bridgeService: import('../services/antigravityBridge.js').AntigravityBridgeService, config: object }} ctx
 * @returns {Promise<boolean>}
 */
export async function handleBridgeRoutes(req, res, url, ctx) {
  const { authService, bridgeService, antigravityAgent, config } = ctx;
  const { pathname } = url;

  if (req.method === 'GET' && pathname === '/api/antigravity/status') {
    requireUser(req, authService);
    const agentStatus = antigravityAgent
      ? await antigravityAgent.checkStatus()
      : { connected: false, mode: 'offline' };
    sendJson(res, 200, agentStatus);
    return true;
  }

  if (req.method === 'GET' && pathname === '/api/bridge/status') {
    const user = requireUser(req, authService);
    const tokens = bridgeService.listBridgeTokens(user.id);
    const pendingJobs = bridgeService.listPendingJobs(user.id);
    let agentStatus = { connected: false, mode: 'offline' };
    if (antigravityAgent) {
      try {
        agentStatus = await antigravityAgent.checkStatus();
      } catch {
        agentStatus = { connected: false, mode: 'offline' };
      }
    }
    sendJson(res, 200, {
      connected: Boolean(config.antigravityWebhookUrl) || tokens.some((t) => !t.revokedAt) || Boolean(agentStatus.connected),
      geminiConfigured: Boolean(config.geminiApiKey),
      webhookConfigured: Boolean(config.antigravityWebhookUrl),
      activeTokensCount: tokens.filter((t) => !t.revokedAt).length,
      pendingJobsCount: pendingJobs.length,
      antigravityAgent: agentStatus
    });
    return true;
  }

  if (req.method === 'GET' && pathname === '/api/bridge/tokens') {
    const user = requireUser(req, authService);
    sendJson(res, 200, { tokens: bridgeService.listBridgeTokens(user.id) });
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/bridge/tokens') {
    const user = requireUser(req, authService);
    const body = await readJsonBody(req);
    const created = bridgeService.createBridgeToken(user.id, body.name, getClientIp(req));
    sendJson(res, 201, { token: created });
    return true;
  }

  const revokeMatch = pathname.match(/^\/api\/bridge\/tokens\/([^/]+)$/);
  if (req.method === 'DELETE' && revokeMatch) {
    const user = requireUser(req, authService);
    const result = bridgeService.revokeBridgeToken(
      user.id,
      decodeURIComponent(revokeMatch[1]),
      getClientIp(req)
    );
    sendJson(res, 200, result);
    return true;
  }

  // External Antigravity Worker Endpoints (authenticated via Bridge Token)
  if (req.method === 'GET' && pathname === '/api/bridge/jobs/pending') {
    const bridgeUser = requireBridgeAuth(req, bridgeService);
    const jobs = bridgeService.listPendingJobs(bridgeUser.user_id);
    sendJson(res, 200, { jobs });
    return true;
  }

  const claimMatch = pathname.match(/^\/api\/bridge\/jobs\/([^/]+)\/claim$/);
  if (req.method === 'POST' && claimMatch) {
    const bridgeUser = requireBridgeAuth(req, bridgeService);
    const body = await readJsonBody(req);
    const claimed = bridgeService.claimJob(
      bridgeUser.user_id,
      decodeURIComponent(claimMatch[1]),
      body.workerId || bridgeUser.token_name
    );
    sendJson(res, 200, claimed);
    return true;
  }

  const deliverMatch = pathname.match(/^\/api\/bridge\/jobs\/([^/]+)\/deliver$/);
  if (req.method === 'POST' && deliverMatch) {
    const bridgeUser = requireBridgeAuth(req, bridgeService);
    const body = await readJsonBody(req, 2_097_152);
    const delivered = bridgeService.deliverJob(bridgeUser.user_id, decodeURIComponent(deliverMatch[1]), {
      scene: body.scene,
      title: body.title,
      workerId: body.workerId || bridgeUser.token_name
    });
    sendJson(res, 200, delivered);
    return true;
  }

  const failMatch = pathname.match(/^\/api\/bridge\/jobs\/([^/]+)\/fail$/);
  if (req.method === 'POST' && failMatch) {
    const bridgeUser = requireBridgeAuth(req, bridgeService);
    const body = await readJsonBody(req);
    const failed = bridgeService.failJob(bridgeUser.user_id, decodeURIComponent(failMatch[1]), body.error);
    sendJson(res, 200, failed);
    return true;
  }

  return false;
}
