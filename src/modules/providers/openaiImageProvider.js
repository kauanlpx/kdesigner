import fs from 'node:fs';
import path from 'node:path';
import { AppError } from '../../utils/errors.js';

function mapOpenAiSize(aspectRatio) {
  if (aspectRatio === '9:16' || aspectRatio === '4:5') return '1024x1536';
  if (aspectRatio === '16:9') return '1536x1024';
  return '1024x1024';
}

/**
 * Isolated provider adapter for OpenAI Image generation and masked edits (backend OPENAI_API_KEY only).
 */
export class OpenAiImageProvider {
  constructor(config, generatedDir) {
    this.id = 'openai-image';
    this.name = 'OpenAI GPT-Image-1';
    this.kind = 'image_generation';
    this.capabilities = ['generate_image', 'edit_image', 'inpaint_mask'];
    this.missingEnvVars = ['OPENAI_API_KEY'];
    this.config = config;
    this.generatedDir = path.resolve(generatedDir);
    this.estimatedCostUsd = 0.06;
    this.asyncMode = false;
  }

  async getStatus() {
    const configured = Boolean(this.config.openaiApiKey);
    return {
      id: this.id,
      name: this.name,
      kind: this.kind,
      capabilities: this.capabilities,
      status: configured ? 'connected' : 'pending_config',
      model: this.config.openaiImageModel,
      asyncMode: this.asyncMode,
      estimatedCostUsd: this.estimatedCostUsd,
      missingEnvVars: configured ? [] : this.missingEnvVars,
      detail: configured ? `Modelo ${this.config.openaiImageModel} pronto` : 'Defina OPENAI_API_KEY no .env do servidor.'
    };
  }

  async execute({ jobId, brief, sourceImageRelPath = null, maskImageRelPath = null }) {
    if (!this.config.openaiApiKey) {
      throw new AppError(503, 'PROVIDER_PENDING_CONFIG', 'OpenAI Image pendente de conexão: configure OPENAI_API_KEY no .env do backend.');
    }
    const size = mapOpenAiSize(brief?.format?.aspectRatio || '1:1');
    const model = this.config.openaiImageModel || 'gpt-image-1';
    let res;

    if (sourceImageRelPath) {
      const form = new FormData();
      form.append('model', model);
      form.append('prompt', brief?.professionalPrompt || '');
      form.append('size', size);
      const srcBuf = fs.readFileSync(path.resolve(this.generatedDir, sourceImageRelPath));
      form.append('image', new Blob([srcBuf], { type: 'image/png' }), 'source.png');
      if (maskImageRelPath) {
        const maskBuf = fs.readFileSync(path.resolve(this.generatedDir, maskImageRelPath));
        form.append('mask', new Blob([maskBuf], { type: 'image/png' }), 'mask.png');
      }
      res = await fetch('https://api.openai.com/v1/images/edits', {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.config.openaiApiKey}` },
        body: form,
        signal: AbortSignal.timeout(60_000)
      });
    } else {
      res = await fetch('https://api.openai.com/v1/images/generations', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.config.openaiApiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model,
          prompt: brief?.professionalPrompt || '',
          size,
          quality: 'high'
        }),
        signal: AbortSignal.timeout(60_000)
      });
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new AppError(502, 'PROVIDER_ERROR', `OpenAI Image HTTP ${res.status}: ${errText.slice(0, 220)}`);
    }

    const data = await res.json();
    const b64 = data?.data?.[0]?.b64_json;
    if (!b64) {
      throw new AppError(502, 'PROVIDER_ERROR', 'Resposta OpenAI Image sem payload b64_json.');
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
