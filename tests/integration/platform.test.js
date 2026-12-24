import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../../src/app.js';
import { loadConfig } from '../../src/config.js';
import { FfmpegMediaProvider } from '../../src/modules/providers/externalCapabilityProviders.js';

function createSampleMp3Buffer() {
  const probe = new FfmpegMediaProvider();
  const bin = probe._resolveFfmpegPath();
  if (!bin) {
    return Buffer.from('ID3\x03\x00\x00\x00\x00\x00\x10FAKE_MP3_STREAM_BYTES', 'latin1');
  }
  const tmpMp3 = path.join(os.tmpdir(), `kdesigner-sample-${Date.now()}.mp3`);
  const res = spawnSync(bin, [
    '-hide_banner', '-loglevel', 'error',
    '-f', 'lavfi', '-i', 'sine=frequency=440:duration=0.4',
    '-c:a', 'libmp3lame', '-b:a', '64k', '-y', tmpMp3
  ], { timeout: 10_000 });
  if (res.status === 0 && fs.existsSync(tmpMp3)) {
    const buf = fs.readFileSync(tmpMp3);
    fs.rmSync(tmpMp3, { force: true });
    return buf;
  }
  return Buffer.from('ID3\x03\x00\x00\x00\x00\x00\x10FAKE_MP3_STREAM_BYTES', 'latin1');
}

const ONE_PX_PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const ONE_PX_PNG_DATA_URL = `data:image/png;base64,${ONE_PX_PNG_B64}`;

