import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

/**
 * Loads key=value pairs from a local .env file into process.env if not already set.
 * @param {string} envPath
 */
export function loadDotEnv(envPath = path.resolve('.env')) {
  if (!fs.existsSync(envPath)) {
    return;
  }
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

/**
 * Builds runtime configuration from environment variables with safe defaults.
 * @param {Record<string, string | undefined>} [overrides]
 */
export function loadConfig(overrides = {}) {
  loadDotEnv();
  const env = { ...process.env, ...overrides };

  const port = Number.parseInt(env.PORT || '3010', 10);
  const rateLimitWindowMs = Number.parseInt(env.RATE_LIMIT_WINDOW_MS || '60000', 10);
  const rateLimitMaxRequests = Number.parseInt(env.RATE_LIMIT_MAX_REQUESTS || '120', 10);

  let sessionSecret = env.SESSION_SECRET || '';
  if (!sessionSecret || sessionSecret.startsWith('change-me')) {
    // Ephemeral CSPRNG secret when none provided so dev instances never share a hardcoded key.
    sessionSecret = crypto.randomBytes(32).toString('hex');
  }

  const defaultDevOrigins =
    (env.NODE_ENV || 'development') !== 'production'
      ? ['http://127.0.0.1:8001', 'http://localhost:8001', 'http://127.0.0.1:3010', 'http://localhost:3010']
      : [];

  return {
    port: Number.isFinite(port) ? port : 3010,
    host: env.HOST || '127.0.0.1',
    nodeEnv: env.NODE_ENV || 'development',
    dbPath: env.DB_PATH || path.resolve('data/kdesigner.db'),
    sessionSecret,
    cookieSecure: env.COOKIE_SECURE === 'true',
    geminiApiKey: env.GEMINI_API_KEY || '',
    geminiModel: env.GEMINI_MODEL || 'gemini-2.5-flash',
    imagenModel: env.IMAGEN_MODEL || 'imagen-3.0-generate-002',
    veoModel: env.VEO_MODEL || 'veo-2.0-generate-001',
    openaiApiKey: env.OPENAI_API_KEY || '',
    openaiImageModel: env.OPENAI_IMAGE_MODEL || 'gpt-image-1',
    removeBgApiKey: env.REMOVEBG_API_KEY || '',
    elevenLabsApiKey: env.ELEVENLABS_API_KEY || '',
    elevenLabsVoiceId: env.ELEVENLABS_VOICE_ID || 'EXAVITQu4vr4xnSDxMaL',
    voiceRelayUrl: (env.VOICE_RELAY_URL || 'http://127.0.0.1:8001/api/v1/voice').replace(/\/+$/, ''),
    ffmpegPath: (env.FFMPEG_PATH || '').trim(),
    dailyUserJobLimit: Number.isFinite(Number.parseInt(env.DAILY_USER_JOB_LIMIT || '50', 10))
      ? Number.parseInt(env.DAILY_USER_JOB_LIMIT || '50', 10)
      : 50,
    antigravityWebhookUrl: env.ANTIGRAVITY_BRIDGE_WEBHOOK_URL || '',
    antigravityWebhookSecret: env.ANTIGRAVITY_BRIDGE_WEBHOOK_SECRET || '',
    antigravityLsAddress: (env.ANTIGRAVITY_LS_ADDRESS || '').trim(),
    antigravityCsrfToken: (env.ANTIGRAVITY_CSRF_TOKEN || '').trim(),
    antigravityProjectId: (env.ANTIGRAVITY_PROJECT_ID || '').trim(),
    antigravityRelayUrl: (env.ANTIGRAVITY_RELAY_URL || 'http://127.0.0.1:8001/api/v1/antigravity').replace(/\/+$/, ''),
    antigravityModel: (env.ANTIGRAVITY_MODEL || 'flash').trim(),
    rateLimitWindowMs: Number.isFinite(rateLimitWindowMs) ? rateLimitWindowMs : 60000,
    rateLimitMaxRequests: Number.isFinite(rateLimitMaxRequests) ? rateLimitMaxRequests : 120,
    allowedOrigins: [
      ...new Set([
        ...defaultDevOrigins,
        ...(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean)
      ])
    ]
  };
}
