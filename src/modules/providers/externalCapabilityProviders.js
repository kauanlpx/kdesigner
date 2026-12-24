import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AppError } from '../../utils/errors.js';

/**
 * Isolated provider for background removal (Remove.bg API).
 */
export class RemoveBgProvider {
  constructor(config, generatedDir) {
    this.id = 'removebg';
    this.name = 'Remove.bg Studio Cutout';
    this.kind = 'background_removal';
    this.capabilities = ['remove_bg'];
    this.missingEnvVars = ['REMOVEBG_API_KEY'];
    this.config = config;
    this.generatedDir = path.resolve(generatedDir);
    this.estimatedCostUsd = 0.02;
    this.asyncMode = false;
  }

  async getStatus() {
    const ok = Boolean(this.config.removeBgApiKey);
    return {
      id: this.id,
      name: this.name,
      kind: this.kind,
      capabilities: this.capabilities,
      status: ok ? 'connected' : 'pending_config',
      asyncMode: false,
      estimatedCostUsd: this.estimatedCostUsd,
      missingEnvVars: ok ? [] : this.missingEnvVars,
      detail: ok ? 'API Remove.bg pronta' : 'Defina REMOVEBG_API_KEY no .env do servidor.'
    };
  }

  async execute({ jobId, sourceImageRelPath }) {
    if (!this.config.removeBgApiKey) {
      throw new AppError(503, 'PROVIDER_PENDING_CONFIG', 'Remoção de fundo pendente de conexão: configure REMOVEBG_API_KEY no .env do backend.');
    }
    if (!sourceImageRelPath) {
      throw new AppError(400, 'BAD_REQUEST', 'Envie ou selecione uma imagem para remover o fundo.');
    }
    const form = new FormData();
    const buf = fs.readFileSync(path.resolve(this.generatedDir, sourceImageRelPath));
    form.append('image_file', new Blob([buf], { type: 'image/png' }), 'input.png');
    form.append('size', 'auto');

    const res = await fetch('https://api.remove.bg/v1.0/removebg', {
      method: 'POST',
      headers: { 'X-Api-Key': this.config.removeBgApiKey },
      body: form,
      signal: AbortSignal.timeout(30_000)
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new AppError(502, 'PROVIDER_ERROR', `Remove.bg HTTP ${res.status}: ${txt.slice(0, 200)}`);
    }
    const outBuf = Buffer.from(await res.arrayBuffer());
    const fileName = `${jobId}.png`;
    fs.writeFileSync(path.join(this.generatedDir, fileName), outBuf);
    return { status: 'completed', imageFile: fileName, imageUrl: `./generated/${fileName}`, width: 1080, height: 1080 };
  }
}

/**
 * Isolated provider for AI Video generation (Google Veo via GEMINI_API_KEY).
 * Never simulates video with static images.
 */
export class GoogleVeoProvider {
  constructor(config) {
    this.id = 'google-veo';
    this.name = 'Google Veo (Video AI)';
    this.kind = 'video_generation';
    this.capabilities = ['generate_video', 'image_to_video'];
    this.missingEnvVars = ['GEMINI_API_KEY'];
    this.config = config;
    this.estimatedCostUsd = 0.25;
    this.asyncMode = true;
  }

  async getStatus() {
    const ok = Boolean(this.config.geminiApiKey);
    return {
      id: this.id,
      name: this.name,
      kind: this.kind,
      capabilities: this.capabilities,
      status: ok ? 'connected' : 'pending_config',
      model: this.config.veoModel,
      asyncMode: true,
      estimatedCostUsd: this.estimatedCostUsd,
      missingEnvVars: ok ? [] : this.missingEnvVars,
      detail: ok ? `Modelo ${this.config.veoModel} configurado` : 'Defina GEMINI_API_KEY com acesso Veo no .env do servidor.'
    };
  }

