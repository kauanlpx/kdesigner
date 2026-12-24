-- 004_platform_core.sql
-- KDesigner Multimedia AI Studio Core Tables (Phases 1-5)

CREATE TABLE IF NOT EXISTS creative_categories (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  default_format TEXT NOT NULL DEFAULT 'card_square',
  default_aesthetic TEXT NOT NULL DEFAULT 'commercial',
  art_direction_json TEXT NOT NULL,
  is_system INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  project_type TEXT NOT NULL DEFAULT 'design' CHECK (project_type IN ('design', 'image', 'video', 'brand')),
  category_key TEXT NOT NULL DEFAULT 'commercial_art',
  format_key TEXT NOT NULL DEFAULT 'card_square',
  width INTEGER NOT NULL DEFAULT 1080 CHECK (width >= 256 AND width <= 4096),
  height INTEGER NOT NULL DEFAULT 1080 CHECK (height >= 256 AND height <= 4096),
  design_id TEXT,
  cover_url TEXT,
  settings_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'generating', 'ready', 'failed', 'archived')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (design_id) REFERENCES designs(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS assets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  project_id TEXT,
  kind TEXT NOT NULL CHECK (kind IN ('upload', 'generated_image', 'mask', 'video_clip', 'audio', 'export')),
  name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes >= 0),
  width INTEGER,
  height INTEGER,
  storage_rel_path TEXT NOT NULL,
  public_url TEXT NOT NULL,
  metadata_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS project_messages (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user', 'director', 'system')),
  content TEXT NOT NULL,
  strategy_json TEXT,
  job_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS video_timelines (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL,
  fps INTEGER NOT NULL DEFAULT 30 CHECK (fps >= 12 AND fps <= 60),
  duration_sec REAL NOT NULL DEFAULT 15 CHECK (duration_sec >= 1 AND duration_sec <= 600),
  aspect_ratio TEXT NOT NULL DEFAULT '16:9',
  script_json TEXT NOT NULL DEFAULT '{}',
  tracks_json TEXT NOT NULL DEFAULT '[]',
  render_status TEXT NOT NULL DEFAULT 'draft' CHECK (render_status IN ('draft', 'rendering', 'completed', 'failed')),
  output_url TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS ai_usage_ledger (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  project_id TEXT,
  job_id TEXT,
  provider_id TEXT NOT NULL,
  capability TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('queued', 'processing', 'completed', 'failed')),
  duration_ms INTEGER NOT NULL DEFAULT 0,
  estimated_cost_usd REAL NOT NULL DEFAULT 0,
  metadata_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_projects_user_updated
  ON projects (user_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_assets_user_created
  ON assets (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_assets_project_kind
  ON assets (project_id, kind);

CREATE INDEX IF NOT EXISTS idx_project_messages_proj_created
  ON project_messages (project_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_ai_usage_user_created
  ON ai_usage_ledger (user_id, created_at DESC);

-- Seed 15 extensible professional creative categories
INSERT OR IGNORE INTO creative_categories (key, name, description, default_format, default_aesthetic, art_direction_json, is_system) VALUES
  ('sports_card', 'Cards Esportivos', 'Artes de impacto para dia de jogo, escalação, atletas e campeonatos.', 'card_square', 'sport_epic', '{"lighting":"dramatic stadium rim lighting, volumetric floodlight shafts","lens":"85mm f/1.8 telephoto sports photography, shallow depth of field","composition":"hero athlete or emblem off-center with dynamic diagonal tension","colorGrading":"rich contrast, crisp highlights, cohesive team color accents","typography":"bold condensed athletic display typography with subtle bevel and clean hierarchy","textures":"authentic fabric sweat detail, atmospheric mist, realistic turf or particle sparks"}', 1),
  ('instagram_post', 'Artes para Instagram', 'Posts de feed otimizados para retenção visual e estética de marca.', 'post_portrait', 'commercial', '{"lighting":"balanced editorial softbox lighting with clean specular highlights","lens":"50mm f/2.8 commercial prime lens","composition":"strong focal point with generous safe margins and balanced negative space","colorGrading":"vibrant yet natural brand-safe color grading","typography":"modern geometric sans-serif with sharp headline-to-body contrast","textures":"clean matte surfaces, refined studio depth"}', 1),
  ('instagram_story', 'Stories / Reels', 'Peças verticais 9:16 com leitura imediata e áreas seguras de UI.', 'story_vertical', 'commercial', '{"lighting":"high-contrast directional studio key light","lens":"35mm dynamic vertical framing","composition":"clear top-to-bottom narrative flow avoiding top/bottom UI overlays","colorGrading":"punchy social-ready contrast and crisp saturation","typography":"large scannable stacked headlines with clean CTA anchoring","textures":"subtle film grain and authentic surface realism"}', 1),
  ('ad_banner', 'Banners Publicitários', 'Banners widescreen para campanhas digitais, web e mídia programática.', 'banner_wide', 'commercial', '{"lighting":"polished commercial studio lighting with sculpted shadows","lens":"50mm commercial campaign lens","composition":"rule-of-thirds split layout separating hero visual and copy space","colorGrading":"premium agency color finish","typography":"clear brand headline, concise subcopy, unmistakable conversion focus","textures":"ultra-clean photorealistic product and environment surfaces"}', 1),
  ('brand_identity', 'Identidades Visuais', 'Direção visual, moodboards, mockups de marca e sistemas gráficos.', 'banner_wide', 'minimalist', '{"lighting":"soft architectural daylight with subtle shadow gradients","lens":"50mm tilt-shift mockup photography","composition":"minimalist grid alignment with intentional whitespace","colorGrading":"harmonious neutral palette with one disciplined brand accent","typography":"refined typographic pairing with classic proportions","textures":"tactile uncoated cotton paper, embossed ink, brushed metal"}', 1),
  ('commercial_art', 'Artes Comerciais', 'Peças varejo e institucionais com acabamento de agência.', 'card_square', 'commercial', '{"lighting":"crisp three-point studio lighting","lens":"50mm commercial prime","composition":"clear product/offer hierarchy with effortless scanability","colorGrading":"true-to-life rich color balance","typography":"authoritative advertising sans-serif hierarchy","textures":"authentic high-resolution material finish"}', 1),
  ('event_flyer', 'Flyers de Eventos', 'Cartazes digitais e impressos para shows, festivais, conferências e lançamentos.', 'post_portrait', 'cinematic', '{"lighting":"atmospheric concert beams, moody rim highlights","lens":"35mm editorial event lens","composition":"layered depth foreground/midground/background framing key dates","colorGrading":"cinematic teal/magenta or warm amber palette matching event mood","typography":"expressive poster display typography with crisp date/venue block","textures":"subtle haze, lens bloom, realistic stage lighting"}', 1),
  ('cover_thumbnail', 'Capas e Thumbnails', 'Miniaturas e capas de alto CTR com leitura instantânea em telas pequenas.', 'banner_wide', 'commercial', '{"lighting":"strong subject separation rim light against darker background","lens":"35mm close-up high-impact framing","composition":"single unmistakable focal subject with 2-4 word power headline","colorGrading":"high contrast, vivid subject pop without clipping","typography":"ultra-bold legible display type visible at thumbnail scale","textures":"razor-sharp facial/object details"}', 1),
  ('corporate_material', 'Materiais Corporativos', 'Apresentações, relatórios executivos, LinkedIn e comunicação B2B.', 'banner_wide', 'minimalist', '{"lighting":"clean diffused architectural daylight","lens":"50mm sharp editorial lens","composition":"structured Swiss grid layout with disciplined breathing room","colorGrading":"muted executive palette, understated contrast","typography":"clean humanist sans-serif with crisp data clarity","textures":"glass, matte stone, understated corporate realism"}', 1),
  ('poster', 'Cartazes', 'Pôsteres cinematográficos, culturais e editoriais de grande impacto.', 'post_portrait', 'cinematic', '{"lighting":"dramatic chiaroscuro lighting with volumetric atmosphere","lens":"35mm anamorphic cinema look","composition":"iconic monumental silhouette and balanced poster credit area","colorGrading":"theatrical film LUT color grading","typography":"cinematic serif or wide-tracked display lettering","textures":"35mm subtle film grain and rich tonal depth"}', 1),
  ('promotional_art', 'Artes Promocionais', 'Ofertas, lançamentos e campanhas de conversão de alta performance.', 'card_square', 'commercial', '{"lighting":"bright energetic commercial key light with clean ground shadow","lens":"50mm product hero lens","composition":"product hero prominent with clear discount/offer anchor","colorGrading":"clean energetic colors without garish clipping","typography":"high-legibility promo numerals and crisp call-to-action","textures":"glossy packaging, realistic reflections and shadows"}', 1),
  ('cinematic_composition', 'Composições Cinematográficas', 'Cenas conceituais, key visuals e arte fotorrealista estilo filme.', 'banner_wide', 'cinematic', '{"lighting":"anamorphic volumetric golden/blue hour lighting, motivated practical lights","lens":"35mm anamorphic f/2.0 with natural bokeh and depth of field","composition":"sweeping foreground framing leading to dramatic focal plane","colorGrading":"Hollywood DI color grading with rich shadows and controlled highlights","textures":"hyper-realistic skin, weather, atmosphere, reflections and particles"}', 1),
  ('photo_manipulation', 'Manipulação e Tratamento Fotográfico', 'Fusão realista, troca de cenário, relighting e retoque editorial.', 'card_square', 'editorial', '{"lighting":"physically matched ambient light direction, bounce color and cast shadows","lens":"matched focal length and perspective between subject and background","composition":"seamless composite integration preserving subject identity and hair edges","colorGrading":"unified color temperature and exposure across all composited planes","textures":"consistent film grain and micro-contrast across subject and scene","typography":"minimal or none unless explicitly requested"}', 1),
  ('product_photo', 'Imagens de Produtos', 'Still life publicitário e packshots de estúdio hiper-realistas.', 'card_square', 'luxury', '{"lighting":"controlled softbox strip reflections and crisp contact shadow","lens":"90mm macro commercial product lens","composition":"hero product perfectly grounded on realistic pedestal or surface","colorGrading":"premium luxury brand color fidelity","typography":"minimal refined label-respecting framing","textures":"condensation, brushed aluminum, leather grain, glass refraction"}', 1),
  ('ad_campaign', 'Campanhas Publicitárias', 'Key visuals integrados para grandes lançamentos e marcas globais.', 'banner_wide', 'editorial', '{"lighting":"signature art-directed campaign lighting with sculpted mood","lens":"medium format 80mm f/2.8 editorial clarity","composition":"iconic story-driven campaign framing with clear negative space for headline","colorGrading":"bespoke advertising LUT balancing skin tones and brand identity","typography":"timeless agency headline composition and balanced brand sign-off","textures":"tactile real-world photography with impeccable finishing"}', 1);
