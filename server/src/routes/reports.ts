import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../middleware/error.js';
import { getTodayInTimezone, isValidDateStr } from '../utils/dates.js';
import { buildReportsPayload } from '../services/summary.js';

const router = Router();
router.use(requireAuth);

const VALID_RANGES = new Set(['7d', '30d', '90d', 'year']);

router.get(
  '/',
  asyncHandler((req, res) => {
    const rawRange = typeof req.query.range === 'string' ? req.query.range : '30d';
    const range = (VALID_RANGES.has(rawRange) ? rawRange : '30d') as '7d' | '30d' | '90d' | 'year';

    let asOfDate: string;
    if (typeof req.query.date === 'string' && req.query.date.length > 0) {
      if (!isValidDateStr(req.query.date)) {
        throw new HttpError(400, 'Geçerli bir tarih girin (YYYY-AA-GG).');
      }
      asOfDate = req.query.date;
    } else {
      asOfDate = getTodayInTimezone(req.user!.timezone);
    }

    const report = buildReportsPayload(
      {
        id: req.user!.id,
        weekStartDay: req.user!.weekStartDay,
        timezone: req.user!.timezone,
      },
      range,
      asOfDate
    );

    res.json(report);
  })
);

export default router;
