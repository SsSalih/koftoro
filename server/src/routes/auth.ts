import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { hashPassword, verifyPassword, signToken } from '../utils/auth.js';
import { toPublicUser, type UserRow } from '../utils/dates.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../middleware/error.js';

const router = Router();

const registerSchema = z.object({
  email: z.string().trim().email('Geçerli bir e-posta adresi girin.'),
  username: z
    .string()
    .trim()
    .min(2, 'Kullanıcı adı en az 2 karakter olmalı.')
    .max(32, 'Kullanıcı adı en fazla 32 karakter olabilir.')
    .regex(/^[a-zA-Z0-9._-]+$/, 'Kullanıcı adı yalnızca harf, rakam ve ._- karakterlerini içerebilir.'),
  password: z.string().min(6, 'Şifre en az 6 karakter olmalı.').max(128),
  displayName: z.string().trim().min(1).max(60).optional(),
});

const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'E-posta veya kullanıcı adı gerekli.'),
  password: z.string().min(1, 'Şifre gerekli.'),
});

const settingsSchema = z.object({
  displayName: z.string().trim().min(1, 'Görünen ad boş olamaz.').max(60).optional(),
  weekStartDay: z.number().int().min(0).max(6).optional(),
  timezone: z.string().trim().min(1).max(64).optional(),
  onboardingCompleted: z.boolean().optional(),
});

const passwordSchema = z.object({
  currentPassword: z.string().min(1, 'Mevcut şifre gerekli.'),
  newPassword: z.string().min(6, 'Yeni şifre en az 6 karakter olmalı.').max(128),
});

router.post(
  '/register',
  asyncHandler((req, res) => {
    const body = registerSchema.parse(req.body);
    const db = getDb();

    const email = body.email.toLowerCase();
    const username = body.username;
    const existing = db
      .prepare('SELECT id, email, username FROM users WHERE lower(email) = lower(?) OR lower(username) = lower(?)')
      .get(email, username) as { id: number; email: string; username: string } | undefined;

    if (existing) {
      if (existing.email.toLowerCase() === email) {
        throw new HttpError(409, 'Bu e-posta adresi zaten kayıtlı.');
      }
      throw new HttpError(409, 'Bu kullanıcı adı zaten alınmış.');
    }

    const displayName = body.displayName?.trim() || username;
    const passwordHash = hashPassword(body.password);

    const result = db
      .prepare(
        `INSERT INTO users (email, username, display_name, password_hash, week_start_day, timezone, onboarding_completed)
         VALUES (?, ?, ?, ?, 1, 'Europe/Istanbul', 0)`
      )
      .run(email, username, displayName, passwordHash);

    const userId = Number(result.lastInsertRowid);
    const row = db
      .prepare('SELECT id, email, username, display_name, password_hash, week_start_day, timezone, onboarding_completed, created_at FROM users WHERE id = ?')
      .get(userId) as unknown as UserRow;

    const user = toPublicUser(row);
    const token = signToken(user);

    res.status(201).json({ token, user });
  })
);

router.post(
  '/login',
  asyncHandler((req, res) => {
    const body = loginSchema.parse(req.body);
    const db = getDb();

    const row = db
      .prepare(
        'SELECT id, email, username, display_name, password_hash, week_start_day, timezone, onboarding_completed, created_at FROM users WHERE lower(email) = lower(?) OR lower(username) = lower(?)'
      )
      .get(body.identifier, body.identifier) as UserRow | undefined;

    if (!row || !verifyPassword(body.password, row.password_hash)) {
      throw new HttpError(401, 'E-posta/kullanıcı adı veya şifre hatalı.');
    }

    const user = toPublicUser(row);
    const token = signToken(user);

    res.json({ token, user });
  })
);

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

router.patch(
  '/settings',
  requireAuth,
  asyncHandler((req, res) => {
    const body = settingsSchema.parse(req.body);
    const db = getDb();
    const userId = req.user!.id;

    if (body.timezone) {
      try {
        new Intl.DateTimeFormat('en-US', { timeZone: body.timezone });
      } catch {
        throw new HttpError(400, 'Geçersiz zaman dilimi.');
      }
    }

    const updates: string[] = [];
    const params: Array<string | number> = [];

    if (body.displayName !== undefined) {
      updates.push('display_name = ?');
      params.push(body.displayName);
    }
    if (body.weekStartDay !== undefined) {
      updates.push('week_start_day = ?');
      params.push(body.weekStartDay);
    }
    if (body.timezone !== undefined) {
      updates.push('timezone = ?');
      params.push(body.timezone);
    }
    if (body.onboardingCompleted !== undefined) {
      updates.push('onboarding_completed = ?');
      params.push(body.onboardingCompleted ? 1 : 0);
    }

    if (updates.length > 0) {
      params.push(userId);
      db.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).run(...params);
    }

    const row = db
      .prepare('SELECT id, email, username, display_name, password_hash, week_start_day, timezone, onboarding_completed, created_at FROM users WHERE id = ?')
      .get(userId) as unknown as UserRow;

    res.json({ user: toPublicUser(row) });
  })
);

router.post(
  '/password',
  requireAuth,
  asyncHandler((req, res) => {
    const body = passwordSchema.parse(req.body);
    const db = getDb();
    const userId = req.user!.id;

    const row = db
      .prepare('SELECT password_hash FROM users WHERE id = ?')
      .get(userId) as { password_hash: string } | undefined;

    if (!row || !verifyPassword(body.currentPassword, row.password_hash)) {
      throw new HttpError(401, 'Mevcut şifreniz hatalı.');
    }

    const nextHash = hashPassword(body.newPassword);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(nextHash, userId);

    res.json({ ok: true, message: 'Şifreniz başarıyla güncellendi.' });
  })
);

export default router;
