import { generateId, generateRandomToken, hashPassword, hashToken, verifyPassword } from '../utils/crypto.js';
import { BadRequestError, ConflictError, UnauthorizedError } from '../utils/errors.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

export class AuthService {
  /**
   * @param {import('node:sqlite').DatabaseSync} db
   * @param {import('./auditService.js').AuditService} audit
   */
  constructor(db, audit) {
    this.db = db;
    this.audit = audit;
  }

  /**
   * Registers a new designer user and starts an authenticated session.
   * @param {{ email: string, name: string, password: string, ipAddress?: string, userAgent?: string }} input
   */
  register({ email, name, password, ipAddress = null, userAgent = null }) {
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const trimmedName = typeof name === 'string' ? name.trim() : '';

    if (!EMAIL_RE.test(normalizedEmail)) {
      throw new BadRequestError('E-mail inválido.');
    }
    if (trimmedName.length < 2 || trimmedName.length > 80) {
      throw new BadRequestError('Nome deve ter entre 2 e 80 caracteres.');
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      throw new BadRequestError('Senha deve ter entre 8 e 128 caracteres.');
    }

    const existing = this.db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
    if (existing) {
      throw new ConflictError('Já existe uma conta cadastrada com este e-mail.');
    }

    const userId = generateId();
    const passwordHash = hashPassword(password);

    this.db
      .prepare('INSERT INTO users (id, email, name, password_hash, role) VALUES (?, ?, ?, ?, ?)')
      .run(userId, normalizedEmail, trimmedName, passwordHash, 'designer');

    const session = this.createSession(userId, { ipAddress, userAgent });
    this.audit.log({
      userId,
      action: 'auth.register',
      targetType: 'user',
      targetId: userId,
      ipAddress
    });

    return {
      user: { id: userId, email: normalizedEmail, name: trimmedName, role: 'designer' },
      token: session.token,
      expiresAt: session.expiresAt,
      maxAgeSeconds: SESSION_TTL_SECONDS
    };
  }

  /**
   * Authenticates an existing user by email and password.
   * @param {{ email: string, password: string, ipAddress?: string, userAgent?: string }} input
   */
  login({ email, password, ipAddress = null, userAgent = null }) {
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!normalizedEmail || typeof password !== 'string') {
      throw new BadRequestError('E-mail e senha são obrigatórios.');
    }

    const user = this.db
      .prepare('SELECT id, email, name, password_hash, role FROM users WHERE email = ?')
      .get(normalizedEmail);

    if (!user || !verifyPassword(password, user.password_hash)) {
      this.audit.log({
        userId: user?.id || null,
        action: 'auth.login_failed',
        targetType: 'user',
        targetId: user?.id || null,
        ipAddress,
        metadata: { email: normalizedEmail }
      });
      throw new UnauthorizedError('Credenciais inválidas.');
    }

    const session = this.createSession(user.id, { ipAddress, userAgent });
    this.audit.log({
      userId: user.id,
      action: 'auth.login',
      targetType: 'user',
      targetId: user.id,
      ipAddress
    });

    return {
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
      token: session.token,
      expiresAt: session.expiresAt,
      maxAgeSeconds: SESSION_TTL_SECONDS
    };
  }

  /**
   * Creates or logs into a local sandboxed demo designer account for instant testing.
   * @param {{ ipAddress?: string, userAgent?: string }} [ctx]
   */
  loginDemo({ ipAddress = null, userAgent = null } = {}) {
    const demoEmail = 'studio@kdesigner.local';
    let user = this.db
      .prepare('SELECT id, email, name, role FROM users WHERE email = ?')
      .get(demoEmail);

    if (!user) {
      const userId = generateId();
      const randomPass = generateRandomToken(24);
      this.db
        .prepare('INSERT INTO users (id, email, name, password_hash, role) VALUES (?, ?, ?, ?, ?)')
        .run(userId, demoEmail, 'KDesigner Studio', hashPassword(randomPass), 'designer');
      user = { id: userId, email: demoEmail, name: 'KDesigner Studio', role: 'designer' };
    }

    const session = this.createSession(user.id, { ipAddress, userAgent });
    this.audit.log({
      userId: user.id,
      action: 'auth.login_demo',
      targetType: 'user',
      targetId: user.id,
      ipAddress
    });

    return {
      user,
      token: session.token,
      expiresAt: session.expiresAt,
      maxAgeSeconds: SESSION_TTL_SECONDS
    };
  }

  /**
   * Creates a persisted session row with hashed token.
   * @param {string} userId
   * @param {{ ipAddress?: string | null, userAgent?: string | null }} [ctx]
   */
  createSession(userId, { ipAddress = null, userAgent = null } = {}) {
    const token = generateRandomToken(32);
    const tokenHash = hashToken(token);
    const sessionId = generateId();
    const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();

    this.db
      .prepare('INSERT INTO sessions (id, user_id, token_hash, expires_at, user_agent, ip_address) VALUES (?, ?, ?, ?, ?, ?)')
      .run(sessionId, userId, tokenHash, expiresAt, userAgent ? String(userAgent).slice(0, 200) : null, ipAddress);

    return { sessionId, token, expiresAt };
  }

  /**
   * Resolves a bearer/cookie session token to the authenticated user, or null.
   * @param {string} rawToken
   */
  verifySessionToken(rawToken) {
    if (!rawToken || typeof rawToken !== 'string') {
      return null;
    }
    const tokenHash = hashToken(rawToken);
    const row = this.db
      .prepare(`
        SELECT s.id AS session_id, s.expires_at, u.id, u.email, u.name, u.role
        FROM sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ?
      `)
      .get(tokenHash);

    if (!row) {
      return null;
    }

    if (Date.parse(row.expires_at) <= Date.now()) {
      this.db.prepare('DELETE FROM sessions WHERE id = ?').run(row.session_id);
      return null;
    }

    return {
      sessionId: row.session_id,
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role
    };
  }

  /**
   * Revokes a session token.
   * @param {string} rawToken
   */
  logout(rawToken) {
    if (!rawToken) return;
    const tokenHash = hashToken(rawToken);
    this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
  }
}
