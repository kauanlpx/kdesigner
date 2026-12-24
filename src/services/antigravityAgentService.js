import fs from 'node:fs';
import path from 'node:path';
import { AppError, BadRequestError } from '../utils/errors.js';
import { FORMAT_SPECS, validateAndSanitizeScene } from './sceneValidator.js';

const JOB_ID_RE = /^[a-zA-Z0-9_-]{6,64}$/;
const SAFE_IMAGE_FILE_RE = /^[a-zA-Z0-9_-]{4,80}\.(png|jpe?g|webp)$/;

function formatAspectLabel(formatKey) {
  switch (formatKey) {
    case 'post_portrait':
      return '4:5 (vertical portrait)';
    case 'story_vertical':
      return '9:16 (vertical story)';
    case 'banner_wide':
      return '16:9 (widescreen banner)';
    default:
      return '1:1 (square card)';
  }
}

/**
 * Builds an unambiguous mission prompt telling the spawned Antigravity agent
 * to generate or edit the exact requested artwork using image-generator (Nano Banana)
 * and deliver it to `public/generated/<jobId>.png` + `<jobId>.json`.
 */
export function buildArtMissionPrompt({
  jobId,
  prompt,
  professionalPrompt = null,
  artDirection = null,
  formatKey = 'card_square',
  style = 'sport_epic',
  generatedDir,
  sourceImageFile = null,
  sourceImageRelPath = null,
  maskImageRelPath = null,
  noText = false
}) {
  const format = FORMAT_SPECS[formatKey] || FORMAT_SPECS.card_square;
  const aspect = formatAspectLabel(format.key);
  const outImage = path.join(generatedDir, `${jobId}.png`);
  const outManifest = path.join(generatedDir, `${jobId}.json`);
  const createdAt = new Date().toISOString();

  const resolvedSource = sourceImageRelPath
    ? path.resolve(generatedDir, sourceImageRelPath)
    : sourceImageFile
      ? path.join(generatedDir, sourceImageFile)
      : null;

  const resolvedMask = maskImageRelPath
    ? path.resolve(generatedDir, maskImageRelPath)
    : null;

  const editLines = [];
  if (resolvedSource) {
    editLines.push(`Este é um REFINAMENTO / EDIÇÃO LOCALIZADA da imagem existente em: ${resolvedSource}`);
    editLines.push(`Passe essa imagem como referência para o \`image-generator\` e PRESERVE todos os elementos que o usuário não pediu para alterar (rosto, pose, objetos intactos, tipografia correta, iluminação coerente).`);
  } else {
    editLines.push(`Crie uma arte publicitária/cinematográfica original do zero com padrão de agência sênior seguindo fielmente o briefing abaixo.`);
  }
  if (resolvedMask) {
    editLines.push(`MÁSCARA DE EDIÇÃO LOCALIZADA: ${resolvedMask} (as áreas marcadas indicam ONDE aplicar a mudança; mantenha o restante fiel à imagem base).`);
  }

  const directionBlock = professionalPrompt
    ? `\n## Direção de Arte Profissional (Elaborada pelo Creative Director):\n${professionalPrompt}\n`
    : artDirection
      ? `\n## Direção de Arte:\n${JSON.stringify(artDirection, null, 2)}\n`
      : '';

  return [
    `# Missão KDesigner — Produção Visual Profissional`,
    `Job ID: ${jobId}`,
    `Formato: ${format.width}x${format.height} (${aspect})`,
    `Estilo: ${style}`,
    ``,
    `## Pedido Original do Usuário:`,
    `"${prompt}"`,
    directionBlock,
    `## Instruções Obrigatórias:`,
    `1. ${editLines.join('\n   ')}`,
    `2. Invoque o subagente \`image-generator\` (Nano Banana) usando a Direção de Arte acima para gerar um resultado fotorealista, sofisticado e de nível de campanha publicitária, respeitando a proporção ${aspect}.${noText ? ' REGRA OBRIGATÓRIA PARA CENA DE VÍDEO: gere APENAS fotografia/cena cinematográfica pura — ZERO texto embutido, ZERO logotipos, ZERO tipografia, ZERO marcas d\'água, deixando espaço atmosférico limpo para tipografia animada.' : ' Quando a arte pedir texto/marca/campanha comercial, integre tipografia profissional nítida e perfeitamente grafada em português do Brasil.'}`,
    `3. Assim que o \`image-generator\` retornar o arquivo gerado, copie/salve a imagem final exatamente em:`,
    `   ${outImage}`,
    `4. Grave o manifesto JSON de conclusão exatamente em:`,
    `   ${outManifest}`,
    `   com o conteúdo:`,
    `   ${JSON.stringify({
      jobId,
      status: 'completed',
      title: prompt.slice(0, 60),
      prompt,
      width: format.width,
      height: format.height,
      imageFile: `${jobId}.png`,
      createdAt
    }, null, 2)}`,
    `5. Não altere nenhum outro arquivo do projeto.`
  ].join('\n');
}

