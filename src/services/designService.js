import { generateId } from '../utils/crypto.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { detectCategory, generateLocalScene, refineLocalScene } from './creativeEngine.js';
import { generateWithGemini } from './geminiProvider.js';
import { FORMAT_SPECS, validateAndSanitizeScene } from './sceneValidator.js';
import { renderSceneToSvg } from './svgRenderer.js';

const ALLOWED_ENGINES = new Set(['auto', 'local', 'gemini', 'antigravity-bridge', 'antigravity-agent']);

export class DesignService {
  /**
   * @param {import('node:sqlite').DatabaseSync} db
   * @param {import('./antigravityBridge.js').AntigravityBridgeService} bridge
   * @param {import('./eventBus.js').EventBus} eventBus
   * @param {import('./auditService.js').AuditService} audit
   * @param {object} config
   * @param {import('./antigravityAgentService.js').AntigravityAgentService | null} [antigravityAgent]
   */
  constructor(db, bridge, eventBus, audit, config, antigravityAgent = null) {
    this.db = db;
    this.bridge = bridge;
    this.eventBus = eventBus;
    this.audit = audit;
    this.config = config;
    this.antigravityAgent = antigravityAgent;
    /** @type {Map<string, ReturnType<typeof setInterval>>} */
    this._watchers = new Map();
  }

  /**
   * Clears any active background Antigravity job watchers (called on server close).
   */
  dispose() {
    for (const timer of this._watchers.values()) {
      clearInterval(timer);
    }
    this._watchers.clear();
  }

  /**
   * Extracts a generated image filename from a scene if present (for refinement missions).
   * @private
   */
  _extractGeneratedImageFile(scene) {
    if (!scene?.layers) return null;
    for (const layer of scene.layers) {
      if (layer.type === 'image' && typeof layer.src === 'string') {
        const m = layer.src.match(/^\.?\/generated\/([a-zA-Z0-9_-]{4,80}\.(png|jpe?g|webp))(?:\?t=\d+)?$/);
        if (m) return m[1];
      }
    }
    return null;
  }

  /**
   * Checks if a pending antigravity-agent job for `designId` has delivered its artifact
   * and finalizes it atomically.
   * @param {string} userId
   * @param {string} designId
   */
  syncPendingAntigravityJob(userId, designId) {
    if (!this.antigravityAgent) return false;
    const pending = this.db
      .prepare(`
        SELECT id, prompt, engine_mode, status
        FROM design_jobs
        WHERE design_id = ? AND user_id = ? AND engine_mode = 'antigravity-agent' AND status IN ('queued', 'processing')
        ORDER BY created_at DESC
        LIMIT 1
      `)
      .get(designId, userId);

    if (!pending) return false;
    const delivered = this.antigravityAgent.readDeliveredArtifact(pending.id);
    if (!delivered) return false;

    this._finalizeAntigravityJob({
      userId,
      designId,
      jobId: pending.id,
      prompt: pending.prompt,
      delivered
    });
    return true;
  }

  /**
   * @private
   */
  _finalizeAntigravityJob({ userId, designId, jobId, prompt, delivered }) {
    const existingTimer = this._watchers.get(jobId);
    if (existingTimer) {
      clearInterval(existingTimer);
      this._watchers.delete(jobId);
    }

    const row = this.db.prepare('SELECT status FROM design_jobs WHERE id = ?').get(jobId);
    if (!row || row.status === 'completed' || row.status === 'failed') {
      return;
    }

    if (delivered.title) {
      this.db.prepare("UPDATE designs SET title = ?, updated_at = datetime('now') WHERE id = ?").run(delivered.title, designId);
    }

    this._persistCompletedVersion({
      userId,
      designId,
      jobId,
      prompt,
      engineUsed: 'antigravity-agent',
      scene: delivered.scene
    });

    this.audit.log({
      userId,
      action: 'antigravity_agent.job_delivered',
      targetType: 'design_job',
      targetId: jobId,
      metadata: { designId, imageUrl: delivered.imageUrl }
    });
  }

