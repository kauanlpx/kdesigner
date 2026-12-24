import { BadRequestError } from '../utils/errors.js';

export const FORMAT_SPECS = {
  card_square: { key: 'card_square', label: 'Card Quadrado (1:1)', width: 1080, height: 1080 },
  post_portrait: { key: 'post_portrait', label: 'Post Retrato (4:5)', width: 1080, height: 1350 },
  story_vertical: { key: 'story_vertical', label: 'Story / Reels (9:16)', width: 1080, height: 1920 },
  banner_wide: { key: 'banner_wide', label: 'Banner Widescreen (16:9)', width: 1920, height: 1080 }
};

export const ALLOWED_VECTORS = new Set([
  'football_crest',
  'soccer_ball',
  'stadium_lights',
  'trophy',
  'lightning',
  'sparkles',
  'tech_grid',
  'ticket_star',
  'flame',
  'crown'
]);

export const ALLOWED_PATTERNS = new Set([
  'none',
  'pitch_lines',
  'dots',
  'grid',
  'diagonal_stripes',
  'radial_rings'
]);

const ALLOWED_LAYER_TYPES = new Set(['shape', 'vector', 'badge', 'text', 'cta', 'image']);
const ALLOWED_SHAPES = new Set(['rect', 'circle', 'stripe']);
const ALLOWED_ALIGN = new Set(['left', 'center', 'right']);
const COLOR_PATTERN = /^(#[0-9a-fA-F]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\))$/;
const SAFE_DATA_IMAGE_PATTERN = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;
const SAFE_GENERATED_IMAGE_PATTERN = /^\.?\/generated\/(?:uploads\/)?[a-zA-Z0-9_-]{4,80}\.(png|jpe?g|webp)(\?t=\d+)?$/;

/**
 * Validates and clamps a numeric value within bounds.
 * @param {unknown} val
 * @param {number} fallback
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
function clampNumber(val, fallback, min, max) {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, num));
}

/**
 * Validates a CSS color string; falls back if invalid or unsafe.
 * @param {unknown} value
 * @param {string} fallback
 * @returns {string}
 */
export function sanitizeColor(value, fallback) {
  if (typeof value !== 'string') {
    return fallback;
  }
  const trimmed = value.trim();
  return COLOR_PATTERN.test(trimmed) ? trimmed : fallback;
}

/**
 * Strips control chars and limits string length.
 * @param {unknown} value
 * @param {string} fallback
 * @param {number} [maxLen=240]
 * @returns {string}
 */
function sanitizeText(value, fallback = '', maxLen = 240) {
  if (typeof value !== 'string') {
    return fallback;
  }
  // Remove non-printable control characters except newline
  return value.replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '').slice(0, maxLen);
}

/**
 * Validates an image URL or base64 data URI, explicitly disallowing SVG/script payloads.
 * @param {unknown} src
 * @returns {string | null}
 */
