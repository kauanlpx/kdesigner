import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../../src/db/connection.js';
import { runMigrations } from '../../src/db/migrator.js';

test('runMigrations is idempotent and enforces foreign keys and seeded presets', () => {
  const db = openDatabase(':memory:');
  try {
    const first = runMigrations(db);
    assert.equal(first.length, 4);

    const second = runMigrations(db);
    assert.equal(second.length, 0);

    // Verify 15 professional creative categories seeded
    const catCount = db.prepare('SELECT COUNT(*) AS total FROM creative_categories').get();
    assert.equal(catCount.total, 15);

    // Verify core platform tables exist and enforce FKs
    db.prepare("INSERT INTO users (id, email, name, password_hash) VALUES ('u1', 'u1@test.com', 'User 1', 'salt:hash')").run();
    db.prepare("INSERT INTO projects (id, user_id, name, project_type, category_key) VALUES ('p1', 'u1', 'Campanha', 'design', 'sports_card')").run();
    db.prepare("INSERT INTO assets (id, user_id, project_id, kind, name, mime_type, size_bytes, storage_rel_path, public_url) VALUES ('a1', 'u1', 'p1', 'upload', 'foto.png', 'image/png', 100, 'uploads/a1.png', './generated/uploads/a1.png')").run();
    db.prepare("INSERT INTO project_messages (id, project_id, user_id, role, content) VALUES ('m1', 'p1', 'u1', 'user', 'Criar card')").run();
    db.prepare("INSERT INTO video_timelines (id, project_id, user_id) VALUES ('vt1', 'p1', 'u1')").run();
    db.prepare("INSERT INTO ai_usage_ledger (id, user_id, project_id, provider_id, capability, status) VALUES ('l1', 'u1', 'p1', 'antigravity-agent', 'generate_image', 'completed')").run();

    // Verify 'antigravity-agent' engine_mode is accepted after 003 migration
    db.prepare("INSERT INTO designs (id, user_id, title, prompt, format_key, width, height) VALUES ('d_ok', 'u1', 'Art', 'Flamengo', 'card_square', 1080, 1080)").run();
    db.prepare(`
      INSERT INTO design_jobs (id, design_id, user_id, prompt, format_key, style, engine_mode, status)
      VALUES ('j_ag', 'd_ok', 'u1', 'Flamengo fogo', 'card_square', 'sport_epic', 'antigravity-agent', 'processing')
    `).run();
    const jobRow = db.prepare('SELECT engine_mode FROM design_jobs WHERE id = ?').get('j_ag');
    assert.equal(jobRow.engine_mode, 'antigravity-agent');

    const presets = db.prepare('SELECT id, category FROM prompt_presets ORDER BY sort_order').all();
    assert.ok(presets.length >= 5);
    assert.equal(presets[0].category, 'football');

    // Foreign key constraint must reject orphaned design insert
    assert.throws(() => {
      db.prepare(`
        INSERT INTO designs (id, user_id, title, prompt, format_key, width, height)
        VALUES ('d1', 'nonexistent-user', 'Test', 'Prompt', 'card_square', 1080, 1080)
      `).run();
    });
  } finally {
    db.close();
  }
});