  /**
   * Polls `public/generated/<jobId>.json` in the background until Antigravity delivers.
   * @private
   */
  _watchAntigravityJob({ userId, designId, jobId, prompt }) {
    if (!this.antigravityAgent || this._watchers.has(jobId)) return;
    let attempts = 0;
    const maxAttempts = 150; // 5 minutes at 2s intervals

    const timer = setInterval(() => {
      attempts += 1;
      try {
        const delivered = this.antigravityAgent.readDeliveredArtifact(jobId);
        if (delivered) {
          this._finalizeAntigravityJob({ userId, designId, jobId, prompt, delivered });
          return;
        }
        if (attempts >= maxAttempts) {
          clearInterval(timer);
          this._watchers.delete(jobId);
          this.db
            .prepare("UPDATE design_jobs SET status = 'failed', error_message = ?, completed_at = datetime('now') WHERE id = ? AND status IN ('queued', 'processing')")
            .run('Tempo limite aguardando entrega do Antigravity (5 min).', jobId);
          this.db
            .prepare("UPDATE designs SET status = 'failed', updated_at = datetime('now') WHERE id = ? AND status = 'generating'")
            .run(designId);
          this.eventBus.publish(userId, 'job.failed', {
            jobId,
            designId,
            error: 'Tempo limite aguardando entrega do Antigravity (5 min).'
          });
        }
      } catch {
        // Keep watching until timeout
      }
    }, 2000);
    if (typeof timer.unref === 'function') {
      timer.unref();
    }
    this._watchers.set(jobId, timer);
  }

  /**
   * Returns built-in prompt presets from SQLite.
   */
  listPresets() {
    return this.db
      .prepare(`
        SELECT id, title, category, format_key AS formatKey, style, prompt_text AS promptText, accent_hex AS accentHex
        FROM prompt_presets
        ORDER BY sort_order ASC
      `)
      .all();
  }