  async execute({ prompt, aspectRatio = '16:9' }) {
    if (!this.config.geminiApiKey) {
      throw new AppError(
        503,
        'PROVIDER_PENDING_CONFIG',
        'Geração real de vídeo pendente de conexão: configure GEMINI_API_KEY (com acesso ao Google Veo) no .env do backend. Não simulamos vídeo com imagens estáticas.'
      );
    }
    const model = this.config.veoModel || 'veo-2.0-generate-001';
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:predictLongRunning`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': this.config.geminiApiKey
      },
      body: JSON.stringify({
        instances: [{ prompt }],
        parameters: { aspectRatio }
      }),
      signal: AbortSignal.timeout(30_000)
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new AppError(502, 'PROVIDER_ERROR', `Google Veo HTTP ${res.status}: ${txt.slice(0, 220)}`);
    }
    const data = await res.json();
    return { status: 'processing', operationName: data?.name || null };
  }
}

/**
 * Isolated provider for AI voiceover narration (ElevenLabs TTS).
 * Requires a valid ELEVENLABS_API_KEY in backend .env; never trusts unverified relay keys.
 */
export class ElevenLabsProvider {
  constructor(config, generatedDir) {
    this.id = 'elevenlabs';
    this.name = 'ElevenLabs Voice AI';
    this.kind = 'audio_generation';
    this.capabilities = ['generate_audio'];
    this.missingEnvVars = ['ELEVENLABS_API_KEY'];
    this.config = config;
    this.generatedDir = path.resolve(generatedDir);
    this.audioDir = path.join(this.generatedDir, 'audio');
    this.estimatedCostUsd = 0.03;
    this.asyncMode = false;
  }

  async getStatus() {
    const ok = Boolean(this.config.elevenLabsApiKey);
    return {
      id: this.id,
      name: this.name,
      kind: this.kind,
      capabilities: this.capabilities,
      status: ok ? 'connected' : 'pending_config',
      asyncMode: false,
      estimatedCostUsd: this.estimatedCostUsd,
      missingEnvVars: ok ? [] : this.missingEnvVars,
      detail: ok
        ? 'ElevenLabs API direta conectada'
        : 'Defina uma chave válida ELEVENLABS_API_KEY no .env do servidor.'
    };
  }

  async execute({ jobId, text, voiceId }) {
    if (!this.config.elevenLabsApiKey) {
      throw new AppError(
        503,
        'PROVIDER_PENDING_CONFIG',
        'Narração ElevenLabs pendente de conexão: defina uma chave válida ELEVENLABS_API_KEY no .env do servidor.'
      );
    }
    const cleanText = String(text || '').trim().slice(0, 1500);
    if (!cleanText) {
      throw new AppError(400, 'BAD_REQUEST', 'Texto de narração vazio.');
    }
    const safeJobId = String(jobId || `el_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '_');
    const targetVoiceId = voiceId || this.config.elevenLabsVoiceId || 'EXAVITQu4vr4xnSDxMaL';
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(targetVoiceId)}`, {
      method: 'POST',
      headers: {
        'xi-api-key': this.config.elevenLabsApiKey,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg'
      },
      body: JSON.stringify({
        text: cleanText,
        model_id: 'eleven_multilingual_v2'
      }),
      signal: AbortSignal.timeout(30_000)
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new AppError(502, 'PROVIDER_ERROR', `ElevenLabs HTTP ${res.status}: ${txt.slice(0, 200)}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf || buf.length === 0) {
      throw new AppError(502, 'PROVIDER_ERROR', 'ElevenLabs retornou áudio vazio.');
    }

    fs.mkdirSync(this.audioDir, { recursive: true });
    const fileName = `${safeJobId}.mp3`;
    const filePath = path.resolve(this.audioDir, fileName);
    if (path.dirname(filePath) !== this.audioDir) {
      throw new AppError(400, 'BAD_REQUEST', 'Nome de arquivo de áudio inválido.');
    }
    fs.writeFileSync(filePath, buf);
    return {
      status: 'completed',
      audioFile: `audio/${fileName}`,
      audioUrl: `./generated/audio/${fileName}`,
      sizeBytes: buf.length,
      engine: 'elevenlabs'
    };
  }
}

function toFfmpegColor(hex, fallback) {
  const clean = typeof hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(hex.trim())
    ? hex.trim().slice(1)
    : fallback;
  return `0x${clean}`;
}

