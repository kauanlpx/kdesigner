import { generateId } from '../../utils/crypto.js';
import { AppError } from '../../utils/errors.js';
import { FORMAT_SPECS, validateAndSanitizeScene } from '../../services/sceneValidator.js';
import { renderSceneToSvg } from '../../services/svgRenderer.js';
import { analyzeRequest } from '../prompting/promptDirector.js';

function buildFullBleedScene(imageUrl, width, height, category = 'commercial_art', style = 'commercial') {
  return validateAndSanitizeScene(
    {
      schemaVersion: 1,
      width,
      height,
      theme: {
        category,
        style,
        palette: {
          primary: '#22c55e',
          secondary: '#38bdf8',
          backgroundStart: '#05070b',
          backgroundEnd: '#0f172a',
          textPrimary: '#ffffff',
          textMuted: '#cbd5e1'
        }
      },
      background: {
        type: 'solid',
        colors: ['#05070b', '#05070b'],
        angle: 135,
        pattern: 'none',
        glowColor: '#06b6d4',
        glowOpacity: 0
      },
      layers: [
        {
          id: 'layer-ag-art',
          type: 'image',
          name: 'Arte IA',
          src: imageUrl,
          x: Math.round(width / 2),
          y: Math.round(height / 2),
          width,
          height,
          borderRadius: 0,
          fit: 'cover',
          opacity: 1,
          visible: true,
          locked: false
        }
      ]
    },
    { width, height }
  );
}

/**
 * Intelligent Creative Director Agent coordinating Prompt Director,
 * Provider Registry, Project Memory, Assets, Usage Ledger, and Async Jobs.
 */
export class CreativeDirectorAgent {
  constructor({ db, projectService, assetService, providerRegistry, usageService, designService, eventBus, auditService }) {
    this.db = db;
    this.projectService = projectService;
    this.assetService = assetService;
    this.providerRegistry = providerRegistry;
    this.usageService = usageService;
    this.designService = designService;
    this.eventBus = eventBus;
    this.auditService = auditService;
  }

