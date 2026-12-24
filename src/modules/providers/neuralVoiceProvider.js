import fs from 'node:fs';
import path from 'node:path';
import { AppError } from '../../utils/errors.js';

const AVAILABLE_NEURAL_VOICES = [
  { id: 'pt-BR-ThalitaMultilingualNeural', label: 'Thalita (Neural Feminina — Recomendada)' },
  { id: 'pt-BR-FranciscaNeural', label: 'Francisca (Neural Feminina — Suave)' },
  { id: 'pt-BR-AntonioNeural', label: 'Antonio (Neural Masculina — Comercial)' }
];

/**
 * Isolated provider adapter for live PT-BR Neural Voice TTS & ElevenLabs via relay
 * (`http://127.0.0.1:8001/api/v1/voice`).
 */
export class NeuralVoiceProvider {
  constructor(config, generatedDir) {
    this.id = 'neural-voice';
    this.name = 'Neural Voice TTS (PT-BR & ElevenLabs)';
    this.kind = 'audio_generation';
    this.capabilities = ['generate_audio'];
    this.missingEnvVars = [];
    this.config = config;
    this.generatedDir = path.resolve(generatedDir);
    this.audioDir = path.join(this.generatedDir, 'audio');
    fs.mkdirSync(this.audioDir, { recursive: true });
    this.estimatedCostUsd = 0;
    this.asyncMode = false;
  }

  async getStatus() {
    const relayUrl = this.config.voiceRelayUrl;
    if (!relayUrl) {
      return {
        id: this.id,
        name: this.name,
        kind: this.kind,
        capabilities: this.capabilities,
        status: 'pending_config',
        asyncMode: false,
        estimatedCostUsd: 0,
        voices: AVAILABLE_NEURAL_VOICES,
        elevenLabsReady: false,
        missingEnvVars: ['VOICE_RELAY_URL'],
        detail: 'Defina VOICE_RELAY_URL no .env do servidor.'
      };
    }

    try {
      const res = await fetch(`${relayUrl}/status`, {
        signal: AbortSignal.timeout(2000)
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = await res.json();
      const elevenLabsReady = Boolean(this.config.elevenLabsApiKey);
      return {
        id: this.id,
        name: this.name,
        kind: this.kind,
        capabilities: this.capabilities,
        status: 'connected',
        asyncMode: false,
        estimatedCostUsd: 0,
        voices: AVAILABLE_NEURAL_VOICES,
        elevenLabsReady,
        missingEnvVars: [],
        detail: 'Voz Neural PT-BR gratuita conectada via relay (Thalita, Francisca, Antonio)'
      };
    } catch (err) {
      return {
        id: this.id,
        name: this.name,
        kind: this.kind,
        capabilities: this.capabilities,
        status: 'pending_config',
        asyncMode: false,
        estimatedCostUsd: 0,
        voices: AVAILABLE_NEURAL_VOICES,
        elevenLabsReady: false,
        missingEnvVars: ['VOICE_RELAY_URL'],
        detail: `Relay de voz indisponível em ${relayUrl} (${err.message}).`
      };
    }
  }

  async execute({ jobId, text, voiceId = 'pt-BR-ThalitaMultilingualNeural', engine = 'neural' }) {
    const relayUrl = this.config.voiceRelayUrl;
    if (!relayUrl) {
      throw new AppError(503, 'PROVIDER_PENDING_CONFIG', 'VOICE_RELAY_URL não configurada no backend.');
    }

    const cleanText = String(text || '').trim().slice(0, 2200);
    if (!cleanText) {
      throw new AppError(400, 'BAD_REQUEST', 'Texto de narração vazio.');
    }

    const safeJobId = String(jobId || `vo_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '_');
    const requestedEngine = engine === 'elevenlabs' ? 'elevenlabs' : 'neural';
    const requestedVoice = typeof voiceId === 'string' && voiceId.trim()
      ? voiceId.trim()
      : 'pt-BR-ThalitaMultilingualNeural';

    const res = await fetch(`${relayUrl}/speak`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: cleanText,
        voice_id: requestedVoice,
        engine: requestedEngine
      }),
      signal: AbortSignal.timeout(25_000)
    });

    if (!res.ok) {
      const errTxt = await res.text().catch(() => '');
      throw new AppError(502, 'PROVIDER_ERROR', `Neural Voice relay HTTP ${res.status}: ${errTxt.slice(0, 200)}`);
    }

    const audioBuf = Buffer.from(await res.arrayBuffer());
    if (audioBuf.length === 0) {
      throw new AppError(502, 'PROVIDER_ERROR', 'Relay de voz retornou áudio vazio.');
    }

    fs.mkdirSync(this.audioDir, { recursive: true });
    const fileName = `${safeJobId}.mp3`;
    const filePath = path.resolve(this.audioDir, fileName);
    if (path.dirname(filePath) !== this.audioDir) {
      throw new AppError(400, 'BAD_REQUEST', 'Nome de arquivo de áudio inválido.');
    }
    fs.writeFileSync(filePath, audioBuf);

    return {
      status: 'completed',
      audioFile: `audio/${fileName}`,
      audioUrl: `./generated/audio/${fileName}`,
      sizeBytes: audioBuf.length,
      voiceId: requestedVoice,
      engine: requestedEngine
    };
  }
}
