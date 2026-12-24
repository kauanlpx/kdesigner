import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../../src/db/connection.js';
import { runMigrations } from '../../src/db/migrator.js';
import { analyzeRequest, buildVideoScript, createCategory, detectFormatFromPrompt, listCategories } from '../../src/modules/prompting/promptDirector.js';

test('PromptDirector detects explicit aspect ratio from prompt and enriches short commercial briefs', () => {
  assert.equal(detectFormatFromPrompt('Arte para Instagram Stories 9:16'), 'story_vertical');
  assert.equal(detectFormatFromPrompt('Formato vertical 4:5 para feed'), 'post_portrait');
  assert.equal(detectFormatFromPrompt('Banner horizontal 16:9 widescreen'), 'banner_wide');
  assert.equal(detectFormatFromPrompt('Card quadrado 1:1'), 'card_square');
  assert.equal(detectFormatFromPrompt('Arte comercial simples'), null);

  const db = openDatabase(':memory:');
  try {
    runMigrations(db);
    const pizza = analyzeRequest(db, {
      prompt: 'Crie uma arte comercial para a empresa Pizzaria Aruanã, simples e moderna',
      formatKey: 'card_square'
    });
    assert.ok(pizza.professionalPrompt.includes('AUTOMATIC AGENCY ART DIRECTION ENRICHMENT'));
    assert.ok(pizza.professionalPrompt.includes('Pizzaria Aruanã'));
    assert.ok(pizza.professionalPrompt.includes('pizza'));
    assert.ok(pizza.directorSummary && pizza.directorSummary.includes('Pizzaria Aruanã'));

    const story = analyzeRequest(db, {
      prompt: 'Crie uma arte para Instagram Stories (formato vertical 9:16 — 1080x1920) de Ano Novo',
      formatKey: 'card_square'
    });
    assert.equal(story.format.key, 'story_vertical');
    assert.equal(story.format.width, 1080);
    assert.equal(story.format.height, 1920);
  } finally {
    db.close();
  }
});

test('PromptDirector builds agency-grade art direction for sports card and respects minimalist restraint', () => {
  const db = openDatabase(':memory:');
  try {
    runMigrations(db);

    const sports = analyzeRequest(db, {
      prompt: 'Crie um card de futebol extremamente realista com jogador em destaque e estádio lotado'
    });
    assert.equal(sports.intent, 'generate_image');
    assert.equal(sports.category.key, 'sports_card');
    assert.equal(sports.aesthetic, 'sport_epic');
    assert.ok(sports.professionalPrompt.includes('stadium rim lighting'));
    assert.ok(sports.professionalPrompt.includes('NEGATIVE QUALITY CONSTRAINTS'));

    const corp = analyzeRequest(db, {
      prompt: 'Banner corporativo minimalista para apresentação executiva'
    });
    assert.equal(corp.aesthetic, 'minimalist');
    assert.ok(corp.professionalPrompt.includes('Restraint Directive'));
    assert.ok(corp.professionalPrompt.includes('Do NOT add gratuitous particles'));
  } finally {
    db.close();
  }
});

test('PromptDirector enforces preservation rules on localized & masked edits and carries project context', () => {
  const db = openDatabase(':memory:');
  try {
    runMigrations(db);
    const brief = analyzeRequest(db, {
      prompt: 'Agora deixe o jogador maior e adicione uma iluminação roxa atrás preservando o rosto',
      hasExistingImage: true,
      hasMask: true,
      projectContextMessages: [{ role: 'user', content: 'Crie uma arte para partida de futebol' }]
    });
    assert.equal(brief.intent, 'inpaint_mask');
    assert.ok(brief.professionalPrompt.includes('PRESERVATION CONSTRAINTS'));
    assert.ok(brief.professionalPrompt.includes('ONLY inside the painted mask region'));
    assert.ok(brief.professionalPrompt.includes('PROJECT CONVERSATION CONTEXT'));
  } finally {
    db.close();
  }
});

test('PromptDirector supports adding extensible categories dynamically and generating video scripts', () => {
  const db = openDatabase(':memory:');
  try {
    runMigrations(db);
    const created = createCategory(db, {
      key: 'automotive_ad',
      name: 'Automotivo Publicitário',
      description: 'Fotografia publicitária de veículos',
      defaultFormat: 'banner_wide',
      defaultAesthetic: 'cinematic'
    });
    assert.equal(created.key, 'automotive_ad');
    assert.ok(listCategories(db).some((c) => c.key === 'automotive_ad'));

    const vid = buildVideoScript({ prompt: 'Vídeo publicitário de 15s para empresa de tecnologia', durationSec: 15, aspectRatio: '16:9' });
    assert.equal(vid.script.scenes.length, 4);
    assert.equal(vid.tracks.length, 3);
    assert.equal(vid.tracks[0].type, 'video');
    assert.equal(vid.tracks[1].type, 'captions');
    assert.equal(vid.tracks[2].type, 'audio');
  } finally {
    db.close();
  }
});
