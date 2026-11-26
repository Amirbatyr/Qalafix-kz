import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from './db.ts';
import type { UserProfile, UserRole } from '../src/types/qalafix.ts';

let cachedSessionSecret: string | null = null;

function sessionSecret(): string {
  if (process.env.SESSION_SECRET?.trim()) return process.env.SESSION_SECRET.trim();
  if (cachedSessionSecret) return cachedSessionSecret;
  const generated = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT OR IGNORE INTO system_settings (key, value) VALUES (?, ?)')
    .run('session_secret', generated);
  const row = db.prepare('SELECT value FROM system_settings WHERE key = ?')
    .get('session_secret') as { value: string };
  cachedSessionSecret = row.value;
  return cachedSessionSecret;
}

export interface AuthenticatedRequest extends Request {
  user?: UserProfile;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHash] = parts;
  if (!salt || !originalHash) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const originalBuf = Buffer.from(originalHash, 'hex');
  if (derived.length !== originalBuf.length) return false;
  return crypto.timingSafeEqual(derived, originalBuf);
}

function safeCompareSecret(input: string, secret: string): boolean {
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(secret).digest();
  return crypto.timingSafeEqual(a, b);
}

interface TokenPayload {
  uid: number;
  role: UserRole;
  exp: number;
}

export function signSessionToken(user: UserProfile): string {
  const payload: TokenPayload = {
    uid: user.id,
    role: user.role,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', sessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', sessionSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as TokenPayload;
    if (!parsed || typeof parsed.uid !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function getUserById(id: number): UserProfile | null {
  const row = db
    .prepare('SELECT id, name, email, role, created_at FROM users WHERE id = ?')
    .get(id) as UserProfile | undefined;
  return row ?? null;
}

export function attachOptionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    const payload = verifySessionToken(token);
    if (payload) {
      const user = getUserById(payload.uid);
      if (user) req.user = user;
    }
  }
  next();
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Требуется авторизация' });
    return;
  }
  const token = header.slice(7).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Сессия недействительна или истекла' });
    return;
  }
  const user = getUserById(payload.uid);
  if (!user) {
    res.status(401).json({ error: 'Пользователь не найден' });
    return;
  }
  req.user = user;
  next();
}

export function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  requireAuth(req, res, () => {
    if (!req.user || req.user.role !== 'admin') {
      res.status(403).json({ error: 'Доступ разрешён только администраторам' });
      return;
    }
    next();
  });
}

export function getAdminSetupState(): {
  configuredViaEnv: boolean;
  claimed: boolean;
  claimEnabled: boolean;
} {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  const row = db
    .prepare('SELECT value FROM system_settings WHERE key = ?')
    .get('admin_passcode_hash') as { value: string } | undefined;
  return {
    configuredViaEnv: Boolean(envPass),
    claimed: Boolean(row?.value),
    claimEnabled: process.env.NODE_ENV !== 'production',
  };
}

export function verifyAdminPasscode(passcode: string): boolean {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    return safeCompareSecret(passcode, envPass);
  }
  const row = db
    .prepare('SELECT value FROM system_settings WHERE key = ?')
    .get('admin_passcode_hash') as { value: string } | undefined;
  if (!row?.value) return false;
  return verifyPassword(passcode, row.value);
}

export function claimInitialAdminPasscode(
  passcode: string,
  name: string,
  email: string
): UserProfile {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    throw new Error('Пароль администратора уже задан в конфигурации сервера.');
  }

  const tx = db.transaction(() => {
    const existingClaim = db
      .prepare('SELECT value FROM system_settings WHERE key = ?')
      .get('admin_passcode_hash') as { value: string } | undefined;

    if (existingClaim?.value) {
      throw new Error('Первоначальный доступ администратора уже активирован.');
    }

    const hash = hashPassword(passcode);
    db.prepare('INSERT INTO system_settings (key, value) VALUES (?, ?)').run(
      'admin_passcode_hash',
      hash
    );

    const existingUser = db
      .prepare('SELECT id FROM users WHERE email = ?')
      .get(email.toLowerCase()) as { id: number } | undefined;

    if (existingUser) {
      db.prepare('UPDATE users SET role = ?, password_hash = ?, name = ? WHERE id = ?').run(
        'admin',
        hash,
        name,
        existingUser.id
      );
      return getUserById(existingUser.id)!;
    }

    const result = db
      .prepare(
        'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)'
      )
      .run(name, email.toLowerCase(), hash, 'admin');

    return getUserById(Number(result.lastInsertRowid))!;
  });

  return tx();
}
