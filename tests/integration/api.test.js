import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../../src/app.js';
import { loadConfig } from '../../src/config.js';

async function startTestServer() {
  const config = loadConfig({
    PORT: '0',
    DB_PATH: ':memory:',
    NODE_ENV: 'test',
    SESSION_SECRET: 'test-secret-with-more-than-32-characters-123456'
  });
  const app = createApp(config);
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const address = app.server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  return { app, baseUrl };
}

test('Full KDesigner studio workflow: auth, generate football card, refine, version restore, SVG export, and Antigravity Bridge delivery', async () => {
  const { app, baseUrl } = await startTestServer();
  try {
    // 1. Health check & static frontend assets (relative paths for proxy preview compatibility)
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.status, 'healthy');
    assert.equal(health.service, 'kdesigner');

    const indexHtml = await (await fetch(`${baseUrl}/`)).text();
    assert.ok(indexHtml.includes('href="./css/styles.css"'));
    assert.ok(indexHtml.includes('src="./js/kdesigner-studio.js"'));
    assert.equal(indexHtml.includes('type="module"'), false);
    assert.equal((await fetch(`${baseUrl}/css/styles.css`)).status, 200);
    const jsRes = await fetch(`${baseUrl}/js/kdesigner-studio.js`);
    assert.equal(jsRes.status, 200);
    assert.match(jsRes.headers.get('content-type') || '', /javascript/);

    // 2. Register user A
    const regA = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Kauan', email: 'kauan@example.com', password: 'Password123!' })
    });
    assert.equal(regA.status, 201);
    const authA = await regA.json();
    const headersA = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authA.token}`
    };

    // 3. Generate Football Card
    const genRes = await fetch(`${baseUrl}/api/designs/generate`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({
        prompt: 'Quero uma arte de futebol para Flamengo x Palmeiras às 21h30',
        formatKey: 'card_square',
        style: 'sport_epic',
        engineMode: 'local'
      })
    });
    assert.equal(genRes.status, 201);
    const genBody = await genRes.json();
    assert.equal(genBody.design.status, 'ready');
    assert.equal(genBody.design.category, 'football');
    assert.equal(genBody.design.versionNumber, 1);
    const designId = genBody.design.id;
    const v1Id = genBody.design.currentVersionId;

    // 4. Refine the Card
    const refineRes = await fetch(`${baseUrl}/api/designs/${designId}/refine`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({
        prompt: 'Muda para vermelho e coloca título para "DECISÃO DO TÍTULO"',
        engineMode: 'local'
      })
    });
    assert.equal(refineRes.status, 200);
    const refineBody = await refineRes.json();
    assert.equal(refineBody.design.versionNumber, 2);
    assert.equal(refineBody.design.scene.theme.palette.primary, '#ef4444');

    // 5. Restore v1
    const restoreRes = await fetch(`${baseUrl}/api/designs/${designId}/versions/${v1Id}/restore`, {
      method: 'POST',
      headers: headersA,
      body: '{}'
    });
    assert.equal(restoreRes.status, 200);
    const restored = await restoreRes.json();
    assert.equal(restored.design.currentVersionId, v1Id);

    // 6. Export SVG
    const svgRes = await fetch(`${baseUrl}/api/designs/${designId}/export.svg`, {
      headers: { Authorization: `Bearer ${authA.token}` }
    });
    assert.equal(svgRes.status, 200);
    assert.match(svgRes.headers.get('content-type') || '', /image\/svg\+xml/);
    const svgText = await svgRes.text();
    assert.ok(svgText.includes('<svg'));

    // 7. Tenant Isolation: User B cannot access User A's design
    const regB = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Outro', email: 'outro@example.com', password: 'Password123!' })
    });
    const authB = await regB.json();
    const forbiddenRes = await fetch(`${baseUrl}/api/designs/${designId}`, {
      headers: { Authorization: `Bearer ${authB.token}` }
    });
    assert.equal(forbiddenRes.status, 403);

    // 8. Antigravity Bridge async workflow
    const tokRes = await fetch(`${baseUrl}/api/bridge/tokens`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({ name: 'Test Antigravity Agent' })
    });
    assert.equal(tokRes.status, 201);
    const { token: bridgeTokenObj } = await tokRes.json();
    assert.ok(bridgeTokenObj.token.startsWith('kd_agy_'));

    const bridgeGenRes = await fetch(`${baseUrl}/api/designs/generate`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({
        prompt: 'Cria um card VIP de campeonato pelo Antigravity',
        formatKey: 'card_square',
        engineMode: 'antigravity-bridge'
      })
    });
    assert.equal(bridgeGenRes.status, 202);
    const bridgeGen = await bridgeGenRes.json();
    assert.equal(bridgeGen.job.status, 'queued');

    const bridgeHeaders = {
      'Content-Type': 'application/json',
      'X-Antigravity-Token': bridgeTokenObj.token
    };

    const pendingRes = await fetch(`${baseUrl}/api/bridge/jobs/pending`, { headers: bridgeHeaders });
    assert.equal(pendingRes.status, 200);
    const { jobs } = await pendingRes.json();
    assert.equal(jobs.length, 1);
    assert.equal(jobs[0].id, bridgeGen.job.id);

    const claimRes = await fetch(`${baseUrl}/api/bridge/jobs/${bridgeGen.job.id}/claim`, {
      method: 'POST',
      headers: bridgeHeaders,
      body: JSON.stringify({ workerId: 'agy-test-runner' })
    });
    assert.equal(claimRes.status, 200);

    const deliverRes = await fetch(`${baseUrl}/api/bridge/jobs/${bridgeGen.job.id}/deliver`, {
      method: 'POST',
      headers: bridgeHeaders,
      body: JSON.stringify({
        title: 'Card VIP Antigravity',
        scene: {
          width: 1080,
          height: 1080,
          layers: [
            { id: 'vip-text', type: 'text', text: 'CARD VIP PRONTO', x: 540, y: 540, width: 700, height: 150 }
          ]
        }
      })
    });
    assert.equal(deliverRes.status, 200);

    const completedDesignRes = await fetch(`${baseUrl}/api/designs/${bridgeGen.design.id}`, {
      headers: headersA
    });
    const completedDesign = await completedDesignRes.json();
    assert.equal(completedDesign.design.status, 'ready');
    assert.equal(completedDesign.design.engineUsed, 'antigravity-bridge');
    assert.equal(completedDesign.design.title, 'Card VIP Antigravity');
  } finally {
    await app.close();
  }
});

test('Antigravity Real agent mode dispatches to ConversationService and ingests generated PNG/JSON artifact', async () => {
  const receivedCalls = [];
  const mockLs = http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = raw ? JSON.parse(raw) : {};
    receivedCalls.push({ url: req.url, csrf: req.headers['x-antigravity-csrf-token'], body });

    res.writeHead(200, { 'Content-Type': 'application/json' });
    if (req.url === '/product.v1.ConversationService/ListConversations') {
      res.end(JSON.stringify({ conversations: [] }));
      return;
    }
    if (req.url === '/product.v1.ConversationService/CreateConversation') {
      res.end(JSON.stringify({ conversation: { id: 'conv-mock-123' } }));
      return;
    }
    res.end(JSON.stringify({}));
  });

  await new Promise((resolve) => mockLs.listen(0, '127.0.0.1', resolve));
  const lsAddr = `127.0.0.1:${mockLs.address().port}`;
  const tmpPublic = fs.mkdtempSync(path.join(os.tmpdir(), 'kdesigner-ag-test-'));
  const generatedDir = path.join(tmpPublic, 'generated');
  fs.mkdirSync(generatedDir, { recursive: true });

  const config = loadConfig({
    PORT: '0',
    DB_PATH: ':memory:',
    NODE_ENV: 'test',
    SESSION_SECRET: 'test-secret-with-more-than-32-characters-123456',
    ANTIGRAVITY_LS_ADDRESS: lsAddr,
    ANTIGRAVITY_CSRF_TOKEN: 'mock-csrf-token-xyz'
  });
  config.publicDir = tmpPublic;

  const app = createApp(config);
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${app.server.address().port}`;

  try {
    const demoRes = await fetch(`${baseUrl}/api/auth/demo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const { token } = await demoRes.json();
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

    const statusRes = await fetch(`${baseUrl}/api/antigravity/status`, { headers });
    assert.equal(statusRes.status, 200);
    const statusJson = await statusRes.json();
    assert.equal(statusJson.connected, true);
    assert.equal(statusJson.mode, 'direct');

    const genRes = await fetch(`${baseUrl}/api/designs/generate`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        prompt: 'Arte de futebol Flamengo com fogo',
        formatKey: 'card_square',
        style: 'sport_epic',
        engineMode: 'antigravity-agent'
      })
    });
    assert.equal(genRes.status, 202);
    const genBody = await genRes.json();
    assert.equal(genBody.job.status, 'processing');
    assert.equal(genBody.job.conversationId, 'conv-mock-123');
    const jobId = genBody.job.id;

    const createCall = receivedCalls.find((c) => c.url.endsWith('/CreateConversation'));
    assert.ok(createCall);
    assert.equal(createCall.csrf, 'mock-csrf-token-xyz');
    const missionText = createCall.body.prompt[0].text;
    assert.ok(missionText.includes('Arte de futebol Flamengo com fogo'));
    assert.ok(missionText.includes(`${jobId}.png`));

    // Simulate Antigravity finishing and saving PNG + manifest JSON
    const onePxPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64'
    );
    fs.writeFileSync(path.join(generatedDir, `${jobId}.png`), onePxPng);
    fs.writeFileSync(
      path.join(generatedDir, `${jobId}.json`),
      JSON.stringify({
        jobId,
        status: 'completed',
        title: 'Flamengo Fogo',
        prompt: 'Arte de futebol Flamengo com fogo',
        width: 1080,
        height: 1080,
        imageFile: `${jobId}.png`
      })
    );

    const readyRes = await fetch(`${baseUrl}/api/designs/${genBody.design.id}`, { headers });
    assert.equal(readyRes.status, 200);
    const readyBody = await readyRes.json();
    assert.equal(readyBody.design.status, 'ready');
    assert.equal(readyBody.design.engineUsed, 'antigravity-agent');
    assert.equal(readyBody.design.title, 'Flamengo Fogo');
    assert.equal(readyBody.design.scene.layers[0].src, `./generated/${jobId}.png`);

    const imgRes = await fetch(`${baseUrl}/generated/${jobId}.png`);
    assert.equal(imgRes.status, 200);
    assert.equal(imgRes.headers.get('cache-control'), 'no-store');
  } finally {
    await app.close();
    await new Promise((resolve) => mockLs.close(resolve));
    fs.rmSync(tmpPublic, { recursive: true, force: true });
  }
});
