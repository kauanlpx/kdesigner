import fs from 'node:fs';
import path from 'node:path';
import { generateId } from '../../utils/crypto.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../utils/errors.js';

const DATA_URL_RE = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/;
const EXT_BY_MIME = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp'
};
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const ALLOWED_KINDS = new Set(['upload', 'generated_image', 'mask', 'video_clip', 'audio', 'export']);

/**
 * Manages persisted user uploads, masks, and AI-generated media assets on disk and SQLite.
 */
export class AssetService {
  /**
   * @param {import('node:sqlite').DatabaseSync} db
   * @param {string} generatedDir
   */
  constructor(db, generatedDir) {
    this.db = db;
    this.generatedDir = path.resolve(generatedDir);
    this.uploadsDir = path.join(this.generatedDir, 'uploads');
    fs.mkdirSync(this.uploadsDir, { recursive: true });
  }

  /**
   * Validates and saves a base64 image upload or mask into `public/generated/uploads/`.
   */
  saveBase64Upload(userId, { projectId = null, name = 'arquivo', kind = 'upload', dataUrl, width = null, height = null }) {
    const safeKind = ALLOWED_KINDS.has(kind) ? kind : 'upload';
    const match = typeof dataUrl === 'string' ? dataUrl.trim().match(DATA_URL_RE) : null;
    if (!match) {
      throw new BadRequestError('Formato de imagem inválido. Aceitos: PNG, JPEG ou WebP em base64.');
    }
    const mimeType = match[1];
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
      throw new BadRequestError('Arquivo excede o limite de 8 MB.');
    }

    const ext = EXT_BY_MIME[mimeType] || 'png';
    const id = generateId();
    const fileName = `${id}.${ext}`;
    const targetPath = path.resolve(this.uploadsDir, fileName);
    if (path.dirname(targetPath) !== this.uploadsDir) {
      throw new BadRequestError('Caminho de arquivo inválido.');
    }
    fs.writeFileSync(targetPath, buffer);

    const storageRelPath = `uploads/${fileName}`;
    const publicUrl = `./generated/uploads/${fileName}`;
    const cleanName = String(name || 'imagem').replace(/[\u0000-\u001F\u007F]/g, '').slice(0, 80);

    this.db
      .prepare(`
        INSERT INTO assets (id, user_id, project_id, kind, name, mime_type, size_bytes, width, height, storage_rel_path, public_url)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(id, userId, projectId, safeKind, cleanName, mimeType, buffer.length, width, height, storageRelPath, publicUrl);

    return this.getAsset(userId, id);
  }

  /**
   * Registers an already-created generated image/audio/video inside `generatedDir`.
   */
  registerGeneratedAsset(userId, { projectId = null, name = 'Arte Gerada', relFile, mimeType = 'image/png', width = null, height = null, kind = 'generated_image', metadata = null }) {
    const cleanRel = String(relFile || '').replace(/^\/+/, '');
    const resolved = path.resolve(this.generatedDir, cleanRel);
    if (!resolved.startsWith(this.generatedDir + path.sep) || !fs.existsSync(resolved)) {
      return null;
    }
    const stat = fs.statSync(resolved);
    const id = generateId();
    const publicUrl = `./generated/${cleanRel.replace(/\\/g, '/')}`;

    this.db
      .prepare(`
        INSERT INTO assets (id, user_id, project_id, kind, name, mime_type, size_bytes, width, height, storage_rel_path, public_url, metadata_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        userId,
        projectId,
        ALLOWED_KINDS.has(kind) ? kind : 'generated_image',
        String(name).slice(0, 80),
        mimeType,
        stat.size,
        width,
        height,
        cleanRel.replace(/\\/g, '/'),
        publicUrl,
        metadata ? JSON.stringify(metadata) : null
      );

    return this.getAsset(userId, id);
  }

  listAssets(userId, { projectId = null, kind = null } = {}) {
    const clauses = ['user_id = ?'];
    const params = [userId];
    if (projectId) {
      clauses.push('project_id = ?');
      params.push(projectId);
    }
    if (kind && ALLOWED_KINDS.has(kind)) {
      clauses.push('kind = ?');
      params.push(kind);
    }
    return this.db
      .prepare(`
        SELECT id, user_id AS userId, project_id AS projectId, kind, name,
               mime_type AS mimeType, size_bytes AS sizeBytes, width, height,
               storage_rel_path AS storageRelPath, public_url AS publicUrl,
               metadata_json AS metadataJson, created_at AS createdAt
        FROM assets
        WHERE ${clauses.join(' AND ')}
        ORDER BY created_at DESC
        LIMIT 100
      `)
      .all(...params)
      .map((r) => ({ ...r, metadata: r.metadataJson ? JSON.parse(r.metadataJson) : null }));
  }

  getAsset(userId, assetId) {
    const row = this.db
      .prepare(`
        SELECT id, user_id AS userId, project_id AS projectId, kind, name,
               mime_type AS mimeType, size_bytes AS sizeBytes, width, height,
               storage_rel_path AS storageRelPath, public_url AS publicUrl,
               metadata_json AS metadataJson, created_at AS createdAt
        FROM assets
        WHERE id = ?
      `)
      .get(assetId);
    if (!row) {
      throw new NotFoundError('Arquivo/Ativo não encontrado.');
    }
    if (row.userId !== userId) {
      throw new ForbiddenError('Você não tem permissão para acessar este ativo.');
    }
    return { ...row, metadata: row.metadataJson ? JSON.parse(row.metadataJson) : null };
  }

  deleteAsset(userId, assetId) {
    const asset = this.getAsset(userId, assetId);
    const fullPath = path.resolve(this.generatedDir, asset.storageRelPath);
    if (fullPath.startsWith(this.generatedDir + path.sep) && fs.existsSync(fullPath)) {
      try {
        fs.unlinkSync(fullPath);
      } catch {
        // Ignore OS lock on delete
      }
    }
    this.db.prepare('DELETE FROM assets WHERE id = ?').run(assetId);
    return { deleted: true, id: assetId };
  }
}
