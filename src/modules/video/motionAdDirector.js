/**
 * 2D Animated Advertising Video Director & Conversational Refinement Engine.
 * Turns plain-language Portuguese ad requests into choreographed multi-scene 2D
 * motion graphics timelines with synchronized narration copy, color palettes,
 * transitions, music moods, and targeted natural-language refinement support.
 */

const DOMAIN_CONFIGS = {
  sports: {
    keywords: ['futebol', 'esporte', 'jogo', 'estádio', 'estadio', 'atleta', 'campeonato', 'gol', 'academia', 'fitness', 'treino', 'corrida', 'flamengo', 'palmeiras', 'corinthians'],
    palette: { bgStart: '#03150b', bgEnd: '#09311d', accent: '#22c55e', accent2: '#facc15', text: '#ffffff', muted: '#d1fae5' },
    motionGraphic: 'sports_emblem',
    musicMood: 'energetic_beat',
    badge: 'ALTA PERFORMANCE',
    cta: 'GARANTA O SEU AGORA'
  },
  food: {
    keywords: ['burger', 'hambúrguer', 'hamburguer', 'pizza', 'comida', 'restaurante', 'lanche', 'açaí', 'acai', 'delivery', 'café', 'cafe', 'doce', 'padaria', 'sushi', 'cardápio'],
    palette: { bgStart: '#1f0d04', bgEnd: '#4a1d06', accent: '#f97316', accent2: '#facc15', text: '#fffbeb', muted: '#fde68a' },
    motionGraphic: 'food_sizzle',
    musicMood: 'lofi_warm',
    badge: 'SABOR IRRESISTÍVEL',
    cta: 'PEÇA PELO DELIVERY'
  },
  promo: {
    keywords: ['promo', 'promoção', 'promocao', 'oferta', 'desconto', 'off', 'black friday', 'queima', 'cupom', 'liquidação', 'loja', 'compre'],
    palette: { bgStart: '#1c050a', bgEnd: '#4c0519', accent: '#f43f5e', accent2: '#fde047', text: '#ffffff', muted: '#fecdd3' },
    motionGraphic: 'promo_tag',
    musicMood: 'energetic_beat',
    badge: 'OFERTA RELÂMPAGO',
    cta: 'APROVEITE HOJE'
  },
  tech: {
    keywords: ['tech', 'software', 'app', 'saas', 'ia', 'ai', 'sistema', 'startup', 'plataforma', 'digital', 'automação', 'antigravity', 'kdesigner', 'celular'],
    palette: { bgStart: '#030816', bgEnd: '#0d1f3c', accent: '#06b6d4', accent2: '#38bdf8', text: '#f8fafc', muted: '#bae6fd' },
    motionGraphic: 'tech_orbit',
    musicMood: 'cinematic_pulse',
    badge: 'INOVAÇÃO & AI',
    cta: 'TESTE GRÁTIS AGORA'
  },
  event: {
    keywords: ['evento', 'show', 'festa', 'festival', 'palestra', 'workshop', 'ingresso', 'música', 'musica', 'dj', 'curso', 'lançamento', 'lancamento'],
    palette: { bgStart: '#120524', bgEnd: '#2e1065', accent: '#a855f7', accent2: '#f472b6', text: '#ffffff', muted: '#e9d5ff' },
    motionGraphic: 'equalizer_bars',
    musicMood: 'energetic_beat',
    badge: 'EDIÇÃO LIMITADA',
    cta: 'GARANTA SUA VAGA'
  },
  luxury: {
    keywords: ['luxo', 'premium', 'perfume', 'relógio', 'relogio', 'joia', 'imóvel', 'imovel', 'hotel', 'carro', 'clínica', 'clinica', 'estética', 'estetica', 'beleza'],
    palette: { bgStart: '#09090b', bgEnd: '#1f190a', accent: '#d4af37', accent2: '#fef08a', text: '#fafafa', muted: '#e5e7eb' },
    motionGraphic: 'luxury_frame',
    musicMood: 'cinematic_pulse',
    badge: 'EXCLUSIVIDADE',
    cta: 'AGENDE AGORA'
  },
  corporate: {
    keywords: ['empresa', 'corporativo', 'consultoria', 'escritório', 'advocacia', 'contabilidade', 'b2b', 'serviço', 'servico', 'agência', 'agencia', 'minimalista'],
    palette: { bgStart: '#0a0f1a', bgEnd: '#1e293b', accent: '#38bdf8', accent2: '#94a3b8', text: '#f8fafc', muted: '#cbd5e1' },
    motionGraphic: 'minimal_grid',
    musicMood: 'corporate_clean',
    badge: 'SOLUÇÃO PROFISSIONAL',
    cta: 'FALE COM UM ESPECIALISTA'
  }
};

