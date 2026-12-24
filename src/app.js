import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase } from './db/connection.js';
import { runMigrations } from './db/migrator.js';
import { RateLimiter } from './middleware/rateLimit.js';
import { applySecurityHeaders } from './middleware/security.js';
import { CreativeDirectorAgent } from './modules/agent/creativeDirectorAgent.js';
import { AssetService } from './modules/assets/assetService.js';
import { ProjectService } from './modules/projects/projectService.js';
import { AntigravityProvider } from './modules/providers/antigravityProvider.js';
import {
  ElevenLabsProvider,
  FfmpegMediaProvider,
  GoogleVeoProvider,
  RemoveBgProvider
} from './modules/providers/externalCapabilityProviders.js';
import { GoogleImagenProvider } from './modules/providers/googleImagenProvider.js';
import { NeuralVoiceProvider } from './modules/providers/neuralVoiceProvider.js';
import { OpenAiImageProvider } from './modules/providers/openaiImageProvider.js';
import { ProviderRegistry } from './modules/providers/providerRegistry.js';
import { UsageService } from './modules/usage/usageService.js';
import { handleAuthRoutes } from './routes/authRoutes.js';
import { handleBridgeRoutes } from './routes/bridgeRoutes.js';
import { handleDesignRoutes } from './routes/designRoutes.js';
import { handleHealthRoutes } from './routes/healthRoutes.js';
import { handlePlatformRoutes } from './routes/platformRoutes.js';
import { AntigravityAgentService } from './services/antigravityAgentService.js';
import { AntigravityBridgeService } from './services/antigravityBridge.js';
import { AuditService } from './services/auditService.js';
import { AuthService } from './services/authService.js';
import { DesignService } from './services/designService.js';
import { EventBus } from './services/eventBus.js';
import { AppError } from './utils/errors.js';
import { getClientIp, sendJson } from './utils/http.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_PUBLIC_DIR = path.resolve(__dirname, '../public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
  '.ico': 'image/x-icon'
};

/**
 * Safely serves static frontend assets from `publicDir`, blocking path traversal.
 * @param {import('node:http').ServerResponse} res
 * @param {string} pathname
 * @param {string} publicDir
 */
function serveStatic(res, pathname, publicDir) {
  const safeRelative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(safeRelative);
  } catch {
    return false;
  }

  // Explicitly block null bytes and backslashes
  if (decodedPath.includes('\0') || decodedPath.includes('\\')) {
    return false;
  }

  const rootResolved = path.resolve(publicDir);
  const candidate = path.resolve(rootResolved, decodedPath);

  if (candidate !== rootResolved && !candidate.startsWith(rootResolved + path.sep)) {
    return false;
  }

  if (!fs.existsSync(candidate) || fs.statSync(candidate).isDirectory()) {
    return false;
  }

  const ext = path.extname(candidate).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const content = fs.readFileSync(candidate);

  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': content.length,
    'Cache-Control': decodedPath.startsWith('generated/')
      ? 'no-store'
      : ext === '.html'
        ? 'no-cache'
        : 'public, max-age=300'
  });
  res.end(content);
  return true;
}

/**
 * Constructs the full KDesigner HTTP server + database + services container.
 * @param {object} config
 */
export function createApp(config) {
  const db = openDatabase(config.dbPath);
  runMigrations(db);

  const publicDir = config.publicDir || DEFAULT_PUBLIC_DIR;
  const generatedDir = path.join(publicDir, 'generated');

  const eventBus = new EventBus();
  const auditService = new AuditService(db);
  const authService = new AuthService(db, auditService);
  const bridgeService = new AntigravityBridgeService(db, eventBus, auditService, config);
  const antigravityAgent = new AntigravityAgentService(config, generatedDir);
  const designService = new DesignService(db, bridgeService, eventBus, auditService, config, antigravityAgent);
  const usageService = new UsageService(db, config);
  const assetService = new AssetService(db, generatedDir);
  const providerRegistry = new ProviderRegistry([
    new RemoveBgProvider(config, generatedDir),
    new AntigravityProvider(antigravityAgent),
    new GoogleImagenProvider(config, generatedDir),
    new OpenAiImageProvider(config, generatedDir),
    new GoogleVeoProvider(config),
    new NeuralVoiceProvider(config, generatedDir),
    new ElevenLabsProvider(config, generatedDir),
    new FfmpegMediaProvider(config, generatedDir)
  ]);
  const projectService = new ProjectService(db, designService, assetService, usageService);
  const directorAgent = new CreativeDirectorAgent({
    db,
    projectService,
    assetService,
    providerRegistry,
    usageService,
    designService,
    eventBus,
    auditService
  });
  const rateLimiter = new RateLimiter({
    windowMs: config.rateLimitWindowMs,
    maxRequests: config.rateLimitMaxRequests
  });

  const server = http.createServer(async (req, res) => {
    try {
      applySecurityHeaders(req, res, config);

      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }

      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const ip = getClientIp(req);

      if (url.pathname.startsWith('/api/')) {
        rateLimiter.check(`api:${ip}`);

        const handled =
          handleHealthRoutes(req, res, url, { db }) ||
          (await handleAuthRoutes(req, res, url, { authService, rateLimiter, config })) ||
          (await handlePlatformRoutes(req, res, url, {
            db,
            authService,
            providerRegistry,
            projectService,
            assetService,
            directorAgent,
            usageService,
            rateLimiter
          })) ||
          (await handleBridgeRoutes(req, res, url, { authService, bridgeService, antigravityAgent, config })) ||
          (await handleDesignRoutes(req, res, url, { authService, designService, eventBus, rateLimiter }));

        if (!handled) {
          sendJson(res, 404, { error: 'NOT_FOUND', message: 'Endpoint da API não encontrado.' });
        }
        return;
      }

      if (req.method === 'GET' || req.method === 'HEAD') {
        if (serveStatic(res, url.pathname, publicDir)) {
          return;
        }
      }

      sendJson(res, 404, { error: 'NOT_FOUND', message: 'Recurso não encontrado.' });
    } catch (err) {
      if (res.headersSent) {
        if (!res.writableEnded) res.end();
        return;
      }

      if (err instanceof AppError) {
        sendJson(res, err.statusCode, {
          error: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {})
        });
        return;
      }

      console.error('[KDesigner] Unhandled server error:', err);
      sendJson(res, 500, {
        error: 'INTERNAL_ERROR',
        message: 'Erro interno no servidor KDesigner.'
      });
    }
  });

  return {
    server,
    db,
    services: {
      authService,
      bridgeService,
      designService,
      auditService,
      antigravityAgent,
      providerRegistry,
      projectService,
      assetService,
      directorAgent,
      usageService,
      eventBus
    },
    close() {
      designService.dispose();
      return new Promise((resolve) => {
        server.close(() => {
          db.close();
          resolve();
        });
      });
    }
  };
}
