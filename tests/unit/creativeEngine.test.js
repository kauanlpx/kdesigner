import test from 'node:test';
import assert from 'node:assert/strict';
import { detectCategory, generateLocalScene, refineLocalScene } from '../../src/services/creativeEngine.js';
import { validateAndSanitizeScene } from '../../src/services/sceneValidator.js';
import { renderSceneToSvg } from '../../src/services/svgRenderer.js';

test('detectCategory identifies football, promo, tech, event, and food prompts', () => {
  assert.equal(detectCategory('Ah eu quero uma arte de futebol para Flamengo x Palmeiras'), 'football');
  assert.equal(detectCategory('Card promocional com 50% OFF'), 'promo');
  assert.equal(detectCategory('Banner lançamento software IA'), 'tech');
  assert.equal(detectCategory('Flyer de show e festival sábado'), 'event');
  assert.equal(detectCategory('Cardápio de burger artesanal'), 'food');
});

test('generateLocalScene creates valid football art with pitch_lines and teams title', () => {
  const scene = generateLocalScene({
    prompt: 'Quero uma arte de futebol Flamengo x Palmeiras às 21h30',
    formatKey: 'card_square',
    style: 'sport_epic'
  });

  assert.equal(scene.width, 1080);
  assert.equal(scene.height, 1080);
  assert.equal(scene.theme.category, 'football');
  assert.equal(scene.background.pattern, 'pitch_lines');

  const titleLayer = scene.layers.find((l) => l.id === 'layer-title');
  assert.ok(titleLayer);
  assert.match(titleLayer.text, /FLAMENGO X PALMEIRAS/);

  const svg = renderSceneToSvg(scene);
  assert.ok(svg.startsWith('<?xml version="1.0"'));
  assert.ok(svg.includes('FLAMENGO X PALMEIRAS'));
});

test('generateLocalScene supports all 4 aspect ratios', () => {
  const expected = {
    card_square: [1080, 1080],
    post_portrait: [1080, 1350],
    story_vertical: [1080, 1920],
    banner_wide: [1920, 1080]
  };
  for (const [formatKey, [w, h]] of Object.entries(expected)) {
    const scene = generateLocalScene({ prompt: 'Card de lançamento tech', formatKey });
    assert.equal(scene.width, w);
    assert.equal(scene.height, h);
  }
});

test('refineLocalScene updates palette colors and headline safely', () => {
  const base = generateLocalScene({ prompt: 'Arte de futebol', formatKey: 'card_square' });
  const refined = refineLocalScene(base, 'Muda para vermelho e preto e coloca título para "FINAL DO CAMPEONATO"');

  assert.equal(refined.theme.palette.primary, '#ef4444');
  const titleLayer = refined.layers.find((l) => l.id === 'layer-title');
  assert.equal(titleLayer.text, 'FINAL DO CAMPEONATO');
});

test('renderSceneToSvg XML-escapes special characters to prevent SVG markup injection', () => {
  const scene = validateAndSanitizeScene({
    width: 1080,
    height: 1080,
    layers: [
      {
        id: 't1',
        type: 'text',
        text: '<script>alert(1)</script> & "test"',
        x: 540,
        y: 540,
        width: 800,
        height: 120
      }
    ]
  });

  const svg = renderSceneToSvg(scene);
  assert.equal(svg.includes('<script>'), false);
  assert.ok(svg.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
});
