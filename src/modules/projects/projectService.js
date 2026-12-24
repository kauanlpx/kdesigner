import { generateId } from '../../utils/crypto.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../utils/errors.js';
import { FORMAT_SPECS } from '../../services/sceneValidator.js';
import { buildVideoScript } from '../prompting/promptDirector.js';
import { generateAnimatedAd, refineAnimatedAd } from '../video/motionAdDirector.js';

const ALLOWED_TYPES = new Set(['design', 'image', 'video', 'brand']);

/**
 * Manages unified multimedia projects, conversational memory (`project_messages`),
 * and multi-track video timelines (`video_timelines`).
 */
export class ProjectService {
  /**
   * @param {import('node:sqlite').DatabaseSync} db
   * @param {import('../../services/designService.js').DesignService} designService
   * @param {import('../assets/assetService.js').AssetService} assetService
   * @param {import('../usage/usageService.js').UsageService} usageService
   */
  constructor(db, designService, assetService, usageService) {
    this.db = db;
    this.designService = designService;
    this.assetService = assetService;
    this.usageService = usageService;
  }

  createProject(userId, { name, projectType = 'design', categoryKey = 'commercial_art', formatKey = 'card_square' }) {
    const cleanName = String(name || '').trim() || 'Novo Projeto';
    const type = ALLOWED_TYPES.has(projectType) ? projectType : 'design';
    const format = FORMAT_SPECS[formatKey] || FORMAT_SPECS.card_square;
    const projectId = generateId();
    let designId = null;

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      if (type !== 'video') {
        designId = generateId();
        this.db
          .prepare(`
            INSERT INTO designs (id, user_id, title, prompt, format_key, width, height, category, style, status)
            VALUES (?, ?, ?, '', ?, ?, ?, ?, 'commercial', 'draft')
          `)
          .run(designId, userId, cleanName.slice(0, 100), format.key, format.width, format.height, categoryKey);
      }

      this.db
        .prepare(`
          INSERT INTO projects (id, user_id, name, project_type, category_key, format_key, width, height, design_id, status)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
        `)
        .run(projectId, userId, cleanName.slice(0, 100), type, categoryKey, format.key, format.width, format.height, designId);

      if (type === 'video') {
        const aspectRatio = format.width > format.height ? '16:9' : format.height > format.width * 1.3 ? '9:16' : '1:1';
        this.db
          .prepare(`
            INSERT INTO video_timelines (id, project_id, user_id, fps, duration_sec, aspect_ratio, script_json, tracks_json)
            VALUES (?, ?, ?, 30, 15, ?, '{}', '[]')
          `)
          .run(generateId(), projectId, userId, aspectRatio);
      }

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    return this.getProject(userId, projectId);
  }

  listProjects(userId, { projectType = null } = {}) {
    const query = projectType && ALLOWED_TYPES.has(projectType)
      ? `
        SELECT p.id, p.name, p.project_type AS projectType, p.category_key AS categoryKey,
               p.format_key AS formatKey, p.width, p.height, p.design_id AS designId,
               p.cover_url AS coverUrl, p.status, p.created_at AS createdAt, p.updated_at AS updatedAt
        FROM projects p
        WHERE p.user_id = ? AND p.project_type = ?
        ORDER BY p.updated_at DESC
        LIMIT 60
      `
      : `
        SELECT p.id, p.name, p.project_type AS projectType, p.category_key AS categoryKey,
               p.format_key AS formatKey, p.width, p.height, p.design_id AS designId,
               p.cover_url AS coverUrl, p.status, p.created_at AS createdAt, p.updated_at AS updatedAt
        FROM projects p
        WHERE p.user_id = ?
        ORDER BY p.updated_at DESC
        LIMIT 60
      `;
    return projectType && ALLOWED_TYPES.has(projectType)
      ? this.db.prepare(query).all(userId, projectType)
      : this.db.prepare(query).all(userId);
  }

