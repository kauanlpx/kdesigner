import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { createApp } from '../../src/app.js';
import { loadConfig } from '../../src/config.js';
import { validateAndSanitizeScene } from '../../src/services/sceneValidator.js';

async function startTestServer() {
  const config = loadConfig({
    PORT: '0',
    DB_PATH: ':memory:',
    NODE_ENV: 'test',
    SESSION_SECRET: 'test-security-secret-with-more-than-32-chars-987654'
  });
  const app = createApp(config);
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const address = app.server.address();
  return { app, port: address.port, baseUrl: `http://127.0.0.1:${address.port}` };
}

test('Security headers, unauthenticated blocking, path traversal rejection, and payload limit', async () => {
  const { app, port, baseUrl } = await startTestServer();
  try {
    // 1. Security headers on HTML root
    const rootRes = await fetch(`${baseUrl}/`);
    assert.equal(rootRes.status, 200);
    assert.equal(rootRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(rootRes.headers.get('x-frame-options'), 'DENY');
    assert.ok((rootRes.headers.get('content-security-policy') || '').includes("object-src 'none'"));

    // 2. Unauthenticated API access must return 401
    const unauthRes = await fetch(`${baseUrl}/api/designs`);
    assert.equal(unauthRes.status, 401);

    // 3. Invalid Bridge Token must return 401
    const badBridge = await fetch(`${baseUrl}/api/bridge/jobs/pending`, {
      headers: { 'X-Antigravity-Token': 'kd_agy_invalid_token_12345' }
    });
    assert.equal(badBridge.status, 401);

    // 4. Raw socket path traversal attempt must not return package.json or server source
    const rawResponse = await new Promise((resolve, reject) => {
      const sock = net.createConnection(port, '127.0.0.1', () => {
        sock.write('GET /../package.json HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n');
      });
      let data = '';
      sock.on('data', (chunk) => { data += chunk.toString('utf8'); });
      sock.on('end', () => resolve(data));
      sock.on('error', reject);
    });
    assert.ok(rawResponse.startsWith('HTTP/1.1 404'));
    assert.equal(rawResponse.includes('"kdesigner"'), false);

    // 5. Oversized JSON payload returns 413
    const hugePrompt = 'a'.repeat(300_000);
    const largeRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'a@b.com', password: hugePrompt })
    });
    assert.equal(largeRes.status, 413);
  } finally {
    await app.close();
  }
});

test('Scene validator blocks SVG data URIs, javascript URIs, and unsafe CSS colors', () => {
  assert.throws(() => {
    validateAndSanitizeScene({
      width: 1080,
      height: 1080,
      layers: [{ id: 'img1', type: 'image', src: 'data:image/svg+xml;base64,PHN2Zz4=' }]
    });
  });

  assert.throws(() => {
    validateAndSanitizeScene({
      width: 1080,
      height: 1080,
      layers: [{ id: 'img2', type: 'image', src: 'javascript:alert(1)' }]
    });
  });

  const sanitized = validateAndSanitizeScene({
    width: 1080,
    height: 1080,
    theme: { palette: { primary: 'url(javascript:alert(1))' } },
    layers: [{ id: 's1', type: 'shape', fill: 'expression(alert(1))' }]
  });
  assert.equal(sanitized.theme.palette.primary, '#22c55e');
  assert.equal(sanitized.layers[0].fill, 'rgba(255,255,255,0.08)');

  // Allow safe relative generated image & upload paths
  const withGen = validateAndSanitizeScene({
    width: 1080,
    height: 1080,
    layers: [{ id: 'ag1', type: 'image', src: './generated/art_123456.png', x: 540, y: 540, width: 1080, height: 1080 }]
  });
  assert.equal(withGen.layers[0].src, './generated/art_123456.png');

  const withUpload = validateAndSanitizeScene({
    width: 1080,
    height: 1080,
    layers: [{ id: 'up1', type: 'image', src: './generated/uploads/photo_1234.jpg', x: 540, y: 540, width: 1080, height: 1080 }]
  });
  assert.equal(withUpload.layers[0].src, './generated/uploads/photo_1234.jpg');

  // Block path traversal and SVG under generated/
  assert.throws(() => {
    validateAndSanitizeScene({
      width: 1080,
      height: 1080,
      layers: [{ id: 'ag2', type: 'image', src: './generated/../../secret.png' }]
    });
  });

  assert.throws(() => {
    validateAndSanitizeScene({
      width: 1080,
      height: 1080,
      layers: [{ id: 'ag3', type: 'image', src: './generated/bad.svg' }]
    });
  });
});

test('Provider capabilities never leak secret API keys and platform resources enforce tenant isolation', async () => {
  const secretKey = 'sk-test-ultra-secret-value-never-leak';
  const config = loadConfig({
    PORT: '0',
    DB_PATH: ':memory:',
    NODE_ENV: 'test',
    OPENAI_API_KEY: secretKey,
    SESSION_SECRET: 'test-security-secret-with-more-than-32-chars-987654'
  });
  const app = createApp(config);
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${app.server.address().port}`;
  try {
    const regA = await (await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Alice', email: 'alice@sec.test', password: 'Password123!' })
    })).json();
    const regB = await (await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Bob', email: 'bob@sec.test', password: 'Password123!' })
    })).json();

    const hA = { 'Content-Type': 'application/json', Authorization: `Bearer ${regA.token}` };
    const hB = { 'Content-Type': 'application/json', Authorization: `Bearer ${regB.token}` };

    const provRaw = await (await fetch(`${baseUrl}/api/v1/providers`, { headers: hA })).text();
    assert.equal(provRaw.includes(secretKey), false);
    assert.equal(provRaw.includes('sk-test'), false);

    const { project } = await (await fetch(`${baseUrl}/api/v1/projects`, {
      method: 'POST',
      headers: hA,
      body: JSON.stringify({ name: 'Projeto Privado Alice', projectType: 'design' })
    })).json();

    const resB = await fetch(`${baseUrl}/api/v1/projects/${project.id}`, { headers: hB });
    assert.equal(resB.status, 403);
  } finally {
    await app.close();
  }
});
