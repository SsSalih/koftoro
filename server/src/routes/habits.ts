import { Router } from 'express';
import { z } from 'zod';
import { getDb, withTransaction } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../middleware/error.js';
import { getTodayInTimezone, isValidDateStr, normalizeHabitRow, toPublicUser, TIME_REGEX, type RawHabitRow, type UserRow } from '../utils/dates.js';
import { enrichHabitsWithStats, loadUserDomainData } from '../services/summary.js';

const router = Router();
router.use(requireAuth);

const scheduleConfigSchema = z
  .object({
    days: z.array(z.number().int().min(0).max(6)).optional(),
    interval: z.number().int().min(1).max(365).optional(),
    count: z.number().int().min(1).max(31).optional(),
    nth: z.number().int().min(-1).max(5).optional(),
    weekday: z.number().int().min(0).max(6).optional(),
    month: z.number().int().min(1).max(12).optional(),
    day: z.number().int().min(1).max(31).optional(),
    period: z.enum(['daily', 'weekly', 'monthly']).optional(),
  })
  .optional();

const habitPayloadSchema = z.object({
  name: z.string().trim().min(1, 'Alışkanlık adı gerekli.').max(100),
  subtitle: z.string().trim().max(200).optional(),
  kind: z.enum(['more', 'less']),
  trackingType: z.enum(['check', 'steps', 'measured']).optional(),
  targetValue: z.number().min(0).max(1000000).optional(),
  unit: z.string().trim().max(30).optional(),
  icon: z.string().trim().max(40).optional(),
  color: z.string().trim().max(24).optional(),
  scheduleType: z
    .enum([
      'daily',
      'weekdays',
      'specific_days',
      'every_n_days',
      'times_per_week',
      'times_per_month',
      'nth_weekday_of_month',
      'yearly_date',
    ])
    .optional(),
  scheduleConfig: scheduleConfigSchema,
  scheduledTime: z.string().regex(TIME_REGEX, 'Saat SS:DD formatında olmalı.').nullable().optional(),
  reminderEnabled: z.boolean().optional(),
  reminderTime: z.string().regex(TIME_REGEX, 'Hatırlatıcı saati SS:DD formatında olmalı.').nullable().optional(),
  priority: z.enum(['low', 'medium', 'high', 'very_high']).optional(),
  unitCost: z.number().min(0).max(1000000).optional(),
  baselinePerPeriod: z.number().min(0).max(100000).optional(),
  currency: z.string().trim().max(8).optional(),
  startDate: z.string().refine(isValidDateStr, 'Geçerli bir başlangıç tarihi girin.').optional(),
  sortOrder: z.number().int().optional(),
  archived: z.boolean().optional(),
});

const updateHabitSchema = habitPayloadSchema.partial();

const onboardingSchema = z.object({
  habits: z.array(habitPayloadSchema).max(50),
});

