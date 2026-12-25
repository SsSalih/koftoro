import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../middleware/error.js';
import { getTodayInTimezone, isValidDateStr, normalizeChallengeRow } from '../utils/dates.js';

const router = Router();
router.use(requireAuth);

const createChallengeSchema = z.object({
  title: z.string().trim().min(1, 'Meydan okuma başlığı gerekli.').max(120),
  description: z.string().trim().max(500).optional(),
  icon: z.string().trim().max(40).optional(),
  color: z.string().trim().max(24).optional(),
  habitId: z.number().int().positive().nullable().optional(),
  startDate: z.string().refine(isValidDateStr, 'Geçerli bir başlangıç tarihi girin.').optional(),
  durationDays: z.number().int().min(1).max(365).optional(),
  targetDays: z.number().int().min(1).max(365).optional(),
  status: z.enum(['active', 'completed', 'abandoned']).optional(),
});

const updateChallengeSchema = createChallengeSchema.partial();

const checkinSchema = z.object({
  date: z.string().refine(isValidDateStr, 'Geçerli bir tarih girin (YYYY-AA-GG).'),
  completed: z.boolean().default(true),
});

function loadChallengeWithLogs(userId: number, challengeId: number) {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM challenges WHERE id = ? AND user_id = ?')
    .get(challengeId, userId) as Record<string, unknown> | undefined;
  if (!row) return null;

  const base = normalizeChallengeRow(row);
  const logs = db
    .prepare('SELECT log_date, completed FROM challenge_logs WHERE challenge_id = ? AND user_id = ? ORDER BY log_date ASC')
    .all(challengeId, userId) as Array<{ log_date: string; completed: number }>;

  const completedDates = logs.filter((l) => l.completed).map((l) => l.log_date);
  const completedCount = completedDates.length;
  const progressPercent = Math.min(100, Math.round((completedCount / Math.max(base.target_days, 1)) * 100));

  return {
    ...base,
    logs: logs.map((l) => ({ date: l.log_date, completed: Boolean(l.completed) })),
    completedDates,
    completedCount,
    progressPercent,
  };
}

router.get(
  '/',
  asyncHandler((req, res) => {
    const db = getDb();
    const userId = req.user!.id;
    const rows = db
      .prepare('SELECT id FROM challenges WHERE user_id = ? ORDER BY created_at DESC, id DESC')
      .all(userId) as Array<{ id: number }>;

    const challenges = rows
      .map((r) => loadChallengeWithLogs(userId, Number(r.id)))
      .filter((c): c is NonNullable<typeof c> => c !== null);

    res.json({ challenges });
  })
);

router.get(
  '/:id',
  asyncHandler((req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Geçersiz meydan okuma ID.');
    }
    const challenge = loadChallengeWithLogs(req.user!.id, id);
    if (!challenge) {
      throw new HttpError(404, 'Meydan okuma bulunamadı.');
    }
    res.json({ challenge });
  })
);

