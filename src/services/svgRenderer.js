/**
 * Escapes XML special characters to prevent SVG/XSS injection.
 * @param {string} value
 * @returns {string}
 */
function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Renders a built-in safe vector icon inside an SVG group positioned by center (x, y).
 * @param {object} layer
 * @returns {string}
 */
function renderVectorSvg(layer) {
  const { vectorKey, x, y, width, height, color, accentColor } = layer;
  const left = x - width / 2;
  const top = y - height / 2;
  const c1 = escapeXml(color || '#facc15');
  const c2 = escapeXml(accentColor || '#22c55e');

  let inner = '';
  switch (vectorKey) {
    case 'football_crest':
      inner = `
        <path d="M50 6 L88 20 V52 C88 74 68 89 50 95 C32 89 12 74 12 52 V20 Z" fill="${c2}" stroke="${c1}" stroke-width="4"/>
        <path d="M50 14 L80 25 V51 C80 68 64 81 50 86 C36 81 20 68 20 51 V25 Z" fill="none" stroke="rgba(255,255,255,0.4)" stroke-width="2"/>
        <polygon points="50,28 56,42 71,42 59,51 64,66 50,57 36,66 41,51 29,42 44,42" fill="${c1}"/>
      `;
      break;
    case 'soccer_ball':
      inner = `
        <circle cx="50" cy="50" r="42" fill="#f8fafc" stroke="${c1}" stroke-width="4"/>
        <polygon points="50,31 64,41 59,58 41,58 36,41" fill="#0f172a"/>
        <polygon points="50,9 61,17 57,26 43,26 39,17" fill="#0f172a"/>
        <polygon points="88,38 80,52 70,48 72,34 83,30" fill="#0f172a"/>
        <polygon points="12,38 20,52 30,48 28,34 17,30" fill="#0f172a"/>
        <polygon points="73,82 59,84 58,72 69,66 78,74" fill="#0f172a"/>
        <polygon points="27,82 41,84 42,72 31,66 22,74" fill="#0f172a"/>
      `;
      break;
    case 'stadium_lights':
      inner = `
        <polygon points="8,10 42,92 18,92" fill="${c1}" opacity="0.22"/>
        <polygon points="92,10 58,92 82,92" fill="${c2}" opacity="0.22"/>
        <rect x="6" y="8" width="22" height="10" rx="4" fill="${c1}"/>
        <rect x="72" y="8" width="22" height="10" rx="4" fill="${c1}"/>
      `;
      break;
    case 'trophy':
      inner = `
        <path d="M28 16 H72 V38 C72 54 61 65 50 67 C39 65 28 54 28 38 Z" fill="${c1}"/>
        <path d="M28 22 H16 C14 36 18 46 28 48 M72 22 H84 C86 36 82 46 72 48" fill="none" stroke="${c1}" stroke-width="5" stroke-linecap="round"/>
        <rect x="44" y="66" width="12" height="14" fill="${c1}"/>
        <rect x="32" y="80" width="36" height="9" rx="3" fill="${c2}"/>
      `;
      break;
    case 'lightning':
      inner = `<polygon points="56,6 22,54 47,54 40,94 78,44 53,44" fill="${c1}" stroke="${c2}" stroke-width="3" stroke-linejoin="round"/>`;
      break;
    case 'tech_grid':
      inner = `
        <circle cx="50" cy="50" r="38" fill="none" stroke="${c1}" stroke-width="2.5" stroke-dasharray="8 6"/>
        <circle cx="50" cy="50" r="24" fill="none" stroke="${c2}" stroke-width="3"/>
        <circle cx="50" cy="50" r="8" fill="${c1}"/>
        <line x1="50" y1="6" x2="50" y2="26" stroke="${c1}" stroke-width="2.5"/>
        <line x1="50" y1="74" x2="50" y2="94" stroke="${c1}" stroke-width="2.5"/>
        <line x1="6" y1="50" x2="26" y2="50" stroke="${c1}" stroke-width="2.5"/>
        <line x1="74" y1="50" x2="94" y2="50" stroke="${c1}" stroke-width="2.5"/>
      `;
      break;
    case 'crown':
      inner = `<path d="M14 74 L22 30 L40 50 L50 22 L60 50 L78 30 L86 74 Z" fill="${c1}" stroke="${c2}" stroke-width="3" stroke-linejoin="round"/><rect x="14" y="77" width="72" height="8" rx="4" fill="${c2}"/>`;
      break;
    case 'flame':
      inner = `<path d="M52 8 C66 26 82 40 82 60 C82 79 68 92 50 92 C32 92 18 79 18 60 C18 46 26 35 34 26 C35 38 41 44 46 42 C41 30 44 18 52 8 Z" fill="${c1}"/><path d="M50 48 C58 56 64 62 64 72 C64 81 58 87 50 87 C42 87 36 81 36 72 C36 63 42 56 50 48 Z" fill="${c2}"/>`;
      break;
    case 'ticket_star':
      inner = `<rect x="10" y="24" width="80" height="52" rx="10" fill="${c2}" stroke="${c1}" stroke-width="4"/><polygon points="50,34 55,45 67,45 57,53 61,65 50,58 39,65 43,53 33,45 45,45" fill="${c1}"/>`;
      break;
    default: // sparkles
      inner = `
        <path d="M50 10 L57 43 L90 50 L57 57 L50 90 L43 57 L10 50 L43 43 Z" fill="${c1}"/>
        <circle cx="80" cy="22" r="6" fill="${c2}"/>
        <circle cx="20" cy="78" r="5" fill="${c2}"/>
      `;
      break;
  }

  return `<svg x="${left}" y="${top}" width="${width}" height="${height}" viewBox="0 0 100 100" overflow="visible">${inner}</svg>`;
}

