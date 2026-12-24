import { generateId } from '../utils/crypto.js';

/**
 * Records security and operational audit events in SQLite.
 */
export class AuditService {
  /**
   * @param {import('node:sqlite').DatabaseSync} db
   */
  constructor(db) {
    this.db = db;
    this.insertStmt = db.prepare(`
      INSERT INTO audit_logs (id, user_id, action, target_type, target_id, ip_address, metadata_json)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
  }

  /**
   * @param {{ userId?: string | null, action: string, targetType: string, targetId?: string | null, ipAddress?: string, metadata?: unknown }} entry
   */
  log({ userId = null, action, targetType, targetId = null, ipAddress = null, metadata = null }) {
    this.insertStmt.run(
      generateId(),
      userId,
      action,
      targetType,
      targetId,
      ipAddress,
      metadata ? JSON.stringify(metadata) : null
    );
  }
}
