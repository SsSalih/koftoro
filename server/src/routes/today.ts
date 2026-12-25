import { Router } from 'express';
import { asyncHandler, HttpError } from '../middleware/error.js';
import { requireAuth } from '../middleware/auth.js';
import { getTodayInTimezone, isValidDateStr } from '../utils/dates.js';
import { buildTodaySummary, syncDueNotificationsForToday } from '../services/summary.js';

const router = Router();
router.use(requireAuth);

router.get(
  '/',
  asyncHandler((req, res) => {
    const rawDate = req.query.date;
    let dateStr: string;
    if (typeof rawDate === 'string' && rawDate.length > 0) {
      if (!isValidDateStr(rawDate)) {
        throw new HttpError(400, 'Geçerli bir tarih girin (YYYY-AA-GG).');
      }
      dateStr = rawDate;
    } else {
      dateStr = getTodayInTimezone(req.user!.timezone);
    }

    const userCtx = {
      id: req.user!.id,
      weekStartDay: req.user!.weekStartDay,
      timezone: req.user!.timezone,
    };

    syncDueNotificationsForToday(userCtx);
    const summary = buildTodaySummary(userCtx, dateStr);
    res.json(summary);
  })
);

export default router;
