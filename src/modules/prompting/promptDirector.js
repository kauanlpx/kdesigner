import { FORMAT_SPECS } from '../../services/sceneValidator.js';
import { BadRequestError } from '../../utils/errors.js';

const CATEGORY_KEYWORDS = {
  sports_card: ['futebol', 'soccer', 'jogador', 'atleta', 'estádio', 'estadio', 'gol', 'matchday', 'campeonato', 'copa', 'jogo', 'torcida', 'flamengo', 'palmeiras', 'corinthians', 'vasco', 'grêmio', 'gremio', 'basquete', 'ufc', 'esporte', 'fc'],
  product_photo: ['produto', 'packshot', 'frasco', 'perfume', 'tênis', 'tenis', 'relógio', 'relogio', 'garrafa', 'comida', 'burger', 'hamburguer', 'hambúrguer', 'pizza', 'pizzaria', 'café', 'cafe', 'açaí', 'acai', 'sushi'],
  instagram_story: ['story', 'stories', 'reels', 'vertical', '9:16'],
  instagram_post: ['instagram', 'feed', 'post', 'carrossel'],
  ad_banner: ['banner', 'widescreen', '16:9', 'display', 'header', 'capa site'],
  brand_identity: ['identidade visual', 'marca', 'brand', 'logotipo', 'logo', 'branding', 'manual de marca'],
  event_flyer: ['flyer', 'evento', 'show', 'festa', 'festival', 'dj', 'palestra', 'workshop', 'ingresso', 'concerto'],
  cover_thumbnail: ['thumbnail', 'miniatura', 'youtube', 'capa'],
  poster: ['cartaz', 'pôster', 'poster', 'filme', 'cinema'],
  promotional_art: ['promo', 'promoção', 'promocao', 'oferta', 'desconto', 'off', 'black friday', 'liquidação', 'cupom'],
  cinematic_composition: ['cinematográfica', 'cinematografico', 'épica', 'epica', 'cena', 'filme', 'dramática', 'dramatica', 'futurista'],
  photo_manipulation: ['remova o fundo', 'remover fundo', 'troque o cenário', 'trocar cenário', 'substitua', 'preserve o rosto', 'figurino', 'objeto', 'exposição', 'nitidez', 'retoque'],
  ad_campaign: ['campanha', 'publicitária', 'publicitaria', 'lançamento', 'lancamento', 'comercial'],
  corporate_material: ['corporativo', 'empresa', 'linkedin', 'relatório', 'apresentação', 'executivo', 'b2b', 'escritório'],
  commercial_art: ['comercial', 'arte', 'card', 'design', 'peça']
};

const AESTHETIC_PROFILES = {
  sport_epic: 'Epic high-energy sports advertising photography, dramatic stadium rim lighting, subtle volumetric mist and ember/spark particles, dynamic depth, razor-sharp hero focus, authentic athletic realism.',
  cinematic: 'Feature-film anamorphic cinematography, motivated directional lighting, refined teal-amber or mood-matched color grading, natural shallow depth of field, atmospheric depth, subtle 35mm film grain.',
  commercial: 'Award-winning global agency commercial art direction, clean balanced studio lighting, crisp visual hierarchy, realistic contact shadows and reflections, true-to-life rich color grading.',
  minimalist: 'Restrained Swiss/editorial minimalism, soft diffused daylight, disciplined negative space, serene neutral palette with at most one subtle accent, zero visual clutter or gratuitous particles.',
  editorial: 'High-fashion medium-format editorial photography, nuanced tonal contrast, authentic natural textures, refined typography balance, timeless magazine-cover finish.',
  futuristic: 'Sleek industrial sci-fi art direction, controlled architectural neon/volumetric accents, glass/anodized metal PBR reflections, crisp depth layering without chaotic noise.',
  luxury: 'Ultra-premium luxury house still-life & campaign aesthetic, sculpted softbox strip reflections, tactile leather/stone/metal textures, understated elegance, flawless retouching.'
};

const ASPECT_MAP = {
  card_square: '1:1',
  post_portrait: '4:5',
  story_vertical: '9:16',
  banner_wide: '16:9'
};

/**
 * Detects explicit format/aspect ratio requested inside natural-language prompt
 * so it overrides any default UI dropdown.
 * @param {string} prompt
 * @returns {'card_square' | 'post_portrait' | 'story_vertical' | 'banner_wide' | null}
 */
