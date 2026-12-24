/* KDesigner — AI Multimedia Creative Studio (Classic Non-Module Bundle) */
(function () {
  'use strict';

  const FORMATS = {
    card_square: { key: 'card_square', label: 'Card 1:1 (1080×1080)', width: 1080, height: 1080 },
    post_portrait: { key: 'post_portrait', label: 'Post 4:5 (1080×1350)', width: 1080, height: 1350 },
    story_vertical: { key: 'story_vertical', label: 'Story 9:16 (1080×1920)', width: 1080, height: 1920 },
    banner_wide: { key: 'banner_wide', label: 'Banner 16:9 (1920×1080)', width: 1920, height: 1080 }
  };

  const DEFAULT_CATEGORIES = [
    { key: 'sports_card', name: 'Cards Esportivos', defaultFormat: 'card_square', defaultAesthetic: 'sport_epic' },
    { key: 'instagram_post', name: 'Artes para Instagram', defaultFormat: 'post_portrait', defaultAesthetic: 'commercial' },
    { key: 'instagram_story', name: 'Stories / Reels', defaultFormat: 'story_vertical', defaultAesthetic: 'commercial' },
    { key: 'ad_banner', name: 'Banners Publicitários', defaultFormat: 'banner_wide', defaultAesthetic: 'commercial' },
    { key: 'brand_identity', name: 'Identidades Visuais', defaultFormat: 'banner_wide', defaultAesthetic: 'minimalist' },
    { key: 'commercial_art', name: 'Artes Comerciais', defaultFormat: 'card_square', defaultAesthetic: 'commercial' },
    { key: 'event_flyer', name: 'Flyers de Eventos', defaultFormat: 'post_portrait', defaultAesthetic: 'cinematic' },
    { key: 'cover_thumbnail', name: 'Capas e Thumbnails', defaultFormat: 'banner_wide', defaultAesthetic: 'commercial' },
    { key: 'corporate_material', name: 'Materiais Corporativos', defaultFormat: 'banner_wide', defaultAesthetic: 'minimalist' },
    { key: 'poster', name: 'Cartazes', defaultFormat: 'post_portrait', defaultAesthetic: 'cinematic' },
    { key: 'promotional_art', name: 'Artes Promocionais', defaultFormat: 'card_square', defaultAesthetic: 'commercial' },
    { key: 'cinematic_composition', name: 'Composições Cinematográficas', defaultFormat: 'banner_wide', defaultAesthetic: 'cinematic' },
    { key: 'photo_manipulation', name: 'Manipulação Fotográfica', defaultFormat: 'card_square', defaultAesthetic: 'editorial' },
    { key: 'product_photo', name: 'Imagens de Produtos', defaultFormat: 'card_square', defaultAesthetic: 'luxury' },
    { key: 'ad_campaign', name: 'Campanhas Publicitárias', defaultFormat: 'banner_wide', defaultAesthetic: 'editorial' }
  ];

  const BRIEF_EXAMPLES = {
    pizza: {
      prompt: 'Crie uma arte comercial para a empresa Pizzaria Aruanã, simples e moderna',
      category: 'commercial_art',
      aesthetic: 'commercial',
      format: 'post_portrait'
    },
    sports: {
      prompt: 'Crie um card de futebol extremamente realista, com um jogador em destaque, estádio lotado ao fundo, iluminação cinematográfica, partículas no ambiente, tipografia esportiva profissional e acabamento de campanha publicitária.',
      category: 'sports_card',
      aesthetic: 'sport_epic',
      format: 'card_square'
    },
    product: {
      prompt: 'Fotografia publicitária de estúdio de um perfume de luxo em frasco de vidro âmbar sobre pedestal de mármore escuro, reflexos controlados de softbox, névoa sutil e acabamento de campanha internacional.',
      category: 'product_photo',
      aesthetic: 'luxury',
      format: 'card_square'
    },
    corporate: {
      prompt: 'Banner corporativo minimalista para lançamento de plataforma SaaS executiva, arquitetura de vidro com luz natural suave, bastante espaço negativo e tipografia limpa.',
      category: 'corporate_material',
      aesthetic: 'minimalist',
      format: 'banner_wide'
    },
    video: {
      prompt: 'Crie um vídeo publicitário de 15 segundos para minha empresa, com abertura impactante, cenas cinematográficas, transições modernas, trilha sonora e encerramento com a marca.',
      isVideo: true
    }
  };

  const DEFAULT_GENERATED_DIR = 'public/generated';

  /* =========================================================================
   * 1. STATE & DOM REFERENCES
   * ========================================================================= */
  const state = {
    user: null,
    activeView: 'dashboard',
    backendBase: null, // '' | 'http://127.0.0.1:3010' | null (relay preview mode)
    categories: DEFAULT_CATEGORIES.slice(),
    providers: [],
    projects: [],
    activeProject: null,
    scene: null,
    selectedLayerId: null,
    sourceAsset: null,
    history: [],
    historyIndex: -1,
    zoom: 1,
    dragging: null,
    maskMode: false,
    maskDrawing: false,
    hasMaskStroke: false,
    activeClipRef: null,
    sse: null,
    pollTimer: null
  };

  const els = {
    projectNameInput: document.getElementById('projectNameInput'),
    formatSelect: document.getElementById('formatSelect'),
    bridgeDot: document.getElementById('bridgeDot'),
    bridgeLabel: document.getElementById('bridgeLabel'),
    authMenuBtn: document.getElementById('authMenuBtn'),
    exportSvgBtn: document.getElementById('exportSvgBtn'),
    exportPngBtn: document.getElementById('exportPngBtn'),
    // Dashboard
    dashPromptInput: document.getElementById('dashPromptInput'),
    dashCategorySelect: document.getElementById('dashCategorySelect'),
    dashAestheticSelect: document.getElementById('dashAestheticSelect'),
    dashFormatSelect: document.getElementById('dashFormatSelect'),
    dashProviderSelect: document.getElementById('dashProviderSelect'),
    dashCreateBtn: document.getElementById('dashCreateBtn'),
    dashProviderStrip: document.getElementById('dashProviderStrip'),
    projectsGrid: document.getElementById('projectsGrid'),
    // Studio
    directorMessages: document.getElementById('directorMessages'),
    studioPromptInput: document.getElementById('studioPromptInput'),
    studioCategorySelect: document.getElementById('studioCategorySelect'),
    studioAestheticSelect: document.getElementById('studioAestheticSelect'),
    studioProviderSelect: document.getElementById('studioProviderSelect'),
    studioGenerateBtn: document.getElementById('studioGenerateBtn'),
    sourceAssetBanner: document.getElementById('sourceAssetBanner'),
    sourceAssetLabel: document.getElementById('sourceAssetLabel'),
    toggleMaskBtn: document.getElementById('toggleMaskBtn'),
    maskControls: document.getElementById('maskControls'),
    maskBrushSize: document.getElementById('maskBrushSize'),
    canvas: document.getElementById('studioCanvas'),
    maskCanvas: document.getElementById('maskCanvas'),
    emptyCanvasState: document.getElementById('emptyCanvasState'),
    jobOverlay: document.getElementById('jobOverlay'),
    jobOverlayTitle: document.getElementById('jobOverlayTitle'),
    jobOverlayDesc: document.getElementById('jobOverlayDesc'),
    shimmerPhaseLabel: document.getElementById('shimmerPhaseLabel'),
    shimmerPctPill: document.getElementById('shimmerPctPill'),
    zoomBadge: document.getElementById('zoomBadge'),
    undoBtn: document.getElementById('undoBtn'),
    redoBtn: document.getElementById('redoBtn'),
    layersList: document.getElementById('layersList'),
    versionsList: document.getElementById('versionsList'),
    versionMeta: document.getElementById('versionMeta'),
    selectedLayerTag: document.getElementById('selectedLayerTag'),
    layerInspector: document.getElementById('layerInspector'),
    colorGradingInspector: document.getElementById('colorGradingInspector'),
    // Video 2D Animated Studio
    videoPromptInput: document.getElementById('videoPromptInput'),
    videoDurationSelect: document.getElementById('videoDurationSelect'),
    videoAspectSelect: document.getElementById('videoAspectSelect'),
    videoVoiceSelect: document.getElementById('videoVoiceSelect'),
    videoProviderBadge: document.getElementById('videoProviderBadge'),
    createAnimatedAdBtn: document.getElementById('createAnimatedAdBtn'),
    videoDirectorThread: document.getElementById('videoDirectorThread'),
    videoRefineInput: document.getElementById('videoRefineInput'),
    videoRefineBtn: document.getElementById('videoRefineBtn'),
    videoPreviewCanvas: document.getElementById('videoPreviewCanvas'),
    videoScenesStatusBar: document.getElementById('videoScenesStatusBar'),
    videoBusyOverlay: document.getElementById('videoBusyOverlay'),
    videoBusyTitle: document.getElementById('videoBusyTitle'),
    videoBusyDesc: document.getElementById('videoBusyDesc'),
    videoShimmerPhase: document.getElementById('videoShimmerPhase'),
    videoShimmerPct: document.getElementById('videoShimmerPct'),
    videoGenVisualsBtn: document.getElementById('videoGenVisualsBtn'),
    regenSingleSceneVisualBtn: document.getElementById('regenSingleSceneVisualBtn'),
    videoPlayBtn: document.getElementById('videoPlayBtn'),
    videoRestartBtn: document.getElementById('videoRestartBtn'),
    videoScrubber: document.getElementById('videoScrubber'),
    videoTimeLabel: document.getElementById('videoTimeLabel'),
    videoExportWebmBtn: document.getElementById('videoExportWebmBtn'),
    voiceVolumeSlider: document.getElementById('voiceVolumeSlider'),
    musicVolumeSlider: document.getElementById('musicVolumeSlider'),
    timelineTracks: document.getElementById('timelineTracks'),
    selectedClipTag: document.getElementById('selectedClipTag'),
    clipHeadlineInput: document.getElementById('clipHeadlineInput'),
    clipSubheadlineInput: document.getElementById('clipSubheadlineInput'),
    clipDurationInput: document.getElementById('clipDurationInput'),
    clipSpeedInput: document.getElementById('clipSpeedInput'),
    clipTransitionInput: document.getElementById('clipTransitionInput'),
    clipTextInput: document.getElementById('clipTextInput'),
    reRecordSceneVoiceBtn: document.getElementById('reRecordSceneVoiceBtn'),
    deleteSceneBtn: document.getElementById('deleteSceneBtn'),
    // Assets & Providers
    assetsGrid: document.getElementById('assetsGrid'),
    assetFilterSelect: document.getElementById('assetFilterSelect'),
    providersMatrix: document.getElementById('providersMatrix'),
    metricsStrip: document.getElementById('metricsStrip'),
    bridgeTokensList: document.getElementById('bridgeTokensList'),
    createdTokenBanner: document.getElementById('createdTokenBanner'),
    toastArea: document.getElementById('toastArea')
  };

  function showToast(msg, isError) {
    const t = document.createElement('div');
    t.className = 'toast' + (isError ? ' error' : '');
    t.textContent = msg;
    els.toastArea.appendChild(t);
    setTimeout(() => t.remove(), 4200);
  }

  function switchView(viewName) {
    state.activeView = viewName;
    document.querySelectorAll('.rail-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === viewName));
    document.querySelectorAll('.view-pane').forEach((v) => v.classList.toggle('active', v.id === `view-${viewName}`));
    const showExport = viewName === 'studio';
    els.exportPngBtn.classList.toggle('hidden', !showExport);
    els.exportSvgBtn.classList.toggle('hidden', !showExport);

    if (viewName === 'assets') refreshAssets();
    if (viewName === 'providers') refreshProvidersAndMetrics();
    if (viewName === 'dashboard') refreshDashboard();
    if (viewName === 'video') ensureVideoProject();
  }

  /* =========================================================================
   * 2. BACKEND DETECTION & API CLIENT (NO API KEYS IN FRONTEND!)
   * ========================================================================= */
  let detectPromise = null;
  function detectBackendBase() {
    if (!detectPromise) {
      detectPromise = (async () => {
        const candidates = window.location.pathname.includes('/preview/')
          ? ['http://127.0.0.1:3010']
          : ['', 'http://127.0.0.1:3010'];
        for (const base of candidates) {
          try {
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 1100);
            const res = await fetch(`${base}/api/health`, {
              credentials: base === '' ? 'same-origin' : 'include',
              signal: ctrl.signal
            });
            clearTimeout(timer);
            if (res.ok) {
              const d = await res.json();
              if (d && d.service === 'kdesigner') {
                if (d.apiVersion !== 'v1') {
                  showToast('Servidor KDesigner na porta 3010 precisa ser reiniciado para carregar /api/v1/*.', true);
                  continue;
                }
                state.backendBase = base;
                return base;
              }
            }
          } catch { /* next */ }
        }
        state.backendBase = null;
        return null;
      })();
    }
    return detectPromise;
  }

  async function apiReq(path, options) {
    const base = await detectBackendBase();
    if (base === null) {
      throw new Error('Servidor KDesigner (porta 3010) não detectado. Execute `node src/server.js` para habilitar todos os recursos.');
    }
    const opts = options || {};
    const headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    const res = await fetch(`${base}${path}`, {
      credentials: base === '' ? 'same-origin' : 'include',
      method: opts.method || 'GET',
      body: opts.body,
      headers
    });
    const ct = res.headers.get('content-type') || '';
    const data = ct.includes('application/json') ? await res.json() : await res.text();
    if (!res.ok) {
      const err = new Error((data && data.message) || `Erro HTTP ${res.status}`);
      err.status = res.status;
      err.code = data && data.error;
      err.details = data && data.details;
      throw err;
    }
    return data;
  }

  function isRelayPreview() {
    return window.location.pathname.includes('/preview/');
  }

  async function fetchPreviewProviders() {
    let agConnected = false;
    let agDetail = 'Inicie o servidor Node (`node src/server.js`) ou abra pelo Command Center.';
    if (isRelayPreview()) {
      try {
        const res = await fetch('/api/v1/antigravity/status');
        if (res.ok) {
          const d = await res.json();
          agConnected = Boolean(d && d.connected);
          agDetail = agConnected ? 'Conectado via Command Center Relay' : (d && d.message) || agDetail;
        }
      } catch { /* offline */ }
    }
    return [
      { id: 'antigravity-agent', name: 'Antigravity Creative Agent (Nano Banana)', capabilities: ['generate_image', 'edit_image', 'inpaint_mask'], status: agConnected ? 'connected' : 'pending_config', missingEnvVars: agConnected ? [] : ['ANTIGRAVITY_LS_ADDRESS'], detail: agDetail },
      { id: 'google-imagen', name: 'Google Imagen 3', capabilities: ['generate_image'], status: 'pending_config', missingEnvVars: ['GEMINI_API_KEY'], detail: 'Configure GEMINI_API_KEY no .env do servidor Node.' },
      { id: 'openai-image', name: 'OpenAI GPT-Image-1', capabilities: ['generate_image', 'edit_image', 'inpaint_mask'], status: 'pending_config', missingEnvVars: ['OPENAI_API_KEY'], detail: 'Configure OPENAI_API_KEY no .env do servidor Node.' },
      { id: 'removebg', name: 'Remove.bg Cutout', capabilities: ['remove_bg'], status: 'pending_config', missingEnvVars: ['REMOVEBG_API_KEY'], detail: 'Configure REMOVEBG_API_KEY no .env do servidor Node.' },
      { id: 'google-veo', name: 'Google Veo (Video AI)', capabilities: ['generate_video', 'image_to_video'], status: 'pending_config', missingEnvVars: ['GEMINI_API_KEY'], detail: 'Configure GEMINI_API_KEY com acesso Veo no .env do servidor.' },
      { id: 'elevenlabs', name: 'ElevenLabs Voice AI', capabilities: ['generate_audio'], status: 'pending_config', missingEnvVars: ['ELEVENLABS_API_KEY'], detail: 'Configure ELEVENLABS_API_KEY no .env do servidor.' },
      { id: 'ffmpeg-render', name: 'FFmpeg Media Pipeline', capabilities: ['render_video'], status: 'pending_config', missingEnvVars: [], missingTools: ['ffmpeg'], detail: 'Instale FFmpeg no servidor Node para exportar MP4.' }
    ];
  }

  function buildMissionPromptRelay({ jobId, prompt, formatKey, aesthetic }) {
    const f = FORMATS[formatKey] || FORMATS.card_square;
    const aspect = f.key === 'post_portrait' ? '4:5' : f.key === 'story_vertical' ? '9:16' : f.key === 'banner_wide' ? '16:9' : '1:1';
    const outImg = `${DEFAULT_GENERATED_DIR}/${jobId}.png`;
    const outJson = `${DEFAULT_GENERATED_DIR}/${jobId}.json`;
    return [
      '# Missão KDesigner — Produção Visual Profissional',
      `Job ID: ${jobId}`,
      `Formato: ${f.width}x${f.height} (${aspect}) | Estética: ${aesthetic || 'commercial'}`,
      `Pedido do Usuário: "${prompt}"`,
      'Diretriz obrigatória: atue como diretor de arte e fotógrafo sênior; invoque `image-generator` (Nano Banana) para gerar imagem fotorrealista/publicitária (nunca clipart ou desenho simples), mantendo textos visíveis em português.',
      `Salve a imagem final exatamente em: ${outImg}`,
      `Grave o manifesto JSON em: ${outJson}`,
      JSON.stringify({ jobId, status: 'completed', title: prompt.slice(0, 60), prompt, width: f.width, height: f.height, imageFile: `${jobId}.png`, createdAt: new Date().toISOString() }, null, 2)
    ].join('\n');
  }

  function createEmptyScene(formatKey) {
    const f = FORMATS[formatKey] || FORMATS.card_square;
    return {
      schemaVersion: 1,
      width: f.width,
      height: f.height,
      theme: { category: 'commercial_art', style: 'commercial', palette: { primary: '#22c55e', secondary: '#38bdf8', backgroundStart: '#05070b', backgroundEnd: '#0f172a', textPrimary: '#ffffff', textMuted: '#cbd5e1' } },
      background: { type: 'gradient_mesh', colors: ['#05070b', '#0f172a'], angle: 135, pattern: 'none', glowColor: '#38bdf8', glowOpacity: 0 },
      filters: { brightness: 100, contrast: 100, saturate: 100, sepia: 0, blur: 0, vignette: 0 },
      layers: []
    };
  }

  function createFullBleedScene(imageUrl, width, height) {
    const s = createEmptyScene('card_square');
    s.width = width;
    s.height = height;
    s.layers = [{
      id: 'layer-ag-art',
      type: 'image',
      name: 'Arte Produzida por IA',
      src: imageUrl,
      x: Math.round(width / 2),
      y: Math.round(height / 2),
      width,
      height,
      borderRadius: 0,
      fit: 'cover',
      opacity: 1,
      visible: true,
      locked: false,
      filters: { brightness: 100, contrast: 100, saturate: 100, sepia: 0, blur: 0, vignette: 0 }
    }];
    return s;
  }

  /* =========================================================================
   * 3. CANVAS RENDERER (Color Grading + Resize Handles + Mask Brush)
   * ========================================================================= */
  const imgCache = new Map();

  function drawRoundedRect(ctx, x, y, w, h, r) {
    const rad = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function wrapLines(ctx, text, maxWidth) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    if (!words.length) return [''];
    const lines = [];
    let cur = '';
    for (const w of words) {
      const next = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(next).width <= maxWidth || !cur) cur = next;
      else { lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function getHandlePositions(l) {
    const x1 = l.x - l.width / 2;
    const y1 = l.y - l.height / 2;
    return [
      { id: 'nw', x: x1, y: y1 },
      { id: 'ne', x: x1 + l.width, y: y1 },
      { id: 'sw', x: x1, y: y1 + l.height },
      { id: 'se', x: x1 + l.width, y: y1 + l.height }
    ];
  }

  function renderCanvas(includeSelection) {
    const scene = state.scene;
    if (!scene) {
      els.emptyCanvasState.classList.remove('hidden');
      return;
    }
    const hasLayers = Array.isArray(scene.layers) && scene.layers.length > 0;
    els.emptyCanvasState.classList.toggle('hidden', hasLayers);

    const canvas = els.canvas;
    if (canvas.width !== scene.width || canvas.height !== scene.height) {
      canvas.width = scene.width;
      canvas.height = scene.height;
      els.maskCanvas.width = scene.width;
      els.maskCanvas.height = scene.height;
    }
    canvas.style.transform = state.zoom !== 1 ? `scale(${state.zoom})` : '';
    canvas.style.transformOrigin = 'center center';
    els.maskCanvas.style.transform = canvas.style.transform;
    els.maskCanvas.style.transformOrigin = 'center center';

    const ctx = canvas.getContext('2d');
    const { width, height, background, layers } = scene;
    const flt = scene.filters || { brightness: 100, contrast: 100, saturate: 100, sepia: 0, blur: 0, vignette: 0 };

    ctx.save();
    ctx.clearRect(0, 0, width, height);
    ctx.filter = `brightness(${flt.brightness ?? 100}%) contrast(${flt.contrast ?? 100}%) saturate(${flt.saturate ?? 100}%) sepia(${flt.sepia ?? 0}%) blur(${flt.blur ?? 0}px)`;

    const colors = (background && background.colors) || ['#05070b', '#0f172a'];
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, colors[0] || '#05070b');
    grad.addColorStop(1, colors[1] || colors[0] || '#0f172a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    for (const layer of layers) {
      if (layer.visible === false) continue;
      ctx.save();
      ctx.globalAlpha = typeof layer.opacity === 'number' ? layer.opacity : 1;
      const left = layer.x - layer.width / 2;
      const top = layer.y - layer.height / 2;

      if (layer.type === 'image' && layer.src) {
        let img = imgCache.get(layer.src);
        if (!img) {
          img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => renderCanvas(true);
          img.src = layer.src;
          imgCache.set(layer.src, img);
        }
        if (img.complete && img.naturalWidth > 0) {
          if (layer.borderRadius > 0) {
            drawRoundedRect(ctx, left, top, layer.width, layer.height, layer.borderRadius);
            ctx.clip();
          }
          ctx.drawImage(img, left, top, layer.width, layer.height);
        }
      } else if (layer.type === 'shape') {
        ctx.fillStyle = layer.fill || 'rgba(255,255,255,0.12)';
        ctx.strokeStyle = layer.stroke || 'rgba(255,255,255,0.28)';
        ctx.lineWidth = layer.strokeWidth || 2;
        if (layer.shape === 'circle') {
          ctx.beginPath();
          ctx.ellipse(layer.x, layer.y, layer.width / 2, layer.height / 2, 0, 0, Math.PI * 2);
          ctx.fill();
          if (layer.strokeWidth > 0) ctx.stroke();
        } else {
          drawRoundedRect(ctx, left, top, layer.width, layer.height, layer.borderRadius || 0);
          ctx.fill();
          if (layer.strokeWidth > 0) ctx.stroke();
        }
      } else if (layer.type === 'badge' || layer.type === 'cta') {
        ctx.fillStyle = layer.fill || '#22c55e';
        ctx.strokeStyle = layer.borderColor || 'rgba(255,255,255,0.25)';
        ctx.lineWidth = 2;
        drawRoundedRect(ctx, left, top, layer.width, layer.height, layer.borderRadius ?? 999);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = layer.textColor || '#03120a';
        ctx.font = `800 ${layer.fontSize || 24}px Inter, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(layer.text || '', layer.x, layer.y);
      } else if (layer.type === 'text') {
        ctx.fillStyle = layer.color || '#ffffff';
        ctx.font = `${layer.fontWeight || 800} ${layer.fontSize || 64}px Inter, sans-serif`;
        ctx.textAlign = layer.align || 'center';
        ctx.textBaseline = 'middle';
        if (layer.shadow !== false) {
          ctx.shadowColor = 'rgba(0,0,0,0.55)';
          ctx.shadowBlur = 18;
          ctx.shadowOffsetY = 6;
        }
        const lines = wrapLines(ctx, layer.text, layer.width);
        const step = (layer.fontSize || 64) * (layer.lineHeight || 1.12);
        const startY = layer.y - ((lines.length - 1) * step) / 2;
        const textX = layer.align === 'left' ? left : layer.align === 'right' ? left + layer.width : layer.x;
        lines.forEach((line, i) => ctx.fillText(line, textX, startY + i * step));
      }
      ctx.restore();
    }

    ctx.restore();

    // Vignette overlay
    if ((flt.vignette || 0) > 0) {
      const vg = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.25, width / 2, height / 2, Math.hypot(width, height) * 0.55);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, `rgba(0,0,0,${Math.min(0.85, flt.vignette / 100)})`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, width, height);
    }

    // Selection bounding box & corner resize handles
    if (includeSelection !== false && state.selectedLayerId && !state.maskMode) {
      const sel = layers.find((l) => l.id === state.selectedLayerId);
      if (sel && sel.visible !== false) {
        ctx.save();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 6]);
        ctx.strokeRect(sel.x - sel.width / 2, sel.y - sel.height / 2, sel.width, sel.height);
        ctx.setLineDash([]);
        ctx.fillStyle = '#ffffff';
        for (const h of getHandlePositions(sel)) {
          ctx.fillRect(h.x - 9, h.y - 9, 18, 18);
          ctx.strokeRect(h.x - 9, h.y - 9, 18, 18);
        }
        ctx.restore();
      }
    }
  }

  function pushHistory(scene) {
    const snap = JSON.stringify(scene);
    if (state.history[state.historyIndex] === snap) return;
    state.history = state.history.slice(0, state.historyIndex + 1);
    state.history.push(snap);
    if (state.history.length > 30) state.history.shift();
    state.historyIndex = state.history.length - 1;
    els.undoBtn.disabled = state.historyIndex <= 0;
    els.redoBtn.disabled = state.historyIndex >= state.history.length - 1;
  }

  function stopPolling() {
    if (state.pollTimer) {
      clearInterval(state.pollTimer);
      state.pollTimer = null;
    }
    if (state.shimmerTimer) {
      clearInterval(state.shimmerTimer);
      state.shimmerTimer = null;
    }
  }

  function getShimmerState(elapsedSec) {
    const t = Math.max(0, Number(elapsedSec) || 0);
    const pct = Math.min(96, Math.max(8, Math.round(96 * (1 - Math.exp(-t / 18)))));
    if (t < 5) {
      return { phase: 'Interpretando briefing e direção de arte', pct };
    }
    if (t < 14) {
      return { phase: 'Fazendo um esboço', pct };
    }
    if (t < 28) {
      return { phase: 'Compondo iluminação e fotografia', pct };
    }
    return { phase: 'Finalizando tipografia e acabamento', pct };
  }

  function startShimmerTicker(startedAt, label) {
    if (state.shimmerTimer) clearInterval(state.shimmerTimer);
    const apply = () => {
      const elapsed = (Date.now() - startedAt) / 1000;
      const sh = getShimmerState(elapsed);
      if (els.shimmerPhaseLabel) els.shimmerPhaseLabel.textContent = sh.phase;
      if (els.shimmerPctPill) els.shimmerPctPill.textContent = `${sh.pct}%`;
      if (els.jobOverlayDesc) els.jobOverlayDesc.textContent = `${label || 'Produzindo arte real com IA'} • ${Math.round(elapsed)}s`;
      const inlinePhase = document.getElementById('inlineShimmerPhase');
      const inlinePct = document.getElementById('inlineShimmerPct');
      if (inlinePhase) inlinePhase.textContent = sh.phase;
      if (inlinePct) inlinePct.textContent = `${sh.pct}%`;
    };
    apply();
    state.shimmerTimer = setInterval(apply, 900);
  }

  async function animateArtworkInVideo(imageUrl, title) {
    if (state.backendBase === null) {
      showToast('Inicie o servidor KDesigner para animar artes em vídeo.', true);
      return;
    }
    try {
      const { project } = await apiReq('/api/v1/projects', {
        method: 'POST',
        body: JSON.stringify({ name: `Vídeo — ${(title || 'Arte').slice(0, 32)}`, projectType: 'video', formatKey: 'banner_wide' })
      });
      state.activeProject = project;
      els.videoPromptInput.value = `Anúncio animado cinematográfico para ${title || 'minha marca'}`;
      switchView('video');
      const res = await apiReq(`/api/v1/projects/${encodeURIComponent(project.id)}/video/create-ad`, {
        method: 'POST',
        body: JSON.stringify({
          prompt: els.videoPromptInput.value,
          durationSec: 15,
          aspectRatio: els.videoAspectSelect.value || '16:9',
          generateVisuals: false
        })
      });
      if (res.timeline?.script?.scenes?.length) {
        res.timeline.script.scenes[0].backgroundImageUrl = imageUrl;
        res.timeline.script.scenes[0].visualStatus = 'ready';
        await apiReq(`/api/v1/projects/${encodeURIComponent(project.id)}/timeline`, {
          method: 'PUT',
          body: JSON.stringify(res.timeline)
        });
      }
      state.activeProject = res.project;
      state.activeProject.timeline = res.timeline;
      videoState.currentTime = 0;
      renderVideoDirectorThread(res.project.messages || []);
      renderTimeline(res.timeline);
      showToast('Arte carregada como cena de abertura! Clique em "✨ Gerar Cenas Reais IA" para completar as demais.');
    } catch (err) {
      showToast(err.message, true);
    }
  }

  /* =========================================================================
   * 4. UI RENDERERS
   * ========================================================================= */
  function populateCategorySelects() {
    for (const sel of [els.dashCategorySelect, els.studioCategorySelect]) {
      sel.replaceChildren();
      for (const c of state.categories) {
        const opt = document.createElement('option');
        opt.value = c.key;
        opt.textContent = c.name;
        sel.appendChild(opt);
      }
    }
  }

  function renderProviderStrip() {
    const anyImageConnected = state.providers.some((p) => p.status === 'connected' && p.capabilities.includes('generate_image'));
    els.bridgeDot.classList.toggle('online', anyImageConnected);
    els.bridgeLabel.textContent = anyImageConnected ? 'IA Real Conectada' : 'Provedor Pendente';

    els.dashProviderStrip.replaceChildren();
    for (const p of state.providers) {
      const chip = document.createElement('div');
      chip.className = 'provider-chip';
      const dot = document.createElement('span');
      dot.className = 'badge-dot' + (p.status === 'connected' ? ' connected' : '');
      const text = document.createElement('span');
      text.textContent = `${p.name} • ${p.status === 'connected' ? 'Conectado' : 'Pendente'}`;
      chip.append(dot, text);
      els.dashProviderStrip.appendChild(chip);
    }

    const voiceProv = state.providers.find((p) => p.id === 'neural-voice');
    const voiceReady = voiceProv && voiceProv.status === 'connected';
    els.videoProviderBadge.textContent = voiceReady
      ? (voiceProv.elevenLabsReady ? 'Voz Neural PT-BR + ElevenLabs Ativos' : 'Voz Neural PT-BR Ativa')
      : 'Voz Pendente de Conexão';
    els.videoProviderBadge.classList.toggle('pending', !voiceReady);
  }

  function renderProjectsGrid() {
    els.projectsGrid.replaceChildren();
    if (!state.projects.length) {
      const p = document.createElement('p');
      p.className = 'muted-text';
      p.textContent = 'Nenhum projeto criado ainda. Use o campo acima para iniciar uma criação profissional!';
      els.projectsGrid.appendChild(p);
      return;
    }
    for (const proj of state.projects) {
      const card = document.createElement('div');
      card.className = 'project-card';
      const cover = document.createElement('div');
      cover.className = 'project-cover';
      if (proj.coverUrl) {
        const img = document.createElement('img');
        img.src = proj.coverUrl;
        img.alt = proj.name;
        cover.appendChild(img);
      } else {
        const empty = document.createElement('span');
        empty.className = 'project-cover-empty';
        empty.textContent = proj.projectType === 'video' ? '▶ Projeto de Vídeo' : '✦ Projeto Visual';
        cover.appendChild(empty);
      }
      const body = document.createElement('div');
      body.className = 'project-body';
      const title = document.createElement('strong');
      title.textContent = proj.name;
      const meta = document.createElement('span');
      meta.className = 'muted-text';
      meta.textContent = `${proj.projectType} • ${proj.formatKey} • ${proj.status}`;
      body.append(title, meta);
      const delBtn = document.createElement('button');
      delBtn.className = 'project-del-btn';
      delBtn.type = 'button';
      delBtn.title = 'Excluir projeto';
      delBtn.textContent = '✕';
      delBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        try {
          await apiReq(`/api/v1/projects/${encodeURIComponent(proj.id)}`, { method: 'DELETE' });
          showToast('Projeto excluído.');
          if (state.activeProject && state.activeProject.id === proj.id) {
            state.activeProject = null;
          }
          await refreshDashboard();
        } catch (err) { showToast(err.message, true); }
      });

      card.append(delBtn, cover, body);
      card.addEventListener('click', () => openProject(proj.id));
      els.projectsGrid.appendChild(card);
    }
  }

  function renderDirectorMessages(messages) {
    els.directorMessages.replaceChildren();
    if (!messages || !messages.length) {
      const intro = document.createElement('div');
      intro.className = 'chat-bubble director';
      const m = document.createElement('div');
      m.className = 'chat-meta';
      m.textContent = 'Diretor Criativo IA';
      const p = document.createElement('div');
      p.textContent = 'Descreva sua ideia ou envie uma foto. Eu defino direção fotográfica, iluminação, composição e aciono o provedor real mantendo o contexto entre cada ajuste.';
      intro.append(m, p);
      els.directorMessages.appendChild(intro);
      return;
    }

    const lastDirectorIdx = messages.reduce((acc, m, idx) => (m.role === 'director' ? idx : acc), -1);
    const activeCover = state.activeProject && state.activeProject.status === 'ready' ? state.activeProject.coverUrl : null;
    const resolvedCover = (activeCover && activeCover.startsWith('./') && state.backendBase)
      ? `${state.backendBase}${activeCover.slice(1)}`
      : activeCover;

    for (let i = 0; i < messages.length; i += 1) {
      const msg = messages[i];
      const b = document.createElement('div');
      b.className = `chat-bubble ${msg.role}`;
      const meta = document.createElement('div');
      meta.className = 'chat-meta';
      meta.textContent = msg.role === 'user' ? 'Você' : msg.role === 'director' ? 'Diretor Criativo' : 'Sistema';
      const content = document.createElement('div');
      const useDirectorSummary = msg.role === 'director' && msg.strategy && msg.strategy.directorSummary && i === lastDirectorIdx && resolvedCover;
      content.textContent = useDirectorSummary ? msg.strategy.directorSummary : msg.content;
      b.append(meta, content);

      // ChatGPT-style inline finished artwork card on latest completed director reply
      if (i === lastDirectorIdx && resolvedCover && msg.role === 'director') {
        const card = document.createElement('div');
        card.className = 'chat-art-card';
        const frame = document.createElement('div');
        frame.className = 'chat-art-frame';
        const img = document.createElement('img');
        img.src = resolvedCover;
        img.alt = (state.activeProject && state.activeProject.name) || 'Arte IA';
        frame.appendChild(img);

        const actions = document.createElement('div');
        actions.className = 'chat-art-actions';
        const dlBtn = document.createElement('a');
        dlBtn.className = 'btn-mini';
        dlBtn.href = resolvedCover;
        dlBtn.download = `${((state.activeProject && state.activeProject.name) || 'kdesigner-arte').replace(/[^a-zA-Z0-9_-]/g, '_')}.png`;
        dlBtn.textContent = '⬇ Baixar';

        const animBtn = document.createElement('button');
        animBtn.className = 'btn-mini';
        animBtn.type = 'button';
        animBtn.textContent = '▶ Animar em Vídeo';
        animBtn.addEventListener('click', () => animateArtworkInVideo(activeCover, state.activeProject && state.activeProject.name));

        const editBtn = document.createElement('button');
        editBtn.className = 'btn-mini';
        editBtn.type = 'button';
        editBtn.textContent = '✎ Pedir Ajuste';
        editBtn.addEventListener('click', () => { els.studioPromptInput.focus(); });

        actions.append(dlBtn, animBtn, editBtn);
        card.append(frame, actions);
        b.appendChild(card);
      }

      if (msg.strategy && msg.strategy.professionalPrompt) {
        const toggle = document.createElement('button');
        toggle.className = 'strategy-toggle';
        toggle.type = 'button';
        toggle.textContent = 'Ver direção de arte elaborada';
        const pre = document.createElement('pre');
        pre.className = 'strategy-pre hidden';
        pre.textContent = msg.strategy.professionalPrompt;
        toggle.addEventListener('click', () => pre.classList.toggle('hidden'));
        b.append(toggle, pre);
      }

      if (msg.role === 'system' && msg.jobId && state.activeProject && state.backendBase !== null) {
        const retryBtn = document.createElement('button');
        retryBtn.className = 'btn-mini mt-8';
        retryBtn.type = 'button';
        retryBtn.textContent = '↻ Tentar novamente';
        retryBtn.addEventListener('click', async () => {
          try {
            const res = await apiReq(`/api/v1/projects/${encodeURIComponent(state.activeProject.id)}/jobs/${encodeURIComponent(msg.jobId)}/retry`, { method: 'POST', body: '{}' });
            loadProjectIntoState(res.project);
            if (res.status === 'processing') startProjectPolling(res.project.id);
          } catch (err) { showToast(err.message, true); }
        });
        b.appendChild(retryBtn);
      }

      els.directorMessages.appendChild(b);
    }

    // Inline ChatGPT-style dot-matrix shimmer while generating
    if (state.activeProject && state.activeProject.status === 'generating') {
      const shCard = document.createElement('div');
      shCard.className = 'ai-shimmer-card inline';
      const dots = document.createElement('div'); dots.className = 'ai-dot-matrix';
      const phase = document.createElement('span'); phase.id = 'inlineShimmerPhase'; phase.className = 'ai-shimmer-phase'; phase.textContent = 'Fazendo um esboço';
      const pct = document.createElement('span'); pct.id = 'inlineShimmerPct'; pct.className = 'ai-shimmer-pct'; pct.textContent = '12%';
      shCard.append(dots, phase, pct);
      els.directorMessages.appendChild(shCard);
    }

    els.directorMessages.scrollTop = els.directorMessages.scrollHeight;
  }

  function renderLayersList() {
    els.layersList.replaceChildren();
    if (!state.scene || !state.scene.layers || !state.scene.layers.length) {
      const li = document.createElement('li');
      li.className = 'muted-text';
      li.textContent = 'Nenhuma camada ainda.';
      els.layersList.appendChild(li);
      return;
    }
    const rev = state.scene.layers.slice().reverse();
    for (const l of rev) {
      const li = document.createElement('li');
      li.className = 'layer-item' + (l.id === state.selectedLayerId ? ' selected' : '');
      const meta = document.createElement('div');
      meta.className = 'layer-meta';
      const s = document.createElement('strong'); s.textContent = l.name || l.type;
      const t = document.createElement('span'); t.textContent = l.type;
      meta.append(s, t);
      const vis = document.createElement('button');
      vis.className = 'btn-mini'; vis.type = 'button';
      vis.textContent = l.visible === false ? 'Oculto' : 'Visível';
      vis.addEventListener('click', (e) => {
        e.stopPropagation();
        l.visible = l.visible === false;
        pushHistory(state.scene); renderLayersList(); renderCanvas(true);
      });
      li.addEventListener('click', () => {
        state.selectedLayerId = l.id;
        renderLayersList(); syncInspector(); renderCanvas(true);
      });
      li.append(meta, vis);
      els.layersList.appendChild(li);
    }
  }

  function renderVersionsList(versions) {
    els.versionsList.replaceChildren();
    els.versionMeta.textContent = versions && versions.length ? `v${versions[0].versionNumber}` : 'v0';
    if (!versions || !versions.length) {
      const li = document.createElement('li');
      li.className = 'muted-text';
      li.textContent = 'Sem versões salvas ainda.';
      els.versionsList.appendChild(li);
      return;
    }
    for (const v of versions.slice(0, 15)) {
      const li = document.createElement('li'); li.className = 'compact-item';
      const meta = document.createElement('div'); meta.className = 'layer-meta';
      const strong = document.createElement('strong'); strong.textContent = `v${v.versionNumber} • ${v.engineUsed}`;
      const span = document.createElement('span'); span.textContent = v.prompt || 'Edição';
      meta.append(strong, span);
      const btn = document.createElement('button'); btn.className = 'btn-mini'; btn.type = 'button'; btn.textContent = 'Restaurar';
      btn.addEventListener('click', async () => {
        if (state.activeProject && state.activeProject.designId && state.backendBase !== null) {
          await apiReq(`/api/designs/${encodeURIComponent(state.activeProject.designId)}/versions/${encodeURIComponent(v.id)}/restore`, { method: 'POST', body: '{}' });
          await openProject(state.activeProject.id);
          showToast(`Versão v${v.versionNumber} restaurada.`);
        }
      });
      li.append(meta, btn);
      els.versionsList.appendChild(li);
    }
  }

  function syncInspector() {
    if (!state.scene) return;
    const flt = state.scene.filters || { brightness: 100, contrast: 100, saturate: 100, sepia: 0, blur: 0, vignette: 0 };
    document.getElementById('fltBrightness').value = flt.brightness ?? 100;
    document.getElementById('fltContrast').value = flt.contrast ?? 100;
    document.getElementById('fltSaturate').value = flt.saturate ?? 100;
    document.getElementById('fltSepia').value = flt.sepia ?? 0;
    document.getElementById('fltBlur').value = flt.blur ?? 0;
    document.getElementById('fltVignette').value = flt.vignette ?? 0;
    const bgc = (state.scene.background && state.scene.background.colors) || ['#05070b', '#0f172a'];
    document.getElementById('bgColorStart').value = /^#[0-9a-fA-F]{6}$/.test(bgc[0]) ? bgc[0] : '#05070b';
    document.getElementById('bgColorEnd').value = /^#[0-9a-fA-F]{6}$/.test(bgc[1]) ? bgc[1] : '#0f172a';

    const layer = state.selectedLayerId ? state.scene.layers.find((l) => l.id === state.selectedLayerId) : null;
    if (!layer) {
      els.selectedLayerTag.textContent = 'Cor & Fundo';
      els.layerInspector.classList.add('hidden');
      els.colorGradingInspector.classList.remove('hidden');
      return;
    }
    els.selectedLayerTag.textContent = `${layer.name} (${layer.type})`;
    els.layerInspector.classList.remove('hidden');
    els.colorGradingInspector.classList.add('hidden');
    const hasText = ['text', 'badge', 'cta'].includes(layer.type);
    document.getElementById('propTextGroup').classList.toggle('hidden', !hasText);
    document.getElementById('propTypographyGroup').classList.toggle('hidden', !hasText);
    if (hasText) {
      document.getElementById('propText').value = layer.text || '';
      document.getElementById('propFontSize').value = layer.fontSize || 32;
      document.getElementById('propAlign').value = layer.align || 'center';
    }
    const c1 = layer.color || layer.fill || '#ffffff';
    const c2 = layer.textColor || layer.stroke || '#22c55e';
    document.getElementById('propPrimaryColor').value = /^#[0-9a-fA-F]{6}$/.test(c1) ? c1 : '#ffffff';
    document.getElementById('propSecondaryColor').value = /^#[0-9a-fA-F]{6}$/.test(c2) ? c2 : '#22c55e';
    document.getElementById('propX').value = Math.round(layer.x);
    document.getElementById('propY').value = Math.round(layer.y);
    document.getElementById('propW').value = Math.round(layer.width);
    document.getElementById('propH').value = Math.round(layer.height);
    document.getElementById('propOpacity').value = layer.opacity ?? 1;
    document.getElementById('propRadius').value = layer.borderRadius ?? 0;
  }

  /* =========================================================================
   * 4B. REAL 60FPS 2D MOTION GRAPHICS RENDERER + AUDIO PLAYER + WEBM EXPORT
   * ========================================================================= */
  const videoState = {
    playing: false,
    recording: false,
    currentTime: 0,
    totalDuration: 15,
    rafId: null,
    lastFrameTs: 0,
    activeSceneId: null,
    audioCtx: null,
    masterGain: null,
    musicGain: null,
    voiceGain: null,
    destStream: null,
    musicOscs: [],
    sceneAudioEl: null,
    sceneAudioCache: new Map(),
    bgImageCache: new Map()
  };

  function easeOutExpo(t) { return t >= 1 ? 1 : 1 - Math.pow(2, -10 * Math.max(0, t)); }
  function easeOutBack(t) {
    const c1 = 1.70158, c3 = c1 + 1;
    const x = Math.max(0, Math.min(1, t));
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  }
  function formatTimeSec(s) {
    const clamped = Math.max(0, Number(s) || 0);
    const m = Math.floor(clamped / 60);
    const sec = Math.floor(clamped % 60);
    const d = Math.floor((clamped % 1) * 10);
    return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${d}`;
  }

  function getActiveTimelineScenes() {
    const tl = state.activeProject && state.activeProject.timeline;
    return (tl && tl.script && Array.isArray(tl.script.scenes)) ? tl.script.scenes : [];
  }

  function getTimelinePalette() {
    const tl = state.activeProject && state.activeProject.timeline;
    return (tl && tl.script && tl.script.palette) || {
      bgStart: '#030816', bgEnd: '#0f172a', accent: '#22c55e', accent2: '#38bdf8', text: '#ffffff', muted: '#cbd5e1'
    };
  }

  function getVideoCanvasSize(aspectRatio) {
    if (aspectRatio === '9:16') return { w: 720, h: 1280 };
    if (aspectRatio === '1:1') return { w: 960, h: 960 };
    return { w: 1280, h: 720 };
  }

  function drawMotionGraphic(ctx, kind, w, h, t, pal) {
    ctx.save();
    const cx = w > h ? w * 0.77 : w * 0.5;
    const cy = w > h ? h * 0.48 : h * 0.28;
    const s = Math.min(w, h) / 720;
    ctx.translate(cx, cy);
    ctx.scale(s, s);

    if (kind === 'sports_emblem') {
      ctx.rotate(Math.sin(t * 0.8) * 0.06);
      ctx.strokeStyle = pal.accent2;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 128 + Math.sin(t * 3) * 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = pal.accent;
      ctx.globalAlpha = 0.22;
      ctx.beginPath();
      ctx.arc(0, 0, 108, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = pal.accent2;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const ang = (i * Math.PI) / 5 - Math.PI / 2 + t * 0.3;
        const r = i % 2 === 0 ? 64 : 28;
        if (i === 0) ctx.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
        else ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
      }
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'food_sizzle') {
      for (let i = 0; i < 4; i++) {
        ctx.strokeStyle = i % 2 === 0 ? pal.accent : pal.accent2;
        ctx.globalAlpha = 0.24 + 0.12 * Math.sin(t * 2 + i);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 56 + i * 28 + Math.sin(t * 2.5 + i) * 5, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (kind === 'promo_tag') {
      const pulse = 1 + Math.sin(t * 5) * 0.05;
      ctx.scale(pulse, pulse);
      ctx.rotate(-0.12 + Math.sin(t * 2) * 0.04);
      ctx.fillStyle = pal.accent;
      ctx.globalAlpha = 0.85;
      drawRoundedRect(ctx, -95, -58, 190, 116, 22);
      ctx.fill();
      ctx.strokeStyle = pal.accent2;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = '#05070b';
      ctx.font = '900 44px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('%', 0, 2);
    } else if (kind === 'equalizer_bars') {
      for (let i = -4; i <= 4; i++) {
        const bh = 36 + Math.abs(Math.sin(t * 4.5 + i * 0.7)) * 120;
        ctx.fillStyle = i % 2 === 0 ? pal.accent : pal.accent2;
        ctx.globalAlpha = 0.75;
        drawRoundedRect(ctx, i * 22 - 7, -bh / 2, 14, bh, 7);
        ctx.fill();
      }
    } else if (kind === 'luxury_frame') {
      ctx.rotate(t * 0.18);
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(-100, -100, 200, 200);
      ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = pal.accent2;
      ctx.globalAlpha = 0.7;
      ctx.strokeRect(-84, -84, 168, 168);
    } else {
      // tech_orbit / minimal_grid
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = 0.65;
      ctx.beginPath(); ctx.arc(0, 0, 115, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([12, 10]);
      ctx.rotate(t * 0.45);
      ctx.strokeStyle = pal.accent2;
      ctx.beginPath(); ctx.arc(0, 0, 82, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = pal.accent;
      ctx.beginPath(); ctx.arc(115, 0, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = pal.accent2;
      ctx.beginPath(); ctx.arc(0, 0, 20 + Math.sin(t * 3) * 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function resolveMediaUrl(url) {
    if (!url) return '';
    return (url.startsWith('./') && state.backendBase) ? `${state.backendBase}${url.slice(1)}` : url;
  }

  function drawCoverImageWithMotion(ctx, img, w, h, p, motion, alpha) {
    if (!img || !img.complete || img.naturalWidth === 0) return false;
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    const coverScale = Math.max(w / iw, h / ih);
    let zoom = 1.04;
    let panX = 0;
    let panY = 0;
    if (motion === 'pull_out') {
      zoom = 1.14 - p * 0.10;
    } else if (motion === 'pan_right') {
      zoom = 1.12;
      panX = (p - 0.5) * -w * 0.08;
    } else if (motion === 'pan_left') {
      zoom = 1.12;
      panX = (0.5 - p) * -w * 0.08;
    } else {
      zoom = 1.0 + p * 0.11;
    }
    const drawW = iw * coverScale * zoom;
    const drawH = ih * coverScale * zoom;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, (w - drawW) / 2 + panX, (h - drawH) / 2 + panY, drawW, drawH);
    ctx.restore();
    return true;
  }

  function getCachedBgImage(url) {
    if (!url) return null;
    const resolved = resolveMediaUrl(url);
    let img = videoState.bgImageCache.get(resolved);
    if (!img) {
      img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = resolved;
      videoState.bgImageCache.set(resolved, img);
    }
    return img;
  }

  function drawCanvasShimmer(ctx, w, h, timeSec, sceneIndex) {
    ctx.save();
    ctx.fillStyle = '#04060b';
    ctx.fillRect(0, 0, w, h);
    const step = 28;
    for (let x = 14; x < w; x += step) {
      for (let y = 14; y < h; y += step) {
        const dist = Math.hypot(x - (w * (0.5 + 0.22 * Math.sin(timeSec * 1.1))), y - (h * (0.5 + 0.16 * Math.cos(timeSec * 0.9))));
        const pulse = Math.max(0.08, Math.min(0.85, 1 - dist / (Math.max(w, h) * 0.52)));
        ctx.fillStyle = `rgba(96, 165, 250, ${pulse * 0.55})`;
        ctx.beginPath();
        ctx.arc(x, y, 1.5 + pulse * 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = 'rgba(241, 245, 249, 0.9)';
    ctx.font = '600 22px Inter, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Produzindo cena cinematográfica ${sceneIndex} com IA...`, 34, 46);
    ctx.restore();
  }

  function renderMotionAdFrame(timeSec) {
    const canvas = els.videoPreviewCanvas;
    if (!canvas) return;
    const tl = state.activeProject && state.activeProject.timeline;
    const scenes = getActiveTimelineScenes();
    const aspect = (tl && tl.aspectRatio) || '16:9';
    const dim = getVideoCanvasSize(aspect);
    if (canvas.width !== dim.w || canvas.height !== dim.h) {
      canvas.width = dim.w;
      canvas.height = dim.h;
    }
    const { w, h } = dim;
    const ctx = canvas.getContext('2d');
    const pal = getTimelinePalette();

    // Base animated background gradient
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, pal.bgStart);
    bg.addColorStop(1, pal.bgEnd);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    if (!scenes.length) {
      ctx.fillStyle = pal.text;
      ctx.font = '800 36px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Descreva seu anúncio e clique em "Criar Vídeo 2D"', w / 2, h / 2 - 14);
      ctx.fillStyle = pal.muted;
      ctx.font = '500 19px Inter, sans-serif';
      ctx.fillText('Cenas cinematográficas IA + Câmera em movimento + Voz PT-BR + Exportação MP4', w / 2, h / 2 + 28);
      return;
    }

    const total = Number(tl.durationSec) || scenes.reduce((acc, s) => acc + (s.durationSec || 3), 0);
    videoState.totalDuration = total;
    const clamped = Math.max(0, Math.min(total - 0.001, timeSec));
    const sceneIdx = scenes.findIndex((s) => clamped >= s.startSec && clamped < s.startSec + s.durationSec);
    const activeIdx = sceneIdx >= 0 ? sceneIdx : scenes.length - 1;
    const scene = scenes[activeIdx];
    const prevScene = activeIdx > 0 ? scenes[activeIdx - 1] : null;
    const localT = Math.max(0, clamped - scene.startSec);
    const dur = Math.max(0.5, scene.durationSec || 3);
    const p = Math.min(1, localT / dur);

    // 1. Real AI Cinematography background with smooth camera choreography & cross-dissolve
    const curImg = getCachedBgImage(scene.backgroundImageUrl);
    const hasRealPhoto = curImg && curImg.complete && curImg.naturalWidth > 0;
    if (hasRealPhoto) {
      if (prevScene && prevScene.backgroundImageUrl && localT < 0.45) {
        const prevImg = getCachedBgImage(prevScene.backgroundImageUrl);
        drawCoverImageWithMotion(ctx, prevImg, w, h, 1, prevScene.cameraMotion || 'push_in', 1);
      }
      const dissolveAlpha = localT < 0.45 && prevScene && prevScene.backgroundImageUrl ? (localT / 0.45) : 1;
      drawCoverImageWithMotion(ctx, curImg, w, h, p, scene.cameraMotion || 'push_in', dissolveAlpha);

      // Directional cinema scrim so text reads like a theatrical trailer
      const scrim = ctx.createLinearGradient(0, 0, w > h ? w * 0.72 : 0, w > h ? 0 : h);
      scrim.addColorStop(0, 'rgba(3, 5, 10, 0.78)');
      scrim.addColorStop(0.55, 'rgba(3, 5, 10, 0.36)');
      scrim.addColorStop(1, 'rgba(3, 5, 10, 0.14)');
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, w, h);

      // Soft cinema vignette
      const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.58);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(0,0,0,0.52)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    } else if (scene.visualStatus === 'generating') {
      drawCanvasShimmer(ctx, w, h, timeSec, scene.index || (activeIdx + 1));
    } else {
      // Tasteful ambient radial glow orbs when no AI photo yet
      ctx.save();
      ctx.globalAlpha = 0.25;
      const g1 = ctx.createRadialGradient(
        w * (0.25 + 0.1 * Math.sin(timeSec * 0.6)), h * (0.3 + 0.1 * Math.cos(timeSec * 0.5)), 20,
        w * 0.35, h * 0.4, Math.max(w, h) * 0.55
      );
      g1.addColorStop(0, pal.accent);
      g1.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, w, h);

      const g2 = ctx.createRadialGradient(
        w * (0.78 - 0.08 * Math.cos(timeSec * 0.7)), h * (0.65 + 0.08 * Math.sin(timeSec * 0.4)), 20,
        w * 0.75, h * 0.65, Math.max(w, h) * 0.48
      );
      g2.addColorStop(0, pal.accent2);
      g2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // Subtle floating bokeh dust particles (restrained, cinema-grade)
    ctx.save();
    for (let i = 0; i < 12; i++) {
      const px = ((i * 197 + timeSec * (14 + (i % 4) * 6)) % (w + 40)) - 20;
      const py = ((i * 131 + Math.sin(timeSec * 0.8 + i) * 28) % h + h) % h;
      ctx.fillStyle = hasRealPhoto ? '#ffffff' : (i % 2 === 0 ? pal.accent : pal.accent2);
      ctx.globalAlpha = hasRealPhoto ? 0.11 : 0.16;
      ctx.beginPath(); ctx.arc(px, py, 1.5 + (i % 3), 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // Entry/exit transition transform
    const inEase = easeOutExpo(Math.min(1, localT / 0.55));
    const outFade = p > 0.88 ? Math.max(0, (1 - p) / 0.12) : 1;
    ctx.save();
    ctx.globalAlpha = Math.min(1, inEase) * outFade;
    if (scene.transition === 'slide_left' && !hasRealPhoto) {
      ctx.translate((1 - inEase) * w * 0.18, 0);
    }

    // Only draw geometric motif if there is no real AI photograph yet
    if (!hasRealPhoto && scene.visualStatus !== 'generating') {
      drawMotionGraphic(ctx, scene.motionGraphic, w, h, timeSec, pal);
    }

    // Text layout block (clean agency typography)
    const isWide = w > h;
    const textX = isWide ? w * 0.08 : w / 2;
    const align = isWide ? 'left' : 'center';
    const maxW = isWide ? w * 0.62 : w * 0.84;
    const baseY = isWide ? h * 0.36 : h * 0.46;

    // Eyebrow badge
    if (scene.badge) {
      const bEase = easeOutBack(Math.min(1, localT / 0.45));
      ctx.save();
      ctx.font = '800 16px Inter, sans-serif';
      const bw = Math.min(maxW, ctx.measureText(scene.badge).width + 36);
      const bx = isWide ? textX : w / 2 - bw / 2;
      ctx.translate(bx + bw / 2, baseY - 58);
      ctx.scale(bEase, bEase);
      ctx.fillStyle = pal.accent;
      drawRoundedRect(ctx, -bw / 2, -18, bw, 36, 18);
      ctx.fill();
      ctx.fillStyle = '#05070b';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(scene.badge, 0, 1);
      ctx.restore();
    }

    // Masked kinetic slide-up headline
    ctx.save();
    ctx.fillStyle = pal.text;
    const hSize = isWide ? (scene.headline && scene.headline.length > 20 ? 56 : 74) : 52;
    ctx.font = `900 ${hSize}px Inter, sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    const hLines = wrapLines(ctx, scene.headline || scene.title, maxW);
    const step = hSize * 1.06;
    hLines.forEach((ln, idx) => {
      const lineY = baseY + idx * step;
      const lineEase = easeOutExpo(Math.min(1, Math.max(0, localT - idx * 0.08) / 0.52));
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, lineY - hSize * 0.65, w, hSize * 1.3);
      ctx.clip();
      ctx.fillText(ln, textX, lineY + (1 - lineEase) * hSize * 0.8);
      ctx.restore();
    });
    ctx.restore();

    // Accent bar divider
    ctx.save();
    const barW = Math.min(120, maxW * 0.35) * easeOutExpo(Math.min(1, localT / 0.6));
    ctx.fillStyle = pal.accent;
    ctx.fillRect(isWide ? textX : w / 2 - barW / 2, baseY + hLines.length * step - 6, barW, 4);
    ctx.restore();

    // Subheadline
    if (scene.subheadline) {
      ctx.save();
      ctx.globalAlpha = easeOutExpo(Math.min(1, Math.max(0, localT - 0.18) / 0.5)) * outFade;
      ctx.fillStyle = '#f1f5f9';
      ctx.font = `600 ${isWide ? 24 : 21}px Inter, sans-serif`;
      ctx.textAlign = align;
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.65)';
      ctx.shadowBlur = 14;
      const sLines = wrapLines(ctx, scene.subheadline, maxW);
      const syStart = baseY + hLines.length * step + 28;
      sLines.slice(0, 2).forEach((ln, idx) => ctx.fillText(ln, textX, syStart + idx * 32));
      ctx.restore();
    }

    // Pulsing CTA button on final / CTA scenes
    if (scene.cta) {
      const pulse = 1 + Math.sin(timeSec * 5) * 0.03;
      const cy = isWide ? h * 0.72 : h * 0.75;
      ctx.save();
      ctx.font = '800 22px Inter, sans-serif';
      const cw = Math.max(250, ctx.measureText(scene.cta).width + 54);
      const cx = isWide ? textX + cw / 2 : w / 2;
      ctx.translate(cx, cy);
      ctx.scale(pulse, pulse);
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 20;
      ctx.fillStyle = pal.accent;
      drawRoundedRect(ctx, -cw / 2, -30, cw, 60, 30);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#03120a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(scene.cta, 0, 1);
      ctx.restore();
    }

    ctx.restore();

    // Synchronized minimal cinema subtitle bar at bottom
    if (scene.narration) {
      ctx.save();
      ctx.font = `600 ${isWide ? 20 : 19}px Inter, sans-serif`;
      const capLines = wrapLines(ctx, scene.narration, w * 0.78);
      const barH = capLines.length * 26 + 18;
      ctx.fillStyle = 'rgba(4, 6, 12, 0.72)';
      drawRoundedRect(ctx, w * 0.1, h - barH - 22, w * 0.8, barH, 12);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      capLines.forEach((ln, i) => ctx.fillText(ln, w / 2, h - barH - 22 + 23 + i * 25));
      ctx.restore();
    }

    // Top cinema progress bar
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(0, 0, w, 5);
    ctx.fillStyle = pal.accent;
    ctx.fillRect(0, 0, w * Math.min(1, clamped / Math.max(1, total)), 5);

    els.videoScrubber.max = String(total);
    els.videoScrubber.value = String(clamped);
    els.videoTimeLabel.textContent = `${formatTimeSec(clamped)} / ${formatTimeSec(total)}`;
  }

  function ensureAudioContext() {
    if (!videoState.audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      videoState.audioCtx = new AC();
      videoState.voiceGain = videoState.audioCtx.createGain();
      videoState.musicGain = videoState.audioCtx.createGain();
      videoState.masterGain = videoState.audioCtx.createGain();
      videoState.destStream = videoState.audioCtx.createMediaStreamDestination();

      videoState.voiceGain.connect(videoState.masterGain);
      videoState.musicGain.connect(videoState.masterGain);
      videoState.masterGain.connect(videoState.audioCtx.destination);
      videoState.masterGain.connect(videoState.destStream);
    }
    if (videoState.audioCtx.state === 'suspended') {
      videoState.audioCtx.resume().catch(() => {});
    }
    videoState.voiceGain.gain.value = Number(els.voiceVolumeSlider.value);
    videoState.musicGain.gain.value = Number(els.musicVolumeSlider.value);
  }

  function startMusicBed() {
    stopMusicBed();
    const tl = state.activeProject && state.activeProject.timeline;
    if (tl && tl.script && tl.script.musicEnabled === false) return;
    ensureAudioContext();
    const ctx = videoState.audioCtx;
    // Gentle warm ambient commercial chord pad
    const freqs = [110, 164.81, 220, 261.63];
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      osc.type = 'triangle';
      osc.frequency.value = f;
      filter.type = 'lowpass';
      filter.frequency.value = 520;
      gain.gain.value = 0.08;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(videoState.musicGain);
      osc.start();
      videoState.musicOscs.push({ osc, gain });
    }
  }

  function stopMusicBed() {
    for (const item of videoState.musicOscs) {
      try { item.osc.stop(); item.osc.disconnect(); } catch { /* ignore */ }
    }
    videoState.musicOscs = [];
  }

  function stopSceneAudio() {
    if (videoState.sceneAudioEl) {
      try { videoState.sceneAudioEl.pause(); videoState.sceneAudioEl.currentTime = 0; } catch { /* ignore */ }
      videoState.sceneAudioEl = null;
    }
    videoState.activeSceneId = null;
  }

  function playSceneVoiceIfNeeded(timeSec) {
    const scenes = getActiveTimelineScenes();
    const scene = scenes.find((s) => timeSec >= s.startSec && timeSec < s.startSec + s.durationSec);
    if (!scene || scene.id === videoState.activeSceneId) return;
    stopSceneAudio();
    videoState.activeSceneId = scene.id;
    if (!scene.audioUrl) return;

    try {
      ensureAudioContext();
      const base = state.backendBase || '';
      const src = scene.audioUrl.startsWith('./') && base ? `${base}${scene.audioUrl.slice(1)}` : scene.audioUrl;
      let node = videoState.sceneAudioCache.get(src);
      if (!node) {
        const audio = new Audio();
        audio.crossOrigin = 'anonymous';
        audio.src = src;
        const srcNode = videoState.audioCtx.createMediaElementSource(audio);
        srcNode.connect(videoState.voiceGain);
        node = { audio, srcNode };
        videoState.sceneAudioCache.set(src, node);
      }
      node.audio.currentTime = Math.max(0, timeSec - scene.startSec);
      node.audio.play().catch(() => {});
      videoState.sceneAudioEl = node.audio;
    } catch { /* ignore */ }
  }

  function pauseVideoPlayback() {
    videoState.playing = false;
    if (videoState.rafId) { cancelAnimationFrame(videoState.rafId); videoState.rafId = null; }
    stopSceneAudio();
    stopMusicBed();
    els.videoPlayBtn.textContent = '▶ Play';
  }

  function startVideoPlayback(onEnded) {
    const scenes = getActiveTimelineScenes();
    if (!scenes.length) { showToast('Crie um anúncio 2D primeiro.', true); return; }
    ensureAudioContext();
    startMusicBed();
    videoState.playing = true;
    videoState.lastFrameTs = performance.now();
    els.videoPlayBtn.textContent = '⏸ Pausar';

    const tick = (now) => {
      if (!videoState.playing) return;
      const dt = (now - videoState.lastFrameTs) / 1000;
      videoState.lastFrameTs = now;
      videoState.currentTime += dt;
      if (videoState.currentTime >= videoState.totalDuration) {
        videoState.currentTime = videoState.totalDuration;
        renderMotionAdFrame(videoState.currentTime);
        pauseVideoPlayback();
        if (onEnded) onEnded();
        return;
      }
      playSceneVoiceIfNeeded(videoState.currentTime);
      renderMotionAdFrame(videoState.currentTime);
      videoState.rafId = requestAnimationFrame(tick);
    };
    videoState.rafId = requestAnimationFrame(tick);
  }

  function exportWebmWithAudio() {
    const scenes = getActiveTimelineScenes();
    if (!scenes.length) { showToast('Crie um anúncio 2D primeiro.', true); return; }
    if (typeof MediaRecorder === 'undefined') {
      showToast('Seu navegador não suporta gravação MediaRecorder (.webm).', true);
      return;
    }
    pauseVideoPlayback();
    ensureAudioContext();
    videoState.currentTime = 0;
    videoState.recording = true;
    els.videoExportWebmBtn.disabled = true;
    els.videoExportWebmBtn.textContent = 'Gravando...';

    const canvasStream = els.videoPreviewCanvas.captureStream(30);
    const mixed = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...videoState.destStream.stream.getAudioTracks()
    ]);
    const chunks = [];
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
      ? 'video/webm;codecs=vp9,opus'
      : 'video/webm';
    const rec = new MediaRecorder(mixed, { mimeType: mime, videoBitsPerSecond: 4_000_000 });
    rec.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) chunks.push(ev.data); };
    rec.onstop = () => {
      videoState.recording = false;
      els.videoExportWebmBtn.disabled = false;
      els.videoExportWebmBtn.textContent = '⬇ Exportar Vídeo (.webm)';
      const blob = new Blob(chunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(els.projectNameInput.value || 'kdesigner-anuncio-2d').replace(/[^a-zA-Z0-9_-]/g, '_')}.webm`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('✅ Vídeo 2D animado com áudio exportado (.webm)!');
    };
    rec.start();
    startVideoPlayback(() => {
      setTimeout(() => { if (rec.state !== 'inactive') rec.stop(); }, 250);
    });
  }

  function renderVideoDirectorThread(messages) {
    if (!els.videoDirectorThread) return;
    els.videoDirectorThread.replaceChildren();
    const list = (messages || []).slice(-12);
    if (!list.length) {
      const b = document.createElement('div'); b.className = 'chat-bubble director';
      b.textContent = 'Peça alterações como: "Muda para vermelho", "Troque para voz masculina", "Título da cena 1 \'OFERTA RELÂMPAGO\'" ou "Melhore a narração".';
      els.videoDirectorThread.appendChild(b);
      return;
    }
    for (const msg of list) {
      const b = document.createElement('div');
      b.className = `chat-bubble ${msg.role}`;
      const m = document.createElement('div');
      m.className = 'chat-meta';
      m.textContent = msg.role === 'user' ? 'Você' : 'Diretor IA';
      const c = document.createElement('div');
      c.textContent = msg.content;
      b.append(m, c);
      els.videoDirectorThread.appendChild(b);
    }
    els.videoDirectorThread.scrollTop = els.videoDirectorThread.scrollHeight;
  }

  function renderVideoScenesStatusBar() {
    if (!els.videoScenesStatusBar) return;
    const scenes = getActiveTimelineScenes();
    if (!scenes.length) {
      els.videoScenesStatusBar.classList.add('hidden');
      return;
    }
    els.videoScenesStatusBar.classList.remove('hidden');
    els.videoScenesStatusBar.replaceChildren();
    const label = document.createElement('span');
    label.className = 'muted-text';
    label.textContent = 'Cenas IA:';
    els.videoScenesStatusBar.appendChild(label);
    for (const s of scenes) {
      const pill = document.createElement('span');
      const st = s.backgroundImageUrl ? 'ready' : (s.visualStatus || 'idle');
      pill.className = `scene-status-pill ${st}`;
      pill.textContent = st === 'ready'
        ? `Cena ${s.index} ✓`
        : st === 'generating'
          ? `Cena ${s.index} • Gerando...`
          : st === 'failed'
            ? `Cena ${s.index} ✕`
            : `Cena ${s.index} • Aguardando`;
      els.videoScenesStatusBar.appendChild(pill);
    }
  }

  function renderTimeline(timeline) {
    renderVideoScenesStatusBar();
    els.timelineTracks.replaceChildren();
    const tracks = (timeline && timeline.tracks) || [];
    if (!tracks.length) {
      const p = document.createElement('p');
      p.className = 'muted-text';
      p.textContent = 'Descreva o anúncio acima e clique em "Criar Vídeo 2D" para gerar cenas cinematográficas IA + voz PT-BR na timeline.';
      els.timelineTracks.appendChild(p);
      renderMotionAdFrame(0);
      return;
    }
    for (const track of tracks) {
      const row = document.createElement('div'); row.className = 'track-row';
      const head = document.createElement('div'); head.className = 'track-head'; head.textContent = track.name;
      const lane = document.createElement('div'); lane.className = 'track-lane';
      for (const clip of (track.clips || [])) {
        const el = document.createElement('div');
        el.className = `timeline-clip ${track.type}` + (state.activeClipRef && state.activeClipRef.clipId === clip.id ? ' selected' : '');
        const st = document.createElement('strong'); st.textContent = clip.label || 'Clipe';
        const sp = document.createElement('span');
        sp.textContent = track.type === 'audio'
          ? `${clip.durationSec}s • ${clip.sourceUrl ? 'MP3 Pronto' : 'Sem áudio'}`
          : track.type === 'video'
            ? `${clip.durationSec}s • ${clip.sourceUrl ? 'Cena IA ✓' : (clip.visualStatus === 'generating' ? 'Gerando IA...' : (clip.transition || 'sync'))}`
            : `${clip.durationSec}s • ${clip.transition || 'sync'}`;
        el.append(st, sp);
        el.addEventListener('click', () => selectTimelineClip(track.id, clip));
        lane.appendChild(el);
      }
      row.append(head, lane);
      els.timelineTracks.appendChild(row);
    }
    renderMotionAdFrame(videoState.currentTime);
  }

  function selectTimelineClip(trackId, clip) {
    const scenes = getActiveTimelineScenes();
    const scene = scenes.find((s) => s.id === clip.sceneId) || null;
    state.activeClipRef = { trackId, clipId: clip.id, sceneId: scene ? scene.id : null };
    els.selectedClipTag.textContent = scene ? `Cena ${scene.index}` : (clip.label || 'Clipe');
    for (const input of [els.clipHeadlineInput, els.clipSubheadlineInput, els.clipDurationInput, els.clipSpeedInput, els.clipTransitionInput, els.clipTextInput, els.reRecordSceneVoiceBtn, els.regenSingleSceneVisualBtn, els.deleteSceneBtn]) {
      if (input) input.disabled = false;
    }
    els.clipHeadlineInput.value = scene ? (scene.headline || '') : (clip.label || '');
    els.clipSubheadlineInput.value = scene ? (scene.subheadline || '') : '';
    els.clipDurationInput.value = scene ? scene.durationSec : (clip.durationSec || 3);
    els.clipSpeedInput.value = String((scene && scene.speed) || clip.speed || 1);
    els.clipTransitionInput.value = (scene && scene.transition) || clip.transition || 'fade';
    els.clipTextInput.value = scene ? (scene.narration || '') : (clip.text || '');
    if (scene) {
      videoState.currentTime = scene.startSec + 0.6;
      renderMotionAdFrame(videoState.currentTime);
    }
    renderTimeline(state.activeProject && state.activeProject.timeline);
  }

  /* =========================================================================
   * 5. DATA LOADING & ACTIONS
   * ========================================================================= */
  async function refreshDashboard() {
    try {
      if (await detectBackendBase() !== null) {
        const [provRes, catRes, projRes] = await Promise.all([
          apiReq('/api/v1/providers'),
          apiReq('/api/v1/categories'),
          apiReq('/api/v1/projects')
        ]);
        state.providers = provRes.providers || [];
        state.categories = catRes.categories || DEFAULT_CATEGORIES;
        state.projects = projRes.projects || [];
      } else {
        state.providers = await fetchPreviewProviders();
      }
      populateCategorySelects();
      renderProviderStrip();
      renderProjectsGrid();
    } catch (err) {
      showToast(err.message, true);
    }
  }

  function loadProjectIntoState(project) {
    state.activeProject = project;
    els.projectNameInput.value = project.name || 'Projeto';
    els.formatSelect.value = project.formatKey || 'card_square';
    els.studioCategorySelect.value = project.categoryKey || 'commercial_art';

    if (project.projectType === 'video') {
      pauseVideoPlayback();
      videoState.currentTime = 0;
      renderVideoDirectorThread(project.messages || []);
      renderTimeline(project.timeline);
      switchView('video');
      const anyGen = (project.timeline?.script?.scenes || []).some((s) => s.visualStatus === 'generating');
      if (anyGen) startVideoProjectPolling(project.id);
      return;
    }

    state.scene = project.design && project.design.scene
      ? JSON.parse(JSON.stringify(project.design.scene))
      : createEmptyScene(project.formatKey);
    if (!state.scene.filters) {
      state.scene.filters = { brightness: 100, contrast: 100, saturate: 100, sepia: 0, blur: 0, vignette: 0 };
    }
    state.selectedLayerId = null;
    state.history = [];
    state.historyIndex = -1;
    pushHistory(state.scene);

    els.jobOverlay.classList.toggle('hidden', project.status !== 'generating');
    renderDirectorMessages(project.messages || []);
    renderLayersList();
    renderVersionsList(project.versions || []);
    syncInspector();
    renderCanvas(true);
    switchView('studio');
  }

  async function openProject(projectId) {
    try {
      const { project } = await apiReq(`/api/v1/projects/${encodeURIComponent(projectId)}`);
      loadProjectIntoState(project);
      if (project.status === 'generating') startProjectPolling(project.id);
    } catch (err) {
      showToast(err.message, true);
    }
  }

  async function ensureVideoProject() {
    if (state.activeProject && state.activeProject.projectType === 'video') {
      renderTimeline(state.activeProject.timeline);
      return;
    }
    if (state.backendBase === null) return;
    const existing = state.projects.find((p) => p.projectType === 'video');
    if (existing) {
      const { project } = await apiReq(`/api/v1/projects/${encodeURIComponent(existing.id)}`);
      state.activeProject = project;
      renderTimeline(project.timeline);
      return;
    }
    const { project } = await apiReq('/api/v1/projects', {
      method: 'POST',
      body: JSON.stringify({ name: 'Novo Vídeo Publicitário', projectType: 'video', formatKey: 'banner_wide' })
    });
    state.activeProject = project;
    renderTimeline(project.timeline);
  }

  function startVideoProjectPolling(projectId) {
    if (videoState.visualPollTimer) clearInterval(videoState.visualPollTimer);
    const startedAt = Date.now();
    videoState.visualPollTimer = setInterval(async () => {
      const elapsed = Math.round((Date.now() - startedAt) / 1000);
      try {
        const { project } = await apiReq(`/api/v1/projects/${encodeURIComponent(projectId)}`);
        if (state.activeProject && state.activeProject.id === projectId) {
          state.activeProject = project;
          renderTimeline(project.timeline);
          const scenes = project.timeline?.script?.scenes || [];
          const stillGen = scenes.some((s) => s.visualStatus === 'generating');
          if (!stillGen) {
            clearInterval(videoState.visualPollTimer);
            videoState.visualPollTimer = null;
            const readyCount = scenes.filter((s) => s.backgroundImageUrl).length;
            showToast(`✅ Cenas cinematográficas concluídas (${readyCount}/${scenes.length})!`);
          }
        }
      } catch { /* retry */ }
      if (elapsed >= 300) {
        clearInterval(videoState.visualPollTimer);
        videoState.visualPollTimer = null;
      }
    }, 2500);
  }

  function startProjectPolling(projectId) {
    stopPolling();
    const startedAt = Date.now();
    els.jobOverlay.classList.remove('hidden');
    startShimmerTicker(startedAt, 'Agente Antigravity produzindo arte real');
    state.pollTimer = setInterval(async () => {
      const elapsed = Math.round((Date.now() - startedAt) / 1000);
      try {
        const { project } = await apiReq(`/api/v1/projects/${encodeURIComponent(projectId)}`);
        if (project.status === 'ready') {
          stopPolling();
          loadProjectIntoState(project);
          showToast('✅ Arte profissional concluída e carregada no canvas!');
        } else if (project.status === 'failed') {
          stopPolling();
          els.jobOverlay.classList.add('hidden');
          renderDirectorMessages(project.messages || []);
          showToast('Falha na geração da arte. Veja os detalhes no Diretor IA.', true);
        }
      } catch { /* retry */ }
      if (elapsed >= 300) {
        stopPolling();
        els.jobOverlay.classList.add('hidden');
        showToast('Tempo limite atingido aguardando resposta do provedor.', true);
      }
    }, 2200);
  }

  function startRelayPolling(jobId, prompt, width, height) {
    stopPolling();
    const startedAt = Date.now();
    els.jobOverlay.classList.remove('hidden');
    state.pollTimer = setInterval(async () => {
      const elapsed = Math.round((Date.now() - startedAt) / 1000);
      els.jobOverlayDesc.textContent = `Antigravity produzindo via Command Center • ${elapsed}s decorridos`;
      try {
        const res = await fetch(`./generated/${encodeURIComponent(jobId)}.json?t=${Date.now()}`);
        if (res.ok) {
          const manifest = await res.json();
          if (manifest && manifest.status === 'completed' && manifest.imageFile) {
            stopPolling();
            els.jobOverlay.classList.add('hidden');
            state.scene = createFullBleedScene(`./generated/${manifest.imageFile}?t=${Date.now()}`, Number(manifest.width) || width, Number(manifest.height) || height);
            pushHistory(state.scene);
            renderLayersList(); syncInspector(); renderCanvas(true);
            showToast('✅ Arte produzida pelo Antigravity carregada!');
          }
        }
      } catch { /* keep waiting */ }
      if (elapsed >= 300) {
        stopPolling();
        els.jobOverlay.classList.add('hidden');
      }
    }, 2200);
  }

  async function executeDirectorCommand({ prompt, categoryKey, aesthetic, formatKey, providerId, useMask }) {
    if (!prompt || prompt.trim().length < 3) {
      showToast('Descreva o que deseja criar ou editar.', true);
      return;
    }

    // Command Center static preview relay fallback
    if ((await detectBackendBase()) === null) {
      if (!isRelayPreview()) {
        showToast('Inicie o servidor KDesigner (`node src/server.js`) na porta 3010.', true);
        return;
      }
      const f = FORMATS[formatKey] || FORMATS.card_square;
      const jobId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const missionPrompt = buildMissionPromptRelay({ jobId, prompt, formatKey: f.key, aesthetic });
      const res = await fetch('/api/v1/antigravity/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: `KDesigner: ${prompt.slice(0, 48)}`, prompt: missionPrompt, model: 'flash', tags: ['kdesigner'] })
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.detail || 'Antigravity indisponível no Command Center.');
      }
      switchView('studio');
      state.scene = state.scene || createEmptyScene(f.key);
      renderCanvas(false);
      startRelayPolling(jobId, prompt, f.width, f.height);
      return;
    }

    // Ensure project exists
    if (!state.activeProject || state.activeProject.projectType === 'video') {
      const { project } = await apiReq('/api/v1/projects', {
        method: 'POST',
        body: JSON.stringify({ name: prompt.slice(0, 42), projectType: 'design', categoryKey, formatKey })
      });
      state.activeProject = project;
    }

    let maskAssetId = null;
    if (useMask && state.hasMaskStroke) {
      const maskDataUrl = els.maskCanvas.toDataURL('image/png');
      const uploadedMask = await apiReq('/api/v1/assets/upload', {
        method: 'POST',
        body: JSON.stringify({ projectId: state.activeProject.id, name: 'mascara-edicao.png', kind: 'mask', dataUrl: maskDataUrl, width: els.maskCanvas.width, height: els.maskCanvas.height })
      });
      maskAssetId = uploadedMask.asset.id;
    }

    const res = await apiReq(`/api/v1/projects/${encodeURIComponent(state.activeProject.id)}/director`, {
      method: 'POST',
      body: JSON.stringify({
        prompt,
        categoryKey,
        aesthetic: aesthetic || null,
        formatKey,
        providerId: providerId || 'auto',
        sourceAssetId: state.sourceAsset ? state.sourceAsset.id : null,
        maskAssetId
      })
    });

    loadProjectIntoState(res.project);
    if (res.status === 'processing') {
      startProjectPolling(res.project.id);
      showToast('Briefing elaborado pelo Diretor Criativo e enviado ao provedor real!');
    } else {
      showToast('✅ Arte profissional produzida e salva no projeto!');
    }
    clearMaskCanvas();
  }

  async function refreshAssets() {
    if (state.backendBase === null) {
      els.assetsGrid.replaceChildren();
      const p = document.createElement('p'); p.className = 'muted-text';
      p.textContent = 'Inicie `node src/server.js` na porta 3010 para usar a Biblioteca de Ativos persistente.';
      els.assetsGrid.appendChild(p);
      return;
    }
    try {
      const kind = els.assetFilterSelect.value;
      const qs = kind ? `?kind=${encodeURIComponent(kind)}` : '';
      const { assets } = await apiReq(`/api/v1/assets${qs}`);
      els.assetsGrid.replaceChildren();
      if (!assets.length) {
        const p = document.createElement('p'); p.className = 'muted-text';
        p.textContent = 'Nenhum ativo encontrado ainda.';
        els.assetsGrid.appendChild(p);
        return;
      }
      for (const a of assets) {
        const card = document.createElement('div'); card.className = 'asset-card';
        const thumb = document.createElement('div'); thumb.className = 'asset-thumb';
        const mediaUrl = (a.publicUrl && a.publicUrl.startsWith('./') && state.backendBase)
          ? `${state.backendBase}${a.publicUrl.slice(1)}`
          : a.publicUrl;
        if (a.kind === 'audio') {
          const aud = document.createElement('audio');
          aud.controls = true;
          aud.src = mediaUrl;
          aud.style.width = '100%';
          thumb.style.display = 'flex';
          thumb.style.alignItems = 'center';
          thumb.style.padding = '12px';
          thumb.appendChild(aud);
        } else if (a.kind === 'video') {
          const vid = document.createElement('video');
          vid.controls = true;
          vid.muted = true;
          vid.src = mediaUrl;
          vid.style.width = '100%';
          vid.style.height = '100%';
          vid.style.objectFit = 'cover';
          thumb.appendChild(vid);
        } else {
          const img = document.createElement('img'); img.src = mediaUrl; img.alt = a.name;
          thumb.appendChild(img);
        }
        const body = document.createElement('div'); body.className = 'asset-body';
        const strong = document.createElement('strong'); strong.textContent = a.name;
        const meta = document.createElement('span'); meta.className = 'muted-text';
        meta.textContent = `${a.kind} • ${Math.round((a.sizeBytes || 0) / 1024)} KB`;
        const actions = document.createElement('div'); actions.className = 'asset-actions';

        if (a.kind === 'audio' || a.kind === 'video') {
          const dlLink = document.createElement('a');
          dlLink.className = 'btn-mini';
          dlLink.href = mediaUrl;
          dlLink.download = a.name.replace(/[^a-zA-Z0-9._-]/g, '_') + (a.kind === 'audio' ? '.mp3' : '.mp4');
          dlLink.textContent = 'Baixar';
          actions.appendChild(dlLink);
        } else {
          const editBtn = document.createElement('button'); editBtn.className = 'btn-mini'; editBtn.type = 'button'; editBtn.textContent = 'Editar com IA';
          editBtn.addEventListener('click', () => {
            state.sourceAsset = a;
            els.sourceAssetLabel.textContent = `Base: ${a.name}`;
            els.sourceAssetBanner.classList.remove('hidden');
            state.scene = createFullBleedScene(mediaUrl, a.width || 1080, a.height || 1080);
            pushHistory(state.scene);
            switchView('studio');
            renderLayersList(); syncInspector(); renderCanvas(true);
          });
          actions.appendChild(editBtn);
        }
        const delBtn = document.createElement('button'); delBtn.className = 'btn-mini'; delBtn.type = 'button'; delBtn.textContent = 'Excluir';
        delBtn.addEventListener('click', async () => {
          await apiReq(`/api/v1/assets/${encodeURIComponent(a.id)}`, { method: 'DELETE' });
          refreshAssets();
        });
        actions.appendChild(delBtn);
        body.append(strong, meta, actions);
        card.append(thumb, body);
        els.assetsGrid.appendChild(card);
      }
    } catch (err) { showToast(err.message, true); }
  }

  async function refreshProvidersAndMetrics() {
    if (state.backendBase === null) {
      state.providers = await fetchPreviewProviders();
      renderProviderCards();
      els.metricsStrip.replaceChildren();
      const note = document.createElement('p'); note.className = 'muted-text';
      note.textContent = 'Métricas em tempo real disponíveis ao iniciar `node src/server.js`.';
      els.metricsStrip.appendChild(note);
      return;
    }
    try {
      const [provRes, metRes, tokRes] = await Promise.all([
        apiReq('/api/v1/providers'),
        apiReq('/api/v1/monitoring/metrics'),
        apiReq('/api/bridge/tokens')
      ]);
      state.providers = provRes.providers || [];
      renderProviderStrip();
      renderProviderCards();

      els.metricsStrip.replaceChildren();
      const cards = [
        ['Uso Hoje', `${metRes.usage.usedToday} / ${metRes.usage.dailyLimit}`],
        ['Operações Concluídas', String(metRes.usage.completedOperations || 0)],
        ['Falhas', String(metRes.usage.failedOperations || 0)],
        ['Custo Estimado', `US$ ${Number(metRes.usage.estimatedCostUsd || 0).toFixed(2)}`],
        ['Latência Média', `${metRes.usage.avgDurationMs || 0} ms`],
        ['Memória RSS', `${metRes.memoryRssMb || 0} MB`]
      ];
      for (const [label, val] of cards) {
        const mc = document.createElement('div'); mc.className = 'metric-card';
        const l = document.createElement('span'); l.className = 'muted-text'; l.textContent = label;
        const v = document.createElement('strong'); v.textContent = val;
        mc.append(l, v);
        els.metricsStrip.appendChild(mc);
      }

      els.bridgeTokensList.replaceChildren();
      for (const tok of (tokRes.tokens || [])) {
        const li = document.createElement('li'); li.className = 'compact-item';
        const info = document.createElement('div'); info.className = 'layer-meta';
        const s = document.createElement('strong'); s.textContent = tok.name;
        const sub = document.createElement('span'); sub.textContent = `${tok.tokenPrefix}... • ${tok.revokedAt ? 'Revogado' : 'Ativo'}`;
        info.append(s, sub); li.appendChild(info);
        if (!tok.revokedAt) {
          const revBtn = document.createElement('button'); revBtn.className = 'btn-mini'; revBtn.type = 'button'; revBtn.textContent = 'Revogar';
          revBtn.addEventListener('click', async () => {
            await apiReq(`/api/bridge/tokens/${encodeURIComponent(tok.id)}`, { method: 'DELETE' });
            refreshProvidersAndMetrics();
          });
          li.appendChild(revBtn);
        }
        els.bridgeTokensList.appendChild(li);
      }
    } catch (err) { showToast(err.message, true); }
  }

  function renderProviderCards() {
    els.providersMatrix.replaceChildren();
    for (const p of state.providers) {
      const card = document.createElement('div'); card.className = 'provider-card';
      const head = document.createElement('div'); head.className = 'provider-card-head';
      const name = document.createElement('strong'); name.textContent = p.name;
      const badge = document.createElement('span');
      badge.className = 'status-badge' + (p.status === 'connected' ? ' connected' : '');
      badge.textContent = p.status === 'connected' ? 'Conectado' : 'Pendente de Conexão';
      head.append(name, badge);

      const caps = document.createElement('div'); caps.className = 'muted-text';
      caps.textContent = `Capacidades: ${(p.capabilities || []).join(', ')}`;
      const detail = document.createElement('div'); detail.className = 'muted-text';
      detail.textContent = p.detail || '';
      card.append(head, caps, detail);
      if (p.missingEnvVars && p.missingEnvVars.length) {
        const envInfo = document.createElement('div'); envInfo.className = 'muted-text';
        envInfo.textContent = `Variáveis no .env: ${p.missingEnvVars.join(', ')}`;
        card.appendChild(envInfo);
      }
      els.providersMatrix.appendChild(card);
    }
  }

  /* =========================================================================
   * 6. MASK BRUSH & CANVAS INTERACTIONS
   * ========================================================================= */
  function clearMaskCanvas() {
    const ctx = els.maskCanvas.getContext('2d');
    ctx.clearRect(0, 0, els.maskCanvas.width, els.maskCanvas.height);
    state.hasMaskStroke = false;
  }

  function bindCanvasInteractions() {
    const toCanvasPt = (ev, target) => {
      const rect = target.getBoundingClientRect();
      return {
        x: (ev.clientX - rect.left) * (target.width / rect.width),
        y: (ev.clientY - rect.top) * (target.height / rect.height)
      };
    };

    // Mask drawing
    els.maskCanvas.addEventListener('mousedown', (ev) => {
      if (!state.maskMode) return;
      state.maskDrawing = true;
      const pt = toCanvasPt(ev, els.maskCanvas);
      const ctx = els.maskCanvas.getContext('2d');
      ctx.fillStyle = 'rgba(239, 68, 68, 0.55)';
      ctx.beginPath(); ctx.arc(pt.x, pt.y, Number(els.maskBrushSize.value) / 2, 0, Math.PI * 2); ctx.fill();
      state.hasMaskStroke = true;
    });
    els.maskCanvas.addEventListener('mousemove', (ev) => {
      if (!state.maskMode || !state.maskDrawing) return;
      const pt = toCanvasPt(ev, els.maskCanvas);
      const ctx = els.maskCanvas.getContext('2d');
      ctx.fillStyle = 'rgba(239, 68, 68, 0.55)';
      ctx.beginPath(); ctx.arc(pt.x, pt.y, Number(els.maskBrushSize.value) / 2, 0, Math.PI * 2); ctx.fill();
    });
    window.addEventListener('mouseup', () => { state.maskDrawing = false; });

    // Layer select, drag & corner resize handles
    els.canvas.addEventListener('mousedown', (ev) => {
      if (!state.scene || state.maskMode) return;
      const pt = toCanvasPt(ev, els.canvas);
      if (state.selectedLayerId) {
        const sel = state.scene.layers.find((l) => l.id === state.selectedLayerId);
        if (sel) {
          for (const h of getHandlePositions(sel)) {
            if (Math.hypot(pt.x - h.x, pt.y - h.y) <= 18) {
              state.dragging = { mode: 'resize', layerId: sel.id, startX: pt.x, startY: pt.y, startW: sel.width, startH: sel.height };
              return;
            }
          }
        }
      }
      let hit = null;
      for (let i = state.scene.layers.length - 1; i >= 0; i -= 1) {
        const l = state.scene.layers[i];
        if (l.visible === false) continue;
        if (pt.x >= l.x - l.width / 2 && pt.x <= l.x + l.width / 2 && pt.y >= l.y - l.height / 2 && pt.y <= l.y + l.height / 2) {
          hit = l; break;
        }
      }
      state.selectedLayerId = hit ? hit.id : null;
      renderLayersList(); syncInspector(); renderCanvas(true);
      if (hit) state.dragging = { mode: 'move', layerId: hit.id, ox: pt.x - hit.x, oy: pt.y - hit.y };
    });

    window.addEventListener('mousemove', (ev) => {
      if (!state.dragging || !state.scene) return;
      const pt = toCanvasPt(ev, els.canvas);
      const l = state.scene.layers.find((x) => x.id === state.dragging.layerId);
      if (!l) return;
      if (state.dragging.mode === 'move') {
        l.x = Math.round(pt.x - state.dragging.ox);
        l.y = Math.round(pt.y - state.dragging.oy);
      } else {
        l.width = Math.max(24, Math.round(state.dragging.startW + (pt.x - state.dragging.startX) * 2));
        l.height = Math.max(24, Math.round(state.dragging.startH + (pt.y - state.dragging.startY) * 2));
      }
      syncInspector(); renderCanvas(true);
    });
    window.addEventListener('mouseup', () => {
      if (state.dragging && state.scene) { state.dragging = null; pushHistory(state.scene); }
    });
  }

  /* =========================================================================
   * 7. EVENT BINDINGS & INIT
   * ========================================================================= */
  function bindEvents() {
    document.querySelectorAll('.rail-btn').forEach((b) => b.addEventListener('click', () => switchView(b.dataset.view)));
    document.querySelectorAll('[data-goto-view]').forEach((b) => b.addEventListener('click', () => switchView(b.dataset.gotoView)));

    document.querySelectorAll('.tab-btn').forEach((b) => {
      b.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${b.dataset.tab}`));
      });
    });

    document.querySelectorAll('[data-example]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ex = BRIEF_EXAMPLES[btn.dataset.example];
        if (!ex) return;
        if (ex.isVideo) {
          els.videoPromptInput.value = ex.prompt;
          switchView('video');
          return;
        }
        els.dashPromptInput.value = ex.prompt;
        els.dashCategorySelect.value = ex.category;
        els.dashAestheticSelect.value = ex.aesthetic;
        els.dashFormatSelect.value = ex.format;
        els.dashPromptInput.focus();
      });
    });

    els.dashCreateBtn.addEventListener('click', async () => {
      const prompt = els.dashPromptInput.value.trim();
      if (prompt.length < 3) { showToast('Descreva o que deseja criar.', true); return; }
      els.dashCreateBtn.disabled = true;
      try {
        const isVideoAd = /an[uú]ncio|v[ií]deo\s*2d|v[ií]deo\s+animad|comercial\s+em\s+v[ií]deo|reels\s+animad|motion\s+design/i.test(prompt);
        if (isVideoAd && state.backendBase !== null) {
          const { project } = await apiReq('/api/v1/projects', {
            method: 'POST',
            body: JSON.stringify({ name: prompt.slice(0, 42), projectType: 'video', formatKey: 'banner_wide' })
          });
          state.activeProject = project;
          els.videoPromptInput.value = prompt;
          switchView('video');
          await runCreateAnimatedAd();
          return;
        }
        await executeDirectorCommand({
          prompt,
          categoryKey: els.dashCategorySelect.value,
          aesthetic: els.dashAestheticSelect.value,
          formatKey: els.dashFormatSelect.value,
          providerId: els.dashProviderSelect.value
        });
      } catch (err) {
        showToast(err.message, true);
      } finally {
        els.dashCreateBtn.disabled = false;
      }
    });

    document.getElementById('newImageProjectBtn').addEventListener('click', async () => {
      if (state.backendBase === null) { state.scene = createEmptyScene('card_square'); switchView('studio'); renderCanvas(false); return; }
      const { project } = await apiReq('/api/v1/projects', { method: 'POST', body: JSON.stringify({ name: 'Novo Design', projectType: 'design', formatKey: 'card_square' }) });
      loadProjectIntoState(project);
    });

    document.getElementById('newVideoProjectBtn').addEventListener('click', async () => {
      if (state.backendBase === null) { switchView('video'); return; }
      const { project } = await apiReq('/api/v1/projects', { method: 'POST', body: JSON.stringify({ name: 'Novo Vídeo IA', projectType: 'video', formatKey: 'banner_wide' }) });
      loadProjectIntoState(project);
    });

    els.studioGenerateBtn.addEventListener('click', async () => {
      const prompt = els.studioPromptInput.value.trim();
      els.studioGenerateBtn.disabled = true;
      try {
        await executeDirectorCommand({
          prompt,
          categoryKey: els.studioCategorySelect.value,
          aesthetic: els.studioAestheticSelect.value,
          formatKey: els.formatSelect.value,
          providerId: els.studioProviderSelect.value,
          useMask: state.hasMaskStroke
        });
        els.studioPromptInput.value = '';
      } catch (err) {
        showToast(err.message, true);
        if (state.activeProject && state.backendBase !== null) {
          const { project } = await apiReq(`/api/v1/projects/${encodeURIComponent(state.activeProject.id)}`);
          renderDirectorMessages(project.messages || []);
        }
      } finally {
        els.studioGenerateBtn.disabled = false;
      }
    });

    document.getElementById('clearSourceAssetBtn').addEventListener('click', () => {
      state.sourceAsset = null;
      els.sourceAssetBanner.classList.add('hidden');
    });

    // Mask toggle
    els.toggleMaskBtn.addEventListener('click', () => {
      state.maskMode = !state.maskMode;
      els.toggleMaskBtn.classList.toggle('active-toggle', state.maskMode);
      els.maskCanvas.classList.toggle('hidden', !state.maskMode);
      els.maskControls.classList.toggle('hidden', !state.maskMode);
      renderCanvas(!state.maskMode);
      showToast(state.maskMode ? 'Pinte a área da imagem que deseja alterar com IA.' : 'Modo máscara desativado.');
    });
    document.getElementById('clearMaskBtn').addEventListener('click', clearMaskCanvas);

    // Uploads
    const handleFileUpload = (file, intoBaseEdit) => {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        const dataUrl = String(reader.result);
        if (state.backendBase !== null) {
          try {
            const { asset } = await apiReq('/api/v1/assets/upload', {
              method: 'POST',
              body: JSON.stringify({ projectId: state.activeProject ? state.activeProject.id : null, name: file.name, kind: 'upload', dataUrl })
            });
            if (intoBaseEdit) {
              state.sourceAsset = asset;
              els.sourceAssetLabel.textContent = `Editando: ${asset.name}`;
              els.sourceAssetBanner.classList.remove('hidden');
              state.scene = createFullBleedScene(asset.publicUrl, 1080, 1080);
              pushHistory(state.scene); renderLayersList(); syncInspector(); renderCanvas(true);
            }
            showToast('Imagem enviada para a biblioteca!');
            if (state.activeView === 'assets') refreshAssets();
          } catch (err) { showToast(err.message, true); }
        } else {
          state.scene = createFullBleedScene(dataUrl, 1080, 1080);
          pushHistory(state.scene); renderLayersList(); syncInspector(); renderCanvas(true);
        }
      };
      reader.readAsDataURL(file);
    };

    document.getElementById('uploadBaseImageBtn').addEventListener('click', () => document.getElementById('baseImageUploadInput').click());
    document.getElementById('baseImageUploadInput').addEventListener('change', (e) => { handleFileUpload(e.target.files[0], true); e.target.value = ''; });
    document.getElementById('layerImageUploadInput').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        const dataUrl = String(reader.result);
        let src = dataUrl;
        if (state.backendBase !== null) {
          try {
            const { asset } = await apiReq('/api/v1/assets/upload', {
              method: 'POST',
              body: JSON.stringify({ projectId: state.activeProject ? state.activeProject.id : null, name: file.name, kind: 'upload', dataUrl })
            });
            src = asset.publicUrl;
          } catch (err) { showToast(err.message, true); return; }
        }
        state.scene = state.scene || createEmptyScene(els.formatSelect.value);
        const layer = {
          id: `layer-img-${Date.now()}`,
          type: 'image',
          name: file.name.slice(0, 28),
          src,
          x: Math.round(state.scene.width / 2),
          y: Math.round(state.scene.height / 2),
          width: Math.round(state.scene.width * 0.55),
          height: Math.round(state.scene.height * 0.55),
          borderRadius: 16,
          opacity: 1,
          visible: true
        };
        state.scene.layers.push(layer);
        state.selectedLayerId = layer.id;
        pushHistory(state.scene); renderLayersList(); syncInspector(); renderCanvas(true);
        showToast('Imagem adicionada como camada!');
      };
      reader.readAsDataURL(file);
      e.target.value = '';
    });
    document.getElementById('libraryUploadBtn').addEventListener('click', () => document.getElementById('libraryFileInput').click());
    document.getElementById('libraryFileInput').addEventListener('change', (e) => { handleFileUpload(e.target.files[0], false); e.target.value = ''; });
    els.assetFilterSelect.addEventListener('change', refreshAssets);

    // Topbar rename & format change
    els.projectNameInput.addEventListener('change', async () => {
      if (state.activeProject && state.backendBase !== null) {
        try {
          await apiReq(`/api/v1/projects/${encodeURIComponent(state.activeProject.id)}`, {
            method: 'PATCH',
            body: JSON.stringify({ name: els.projectNameInput.value })
          });
          showToast('Nome do projeto atualizado.');
        } catch (err) { showToast(err.message, true); }
      }
    });
    els.formatSelect.addEventListener('change', () => {
      if (!state.scene) return;
      const f = FORMATS[els.formatSelect.value] || FORMATS.card_square;
      state.scene.width = f.width;
      state.scene.height = f.height;
      pushHistory(state.scene);
      renderCanvas(true);
    });

    // Global keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      const tag = document.activeElement && document.activeElement.tagName;
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        if (document.activeElement === els.dashPromptInput) { e.preventDefault(); els.dashCreateBtn.click(); }
        else if (document.activeElement === els.studioPromptInput) { e.preventDefault(); els.studioGenerateBtn.click(); }
        else if (document.activeElement === els.videoPromptInput) { e.preventDefault(); els.createAnimatedAdBtn.click(); }
        else if (document.activeElement === els.videoRefineInput) { e.preventDefault(); els.videoRefineBtn.click(); }
        return;
      }
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); els.undoBtn.click(); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); els.redoBtn.click(); }
      if (e.key === 'Delete' && state.selectedLayerId) { document.getElementById('deleteLayerBtn').click(); }
    });

    document.getElementById('removeBgActionBtn').addEventListener('click', async () => {
      try {
        await executeDirectorCommand({ prompt: 'Remova o fundo mantendo o recorte profissional e bordas limpas.', providerId: 'auto' });
      } catch (err) { showToast(err.message, true); }
    });

    // Zoom / Undo / Redo / Save / Export
    document.getElementById('zoomInBtn').addEventListener('click', () => { state.zoom = Math.min(2, Number((state.zoom + 0.1).toFixed(1))); els.zoomBadge.textContent = `${Math.round(state.zoom * 100)}%`; renderCanvas(true); });
    document.getElementById('zoomOutBtn').addEventListener('click', () => { state.zoom = Math.max(0.4, Number((state.zoom - 0.1).toFixed(1))); els.zoomBadge.textContent = `${Math.round(state.zoom * 100)}%`; renderCanvas(true); });
    els.undoBtn.addEventListener('click', () => {
      if (state.historyIndex > 0) { state.historyIndex -= 1; state.scene = JSON.parse(state.history[state.historyIndex]); els.undoBtn.disabled = state.historyIndex <= 0; els.redoBtn.disabled = false; renderLayersList(); syncInspector(); renderCanvas(true); }
    });
    els.redoBtn.addEventListener('click', () => {
      if (state.historyIndex < state.history.length - 1) { state.historyIndex += 1; state.scene = JSON.parse(state.history[state.historyIndex]); els.redoBtn.disabled = state.historyIndex >= state.history.length - 1; els.undoBtn.disabled = false; renderLayersList(); syncInspector(); renderCanvas(true); }
    });

    document.getElementById('saveVersionBtn').addEventListener('click', async () => {
      if (!state.activeProject || !state.scene || state.backendBase === null) { showToast('Projeto salvo localmente nesta sessão.'); return; }
      try {
        const { project } = await apiReq(`/api/v1/projects/${encodeURIComponent(state.activeProject.id)}`, { method: 'PATCH', body: JSON.stringify({ name: els.projectNameInput.value, scene: state.scene }) });
        loadProjectIntoState(project);
        showToast('Nova versão salva no histórico!');
      } catch (err) { showToast(err.message, true); }
    });

    els.exportPngBtn.addEventListener('click', () => {
      if (!state.scene) return;
      renderCanvas(false);
      const link = document.createElement('a');
      link.download = `${(els.projectNameInput.value || 'kdesigner').replace(/[^a-zA-Z0-9_-]/g, '_')}.png`;
      link.href = els.canvas.toDataURL('image/png');
      link.click();
      renderCanvas(true);
      showToast('PNG exportado em alta resolução!');
    });

    els.exportSvgBtn.addEventListener('click', () => {
      if (state.activeProject && state.activeProject.designId && state.backendBase !== null) {
        window.open(`${state.backendBase}/api/designs/${encodeURIComponent(state.activeProject.designId)}/export.svg`, '_blank');
      } else {
        showToast('Exportação vetorial SVG disponível via servidor KDesigner.');
      }
    });

    // Add manual layers
    document.querySelectorAll('[data-add-layer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.scene = state.scene || createEmptyScene(els.formatSelect.value);
        const type = btn.dataset.addLayer;
        if (type === 'image') { document.getElementById('layerImageUploadInput').click(); return; }
        const cx = Math.round(state.scene.width / 2), cy = Math.round(state.scene.height / 2);
        const id = `layer-${Date.now()}`;
        const l = type === 'text'
          ? { id, type: 'text', name: 'Texto', text: 'TÍTULO', x: cx, y: cy, width: 640, height: 110, fontSize: 72, fontWeight: 900, color: '#ffffff', align: 'center', shadow: true, opacity: 1, visible: true }
          : type === 'badge'
            ? { id, type: 'badge', name: 'Badge', text: 'DESTAQUE', x: cx, y: cy, width: 300, height: 52, fill: '#facc15', textColor: '#05100a', borderRadius: 999, fontSize: 22, opacity: 1, visible: true }
            : type === 'cta'
              ? { id, type: 'cta', name: 'Botão', text: 'SAIBA MAIS', x: cx, y: cy, width: 340, height: 70, fill: '#22c55e', textColor: '#03120a', borderRadius: 14, fontSize: 24, opacity: 1, visible: true }
              : { id, type: 'shape', name: 'Forma', shape: 'rect', x: cx, y: cy, width: 320, height: 180, fill: 'rgba(255,255,255,0.12)', stroke: '#38bdf8', strokeWidth: 2, borderRadius: 24, opacity: 1, visible: true };
        state.scene.layers.push(l);
        state.selectedLayerId = id;
        pushHistory(state.scene); renderLayersList(); syncInspector(); renderCanvas(true);
      });
    });

    // Inspector & Color Grading
    const editLayer = (fn) => {
      if (!state.scene || !state.selectedLayerId) return;
      const l = state.scene.layers.find((x) => x.id === state.selectedLayerId);
      if (l) { fn(l); renderCanvas(true); }
    };
    document.getElementById('propText').addEventListener('input', (e) => editLayer((l) => { l.text = e.target.value; }));
    document.getElementById('propFontSize').addEventListener('input', (e) => editLayer((l) => { l.fontSize = Number(e.target.value) || 24; }));
    document.getElementById('propAlign').addEventListener('change', (e) => editLayer((l) => { l.align = e.target.value; }));
    document.getElementById('propPrimaryColor').addEventListener('input', (e) => editLayer((l) => { if (l.type === 'text') l.color = e.target.value; else l.fill = e.target.value; }));
    document.getElementById('propSecondaryColor').addEventListener('input', (e) => editLayer((l) => { if (l.type === 'badge' || l.type === 'cta') l.textColor = e.target.value; else l.stroke = e.target.value; }));
    [['propX', 'x'], ['propY', 'y'], ['propW', 'width'], ['propH', 'height'], ['propOpacity', 'opacity'], ['propRadius', 'borderRadius']].forEach(([id, k]) => {
      document.getElementById(id).addEventListener('input', (e) => editLayer((l) => { l[k] = Number(e.target.value); }));
    });
    document.getElementById('deleteLayerBtn').addEventListener('click', () => {
      if (!state.scene || !state.selectedLayerId) return;
      state.scene.layers = state.scene.layers.filter((l) => l.id !== state.selectedLayerId);
      state.selectedLayerId = null;
      pushHistory(state.scene); renderLayersList(); syncInspector(); renderCanvas(true);
    });
    document.getElementById('deselectLayerBtn').addEventListener('click', () => { state.selectedLayerId = null; renderLayersList(); syncInspector(); renderCanvas(true); });

    [['fltBrightness', 'brightness'], ['fltContrast', 'contrast'], ['fltSaturate', 'saturate'], ['fltSepia', 'sepia'], ['fltBlur', 'blur'], ['fltVignette', 'vignette']].forEach(([id, key]) => {
      document.getElementById(id).addEventListener('input', (e) => {
        if (!state.scene) return;
        state.scene.filters = state.scene.filters || {};
        state.scene.filters[key] = Number(e.target.value);
        renderCanvas(true);
      });
    });
    document.getElementById('resetFiltersBtn').addEventListener('click', () => {
      if (!state.scene) return;
      state.scene.filters = { brightness: 100, contrast: 100, saturate: 100, sepia: 0, blur: 0, vignette: 0 };
      syncInspector(); renderCanvas(true);
    });
    document.getElementById('bgColorStart').addEventListener('input', (e) => { if (state.scene) { state.scene.background.colors[0] = e.target.value; renderCanvas(true); } });
    document.getElementById('bgColorEnd').addEventListener('input', (e) => { if (state.scene) { state.scene.background.colors[1] = e.target.value; renderCanvas(true); } });

    // Video 2D Animated Ad Studio Actions
    function parseVoiceSelection() {
      const [engine, voiceId] = String(els.videoVoiceSelect.value || 'neural:pt-BR-ThalitaMultilingualNeural').split(':');
      return { voiceEngine: engine === 'elevenlabs' ? 'elevenlabs' : 'neural', voiceId: voiceId === 'default' ? '' : voiceId };
    }

    async function runCreateAnimatedAd() {
      const prompt = els.videoPromptInput.value.trim();
      if (prompt.length < 3) { showToast('Descreva o anúncio que deseja criar.', true); return; }
      await ensureVideoProject();
      if (state.backendBase === null) { showToast('Inicie `node src/server.js` para gerar vídeos 2D com narração real.', true); return; }

      const { voiceEngine, voiceId } = parseVoiceSelection();
      els.videoBusyOverlay.classList.remove('hidden');
      els.videoBusyTitle.textContent = 'Criando anúncio cinematográfico + voz PT-BR...';
      els.videoBusyDesc.textContent = 'Gravando narrações reais e despachando cenas fotorrealistas para a IA.';
      if (els.videoShimmerPhase) els.videoShimmerPhase.textContent = 'Fazendo um esboço do anúncio';
      if (els.videoShimmerPct) els.videoShimmerPct.textContent = '24%';
      els.createAnimatedAdBtn.disabled = true;
      try {
        const res = await apiReq(`/api/v1/projects/${encodeURIComponent(state.activeProject.id)}/video/create-ad`, {
          method: 'POST',
          body: JSON.stringify({
            prompt,
            durationSec: Number(els.videoDurationSelect.value),
            aspectRatio: els.videoAspectSelect.value,
            voiceId,
            voiceEngine,
            generateVisuals: true
          })
        });
        state.activeProject = res.project;
        videoState.currentTime = 0;
        videoState.sceneAudioCache.clear();
        renderVideoDirectorThread(res.project.messages || []);
        renderTimeline(res.timeline);
        if (res.visualJobsDispatched > 0) {
          startVideoProjectPolling(state.activeProject.id);
        }
        showToast(res.voiceWarning
          ? `Anúncio criado (${res.voiceWarning})`
          : res.visualJobsDispatched > 0
            ? `✅ ${res.narratedCount} narrações prontas + ${res.visualJobsDispatched} cenas cinematográficas em produção!`
            : `✅ Vídeo criado com ${res.narratedCount} narrações reais em PT-BR!`);
      } catch (err) {
        showToast(err.message, true);
      } finally {
        els.videoBusyOverlay.classList.add('hidden');
        els.createAnimatedAdBtn.disabled = false;
      }
    }

    els.createAnimatedAdBtn.addEventListener('click', runCreateAnimatedAd);

    els.videoRefineBtn.addEventListener('click', async () => {
      const instruction = els.videoRefineInput.value.trim();
      if (instruction.length < 2) { showToast('Escreva o que deseja alterar ou melhorar no anúncio.', true); return; }
      await ensureVideoProject();
      if (state.backendBase === null) return;
      els.videoBusyOverlay.classList.remove('hidden');
      els.videoBusyTitle.textContent = 'Refinando anúncio com IA...';
      els.videoBusyDesc.textContent = 'Aplicando alterações e regravando narrações necessárias.';
      els.videoRefineBtn.disabled = true;
      try {
        const res = await apiReq(`/api/v1/projects/${encodeURIComponent(state.activeProject.id)}/video/director`, {
          method: 'POST',
          body: JSON.stringify({ instruction })
        });
        els.videoRefineInput.value = '';
        state.activeProject = res.project;
        videoState.sceneAudioCache.clear();
        renderVideoDirectorThread(res.project.messages || []);
        renderTimeline(res.timeline);
        if (res.visualJobsDispatched > 0) {
          startVideoProjectPolling(state.activeProject.id);
        }
        showToast(res.summary);
      } catch (err) {
        showToast(err.message, true);
      } finally {
        els.videoBusyOverlay.classList.add('hidden');
        els.videoRefineBtn.disabled = false;
      }
    });

    els.videoPlayBtn.addEventListener('click', () => {
      if (videoState.playing) pauseVideoPlayback();
      else {
        if (videoState.currentTime >= videoState.totalDuration - 0.1) videoState.currentTime = 0;
        startVideoPlayback();
      }
    });
    els.videoRestartBtn.addEventListener('click', () => {
      pauseVideoPlayback();
      videoState.currentTime = 0;
      renderMotionAdFrame(0);
    });
    els.videoScrubber.addEventListener('input', (e) => {
      videoState.currentTime = Number(e.target.value) || 0;
      stopSceneAudio();
      renderMotionAdFrame(videoState.currentTime);
    });
    els.voiceVolumeSlider.addEventListener('input', (e) => {
      if (videoState.voiceGain) videoState.voiceGain.gain.value = Number(e.target.value);
    });
    els.musicVolumeSlider.addEventListener('input', (e) => {
      if (videoState.musicGain) videoState.musicGain.gain.value = Number(e.target.value);
    });
    els.videoExportWebmBtn.addEventListener('click', exportWebmWithAudio);

    document.getElementById('generateScriptBtn').addEventListener('click', async () => {
      try {
        await ensureVideoProject();
        if (state.backendBase === null) { showToast('Inicie `node src/server.js` para gerar roteiros.', true); return; }
        const { timeline } = await apiReq(`/api/v1/projects/${encodeURIComponent(state.activeProject.id)}/timeline/script`, {
          method: 'POST',
          body: JSON.stringify({ prompt: els.videoPromptInput.value, durationSec: Number(els.videoDurationSelect.value), aspectRatio: els.videoAspectSelect.value })
        });
        state.activeProject.timeline = timeline;
        renderTimeline(timeline);
        showToast('Roteiro estruturado carregado na timeline!');
      } catch (err) { showToast(err.message, true); }
    });

    const editSelectedScene = (fn) => {
      const scenes = getActiveTimelineScenes();
      const s = state.activeClipRef && scenes.find((x) => x.id === state.activeClipRef.sceneId);
      if (!s) return;
      fn(s);
      let cursor = 0;
      for (const sc of scenes) { sc.startSec = Number(cursor.toFixed(2)); cursor += Number(sc.durationSec || 3); }
      state.activeProject.timeline.durationSec = Number(cursor.toFixed(2));
      state.activeProject.timeline.script.durationSec = state.activeProject.timeline.durationSec;
      renderMotionAdFrame(videoState.currentTime);
    };
    els.clipHeadlineInput.addEventListener('input', (e) => editSelectedScene((s) => { s.headline = e.target.value; }));
    els.clipSubheadlineInput.addEventListener('input', (e) => editSelectedScene((s) => { s.subheadline = e.target.value; }));
    els.clipDurationInput.addEventListener('input', (e) => editSelectedScene((s) => { s.durationSec = Math.max(1, Number(e.target.value) || 3); }));
    els.clipSpeedInput.addEventListener('change', (e) => editSelectedScene((s) => { s.speed = Number(e.target.value) || 1; }));
    els.clipTransitionInput.addEventListener('change', (e) => editSelectedScene((s) => { s.transition = e.target.value; }));
    els.clipTextInput.addEventListener('input', (e) => editSelectedScene((s) => { s.narration = e.target.value; }));

    els.reRecordSceneVoiceBtn.addEventListener('click', async () => {
      if (!state.activeProject || !state.activeClipRef || !state.activeClipRef.sceneId) return;
      const { voiceEngine, voiceId } = parseVoiceSelection();
      els.reRecordSceneVoiceBtn.disabled = true;
      try {
        const res = await apiReq(`/api/v1/projects/${encodeURIComponent(state.activeProject.id)}/video/narrate-scene`, {
          method: 'POST',
          body: JSON.stringify({ sceneId: state.activeClipRef.sceneId, text: els.clipTextInput.value, voiceId, voiceEngine })
        });
        state.activeProject.timeline = res.timeline;
        videoState.sceneAudioCache.clear();
        renderTimeline(res.timeline);
        showToast('🎙 Voz da cena regravada com sucesso!');
      } catch (err) { showToast(err.message, true); }
      finally { els.reRecordSceneVoiceBtn.disabled = false; }
    });

    els.deleteSceneBtn.addEventListener('click', () => {
      const scenes = getActiveTimelineScenes();
      if (!state.activeClipRef || scenes.length <= 1) { showToast('O vídeo precisa de pelo menos 1 cena.', true); return; }
      state.activeProject.timeline.script.scenes = scenes.filter((s) => s.id !== state.activeClipRef.sceneId);
      state.activeClipRef = null;
      renderTimeline(state.activeProject.timeline);
    });

    document.getElementById('addVideoSceneBtn').addEventListener('click', () => {
      if (!state.activeProject || !state.activeProject.timeline) return;
      const tl = state.activeProject.timeline;
      tl.script = tl.script || { scenes: [] };
      tl.script.scenes = tl.script.scenes || [];
      const idx = tl.script.scenes.length + 1;
      const last = tl.script.scenes[tl.script.scenes.length - 1];
      const startSec = last ? last.startSec + last.durationSec : 0;
      tl.script.scenes.push({
        id: `scene-${Date.now()}`,
        index: idx,
        title: `Cena ${idx}`,
        startSec,
        durationSec: 3.5,
        speed: 1,
        transition: 'slide_left',
        animationStyle: 'hero_zoom',
        motionGraphic: 'tech_orbit',
        badge: 'NOVO',
        headline: `CENA ${idx}`,
        subheadline: 'Edite este texto no painel ao lado',
        cta: '',
        narration: `Apresentando a cena número ${idx}.`,
        backgroundImageUrl: null,
        audioUrl: null
      });
      tl.durationSec = startSec + 3.5;
      tl.tracks = tl.tracks || [];
      const vt = tl.tracks.find((t) => t.type === 'video');
      if (vt) vt.clips.push({ id: `clip-${Date.now()}`, sceneId: tl.script.scenes[idx - 1].id, label: `Cena ${idx}`, startSec, durationSec: 3.5, transition: 'slide_left' });
      renderTimeline(tl);
    });

    document.getElementById('saveTimelineBtn').addEventListener('click', async () => {
      if (!state.activeProject || !state.activeProject.timeline || state.backendBase === null) return;
      try {
        await apiReq(`/api/v1/projects/${encodeURIComponent(state.activeProject.id)}/timeline`, { method: 'PUT', body: JSON.stringify(state.activeProject.timeline) });
        showToast('Timeline salva!');
      } catch (err) { showToast(err.message, true); }
    });
    if (els.videoGenVisualsBtn) {
      els.videoGenVisualsBtn.addEventListener('click', async () => {
        try {
          await ensureVideoProject();
          els.videoGenVisualsBtn.disabled = true;
          const res = await apiReq(`/api/v1/projects/${encodeURIComponent(state.activeProject.id)}/video/generate-visuals`, {
            method: 'POST',
            body: '{}'
          });
          state.activeProject = res.project;
          renderTimeline(res.timeline);
          if (res.visualJobsDispatched > 0) {
            startVideoProjectPolling(state.activeProject.id);
            showToast(`✨ ${res.visualJobsDispatched} cenas cinematográficas enviadas para a IA!`);
          } else if (res.visualWarning) {
            showToast(res.visualWarning, true);
          }
        } catch (err) { showToast(err.message, true); }
        finally { els.videoGenVisualsBtn.disabled = false; }
      });
    }

    if (els.regenSingleSceneVisualBtn) {
      els.regenSingleSceneVisualBtn.addEventListener('click', async () => {
        if (!state.activeProject || !state.activeClipRef || !state.activeClipRef.sceneId) return;
        try {
          els.regenSingleSceneVisualBtn.disabled = true;
          const res = await apiReq(`/api/v1/projects/${encodeURIComponent(state.activeProject.id)}/video/generate-visuals`, {
            method: 'POST',
            body: JSON.stringify({ sceneId: state.activeClipRef.sceneId })
          });
          state.activeProject = res.project;
          renderTimeline(res.timeline);
          if (res.visualJobsDispatched > 0) {
            startVideoProjectPolling(state.activeProject.id);
            showToast('✨ Nova cena cinematográfica despachada para a IA!');
          }
        } catch (err) { showToast(err.message, true); }
        finally { els.regenSingleSceneVisualBtn.disabled = false; }
      });
    }

    document.getElementById('videoGenClipBtn').addEventListener('click', async () => {
      try {
        await ensureVideoProject();
        await apiReq(`/api/v1/projects/${encodeURIComponent(state.activeProject.id)}/timeline/generate-clip`, { method: 'POST', body: JSON.stringify({ prompt: els.videoPromptInput.value || 'Cena cinematográfica', aspectRatio: els.videoAspectSelect.value }) });
        showToast('Geração de clipe enviada ao Google Veo!');
      } catch (err) { showToast(err.message, true); }
    });
    document.getElementById('videoRenderBtn').addEventListener('click', async () => {
      const btn = document.getElementById('videoRenderBtn');
      btn.disabled = true;
      els.videoBusyOverlay.classList.remove('hidden');
      els.videoBusyTitle.textContent = 'Renderizando MP4 via FFmpeg...';
      els.videoBusyDesc.textContent = 'Codificando vídeo H.264 + áudio AAC com suas cenas e narrações.';
      try {
        await ensureVideoProject();
        const res = await apiReq(`/api/v1/projects/${encodeURIComponent(state.activeProject.id)}/timeline/render`, { method: 'POST', body: '{}' });
        if (res && res.videoUrl) {
          const fullUrl = (state.backendBase && res.videoUrl.startsWith('./'))
            ? `${state.backendBase}${res.videoUrl.slice(1)}`
            : res.videoUrl;
          const a = document.createElement('a');
          a.href = fullUrl;
          a.download = `${(els.projectNameInput.value || 'kdesigner-anuncio').replace(/[^a-zA-Z0-9_-]/g, '_')}.mp4`;
          a.click();
          showToast('✅ Vídeo MP4 renderizado com FFmpeg (H.264 + AAC)!');
        }
      } catch (err) {
        showToast(err.message, true);
      } finally {
        els.videoBusyOverlay.classList.add('hidden');
        btn.disabled = false;
      }
    });

    // Providers & Bridge Tokens
    document.getElementById('refreshProvidersBtn').addEventListener('click', refreshProvidersAndMetrics);
    document.getElementById('createTokenBtn').addEventListener('click', async () => {
      try {
        const name = document.getElementById('newTokenName').value.trim() || 'Antigravity Worker';
        const { token } = await apiReq('/api/bridge/tokens', { method: 'POST', body: JSON.stringify({ name }) });
        els.createdTokenBanner.textContent = `Copie agora (exibido uma única vez): ${token.token}`;
        els.createdTokenBanner.classList.remove('hidden');
        document.getElementById('newTokenName').value = '';
        refreshProvidersAndMetrics();
      } catch (err) { showToast(err.message, true); }
    });

    // Auth Modal
    const authModal = document.getElementById('authModal');
    let registerMode = false;
    els.authMenuBtn.addEventListener('click', () => authModal.classList.remove('hidden'));
    document.getElementById('closeAuthModal').addEventListener('click', () => authModal.classList.add('hidden'));
    document.getElementById('toggleAuthModeBtn').addEventListener('click', () => {
      registerMode = !registerMode;
      document.getElementById('authNameRow').classList.toggle('hidden', !registerMode);
      document.getElementById('authSubmitBtn').textContent = registerMode ? 'Criar Conta' : 'Entrar';
    });
    document.getElementById('demoLoginBtn').addEventListener('click', async () => {
      try {
        const r = await apiReq('/api/auth/demo', { method: 'POST', body: '{}' });
        state.user = r.user; els.authMenuBtn.textContent = r.user.name;
        authModal.classList.add('hidden');
        await refreshDashboard();
      } catch (err) { showToast(err.message, true); }
    });
    document.getElementById('authForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const path = registerMode ? '/api/auth/register' : '/api/auth/login';
        const payload = registerMode
          ? { name: document.getElementById('authName').value, email: document.getElementById('authEmail').value, password: document.getElementById('authPassword').value }
          : { email: document.getElementById('authEmail').value, password: document.getElementById('authPassword').value };
        const r = await apiReq(path, { method: 'POST', body: JSON.stringify(payload) });
        state.user = r.user; els.authMenuBtn.textContent = r.user.name;
        authModal.classList.add('hidden');
        await refreshDashboard();
      } catch (err) {
        const box = document.getElementById('authError');
        box.textContent = err.message; box.classList.remove('hidden');
      }
    });
  }

  async function init() {
    populateCategorySelects();
    bindCanvasInteractions();
    bindEvents();
    switchView('dashboard');

    const base = await detectBackendBase();
    if (base === null) {
      els.authMenuBtn.textContent = 'Preview Mode';
      await refreshDashboard();
      return;
    }

    try {
      const { user } = await apiReq('/api/auth/me');
      state.user = user;
    } catch {
      try {
        const demo = await apiReq('/api/auth/demo', { method: 'POST', body: '{}' });
        state.user = demo.user;
      } catch {
        els.authMenuBtn.textContent = 'Entrar';
        return;
      }
    }
    els.authMenuBtn.textContent = state.user.name;

    // Live SSE updates
    const sse = new EventSource(`${base}/api/events`, { withCredentials: true });
    state.sse = sse;
    sse.addEventListener('job.completed', async (ev) => {
      const d = JSON.parse(ev.data);
      if (state.activeProject && state.activeProject.designId === d.designId) {
        stopPolling();
        await openProject(state.activeProject.id);
        showToast('✅ Arte concluída pelo provedor de IA!');
      }
    });

    await refreshDashboard();
  }

  init();
})();