function insertHabit(userId: number, input: z.infer<typeof habitPayloadSchema>, defaultDate: string, sortOrderOverride?: number): number {
  const db = getDb();
  const maxRow = db
    .prepare('SELECT COALESCE(MAX(sort_order), -1) as max_ord FROM habits WHERE user_id = ?')
    .get(userId) as { max_ord: number };

  const sortOrder = input.sortOrder ?? sortOrderOverride ?? Number(maxRow.max_ord) + 1;
  const scheduleType = input.scheduleType ?? 'daily';
  const scheduleConfigJson = JSON.stringify(input.scheduleConfig ?? (input.kind === 'less' ? { period: 'daily' } : {}));
  const defaultTarget = input.kind === 'less' ? 1 : 1;
  const targetValue = input.targetValue !== undefined ? input.targetValue : defaultTarget;

  const result = db
    .prepare(
      `INSERT INTO habits (
        user_id, name, subtitle, kind, tracking_type, target_value, unit, icon, color,
        schedule_type, schedule_config, scheduled_time, reminder_enabled, reminder_time,
        priority, unit_cost, baseline_per_period, currency, start_date, sort_order, archived
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      userId,
      input.name,
      input.subtitle ?? '',
      input.kind,
      input.trackingType ?? 'check',
      targetValue,
      input.unit ?? '',
      input.icon ?? 'sparkles',
      input.color ?? (input.kind === 'less' ? '#f97316' : '#14c38e'),
      scheduleType,
      scheduleConfigJson,
      input.scheduledTime ?? null,
      input.reminderEnabled ? 1 : 0,
      input.reminderTime ?? null,
      input.priority ?? 'medium',
      input.unitCost ?? 0,
      input.baselinePerPeriod ?? 0,
      input.currency ?? '₺',
      input.startDate ?? defaultDate,
      sortOrder,
      input.archived ? 1 : 0
    );

  return Number(result.lastInsertRowid);
}

router.get(
  '/',
  asyncHandler((req, res) => {
    const includeArchived = req.query.includeArchived === 'true';
    const dateParam = typeof req.query.date === 'string' && isValidDateStr(req.query.date)
      ? req.query.date
      : getTodayInTimezone(req.user!.timezone);

    const { habits, logs, pauses } = loadUserDomainData(req.user!.id);
    const filtered = includeArchived ? habits : habits.filter((h) => !h.archived);
    const enriched = enrichHabitsWithStats(filtered, logs, pauses, dateParam, req.user!.weekStartDay);

    res.json({ habits: enriched });
  })
);

router.post(
  '/',
  asyncHandler((req, res) => {
    const body = habitPayloadSchema.parse(req.body);
    const userId = req.user!.id;
    const today = getTodayInTimezone(req.user!.timezone);

    const habitId = insertHabit(userId, body, today);
    const { habits, logs, pauses } = loadUserDomainData(userId);
    const enriched = enrichHabitsWithStats(habits, logs, pauses, today, req.user!.weekStartDay);
    const habit = enriched.find((h) => h.id === habitId);

    res.status(201).json({ habit });
  })
);

router.post(
  '/onboarding',
  asyncHandler((req, res) => {
    const body = onboardingSchema.parse(req.body);
    const db = getDb();
    const userId = req.user!.id;
    const today = getTodayInTimezone(req.user!.timezone);

    const createdIds = withTransaction(db, () => {
      const ids: number[] = [];
      body.habits.forEach((h, idx) => {
        ids.push(insertHabit(userId, h, today, idx));
      });
      db.prepare('UPDATE users SET onboarding_completed = 1 WHERE id = ?').run(userId);
      return ids;
    });

    const userRow = db
      .prepare('SELECT id, email, username, display_name, password_hash, week_start_day, timezone, onboarding_completed, created_at FROM users WHERE id = ?')
      .get(userId) as unknown as UserRow;
    const user = toPublicUser(userRow);

    const { habits, logs, pauses } = loadUserDomainData(userId);
    const enriched = enrichHabitsWithStats(
      habits.filter((h) => createdIds.includes(h.id)),
      logs,
      pauses,
      today,
      user.weekStartDay
    );

    res.status(201).json({ habits: enriched, user });
  })
);

router.patch(
  '/:id',
  asyncHandler((req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Geçersiz alışkanlık ID.');
    }
    const body = updateHabitSchema.parse(req.body);
    const db = getDb();
    const userId = req.user!.id;

    const existing = db
      .prepare('SELECT * FROM habits WHERE id = ? AND user_id = ?')
      .get(id, userId) as RawHabitRow | undefined;
    if (!existing) {
      throw new HttpError(404, 'Alışkanlık bulunamadı.');
    }

    const updates: string[] = [];
    const params: Array<string | number | null> = [];

    const setField = (col: string, val: string | number | null) => {
      updates.push(`${col} = ?`);
      params.push(val);
    };

    if (body.name !== undefined) setField('name', body.name);
    if (body.subtitle !== undefined) setField('subtitle', body.subtitle);
    if (body.kind !== undefined) setField('kind', body.kind);
    if (body.trackingType !== undefined) setField('tracking_type', body.trackingType);
    if (body.targetValue !== undefined) setField('target_value', body.targetValue);
    if (body.unit !== undefined) setField('unit', body.unit);
    if (body.icon !== undefined) setField('icon', body.icon);
    if (body.color !== undefined) setField('color', body.color);
    if (body.scheduleType !== undefined) setField('schedule_type', body.scheduleType);
    if (body.scheduleConfig !== undefined) setField('schedule_config', JSON.stringify(body.scheduleConfig));
    if (body.scheduledTime !== undefined) setField('scheduled_time', body.scheduledTime);
    if (body.reminderEnabled !== undefined) setField('reminder_enabled', body.reminderEnabled ? 1 : 0);
    if (body.reminderTime !== undefined) setField('reminder_time', body.reminderTime);
    if (body.priority !== undefined) setField('priority', body.priority);
    if (body.unitCost !== undefined) setField('unit_cost', body.unitCost);
    if (body.baselinePerPeriod !== undefined) setField('baseline_per_period', body.baselinePerPeriod);
    if (body.currency !== undefined) setField('currency', body.currency);
    if (body.startDate !== undefined) setField('start_date', body.startDate);
    if (body.sortOrder !== undefined) setField('sort_order', body.sortOrder);
    if (body.archived !== undefined) setField('archived', body.archived ? 1 : 0);

    if (updates.length > 0) {
      updates.push("updated_at = datetime('now')");
      params.push(id, userId);
      db.prepare(`UPDATE habits SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`).run(...params);
    }

    const today = getTodayInTimezone(req.user!.timezone);
    const { habits, logs, pauses } = loadUserDomainData(userId);
    const enriched = enrichHabitsWithStats(habits, logs, pauses, today, req.user!.weekStartDay);
    const habit = enriched.find((h) => h.id === id);

    res.json({ habit });
  })
);

router.delete(
  '/:id',
  asyncHandler((req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Geçersiz alışkanlık ID.');
    }
    const db = getDb();
    const userId = req.user!.id;
    const archiveOnly = req.query.archive === 'true';

    if (archiveOnly) {
      const result = db
        .prepare("UPDATE habits SET archived = 1, updated_at = datetime('now') WHERE id = ? AND user_id = ?")
        .run(id, userId);
      if (result.changes === 0) throw new HttpError(404, 'Alışkanlık bulunamadı.');
      const row = db
        .prepare('SELECT * FROM habits WHERE id = ? AND user_id = ?')
        .get(id, userId) as unknown as RawHabitRow;
      res.json({ ok: true, archived: true, habit: normalizeHabitRow(row) });
      return;
    }

    const result = db.prepare('DELETE FROM habits WHERE id = ? AND user_id = ?').run(id, userId);
    if (result.changes === 0) throw new HttpError(404, 'Alışkanlık bulunamadı.');
    res.json({ ok: true, id, deleted: true });
  })
);

export default router;
