-- 002_indexes_and_templates.sql
-- Performance indexes & built-in creative prompt presets

CREATE INDEX IF NOT EXISTS idx_sessions_user_expires
  ON sessions (user_id, expires_at);

CREATE INDEX IF NOT EXISTS idx_designs_user_updated
  ON designs (user_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_designs_category
  ON designs (user_id, category);

CREATE INDEX IF NOT EXISTS idx_versions_design_num
  ON design_versions (design_id, version_number DESC);

CREATE INDEX IF NOT EXISTS idx_jobs_status_created
  ON design_jobs (status, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_jobs_user_status
  ON design_jobs (user_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_bridge_tokens_user_active
  ON bridge_tokens (user_id, revoked_at);

CREATE INDEX IF NOT EXISTS idx_audit_user_created
  ON audit_logs (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS prompt_presets (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  format_key TEXT NOT NULL,
  style TEXT NOT NULL,
  prompt_text TEXT NOT NULL,
  accent_hex TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

INSERT OR IGNORE INTO prompt_presets (id, title, category, format_key, style, prompt_text, accent_hex, sort_order) VALUES
  ('preset-football', 'Arte de Futebol (Matchday)', 'football', 'card_square', 'sport_epic', 'Quero uma arte de futebol épica para Dia de Jogo: Flamengo x Palmeiras, hoje às 21h30 no Maracanã, com iluminação de estádio e escudo dourado.', '#22c55e', 1),
  ('preset-promo', 'Card Promocional', 'promo', 'card_square', 'vibrant_pop', 'Cria um card promocional moderno para oferta relâmpago de 40% OFF em tênis esportivos, com badge de destaque e botão Comprar Agora.', '#f97316', 2),
  ('preset-tech', 'Card Lançamento Tech', 'tech', 'banner_wide', 'neon_cyber', 'Faça um banner futurista para lançamento do KDesigner AI Studio 2.0 com tipografia limpa, brilho neon ciano e destaque para automação.', '#06b6d4', 3),
  ('preset-event', 'Flyer de Evento / Show', 'event', 'post_portrait', 'luxury_editorial', 'Desenha um card vertical para Festival de Música Eletrônica Sunset Edition, sábado 18h, ingressos limitados.', '#a855f7', 4),
  ('preset-food', 'Cardápio / Gastronomia', 'food', 'story_vertical', 'warm_craft', 'Crie um story apetitoso para Burger Artesanal Duplo Cheddar com combo especial de sexta-feira e entrega grátis.', '#eab308', 5);