/**
 * Wraps text into lines by approximate character capacity for crisp SVG export.
 * @param {string} text
 * @param {number} width
 * @param {number} fontSize
 * @returns {string[]}
 */
function wrapTextLines(text, width, fontSize) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return [''];
  }
  const maxChars = Math.max(6, Math.floor(width / (fontSize * 0.56)));
  const lines = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Renders a validated Scene Graph into an isolated, XSS-safe SVG 1.1 document.
 * @param {object} scene
 * @returns {string}
 */
export function renderSceneToSvg(scene) {
  const { width, height, background, layers } = scene;
  const angleRad = ((background.angle || 135) * Math.PI) / 180;
  const x2 = Math.round((0.5 + 0.5 * Math.cos(angleRad)) * 100);
  const y2 = Math.round((0.5 + 0.5 * Math.sin(angleRad)) * 100);
  const x1 = 100 - x2;
  const y1 = 100 - y2;

  const stops = background.colors
    .map((c, idx) => {
      const offset = Math.round((idx / Math.max(1, background.colors.length - 1)) * 100);
      return `<stop offset="${offset}%" stop-color="${escapeXml(c)}"/>`;
    })
    .join('');

  let patternDef = '';
  let patternOverlay = '';
  if (background.pattern === 'pitch_lines') {
    patternOverlay = `
      <g opacity="0.14" stroke="#ffffff" stroke-width="3" fill="none">
        <rect x="48" y="48" width="${width - 96}" height="${height - 96}" rx="12"/>
        <line x1="48" y1="${height / 2}" x2="${width - 48}" y2="${height / 2}"/>
        <circle cx="${width / 2}" cy="${height / 2}" r="${Math.min(width, height) * 0.16}"/>
      </g>`;
  } else if (background.pattern === 'grid') {
    patternDef = `<pattern id="kd-grid" width="48" height="48" patternUnits="userSpaceOnUse"><path d="M 48 0 L 0 0 0 48" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="1.5"/></pattern>`;
    patternOverlay = `<rect width="${width}" height="${height}" fill="url(#kd-grid)"/>`;
  } else if (background.pattern === 'dots') {
    patternDef = `<pattern id="kd-dots" width="32" height="32" patternUnits="userSpaceOnUse"><circle cx="16" cy="16" r="2.2" fill="rgba(255,255,255,0.14)"/></pattern>`;
    patternOverlay = `<rect width="${width}" height="${height}" fill="url(#kd-dots)"/>`;
  } else if (background.pattern === 'diagonal_stripes') {
    patternDef = `<pattern id="kd-stripes" width="40" height="40" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><line x1="0" y1="0" x2="0" y2="40" stroke="rgba(255,255,255,0.07)" stroke-width="12"/></pattern>`;
    patternOverlay = `<rect width="${width}" height="${height}" fill="url(#kd-stripes)"/>`;
  } else if (background.pattern === 'radial_rings') {
    patternOverlay = `
      <g opacity="0.14" stroke="#ffffff" stroke-width="2" fill="none">
        <circle cx="${width / 2}" cy="${height / 2}" r="${Math.min(width, height) * 0.24}"/>
        <circle cx="${width / 2}" cy="${height / 2}" r="${Math.min(width, height) * 0.36}"/>
        <circle cx="${width / 2}" cy="${height / 2}" r="${Math.min(width, height) * 0.48}"/>
      </g>`;
  }

  const layerMarkup = layers
    .filter((l) => l.visible !== false)
    .map((layer) => {
      const transform = layer.rotation
        ? ` transform="rotate(${layer.rotation} ${layer.x} ${layer.y})"`
        : '';
      const opacityAttr = layer.opacity < 1 ? ` opacity="${layer.opacity}"` : '';
      const left = layer.x - layer.width / 2;
      const top = layer.y - layer.height / 2;

      if (layer.type === 'shape') {
        if (layer.shape === 'circle') {
          return `<g${opacityAttr}${transform}><ellipse cx="${layer.x}" cy="${layer.y}" rx="${layer.width / 2}" ry="${layer.height / 2}" fill="${escapeXml(layer.fill)}" stroke="${escapeXml(layer.stroke)}" stroke-width="${layer.strokeWidth}"/></g>`;
        }
        return `<g${opacityAttr}${transform}><rect x="${left}" y="${top}" width="${layer.width}" height="${layer.height}" rx="${layer.borderRadius || 0}" fill="${escapeXml(layer.fill)}" stroke="${escapeXml(layer.stroke)}" stroke-width="${layer.strokeWidth}"/></g>`;
      }

      if (layer.type === 'vector') {
        return `<g${opacityAttr}${transform}>${renderVectorSvg(layer)}</g>`;
      }

      if (layer.type === 'badge' || layer.type === 'cta') {
        return `<g${opacityAttr}${transform}>
          <rect x="${left}" y="${top}" width="${layer.width}" height="${layer.height}" rx="${layer.borderRadius}" fill="${escapeXml(layer.fill)}" stroke="${escapeXml(layer.borderColor)}" stroke-width="2"/>
          <text x="${layer.x}" y="${layer.y}" fill="${escapeXml(layer.textColor)}" font-family="${escapeXml(layer.fontFamily)}" font-size="${layer.fontSize}" font-weight="800" text-anchor="middle" dominant-baseline="central">${escapeXml(layer.text)}</text>
        </g>`;
      }

      if (layer.type === 'text') {
        const lines = wrapTextLines(layer.text, layer.width, layer.fontSize);
        const lineStep = layer.fontSize * (layer.lineHeight || 1.12);
        const startY = layer.y - ((lines.length - 1) * lineStep) / 2;
        const anchor = layer.align === 'left' ? 'start' : layer.align === 'right' ? 'end' : 'middle';
        const textX = layer.align === 'left' ? left : layer.align === 'right' ? left + layer.width : layer.x;
        const filterAttr = layer.shadow ? ' filter="url(#kd-shadow)"' : '';

        const tspans = lines
          .map((line, idx) => `<tspan x="${textX}" y="${Math.round(startY + idx * lineStep)}">${escapeXml(line)}</tspan>`)
          .join('');
        return `<g${opacityAttr}${transform}><text fill="${escapeXml(layer.color)}" font-family="${escapeXml(layer.fontFamily)}" font-size="${layer.fontSize}" font-weight="${layer.fontWeight}" letter-spacing="${layer.letterSpacing || 0}" text-anchor="${anchor}" dominant-baseline="central"${filterAttr}>${tspans}</text></g>`;
      }

      if (layer.type === 'image') {
        const clipId = `clip-${escapeXml(layer.id).replace(/[^a-zA-Z0-9_-]/g, '')}`;
        return `<g${opacityAttr}${transform}>
          <defs><clipPath id="${clipId}"><rect x="${left}" y="${top}" width="${layer.width}" height="${layer.height}" rx="${layer.borderRadius || 0}"/></clipPath></defs>
          <image href="${escapeXml(layer.src)}" x="${left}" y="${top}" width="${layer.width}" height="${layer.height}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clipId})"/>
        </g>`;
      }

      return '';
    })
    .join('\n  ');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="kd-bg" x1="${x1}%" y1="${y1}%" x2="${x2}%" y2="${y2}%">${stops}</linearGradient>
    <radialGradient id="kd-glow" cx="50%" cy="32%" r="58%">
      <stop offset="0%" stop-color="${escapeXml(background.glowColor)}" stop-opacity="${background.glowOpacity}"/>
      <stop offset="100%" stop-color="${escapeXml(background.glowColor)}" stop-opacity="0"/>
    </radialGradient>
    <filter id="kd-shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="8" stdDeviation="12" flood-color="#000000" flood-opacity="0.45"/>
    </filter>
    ${patternDef}
  </defs>
  <rect width="${width}" height="${height}" fill="url(#kd-bg)"/>
  <rect width="${width}" height="${height}" fill="url(#kd-glow)"/>
  ${patternOverlay}
  ${layerMarkup}
</svg>`;
}