export function sanitizeImageSrc(src) {
  if (typeof src !== 'string') {
    return null;
  }
  const trimmed = src.trim();
  if (SAFE_GENERATED_IMAGE_PATTERN.test(trimmed)) {
    return trimmed;
  }
  if (SAFE_DATA_IMAGE_PATTERN.test(trimmed) && trimmed.length <= 1_500_000) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function sanitizeFilters(raw) {
  const f = raw && typeof raw === 'object' ? raw : {};
  return {
    brightness: clampNumber(f.brightness, 100, 0, 200),
    contrast: clampNumber(f.contrast, 100, 0, 200),
    saturate: clampNumber(f.saturate, 100, 0, 200),
    sepia: clampNumber(f.sepia, 0, 0, 100),
    blur: clampNumber(f.blur, 0, 0, 20),
    vignette: clampNumber(f.vignette, 0, 0, 100)
  };
}

/**
 * Validates and normalizes a complete KDesigner Scene Graph object.
 * Throws BadRequestError if structurally invalid.
 * @param {unknown} input
 * @param {{ width?: number, height?: number }} [defaults]
 */
export function validateAndSanitizeScene(input, defaults = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new BadRequestError('Scene Graph inválido: objeto esperado.');
  }

  const width = Math.round(clampNumber(input.width, defaults.width || 1080, 256, 4096));
  const height = Math.round(clampNumber(input.height, defaults.height || 1080, 256, 4096));

  const rawTheme = input.theme && typeof input.theme === 'object' ? input.theme : {};
  const rawPalette = rawTheme.palette && typeof rawTheme.palette === 'object' ? rawTheme.palette : {};

  const palette = {
    primary: sanitizeColor(rawPalette.primary, '#22c55e'),
    secondary: sanitizeColor(rawPalette.secondary, '#facc15'),
    backgroundStart: sanitizeColor(rawPalette.backgroundStart, '#071510'),
    backgroundEnd: sanitizeColor(rawPalette.backgroundEnd, '#0d2b1d'),
    textPrimary: sanitizeColor(rawPalette.textPrimary, '#ffffff'),
    textMuted: sanitizeColor(rawPalette.textMuted, '#cbd5e1')
  };

  const rawBg = input.background && typeof input.background === 'object' ? input.background : {};
  const rawColors = Array.isArray(rawBg.colors) && rawBg.colors.length >= 2
    ? rawBg.colors.slice(0, 4).map((c, idx) => sanitizeColor(c, idx === 0 ? palette.backgroundStart : palette.backgroundEnd))
    : [palette.backgroundStart, palette.backgroundEnd];

  const background = {
    type: rawBg.type === 'solid' ? 'solid' : 'gradient_mesh',
    colors: rawColors,
    angle: clampNumber(rawBg.angle, 135, 0, 360),
    pattern: ALLOWED_PATTERNS.has(rawBg.pattern) ? rawBg.pattern : 'none',
    glowColor: sanitizeColor(rawBg.glowColor, palette.primary),
    glowOpacity: clampNumber(rawBg.glowOpacity, 0.28, 0, 0.85)
  };

  if (!Array.isArray(input.layers)) {
    throw new BadRequestError('Scene Graph inválido: `layers` deve ser um array.');
  }

  const layers = input.layers.slice(0, 40).map((raw, index) => {
    if (!raw || typeof raw !== 'object') {
      throw new BadRequestError(`Camada ${index} inválida.`);
    }
    const type = ALLOWED_LAYER_TYPES.has(raw.type) ? raw.type : 'shape';
    const base = {
      id: sanitizeText(raw.id, `layer-${index + 1}`, 64) || `layer-${index + 1}`,
      type,
      name: sanitizeText(raw.name, `${type} ${index + 1}`, 80) || `${type} ${index + 1}`,
      x: Math.round(clampNumber(raw.x, width / 2, -width, width * 2)),
      y: Math.round(clampNumber(raw.y, height / 2, -height, height * 2)),
      width: Math.round(clampNumber(raw.width, 240, 16, width * 2)),
      height: Math.round(clampNumber(raw.height, 120, 16, height * 2)),
      rotation: clampNumber(raw.rotation, 0, -360, 360),
      opacity: clampNumber(raw.opacity, 1, 0, 1),
      visible: raw.visible !== false,
      locked: Boolean(raw.locked)
    };

    if (type === 'shape') {
      return {
        ...base,
        shape: ALLOWED_SHAPES.has(raw.shape) ? raw.shape : 'rect',
        fill: sanitizeColor(raw.fill, 'rgba(255,255,255,0.08)'),
        stroke: sanitizeColor(raw.stroke, 'rgba(255,255,255,0.18)'),
        strokeWidth: clampNumber(raw.strokeWidth, 2, 0, 32),
        borderRadius: clampNumber(raw.borderRadius, 24, 0, 500)
      };
    }

    if (type === 'vector') {
      return {
        ...base,
        vectorKey: ALLOWED_VECTORS.has(raw.vectorKey) ? raw.vectorKey : 'sparkles',
        color: sanitizeColor(raw.color, palette.secondary),
        accentColor: sanitizeColor(raw.accentColor, palette.primary)
      };
    }

    if (type === 'badge' || type === 'cta') {
      return {
        ...base,
        text: sanitizeText(raw.text, type === 'badge' ? 'DESTAQUE' : 'SAIBA MAIS', 80),
        fill: sanitizeColor(raw.fill, palette.primary),
        textColor: sanitizeColor(raw.textColor, '#05100a'),
        borderColor: sanitizeColor(raw.borderColor, 'rgba(255,255,255,0.25)'),
        fontSize: clampNumber(raw.fontSize, type === 'badge' ? 24 : 30, 12, 96),
        fontFamily: sanitizeText(raw.fontFamily, 'Space Grotesk, Inter, sans-serif', 80),
        borderRadius: clampNumber(raw.borderRadius, 999, 0, 999)
      };
    }

    if (type === 'text') {
      return {
        ...base,
        text: sanitizeText(raw.text, 'Título da Arte', 400),
        fontSize: clampNumber(raw.fontSize, 64, 12, 260),
        fontWeight: clampNumber(raw.fontWeight, 800, 300, 900),
        fontFamily: sanitizeText(raw.fontFamily, 'Space Grotesk, Inter, sans-serif', 80),
        color: sanitizeColor(raw.color, palette.textPrimary),
        align: ALLOWED_ALIGN.has(raw.align) ? raw.align : 'center',
        lineHeight: clampNumber(raw.lineHeight, 1.12, 0.8, 2.2),
        letterSpacing: clampNumber(raw.letterSpacing, 0, -6, 24),
        shadow: Boolean(raw.shadow !== false)
      };
    }

    // type === 'image'
    const safeSrc = sanitizeImageSrc(raw.src);
    if (!safeSrc) {
      throw new BadRequestError('Camada de imagem possui URL ou Data URI não permitida.');
    }
    return {
      ...base,
      src: safeSrc,
      borderRadius: clampNumber(raw.borderRadius, 24, 0, 500),
      fit: raw.fit === 'contain' ? 'contain' : 'cover',
      filters: sanitizeFilters(raw.filters)
    };
  });

  return {
    schemaVersion: 1,
    width,
    height,
    theme: {
      category: sanitizeText(rawTheme.category, 'general', 40),
      style: sanitizeText(rawTheme.style, 'modern_minimal', 40),
      palette
    },
    background,
    filters: sanitizeFilters(input.filters),
    layers
  };
}