const PALETTE_OVERRIDES = [
  { keywords: ['vermelho', 'red', 'rubro', 'fogo'], palette: { bgStart: '#1f0606', bgEnd: '#450a0a', accent: '#ef4444', accent2: '#fde047', text: '#ffffff', muted: '#fecaca' } },
  { keywords: ['azul', 'blue', 'ciano', 'cyan', 'neon'], palette: { bgStart: '#030c1d', bgEnd: '#0f294a', accent: '#06b6d4', accent2: '#60a5fa', text: '#f8fafc', muted: '#bae6fd' } },
  { keywords: ['verde', 'green', 'esmeralda'], palette: { bgStart: '#03150b', bgEnd: '#0b3820', accent: '#22c55e', accent2: '#facc15', text: '#ffffff', muted: '#bbf7d0' } },
  { keywords: ['roxo', 'purple', 'violeta', 'lilás', 'lilas'], palette: { bgStart: '#120524', bgEnd: '#3b0764', accent: '#a855f7', accent2: '#f472b6', text: '#ffffff', muted: '#e9d5ff' } },
  { keywords: ['dourado', 'ouro', 'gold', 'luxo'], palette: { bgStart: '#09090b', bgEnd: '#27200c', accent: '#d4af37', accent2: '#fef08a', text: '#fafafa', muted: '#fef3c7' } },
  { keywords: ['laranja', 'orange'], palette: { bgStart: '#1c0a04', bgEnd: '#431407', accent: '#f97316', accent2: '#fde047', text: '#fff7ed', muted: '#fed7aa' } },
  { keywords: ['claro', 'branco', 'light', 'clean'], palette: { bgStart: '#f8fafc', bgEnd: '#e2e8f0', accent: '#0284c7', accent2: '#0f172a', text: '#0f172a', muted: '#334155' } },
  { keywords: ['escuro', 'dark', 'preto'], palette: { bgStart: '#05070b', bgEnd: '#111827', accent: '#22c55e', accent2: '#38bdf8', text: '#ffffff', muted: '#cbd5e1' } }
];

function detectDomain(prompt) {
  const lower = String(prompt || '').toLowerCase();
  for (const [key, cfg] of Object.entries(DOMAIN_CONFIGS)) {
    const matched = cfg.keywords.some((kw) => {
      if (kw.length <= 2) {
        return new RegExp(`\\b${kw}\\b`, 'i').test(lower);
      }
      return lower.includes(kw);
    });
    if (matched) {
      return key;
    }
  }
  return 'tech';
}

