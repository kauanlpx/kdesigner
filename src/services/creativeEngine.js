import { FORMAT_SPECS, validateAndSanitizeScene } from './sceneValidator.js';

const CATEGORY_CONFIGS = {
  football: {
    keywords: ['futebol', 'soccer', 'matchday', 'jogo', 'campeonato', 'gol', 'time', 'estádio', 'estadio', 'copa', 'bola', 'flamengo', 'palmeiras', 'corinthians', 'brasil', 'seleção', 'selecao', 'torcida', 'fc'],
    palette: {
      primary: '#22c55e',
      secondary: '#facc15',
      backgroundStart: '#04140b',
      backgroundEnd: '#0b3820',
      textPrimary: '#ffffff',
      textMuted: '#cbd5e1'
    },
    pattern: 'pitch_lines',
    vectorKey: 'football_crest',
    secondaryVector: 'soccer_ball',
    badge: 'DIA DE JOGO • AO VIVO',
    defaultTitle: 'GRANDE CLÁSSICO',
    defaultSubtitle: 'HOJE • 21H30 • ARENA PRINCIPAL',
    defaultCta: 'GARANTA SEU INGRESSO'
  },
  promo: {
    keywords: ['promo', 'promoção', 'promocao', 'oferta', 'desconto', 'off', 'black friday', 'venda', 'loja', 'produto', 'cupom', 'liquidação', 'liquidacao'],
    palette: {
      primary: '#f97316',
      secondary: '#fde047',
      backgroundStart: '#1b0b04',
      backgroundEnd: '#431407',
      textPrimary: '#ffffff',
      textMuted: '#fed7aa'
    },
    pattern: 'diagonal_stripes',
    vectorKey: 'lightning',
    secondaryVector: 'sparkles',
    badge: 'OFERTA RELÂMPAGO',
    defaultTitle: 'ATÉ 40% OFF',
    defaultSubtitle: 'Somente hoje • Estoque limitado para todo o Brasil',
    defaultCta: 'APROVEITAR AGORA'
  },
  tech: {
    keywords: ['tech', 'ia', 'ai', 'antigravity', 'sistema', 'software', 'app', 'startup', 'lançamento', 'lancamento', 'futuro', 'cyber', 'neon', 'saas', 'dev'],
    palette: {
      primary: '#06b6d4',
      secondary: '#38bdf8',
      backgroundStart: '#030712',
      backgroundEnd: '#0f172a',
      textPrimary: '#f8fafc',
      textMuted: '#94a3b8'
    },
    pattern: 'grid',
    vectorKey: 'tech_grid',
    secondaryVector: 'sparkles',
    badge: 'NOVA GERAÇÃO AI',
    defaultTitle: 'DESIGN INTELIGENTE',
    defaultSubtitle: 'Produza cards e campanhas em segundos com Antigravity',
    defaultCta: 'EXPLORAR AGORA'
  },
  event: {
    keywords: ['evento', 'show', 'festa', 'festival', 'palestra', 'workshop', 'ingresso', 'música', 'musica', 'dj', 'conferência', 'conferencia'],
    palette: {
      primary: '#a855f7',
      secondary: '#f472b6',
      backgroundStart: '#110620',
      backgroundEnd: '#2e1065',
      textPrimary: '#ffffff',
      textMuted: '#e9d5ff'
    },
    pattern: 'radial_rings',
    vectorKey: 'ticket_star',
    secondaryVector: 'sparkles',
    badge: 'EDIÇÃO ESPECIAL',
    defaultTitle: 'SUNSET FESTIVAL',
    defaultSubtitle: 'SÁBADO • 18H • LINE-UP CONFIRMADO',
    defaultCta: 'COMPRAR INGRESSOS'
  },
  food: {
    keywords: ['burger', 'pizza', 'comida', 'cardápio', 'cardapio', 'restaurante', 'lanche', 'café', 'cafe', 'açaí', 'acai', 'gastronomia', 'delivery'],
    palette: {
      primary: '#eab308',
      secondary: '#ef4444',
      backgroundStart: '#1c1006',
      backgroundEnd: '#451a03',
      textPrimary: '#fffbeb',
      textMuted: '#fde68a'
    },
    pattern: 'dots',
    vectorKey: 'flame',
    secondaryVector: 'crown',
    badge: 'COMBO DA CASA',
    defaultTitle: 'SABOR ARTESANAL',
    defaultSubtitle: 'Peça pelo app e receba quentinho em até 30 minutos',
    defaultCta: 'PEDIR NO DELIVERY'
  }
};

