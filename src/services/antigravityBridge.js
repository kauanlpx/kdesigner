import { generateId, generateRandomToken, hashToken, signHmac } from '../utils/crypto.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { FORMAT_SPECS, validateAndSanitizeScene } from './sceneValidator.js';
import { renderSceneToSvg } from './svgRenderer.js';

const TOKEN_PREFIX = 'kd_agy_';

/**
 * Checks whether a webhook URL is a valid public HTTP(S) endpoint (prevents file:/javascript:).
 * Localhost/127.0.0.1 is allowed only for explicit local Antigravity worker bridges.
 * @param {string} rawUrl
 */
function isValidWebhookUrl(rawUrl) {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol === 'http:') {
      return host === 'localhost' || host === '127.0.0.1';
    }
    if (parsed.protocol !== 'https:') {
      return false;
    }
    // Block link-local/metadata and RFC1918 private ranges for HTTPS webhooks
    if (
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export class AntigravityBridgeService {
  /**
   * @param {import('node:sqlite').DatabaseSync} db
   * @param {import('./eventBus.js').EventBus} eventBus
   * @param {import('./auditService.js').AuditService} audit
   * @param {object} config
   */
  constructor(db, eventBus, audit, config) {
    this.db = db;
    this.eventBus = eventBus;
    this.audit = audit;
    this.config = config;
  }

  /**
   * Creates a scoped Antigravity Bridge token for an external Antigravity worker/agent.
   * The plaintext token is returned ONLY once upon creation.
   * @param {string} userId
   * @param {string} name
   * @param {string | null} [ipAddress]
   */
  createBridgeToken(userId, name, ipAddress = null) {
    const trimmed = typeof name === 'string' ? name.trim() : '';
    if (trimmed.length < 2 || trimmed.length > 60) {
      throw new BadRequestError('Nome do token deve ter entre 2 e 60 caracteres.');
    }

    const activeCount = this.db
      .prepare('SELECT COUNT(*) AS total FROM bridge_tokens WHERE user_id = ? AND revoked_at IS NULL')
      .get(userId);
    if (activeCount.total >= 10) {
      throw new BadRequestError('Limite máximo de 10 Bridge Tokens ativos atingido.');
    }

    const id = generateId();
    const secretPart = generateRandomToken(28);
    const plainToken = `${TOKEN_PREFIX}${secretPart}`;
    const tokenHash = hashToken(plainToken);
    const tokenPrefix = plainToken.slice(0, 14);

    this.db
      .prepare('INSERT INTO bridge_tokens (id, user_id, name, token_hash, token_prefix) VALUES (?, ?, ?, ?, ?)')
      .run(id, userId, trimmed, tokenHash, tokenPrefix);

    this.audit.log({
      userId,
      action: 'bridge.token_created',
      targetType: 'bridge_token',
      targetId: id,
      ipAddress,
      metadata: { name: trimmed }
    });

    return {
      id,
      name: trimmed,
      token: plainToken,
      tokenPrefix,
      createdAt: new Date().toISOString()
    };
  }

  /**
   * Lists non-secret metadata of a user's bridge tokens.
   * @param {string} userId
   */
  listBridgeTokens(userId) {
    return this.db
      .prepare(`
        SELECT id, name, token_prefix AS tokenPrefix, last_used_at AS lastUsedAt, revoked_at AS revokedAt, created_at AS createdAt
        FROM bridge_tokens
        WHERE user_id = ?
        ORDER BY created_at DESC
      `)
      .all(userId);
  }

  /**
   * Revokes a user's bridge token.
   * @param {string} userId
   * @param {string} tokenId
   * @param {string | null} [ipAddress]
   */
  revokeBridgeToken(userId, tokenId, ipAddress = null) {
    const row = this.db
      .prepare('SELECT id, user_id, revoked_at FROM bridge_tokens WHERE id = ?')
      .get(tokenId);

    if (!row) {
      throw new NotFoundError('Bridge token não encontrado.');
    }
    if (row.user_id !== userId) {
      throw new ForbiddenError('Você não tem permissão para revogar este token.');
    }
    if (row.revoked_at) {
      return { id: tokenId, revoked: true };
    }

    this.db.prepare("UPDATE bridge_tokens SET revoked_at = datetime('now') WHERE id = ?").run(tokenId);
    this.audit.log({
      userId,
      action: 'bridge.token_revoked',
      targetType: 'bridge_token',
      targetId: tokenId,
      ipAddress
    });
    return { id: tokenId, revoked: true };
  }

  /**
   * Verifies a Bridge Token header and updates `last_used_at`.
   * @param {string} rawToken
   */
  verifyBridgeToken(rawToken) {
    if (typeof rawToken !== 'string' || !rawToken.startsWith(TOKEN_PREFIX)) {
      return null;
    }
    const tokenHash = hashToken(rawToken);
    const row = this.db
      .prepare(`
        SELECT bt.id AS token_id, bt.user_id, bt.name AS token_name, u.email, u.name AS user_name
        FROM bridge_tokens bt
        JOIN users u ON u.id = bt.user_id
        WHERE bt.token_hash = ? AND bt.revoked_at IS NULL
      `)
      .get(tokenHash);

    if (!row) {
      return null;
    }

    this.db.prepare("UPDATE bridge_tokens SET last_used_at = datetime('now') WHERE id = ?").run(row.token_id);
    return row;
  }

  /**
   * Dispatches an optional outbound webhook to a connected Antigravity Agent endpoint.
   * Failure to reach the webhook leaves the job queued so polling workers can still claim it.
   * @param {object} jobPayload
   */
  async dispatchWebhookIfConfigured(jobPayload) {
    const url = this.config.antigravityWebhookUrl;
    if (!isValidWebhookUrl(url)) {
      return { dispatched: false, reason: 'no_webhook_configured' };
    }

    const body = JSON.stringify({ event: 'kdesigner.job.queued', job: jobPayload });
    const headers = { 'Content-Type': 'application/json' };
    if (this.config.antigravityWebhookSecret) {
      headers['x-kdesigner-signature'] = signHmac(body, this.config.antigravityWebhookSecret);
    }

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body,
        signal: AbortSignal.timeout(5000)
      });
      return { dispatched: response.ok, status: response.status };
    } catch (err) {
      return { dispatched: false, error: err.message };
    }
  }

  /**
   * Lists queued jobs belonging to the authenticated Bridge Token owner.
   * @param {string} userId
   */
  listPendingJobs(userId) {
    return this.db
      .prepare(`
        SELECT j.id, j.design_id AS designId, j.prompt, j.format_key AS formatKey,
               j.style, j.status, j.created_at AS createdAt,
               d.width, d.height, d.title AS designTitle
        FROM design_jobs j
        JOIN designs d ON d.id = j.design_id
        WHERE j.user_id = ? AND j.status = 'queued'
        ORDER BY j.created_at ASC
        LIMIT 20
      `)
      .all(userId);
  }

  /**
   * Atomically claims a queued job for an Antigravity worker.
   * @param {string} userId
   * @param {string} jobId
   * @param {string} workerId
   */
  claimJob(userId, jobId, workerId = 'antigravity-worker') {
    const job = this.db.prepare('SELECT id, user_id, design_id, status FROM design_jobs WHERE id = ?').get(jobId);
    if (!job) {
      throw new NotFoundError('Job não encontrado.');
    }
    if (job.user_id !== userId) {
      throw new ForbiddenError('Job pertence a outro usuário.');
    }
    if (job.status !== 'queued') {
      throw new ConflictError(`Job já está em estado '${job.status}'.`);
    }

    const cleanWorker = String(workerId || 'antigravity-worker').slice(0, 64);
    const result = this.db
      .prepare("UPDATE design_jobs SET status = 'processing', worker_id = ?, started_at = datetime('now') WHERE id = ? AND status = 'queued'")
      .run(cleanWorker, jobId);

    if (result.changes === 0) {
      throw new ConflictError('Job já foi assumido por outro worker.');
    }

    this.eventBus.publish(userId, 'job.processing', {
      jobId,
      designId: job.design_id,
      workerId: cleanWorker
    });

    return { jobId, designId: job.design_id, status: 'processing', workerId: cleanWorker };
  }

  /**
   * Receives finished artwork (Scene Graph JSON) from Antigravity, validates/sanitizes it,
   * creates a new design version, updates the design, and notifies the live app via SSE.
   * @param {string} userId
   * @param {string} jobId
   * @param {{ scene: unknown, title?: string, workerId?: string }} payload
   */
  deliverJob(userId, jobId, payload) {
    const job = this.db
      .prepare(`
        SELECT j.*, d.width, d.height, d.title AS current_title
        FROM design_jobs j
        JOIN designs d ON d.id = j.design_id
        WHERE j.id = ?
      `)
      .get(jobId);

    if (!job) {
      throw new NotFoundError('Job não encontrado.');
    }
    if (job.user_id !== userId) {
      throw new ForbiddenError('Job pertence a outro usuário.');
    }
    if (job.status === 'completed' || job.status === 'failed') {
      throw new ConflictError(`Job já finalizado com status '${job.status}'.`);
    }

    const format = FORMAT_SPECS[job.format_key] || { width: job.width, height: job.height };
    const sanitizedScene = validateAndSanitizeScene(payload.scene, {
      width: format.width,
      height: format.height
    });
    const svgMarkup = renderSceneToSvg(sanitizedScene);

    const versionId = generateId();
    const cleanTitle =
      typeof payload.title === 'string' && payload.title.trim().length >= 2
        ? payload.title.trim().slice(0, 100)
        : job.current_title;

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const maxRow = this.db
        .prepare('SELECT COALESCE(MAX(version_number), 0) AS max_ver FROM design_versions WHERE design_id = ?')
        .get(job.design_id);
      const nextVersion = (maxRow?.max_ver || 0) + 1;

      this.db
        .prepare(`
          INSERT INTO design_versions (id, design_id, version_number, prompt, engine_used, scene_json, svg_cache, created_by)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          versionId,
          job.design_id,
          nextVersion,
          job.prompt,
          'antigravity-bridge',
          JSON.stringify(sanitizedScene),
          svgMarkup,
          payload.workerId || job.worker_id || 'antigravity-agent'
        );

      this.db
        .prepare(`
          UPDATE designs
          SET title = ?, status = 'ready', current_version_id = ?, updated_at = datetime('now')
          WHERE id = ?
        `)
        .run(cleanTitle, versionId, job.design_id);

      this.db
        .prepare(`
          UPDATE design_jobs
          SET status = 'completed', result_version_id = ?, completed_at = datetime('now'),
              worker_id = COALESCE(worker_id, ?)
          WHERE id = ?
        `)
        .run(versionId, String(payload.workerId || 'antigravity-agent').slice(0, 64), jobId);

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    this.audit.log({
      userId,
      action: 'bridge.job_delivered',
      targetType: 'design_job',
      targetId: jobId,
      metadata: { designId: job.design_id, versionId }
    });

    const eventPayload = {
      jobId,
      designId: job.design_id,
      versionId,
      title: cleanTitle,
      engineUsed: 'antigravity-bridge',
      scene: sanitizedScene
    };
    this.eventBus.publish(userId, 'job.completed', eventPayload);

    return {
      jobId,
      designId: job.design_id,
      versionId,
      status: 'completed'
    };
  }

  /**
   * Marks a bridge job as failed with a safe diagnostic message.
   * @param {string} userId
   * @param {string} jobId
   * @param {string} errorMessage
   */
  failJob(userId, jobId, errorMessage) {
    const job = this.db.prepare('SELECT id, user_id, design_id, status FROM design_jobs WHERE id = ?').get(jobId);
    if (!job) {
      throw new NotFoundError('Job não encontrado.');
    }
    if (job.user_id !== userId) {
      throw new ForbiddenError('Job pertence a outro usuário.');
    }
    if (job.status === 'completed' || job.status === 'failed') {
      throw new ConflictError(`Job já finalizado com status '${job.status}'.`);
    }

    const cleanErr = String(errorMessage || 'Falha reportada pelo worker Antigravity.').slice(0, 300);

    this.db
      .prepare("UPDATE design_jobs SET status = 'failed', error_message = ?, completed_at = datetime('now') WHERE id = ?")
      .run(cleanErr, jobId);
    this.db
      .prepare("UPDATE designs SET status = 'failed', updated_at = datetime('now') WHERE id = ?")
      .run(job.design_id);

    this.eventBus.publish(userId, 'job.failed', {
      jobId,
      designId: job.design_id,
      error: cleanErr
    });

    return { jobId, status: 'failed' };
  }
}
