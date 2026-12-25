import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../middleware/error.js';
import { getTodayInTimezone, isValidDateStr } from '../utils/dates.js';
import { buildCoachPayload } from '../services/summary.js';

const router = Router();
router.use(requireAuth);

router.get(
  '/',
  asyncHandler((req, res) => {
    let asOfDate: string;
    if (typeof req.query.date === 'string' && req.query.date.length > 0) {
      if (!isValidDateStr(req.query.date)) {
        throw new HttpError(400, 'Geçerli bir tarih girin (YYYY-AA-GG).');
      }
      asOfDate = req.query.date;
    } else {
      asOfDate = getTodayInTimezone(req.user!.timezone);
    }

    const coach = buildCoachPayload(
      {
        id: req.user!.id,
        weekStartDay: req.user!.weekStartDay,
        timezone: req.user!.timezone,
      },
      asOfDate
    );

    res.json(coach);
  })
);

export default router;
