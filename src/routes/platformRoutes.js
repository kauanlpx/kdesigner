import { requireUser } from '../middleware/auth.js';
import { createCategory, listCategories } from '../modules/prompting/promptDirector.js';
import { generateId } from '../utils/crypto.js';
import { readJsonBody, sendJson } from '../utils/http.js';

/**
 * Handles `/api/v1/*` unified multimedia platform routes.
 */
export async function handlePlatformRoutes(req, res, url, ctx) {
  const { db, authService, providerRegistry, projectService, assetService, directorAgent, usageService, rateLimiter } = ctx;
  const { pathname, searchParams } = url;

  if (!pathname.startsWith('/api/v1/')) {
    return false;
  }

  if (req.method === 'GET' && pathname === '/api/v1/providers') {
    requireUser(req, authService);
    const providers = await providerRegistry.listCapabilities();
    sendJson(res, 200, { providers });
    return true;
  }

  if (req.method === 'GET' && pathname === '/api/v1/categories') {
    requireUser(req, authService);
    sendJson(res, 200, { categories: listCategories(db) });
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/v1/categories') {
    requireUser(req, authService);
    const body = await readJsonBody(req);
    const category = createCategory(db, body);
    sendJson(res, 201, { category });
    return true;
  }

  // Usage & Monitoring
  if (req.method === 'GET' && pathname === '/api/v1/usage/summary') {
    const user = requireUser(req, authService);
    sendJson(res, 200, usageService.getUserSummary(user.id));
    return true;
  }

  if (req.method === 'GET' && pathname === '/api/v1/monitoring/metrics') {
    const user = requireUser(req, authService);
    sendJson(res, 200, usageService.getMonitoringMetrics(user.id));
    return true;
  }

  // Assets Library
  if (req.method === 'GET' && pathname === '/api/v1/assets') {
    const user = requireUser(req, authService);
    const assets = assetService.listAssets(user.id, {
      projectId: searchParams.get('projectId') || null,
      kind: searchParams.get('kind') || null
    });
    sendJson(res, 200, { assets });
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/v1/assets/upload') {
    const user = requireUser(req, authService);
    const body = await readJsonBody(req, 12 * 1024 * 1024);
    const asset = assetService.saveBase64Upload(user.id, {
      projectId: body.projectId || null,
      name: body.name || 'upload.png',
      kind: body.kind || 'upload',
      dataUrl: body.dataUrl,
      width: body.width || null,
      height: body.height || null
    });
    sendJson(res, 201, { asset });
    return true;
  }

  const assetSingleMatch = pathname.match(/^\/api\/v1\/assets\/([^/]+)$/);
  if (req.method === 'DELETE' && assetSingleMatch) {
    const user = requireUser(req, authService);
    const result = assetService.deleteAsset(user.id, decodeURIComponent(assetSingleMatch[1]));
    sendJson(res, 200, result);
    return true;
  }

  // Projects
  if (req.method === 'GET' && pathname === '/api/v1/projects') {
    const user = requireUser(req, authService);
    const projects = projectService.listProjects(user.id, {
      projectType: searchParams.get('type') || null
    });
    sendJson(res, 200, { projects });
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/v1/projects') {
    const user = requireUser(req, authService);
    const body = await readJsonBody(req);
    const project = projectService.createProject(user.id, {
      name: body.name,
      projectType: body.projectType,
      categoryKey: body.categoryKey,
      formatKey: body.formatKey
    });
    sendJson(res, 201, { project });
    return true;
  }

  const directorMatch = pathname.match(/^\/api\/v1\/projects\/([^/]+)\/director$/);
  if (req.method === 'POST' && directorMatch) {
    const user = requireUser(req, authService);
    if (rateLimiter) rateLimiter.check(`dir:${user.id}`, 30);
    const body = await readJsonBody(req);
    const result = await directorAgent.executeCommand(user.id, decodeURIComponent(directorMatch[1]), {
      prompt: body.prompt,
      categoryKey: body.categoryKey,
      formatKey: body.formatKey,
      aesthetic: body.aesthetic,
      providerId: body.providerId,
      sourceAssetId: body.sourceAssetId,
      maskAssetId: body.maskAssetId
    });
    sendJson(res, result.status === 'processing' ? 202 : 201, result);
    return true;
  }

  const retryMatch = pathname.match(/^\/api\/v1\/projects\/([^/]+)\/jobs\/([^/]+)\/retry$/);
  if (req.method === 'POST' && retryMatch) {
    const user = requireUser(req, authService);
    const result = await directorAgent.retryJob(
      user.id,
      decodeURIComponent(retryMatch[1]),
      decodeURIComponent(retryMatch[2])
    );
    sendJson(res, result.status === 'processing' ? 202 : 200, result);
    return true;
  }

  const timelineScriptMatch = pathname.match(/^\/api\/v1\/projects\/([^/]+)\/timeline\/script$/);
  if (req.method === 'POST' && timelineScriptMatch) {
    const user = requireUser(req, authService);
    const body = await readJsonBody(req);
    const timeline = projectService.generateVideoScript(user.id, decodeURIComponent(timelineScriptMatch[1]), {
      prompt: body.prompt,
      durationSec: body.durationSec,
      aspectRatio: body.aspectRatio,
      style: body.style
    });
    sendJson(res, 200, { timeline });
    return true;
  }

  const clipGenMatch = pathname.match(/^\/api\/v1\/projects\/([^/]+)\/timeline\/generate-clip$/);
  if (req.method === 'POST' && clipGenMatch) {
    const user = requireUser(req, authService);
    const projectId = decodeURIComponent(clipGenMatch[1]);
    projectService.getProject(user.id, projectId);
    const body = await readJsonBody(req);
    const provider = await providerRegistry.selectProvider('generate_video', body.providerId || 'auto');
    const out = await provider.execute({ prompt: body.prompt, aspectRatio: body.aspectRatio || '16:9' });
    sendJson(res, 202, { status: out.status, providerId: provider.id, operationName: out.operationName });
    return true;
  }

  const videoCreateAdMatch = pathname.match(/^\/api\/v1\/projects\/([^/]+)\/video\/create-ad$/);
  if (req.method === 'POST' && videoCreateAdMatch) {
    const user = requireUser(req, authService);
    const body = await readJsonBody(req);
    const result = await projectService.createAnimatedAd(
      user.id,
      decodeURIComponent(videoCreateAdMatch[1]),
      body,
      { providerRegistry, usageService }
    );
    sendJson(res, 201, result);
    return true;
  }

  const videoDirectorMatch = pathname.match(/^\/api\/v1\/projects\/([^/]+)\/video\/director$/);
  if (req.method === 'POST' && videoDirectorMatch) {
    const user = requireUser(req, authService);
    const body = await readJsonBody(req);
    const result = await projectService.refineAnimatedAdProject(
      user.id,
      decodeURIComponent(videoDirectorMatch[1]),
      body,
      { providerRegistry, usageService }
    );
    sendJson(res, 200, result);
    return true;
  }

  const videoNarrateSceneMatch = pathname.match(/^\/api\/v1\/projects\/([^/]+)\/video\/narrate-scene$/);
  if (req.method === 'POST' && videoNarrateSceneMatch) {
    const user = requireUser(req, authService);
    const body = await readJsonBody(req);
    const result = await projectService.narrateScene(
      user.id,
      decodeURIComponent(videoNarrateSceneMatch[1]),
      body,
      { providerRegistry, usageService }
    );
    sendJson(res, 200, result);
    return true;
  }

  const videoGenVisualsMatch = pathname.match(/^\/api\/v1\/projects\/([^/]+)\/video\/generate-visuals$/);
  if (req.method === 'POST' && videoGenVisualsMatch) {
    const user = requireUser(req, authService);
    const body = await readJsonBody(req);
    const result = await projectService.generateVideoSceneVisuals(
      user.id,
      decodeURIComponent(videoGenVisualsMatch[1]),
      body,
      { providerRegistry, usageService }
    );
    sendJson(res, 202, result);
    return true;
  }

  const videoSceneArtMatch = pathname.match(/^\/api\/v1\/projects\/([^/]+)\/video\/scene-art$/);
  if (req.method === 'POST' && videoSceneArtMatch) {
    const user = requireUser(req, authService);
    const projectId = decodeURIComponent(videoSceneArtMatch[1]);
    const body = await readJsonBody(req);
    const resArt = await directorAgent.executeCommand(user.id, projectId, {
      prompt: body.prompt || 'Fundo cinematográfico publicitário sem texto para cena de vídeo animado',
      formatKey: body.formatKey || 'banner_wide',
      aesthetic: body.aesthetic || 'cinematic',
      providerId: body.providerId || 'auto'
    });
    sendJson(res, resArt.status === 'processing' ? 202 : 201, resArt);
    return true;
  }

  const narrateMatch = pathname.match(/^\/api\/v1\/projects\/([^/]+)\/timeline\/narrate$/);
  if (req.method === 'POST' && narrateMatch) {
    const user = requireUser(req, authService);
    const projectId = decodeURIComponent(narrateMatch[1]);
    projectService.getProject(user.id, projectId);
    const body = await readJsonBody(req);
    const provider = await providerRegistry.selectProvider('generate_audio', body.providerId || 'auto');
    const out = await provider.execute({
      jobId: generateId(),
      text: body.text,
      voiceId: body.voiceId,
      engine: body.engine || 'neural'
    });
    sendJson(res, 201, { status: out.status, audioUrl: out.audioUrl, providerId: provider.id });
    return true;
  }

  const renderMatch = pathname.match(/^\/api\/v1\/projects\/([^/]+)\/timeline\/render$/);
  if (req.method === 'POST' && renderMatch) {
    const user = requireUser(req, authService);
    const projectId = decodeURIComponent(renderMatch[1]);
    const timeline = projectService.getTimeline(user.id, projectId);
    const provider = await providerRegistry.selectProvider('render_video', 'auto');
    const jobId = generateId();
    const started = Date.now();
    const out = await provider.execute({ jobId, projectId, timeline });
    const asset = assetService.registerGeneratedAsset(user.id, {
      projectId,
      name: `${timeline.script?.title || 'Vídeo'} (MP4)`,
      relFile: out.videoFile,
      mimeType: 'video/mp4',
      width: out.width,
      height: out.height,
      kind: 'video',
      metadata: { providerId: provider.id, jobId }
    });
    db.prepare("UPDATE video_timelines SET render_status = 'completed', output_url = ?, updated_at = datetime('now') WHERE project_id = ?").run(out.videoUrl, projectId);
    usageService.recordStart({
      userId: user.id,
      projectId,
      jobId,
      providerId: provider.id,
      capability: 'render_video',
      status: 'completed',
      estimatedCostUsd: 0,
      metadata: { sizeBytes: out.sizeBytes, durationMs: Date.now() - started }
    });
    sendJson(res, 201, { status: out.status, videoUrl: out.videoUrl, sizeBytes: out.sizeBytes, providerId: provider.id, asset });
    return true;
  }

  const timelineMatch = pathname.match(/^\/api\/v1\/projects\/([^/]+)\/timeline$/);
  if (timelineMatch) {
    const user = requireUser(req, authService);
    const projectId = decodeURIComponent(timelineMatch[1]);
    if (req.method === 'GET') {
      sendJson(res, 200, { timeline: projectService.getTimeline(user.id, projectId) });
      return true;
    }
    if (req.method === 'PUT') {
      const body = await readJsonBody(req);
      sendJson(res, 200, { timeline: projectService.saveTimeline(user.id, projectId, body) });
      return true;
    }
  }

  const projectSingleMatch = pathname.match(/^\/api\/v1\/projects\/([^/]+)$/);
  if (projectSingleMatch) {
    const user = requireUser(req, authService);
    const projectId = decodeURIComponent(projectSingleMatch[1]);
    if (req.method === 'GET') {
      sendJson(res, 200, { project: projectService.getProject(user.id, projectId) });
      return true;
    }
    if (req.method === 'PATCH') {
      const body = await readJsonBody(req, 4 * 1024 * 1024);
      sendJson(res, 200, { project: projectService.updateProject(user.id, projectId, body) });
      return true;
    }
    if (req.method === 'DELETE') {
      sendJson(res, 200, projectService.deleteProject(user.id, projectId));
      return true;
    }
  }

  return false;
}