export function detectFormatFromPrompt(prompt) {
  const lower = String(prompt || '').toLowerCase();
  if (/(?:\b9\s*:\s*16\b|1080\s*[x×]\s*1920|\b(?:instagram\s+)?stor(?:y|ies)\b|\breels\b|\bshorts\b|\btiktok\b)/i.test(lower)) {
    return 'story_vertical';
  }
  if (/(?:\b4\s*:\s*5\b|1080\s*[x×]\s*1350|vertical\s+4\s*:\s*5|formato\s+retrato)/i.test(lower)) {
    return 'post_portrait';
  }
  if (/(?:\b16\s*:\s*9\b|1920\s*[x×]\s*1080|\bwidescreen\b|banner\s+horizontal|\byoutube\b|\bthumbnail\b)/i.test(lower)) {
    return 'banner_wide';
  }
  if (/(?:\b1\s*:\s*1\b|1080\s*[x×]\s*1080|\bquadrad[oa]\b)/i.test(lower)) {
    return 'card_square';
  }
  return null;
}

const BUSINESS_VERTICALS = [
  {
    key: 'pizzaria',
    pattern: /pizzari[ao]|pizza\b|forno\s+a\s+lenha/i,
    photo: 'Hyper-realistic commercial food photography of a freshly baked artisanal pizza on a dark rustic wooden board, one slice lifted showing luscious melting mozzarella cheese stretch, glossy pepperoni, fresh herbs, subtle steam, shot on 85mm f/2.8 with warm directional key light against a deep matte black studio background.',
    palette: 'preto fosco, vermelho vibrante e branco limpo',
    cta: 'PEÇA JÁ A SUA!',
    tagline: 'SABOR EM CADA FATIA',
    brandType: 'modern script display wordmark paired with clean tracked uppercase sans-serif subtitle'
  },
  {
    key: 'gastronomia',
    pattern: /hamburgueri|burger|hamb[uú]rguer|restaurante|lanchonete|a[çc]a[ií]|sushi|churrasc|gastronom|delivery|comida/i,
    photo: 'Hyper-realistic commercial food photography close-up of the signature dish steaming under sculpted warm studio rim lighting, rich authentic textures, crisp depth of field against a deep dark charcoal backdrop leaving clean upper negative space for brand lockup.',
    palette: 'carvão profundo, âmbar dourado/vermelho apetitoso e branco nítido',
    cta: 'PEÇA AGORA!',
    tagline: 'QUALIDADE QUE CONQUISTA',
    brandType: 'bold contemporary advertising display lettering with refined spacing'
  },
  {
    key: 'cafe',
    pattern: /caf[eé]|cafeteria|padaria|confeitaria|doceria|boleiria/i,
    photo: 'Editorial warm studio photography of artisan specialty coffee or freshly baked patisserie with delicate crema/steam, sunlit natural window rays, dark espresso/walnut surface textures, inviting magazine aesthetic with generous clean space for branding.',
    palette: 'café expresso escuro, creme dourado e branco quente',
    cta: 'VENHA EXPERIMENTAR',
    tagline: 'FEITO NA HORA',
    brandType: 'refined editorial serif/script lockup with minimalist sans-serif tagline'
  },
  {
    key: 'beleza',
    pattern: /barbearia|sal[aã]o|beleza|est[eé]tica|cl[ií]nica|harmoniza|skincare|maquiagem/i,
    photo: 'Luxury editorial studio photography with soft sculpted key lighting, silky skin/metallic/glass textures, refined minimalist background depth, serene high-end commercial finish with balanced negative space.',
    palette: 'preto grafite ou bege neutro, dourado fosco e branco puro',
    cta: 'AGENDE SEU HORÁRIO',
    tagline: 'ELEGÂNCIA & CUIDADO',
    brandType: 'sophisticated modern serif or geometric display typography'
  },
  {
    key: 'fitness',
    pattern: /academia|crossfit|personal|fitness|suplemento|treino|esport|futebol|atleta/i,
    photo: 'Dynamic high-contrast athletic advertising photography, sculpted stadium/gym rim lighting, authentic sweat and fabric texture, shallow depth of field with atmospheric mist and crisp subject separation.',
    palette: 'preto intenso, verde/ciano ou vermelho elétrico e branco forte',
    cta: 'COMECE AGORA',
    tagline: 'SUPERE SEUS LIMITES',
    brandType: 'impactful condensed sports display typography'
  },
  {
    key: 'imobiliaria',
    pattern: /imobili[aá]ri|arquitetura|apartamento|casa\s+de\s+alto|construtora|interiores/i,
    photo: 'Architectural Digest style luxury real estate photography, golden hour interior glow, clean geometric glass/stone lines, wide balanced framing with refined atmospheric sky/shadow contrast.',
    palette: 'ardósia escura, champagne metálico e branco limpo',
    cta: 'SAIBA MAIS',
    tagline: 'ALTO PADRÃO',
    brandType: 'minimalist luxury sans-serif with generous letter-spacing'
  },
  {
    key: 'tech',
    pattern: /software|tecnologia|startup|saas|sistema|app\b|aplicativo|digital|ag[eê]ncia|intelig[eê]ncia\s+artificial/i,
    photo: 'Sleek modern industrial product/tech campaign visual, dark obsidian studio surface, subtle cyan/blue glass refraction and controlled architectural lighting, zero chaotic neon clutter.',
    palette: 'preto espacial, azul/ciano tecnológico e branco puro',
    cta: 'CONHEÇA AGORA',
    tagline: 'INOVAÇÃO NA PRÁTICA',
    brandType: 'crisp geometric grotesque sans-serif hierarchy'
  }
];

