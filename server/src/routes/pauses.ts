import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../middleware/error.js';
import { isValidDateStr, normalizePauseRow } from '../utils/dates.js';

const router = Router();
router.use(requireAuth);

const createPauseSchema = z.object({
  habitId: z.number().int().positive().nullable().optional(),
  startDate: z.string().refine(isValidDateStr, 'Geçerli bir başlangıç tarihi girin (YYYY-AA-GG).'),
  endDate: z.string().refine(isValidDateStr, 'Geçerli bir bitiş tarihi girin (YYYY-AA-GG).'),
  reason: z.string().trim().max(200).optional(),
});

router.get(
  '/',
  asyncHandler((req, res) => {
    const db = getDb();
    const rows = db
      .prepare('SELECT * FROM pauses WHERE user_id = ? ORDER BY start_date DESC, id DESC')
      .all(req.user!.id) as Record<string, unknown>[];

    const pauses = rows.map(normalizePauseRow);
    res.json({ pauses });
  })
);

router.post(
  '/',
  asyncHandler((req, res) => {
    const body = createPauseSchema.parse(req.body);
    if (body.endDate < body.startDate) {
      throw new HttpError(400, 'Bitiş tarihi başlangıç tarihinden önce olamaz.');
    }

    const db = getDb();
    const userId = req.user!.id;
    let habitId: number | null = null;
    if (body.habitId !== undefined && body.habitId !== null) {
      const habit = db
        .prepare('SELECT id FROM habits WHERE id = ? AND user_id = ?')
        .get(body.habitId, userId) as { id: number } | undefined;
      if (!habit) {
        throw new HttpError(404, 'Alışkanlık bulunamadı.');
      }
      habitId = habit.id;
    }

    const result = db
      .prepare('INSERT INTO pauses (user_id, habit_id, start_date, end_date, reason) VALUES (?, ?, ?, ?, ?)')
      .run(userId, habitId, body.startDate, body.endDate, body.reason ?? '');

    const row = db
      .prepare('SELECT * FROM pauses WHERE id = ? AND user_id = ?')
      .get(Number(result.lastInsertRowid), userId) as Record<string, unknown>;

    res.status(201).json({ pause: normalizePauseRow(row) });
  })
);

router.delete(
  '/:id',
  asyncHandler((req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Geçersiz mola ID.');
    }
    const db = getDb();
    const result = db
      .prepare('DELETE FROM pauses WHERE id = ? AND user_id = ?')
      .run(id, req.user!.id);

    if (result.changes === 0) {
      throw new HttpError(404, 'Mola bulunamadı.');
    }
    res.json({ ok: true, id });
  })
);

export default router;