const STYLE_OVERRIDES = {
  sport_epic: { glowOpacity: 0.42, angle: 145 },
  vibrant_pop: { glowOpacity: 0.38, angle: 125 },
  neon_cyber: { glowOpacity: 0.45, angle: 160, pattern: 'grid' },
  luxury_editorial: {
    palette: { primary: '#d4af37', secondary: '#fef08a', backgroundStart: '#09090b', backgroundEnd: '#18181b', textPrimary: '#fafafa', textMuted: '#d4d4d8' },
    glowOpacity: 0.25,
    angle: 135
  },
  modern_minimal: { glowOpacity: 0.2, angle: 150 },
  warm_craft: { glowOpacity: 0.34, angle: 140 }
};

/**
 * Infers the best domain category from a natural-language user prompt.
 * @param {string} prompt
 * @returns {string}
 */
export function detectCategory(prompt) {
  const normalized = prompt.toLowerCase();
  for (const [category, cfg] of Object.entries(CATEGORY_CONFIGS)) {
    if (cfg.keywords.some((kw) => normalized.includes(kw))) {
      return category;
    }
  }
  return 'tech';
}

/**
 * Extracts structured copywriting hints (teams, discount, time, title) from a prompt.
 * @param {string} prompt
 * @param {string} category
 */
function extractPromptCopy(prompt, category) {
  const cfg = CATEGORY_CONFIGS[category] || CATEGORY_CONFIGS.tech;
  const clean = prompt.trim();

  const stripped = clean
    .replace(/^(ah\s+)?(eu\s+)?(quero|crie|cria|faz|faça|faca|gere|gera|desenhe|desenha)\s+(uma?\s+)?(arte|card|banner|flyer|post|story)(\s+épica|\s+epica|\s+moderna|\s+futurista)?(\s+de\s+futebol|\s+de|\s+para|\s+sobre)?\s*/i, '')
    .replace(/^(?:para\s+)?(?:dia\s+de\s+jogo[:\s-]*)/i, '')
    .replace(/[.!?]+$/, '')
    .trim();

  const teamsSource = stripped.replace(/\s+(?:hoje|amanhã|amanha|sábado|sabado|domingo|às|as|no|na)\b.*$/i, '').trim();
  const matchTeams = teamsSource.match(/([A-Za-zÀ-ÿ0-9]{2,}(?:\s+[A-Za-zÀ-ÿ0-9]{2,})?)\s+(?:x|vs\.?)\s+([A-Za-zÀ-ÿ0-9]{2,}(?:\s+[A-Za-zÀ-ÿ0-9]{2,})?)/i);
  const matchDiscount = clean.match(/(\d{1,3}\s*%\s*(?:off|de desconto)?)/i);
  const matchTime = clean.match(/\b(\d{1,2}h(?:\d{2})?|\d{1,2}:\d{2})\b/i);
  const matchQuoted = clean.match(/["“']([^"”']{3,60})["”']/);

  let title = cfg.defaultTitle;
  let subtitle = cfg.defaultSubtitle;
  let badge = cfg.badge;
  let cta = cfg.defaultCta;

  if (matchQuoted) {
    title = matchQuoted[1].toUpperCase();
  } else if (matchTeams) {
    title = `${matchTeams[1].trim().toUpperCase()} X ${matchTeams[2].trim().toUpperCase()}`;
  } else if (matchDiscount) {
    title = matchDiscount[1].toUpperCase();
  } else if (stripped.length >= 4 && stripped.length <= 44) {
    title = stripped.toUpperCase();
  } else if (stripped.length > 44) {
    const words = stripped.split(/\s+/);
    title = words.slice(0, 4).join(' ').toUpperCase();
    subtitle = words.slice(4, 14).join(' ');
  }

  if (category === 'football' && matchTime) {
    subtitle = `HOJE • ${matchTime[1].toUpperCase()} • TRANSMISSÃO AO VIVO`;
  } else if (clean.length > 24 && subtitle === cfg.defaultSubtitle) {
    subtitle = clean.length > 90 ? `${clean.slice(0, 87)}...` : clean;
  }

  return { title, subtitle, badge, cta };
}