function wrapDrawText(text, maxChars) {
  const words = String(text || '').replace(/\r?\n/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '';
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (next.length <= maxChars || !cur) {
      cur = next;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 4).join('\n');
}

/**
 * Isolated media pipeline provider using real FFmpeg for H.264 + AAC MP4 rendering.
 */
export class FfmpegMediaProvider {
  constructor(config = {}, generatedDir = path.resolve('public/generated')) {
    this.id = 'ffmpeg-render';
    this.name = 'FFmpeg Media Pipeline';
    this.kind = 'video_render';
    this.capabilities = ['render_video'];
    this.missingEnvVars = [];
    this.missingTools = ['ffmpeg'];
    this.config = config;
    this.generatedDir = path.resolve(generatedDir);
    this.videosDir = path.join(this.generatedDir, 'videos');
    this._cachedBin = null;
    this.estimatedCostUsd = 0;
    this.asyncMode = true;
  }

  _verifyBin(candidate) {
    try {
      const result = spawnSync(candidate, ['-version'], { stdio: 'ignore', timeout: 3000 });
      return result.status === 0;
    } catch {
      return false;
    }
  }

  _resolveFfmpegPath() {
    if (this._cachedBin && (this._cachedBin === 'ffmpeg' || fs.existsSync(this._cachedBin))) {
      return this._cachedBin;
    }

    const candidates = [];
    if (this.config?.ffmpegPath && fs.existsSync(this.config.ffmpegPath)) {
      candidates.push(this.config.ffmpegPath);
    }

    if (this._verifyBin('ffmpeg')) {
      this._cachedBin = 'ffmpeg';
      return 'ffmpeg';
    }

    const localAppData = process.env.LOCALAPPDATA || '';
    if (localAppData) {
      candidates.push(path.join(localAppData, 'Microsoft', 'WinGet', 'Links', 'ffmpeg.exe'));
      const packagesDir = path.join(localAppData, 'Microsoft', 'WinGet', 'Packages');
      if (fs.existsSync(packagesDir)) {
        try {
          for (const entry of fs.readdirSync(packagesDir, { withFileTypes: true })) {
            if (!entry.isDirectory() || !entry.name.startsWith('Gyan.FFmpeg')) continue;
            const pkgDir = path.join(packagesDir, entry.name);
            candidates.push(path.join(pkgDir, 'bin', 'ffmpeg.exe'));
            for (const sub of fs.readdirSync(pkgDir, { withFileTypes: true })) {
              if (sub.isDirectory()) {
                candidates.push(path.join(pkgDir, sub.name, 'bin', 'ffmpeg.exe'));
              }
            }
          }
        } catch { /* ignore scan errors */ }
      }
    }
    candidates.push('C:\\ffmpeg\\bin\\ffmpeg.exe');
    candidates.push('C:\\ProgramData\\chocolatey\\bin\\ffmpeg.exe');

    for (const candidate of candidates) {
      if (candidate && fs.existsSync(candidate) && this._verifyBin(candidate)) {
        this._cachedBin = candidate;
        return candidate;
      }
    }

    return null;
  }

  async getStatus() {
    const bin = this._resolveFfmpegPath();
    return {
      id: this.id,
      name: this.name,
      kind: this.kind,
      capabilities: this.capabilities,
      status: bin ? 'connected' : 'pending_config',
      asyncMode: true,
      estimatedCostUsd: 0,
      missingEnvVars: [],
      missingTools: bin ? [] : this.missingTools,
      detail: bin
        ? 'FFmpeg pronto para renderização MP4 (H.264 + AAC)'
        : 'Instale FFmpeg no PATH do host para renderizar timelines em MP4.'
    };
  }

  _safeGeneratedPath(relUrl) {
    if (typeof relUrl !== 'string' || !relUrl.startsWith('./generated/')) {
      return null;
    }
    const cleanRel = relUrl.replace(/^\.\/generated\//, '').split('?')[0];
    if (!cleanRel || cleanRel.includes('\0') || cleanRel.includes('\\')) {
      return null;
    }
    const resolved = path.resolve(this.generatedDir, cleanRel);
    if (!resolved.startsWith(this.generatedDir + path.sep)) {
      return null;
    }
    return fs.existsSync(resolved) ? resolved : null;
  }

  async execute({ jobId, timeline }) {
    const ffmpegBin = this._resolveFfmpegPath();
    if (!ffmpegBin) {
      throw new AppError(503, 'PROVIDER_PENDING_CONFIG', 'Exportação MP4 pendente: instale o FFmpeg no servidor.');
    }

    const scenes = timeline?.script?.scenes;
    if (!Array.isArray(scenes) || scenes.length === 0) {
      throw new AppError(400, 'BAD_REQUEST', 'Crie um anúncio ou roteiro na timeline antes de renderizar em MP4.');
    }

    const aspect = timeline?.aspectRatio || '16:9';
    const dim = aspect === '9:16'
      ? { w: 720, h: 1280 }
      : aspect === '1:1'
        ? { w: 960, h: 960 }
        : { w: 1280, h: 720 };

    const pal = timeline?.script?.palette || {};
    const bgHex = toFfmpegColor(pal.bgStart, '060b18');
    const accentHex = toFfmpegColor(pal.accent, '22c55e');
    const textHex = toFfmpegColor(pal.text, 'ffffff');
    const mutedHex = toFfmpegColor(pal.muted, 'cbd5e1');

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kdesigner-mp4-'));
    try {
      const fontCandidates = [
        'C:\\Windows\\Fonts\\arialbd.ttf',
        'C:\\Windows\\Fonts\\arial.ttf',
        'C:\\Windows\\Fonts\\segoeui.ttf'
      ];
      let hasFont = false;
      for (const fc of fontCandidates) {
        if (fs.existsSync(fc)) {
          fs.copyFileSync(fc, path.join(tmpDir, 'font.ttf'));
          hasFont = true;
          break;
        }
      }
      const fontOpt = hasFont ? 'fontfile=font.ttf:' : '';

      const isWide = dim.w > dim.h;
      const headSize = isWide ? 56 : 44;
      const subSize = isWide ? 28 : 24;
      const capSize = isWide ? 22 : 20;
      const headMax = isWide ? 28 : 22;
      const subMax = isWide ? 44 : 32;
      const capMax = isWide ? 56 : 38;

      const segmentFiles = [];
      let totalDur = 0;

      for (let i = 0; i < scenes.length; i += 1) {
        const scene = scenes[i];
        const dur = Math.max(1, Math.min(30, Number(scene.durationSec) || 3.5));
        const fps = 30;
        const frames = Math.max(fps, Math.round(dur * fps));
        totalDur += dur;

        const headText = wrapDrawText(scene.headline || scene.title || '', headMax);
        const subText = wrapDrawText(scene.subheadline || '', subMax);
        const capText = wrapDrawText(scene.narration || '', capMax);

        const filters = [];
        const bgPath = this._safeGeneratedPath(scene.backgroundImageUrl);
        if (bgPath) {
          const motion = scene.cameraMotion || 'push_in';
          const upW = dim.w * 2;
          const upH = dim.h * 2;
          let zp;
          if (motion === 'pull_out') {
            zp = `zoompan=z='max(1.12-0.12*on/${frames},1.0)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${dim.w}x${dim.h}:fps=${fps}`;
          } else if (motion === 'pan_right') {
            zp = `zoompan=z='1.10':x='(iw-iw/zoom)*(on/${frames})':y='ih/2-(ih/zoom/2)':d=${frames}:s=${dim.w}x${dim.h}:fps=${fps}`;
          } else if (motion === 'pan_left') {
            zp = `zoompan=z='1.10':x='(iw-iw/zoom)*(1-on/${frames})':y='ih/2-(ih/zoom/2)':d=${frames}:s=${dim.w}x${dim.h}:fps=${fps}`;
          } else {
            zp = `zoompan=z='min(1+0.12*on/${frames},1.14)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${dim.w}x${dim.h}:fps=${fps}`;
          }
          filters.push(`scale=${upW}:${upH}:force_original_aspect_ratio=increase,crop=${upW}:${upH},${zp}`);
          // Cinema contrast scrim & vignette so typography pops over real photography
          filters.push(`drawbox=x=0:y=0:w=iw:h=ih:color=black@0.32:t=fill`);
          filters.push(`vignette=PI/5`);
        }

        // Subtle accent top progress bar & decorative side strip
        filters.push(`drawbox=x=0:y=0:w=iw:h=8:color=${accentHex}:t=fill`);
        filters.push(`drawbox=x=${Math.round(dim.w * 0.08)}:y=${Math.round(dim.h * 0.25)}:w=8:h=${Math.round(dim.h * 0.22)}:color=${accentHex}@0.85:t=fill`);

        if (headText) {
          fs.writeFileSync(path.join(tmpDir, `h_${i}.txt`), headText, 'utf8');
          const hx = Math.round(dim.w * 0.11);
          const hy = Math.round(dim.h * (isWide ? 0.28 : 0.34));
          filters.push(`drawtext=${fontOpt}textfile=h_${i}.txt:expansion=none:fontcolor=${textHex}:fontsize=${headSize}:x=${hx}:y=${hy}:line_spacing=10:shadowcolor=black@0.7:shadowx=2:shadowy=4`);
        }

        if (subText) {
          fs.writeFileSync(path.join(tmpDir, `s_${i}.txt`), subText, 'utf8');
          const sx = Math.round(dim.w * 0.11);
          const sy = Math.round(dim.h * (isWide ? 0.52 : 0.54));
          filters.push(`drawtext=${fontOpt}textfile=s_${i}.txt:expansion=none:fontcolor=${mutedHex}:fontsize=${subSize}:x=${sx}:y=${sy}:line_spacing=8:shadowcolor=black@0.5:shadowx=1:shadowy=2`);
        }

        if (capText) {
          fs.writeFileSync(path.join(tmpDir, `c_${i}.txt`), capText, 'utf8');
          const boxH = Math.round(dim.h * 0.16);
          const boxY = dim.h - boxH - 28;
          filters.push(`drawbox=x=${Math.round(dim.w * 0.06)}:y=${boxY}:w=${Math.round(dim.w * 0.88)}:h=${boxH}:color=black@0.68:t=fill`);
          filters.push(`drawtext=${fontOpt}textfile=c_${i}.txt:expansion=none:fontcolor=white:fontsize=${capSize}:x=(w-text_w)/2:y=${boxY}+(${boxH}-text_h)/2:line_spacing=6`);
        }

        // Smooth cinema fade-in and fade-out per scene
        const fadeOutStart = Math.max(0.4, dur - 0.35).toFixed(2);
        filters.push(`fade=t=in:st=0:d=0.35,fade=t=out:st=${fadeOutStart}:d=0.35`);

        const args = ['-hide_banner', '-loglevel', 'error'];
        if (bgPath) {
          args.push('-i', bgPath);
        } else {
          args.push('-f', 'lavfi', '-i', `color=c=${bgHex}:s=${dim.w}x${dim.h}:d=${dur}:r=${fps}`);
        }

        const audioPath = this._safeGeneratedPath(scene.audioUrl);
        const musicEnabled = timeline?.script?.musicEnabled !== false;
        if (audioPath && musicEnabled) {
          args.push('-i', audioPath);
          args.push(
            '-f', 'lavfi', '-t', String(dur),
            '-i', 'aevalsrc=0.025*(sin(2*PI*130.81*t)+0.7*sin(2*PI*196.00*t)+0.5*sin(2*PI*261.63*t)):s=44100:c=stereo'
          );
          args.push(
            '-filter_complex', `[0:v]${filters.join(',')}[vout];[1:a]apad[vo];[vo][2:a]amix=inputs=2:duration=first:weights=1 0.35[aout]`,
            '-map', '[vout]',
            '-map', '[aout]'
          );
        } else {
          if (audioPath) {
            args.push('-i', audioPath);
            args.push('-af', 'apad');
          } else {
            args.push('-f', 'lavfi', '-t', String(dur), '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100');
          }
          args.push('-vf', filters.join(','), '-map', '0:v:0', '-map', '1:a:0');
        }

        const segName = `seg_${i}.mp4`;
        args.push(
          '-c:v', 'libx264',
          '-preset', 'ultrafast',
          '-pix_fmt', 'yuv420p',
          '-r', String(fps),
          '-c:a', 'aac',
          '-ar', '44100',
          '-ac', '2',
          '-t', String(dur),
          '-y',
          segName
        );

        const segRes = spawnSync(ffmpegBin, args, { cwd: tmpDir, encoding: 'utf8', timeout: 60_000 });
        if (segRes.status !== 0) {
          throw new AppError(502, 'PROVIDER_ERROR', `FFmpeg falhou ao renderizar cena ${i + 1}: ${(segRes.stderr || segRes.error?.message || '').slice(-220)}`);
        }
        segmentFiles.push(segName);
      }

      const concatList = segmentFiles.map((f) => `file '${f}'`).join('\n');
      fs.writeFileSync(path.join(tmpDir, 'concat.txt'), concatList, 'utf8');

      fs.mkdirSync(this.videosDir, { recursive: true });
      const safeJobId = String(jobId || `vid_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '_');
      const outName = `${safeJobId}.mp4`;
      const outPath = path.resolve(this.videosDir, outName);
      if (path.dirname(outPath) !== this.videosDir) {
        throw new AppError(400, 'BAD_REQUEST', 'Nome de arquivo de vídeo inválido.');
      }

      const concatRes = spawnSync(
        ffmpegBin,
        ['-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', 'concat.txt', '-c', 'copy', '-movflags', '+faststart', '-y', outPath],
        { cwd: tmpDir, encoding: 'utf8', timeout: 45_000 }
      );
      if (concatRes.status !== 0 || !fs.existsSync(outPath)) {
        throw new AppError(502, 'PROVIDER_ERROR', `FFmpeg falhou ao concatenar MP4: ${(concatRes.stderr || concatRes.error?.message || '').slice(-220)}`);
      }

      return {
        status: 'completed',
        videoFile: `videos/${outName}`,
        videoUrl: `./generated/videos/${outName}`,
        sizeBytes: fs.statSync(outPath).size,
        durationSec: Number(totalDur.toFixed(2)),
        width: dim.w,
        height: dim.h
      };
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }
}