router.post(
  '/',
  asyncHandler((req, res) => {
    const body = createChallengeSchema.parse(req.body);
    const db = getDb();
    const userId = req.user!.id;

    let habitId: number | null = null;
    if (body.habitId !== undefined && body.habitId !== null) {
      const habit = db
        .prepare('SELECT id FROM habits WHERE id = ? AND user_id = ?')
        .get(body.habitId, userId) as { id: number } | undefined;
      if (!habit) {
        throw new HttpError(404, 'Bağlanacak alışkanlık bulunamadı.');
      }
      habitId = habit.id;
    }

    const startDate = body.startDate ?? getTodayInTimezone(req.user!.timezone);
    const durationDays = body.durationDays ?? 21;
    const targetDays = Math.min(body.targetDays ?? durationDays, durationDays);

    const result = db
      .prepare(
        `INSERT INTO challenges (user_id, title, description, icon, color, habit_id, start_date, duration_days, target_days, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        userId,
        body.title,
        body.description ?? '',
        body.icon ?? 'trophy',
        body.color ?? '#14c38e',
        habitId,
        startDate,
        durationDays,
        targetDays,
        body.status ?? 'active'
      );

    const challenge = loadChallengeWithLogs(userId, Number(result.lastInsertRowid));
    res.status(201).json({ challenge });
  })
);

router.patch(
  '/:id',
  asyncHandler((req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Geçersiz meydan okuma ID.');
    }
    const body = updateChallengeSchema.parse(req.body);
    const db = getDb();
    const userId = req.user!.id;

    const existing = db
      .prepare('SELECT id FROM challenges WHERE id = ? AND user_id = ?')
      .get(id, userId) as { id: number } | undefined;
    if (!existing) {
      throw new HttpError(404, 'Meydan okuma bulunamadı.');
    }

    const updates: string[] = [];
    const params: Array<string | number | null> = [];

    if (body.title !== undefined) {
      updates.push('title = ?');
      params.push(body.title);
    }
    if (body.description !== undefined) {
      updates.push('description = ?');
      params.push(body.description);
    }
    if (body.icon !== undefined) {
      updates.push('icon = ?');
      params.push(body.icon);
    }
    if (body.color !== undefined) {
      updates.push('color = ?');
      params.push(body.color);
    }
    if (body.habitId !== undefined) {
      if (body.habitId !== null) {
        const habit = db
          .prepare('SELECT id FROM habits WHERE id = ? AND user_id = ?')
          .get(body.habitId, userId) as { id: number } | undefined;
        if (!habit) throw new HttpError(404, 'Bağlanacak alışkanlık bulunamadı.');
      }
      updates.push('habit_id = ?');
      params.push(body.habitId);
    }
    if (body.startDate !== undefined) {
      updates.push('start_date = ?');
      params.push(body.startDate);
    }
    if (body.durationDays !== undefined) {
      updates.push('duration_days = ?');
      params.push(body.durationDays);
    }
    if (body.targetDays !== undefined) {
      updates.push('target_days = ?');
      params.push(body.targetDays);
    }
    if (body.status !== undefined) {
      updates.push('status = ?');
      params.push(body.status);
    }

    if (updates.length > 0) {
      params.push(id, userId);
      db.prepare(`UPDATE challenges SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`).run(...params);
    }

    const challenge = loadChallengeWithLogs(userId, id);
    res.json({ challenge });
  })
);

router.delete(
  '/:id',
  asyncHandler((req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Geçersiz meydan okuma ID.');
    }
    const db = getDb();
    const result = db
      .prepare('DELETE FROM challenges WHERE id = ? AND user_id = ?')
      .run(id, req.user!.id);

    if (result.changes === 0) {
      throw new HttpError(404, 'Meydan okuma bulunamadı.');
    }
    res.json({ ok: true, id });
  })
);

router.post(
  '/:id/checkin',
  asyncHandler((req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Geçersiz meydan okuma ID.');
    }
    const body = checkinSchema.parse(req.body);
    const db = getDb();
    const userId = req.user!.id;

    const existing = db
      .prepare('SELECT id, target_days, status FROM challenges WHERE id = ? AND user_id = ?')
      .get(id, userId) as { id: number; target_days: number; status: string } | undefined;
    if (!existing) {
      throw new HttpError(404, 'Meydan okuma bulunamadı.');
    }

    db.prepare(
      `INSERT INTO challenge_logs (challenge_id, user_id, log_date, completed)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(challenge_id, log_date) DO UPDATE SET completed = excluded.completed`
    ).run(id, userId, body.date, body.completed ? 1 : 0);

    const countRow = db
      .prepare('SELECT COUNT(*) as cnt FROM challenge_logs WHERE challenge_id = ? AND user_id = ? AND completed = 1')
      .get(id, userId) as { cnt: number };

    if (existing.status === 'active' && Number(countRow.cnt) >= Number(existing.target_days)) {
      db.prepare("UPDATE challenges SET status = 'completed' WHERE id = ? AND user_id = ?").run(id, userId);
    }

    const challenge = loadChallengeWithLogs(userId, id);
    res.json({ challenge });
  })
);

export default router;
