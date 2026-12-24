-- 003_antigravity_agent_mode.sql
-- Adds 'antigravity-agent' to design_jobs.engine_mode CHECK constraint

CREATE TABLE design_jobs_new (
  id TEXT PRIMARY KEY,
  design_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  prompt TEXT NOT NULL,
  format_key TEXT NOT NULL,
  style TEXT NOT NULL,
  engine_mode TEXT NOT NULL CHECK (engine_mode IN ('auto', 'local', 'gemini', 'antigravity-bridge', 'antigravity-agent')),
  status TEXT NOT NULL CHECK (status IN ('queued', 'processing', 'completed', 'failed')),
  worker_id TEXT,
  error_message TEXT,
  result_version_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  started_at TEXT,
  completed_at TEXT,
  FOREIGN KEY (design_id) REFERENCES designs(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (result_version_id) REFERENCES design_versions(id) ON DELETE SET NULL
);

INSERT INTO design_jobs_new (
  id, design_id, user_id, prompt, format_key, style, engine_mode, status,
  worker_id, error_message, result_version_id, created_at, started_at, completed_at
)
SELECT
  id, design_id, user_id, prompt, format_key, style, engine_mode, status,
  worker_id, error_message, result_version_id, created_at, started_at, completed_at
FROM design_jobs;

DROP TABLE design_jobs;
ALTER TABLE design_jobs_new RENAME TO design_jobs;

CREATE INDEX IF NOT EXISTS idx_jobs_status_created
  ON design_jobs (status, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_jobs_user_status
  ON design_jobs (user_id, status, created_at DESC);