  /**
   * Executes a natural-language creative command inside a project.
   * Never fakes AI results or falls back to generic vector templates.
   */
  async executeCommand(userId, projectId, input) {
    const startTime = Date.now();
    this.usageService.enforceDailyQuota(userId);

    const project = this.projectService.getProject(userId, projectId);
    const prompt = String(input.prompt || '').trim();
    const priorMessages = project.messages || [];

    let sourceAsset = null;
    let sourceImageRelPath = null;
    if (input.sourceAssetId) {
      sourceAsset = this.assetService.getAsset(userId, input.sourceAssetId);
      sourceImageRelPath = sourceAsset.storageRelPath;
    } else if (project.design?.scene?.layers) {
      const imgLayer = project.design.scene.layers.find((l) => l.type === 'image' && typeof l.src === 'string' && l.src.startsWith('./generated/'));
      if (imgLayer) {
        sourceImageRelPath = imgLayer.src.replace(/^\.\/generated\//, '').split('?')[0];
      }
    }

    let maskAsset = null;
    let maskImageRelPath = null;
    if (input.maskAssetId) {
      maskAsset = this.assetService.getAsset(userId, input.maskAssetId);
      maskImageRelPath = maskAsset.storageRelPath;
    }

    const brief = analyzeRequest(this.db, {
      prompt,
      categoryKey: input.categoryKey || project.categoryKey,
      formatKey: input.formatKey || project.formatKey,
      aesthetic: input.aesthetic || null,
      hasExistingImage: Boolean(sourceImageRelPath),
      hasMask: Boolean(maskImageRelPath),
      projectContextMessages: priorMessages
    });

    // Save user message immediately for project memory
    this.projectService.addMessage(userId, projectId, {
      role: 'user',
      content: prompt,
      strategy: {
        intent: brief.intent,
        category: brief.category.key,
        aesthetic: brief.aesthetic,
        hasSource: Boolean(sourceImageRelPath),
        hasMask: Boolean(maskImageRelPath)
      }
    });

    // Select real connected provider (throws PROVIDER_PENDING_CONFIG if none configured)
    const capability = brief.intent === 'brand_strategy' ? 'generate_image' : brief.intent;
    let provider;
    try {
      provider = await this.providerRegistry.selectProvider(capability, input.providerId || 'auto');
    } catch (err) {
      this.projectService.addMessage(userId, projectId, {
        role: 'director',
        content: `Estratégia preparada (${brief.category.name} • ${brief.aesthetic}), porém o provedor necessário está pendente de conexão: ${err.message}`,
        strategy: brief
      });
      throw new AppError(
        err.statusCode || 503,
        err.code || 'PROVIDER_PENDING_CONFIG',
        err.message,
        { ...(err.details || {}), brief }
      );
    }

    // Ensure project has a linked design record
    let designId = project.designId;
    if (!designId) {
      designId = generateId();
      this.db
        .prepare(`
          INSERT INTO designs (id, user_id, title, prompt, format_key, width, height, category, style, status)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'generating')
        `)
        .run(designId, userId, project.name, prompt, brief.format.key, brief.format.width, brief.format.height, brief.category.key, brief.aesthetic);
      this.db.prepare('UPDATE projects SET design_id = ? WHERE id = ?').run(designId, projectId);
    }

    const jobId = generateId();
    this.db
      .prepare(`
        INSERT INTO design_jobs (id, design_id, user_id, prompt, format_key, style, engine_mode, status)
        VALUES (?, ?, ?, ?, ?, ?, 'antigravity-agent', 'processing')
      `)
      .run(jobId, designId, userId, prompt, brief.format.key, brief.aesthetic);

    this.usageService.recordStart({
      userId,
      projectId,
      jobId,
      providerId: provider.id,
      capability,
      status: 'processing',
      estimatedCostUsd: provider.estimatedCostUsd || 0,
      metadata: { category: brief.category.key, aesthetic: brief.aesthetic, hasMask: Boolean(maskImageRelPath) }
    });

    this.db
      .prepare("UPDATE designs SET prompt = ?, format_key = ?, width = ?, height = ?, category = ?, style = ?, status = 'generating', updated_at = datetime('now') WHERE id = ?")
      .run(prompt, brief.format.key, brief.format.width, brief.format.height, brief.category.key, brief.aesthetic, designId);
    this.db
      .prepare("UPDATE projects SET category_key = ?, format_key = ?, width = ?, height = ?, status = 'generating', updated_at = datetime('now') WHERE id = ?")
      .run(brief.category.key, brief.format.key, brief.format.width, brief.format.height, projectId);

    try {
      const result = await provider.execute({
        jobId,
        prompt,
        brief,
        formatKey: brief.format.key,
        style: brief.aesthetic,
        sourceImageRelPath,
        maskImageRelPath
      });

      if (result.status === 'processing') {
        const workerId = result.conversationId ? `agconv:${result.conversationId}` : provider.id;
        this.db.prepare("UPDATE design_jobs SET worker_id = ?, started_at = datetime('now') WHERE id = ?").run(workerId, jobId);

        this.projectService.addMessage(userId, projectId, {
          role: 'director',
          content: `Direção de arte criada (${brief.category.name} • ${brief.aesthetic} • ${brief.format.aspectRatio}). Despachado para ${provider.name}.`,
          strategy: brief,
          jobId
        });

        this.eventBus.publish(userId, 'job.processing', {
          jobId,
          projectId,
          designId,
          providerId: provider.id,
          conversationId: result.conversationId
        });

        if (provider.id === 'antigravity-agent') {
          this.designService._watchAntigravityJob({ userId, designId, jobId, prompt });
        }

        return {
          status: 'processing',
          project: this.projectService.getProject(userId, projectId),
          brief,
          job: {
            id: jobId,
            status: 'processing',
            providerId: provider.id,
            conversationId: result.conversationId || null
          }
        };
      }

      // Synchronous provider completion (OpenAI Image / Google Imagen / Remove.bg)
      const scene = buildFullBleedScene(result.imageUrl, brief.format.width, brief.format.height, brief.category.key, brief.aesthetic);
      this.designService._persistCompletedVersion({
        userId,
        designId,
        jobId,
        prompt,
        engineUsed: provider.id,
        scene
      });

      const asset = this.assetService.registerGeneratedAsset(userId, {
        projectId,
        name: `${project.name} — ${brief.category.name}`,
        relFile: result.imageFile,
        width: brief.format.width,
        height: brief.format.height,
        kind: 'generated_image',
        metadata: { providerId: provider.id, jobId }
      });

      this.db
        .prepare("UPDATE projects SET status = 'ready', cover_url = ?, updated_at = datetime('now') WHERE id = ?")
        .run(result.imageUrl, projectId);

      this.usageService.markByJobId(jobId, {
        status: 'completed',
        durationMs: Date.now() - startTime
      });

      this.projectService.addMessage(userId, projectId, {
        role: 'director',
        content: `Arte concluída via ${provider.name} (${brief.format.width}×${brief.format.height}) e salva na biblioteca do projeto.`,
        strategy: brief,
        jobId
      });

      return {
        status: 'completed',
        project: this.projectService.getProject(userId, projectId),
        asset,
        brief,
        job: { id: jobId, status: 'completed', providerId: provider.id }
      };
    } catch (err) {
      this.db
        .prepare("UPDATE design_jobs SET status = 'failed', error_message = ?, completed_at = datetime('now') WHERE id = ?")
        .run(String(err.message).slice(0, 300), jobId);
      this.db.prepare("UPDATE designs SET status = 'failed', updated_at = datetime('now') WHERE id = ?").run(designId);
      this.db.prepare("UPDATE projects SET status = 'failed', updated_at = datetime('now') WHERE id = ?").run(projectId);
      this.usageService.markByJobId(jobId, { status: 'failed', durationMs: Date.now() - startTime });

      this.projectService.addMessage(userId, projectId, {
        role: 'system',
        content: `Falha ao executar job (${provider.name}): ${err.message}`,
        jobId
      });
      throw err;
    }
  }

  /**
   * Retries a failed job using its original prompt and project context.
   */
  async retryJob(userId, projectId, jobId) {
    const project = this.projectService.getProject(userId, projectId);
    const job = this.designService.getJob(userId, jobId);
    if (job.designId !== project.designId) {
      throw new AppError(404, 'NOT_FOUND', 'Job não pertence a este projeto.');
    }
    return this.executeCommand(userId, projectId, {
      prompt: job.prompt,
      formatKey: job.formatKey,
      aesthetic: job.style
    });
  }
}