  /**
   * Lists designs owned by `userId`.
   * @param {string} userId
   * @param {string} [category]
   */
  listDesigns(userId, category) {
    const baseQuery = `
      SELECT d.id, d.title, d.prompt, d.format_key AS formatKey, d.width, d.height,
             d.category, d.style, d.status, d.current_version_id AS currentVersionId,
             d.created_at AS createdAt, d.updated_at AS updatedAt,
             v.version_number AS versionNumber, v.engine_used AS engineUsed,
             v.scene_json AS sceneJson
      FROM designs d
      LEFT JOIN design_versions v ON v.id = d.current_version_id
      WHERE d.user_id = ?
      ${category ? 'AND d.category = ?' : ''}
      ORDER BY d.updated_at DESC
      LIMIT 50
    `;
    const rows = category
      ? this.db.prepare(baseQuery).all(userId, category)
      : this.db.prepare(baseQuery).all(userId);

    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      prompt: r.prompt,
      formatKey: r.formatKey,
      width: r.width,
      height: r.height,
      category: r.category,
      style: r.style,
      status: r.status,
      currentVersionId: r.currentVersionId,
      versionNumber: r.versionNumber || 0,
      engineUsed: r.engineUsed || null,
      scene: r.sceneJson ? JSON.parse(r.sceneJson) : null,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt
    }));
  }

  /**
   * Loads a single design with ownership verification.
   * @param {string} userId
   * @param {string} designId
   */
  getDesign(userId, designId) {
    const row = this.db
      .prepare(`
        SELECT d.*, v.version_number, v.engine_used, v.scene_json, v.svg_cache
        FROM designs d
        LEFT JOIN design_versions v ON v.id = d.current_version_id
        WHERE d.id = ?
      `)
      .get(designId);

    if (!row) {
      throw new NotFoundError('Arte / Design não encontrado.');
    }
    if (row.user_id !== userId) {
      throw new ForbiddenError('Você não tem permissão para acessar esta arte.');
    }

    if (row.status === 'generating' && this.syncPendingAntigravityJob(userId, designId)) {
      return this.getDesign(userId, designId);
    }

    const latestJob = this.db
      .prepare(`
        SELECT id, status, engine_mode AS engineMode, worker_id AS workerId, error_message AS errorMessage, created_at AS createdAt
        FROM design_jobs
        WHERE design_id = ?
        ORDER BY created_at DESC
        LIMIT 1
      `)
      .get(designId);

    return {
      id: row.id,
      title: row.title,
      prompt: row.prompt,
      formatKey: row.format_key,
      width: row.width,
      height: row.height,
      category: row.category,
      style: row.style,
      status: row.status,
      currentVersionId: row.current_version_id,
      versionNumber: row.version_number || 0,
      engineUsed: row.engine_used || null,
      scene: row.scene_json ? JSON.parse(row.scene_json) : null,
      latestJob: latestJob || null,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  /**
   * Generates a brand-new design from a user prompt using the requested AI/Antigravity engine.
   * @param {string} userId
   * @param {{ prompt: string, title?: string, formatKey?: string, style?: string, engineMode?: string, geminiApiKeyOverride?: string, ipAddress?: string }} input
   */
  async generateDesign(userId, input) {
    const prompt = typeof input.prompt === 'string' ? input.prompt.trim() : '';
    if (prompt.length < 3 || prompt.length > 1000) {
      throw new BadRequestError('Descreva o que deseja criar (entre 3 e 1000 caracteres).');
    }

    const formatKey = FORMAT_SPECS[input.formatKey] ? input.formatKey : 'card_square';
    const format = FORMAT_SPECS[formatKey];
    const style = typeof input.style === 'string' && input.style.trim() ? input.style.trim().slice(0, 40) : 'sport_epic';
    const engineMode = ALLOWED_ENGINES.has(input.engineMode) ? input.engineMode : 'auto';
    const category = detectCategory(prompt);

    const rawTitle =
      typeof input.title === 'string' && input.title.trim().length >= 2
        ? input.title.trim().slice(0, 100)
        : prompt.slice(0, 48) + (prompt.length > 48 ? '...' : '');

    const designId = generateId();
    const jobId = generateId();

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db
        .prepare(`
          INSERT INTO designs (id, user_id, title, prompt, format_key, width, height, category, style, status)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'generating')
        `)
        .run(designId, userId, rawTitle, prompt, formatKey, format.width, format.height, category, style);

      this.db
        .prepare(`
          INSERT INTO design_jobs (id, design_id, user_id, prompt, format_key, style, engine_mode, status)
          VALUES (?, ?, ?, ?, ?, ?, ?, 'queued')
        `)
        .run(jobId, designId, userId, prompt, formatKey, style, engineMode);

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    this.audit.log({
      userId,
      action: 'design.generate_requested',
      targetType: 'design',
      targetId: designId,
      ipAddress: input.ipAddress || null,
      metadata: { engineMode, formatKey, category }
    });

    // Mode 0: Real Antigravity Agent (ConversationService -> image-generator -> public/generated/<jobId>.png)
    if (engineMode === 'antigravity-agent') {
      if (!this.antigravityAgent) {
        throw new BadRequestError('Serviço Antigravity Agent não inicializado.');
      }
      let dispatched;
      try {
        dispatched = await this.antigravityAgent.dispatchArtJob({
          jobId,
          prompt,
          formatKey,
          style
        });
      } catch (err) {
        this.db
          .prepare("UPDATE design_jobs SET status = 'failed', error_message = ?, completed_at = datetime('now') WHERE id = ?")
          .run(err.message.slice(0, 300), jobId);
        this.db.prepare("UPDATE designs SET status = 'failed', updated_at = datetime('now') WHERE id = ?").run(designId);
        throw err;
      }

      const workerId = dispatched.conversationId ? `agconv:${dispatched.conversationId}` : 'antigravity-agent';
      this.db
        .prepare("UPDATE design_jobs SET status = 'processing', worker_id = ?, started_at = datetime('now') WHERE id = ?")
        .run(workerId, jobId);

      this.eventBus.publish(userId, 'job.processing', {
        jobId,
        designId,
        workerId,
        conversationId: dispatched.conversationId,
        mode: dispatched.mode
      });

      this._watchAntigravityJob({ userId, designId, jobId, prompt });

      return {
        design: this.getDesign(userId, designId),
        job: {
          id: jobId,
          status: 'processing',
          engineMode,
          conversationId: dispatched.conversationId,
          dispatchMode: dispatched.mode
        }
      };
    }

    // Mode 1: Antigravity Agent Bridge (Asynchronous Queue / External Worker)
    if (engineMode === 'antigravity-bridge') {
      const webhookResult = await this.bridge.dispatchWebhookIfConfigured({
        jobId,
        designId,
        prompt,
        formatKey,
        width: format.width,
        height: format.height,
        style
      });

      this.eventBus.publish(userId, 'job.queued', {
        jobId,
        designId,
        status: 'queued',
        webhookDispatched: webhookResult.dispatched
      });

      return {
        design: this.getDesign(userId, designId),
        job: {
          id: jobId,
          status: 'queued',
          engineMode,
          webhookDispatched: webhookResult.dispatched
        }
      };
    }

    // Mode 2 / 3 / Auto: Synchronous AI generation (Gemini -> Local Creative Engine fallback)
    const effectiveGeminiKey = input.geminiApiKeyOverride || this.config.geminiApiKey;
    let scene = null;
    let engineUsed = 'kdesigner-local-studio';
    let fallbackReason = null;

    if (engineMode === 'gemini' || (engineMode === 'auto' && effectiveGeminiKey)) {
      if (!effectiveGeminiKey) {
        throw new BadRequestError('GEMINI_API_KEY não configurada no servidor ou na sessão.');
      }
      try {
        scene = await generateWithGemini({
          apiKey: effectiveGeminiKey,
          model: this.config.geminiModel,
          prompt,
          formatKey,
          style
        });
        engineUsed = `gemini:${this.config.geminiModel}`;
      } catch (err) {
        if (engineMode === 'gemini') {
          this.db
            .prepare("UPDATE design_jobs SET status = 'failed', error_message = ?, completed_at = datetime('now') WHERE id = ?")
            .run(err.message.slice(0, 300), jobId);
          this.db.prepare("UPDATE designs SET status = 'failed' WHERE id = ?").run(designId);
          throw new BadRequestError(`Falha na geração via Gemini: ${err.message}`);
        }
        fallbackReason = err.message;
      }
    }

    if (!scene) {
      scene = generateLocalScene({ prompt, formatKey, style, category });
      engineUsed = 'kdesigner-local-studio';
    }

    this._persistCompletedVersion({
      userId,
      designId,
      jobId,
      prompt,
      engineUsed,
      scene
    });

    return {
      design: this.getDesign(userId, designId),
      job: {
        id: jobId,
        status: 'completed',
        engineMode,
        engineUsed,
        fallbackReason
      }
    };
  }

  /**
   * Atomically records a completed design version, updates design & job rows, and emits SSE.
   * @private
   */
  _persistCompletedVersion({ userId, designId, jobId, prompt, engineUsed, scene }) {
    const svgMarkup = renderSceneToSvg(scene);
    const versionId = generateId();

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const maxRow = this.db
        .prepare('SELECT COALESCE(MAX(version_number), 0) AS max_ver FROM design_versions WHERE design_id = ?')
        .get(designId);
      const nextVersion = (maxRow?.max_ver || 0) + 1;

      this.db
        .prepare(`
          INSERT INTO design_versions (id, design_id, version_number, prompt, engine_used, scene_json, svg_cache, created_by)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(versionId, designId, nextVersion, prompt, engineUsed, JSON.stringify(scene), svgMarkup, userId);

      this.db
        .prepare("UPDATE designs SET status = 'ready', current_version_id = ?, updated_at = datetime('now') WHERE id = ?")
        .run(versionId, designId);

      this.db
        .prepare("UPDATE design_jobs SET status = 'completed', result_version_id = ?, worker_id = ?, started_at = datetime('now'), completed_at = datetime('now') WHERE id = ?")
        .run(versionId, engineUsed, jobId);

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    this.eventBus.publish(userId, 'job.completed', {
      jobId,
      designId,
      versionId,
      engineUsed,
      scene
    });

    return versionId;
  }

  /**
   * Refines an existing design with an iterative AI instruction, creating a new version.
   * @param {string} userId
   * @param {string} designId
   * @param {{ prompt: string, engineMode?: string, geminiApiKeyOverride?: string }} input
   */
  async refineDesign(userId, designId, input) {
    const existing = this.getDesign(userId, designId);
    if (!existing.scene) {
      throw new BadRequestError('Esta arte ainda não possui uma versão finalizada para refinar.');
    }

    const refinementPrompt = typeof input.prompt === 'string' ? input.prompt.trim() : '';
    if (refinementPrompt.length < 2 || refinementPrompt.length > 800) {
      throw new BadRequestError('Instrução de refinamento deve ter entre 2 e 800 caracteres.');
    }

    const engineMode = ALLOWED_ENGINES.has(input.engineMode) ? input.engineMode : 'auto';
    const jobId = generateId();

    this.db
      .prepare(`
        INSERT INTO design_jobs (id, design_id, user_id, prompt, format_key, style, engine_mode, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'queued')
      `)
      .run(jobId, designId, userId, refinementPrompt, existing.formatKey, existing.style, engineMode);

    if (engineMode === 'antigravity-agent') {
      if (!this.antigravityAgent) {
        throw new BadRequestError('Serviço Antigravity Agent não inicializado.');
      }
      const sourceImageFile = this._extractGeneratedImageFile(existing.scene);
      let dispatched;
      try {
        dispatched = await this.antigravityAgent.dispatchArtJob({
          jobId,
          prompt: refinementPrompt,
          formatKey: existing.formatKey,
          style: existing.style,
          sourceImageFile
        });
      } catch (err) {
        this.db
          .prepare("UPDATE design_jobs SET status = 'failed', error_message = ?, completed_at = datetime('now') WHERE id = ?")
          .run(err.message.slice(0, 300), jobId);
        throw err;
      }

      const workerId = dispatched.conversationId ? `agconv:${dispatched.conversationId}` : 'antigravity-agent';
      this.db.prepare("UPDATE designs SET status = 'generating', updated_at = datetime('now') WHERE id = ?").run(designId);
      this.db
        .prepare("UPDATE design_jobs SET status = 'processing', worker_id = ?, started_at = datetime('now') WHERE id = ?")
        .run(workerId, jobId);

      this.eventBus.publish(userId, 'job.processing', {
        jobId,
        designId,
        workerId,
        conversationId: dispatched.conversationId,
        mode: dispatched.mode
      });

      this._watchAntigravityJob({ userId, designId, jobId, prompt: refinementPrompt });

      return {
        design: this.getDesign(userId, designId),
        job: {
          id: jobId,
          status: 'processing',
          engineMode,
          conversationId: dispatched.conversationId,
          dispatchMode: dispatched.mode
        }
      };
    }

    if (engineMode === 'antigravity-bridge') {
      this.db.prepare("UPDATE designs SET status = 'generating', updated_at = datetime('now') WHERE id = ?").run(designId);
      const webhookResult = await this.bridge.dispatchWebhookIfConfigured({
        jobId,
        designId,
        prompt: refinementPrompt,
        formatKey: existing.formatKey,
        width: existing.width,
        height: existing.height,
        style: existing.style,
        existingScene: existing.scene
      });
      return {
        design: this.getDesign(userId, designId),
        job: { id: jobId, status: 'queued', engineMode, webhookDispatched: webhookResult.dispatched }
      };
    }

    const effectiveGeminiKey = input.geminiApiKeyOverride || this.config.geminiApiKey;
    let nextScene = null;
    let engineUsed = 'kdesigner-local-studio';

    if (engineMode === 'gemini' || (engineMode === 'auto' && effectiveGeminiKey)) {
      try {
        nextScene = await generateWithGemini({
          apiKey: effectiveGeminiKey,
          model: this.config.geminiModel,
          prompt: refinementPrompt,
          formatKey: existing.formatKey,
          style: existing.style,
          existingScene: existing.scene
        });
        engineUsed = `gemini:${this.config.geminiModel}`;
      } catch (err) {
        if (engineMode === 'gemini') {
          throw new BadRequestError(`Falha no refinamento via Gemini: ${err.message}`);
        }
      }
    }

    if (!nextScene) {
      nextScene = refineLocalScene(existing.scene, refinementPrompt);
      engineUsed = 'kdesigner-local-studio';
    }

    this._persistCompletedVersion({
      userId,
      designId,
      jobId,
      prompt: refinementPrompt,
      engineUsed,
      scene: nextScene
    });

    return {
      design: this.getDesign(userId, designId),
      job: { id: jobId, status: 'completed', engineMode, engineUsed }
    };
  }

  /**
   * Saves manual canvas edits (layers, text, colors, title) as a new version or updates title.
   * @param {string} userId
   * @param {string} designId
   * @param {{ title?: string, scene?: unknown }} payload
   */
  updateDesign(userId, designId, payload) {
    const existing = this.getDesign(userId, designId);
    const nextTitle =
      typeof payload.title === 'string' && payload.title.trim().length >= 1
        ? payload.title.trim().slice(0, 100)
        : existing.title;

    if (!payload.scene) {
      this.db
        .prepare("UPDATE designs SET title = ?, updated_at = datetime('now') WHERE id = ?")
        .run(nextTitle, designId);
      return this.getDesign(userId, designId);
    }

    const sanitizedScene = validateAndSanitizeScene(payload.scene, {
      width: existing.width,
      height: existing.height
    });
    const svgMarkup = renderSceneToSvg(sanitizedScene);
    const versionId = generateId();

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const maxRow = this.db
        .prepare('SELECT COALESCE(MAX(version_number), 0) AS max_ver FROM design_versions WHERE design_id = ?')
        .get(designId);
      const nextVersion = (maxRow?.max_ver || 0) + 1;

      this.db
        .prepare(`
          INSERT INTO design_versions (id, design_id, version_number, prompt, engine_used, scene_json, svg_cache, created_by)
          VALUES (?, ?, ?, 'Edição manual no Studio', 'manual-editor', ?, ?, ?)
        `)
        .run(versionId, designId, nextVersion, JSON.stringify(sanitizedScene), svgMarkup, userId);

      this.db
        .prepare("UPDATE designs SET title = ?, current_version_id = ?, status = 'ready', updated_at = datetime('now') WHERE id = ?")
        .run(nextTitle, versionId, designId);

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    return this.getDesign(userId, designId);
  }

  /**
   * Lists version history for a design.
   * @param {string} userId
   * @param {string} designId
   */
  listVersions(userId, designId) {
    this.getDesign(userId, designId);
    return this.db
      .prepare(`
        SELECT id, version_number AS versionNumber, prompt, engine_used AS engineUsed, created_by AS createdBy, created_at AS createdAt
        FROM design_versions
        WHERE design_id = ?
        ORDER BY version_number DESC
      `)
      .all(designId);
  }

  /**
   * Restores a specific version as the current active version.
   * @param {string} userId
   * @param {string} designId
   * @param {string} versionId
   */
  restoreVersion(userId, designId, versionId) {
    this.getDesign(userId, designId);
    const version = this.db
      .prepare('SELECT id FROM design_versions WHERE id = ? AND design_id = ?')
      .get(versionId, designId);
    if (!version) {
      throw new NotFoundError('Versão não encontrada para esta arte.');
    }

    this.db
      .prepare("UPDATE designs SET current_version_id = ?, status = 'ready', updated_at = datetime('now') WHERE id = ?")
      .run(versionId, designId);

    return this.getDesign(userId, designId);
  }

  /**
   * Exports a design as an XML-escaped SVG string.
   * @param {string} userId
   * @param {string} designId
   */
  exportSvg(userId, designId) {
    const design = this.getDesign(userId, designId);
    if (!design.scene) {
      throw new BadRequestError('Arte ainda não está pronta para exportação.');
    }
    return renderSceneToSvg(design.scene);
  }

  /**
   * Deletes a design owned by `userId`.
   * @param {string} userId
   * @param {string} designId
   */
  deleteDesign(userId, designId) {
    this.getDesign(userId, designId);
    this.db.prepare('DELETE FROM designs WHERE id = ?').run(designId);
    this.audit.log({
      userId,
      action: 'design.deleted',
      targetType: 'design',
      targetId: designId
    });
    return { deleted: true, id: designId };
  }

  /**
   * Gets job status with ownership check.
   * @param {string} userId
   * @param {string} jobId
   */
  getJob(userId, jobId) {
    const job = this.db
      .prepare(`
        SELECT id, design_id AS designId, user_id AS userId, prompt, format_key AS formatKey,
               style, engine_mode AS engineMode, status, worker_id AS workerId,
               error_message AS errorMessage, result_version_id AS resultVersionId,
               created_at AS createdAt, started_at AS startedAt, completed_at AS completedAt
        FROM design_jobs
        WHERE id = ?
      `)
      .get(jobId);

    if (!job) {
      throw new NotFoundError('Job não encontrado.');
    }
    if (job.userId !== userId) {
      throw new ForbiddenError('Você não tem permissão para consultar este job.');
    }
    if (job.engineMode === 'antigravity-agent' && (job.status === 'queued' || job.status === 'processing')) {
      if (this.syncPendingAntigravityJob(userId, job.designId)) {
        return this.getJob(userId, jobId);
      }
    }
    return job;
  }
}