test('Full AI Multimedia Platform E2E: Creative Director, photo+mask edit, Antigravity delivery, honest pending_config on unconfigured video/bg/audio, and usage metrics', async () => {
  const sampleMp3 = createSampleMp3Buffer();
  const calls = [];
  const mockLs = http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = raw ? JSON.parse(raw) : {};
    calls.push({ url: req.url, body });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    if (req.url.endsWith('/ListConversations')) {
      res.end(JSON.stringify({ conversations: [] }));
      return;
    }
    res.end(JSON.stringify({ conversation: { id: 'conv-plat-001' } }));
  });

  const mockVoice = http.createServer(async (req, res) => {
    for await (const _chunk of req) { /* drain */ }
    if (req.url === '/status') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ engine: 'neural', neural_voice: 'pt-BR-ThalitaMultilingualNeural', configured: true }));
      return;
    }
    if (req.url === '/speak') {
      res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Content-Length': sampleMp3.length });
      res.end(sampleMp3);
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await Promise.all([
    new Promise((resolve) => mockLs.listen(0, '127.0.0.1', resolve)),
    new Promise((resolve) => mockVoice.listen(0, '127.0.0.1', resolve))
  ]);
  const tmpPublic = fs.mkdtempSync(path.join(os.tmpdir(), 'kdesigner-plat-'));
  const generatedDir = path.join(tmpPublic, 'generated');
  fs.mkdirSync(generatedDir, { recursive: true });

  const config = loadConfig({
    PORT: '0',
    DB_PATH: ':memory:',
    NODE_ENV: 'test',
    SESSION_SECRET: 'test-platform-secret-with-more-than-32-chars-5555',
    ANTIGRAVITY_LS_ADDRESS: `127.0.0.1:${mockLs.address().port}`,
    ANTIGRAVITY_CSRF_TOKEN: 'csrf-plat-token',
    VOICE_RELAY_URL: `http://127.0.0.1:${mockVoice.address().port}`,
    GEMINI_API_KEY: '',
    OPENAI_API_KEY: '',
    REMOVEBG_API_KEY: '',
    ELEVENLABS_API_KEY: ''
  });
  config.publicDir = tmpPublic;

  const app = createApp(config);
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${app.server.address().port}`;

  try {
    const demo = await (await fetch(`${baseUrl}/api/auth/demo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).json();
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${demo.token}` };

    // 1. Check providers real statuses
    const provJson = await (await fetch(`${baseUrl}/api/v1/providers`, { headers })).json();
    const ag = provJson.providers.find((p) => p.id === 'antigravity-agent');
    const nv = provJson.providers.find((p) => p.id === 'neural-voice');
    const el = provJson.providers.find((p) => p.id === 'elevenlabs');
    const veo = provJson.providers.find((p) => p.id === 'google-veo');
    const ffmpeg = provJson.providers.find((p) => p.id === 'ffmpeg-render');
    assert.equal(ag.status, 'connected');
    assert.equal(nv.status, 'connected');
    assert.equal(el.status, 'pending_config');
    assert.equal(veo.status, 'pending_config');

    // 2. Create image/design project
    const projRes = await fetch(`${baseUrl}/api/v1/projects`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: 'Campanha Futebol Pro', projectType: 'design', categoryKey: 'sports_card', formatKey: 'card_square' })
    });
    assert.equal(projRes.status, 201);
    const { project } = await projRes.json();

    // 3. Upload base photo and mask
    const upPhoto = await (await fetch(`${baseUrl}/api/v1/assets/upload`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ projectId: project.id, name: 'jogador.png', kind: 'upload', dataUrl: ONE_PX_PNG_DATA_URL })
    })).json();
    const upMask = await (await fetch(`${baseUrl}/api/v1/assets/upload`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ projectId: project.id, name: 'mask.png', kind: 'mask', dataUrl: ONE_PX_PNG_DATA_URL })
    })).json();
    assert.ok(upPhoto.asset.publicUrl.startsWith('./generated/uploads/'));

    // 4. Send localized masked edit to Creative Director Agent
    const dirRes = await fetch(`${baseUrl}/api/v1/projects/${project.id}/director`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        prompt: 'Adicione iluminação roxa atrás do jogador preservando o rosto',
        sourceAssetId: upPhoto.asset.id,
        maskAssetId: upMask.asset.id
      })
    });
    assert.equal(dirRes.status, 202);
    const dirBody = await dirRes.json();
    assert.equal(dirBody.brief.intent, 'inpaint_mask');
    const createCall = calls.find((c) => c.url.endsWith('/CreateConversation'));
    assert.ok(createCall.body.prompt[0].text.includes('MÁSCARA DE EDIÇÃO LOCALIZADA'));
    assert.ok(createCall.body.prompt[0].text.includes('PRESERVATION CONSTRAINTS'));

    // 5. Deliver generated PNG + manifest and verify project syncs cover, version, asset, and ledger
    const jobId = dirBody.job.id;
    fs.writeFileSync(path.join(generatedDir, `${jobId}.png`), Buffer.from(ONE_PX_PNG_B64, 'base64'));
    fs.writeFileSync(path.join(generatedDir, `${jobId}.json`), JSON.stringify({
      jobId, status: 'completed', title: 'Campanha Futebol Roxa', width: 1080, height: 1080, imageFile: `${jobId}.png`
    }));

    const syncedProj = await (await fetch(`${baseUrl}/api/v1/projects/${project.id}`, { headers })).json();
    assert.equal(syncedProj.project.status, 'ready');
    assert.equal(syncedProj.project.coverUrl, `./generated/${jobId}.png`);
    assert.ok(syncedProj.project.assets.some((a) => a.kind === 'generated_image'));

    // 6. Unconfigured Remove.bg must honestly return 503 PROVIDER_PENDING_CONFIG when requested explicitly
    const rmBgRes = await fetch(`${baseUrl}/api/v1/projects/${project.id}/director`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ prompt: 'Remova o fundo', providerId: 'removebg', sourceAssetId: upPhoto.asset.id })
    });
    assert.equal(rmBgRes.status, 503);
    const rmBgJson = await rmBgRes.json();
    assert.equal(rmBgJson.error, 'PROVIDER_PENDING_CONFIG');

    // 6b. remove_bg with providerId: 'auto' routes to connected Antigravity AI cutout
    const rmBgAutoRes = await fetch(`${baseUrl}/api/v1/projects/${project.id}/director`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ prompt: 'Remova o fundo', providerId: 'auto', sourceAssetId: upPhoto.asset.id })
    });
    assert.equal(rmBgAutoRes.status, 202);
    const rmBgAutoJson = await rmBgAutoRes.json();
    assert.equal(rmBgAutoJson.job.providerId, 'antigravity-agent');

    // 7. Video Studio: 2D Animated Ad creation with real MP3 narration + conversational refinement
    const vidProj = await (await fetch(`${baseUrl}/api/v1/projects`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: 'Anúncio 2D Burger', projectType: 'video', formatKey: 'banner_wide' })
    })).json();

    const adRes = await fetch(`${baseUrl}/api/v1/projects/${vidProj.project.id}/video/create-ad`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ prompt: 'Crie um anúncio 2D para Burger Prime com 25% OFF', durationSec: 15, aspectRatio: '16:9' })
    });
    assert.equal(adRes.status, 201);
    const adJson = await adRes.json();
    assert.equal(adJson.timeline.script.scenes.length, 4);
    assert.equal(adJson.narratedCount, 4);
    assert.equal(adJson.visualJobsDispatched, 4);
    assert.ok(adJson.timeline.script.scenes.every((s) => s.visualStatus === 'generating' && s.visualJobId));

    // Deliver real AI cinematography PNG + JSON manifests for all 4 scenes & verify sync
    for (const scene of adJson.timeline.script.scenes) {
      fs.writeFileSync(path.join(generatedDir, `${scene.visualJobId}.png`), Buffer.from(ONE_PX_PNG_B64, 'base64'));
      fs.writeFileSync(path.join(generatedDir, `${scene.visualJobId}.json`), JSON.stringify({
        jobId: scene.visualJobId,
        status: 'completed',
        title: scene.title,
        width: 1280,
        height: 720,
        imageFile: `${scene.visualJobId}.png`
      }));
    }
    const syncedVid = await (await fetch(`${baseUrl}/api/v1/projects/${vidProj.project.id}`, { headers })).json();
    assert.ok(syncedVid.project.timeline.script.scenes.every((s) => s.visualStatus === 'ready' && s.backgroundImageUrl));

    // Regenerate a single scene's AI visual
    const regenOneRes = await fetch(`${baseUrl}/api/v1/projects/${vidProj.project.id}/video/generate-visuals`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ sceneId: adJson.timeline.script.scenes[0].id, promptOverride: 'Macro shot of gourmet burger flames' })
    });
    assert.equal(regenOneRes.status, 202);
    const regenOneJson = await regenOneRes.json();
    assert.equal(regenOneJson.visualJobsDispatched, 1);

    // Deliver updated scene 1 visual before FFmpeg render test
    const s1JobId = regenOneJson.timeline.script.scenes[0].visualJobId;
    fs.writeFileSync(path.join(generatedDir, `${s1JobId}.png`), Buffer.from(ONE_PX_PNG_B64, 'base64'));
    fs.writeFileSync(path.join(generatedDir, `${s1JobId}.json`), JSON.stringify({
      jobId: s1JobId, status: 'completed', title: 'Cena 1', width: 1280, height: 720, imageFile: `${s1JobId}.png`
    }));

    const firstAudioUrl = adJson.timeline.script.scenes[0].audioUrl;
    assert.ok(firstAudioUrl.startsWith('./generated/audio/'));
    const audioHttpRes = await fetch(`${baseUrl}${firstAudioUrl.slice(1)}`);
    assert.equal(audioHttpRes.status, 200);
    assert.match(audioHttpRes.headers.get('content-type') || '', /audio\/mpeg/);

    const refineAdRes = await fetch(`${baseUrl}/api/v1/projects/${vidProj.project.id}/video/director`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ instruction: 'Muda pra vermelho, voz masculina, cena 1 "CHEGOU O MELHOR"' })
    });
    assert.equal(refineAdRes.status, 200);
    const refineAdJson = await refineAdRes.json();
    assert.equal(refineAdJson.timeline.script.palette.accent, '#ef4444');
    assert.equal(refineAdJson.timeline.script.voiceId, 'pt-BR-AntonioNeural');
    assert.equal(refineAdJson.timeline.script.scenes[0].headline, 'CHEGOU O MELHOR');
    assert.equal(refineAdJson.regeneratedAudioCount, 4);

    // Unconfigured ElevenLabs must honestly return 503 PROVIDER_PENDING_CONFIG (never trust unverified relay key)
    const elNarrateRes = await fetch(`${baseUrl}/api/v1/projects/${vidProj.project.id}/timeline/narrate`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ providerId: 'elevenlabs', text: 'Teste ElevenLabs' })
    });
    assert.equal(elNarrateRes.status, 503);
    const elNarrateJson = await elNarrateRes.json();
    assert.equal(elNarrateJson.error, 'PROVIDER_PENDING_CONFIG');

    // FFmpeg MP4 render check (real MP4 when installed, honest 503 when unavailable)
    const renderRes = await fetch(`${baseUrl}/api/v1/projects/${vidProj.project.id}/timeline/render`, {
      method: 'POST',
      headers,
      body: '{}'
    });
    if (ffmpeg.status === 'connected') {
      assert.equal(renderRes.status, 201);
      const renderJson = await renderRes.json();
      assert.ok(renderJson.videoUrl.startsWith('./generated/videos/'));
      assert.ok(renderJson.sizeBytes > 1024);
      const mp4Http = await fetch(`${baseUrl}${renderJson.videoUrl.slice(1)}`);
      assert.equal(mp4Http.status, 200);
      assert.match(mp4Http.headers.get('content-type') || '', /video\/mp4/);
    } else {
      assert.equal(renderRes.status, 503);
      const renderJson = await renderRes.json();
      assert.equal(renderJson.error, 'PROVIDER_PENDING_CONFIG');
    }

    // Unconfigured Google Veo clip must honestly return 503
    const veoRes = await fetch(`${baseUrl}/api/v1/projects/${vidProj.project.id}/timeline/generate-clip`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ prompt: 'Cena inicial' })
    });
    assert.equal(veoRes.status, 503);

    // 8. Usage & monitoring metrics reflect real ledger activity
    const metrics = await (await fetch(`${baseUrl}/api/v1/monitoring/metrics`, { headers })).json();
    assert.ok(metrics.usage.completedOperations >= 9);
  } finally {
    await app.close();
    await Promise.all([
      new Promise((resolve) => mockLs.close(resolve)),
      new Promise((resolve) => mockVoice.close(resolve))
    ]);
    fs.rmSync(tmpPublic, { recursive: true, force: true });
  }
});