/**
 * Generates a complete, high-craft editable Scene Graph from a user prompt.
 * Works instantaneously with zero external API keys.
 * @param {{ prompt: string, formatKey?: string, style?: string, category?: string }} params
 */
export function generateLocalScene({ prompt, formatKey = 'card_square', style = 'sport_epic', category }) {
  const format = FORMAT_SPECS[formatKey] || FORMAT_SPECS.card_square;
  const resolvedCategory = category && CATEGORY_CONFIGS[category] ? category : detectCategory(prompt);
  const cfg = CATEGORY_CONFIGS[resolvedCategory] || CATEGORY_CONFIGS.tech;
  const styleCfg = STYLE_OVERRIDES[style] || {};

  const palette = {
    ...cfg.palette,
    ...(styleCfg.palette || {})
  };

  const { title, subtitle, badge, cta } = extractPromptCopy(prompt, resolvedCategory);
  const { width, height } = format;
  const isWide = width > height;
  const isTall = height > width * 1.3;
  const cx = Math.round(width / 2);
  const cy = Math.round(height / 2);
  const scale = Math.min(width, height) / 1080;

  const layers = [];

  // Decorative background frame & ambient shapes
  layers.push({
    id: 'layer-bg-card',
    type: 'shape',
    name: 'Moldura Principal',
    shape: 'rect',
    x: cx,
    y: cy,
    width: Math.round(width * 0.88),
    height: Math.round(height * 0.88),
    fill: 'rgba(255,255,255,0.04)',
    stroke: 'rgba(255,255,255,0.14)',
    strokeWidth: 2,
    borderRadius: Math.round(36 * scale),
    opacity: 1,
    visible: true,
    locked: false
  });

  layers.push({
    id: 'layer-accent-orb',
    type: 'shape',
    name: 'Halo Luminoso',
    shape: 'circle',
    x: isWide ? Math.round(width * 0.78) : cx,
    y: isWide ? cy : Math.round(height * 0.34),
    width: Math.round(460 * scale),
    height: Math.round(460 * scale),
    fill: palette.primary,
    stroke: palette.secondary,
    strokeWidth: 0,
    borderRadius: 999,
    opacity: 0.16,
    visible: true,
    locked: false
  });

  if (resolvedCategory === 'football') {
    layers.push({
      id: 'layer-stadium-lights',
      type: 'vector',
      name: 'Refletores do Estádio',
      vectorKey: 'stadium_lights',
      x: cx,
      y: Math.round(height * 0.25),
      width: Math.round(width * 0.82),
      height: Math.round(height * 0.42),
      color: palette.secondary,
      accentColor: palette.primary,
      opacity: 0.85,
      visible: true,
      locked: false
    });
  }

  // Hero vector emblem
  const heroX = isWide ? Math.round(width * 0.77) : cx;
  const heroY = isWide ? cy : Math.round(height * (isTall ? 0.30 : 0.33));
  const heroSize = Math.round((isWide ? 340 : 250) * scale);

  layers.push({
    id: 'layer-hero-vector',
    type: 'vector',
    name: 'Elemento Central',
    vectorKey: cfg.vectorKey,
    x: heroX,
    y: heroY,
    width: heroSize,
    height: heroSize,
    color: palette.secondary,
    accentColor: palette.primary,
    opacity: 1,
    visible: true,
    locked: false
  });

  // Secondary floating accent vector
  layers.push({
    id: 'layer-accent-vector',
    type: 'vector',
    name: 'Ícone de Apoio',
    vectorKey: cfg.secondaryVector,
    x: isWide ? Math.round(width * 0.88) : Math.round(width * 0.80),
    y: Math.round(height * 0.18),
    width: Math.round(92 * scale),
    height: Math.round(92 * scale),
    color: palette.secondary,
    accentColor: palette.primary,
    opacity: 0.9,
    visible: true,
    locked: false
  });

  const textCenterX = isWide ? Math.round(width * 0.36) : cx;
  const textWidth = isWide ? Math.round(width * 0.52) : Math.round(width * 0.78);
  const textAlign = isWide ? 'left' : 'center';

  // Badge
  layers.push({
    id: 'layer-badge',
    type: 'badge',
    name: 'Badge Superior',
    text: badge,
    x: isWide ? Math.round(width * 0.22) : cx,
    y: Math.round(height * (isWide ? 0.22 : 0.14)),
    width: Math.round(370 * scale),
    height: Math.round(54 * scale),
    fill: palette.secondary,
    textColor: '#05100a',
    borderColor: 'rgba(255,255,255,0.35)',
    fontSize: Math.round(22 * scale),
    fontFamily: 'Space Grotesk, Inter, sans-serif',
    borderRadius: 999,
    opacity: 1,
    visible: true,
    locked: false
  });

  // Main Headline
  layers.push({
    id: 'layer-title',
    type: 'text',
    name: 'Título Principal',
    text: title,
    x: textCenterX,
    y: Math.round(height * (isWide ? 0.45 : isTall ? 0.54 : 0.58)),
    width: textWidth,
    height: Math.round(210 * scale),
    fontSize: Math.round((title.length > 18 ? 64 : 84) * scale),
    fontWeight: 900,
    fontFamily: 'Space Grotesk, Inter, sans-serif',
    color: palette.textPrimary,
    align: textAlign,
    lineHeight: 1.06,
    letterSpacing: -1,
    shadow: true,
    opacity: 1,
    visible: true,
    locked: false
  });

  // Subtitle
  layers.push({
    id: 'layer-subtitle',
    type: 'text',
    name: 'Subtítulo / Detalhes',
    text: subtitle,
    x: textCenterX,
    y: Math.round(height * (isWide ? 0.64 : isTall ? 0.67 : 0.72)),
    width: textWidth,
    height: Math.round(110 * scale),
    fontSize: Math.round(30 * scale),
    fontWeight: 500,
    fontFamily: 'Inter, sans-serif',
    color: palette.textMuted,
    align: textAlign,
    lineHeight: 1.3,
    letterSpacing: 0,
    shadow: false,
    opacity: 0.95,
    visible: true,
    locked: false
  });

  // CTA Button
  layers.push({
    id: 'layer-cta',
    type: 'cta',
    name: 'Botão de Ação (CTA)',
    text: cta,
    x: isWide ? Math.round(width * 0.24) : cx,
    y: Math.round(height * (isWide ? 0.80 : 0.85)),
    width: Math.round(420 * scale),
    height: Math.round(76 * scale),
    fill: palette.primary,
    textColor: '#04120a',
    borderColor: 'rgba(255,255,255,0.28)',
    fontSize: Math.round(26 * scale),
    fontFamily: 'Space Grotesk, Inter, sans-serif',
    borderRadius: Math.round(18 * scale),
    opacity: 1,
    visible: true,
    locked: false
  });

  return validateAndSanitizeScene(
    {
      schemaVersion: 1,
      width,
      height,
      theme: {
        category: resolvedCategory,
        style,
        palette
      },
      background: {
        type: 'gradient_mesh',
        colors: [palette.backgroundStart, palette.backgroundEnd],
        angle: styleCfg.angle || 135,
        pattern: styleCfg.pattern || cfg.pattern,
        glowColor: palette.primary,
        glowOpacity: styleCfg.glowOpacity || 0.32
      },
      layers
    },
    { width, height }
  );
}

