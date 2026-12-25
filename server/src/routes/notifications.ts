import { Router } from 'express';
import { getDb } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../middleware/error.js';
import { getTodayInTimezone, isValidDateStr } from '../utils/dates.js';
import {
  buildNotificationSchedule,
  syncDueNotificationsForToday,
} from '../services/summary.js';

const router = Router();
router.use(requireAuth);

function formatNotificationRow(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    userId: Number(row.user_id),
    type: String(row.type),
    title: String(row.title),
    body: row.body ? String(row.body) : '',
    habitId: row.habit_id === null || row.habit_id === undefined ? null : Number(row.habit_id),
    refKey: row.ref_key ? String(row.ref_key) : null,
    isRead: Boolean(row.is_read),
    createdAt: String(row.created_at),
  };
}

router.get(
  '/schedule',
  asyncHandler((req, res) => {
    const daysRaw = req.query.days ? Number(req.query.days) : 7;
    const days = Number.isFinite(daysRaw) ? Math.min(30, Math.max(1, Math.floor(daysRaw))) : 7;

    let startDate: string;
    if (typeof req.query.date === 'string' && req.query.date.length > 0) {
      if (!isValidDateStr(req.query.date)) {
        throw new HttpError(400, 'Geçerli bir tarih girin (YYYY-AA-GG).');
      }
      startDate = req.query.date;
    } else {
      startDate = getTodayInTimezone(req.user!.timezone);
    }

    const reminders = buildNotificationSchedule(
      {
        id: req.user!.id,
        weekStartDay: req.user!.weekStartDay,
        timezone: req.user!.timezone,
      },
      startDate,
      days
    );

    res.json({ reminders });
  })
);

router.get(
  '/',
  asyncHandler((req, res) => {
    const userCtx = {
      id: req.user!.id,
      weekStartDay: req.user!.weekStartDay,
      timezone: req.user!.timezone,
    };
    syncDueNotificationsForToday(userCtx);

    const db = getDb();
    const rows = db
      .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 100')
      .all(req.user!.id) as Record<string, unknown>[];

    const unreadRow = db
      .prepare('SELECT COUNT(*) as cnt FROM notifications WHERE user_id = ? AND is_read = 0')
      .get(req.user!.id) as { cnt: number };

    res.json({
      notifications: rows.map(formatNotificationRow),
      unreadCount: Number(unreadRow?.cnt ?? 0),
    });
  })
);

router.post(
  '/read-all',
  asyncHandler((req, res) => {
    const db = getDb();
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0').run(req.user!.id);
    res.json({ ok: true, unreadCount: 0 });
  })
);

router.post(
  '/:id/read',
  asyncHandler((req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Geçersiz bildirim ID.');
    }
    const db = getDb();
    const result = db
      .prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?')
      .run(id, req.user!.id);

    if (result.changes === 0) {
      throw new HttpError(404, 'Bildirim bulunamadı.');
    }

    const unreadRow = db
      .prepare('SELECT COUNT(*) as cnt FROM notifications WHERE user_id = ? AND is_read = 0')
      .get(req.user!.id) as { cnt: number };

    res.json({ ok: true, id, unreadCount: Number(unreadRow?.cnt ?? 0) });
  })
);

router.delete(
  '/:id',
  asyncHandler((req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Geçersiz bildirim ID.');
    }
    const db = getDb();
    const result = db
      .prepare('DELETE FROM notifications WHERE id = ? AND user_id = ?')
      .run(id, req.user!.id);

    if (result.changes === 0) {
      throw new HttpError(404, 'Bildirim bulunamadı.');
    }

    const unreadRow = db
      .prepare('SELECT COUNT(*) as cnt FROM notifications WHERE user_id = ? AND is_read = 0')
      .get(req.user!.id) as { cnt: number };

    res.json({ ok: true, id, unreadCount: Number(unreadRow?.cnt ?? 0) });
  })
);

export default router;
