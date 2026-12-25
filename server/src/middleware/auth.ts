import type { Request, Response, NextFunction } from 'express';
import { getDb } from '../db/database.js';
import { verifyToken } from '../utils/auth.js';
import { toPublicUser, type UserRow } from '../utils/dates.js';

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  let token: string | null = null;
  if (header && header.startsWith('Bearer ')) {
    token = header.slice(7).trim();
  }
  if (!token) {
    res.status(401).json({ error: 'Oturum açmanız gerekiyor.' });
    return;
  }

  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Geçersiz veya süresi dolmuş oturum.' });
    return;
  }

  const db = getDb();
  const row = db
    .prepare('SELECT id, email, username, display_name, password_hash, week_start_day, timezone, onboarding_completed, created_at FROM users WHERE id = ?')
    .get(payload.sub) as UserRow | undefined;

  if (!row) {
    res.status(401).json({ error: 'Kullanıcı bulunamadı.' });
    return;
  }

  req.user = toPublicUser(row);
  next();
}