const COLOR_REFINEMENTS = [
  { keywords: ['vermelho', 'red', 'rubro', 'flamengo'], primary: '#ef4444', secondary: '#fde047', bgStart: '#1f0606', bgEnd: '#450a0a' },
  { keywords: ['verde', 'green', 'esmeralda', 'palmeiras'], primary: '#22c55e', secondary: '#facc15', bgStart: '#04140b', bgEnd: '#0b3820' },
  { keywords: ['azul', 'blue', 'ciano', 'cyan', 'neon'], primary: '#06b6d4', secondary: '#60a5fa', bgStart: '#030b1a', bgEnd: '#0f294a' },
  { keywords: ['roxo', 'purple', 'violeta'], primary: '#a855f7', secondary: '#f472b6', bgStart: '#110620', bgEnd: '#3b0764' },
  { keywords: ['dourado', 'ouro', 'gold', 'luxo'], primary: '#d4af37', secondary: '#fef08a', bgStart: '#09090b', bgEnd: '#27200c' },
  { keywords: ['laranja', 'orange', 'fogo'], primary: '#f97316', secondary: '#fde047', bgStart: '#1c0a04', bgEnd: '#431407' }
];

/**
 * Refines an existing Scene Graph according to a natural-language modification prompt.
 * @param {object} existingScene
 * @param {string} refinementPrompt
 */