function extractOfferAndBrand(prompt, explicitBrand = '') {
  const clean = String(prompt || '').trim();
  const discountMatch = clean.match(/(\d{1,3}\s*%\s*(?:off|de\s+desconto)?)/i);
  const priceMatch = clean.match(/(?:R\$\s*\d+(?:[.,]\d{2})?)/i);
  const offer = discountMatch ? discountMatch[1].toUpperCase() : priceMatch ? priceMatch[0].toUpperCase() : null;

  let brand = String(explicitBrand || '').trim();
  if (!brand) {
    const brandMatch = clean.match(/(?:para|da|do|de|marca|empresa|loja|app)\s+["“']?([A-ZÀ-Ÿ][A-Za-zÀ-ÿ0-9\s&.-]{2,26})["”']?/);
    if (brandMatch) {
      brand = brandMatch[1].replace(/\s+(?:com|em|para|de|que|hoje|e)\b.*$/i, '').trim();
    }
  }
  if (!brand) {
    const stripped = clean
      .replace(/^(crie|cria|faz|faça|faca|gere|gera|quero)\s+(um\s+)?(an[uú]ncio|v[ií]deo|comercial|reel)(\s+animado|\s+2d|\s+publicit[aá]rio)?(\s+de|\s+para|\s+sobre)?\s*/i, '')
      .replace(/[.!?]+$/, '')
      .trim();
    brand = stripped.split(/\s+/).slice(0, 3).join(' ').slice(0, 28) || 'SUA MARCA';
  }

  return { brand: brand.toUpperCase(), offer };
}

const CAMERA_MOTIONS = ['push_in', 'pan_right', 'pull_out', 'pan_left', 'push_in'];

const DOMAIN_CINEMATOGRAPHY = {
  food: [
    'Dramatic dark-studio macro close-up hero photograph of the signature dish/pizza with luscious melted cheese stretch or rising steam, warm sculpted key light, deep matte black background, 85mm f/2.0 lens.',
    'Authentic artisan kitchen action photograph showing warm glowing wood-fired oven flames and fresh gourmet ingredients in crisp focus, cinematic amber lighting, shallow depth of field.',
    'Inviting overhead-angled gourmet spread on dark rustic wood table with warm golden bokeh lights, rich food textures, mouthwatering editorial food magazine lighting.',
    'Sleek minimalist matte dark studio backdrop with subtle warm amber rim glow radiating from lower center, clean generous negative space for closing brand lockup and call-to-action.'
  ],
  sports: [
    'Epic stadium tunnel/pitch hero photograph of an athlete in motion silhouette under blazing stadium floodlights, subtle volumetric mist and turf texture, anamorphic lens flare.',
    'Dynamic low-angle close-up sports action shot with intense dramatic rim lighting, razor-sharp water droplets or dust particles frozen mid-air, high-contrast commercial sports grade.',
    'Wide cinematic arena atmosphere shot with packed stadium bokeh lights, moody deep emerald/obsidian contrast, authentic film grain.',
    'Clean dark architectural stadium light-beam backdrop with subtle glowing turf horizon and open center negative space for closing brand lockup.'
  ],
  promo: [
    'High-impact luxury commercial studio backdrop with sculpted dramatic crimson/amber directional light shafts, glossy dark reflective podium, refined atmospheric mist.',
    'Sleek dynamic studio product-stage composition with sweeping light ribbons, crisp specular highlights, deep dark contrast and clean copy zone.',
    'Editorial retail campaign environment photograph with shallow depth of field, warm glowing storefront bokeh, sophisticated dark moody palette.',
    'Minimalist dark matte spotlight stage centered for a bold final offer lockup and pulsing call-to-action.'
  ],
  tech: [
    'Sleek industrial sci-fi studio still life featuring frosted glass prisms and brushed dark titanium surfaces with subtle cyan directional light refraction, 50mm lens.',
    'Minimalist futuristic architectural interior with diffused volumetric daylight shafts across dark obsidian concrete and sleek glass planes.',
    'Macro photograph of precision anodized aluminum and glowing optical fiber lines with shallow depth of field and refined cool color grading.',
    'Clean dark obsidian gradient studio backdrop with soft controlled cyan horizon glow and wide open negative space for brand lockup.'
  ],
  event: [
    'Cinematic live concert/event stage photograph with dramatic volumetric purple and magenta light beams cutting through subtle haze, crowd bokeh silhouette.',
    'High-energy DJ/speaker stage atmosphere shot with refined metallic spotlight reflections, anamorphic cinema lens depth, crisp grain.',
    'Moody luxury nightlife architectural environment with warm amber and violet rim lighting, rich shadow depth.',
    'Dark atmospheric stage backdrop bathed in soft spotlight beams with generous clean central negative space for event brand closing.'
  ],
  luxury: [
    'Ultra-premium luxury campaign still-life photograph on honed black marble pedestal with sculpted softbox strip reflections and subtle warm champagne glow.',
    'Macro editorial texture detail shot of brushed brass, fine leather, or crystal glass catching golden rim light, shallow depth of field.',
    'Minimalist high-fashion penthouse interior at golden hour with dramatic long shadows and refined quiet-luxury aesthetic.',
    'Serene matte charcoal and warm champagne light-gradient studio backdrop with ample negative space for final brand signature.'
  ],
  corporate: [
    'Modern executive glass skyscraper architecture interior flooded with crisp morning sunlight, serene neutral slate tones, Architectural Digest framing.',
    'Clean minimalist boardroom or creative studio workspace detail shot with warm wood, brushed steel, and soft shallow depth of field.',
    'Wide aerial-perspective modern city skyline at blue hour with refined cool corporate color grading and balanced negative space.',
    'Minimalist slate-navy architectural light-gradient backdrop with subtle clean sheen for closing brand lockup.'
  ]
};

function buildSceneVisualPrompt({ prompt, domain, index, aspectRatio, style }) {
  const templates = DOMAIN_CINEMATOGRAPHY[domain] || DOMAIN_CINEMATOGRAPHY.tech;
  const baseShot = templates[Math.min(index, templates.length - 1)];
  return [
    `[CINEMATIC VIDEO FRAME — SCENE ${index + 1} | ${aspectRatio} | STYLE: ${style}]`,
    `Context subject from commercial brief: "${String(prompt || '').trim().slice(0, 220)}"`,
    `Shot direction: ${baseShot}`,
    `Quality: Photorealistic feature-film commercial cinematography, authentic lens optics, refined color grading, crisp lighting and realistic textures.`,
    `STRICT RULE: NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO TYPOGRAPHY anywhere in the image. Pure clean scene photography with balanced negative space for animated motion graphics overlay.`
  ].join('\n');
}

function recalculateTimeline(scenes, tracks) {
  let cursor = 0;
  for (let i = 0; i < scenes.length; i += 1) {
    const s = scenes[i];
    s.index = i + 1;
    s.startSec = Number(cursor.toFixed(2));
    s.durationSec = Math.max(1, Number(Number(s.durationSec || 3.5).toFixed(2)));
    cursor += s.durationSec;
  }
  const totalSec = Number(cursor.toFixed(2));

  const videoClips = scenes.map((s) => ({
    id: `clip-${s.id}`,
    sceneId: s.id,
    label: s.title,
    startSec: s.startSec,
    durationSec: s.durationSec,
    speed: s.speed || 1,
    transition: s.transition || 'fade',
    animationStyle: s.animationStyle || 'kinetic_split',
    cameraMotion: s.cameraMotion || 'push_in',
    sourceUrl: s.backgroundImageUrl || null,
    visualStatus: s.visualStatus || (s.backgroundImageUrl ? 'ready' : 'idle'),
    status: s.visualStatus === 'generating' ? 'generating' : 'ready'
  }));

  const captionClips = scenes.map((s) => ({
    id: `cap-${s.id}`,
    sceneId: s.id,
    label: s.headline,
    text: s.narration,
    startSec: s.startSec,
    durationSec: s.durationSec
  }));

  const audioClips = scenes.map((s) => ({
    id: `aud-${s.id}`,
    sceneId: s.id,
    label: `Voz — ${s.title}`,
    startSec: s.startSec,
    durationSec: s.durationSec,
    volume: 1,
    sourceUrl: s.audioUrl || null,
    status: s.audioUrl ? 'ready' : 'pending_generation'
  }));

  const nextTracks = [
    { id: 'track-video-1', type: 'video', name: 'Cenas 2D Animadas', muted: false, clips: videoClips },
    { id: 'track-caption-1', type: 'captions', name: 'Legendas Sincronizadas', muted: false, clips: captionClips },
    { id: 'track-audio-1', type: 'audio', name: 'Narração PT-BR', muted: false, clips: audioClips }
  ];

  // Preserve muted flags from prior tracks if provided
  if (Array.isArray(tracks)) {
    for (const nt of nextTracks) {
      const old = tracks.find((t) => t.id === nt.id || t.type === nt.type);
      if (old && typeof old.muted === 'boolean') nt.muted = old.muted;
    }
  }

  return { totalSec, tracks: nextTracks };
}

/**
 * Generates a complete, playable 2D animated ad timeline + PT-BR voiceover script.
 */
export function generateAnimatedAd({
  prompt,
  durationSec = 15,
  aspectRatio = '16:9',
  style = 'commercial',
  voiceId = 'pt-BR-ThalitaMultilingualNeural',
  voiceEngine = 'neural',
  brandName = ''
}) {
  const cleanPrompt = String(prompt || '').trim();
  const totalRequested = Math.min(60, Math.max(8, Number(durationSec) || 15));
  const domain = detectDomain(cleanPrompt);
  const cfg = DOMAIN_CONFIGS[domain] || DOMAIN_CONFIGS.tech;
  const { brand, offer } = extractOfferAndBrand(cleanPrompt, brandName);

  const palette = { ...cfg.palette };
  // Apply color override if explicitly mentioned in initial prompt
  const lower = cleanPrompt.toLowerCase();
  for (const ov of PALETTE_OVERRIDES) {
    if (ov.keywords.some((kw) => lower.includes(kw))) {
      Object.assign(palette, ov.palette);
      break;
    }
  }

  const sceneCount = totalRequested <= 10 ? 3 : totalRequested <= 22 ? 4 : 5;
  const perScene = Number((totalRequested / sceneCount).toFixed(2));

  const templateScenes = [
    {
      title: 'Abertura de Impacto',
      animationStyle: 'kinetic_split',
      transition: 'zoom_blur',
      badge: cfg.badge,
      headline: brand,
      subheadline: offer ? `EDIÇÃO ESPECIAL • ${offer}` : 'QUALIDADE QUE TRANSFORMA RESULTADOS',
      cta: '',
      narration: `Chegou o momento de conhecer ${brand.toLowerCase()}. Uma experiência feita para quem exige alto nível.`
    },
    {
      title: 'Benefício Principal',
      animationStyle: 'hero_zoom',
      transition: 'slide_left',
      badge: 'DESTAQUE',
      headline: offer || 'RESULTADO IMEDIATO',
      subheadline: cleanPrompt.length > 18 ? cleanPrompt.slice(0, 72) : 'Tecnologia, acabamento e impacto real em cada detalhe.',
      cta: '',
      narration: offer
        ? `Aproveite agora condições exclusivas com ${offer.toLowerCase()} por tempo limitado.`
        : `Cada detalhe foi pensado para entregar performance, estilo e confiança desde o primeiro segundo.`
    },
    {
      title: 'Diferenciais & Prova',
      animationStyle: 'feature_cards',
      transition: 'wipe_diagonal',
      badge: 'POR QUE ESCOLHER',
      headline: 'DESIGN & PERFORMANCE',
      subheadline: 'AGILIDADE • QUALIDADE • CONFIANÇA',
      cta: '',
      narration: `Mais rapidez, visual marcante e a qualidade que o seu público reconhece na hora.`
    },
    {
      title: 'Chamada Final (CTA)',
      animationStyle: 'brand_lockup',
      transition: 'fade',
      badge: brand,
      headline: cfg.cta,
      subheadline: offer ? `${brand} • ${offer} SOMENTE HOJE` : `${brand} • ACESSE AGORA`,
      cta: cfg.cta,
      narration: `Não deixe passar. ${cfg.cta.toLowerCase()} com ${brand.toLowerCase()}!`
    }
  ];

  const chosen = sceneCount === 3
    ? [templateScenes[0], templateScenes[1], templateScenes[3]]
    : sceneCount === 5
      ? [
          templateScenes[0],
          templateScenes[1],
          { ...templateScenes[2], title: 'Experiência Completa', headline: 'FEITO PARA VOCÊ', subheadline: 'ALTO IMPACTO EM CADA CENA', narration: `Pensado para chamar atenção e converter em qualquer plataforma.` },
          templateScenes[2],
          templateScenes[3]
        ]
      : templateScenes;

  const resolvedAspect = ['16:9', '9:16', '1:1', '4:5'].includes(aspectRatio) ? aspectRatio : '16:9';
  const scenes = chosen.map((s, idx) => ({
    id: `scene-${idx + 1}`,
    index: idx + 1,
    title: s.title,
    startSec: Number((idx * perScene).toFixed(2)),
    durationSec: perScene,
    speed: 1,
    transition: s.transition,
    animationStyle: s.animationStyle,
    cameraMotion: CAMERA_MOTIONS[idx % CAMERA_MOTIONS.length],
    motionGraphic: cfg.motionGraphic,
    badge: s.badge,
    headline: s.headline,
    subheadline: s.subheadline,
    cta: s.cta,
    narration: s.narration,
    visualPrompt: buildSceneVisualPrompt({ prompt: cleanPrompt, domain, index: idx, aspectRatio: resolvedAspect, style: style || 'commercial' }),
    visualJobId: null,
    visualStatus: 'idle',
    backgroundImageUrl: null,
    audioUrl: null
  }));

  const { totalSec, tracks } = recalculateTimeline(scenes, []);

  return {
    script: {
      title: `Anúncio 2D — ${brand}`,
      concept: cleanPrompt,
      domain,
      brandName: brand,
      aspectRatio: ['16:9', '9:16', '1:1', '4:5'].includes(aspectRatio) ? aspectRatio : '16:9',
      durationSec: totalSec,
      style: style || 'commercial',
      palette,
      musicMood: cfg.musicMood,
      musicEnabled: true,
      voiceId: voiceId || 'pt-BR-ThalitaMultilingualNeural',
      voiceEngine: voiceEngine === 'elevenlabs' ? 'elevenlabs' : 'neural',
      scenes
    },
    tracks
  };
}

/**
 * Refines an existing 2D animated ad according to a natural-language instruction,
 * preserving untouched scenes and reporting exactly which scenes need voice regeneration.
 */
export function refineAnimatedAd({ currentTimeline, instruction }) {
  const script = structuredClone(currentTimeline?.script || {});
  const scenes = Array.isArray(script.scenes) ? script.scenes : [];
  const rawInstruction = String(instruction || '').trim();
  const lower = rawInstruction.toLowerCase();
  const changes = [];
  const changedSceneIds = new Set();
  const changedVisualSceneIds = new Set();
  let voiceChanged = false;

  // 1. Color palette change
  for (const ov of PALETTE_OVERRIDES) {
    if (ov.keywords.some((kw) => lower.includes(kw))) {
      script.palette = { ...ov.palette };
      changes.push(`paleta alterada (${ov.keywords[0]})`);
      break;
    }
  }

  // 2. Music toggle
  if (/sem\s+m[uú]sica|tir(e|a)\s+a?\s*m[uú]sica|silenciar\s+trilha/i.test(lower)) {
    script.musicEnabled = false;
    changes.push('trilha sonora desativada');
  } else if (/com\s+m[uú]sica|adicion(e|a)\s+m[uú]sica|ativ(e|a)\s+trilha/i.test(lower)) {
    script.musicEnabled = true;
    changes.push('trilha sonora ativada');
  }

  // 3. Voice change
  if (/masculin|ant[oô]nio|homem|voz\s+grossa/i.test(lower)) {
    script.voiceId = 'pt-BR-AntonioNeural';
    script.voiceEngine = 'neural';
    voiceChanged = true;
    changes.push('voz alterada para Antonio (Neural Masculina)');
  } else if (/francisca|suave|calma/i.test(lower)) {
    script.voiceId = 'pt-BR-FranciscaNeural';
    script.voiceEngine = 'neural';
    voiceChanged = true;
    changes.push('voz alterada para Francisca (Neural Suave)');
  } else if (/thalita|feminin|mulher/i.test(lower)) {
    script.voiceId = 'pt-BR-ThalitaMultilingualNeural';
    script.voiceEngine = 'neural';
    voiceChanged = true;
    changes.push('voz alterada para Thalita (Neural Feminina)');
  } else if (/elevenlabs|voz\s+premium/i.test(lower)) {
    script.voiceEngine = 'elevenlabs';
    voiceChanged = true;
    changes.push('motor de voz alterado para ElevenLabs');
  }

  // 4. Total duration or pacing
  const durMatch = lower.match(/\b(10|15|20|30|45|60)\s*s(?:eg(?:undos)?)?\b/);
  if (durMatch && scenes.length > 0) {
    const newTotal = Number(durMatch[1]);
    const perScene = Number((newTotal / scenes.length).toFixed(2));
    for (const s of scenes) s.durationSec = Math.max(1.5, perScene);
    changes.push(`duração ajustada para ${newTotal}s`);
  } else if (/mais\s+r[aá]pid|aceler|din[aâ]mic/i.test(lower)) {
    for (const s of scenes) {
      s.durationSec = Math.max(2, Number((s.durationSec * 0.85).toFixed(2)));
      s.speed = 1.15;
      s.transition = 'slide_left';
    }
    changes.push('ritmo acelerado');
  } else if (/mais\s+lent|calmo|suave/i.test(lower)) {
    for (const s of scenes) {
      s.durationSec = Math.min(12, Number((s.durationSec * 1.2).toFixed(2)));
      s.speed = 0.95;
      s.transition = 'fade';
    }
    changes.push('ritmo suavizado');
  }

  // 5. Aesthetic/style refinement
  if (/minimalista|clean|limpo/i.test(lower)) {
    script.style = 'minimalist';
    script.musicMood = 'corporate_clean';
    for (const s of scenes) s.motionGraphic = 'minimal_grid';
    changes.push('estética refinada para minimalista');
  } else if (/cinematogr[aá]fic|impactant|energ[eé]tic|[eé]pic/i.test(lower)) {
    script.style = 'cinematic';
    script.musicMood = 'energetic_beat';
    changes.push('estética elevada para cinematográfica');
  } else if (/luxo|premium|sofisticad/i.test(lower)) {
    script.style = 'luxury';
    script.musicMood = 'cinematic_pulse';
    for (const s of scenes) s.motionGraphic = 'luxury_frame';
    changes.push('estética refinada para luxo');
  }

  // 6. Add new scene
  const addSceneMatch = rawInstruction.match(/(?:adicione|adiciona|inclua|insira|nova)\s+(?:uma\s+)?cena(?:\s+(?:sobre|com|de))?\s*[:\-]?\s*(.+)/i);
  if (addSceneMatch) {
    const desc = addSceneMatch[1].trim().replace(/[.!?]+$/, '');
    const newId = `scene-${Date.now().toString(36)}`;
    const insertIdx = Math.max(0, scenes.length - 1);
    scenes.splice(insertIdx, 0, {
      id: newId,
      index: insertIdx + 1,
      title: desc.slice(0, 26),
      startSec: 0,
      durationSec: 3.5,
      speed: 1,
      transition: 'zoom_blur',
      animationStyle: 'hero_zoom',
      motionGraphic: scenes[0]?.motionGraphic || 'tech_orbit',
      badge: 'NOVO DESTAQUE',
      headline: desc.slice(0, 32).toUpperCase(),
      subheadline: desc.slice(0, 72),
      cta: '',
      narration: `E tem mais: ${desc}.`,
      cameraMotion: CAMERA_MOTIONS[insertIdx % CAMERA_MOTIONS.length],
      visualPrompt: buildSceneVisualPrompt({ prompt: desc, domain: script.domain || 'tech', index: insertIdx, aspectRatio: script.aspectRatio || '16:9', style: script.style || 'commercial' }),
      visualJobId: null,
      visualStatus: 'idle',
      backgroundImageUrl: null,
      audioUrl: null
    });
    changedSceneIds.add(newId);
    changedVisualSceneIds.add(newId);
    changes.push(`nova cena adicionada ("${desc.slice(0, 28)}")`);
  }

  // 7. Targeted headline / text / narration overrides
  const quoted = rawInstruction.match(/["“']([^"”']{2,100})["”']/);
  const sceneNumMatch = lower.match(/cena\s*(\d+)/);
  let targetScene = null;
  if (sceneNumMatch) {
    const idx = Number(sceneNumMatch[1]) - 1;
    if (idx >= 0 && idx < scenes.length) targetScene = scenes[idx];
  } else if (/abertura|in[ií]cio|primeira/i.test(lower)) {
    targetScene = scenes[0] || null;
  } else if (/final|encerramento|cta|[uú]ltima/i.test(lower)) {
    targetScene = scenes[scenes.length - 1] || null;
  }

  if (quoted && targetScene) {
    const isNarrationOverride = /(?:narra[çc][aã]o|fala|diga)\s*(?:da\s+cena\s*\d+\s*)?(?:para|como|:)?\s*["“']/i.test(rawInstruction);
    if (isNarrationOverride) {
      targetScene.narration = quoted[1].trim();
      changedSceneIds.add(targetScene.id);
      changes.push(`narração da cena ${targetScene.index} atualizada`);
    } else {
      targetScene.headline = quoted[1].trim().toUpperCase();
      if (targetScene.index === scenes.length) targetScene.cta = targetScene.headline;
      changedSceneIds.add(targetScene.id);
      changes.push(`título da cena ${targetScene.index} alterado para "${targetScene.headline}"`);
    }
  } else if (quoted && scenes.length > 0) {
    scenes[0].headline = quoted[1].trim().toUpperCase();
    changedSceneIds.add(scenes[0].id);
    changes.push(`título de abertura alterado para "${scenes[0].headline}"`);
  }

  // 8. Copy / narration quality boost
  if (/melhor(e|ar)\s+(a\s+)?(narra[çc]|texto|copy|roteiro)/i.test(lower)) {
    const brand = script.brandName || 'sua marca';
    scenes.forEach((s, i) => {
      if (i === 0) s.narration = `Pare tudo por um instante. Apresentamos ${brand.toLowerCase()}, onde impacto e excelência se encontram.`;
      else if (i === scenes.length - 1) s.narration = `Dê o próximo passo agora mesmo. ${s.cta || 'Acesse e garanta o seu'} com ${brand.toLowerCase()}!`;
      else s.narration = `Desenvolvido para surpreender: ${s.headline.toLowerCase()} com padrão profissional real.`;
      changedSceneIds.add(s.id);
    });
    changes.push('narração e copywriting reescritos com foco em conversão');
  }

  // 8b. Visual / background cinematography update trigger
  if (/(?:fundo|cen[aá]rio|imagem|foto|visual|paisagem|est[uú]dio|ilumina[çc][aã]o\s+da\s+cena)/i.test(lower)) {
    const vTarget = targetScene || scenes[0];
    if (vTarget) {
      vTarget.visualPrompt = buildSceneVisualPrompt({
        prompt: `${script.concept || ''} — Visual update requested: ${rawInstruction}`,
        domain: script.domain || 'tech',
        index: Math.max(0, (vTarget.index || 1) - 1),
        aspectRatio: script.aspectRatio || '16:9',
        style: script.style || 'commercial'
      });
      vTarget.visualStatus = 'idle';
      changedVisualSceneIds.add(vTarget.id);
      changes.push(`cenário cinematográfico da cena ${vTarget.index} atualizado`);
    }
  }

  if (changes.length === 0 && scenes.length > 0) {
    // Apply general polish update to opening subheadline so user sees real feedback
    scenes[0].subheadline = rawInstruction.slice(0, 72);
    changes.push('subtítulo de abertura ajustado conforme pedido');
  }

  script.scenes = scenes;
  const { totalSec, tracks } = recalculateTimeline(scenes, currentTimeline?.tracks || []);
  script.durationSec = totalSec;

  return {
    script,
    tracks,
    changedSceneIds: voiceChanged ? scenes.map((s) => s.id) : [...changedSceneIds],
    changedVisualSceneIds: [...changedVisualSceneIds],
    voiceChanged,
    summary: `Anúncio atualizado: ${changes.join(', ')}.`
  };
}
