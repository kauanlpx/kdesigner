import { generateId } from '../../utils/crypto.js';
import { TooManyRequestsError } from '../../utils/errors.js';

/**
 * Tracks AI operations, latency, estimated cost, and daily consumption quotas.
 */
export class UsageService {
  /**
   * @param {import('node:sqlite').DatabaseSync} db
   * @param {object} config
   */
  constructor(db, config) {
    this.db = db;
    this.config = config;
  }

  /**
   * Enforces per-user 24h AI generation quota.
   * @param {string} userId
   */
  enforceDailyQuota(userId) {
    const limit = this.config.dailyUserJobLimit || 50;
    const row = this.db
      .prepare(`
        SELECT COUNT(*) AS count
        FROM ai_usage_ledger
        WHERE user_id = ? AND created_at >= datetime('now', '-1 day') AND status != 'failed'
      `)
      .get(userId);
    if ((row?.count || 0) >= limit) {
      throw new TooManyRequestsError(`Cota diária de ${limit} operações de IA atingida.`);
    }
  }

  recordStart({ userId, projectId = null, jobId = null, providerId, capability, status = 'processing', estimatedCostUsd = 0, metadata = null }) {
    const id = generateId();
    this.db
      .prepare(`
        INSERT INTO ai_usage_ledger (id, user_id, project_id, job_id, provider_id, capability, status, estimated_cost_usd, metadata_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(id, userId, projectId, jobId, providerId, capability, status, estimatedCostUsd, metadata ? JSON.stringify(metadata) : null);
    return id;
  }

  markByJobId(jobId, { status, durationMs = 0, metadata = null }) {
    if (!jobId) return;
    if (metadata) {
      this.db
        .prepare('UPDATE ai_usage_ledger SET status = ?, duration_ms = ?, metadata_json = ? WHERE job_id = ?')
        .run(status, Math.max(0, Math.round(durationMs)), JSON.stringify(metadata), jobId);
    } else {
      this.db
        .prepare('UPDATE ai_usage_ledger SET status = ?, duration_ms = ? WHERE job_id = ?')
        .run(status, Math.max(0, Math.round(durationMs)), jobId);
    }
  }

  getUserSummary(userId) {
    const totals = this.db
      .prepare(`
        SELECT
          COUNT(*) AS totalOperations,
          SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completedOperations,
          SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failedOperations,
          SUM(CASE WHEN status IN ('queued','processing') THEN 1 ELSE 0 END) AS activeOperations,
          ROUND(COALESCE(SUM(estimated_cost_usd), 0), 4) AS estimatedCostUsd,
          ROUND(COALESCE(AVG(NULLIF(duration_ms, 0)), 0), 0) AS avgDurationMs
        FROM ai_usage_ledger
        WHERE user_id = ?
      `)
      .get(userId);

    const today = this.db
      .prepare(`
        SELECT COUNT(*) AS count
        FROM ai_usage_ledger
        WHERE user_id = ? AND created_at >= datetime('now', '-1 day') AND status != 'failed'
      `)
      .get(userId);

    const byProvider = this.db
      .prepare(`
        SELECT provider_id AS providerId, capability, COUNT(*) AS count,
               ROUND(COALESCE(SUM(estimated_cost_usd), 0), 4) AS costUsd
        FROM ai_usage_ledger
        WHERE user_id = ?
        GROUP BY provider_id, capability
        ORDER BY count DESC
      `)
      .all(userId);

    return {
      dailyLimit: this.config.dailyUserJobLimit || 50,
      usedToday: today?.count || 0,
      ...totals,
      byProvider
    };
  }

  getMonitoringMetrics(userId) {
    const mem = process.memoryUsage();
    const uptimeSec = Math.round(process.uptime());
    return {
      uptimeSec,
      memoryRssMb: Math.round(mem.rss / 1_048_576),
      heapUsedMb: Math.round(mem.heapUsed / 1_048_576),
      usage: this.getUserSummary(userId),
      timestamp: new Date().toISOString()
    };
  }
}