export function refineLocalScene(existingScene, refinementPrompt) {
  const cloned = structuredClone(existingScene);
  const lower = refinementPrompt.toLowerCase();

  // Apply color palette refinements if requested
  for (const preset of COLOR_REFINEMENTS) {
    if (preset.keywords.some((kw) => lower.includes(kw))) {
      cloned.theme.palette.primary = preset.primary;
      cloned.theme.palette.secondary = preset.secondary;
      cloned.theme.palette.backgroundStart = preset.bgStart;
      cloned.theme.palette.backgroundEnd = preset.bgEnd;
      cloned.background.colors = [preset.bgStart, preset.bgEnd];
      cloned.background.glowColor = preset.primary;

      for (const layer of cloned.layers) {
        if (layer.type === 'badge') layer.fill = preset.secondary;
        if (layer.type === 'cta') layer.fill = preset.primary;
        if (layer.type === 'vector') {
          layer.color = preset.secondary;
          layer.accentColor = preset.primary;
        }
        if (layer.type === 'shape' && layer.shape === 'circle') {
          layer.fill = preset.primary;
        }
      }
      break;
    }
  }

  // Title override e.g. "muda o título para FINAL DA COPA" or quoted string
  const titleMatch =
    refinementPrompt.match(/(?:t[ií]tulo|texto principal)\s+(?:para|como|:)\s*["“']?([^"”'\n]{3,60})["”']?/i) ||
    refinementPrompt.match(/["“']([^"”']{3,60})["”']/);
  if (titleMatch) {
    const titleLayer = cloned.layers.find((l) => l.id === 'layer-title' || l.type === 'text');
    if (titleLayer) {
      titleLayer.text = titleMatch[1].trim().toUpperCase();
    }
  }

  // Subtitle override
  const subMatch = refinementPrompt.match(/subt[ií]tulo\s+(?:para|como|:)\s*["“']?([^"”'\n]{3,120})["”']?/i);
  if (subMatch) {
    const subLayer = cloned.layers.find((l) => l.id === 'layer-subtitle');
    if (subLayer) {
      subLayer.text = subMatch[1].trim();
    }
  }

  // Badge override
  const badgeMatch = refinementPrompt.match(/badge\s+(?:para|como|:)\s*["“']?([^"”'\n]{2,40})["”']?/i);
  if (badgeMatch) {
    const badgeLayer = cloned.layers.find((l) => l.type === 'badge');
    if (badgeLayer) {
      badgeLayer.text = badgeMatch[1].trim().toUpperCase();
    }
  }

  // Swap vector icon if mentioned
  if (lower.includes('troféu') || lower.includes('trofeu') || lower.includes('campeão') || lower.includes('campeao')) {
    const hero = cloned.layers.find((l) => l.id === 'layer-hero-vector');
    if (hero) hero.vectorKey = 'trophy';
  } else if (lower.includes('bola')) {
    const hero = cloned.layers.find((l) => l.id === 'layer-hero-vector');
    if (hero) hero.vectorKey = 'soccer_ball';
  } else if (lower.includes('coroa')) {
    const hero = cloned.layers.find((l) => l.id === 'layer-hero-vector');
    if (hero) hero.vectorKey = 'crown';
  }

  return validateAndSanitizeScene(cloned, { width: cloned.width, height: cloned.height });
}