/**
 * Integrates KDesigner with the live Antigravity ConversationService (direct)
 * or the AI Agent Command Center relay (`/api/v1/antigravity`).
 */
export class AntigravityAgentService {
  /**
   * @param {object} config
   * @param {string} generatedDir
   */
  constructor(config, generatedDir) {
    this.config = config;
    this.generatedDir = path.resolve(generatedDir);
    fs.mkdirSync(this.generatedDir, { recursive: true });
  }

  _hasDirectConfig() {
    return Boolean(this.config.antigravityLsAddress && this.config.antigravityCsrfToken);
  }

  async _callDirect(method, body, timeoutMs = 15_000) {
    const url = `http://${this.config.antigravityLsAddress}/product.v1.ConversationService/${method}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Connect-Protocol-Version': '1',
        'x-antigravity-csrf-token': this.config.antigravityCsrfToken
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`ConversationService ${method} retornou HTTP ${res.status}: ${txt.slice(0, 200)}`);
    }
    return res.json();
  }

  /**
   * Checks whether Antigravity is reachable directly or via the Command Center relay.
   */
  async checkStatus() {
    if (this._hasDirectConfig()) {
      try {
        await this._callDirect('ListConversations', { pageSize: 1 }, 2500);
        return { connected: true, mode: 'direct' };
      } catch (err) {
        return { connected: false, mode: 'direct', error: err.message };
      }
    }

    if (this.config.antigravityRelayUrl) {
      try {
        const res = await fetch(`${this.config.antigravityRelayUrl}/status`, {
          signal: AbortSignal.timeout(2000)
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.connected) {
            return { connected: true, mode: 'command-center-relay' };
          }
          return { connected: false, mode: 'command-center-relay', error: data?.message || 'Relay desconectado.' };
        }
      } catch {
        // Relay offline
      }
    }

    return { connected: false, mode: 'offline' };
  }

  /**
   * Dispatches a real Antigravity conversation to produce the requested artwork.
   */
  async dispatchArtJob({
    jobId,
    prompt,
    professionalPrompt = null,
    artDirection = null,
    formatKey = 'card_square',
    style = 'sport_epic',
    sourceImageFile = null,
    sourceImageRelPath = null,
    maskImageRelPath = null,
    noText = false
  }) {
    if (!JOB_ID_RE.test(jobId)) {
      throw new BadRequestError('Job ID inválido para despacho ao Antigravity.');
    }
    if (sourceImageFile && !SAFE_IMAGE_FILE_RE.test(sourceImageFile)) {
      sourceImageFile = null;
    }

    fs.mkdirSync(this.generatedDir, { recursive: true });
    const title = `KDesigner: ${String(prompt).slice(0, 48)}`;
    const missionPrompt = buildArtMissionPrompt({
      jobId,
      prompt,
      professionalPrompt,
      artDirection,
      formatKey,
      style,
      generatedDir: this.generatedDir,
      sourceImageFile,
      sourceImageRelPath,
      maskImageRelPath,
      noText
    });

    if (this._hasDirectConfig()) {
      try {
        const payload = {
          title,
          model: this.config.antigravityModel || 'flash',
          tags: ['kdesigner', 'art-request'],
          prompt: [{ text: missionPrompt }]
        };
        if (this.config.antigravityProjectId) {
          payload.projectId = this.config.antigravityProjectId;
        }
        const data = await this._callDirect('CreateConversation', payload);
        return {
          conversationId: data?.conversation?.id || data?.id || null,
          mode: 'direct'
        };
      } catch (err) {
        throw new AppError(503, 'ANTIGRAVITY_UNAVAILABLE', `Falha ao acionar o Antigravity diretamente: ${err.message}`);
      }
    }

    if (this.config.antigravityRelayUrl) {
      try {
        const res = await fetch(`${this.config.antigravityRelayUrl}/conversations`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title,
            prompt: missionPrompt,
            model: this.config.antigravityModel || 'flash',
            tags: ['kdesigner', 'art-request']
          }),
          signal: AbortSignal.timeout(15_000)
        });
        if (!res.ok) {
          const txt = await res.text().catch(() => '');
          throw new Error(`HTTP ${res.status}: ${txt.slice(0, 200)}`);
        }
        const data = await res.json();
        return {
          conversationId: data?.conversation?.id || data?.id || null,
          mode: 'command-center-relay'
        };
      } catch (err) {
        throw new AppError(
          503,
          'ANTIGRAVITY_UNAVAILABLE',
          `Antigravity Real indisponível (defina ANTIGRAVITY_LS_ADDRESS/ANTIGRAVITY_CSRF_TOKEN ou conecte o Command Center em ${this.config.antigravityRelayUrl}): ${err.message}`
        );
      }
    }

    throw new AppError(
      503,
      'ANTIGRAVITY_UNAVAILABLE',
      'Antigravity Real não está conectado. Defina ANTIGRAVITY_LS_ADDRESS e ANTIGRAVITY_CSRF_TOKEN ou inicie o AI Agent Command Center.'
    );
  }

  /**
   * Fetches run state metadata for an active Antigravity conversation.
   */
  async getConversationState(conversationId) {
    if (!conversationId) return null;
    try {
      if (this._hasDirectConfig()) {
        const data = await this._callDirect('GetConversation', { conversationId }, 4000);
        const conv = data?.conversation || data;
        return { runState: conv?.state?.runState || null, summary: conv?.state?.summary || null };
      }
      if (this.config.antigravityRelayUrl) {
        const res = await fetch(`${this.config.antigravityRelayUrl}/conversations/${encodeURIComponent(conversationId)}`, {
          signal: AbortSignal.timeout(4000)
        });
        if (!res.ok) return null;
        const data = await res.json();
        const conv = data?.conversation || data;
        return { runState: conv?.state?.runState || null, summary: conv?.state?.summary || null };
      }
    } catch {
      return null;
    }
    return null;
  }

  /**
   * Checks if Antigravity has written `<jobId>.json` + image into `generatedDir`.
   */
  readDeliveredArtifact(jobId) {
    if (!JOB_ID_RE.test(jobId)) {
      return null;
    }
    const manifestPath = path.resolve(this.generatedDir, `${jobId}.json`);
    if (path.dirname(manifestPath) !== this.generatedDir || !fs.existsSync(manifestPath)) {
      return null;
    }

    let manifest;
    try {
      manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    } catch {
      return null;
    }

    if (!manifest || manifest.status !== 'completed') {
      return null;
    }

    const imageFile = typeof manifest.imageFile === 'string' ? manifest.imageFile.trim() : '';
    if (!SAFE_IMAGE_FILE_RE.test(imageFile)) {
      return null;
    }

    const imgPath = path.resolve(this.generatedDir, imageFile);
    if (path.dirname(imgPath) !== this.generatedDir || !fs.existsSync(imgPath)) {
      return null;
    }

    const width = Number.isFinite(Number(manifest.width)) ? Math.round(Number(manifest.width)) : 1080;
    const height = Number.isFinite(Number(manifest.height)) ? Math.round(Number(manifest.height)) : 1080;
    const imageUrl = `./generated/${imageFile}`;
    const title = typeof manifest.title === 'string' && manifest.title.trim().length >= 2
      ? manifest.title.trim().slice(0, 100)
      : null;

    let scene;
    if (manifest.scene && typeof manifest.scene === 'object') {
      try {
        scene = validateAndSanitizeScene(manifest.scene, { width, height });
      } catch {
        scene = null;
      }
    }

    if (!scene) {
      scene = validateAndSanitizeScene(
        {
          schemaVersion: 1,
          width,
          height,
          theme: {
            category: 'general',
            style: 'antigravity_generated',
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
              name: 'Arte Produzida pelo Antigravity',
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

    return { title, imageUrl, width, height, scene };
  }
}
