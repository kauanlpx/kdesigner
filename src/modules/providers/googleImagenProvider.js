import fs from 'node:fs';
import path from 'node:path';
import { AppError } from '../../utils/errors.js';

/**
 * Isolated provider adapter for Google Imagen 3 (via backend GEMINI_API_KEY only).
 */
export class GoogleImagenProvider {
  constructor(config, generatedDir) {
    this.id = 'google-imagen';
    this.name = 'Google Imagen 3';
    this.kind = 'image_generation';
    this.capabilities = ['generate_image'];
    this.missingEnvVars = ['GEMINI_API_KEY'];
    this.config = config;
    this.generatedDir = path.resolve(generatedDir);
    this.estimatedCostUsd = 0.04;
    this.asyncMode = false;
  }

  async getStatus() {
    const configured = Boolean(this.config.geminiApiKey);
    return {
      id: this.id,
      name: this.name,
      kind: this.kind,
      capabilities: this.capabilities,
      status: configured ? 'connected' : 'pending_config',
      model: this.config.imagenModel,
      asyncMode: this.asyncMode,
      estimatedCostUsd: this.estimatedCostUsd,
      missingEnvVars: configured ? [] : this.missingEnvVars,
      detail: configured ? `Modelo ${this.config.imagenModel} pronto` : 'Defina GEMINI_API_KEY no .env do servidor.'
    };
  }

  async execute({ jobId, brief }) {
    if (!this.config.geminiApiKey) {
      throw new AppError(503, 'PROVIDER_PENDING_CONFIG', 'Google Imagen pendente de conexão: configure GEMINI_API_KEY no .env do backend.');
    }
    const aspectRatio = brief?.format?.aspectRatio || '1:1';
    const allowedAspect = ['1:1', '3:4', '4:3', '9:16', '16:9'].includes(aspectRatio) ? aspectRatio : '1:1';
    const model = this.config.imagenModel || 'imagen-3.0-generate-002';
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:predict`;

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': this.config.geminiApiKey
      },
      body: JSON.stringify({
        instances: [{ prompt: brief?.professionalPrompt || '' }],
        parameters: { sampleCount: 1, aspectRatio: allowedAspect }
      }),
      signal: AbortSignal.timeout(45_000)
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new AppError(502, 'PROVIDER_ERROR', `Google Imagen HTTP ${res.status}: ${errText.slice(0, 220)}`);
    }

    const data = await res.json();
    const b64 = data?.predictions?.[0]?.bytesBase64Encoded;
    if (!b64) {
      throw new AppError(502, 'PROVIDER_ERROR', 'Resposta do Google Imagen sem imagem codificada.');
    }

    fs.mkdirSync(this.generatedDir, { recursive: true });
    const fileName = `${jobId}.png`;
    fs.writeFileSync(path.join(this.generatedDir, fileName), Buffer.from(b64, 'base64'));
    return {
      status: 'completed',
      imageFile: fileName,
      imageUrl: `./generated/${fileName}`,
      width: brief?.format?.width || 1080,
      height: brief?.format?.height || 1080
    };
  }
}
