import test from 'node:test';
import assert from 'node:assert/strict';
import { generateAnimatedAd, refineAnimatedAd } from '../../src/modules/video/motionAdDirector.js';

test('generateAnimatedAd creates choreographed 2D motion ad with PT-BR narration for sports, food, and corporate prompts', () => {
  const sports = generateAnimatedAd({
    prompt: 'Crie um anúncio 2D de futebol com 30% OFF para a Arena FC',
    durationSec: 15,
    aspectRatio: '16:9'
  });
  assert.equal(sports.script.domain, 'sports');
  assert.equal(sports.script.scenes.length, 4);
  assert.equal(sports.tracks.length, 3);
  assert.equal(sports.script.musicMood, 'energetic_beat');
  assert.ok(sports.script.scenes.every((s) => s.narration && s.narration.length > 10));
  assert.ok(sports.script.scenes.every((s) => s.visualPrompt && s.visualPrompt.includes('NO TEXT')));
  assert.ok(sports.script.scenes.every((s) => ['push_in', 'pan_right', 'pull_out', 'pan_left'].includes(s.cameraMotion)));

  const food = generateAnimatedAd({
    prompt: 'Anúncio para Burger Prime com 20% OFF no delivery',
    durationSec: 10,
    aspectRatio: '9:16'
  });
  assert.equal(food.script.domain, 'food');
  assert.equal(food.script.scenes.length, 3);
  assert.equal(food.script.aspectRatio, '9:16');

  const corp = generateAnimatedAd({
    prompt: 'Vídeo corporativo minimalista para empresa de consultoria',
    durationSec: 15,
    aspectRatio: '16:9'
  });
  assert.equal(corp.script.domain, 'corporate');
  assert.equal(corp.script.musicMood, 'corporate_clean');
});

test('refineAnimatedAd applies targeted color, duration, voice, headline, and add-scene changes', () => {
  const initial = generateAnimatedAd({
    prompt: 'Anúncio para Loja Tech',
    durationSec: 15,
    aspectRatio: '16:9'
  });

  const step1 = refineAnimatedAd({
    currentTimeline: { script: initial.script, tracks: initial.tracks },
    instruction: 'Muda para vermelho, voz masculina, duração 10s, cena 1 "OFERTA HOJE"'
  });
  assert.equal(step1.script.palette.accent, '#ef4444');
  assert.equal(step1.script.voiceId, 'pt-BR-AntonioNeural');
  assert.equal(step1.voiceChanged, true);
  assert.equal(step1.script.scenes[0].headline, 'OFERTA HOJE');
  assert.equal(step1.changedSceneIds.length, initial.script.scenes.length);

  const step2 = refineAnimatedAd({
    currentTimeline: { script: step1.script, tracks: step1.tracks },
    instruction: 'Adicione uma cena sobre Entrega grátis em todo o Brasil'
  });
  assert.equal(step2.script.scenes.length, initial.script.scenes.length + 1);
  assert.equal(step2.changedSceneIds.length, 1);
});