function extractBrandNameFromBrief(prompt) {
  const clean = String(prompt || '').trim();
  const m = clean.match(/(?:para\s+(?:a\s+|o\s+)?(?:empresa|marca|loja|pizzaria|hamburgueria|cafeteria|cl[ií]nica|barbearia|restaurante)?\s*|marca\s+|empresa\s+)["“']?([A-ZÀ-Ÿ][A-Za-zÀ-ÿ0-9\s&.-]{2,34})["”']?/i);
  if (!m) return null;
  let candidate = m[1]
    .replace(/\s*[,.;!?].*$/, '')
    .replace(/\s+(?:simples|moderna|moderno|elegante|minimalista|profissional|com\s|em\s|no\s|na\s|para\s).*$/i, '')
    .trim();
  if (candidate.length < 2) return null;
  return candidate;
}

function buildCommercialEnrichment(cleanPrompt, categoryKey, aesthetic) {
  const vertical = BUSINESS_VERTICALS.find((v) => v.pattern.test(cleanPrompt));
  const brandName = extractBrandNameFromBrief(cleanPrompt);
  const isShortBrief = cleanPrompt.length < 180;
  const isCommercial = ['commercial_art', 'promotional_art', 'instagram_post', 'instagram_story', 'ad_banner', 'product_photo', 'ad_campaign', 'event_flyer', 'brand_identity', 'corporate_material'].includes(categoryKey);

  const lines = [];
  if (isShortBrief && vertical && isCommercial) {
    lines.push(
      `AUTOMATIC AGENCY ART DIRECTION ENRICHMENT (expand the user's simple request into a stunning finished campaign poster/card like a top creative studio):`,
      `- Hero Visual: ${vertical.photo}`,
      `- Cohesive Color Identity: ${vertical.palette}. High contrast, zero muddy tones, zero clutter.`,
      `- Integrated Brazilian Portuguese Brand Lockup & Copy: ${brandName ? `Feature the brand name "${brandName}" as a striking, authentic hero logotype centered cleanly in the upper negative space` : 'Feature a striking hero headline derived from the user request in the upper negative space'}, paired with a restrained short tagline (e.g. "${vertical.tagline}") and one crisp high-contrast CTA button/callout (e.g. "${vertical.cta}") positioned cleanly on the side/bottom.`,
      `- Typography Craft: ${vertical.brandType}. Every Portuguese word must be spelled impeccably with zero gibberish or extra random text.`
    );
  }

  const paletteDesc = vertical ? vertical.palette : (aesthetic === 'minimalist' ? 'tons neutros, contraste limpo e cor de destaque sutil' : 'paleta publicitária coesa e alto contraste');
  const subjectDesc = brandName ? ` para ${brandName}` : '';
  const directorSummary = `Arte criada com direção visual ${aesthetic === 'minimalist' ? 'limpa e minimalista' : aesthetic === 'sport_epic' ? 'esportiva de alto impacto' : aesthetic === 'luxury' ? 'sofisticada de luxo' : 'moderna e comercial'}${subjectDesc}, utilizando ${paletteDesc}, com destaque absoluto para o elemento principal e a marca.`;

  return { enrichmentLines: lines, directorSummary, brandName, verticalKey: vertical?.key || null };
}

/**
 * Lists all registered creative categories (system + custom).
 * @param {import('node:sqlite').DatabaseSync} db
 */
export function listCategories(db) {
  return db
    .prepare(`
      SELECT key, name, description, default_format AS defaultFormat, default_aesthetic AS defaultAesthetic,
             art_direction_json AS artDirectionJson, is_system AS isSystem, created_at AS createdAt
      FROM creative_categories
      ORDER BY is_system DESC, name ASC
    `)
    .all()
    .map((row) => ({
      key: row.key,
      name: row.name,
      description: row.description,
      defaultFormat: row.defaultFormat,
      defaultAesthetic: row.defaultAesthetic,
      artDirection: JSON.parse(row.artDirectionJson || '{}'),
      isSystem: Boolean(row.isSystem),
      createdAt: row.createdAt
    }));
}

/**
 * Registers a new extensible creative category in SQLite without code changes.
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {{ key: string, name: string, description: string, defaultFormat?: string, defaultAesthetic?: string, artDirection?: object }} payload
 */
export function createCategory(db, payload) {
  const key = String(payload.key || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
  const name = String(payload.name || '').trim();
  const description = String(payload.description || '').trim();
  if (key.length < 2 || key.length > 48) {
    throw new BadRequestError('Chave da categoria inválida (2-48 caracteres alfanuméricos/_).');
  }
  if (name.length < 2 || name.length > 80) {
    throw new BadRequestError('Nome da categoria deve ter entre 2 e 80 caracteres.');
  }

  const defaultFormat = FORMAT_SPECS[payload.defaultFormat] ? payload.defaultFormat : 'card_square';
  const defaultAesthetic = AESTHETIC_PROFILES[payload.defaultAesthetic] ? payload.defaultAesthetic : 'commercial';
  const artDirection = payload.artDirection && typeof payload.artDirection === 'object'
    ? payload.artDirection
    : {
        lighting: 'balanced studio commercial lighting',
        lens: '50mm prime lens',
        composition: 'strong focal hierarchy with balanced negative space',
        colorGrading: 'cohesive brand-safe color finish',
        typography: 'modern advertising sans-serif hierarchy',
        textures: 'photorealistic tactile materials'
      };

  db.prepare(`
    INSERT INTO creative_categories (key, name, description, default_format, default_aesthetic, art_direction_json, is_system)
    VALUES (?, ?, ?, ?, ?, ?, 0)
  `).run(key, name, description || name, defaultFormat, defaultAesthetic, JSON.stringify(artDirection));

  return listCategories(db).find((c) => c.key === key);
}

/**
 * Classifies the requested multimedia intent from natural language and flags.
 */
export function detectIntent({ prompt, hasExistingImage = false, hasMask = false }) {
  const lower = String(prompt || '').toLowerCase();
  if (hasMask) return 'inpaint_mask';
  if (/remova?\s+o\s+fundo|remover\s+fundo|sem\s+fundo|recortar?\s+fundo|background\s+remov/i.test(lower)) {
    return 'remove_bg';
  }
  if (/vídeo|video|comercial\s+de\s+\d+\s*s|anima[çc]|reel|clipe|roteiro|motion/i.test(lower)) {
    return 'generate_video';
  }
  if (/identidade\s+visual|manual\s+de\s+marca|branding\s+completo/i.test(lower)) {
    return 'brand_strategy';
  }
  if (/adapte?\s+para|redimension|outro\s+formato|mude?\s+o\s+formato/i.test(lower)) {
    return 'adapt_format';
  }
  if (/melhor(e|ar)\s+a?\s*qualidade|nitidez|upscale|alta\s+resolu[çc]|tratamento\s+fotogr/i.test(lower)) {
    return 'enhance_image';
  }
  if (hasExistingImage && /(agora|deixe|deixa|coloque|coloca|adicione|adiciona|altere|altera|troque|troca|mude|muda|substitu|remova|escure[çc]|clare[ei]|preserve|ilumina[çc])/i.test(lower)) {
    return 'edit_image';
  }
  return 'generate_image';
}

function detectCategoryKey(prompt, categories) {
  const lower = String(prompt || '').toLowerCase();
  for (const [key, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    if (keywords.some((kw) => lower.includes(kw))) {
      if (categories.some((c) => c.key === key)) return key;
    }
  }
  return 'commercial_art';
}

function detectAesthetic(prompt, categoryDefault) {
  const lower = String(prompt || '').toLowerCase();
  if (/minimalista|clean|limpo|sóbrio|sobrio|corporativo|executivo|institucional/i.test(lower)) {
    return 'minimalist';
  }
  if (/luxo|premium|sofisticad|alta\s+joalheria|perfume|exclusiv/i.test(lower)) {
    return 'luxury';
  }
  if (/futurista|cyber|sci-?fi|neon|hologram/i.test(lower)) {
    return 'futuristic';
  }
  if (/editorial|revista|moda|fashion/i.test(lower)) {
    return 'editorial';
  }
  if (/cinematogr|filme|dramátic|dramatic|épic|epic/i.test(lower)) {
    return 'cinematic';
  }
  if (/futebol|esport|estádio|estadio|campeonato|atleta/i.test(lower)) {
    return 'sport_epic';
  }
  return AESTHETIC_PROFILES[categoryDefault] ? categoryDefault : 'commercial';
}

/**
 * Acts as an agency Creative Director: analyzes a plain-language user request,
 * honors project context, applies restraint for minimalist/corporate aesthetics,
 * and compiles a structured CreativeBrief + production-grade prompt.
 */
export function analyzeRequest(db, {
  prompt,
  categoryKey = null,
  formatKey = null,
  aesthetic = null,
  hasExistingImage = false,
  hasMask = false,
  projectContextMessages = []
}) {
  const cleanPrompt = String(prompt || '').trim();
  if (cleanPrompt.length < 3) {
    throw new BadRequestError('Descreva sua ideia com pelo menos 3 caracteres.');
  }

  const categories = listCategories(db);
  const intent = detectIntent({ prompt: cleanPrompt, hasExistingImage, hasMask });
  const resolvedCatKey = categoryKey && categories.some((c) => c.key === categoryKey)
    ? categoryKey
    : detectCategoryKey(cleanPrompt, categories);
  const category = categories.find((c) => c.key === resolvedCatKey) || categories[0];

  const explicitFormat = detectFormatFromPrompt(cleanPrompt);
  const resolvedFormatKey = explicitFormat
    || (formatKey && FORMAT_SPECS[formatKey] ? formatKey : category?.defaultFormat || 'card_square');
  const format = FORMAT_SPECS[resolvedFormatKey] || FORMAT_SPECS.card_square;
  const aspectRatio = ASPECT_MAP[format.key] || '1:1';

  const resolvedAesthetic = aesthetic && AESTHETIC_PROFILES[aesthetic]
    ? aesthetic
    : detectAesthetic(cleanPrompt, category?.defaultAesthetic || 'commercial');

  const artDir = category?.artDirection || {};
  const isLocalizedEdit = intent === 'edit_image' || intent === 'inpaint_mask' || intent === 'enhance_image' || intent === 'adapt_format';
  const isMinimal = resolvedAesthetic === 'minimalist';
  const enrichment = isLocalizedEdit
    ? { enrichmentLines: [], directorSummary: `Edição localizada aplicada preservando os elementos originais e ajustando apenas o que foi solicitado.`, brandName: null, verticalKey: null }
    : buildCommercialEnrichment(cleanPrompt, category?.key || 'commercial_art', resolvedAesthetic);

  const preservationRules = [];
  if (isLocalizedEdit) {
    preservationRules.push('Preserve strictly all elements, people, facial likeness, clothing, logos, and background details NOT explicitly requested to change.');
    preservationRules.push('Do NOT rebuild the entire scene from scratch; integrate modifications with matched lighting direction, bounce color, shadows, depth of field, and film grain.');
  }
  if (hasMask) {
    preservationRules.push('Apply edits ONLY inside the painted mask region provided by the mask image; keep everything outside the mask pixel-faithful.');
  }
  if (/preserve\s+o\s+rosto|mesmo\s+rosto|rosto\s+da\s+pessoa/i.test(cleanPrompt.toLowerCase())) {
    preservationRules.push('Maintain exact facial structure, identity, skin tone, and expression of the subject.');
  }

  const priorContext = Array.isArray(projectContextMessages)
    ? projectContextMessages
        .filter((m) => m && m.role === 'user' && m.content && m.content !== cleanPrompt)
        .slice(-4)
        .map((m) => `- ${String(m.content).slice(0, 140)}`)
    : [];

  const promptSections = [
    `[ACT AS: Senior Art Director, Commercial Photographer, Graphic Designer & Retouching Specialist]`,
    `[TASK: ${isLocalizedEdit ? 'Precision Localized Image Editing / Retouching' : 'High-End Commercial Visual Creation'}]`,
    `[CATEGORY: ${category?.name || 'Commercial Art'} | FORMAT: ${format.width}x${format.height} (${aspectRatio}) | AESTHETIC: ${resolvedAesthetic}]`,
    ``,
    `PRIMARY CREATIVE REQUEST (follow every explicit detail faithfully, keeping any requested visible copy in Brazilian Portuguese):`,
    `"${cleanPrompt}"`,
    ``,
    `ART DIRECTION & PHOTOGRAPHY:`,
    `- Visual Style: ${AESTHETIC_PROFILES[resolvedAesthetic]}`,
    `- Lighting: ${artDir.lighting || 'sculpted natural directional studio lighting'}`,
    `- Camera / Optics: ${artDir.lens || '50mm commercial prime lens with natural depth of field'}`,
    `- Composition: ${artDir.composition || 'intentional focal hierarchy, balanced breathing room, crisp framing'}`,
    `- Color Grading: ${artDir.colorGrading || 'refined agency-grade color balance and tonal depth'}`,
    `- Surface & Textures: ${artDir.textures || 'authentic photorealistic material textures and natural grain'}`,
    `- Typography (only if text/card layout applies): ${artDir.typography || 'clean advertising display hierarchy with impeccable legibility'}`,
    isMinimal
      ? `- Restraint Directive: Keep composition pure, understated, and uncluttered. Do NOT add gratuitous particles, flares, or heavy effects.`
      : `- Finishing Quality: Cohesive highlights, cast shadows, reflections, atmospheric integration, publication-ready campaign finish.`
  ];

  if (enrichment.enrichmentLines.length > 0) {
    promptSections.push('', ...enrichment.enrichmentLines);
  }

  if (preservationRules.length > 0) {
    promptSections.push('', 'PRESERVATION CONSTRAINTS:', ...preservationRules.map((r) => `- ${r}`));
  }

  if (priorContext.length > 0) {
    promptSections.push('', 'PROJECT CONVERSATION CONTEXT (maintain visual continuity):', ...priorContext);
  }

  promptSections.push(
    '',
    'NEGATIVE QUALITY CONSTRAINTS (STRICTLY AVOID):',
    '- No childish cartoon/clipart look, no generic flat vector templates, no amateur MS-Paint effects, no garbled/misspelled text, no distorted hands/faces, no artificial plastic skin, no cluttered unmotivated effects.'
  );

  return {
    intent,
    category: {
      key: category?.key || 'commercial_art',
      name: category?.name || 'Artes Comerciais'
    },
    aesthetic: resolvedAesthetic,
    format: {
      key: format.key,
      label: format.label,
      width: format.width,
      height: format.height,
      aspectRatio
    },
    artDirection: {
      photography: artDir.lens || '50mm commercial prime lens',
      lighting: artDir.lighting || 'sculpted directional lighting',
      composition: artDir.composition || 'intentional focal hierarchy',
      colorGrading: artDir.colorGrading || 'agency-grade LUT grading',
      textures: artDir.textures || 'photorealistic material detail',
      typography: artDir.typography || 'advertising display hierarchy',
      preservationRules
    },
    directorSummary: enrichment.directorSummary,
    professionalPrompt: promptSections.join('\n')
  };
}

/**
 * Generates a structured multi-scene advertising/cinematic video script and initial multi-track timeline.
 */
export function buildVideoScript({ prompt, durationSec = 15, aspectRatio = '16:9', style = 'commercial' }) {
  const totalSec = Math.min(120, Math.max(5, Math.round(Number(durationSec) || 15)));
  const clean = String(prompt || '').trim();
  const sceneCount = totalSec <= 10 ? 3 : totalSec <= 20 ? 4 : 5;
  const baseDur = Number((totalSec / sceneCount).toFixed(1));

  const roles = [
    { title: 'Abertura de Impacto', camera: 'Fast push-in anamorphic tracking shot', transition: 'whip_pan', onScreen: 'IMPACTO INICIAL' },
    { title: 'Contexto e Desejo', camera: 'Slow orbital hero reveal with shallow DOF', transition: 'dissolve', onScreen: 'QUALIDADE SUPERIOR' },
    { title: 'Destaque do Produto / Tema', camera: 'Macro slider detail pass with rim light', transition: 'fade', onScreen: 'DETALHES REAIS' },
    { title: 'Clímax Cinematográfico', camera: 'Dynamic crane rise with volumetric glow', transition: 'zoom', onScreen: 'EXPERIÊNCIA ÚNICA' },
    { title: 'Encerramento com a Marca', camera: 'Locked-off symmetrical studio packshot', transition: 'fade', onScreen: 'ACESSE AGORA' }
  ];

  const scenes = [];
  let cursor = 0;
  for (let i = 0; i < sceneCount; i += 1) {
    const role = roles[i === sceneCount - 1 ? 4 : Math.min(i, 3)];
    const dur = i === sceneCount - 1 ? Number((totalSec - cursor).toFixed(1)) : baseDur;
    scenes.push({
      id: `scene-${i + 1}`,
      index: i + 1,
      title: role.title,
      startSec: Number(cursor.toFixed(1)),
      durationSec: Math.max(1, dur),
      visualDirection: `${AESTHETIC_PROFILES[style] || AESTHETIC_PROFILES.commercial} Scene ${i + 1} (${role.title}) visually representing: "${clean}".`,
      cameraMovement: role.camera,
      narration: i === 0
        ? `Prepare-se para elevar o padrão.`
        : i === sceneCount - 1
          ? `Conheça agora e transforme seus resultados.`
          : `Cada detalhe foi pensado para impactar seu público.`,
      onScreenText: role.onScreen,
      transition: role.transition,
      clipStatus: 'pending_generation',
      clipUrl: null
    });
    cursor += dur;
  }

  const tracks = [
    {
      id: 'track-video-1',
      type: 'video',
      name: 'Vídeo Principal',
      muted: false,
      clips: scenes.map((s) => ({
        id: `clip-${s.id}`,
        sceneId: s.id,
        label: s.title,
        startSec: s.startSec,
        durationSec: s.durationSec,
        speed: 1,
        transition: s.transition,
        sourceUrl: null,
        status: 'pending_generation'
      }))
    },
    {
      id: 'track-caption-1',
      type: 'captions',
      name: 'Legendas & Textos',
      muted: false,
      clips: scenes.map((s) => ({
        id: `cap-${s.id}`,
        sceneId: s.id,
        label: s.onScreenText,
        text: s.narration,
        startSec: s.startSec,
        durationSec: s.durationSec
      }))
    },
    {
      id: 'track-audio-1',
      type: 'audio',
      name: 'Narração & Trilha IA',
      muted: false,
      clips: [
        {
          id: 'audio-vo-1',
          label: 'Locução Principal (IA)',
          startSec: 0,
          durationSec: totalSec,
          volume: 1,
          sourceUrl: null,
          status: 'pending_generation'
        }
      ]
    }
  ];

  return {
    script: {
      title: clean.slice(0, 64) || 'Vídeo Publicitário',
      concept: clean,
      aspectRatio,
      durationSec: totalSec,
      style,
      musicDirection: style === 'minimalist' ? 'Ambient corporate pulse, understated modern piano' : 'Cinematic hybrid build with crisp percussion hits aligned to cuts',
      voiceoverTone: style === 'sport_epic' ? 'Energético, confiante e inspirador' : 'Sofisticado, claro e persuasivo',
      scenes
    },
    tracks
  };
}