  _requireProjectRow(userId, projectId) {
    const row = this.db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId);
    if (!row) throw new NotFoundError('Projeto não encontrado.');
    if (row.user_id !== userId) throw new ForbiddenError('Você não tem permissão para acessar este projeto.');
    return row;
  }

  /**
   * Syncs any completed async Antigravity artifact linked to this project's design
   * OR any video scene visual job so covers, timelines, assets, and ledger stay fresh.
   */
  syncProjectState(userId, projectId) {
    const row = this._requireProjectRow(userId, projectId);
    if (row.project_type === 'video') {
      return this.syncVideoProjectScenes(userId, projectId);
    }
    if (!row.design_id) return false;

    const synced = this.designService.syncPendingAntigravityJob(userId, row.design_id);
    const design = this.designService.getDesign(userId, row.design_id);

    if (!synced && !(row.status === 'generating' && design.status === 'ready')) {
      return false;
    }

    const imgLayer = design.scene?.layers?.find((l) => l.type === 'image' && typeof l.src === 'string');
    const coverUrl = imgLayer ? imgLayer.src : row.cover_url;

    this.db
      .prepare("UPDATE projects SET status = 'ready', cover_url = ?, updated_at = datetime('now') WHERE id = ?")
      .run(coverUrl, projectId);

    if (imgLayer && imgLayer.src.startsWith('./generated/')) {
      const relFile = imgLayer.src.replace(/^\.\/generated\//, '').split('?')[0];
      const existingAsset = this.db
        .prepare('SELECT id FROM assets WHERE user_id = ? AND storage_rel_path = ?')
        .get(userId, relFile);
      if (!existingAsset) {
        this.assetService.registerGeneratedAsset(userId, {
          projectId,
          name: design.title || row.name,
          relFile,
          width: design.width,
          height: design.height,
          kind: 'generated_image',
          metadata: { designId: design.id, versionNumber: design.versionNumber }
        });
      }
    }

    if (design.latestJob?.id) {
      this.usageService.markByJobId(design.latestJob.id, { status: 'completed' });
    }
    return true;
  }

  getProject(userId, projectId) {
    this.syncProjectState(userId, projectId);
    const row = this._requireProjectRow(userId, projectId);
    const design = row.design_id ? this.designService.getDesign(userId, row.design_id) : null;
    const messages = this.listMessages(userId, projectId);
    const assets = this.assetService.listAssets(userId, { projectId });
    const timeline = row.project_type === 'video' ? this.getTimeline(userId, projectId) : null;
    const versions = row.design_id ? this.designService.listVersions(userId, row.design_id) : [];

    return {
      id: row.id,
      name: row.name,
      projectType: row.project_type,
      categoryKey: row.category_key,
      formatKey: row.format_key,
      width: row.width,
      height: row.height,
      designId: row.design_id,
      coverUrl: row.cover_url,
      settings: JSON.parse(row.settings_json || '{}'),
      status: design?.status === 'generating' ? 'generating' : row.status,
      design,
      versions,
      messages,
      assets,
      timeline,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  updateProject(userId, projectId, payload) {
    const row = this._requireProjectRow(userId, projectId);
    const name = typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim().slice(0, 100) : row.name;
    const settingsJson = payload.settings && typeof payload.settings === 'object'
      ? JSON.stringify(payload.settings)
      : row.settings_json;

    this.db
      .prepare("UPDATE projects SET name = ?, settings_json = ?, updated_at = datetime('now') WHERE id = ?")
      .run(name, settingsJson, projectId);

    if (row.design_id && (payload.name || payload.scene)) {
      this.designService.updateDesign(userId, row.design_id, {
        title: name,
        scene: payload.scene
      });
    }

    return this.getProject(userId, projectId);
  }

  deleteProject(userId, projectId) {
    const row = this._requireProjectRow(userId, projectId);
    this.db.prepare('DELETE FROM projects WHERE id = ?').run(projectId);
    if (row.design_id) {
      this.db.prepare('DELETE FROM designs WHERE id = ?').run(row.design_id);
    }
    return { deleted: true, id: projectId };
  }

  addMessage(userId, projectId, { role, content, strategy = null, jobId = null }) {
    this._requireProjectRow(userId, projectId);
    const id = generateId();
    this.db
      .prepare(`
        INSERT INTO project_messages (id, project_id, user_id, role, content, strategy_json, job_id)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(id, projectId, userId, role, String(content).slice(0, 4000), strategy ? JSON.stringify(strategy) : null, jobId);
    return { id, projectId, role, content, strategy, jobId, createdAt: new Date().toISOString() };
  }

  listMessages(userId, projectId) {
    this._requireProjectRow(userId, projectId);
    return this.db
      .prepare(`
        SELECT id, project_id AS projectId, role, content, strategy_json AS strategyJson,
               job_id AS jobId, created_at AS createdAt
        FROM project_messages
        WHERE project_id = ?
        ORDER BY created_at ASC
        LIMIT 100
      `)
      .all(projectId)
      .map((r) => ({ ...r, strategy: r.strategyJson ? JSON.parse(r.strategyJson) : null }));
  }

  /**
   * Polls pending Antigravity scene visual jobs for a video project and persists delivered frames.
   */
  syncVideoProjectScenes(userId, projectId) {
    if (!this.designService?.antigravityAgent) return false;
    const row = this._requireProjectRow(userId, projectId);
    if (row.project_type !== 'video') return false;
    const tlRow = this.db.prepare('SELECT * FROM video_timelines WHERE project_id = ?').get(projectId);
    if (!tlRow) return false;

    const script = JSON.parse(tlRow.script_json || '{}');
    const scenes = Array.isArray(script.scenes) ? script.scenes : [];
    const tracks = JSON.parse(tlRow.tracks_json || '[]');
    let changed = false;

    for (const scene of scenes) {
      if (scene.visualStatus !== 'generating' || !scene.visualJobId) continue;
      const delivered = this.designService.antigravityAgent.readDeliveredArtifact(scene.visualJobId);
      if (!delivered) continue;

      scene.backgroundImageUrl = delivered.imageUrl;
      scene.visualStatus = 'ready';
      changed = true;

      const vTrack = tracks.find((t) => t.type === 'video');
      if (vTrack && Array.isArray(vTrack.clips)) {
        const clip = vTrack.clips.find((c) => c.sceneId === scene.id);
        if (clip) {
          clip.sourceUrl = delivered.imageUrl;
          clip.visualStatus = 'ready';
          clip.status = 'ready';
        }
      }

      if (delivered.imageUrl.startsWith('./generated/')) {
        const relFile = delivered.imageUrl.replace(/^\.\/generated\//, '').split('?')[0];
        const existingAsset = this.db
          .prepare('SELECT id FROM assets WHERE user_id = ? AND storage_rel_path = ?')
          .get(userId, relFile);
        if (!existingAsset) {
          this.assetService.registerGeneratedAsset(userId, {
            projectId,
            name: `Cena ${scene.index} — ${script.brandName || row.name}`,
            relFile,
            width: delivered.width,
            height: delivered.height,
            kind: 'generated_image',
            metadata: { sceneId: scene.id, jobId: scene.visualJobId }
          });
        }
      }

      this.usageService.markByJobId(scene.visualJobId, { status: 'completed' });
      if (!row.cover_url || scene.index === 1) {
        this.db.prepare("UPDATE projects SET cover_url = ?, updated_at = datetime('now') WHERE id = ?").run(delivered.imageUrl, projectId);
        row.cover_url = delivered.imageUrl;
      }
    }

    if (changed) {
      const anyGenerating = scenes.some((s) => s.visualStatus === 'generating');
      this.db
        .prepare("UPDATE video_timelines SET script_json = ?, tracks_json = ?, updated_at = datetime('now') WHERE project_id = ?")
        .run(JSON.stringify(script), JSON.stringify(tracks), projectId);
      this.db
        .prepare("UPDATE projects SET status = ?, updated_at = datetime('now') WHERE id = ?")
        .run(anyGenerating ? 'generating' : 'ready', projectId);
    }
    return changed;
  }

  getTimeline(userId, projectId) {
    this._requireProjectRow(userId, projectId);
    this.syncVideoProjectScenes(userId, projectId);
    let row = this.db.prepare('SELECT * FROM video_timelines WHERE project_id = ?').get(projectId);
    if (!row) {
      const id = generateId();
      this.db
        .prepare("INSERT INTO video_timelines (id, project_id, user_id, fps, duration_sec, aspect_ratio, script_json, tracks_json) VALUES (?, ?, ?, 30, 15, '16:9', '{}', '[]')")
        .run(id, projectId, userId);
      row = this.db.prepare('SELECT * FROM video_timelines WHERE project_id = ?').get(projectId);
    }
    return {
      id: row.id,
      projectId: row.project_id,
      fps: row.fps,
      durationSec: row.duration_sec,
      aspectRatio: row.aspect_ratio,
      script: JSON.parse(row.script_json || '{}'),
      tracks: JSON.parse(row.tracks_json || '[]'),
      renderStatus: row.render_status,
      outputUrl: row.output_url,
      updatedAt: row.updated_at
    };
  }

  saveTimeline(userId, projectId, payload) {
    this._requireProjectRow(userId, projectId);
    const current = this.getTimeline(userId, projectId);
    const durationSec = Number.isFinite(Number(payload.durationSec)) ? Math.min(600, Math.max(1, Number(payload.durationSec))) : current.durationSec;
    const fps = Number.isFinite(Number(payload.fps)) ? Math.min(60, Math.max(12, Math.round(Number(payload.fps)))) : current.fps;
    const aspectRatio = ['16:9', '9:16', '1:1', '4:5'].includes(payload.aspectRatio) ? payload.aspectRatio : current.aspectRatio;
    const script = payload.script && typeof payload.script === 'object' ? payload.script : current.script;
    const tracks = Array.isArray(payload.tracks) ? payload.tracks : current.tracks;

    this.db
      .prepare(`
        UPDATE video_timelines
        SET fps = ?, duration_sec = ?, aspect_ratio = ?, script_json = ?, tracks_json = ?, updated_at = datetime('now')
        WHERE project_id = ?
      `)
      .run(fps, durationSec, aspectRatio, JSON.stringify(script), JSON.stringify(tracks), projectId);

    this.db.prepare("UPDATE projects SET updated_at = datetime('now') WHERE id = ?").run(projectId);
    return this.getTimeline(userId, projectId);
  }

  generateVideoScript(userId, projectId, { prompt, durationSec = 15, aspectRatio = '16:9', style = 'commercial' }) {
    this._requireProjectRow(userId, projectId);
    if (!prompt || String(prompt).trim().length < 5) {
      throw new BadRequestError('Descreva o briefing do vídeo com pelo menos 5 caracteres.');
    }
    const generated = buildVideoScript({ prompt, durationSec, aspectRatio, style });
    const timeline = this.saveTimeline(userId, projectId, {
      durationSec: generated.script.durationSec,
      aspectRatio,
      script: generated.script,
      tracks: generated.tracks
    });
    this.addMessage(userId, projectId, {
      role: 'user',
      content: prompt
    });
    this.addMessage(userId, projectId, {
      role: 'director',
      content: `Roteiro publicitário estruturado em ${generated.script.scenes.length} cenas (${generated.script.durationSec}s) e carregado na timeline.`,
      strategy: { intent: 'generate_video', sceneCount: generated.script.scenes.length }
    });
    return timeline;
  }

  /**
   * Generates real MP3 narration audio for a single scene using the active voice provider.
   * @private
   */
  async _synthesizeSceneAudio(userId, projectId, scene, { voiceId, voiceEngine, providerRegistry, usageService }) {
    const provider = voiceEngine === 'elevenlabs'
      ? await providerRegistry.selectProvider('generate_audio', 'elevenlabs')
      : await providerRegistry.selectProvider('generate_audio', 'auto');
    const started = Date.now();
    const jobId = generateId();
    const out = await provider.execute({
      jobId,
      text: scene.narration,
      voiceId,
      engine: voiceEngine
    });
    this.assetService.registerGeneratedAsset(userId, {
      projectId,
      name: `Narração — ${scene.title}`,
      relFile: out.audioFile,
      mimeType: 'audio/mpeg',
      kind: 'audio',
      metadata: { sceneId: scene.id, voiceId: out.voiceId || voiceId, engine: out.engine || voiceEngine, providerId: provider.id }
    });
    usageService.recordStart({
      userId,
      projectId,
      jobId,
      providerId: provider.id,
      capability: 'generate_audio',
      status: 'completed',
      estimatedCostUsd: provider.estimatedCostUsd || 0,
      metadata: { sceneId: scene.id, durationMs: Date.now() - started }
    });
    return out.audioUrl;
  }

  /**
   * Dispatches real AI cinematography generation (NO TEXT) for one video scene.
   * @private
   */
  async _dispatchSceneVisual(userId, projectId, scene, { aspectRatio, style, providerRegistry, usageService }) {
    const formatKey = aspectRatio === '9:16'
      ? 'story_vertical'
      : aspectRatio === '1:1'
        ? 'card_square'
        : aspectRatio === '4:5'
          ? 'post_portrait'
          : 'banner_wide';
    const provider = await providerRegistry.selectProvider('generate_image', 'auto');
    const jobId = generateId();
    const prompt = scene.visualPrompt || `Cinematic commercial photography for scene ${scene.index}: ${scene.headline || scene.title}. NO TEXT, NO LOGOS.`;

    usageService.recordStart({
      userId,
      projectId,
      jobId,
      providerId: provider.id,
      capability: 'generate_image',
      status: 'processing',
      estimatedCostUsd: provider.estimatedCostUsd || 0,
      metadata: { sceneId: scene.id, videoScene: true }
    });

    try {
      const result = await provider.execute({
        jobId,
        prompt,
        brief: { professionalPrompt: prompt, noText: true },
        formatKey,
        style: style || 'commercial'
      });

      scene.visualJobId = jobId;
      if (result.status === 'completed' && result.imageUrl) {
        scene.backgroundImageUrl = result.imageUrl;
        scene.visualStatus = 'ready';
        if (result.imageFile) {
          this.assetService.registerGeneratedAsset(userId, {
            projectId,
            name: `Cena ${scene.index} — ${scene.title}`,
            relFile: result.imageFile,
            kind: 'generated_image',
            metadata: { sceneId: scene.id, jobId, providerId: provider.id }
          });
        }
        usageService.markByJobId(jobId, { status: 'completed' });
        return { status: 'completed', jobId, providerId: provider.id };
      }

      scene.visualStatus = 'generating';
      return { status: 'processing', jobId, providerId: provider.id };
    } catch (err) {
      scene.visualStatus = 'failed';
      usageService.markByJobId(jobId, { status: 'failed' });
      throw err;
    }
  }

  /**
   * Generates real AI cinematography frames for all scenes or one specific scene in a video project.
   */
  async generateVideoSceneVisuals(userId, projectId, { sceneId = null, promptOverride = null } = {}, { providerRegistry, usageService }) {
    this._requireProjectRow(userId, projectId);
    const timeline = this.getTimeline(userId, projectId);
    const scenes = timeline.script?.scenes || [];
    if (!scenes.length) {
      throw new BadRequestError('Crie um anúncio ou roteiro na timeline antes de gerar as cenas.');
    }

    const targets = sceneId ? scenes.filter((s) => s.id === sceneId) : scenes;
    if (!targets.length) {
      throw new NotFoundError('Cena não encontrada na timeline.');
    }

    let visualJobsDispatched = 0;
    let visualWarning = null;
    for (const scene of targets) {
      if (promptOverride && typeof promptOverride === 'string' && promptOverride.trim()) {
        scene.visualPrompt = `${promptOverride.trim()}\nSTRICT RULE: NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS.`;
      }
      try {
        await this._dispatchSceneVisual(userId, projectId, scene, {
          aspectRatio: timeline.aspectRatio || '16:9',
          style: timeline.script?.style || 'commercial',
          providerRegistry,
          usageService
        });
        visualJobsDispatched += 1;
      } catch (err) {
        visualWarning = err.message;
        break;
      }
    }

    const videoTrack = (timeline.tracks || []).find((t) => t.type === 'video');
    if (videoTrack && Array.isArray(videoTrack.clips)) {
      for (const clip of videoTrack.clips) {
        const match = scenes.find((s) => s.id === clip.sceneId);
        if (match) {
          clip.sourceUrl = match.backgroundImageUrl || clip.sourceUrl;
          clip.visualStatus = match.visualStatus;
          clip.status = match.visualStatus === 'generating' ? 'generating' : 'ready';
        }
      }
    }

    const anyGenerating = scenes.some((s) => s.visualStatus === 'generating');
    const saved = this.saveTimeline(userId, projectId, {
      durationSec: timeline.durationSec,
      aspectRatio: timeline.aspectRatio,
      script: timeline.script,
      tracks: timeline.tracks
    });
    this.db
      .prepare("UPDATE projects SET status = ?, updated_at = datetime('now') WHERE id = ?")
      .run(anyGenerating ? 'generating' : 'ready', projectId);

    if (visualJobsDispatched > 0) {
      this.addMessage(userId, projectId, {
        role: 'director',
        content: sceneId
          ? `Nova cena cinematográfica fotorrealista despachada para a IA.`
          : `${visualJobsDispatched} cenas cinematográficas reais despachadas para produção pela IA.`,
        strategy: { intent: 'generate_video_visuals', visualJobsDispatched }
      });
    }

    return { project: this.getProject(userId, projectId), timeline: saved, visualJobsDispatched, visualWarning };
  }

  /**
   * Creates a full 2D animated advertising video with real PT-BR neural voice narrations
   * and optional real AI cinematography generated per scene.
   */
  async createAnimatedAd(userId, projectId, payload, { providerRegistry, usageService }) {
    this._requireProjectRow(userId, projectId);
    const prompt = String(payload.prompt || '').trim();
    if (prompt.length < 3) {
      throw new BadRequestError('Descreva o anúncio que deseja criar (mínimo 3 caracteres).');
    }

    const generateVisuals = payload.generateVisuals !== false;
    const generated = generateAnimatedAd({
      prompt,
      durationSec: payload.durationSec || 15,
      aspectRatio: payload.aspectRatio || '16:9',
      style: payload.style || 'commercial',
      voiceId: payload.voiceId || 'pt-BR-ThalitaMultilingualNeural',
      voiceEngine: payload.voiceEngine || 'neural',
      brandName: payload.brandName || ''
    });

    const { script, tracks } = generated;
    let voiceWarning = null;
    let narratedCount = 0;

    for (const scene of script.scenes) {
      try {
        const audioUrl = await this._synthesizeSceneAudio(userId, projectId, scene, {
          voiceId: script.voiceId,
          voiceEngine: script.voiceEngine,
          providerRegistry,
          usageService
        });
        scene.audioUrl = audioUrl;
        narratedCount += 1;
      } catch (err) {
        voiceWarning = err.message;
        break;
      }
    }

    let visualJobsDispatched = 0;
    let visualWarning = null;
    if (generateVisuals) {
      for (const scene of script.scenes) {
        try {
          await this._dispatchSceneVisual(userId, projectId, scene, {
            aspectRatio: script.aspectRatio,
            style: script.style,
            providerRegistry,
            usageService
          });
          visualJobsDispatched += 1;
        } catch (err) {
          visualWarning = err.message;
          break;
        }
      }
    }

    const audioTrack = tracks.find((t) => t.type === 'audio');
    if (audioTrack) {
      for (const clip of audioTrack.clips) {
        const matching = script.scenes.find((s) => s.id === clip.sceneId);
        if (matching && matching.audioUrl) {
          clip.sourceUrl = matching.audioUrl;
          clip.status = 'ready';
        }
      }
    }
    const videoTrack = tracks.find((t) => t.type === 'video');
    if (videoTrack) {
      for (const clip of videoTrack.clips) {
        const matching = script.scenes.find((s) => s.id === clip.sceneId);
        if (matching) {
          clip.sourceUrl = matching.backgroundImageUrl || null;
          clip.visualStatus = matching.visualStatus || 'idle';
          clip.status = matching.visualStatus === 'generating' ? 'generating' : 'ready';
        }
      }
    }

    const timeline = this.saveTimeline(userId, projectId, {
      durationSec: script.durationSec,
      aspectRatio: script.aspectRatio,
      script,
      tracks
    });

    const anyGenerating = script.scenes.some((s) => s.visualStatus === 'generating');
    this.db
      .prepare("UPDATE projects SET name = ?, status = ?, updated_at = datetime('now') WHERE id = ?")
      .run(script.title.slice(0, 100), anyGenerating ? 'generating' : 'ready', projectId);

    this.addMessage(userId, projectId, { role: 'user', content: prompt });
    this.addMessage(userId, projectId, {
      role: 'director',
      content: voiceWarning
        ? `Anúncio criado (${script.scenes.length} cenas, ${script.durationSec}s). Voz pendente: ${voiceWarning}`
        : visualJobsDispatched > 0
          ? `Anúncio criado com ${narratedCount} narrações PT-BR reais e ${visualJobsDispatched} cenas cinematográficas fotorrealistas em produção pela IA!`
          : `Anúncio animado criado com ${script.scenes.length} cenas (${script.durationSec}s) e ${narratedCount} narrações reais em PT-BR!${visualWarning ? ` (Cenas IA: ${visualWarning})` : ''}`,
      strategy: { intent: 'create_animated_ad', sceneCount: script.scenes.length, narratedCount, visualJobsDispatched }
    });

    return { project: this.getProject(userId, projectId), timeline, narratedCount, visualJobsDispatched, voiceWarning, visualWarning };
  }

  /**
   * Refines an existing 2D animated ad via natural language and regenerates voice
   * only for modified scenes (or all scenes if voice changed).
   */
  async refineAnimatedAdProject(userId, projectId, payload, { providerRegistry, usageService }) {
    this._requireProjectRow(userId, projectId);
    const instruction = String(payload.instruction || payload.prompt || '').trim();
    if (instruction.length < 2) {
      throw new BadRequestError('Descreva o que deseja alterar ou melhorar no anúncio.');
    }

    const currentTimeline = this.getTimeline(userId, projectId);
    if (!currentTimeline.script?.scenes?.length) {
      return this.createAnimatedAd(userId, projectId, { prompt: instruction, ...payload }, { providerRegistry, usageService });
    }

    const refined = refineAnimatedAd({ currentTimeline, instruction });
    if (payload.voiceId) {
      refined.script.voiceId = payload.voiceId;
      refined.voiceChanged = true;
      refined.changedSceneIds = refined.script.scenes.map((s) => s.id);
    }
    if (payload.voiceEngine) {
      refined.script.voiceEngine = payload.voiceEngine;
      refined.voiceChanged = true;
      refined.changedSceneIds = refined.script.scenes.map((s) => s.id);
    }

    let regeneratedAudioCount = 0;
    let voiceWarning = null;
    const toRegen = new Set(refined.changedSceneIds);
    for (const scene of refined.script.scenes) {
      if (!toRegen.has(scene.id)) continue;
      try {
        scene.audioUrl = await this._synthesizeSceneAudio(userId, projectId, scene, {
          voiceId: refined.script.voiceId,
          voiceEngine: refined.script.voiceEngine,
          providerRegistry,
          usageService
        });
        regeneratedAudioCount += 1;
      } catch (err) {
        voiceWarning = err.message;
        break;
      }
    }

    let visualJobsDispatched = 0;
    const toVisual = new Set(refined.changedVisualSceneIds || []);
    if (toVisual.size > 0 && payload.generateVisuals !== false) {
      for (const scene of refined.script.scenes) {
        if (!toVisual.has(scene.id)) continue;
        try {
          await this._dispatchSceneVisual(userId, projectId, scene, {
            aspectRatio: refined.script.aspectRatio || '16:9',
            style: refined.script.style || 'commercial',
            providerRegistry,
            usageService
          });
          visualJobsDispatched += 1;
        } catch { /* keep scene editable even if image provider is offline */ }
      }
    }

    const audioTrack = refined.tracks.find((t) => t.type === 'audio');
    if (audioTrack) {
      for (const clip of audioTrack.clips) {
        const matching = refined.script.scenes.find((s) => s.id === clip.sceneId);
        if (matching && matching.audioUrl) {
          clip.sourceUrl = matching.audioUrl;
          clip.status = 'ready';
        }
      }
    }

    const videoTrack = refined.tracks.find((t) => t.type === 'video');
    if (videoTrack) {
      for (const clip of videoTrack.clips) {
        const matching = refined.script.scenes.find((s) => s.id === clip.sceneId);
        if (matching) {
          clip.sourceUrl = matching.backgroundImageUrl || clip.sourceUrl;
          clip.visualStatus = matching.visualStatus || clip.visualStatus;
          clip.status = matching.visualStatus === 'generating' ? 'generating' : 'ready';
        }
      }
    }

    const timeline = this.saveTimeline(userId, projectId, {
      durationSec: refined.script.durationSec,
      aspectRatio: refined.script.aspectRatio,
      script: refined.script,
      tracks: refined.tracks
    });

    this.addMessage(userId, projectId, { role: 'user', content: instruction });
    this.addMessage(userId, projectId, {
      role: 'director',
      content: `${refined.summary}${regeneratedAudioCount > 0 ? ` (${regeneratedAudioCount} áudio(s) regravados).` : ''}${visualJobsDispatched > 0 ? ` (${visualJobsDispatched} cena(s) IA em produção).` : ''}${voiceWarning ? ` Aviso de voz: ${voiceWarning}` : ''}`,
      strategy: { intent: 'refine_animated_ad', changedSceneIds: refined.changedSceneIds, regeneratedAudioCount, visualJobsDispatched }
    });

    return {
      project: this.getProject(userId, projectId),
      timeline,
      summary: refined.summary,
      changedSceneIds: refined.changedSceneIds,
      regeneratedAudioCount,
      visualJobsDispatched,
      voiceWarning
    };
  }

  /**
   * Re-records real MP3 narration for one specific scene in the video timeline.
   */
  async narrateScene(userId, projectId, { sceneId, text, voiceId, voiceEngine }, { providerRegistry, usageService }) {
    const timeline = this.getTimeline(userId, projectId);
    const scenes = timeline.script?.scenes || [];
    const scene = scenes.find((s) => s.id === sceneId);
    if (!scene) {
      throw new NotFoundError('Cena não encontrada na timeline.');
    }
    if (typeof text === 'string' && text.trim()) {
      scene.narration = text.trim();
    }
    const useVoice = voiceId || timeline.script.voiceId || 'pt-BR-ThalitaMultilingualNeural';
    const useEngine = voiceEngine || timeline.script.voiceEngine || 'neural';
    const audioUrl = await this._synthesizeSceneAudio(userId, projectId, scene, {
      voiceId: useVoice,
      voiceEngine: useEngine,
      providerRegistry,
      usageService
    });
    scene.audioUrl = audioUrl;

    const audioTrack = (timeline.tracks || []).find((t) => t.type === 'audio');
    if (audioTrack) {
      const clip = (audioTrack.clips || []).find((c) => c.sceneId === sceneId);
      if (clip) {
        clip.sourceUrl = audioUrl;
        clip.status = 'ready';
      }
    }
    const capTrack = (timeline.tracks || []).find((t) => t.type === 'captions');
    if (capTrack) {
      const cap = (capTrack.clips || []).find((c) => c.sceneId === sceneId);
      if (cap) cap.text = scene.narration;
    }

    const updated = this.saveTimeline(userId, projectId, {
      script: timeline.script,
      tracks: timeline.tracks
    });
    return { timeline: updated, audioUrl, sceneId };
  }
}
