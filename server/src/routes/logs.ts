import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../middleware/error.js';
import { isValidDateStr, normalizeLogRow } from '../utils/dates.js';
import {
  buildTodaySummary,
  evaluateAndPersistProgress,
  loadUserDomainData,
} from '../services/summary.js';
import { computeConsistencyReport } from '../engine/scoring.js';
import { getStageForScore } from '../engine/gamification.js';

const router = Router();
router.use(requireAuth);

const putLogSchema = z.object({
  habitId: z.number().int().positive('Geçerli bir alışkanlık ID gerekli.'),
  date: z.string().refine(isValidDateStr, 'Geçerli bir tarih girin (YYYY-AA-GG).'),
  value: z.number().min(0, 'Değer negatif olamaz.').max(1000000),
  note: z.string().max(500).optional(),
});

const incrementLogSchema = z.object({
  habitId: z.number().int().positive('Geçerli bir alışkanlık ID gerekli.'),
  date: z.string().refine(isValidDateStr, 'Geçerli bir tarih girin (YYYY-AA-GG).'),
  delta: z.number().min(-100000).max(100000),
});

function snapshotScoreAndStage(userId: number, weekStartDay: number, dateStr: string) {
  const { habits, logs, pauses } = loadUserDomainData(userId);
  const active = habits.filter((h) => !h.archived);
  const report = computeConsistencyReport(active, logs, pauses, dateStr, weekStartDay);
  const stage = getStageForScore(report.overallScore);
  return { score: report.overallScore, stageCode: stage.code };
}

router.put(
  '/',
  asyncHandler((req, res) => {
    const body = putLogSchema.parse(req.body);
    const db = getDb();
    const userId = req.user!.id;

    const habit = db
      .prepare('SELECT id FROM habits WHERE id = ? AND user_id = ?')
      .get(body.habitId, userId) as { id: number } | undefined;
    if (!habit) {
      throw new HttpError(404, 'Alışkanlık bulunamadı.');
    }

    const userCtx = {
      id: userId,
      weekStartDay: req.user!.weekStartDay,
      timezone: req.user!.timezone,
    };

    const before = snapshotScoreAndStage(userId, userCtx.weekStartDay, body.date);

    db.prepare(
      `INSERT INTO habit_logs (habit_id, user_id, log_date, value, note, updated_at)
       VALUES (?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(habit_id, log_date) DO UPDATE SET
         value = excluded.value,
         note = COALESCE(?, habit_logs.note),
         updated_at = datetime('now')`
    ).run(body.habitId, userId, body.date, body.value, body.note ?? '', body.note ?? null);

    const logRow = db
      .prepare('SELECT * FROM habit_logs WHERE habit_id = ? AND user_id = ? AND log_date = ?')
      .get(body.habitId, userId, body.date) as Record<string, unknown>;

    const progress = evaluateAndPersistProgress(userCtx, body.habitId, body.date, before.score, before.stageCode);
    const todaySummary = buildTodaySummary(userCtx, body.date);

    res.json({
      log: normalizeLogRow(logRow),
      todaySummary,
      newlyUnlockedBadges: progress.newlyUnlockedBadges,
      stageChanged: progress.stageChanged,
      newStage: progress.newStage,
    });
  })
);

router.post(
  '/increment',
  asyncHandler((req, res) => {
    const body = incrementLogSchema.parse(req.body);
    const db = getDb();
    const userId = req.user!.id;

    const habit = db
      .prepare('SELECT id FROM habits WHERE id = ? AND user_id = ?')
      .get(body.habitId, userId) as { id: number } | undefined;
    if (!habit) {
      throw new HttpError(404, 'Alışkanlık bulunamadı.');
    }

    const userCtx = {
      id: userId,
      weekStartDay: req.user!.weekStartDay,
      timezone: req.user!.timezone,
    };

    const before = snapshotScoreAndStage(userId, userCtx.weekStartDay, body.date);

    const existing = db
      .prepare('SELECT value, note FROM habit_logs WHERE habit_id = ? AND user_id = ? AND log_date = ?')
      .get(body.habitId, userId, body.date) as { value: number; note: string } | undefined;

    const currentValue = existing ? Number(existing.value) : 0;
    const nextValue = Math.max(0, Number((currentValue + body.delta).toFixed(4)));

    db.prepare(
      `INSERT INTO habit_logs (habit_id, user_id, log_date, value, note, updated_at)
       VALUES (?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(habit_id, log_date) DO UPDATE SET
         value = excluded.value,
         updated_at = datetime('now')`
    ).run(body.habitId, userId, body.date, nextValue, existing?.note ?? '');

    const logRow = db
      .prepare('SELECT * FROM habit_logs WHERE habit_id = ? AND user_id = ? AND log_date = ?')
      .get(body.habitId, userId, body.date) as Record<string, unknown>;

    const progress = evaluateAndPersistProgress(userCtx, body.habitId, body.date, before.score, before.stageCode);
    const todaySummary = buildTodaySummary(userCtx, body.date);

    res.json({
      log: normalizeLogRow(logRow),
      todaySummary,
      newlyUnlockedBadges: progress.newlyUnlockedBadges,
      stageChanged: progress.stageChanged,
      newStage: progress.newStage,
    });
  })
);

export default router;
