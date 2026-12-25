import { Router } from 'express';
import { z } from 'zod';
import { getDb, withTransaction } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../middleware/error.js';
import { csvEscape, getTodayInTimezone } from '../utils/dates.js';

const router = Router();
router.use(requireAuth);

router.get(
  '/export.json',
  asyncHandler((req, res) => {
    const db = getDb();
    const userId = req.user!.id;

    const habits = db
      .prepare('SELECT * FROM habits WHERE user_id = ? ORDER BY sort_order ASC, id ASC')
      .all(userId);
    const habitLogs = db
      .prepare('SELECT * FROM habit_logs WHERE user_id = ? ORDER BY log_date ASC, id ASC')
      .all(userId);
    const pauses = db
      .prepare('SELECT * FROM pauses WHERE user_id = ? ORDER BY start_date ASC, id ASC')
      .all(userId);
    const challenges = db
      .prepare('SELECT * FROM challenges WHERE user_id = ? ORDER BY id ASC')
      .all(userId);
    const challengeLogs = db
      .prepare('SELECT * FROM challenge_logs WHERE user_id = ? ORDER BY log_date ASC, id ASC')
      .all(userId);
    const goals = db
      .prepare('SELECT * FROM goals WHERE user_id = ? ORDER BY id ASC')
      .all(userId);
    const goalSteps = db
      .prepare(
        `SELECT gs.* FROM goal_steps gs
         INNER JOIN goals g ON g.id = gs.goal_id
         WHERE g.user_id = ?
         ORDER BY gs.goal_id ASC, gs.sort_order ASC, gs.id ASC`
      )
      .all(userId);
    const unlockedBadges = db
      .prepare('SELECT badge_code, unlocked_at FROM unlocked_badges WHERE user_id = ? ORDER BY unlocked_at ASC')
      .all(userId);

    const payload = {
      app: 'koftoro',
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      user: req.user,
      data: {
        habits,
        habitLogs,
        pauses,
        challenges,
        challengeLogs,
        goals,
        goalSteps,
        unlockedBadges,
      },
    };

    const stamp = getTodayInTimezone(req.user!.timezone);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="koftoro-yedek-${stamp}.json"`);
    res.send(JSON.stringify(payload, null, 2));
  })
);

router.get(
  '/export.csv',
  asyncHandler((req, res) => {
    const db = getDb();
    const userId = req.user!.id;

    const rows = db
      .prepare(
        `SELECT
           hl.log_date,
           h.name AS habit_name,
           h.kind AS habit_kind,
           h.tracking_type,
           hl.value,
           h.target_value,
           h.unit,
           h.priority,
           hl.note,
           hl.updated_at
         FROM habit_logs hl
         INNER JOIN habits h ON h.id = hl.habit_id
         WHERE hl.user_id = ?
         ORDER BY hl.log_date DESC, h.sort_order ASC, h.id ASC`
      )
      .all(userId) as Array<Record<string, unknown>>;

    const headers = [
      'tarih',
      'aliskanlik',
      'tur',
      'takip_tipi',
      'deger',
      'hedef',
      'birim',
      'oncelik',
      'not',
      'guncellenme',
    ];

    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push(
        [
          csvEscape(r.log_date),
          csvEscape(r.habit_name),
          csvEscape(r.habit_kind),
          csvEscape(r.tracking_type),
          csvEscape(r.value),
          csvEscape(r.target_value),
          csvEscape(r.unit),
          csvEscape(r.priority),
          csvEscape(r.note),
          csvEscape(r.updated_at),
        ].join(',')
      );
    }

    const stamp = getTodayInTimezone(req.user!.timezone);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="koftoro-kayitlar-${stamp}.csv"`);
    res.send('\uFEFF' + lines.join('\r\n'));
  })
);

const importBodySchema = z.object({
  mode: z.enum(['merge', 'replace']).optional(),
  data: z
    .object({
      habits: z.array(z.record(z.unknown())).optional(),
      habitLogs: z.array(z.record(z.unknown())).optional(),
      pauses: z.array(z.record(z.unknown())).optional(),
      challenges: z.array(z.record(z.unknown())).optional(),
      challengeLogs: z.array(z.record(z.unknown())).optional(),
      goals: z.array(z.record(z.unknown())).optional(),
      goalSteps: z.array(z.record(z.unknown())).optional(),
      unlockedBadges: z.array(z.record(z.unknown())).optional(),
    })
    .optional(),
  // Allow importing unwrapped backup payloads as well
  habits: z.array(z.record(z.unknown())).optional(),
  habitLogs: z.array(z.record(z.unknown())).optional(),
  pauses: z.array(z.record(z.unknown())).optional(),
  challenges: z.array(z.record(z.unknown())).optional(),
  challengeLogs: z.array(z.record(z.unknown())).optional(),
  goals: z.array(z.record(z.unknown())).optional(),
  goalSteps: z.array(z.record(z.unknown())).optional(),
  unlockedBadges: z.array(z.record(z.unknown())).optional(),
});

router.post(
  '/import',
  asyncHandler((req, res) => {
    const parsed = importBodySchema.parse(req.body);
    const mode = parsed.mode ?? 'replace';
    const src = parsed.data ?? {
      habits: parsed.habits,
      habitLogs: parsed.habitLogs,
      pauses: parsed.pauses,
      challenges: parsed.challenges,
      challengeLogs: parsed.challengeLogs,
      goals: parsed.goals,
      goalSteps: parsed.goalSteps,
      unlockedBadges: parsed.unlockedBadges,
    };

    if (!src.habits && !src.habitLogs && !src.pauses && !src.challenges && !src.goals) {
      throw new HttpError(400, 'İçe aktarılacak geçerli yedek verisi bulunamadı.');
    }

    const db = getDb();
    const userId = req.user!.id;
    const today = getTodayInTimezone(req.user!.timezone);

    const counts = withTransaction(db, () => {
      if (mode === 'replace') {
        db.prepare('DELETE FROM challenge_logs WHERE user_id = ?').run(userId);
        db.prepare('DELETE FROM challenges WHERE user_id = ?').run(userId);
        db.prepare('DELETE FROM goal_steps WHERE goal_id IN (SELECT id FROM goals WHERE user_id = ?)').run(userId);
        db.prepare('DELETE FROM goals WHERE user_id = ?').run(userId);
        db.prepare('DELETE FROM pauses WHERE user_id = ?').run(userId);
        db.prepare('DELETE FROM habit_logs WHERE user_id = ?').run(userId);
        db.prepare('DELETE FROM habits WHERE user_id = ?').run(userId);
        db.prepare('DELETE FROM unlocked_badges WHERE user_id = ?').run(userId);
      }

      const habitIdMap = new Map<number, number>();
      const challengeIdMap = new Map<number, number>();
      const goalIdMap = new Map<number, number>();

      let importedHabits = 0;
      const insertHabit = db.prepare(
        `INSERT INTO habits (
          user_id, name, subtitle, kind, tracking_type, target_value, unit, icon, color,
          schedule_type, schedule_config, scheduled_time, reminder_enabled, reminder_time,
          priority, unit_cost, baseline_per_period, currency, start_date, sort_order, archived
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );

      for (const h of src.habits ?? []) {
        const oldId = typeof h.id === 'number' ? h.id : null;
        const kind = h.kind === 'less' ? 'less' : 'more';
        const trackingRaw = String(h.tracking_type ?? h.trackingType ?? 'check');
        const trackingType = trackingRaw === 'steps' || trackingRaw === 'measured' ? trackingRaw : 'check';
        const prioRaw = String(h.priority ?? 'medium');
        const priority = ['low', 'medium', 'high', 'very_high'].includes(prioRaw) ? prioRaw : 'medium';
        const cfg = h.schedule_config ?? h.scheduleConfig ?? {};
        const cfgStr = typeof cfg === 'string' ? cfg : JSON.stringify(cfg);

        const result = insertHabit.run(
          userId,
          String(h.name ?? 'Alışkanlık'),
          String(h.subtitle ?? ''),
          kind,
          trackingType,
          Number(h.target_value ?? h.targetValue ?? 1),
          String(h.unit ?? ''),
          String(h.icon ?? 'sparkles'),
          String(h.color ?? '#14c38e'),
          String(h.schedule_type ?? h.scheduleType ?? 'daily'),
          cfgStr,
          (h.scheduled_time ?? h.scheduledTime ?? null) as string | null,
          h.reminder_enabled || h.reminderEnabled ? 1 : 0,
          (h.reminder_time ?? h.reminderTime ?? null) as string | null,
          priority,
          Number(h.unit_cost ?? h.unitCost ?? 0),
          Number(h.baseline_per_period ?? h.baselinePerPeriod ?? 0),
          String(h.currency ?? '₺'),
          String(h.start_date ?? h.startDate ?? today),
          Number(h.sort_order ?? h.sortOrder ?? importedHabits),
          h.archived ? 1 : 0
        );
        if (oldId !== null) habitIdMap.set(oldId, Number(result.lastInsertRowid));
        importedHabits += 1;
      }

      let importedLogs = 0;
      const insertLog = db.prepare(
        `INSERT INTO habit_logs (habit_id, user_id, log_date, value, note)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(habit_id, log_date) DO UPDATE SET
           value = excluded.value,
           note = excluded.note,
           updated_at = datetime('now')`
      );
      for (const l of src.habitLogs ?? []) {
        const oldHabitId = Number(l.habit_id ?? l.habitId);
        const newHabitId = habitIdMap.get(oldHabitId);
        if (!newHabitId) continue;
        insertLog.run(newHabitId, userId, String(l.log_date ?? l.date), Number(l.value ?? 0), String(l.note ?? ''));
        importedLogs += 1;
      }

      let importedPauses = 0;
      const insertPause = db.prepare(
        'INSERT INTO pauses (user_id, habit_id, start_date, end_date, reason) VALUES (?, ?, ?, ?, ?)'
      );
      for (const p of src.pauses ?? []) {
        const rawHabitId = p.habit_id ?? p.habitId;
        const mappedHabitId = rawHabitId === null || rawHabitId === undefined ? null : (habitIdMap.get(Number(rawHabitId)) ?? null);
        insertPause.run(
          userId,
          mappedHabitId,
          String(p.start_date ?? p.startDate),
          String(p.end_date ?? p.endDate),
          String(p.reason ?? '')
        );
        importedPauses += 1;
      }

      let importedChallenges = 0;
      const insertChallenge = db.prepare(
        `INSERT INTO challenges (user_id, title, description, icon, color, habit_id, start_date, duration_days, target_days, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const c of src.challenges ?? []) {
        const oldId = typeof c.id === 'number' ? c.id : null;
        const rawHabitId = c.habit_id ?? c.habitId;
        const mappedHabitId = rawHabitId === null || rawHabitId === undefined ? null : (habitIdMap.get(Number(rawHabitId)) ?? null);
        const statusRaw = String(c.status ?? 'active');
        const status = statusRaw === 'completed' || statusRaw === 'abandoned' ? statusRaw : 'active';
        const result = insertChallenge.run(
          userId,
          String(c.title ?? 'Meydan Okuma'),
          String(c.description ?? ''),
          String(c.icon ?? 'trophy'),
          String(c.color ?? '#14c38e'),
          mappedHabitId,
          String(c.start_date ?? c.startDate ?? today),
          Number(c.duration_days ?? c.durationDays ?? 21),
          Number(c.target_days ?? c.targetDays ?? 21),
          status
        );
        if (oldId !== null) challengeIdMap.set(oldId, Number(result.lastInsertRowid));
        importedChallenges += 1;
      }

      const insertChallengeLog = db.prepare(
        `INSERT INTO challenge_logs (challenge_id, user_id, log_date, completed)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(challenge_id, log_date) DO UPDATE SET completed = excluded.completed`
      );
      for (const cl of src.challengeLogs ?? []) {
        const newChallengeId = challengeIdMap.get(Number(cl.challenge_id ?? cl.challengeId));
        if (!newChallengeId) continue;
        insertChallengeLog.run(newChallengeId, userId, String(cl.log_date ?? cl.date), cl.completed ? 1 : 0);
      }

      let importedGoals = 0;
      const insertGoal = db.prepare(
        `INSERT INTO goals (user_id, title, description, icon, color, habit_id, target_date, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const g of src.goals ?? []) {
        const oldId = typeof g.id === 'number' ? g.id : null;
        const rawHabitId = g.habit_id ?? g.habitId;
        const mappedHabitId = rawHabitId === null || rawHabitId === undefined ? null : (habitIdMap.get(Number(rawHabitId)) ?? null);
        const statusRaw = String(g.status ?? 'active');
        const status = statusRaw === 'completed' || statusRaw === 'archived' ? statusRaw : 'active';
        const result = insertGoal.run(
          userId,
          String(g.title ?? 'Hedef'),
          String(g.description ?? ''),
          String(g.icon ?? 'target'),
          String(g.color ?? '#3b82f6'),
          mappedHabitId,
          (g.target_date ?? g.targetDate ?? null) as string | null,
          status
        );
        if (oldId !== null) goalIdMap.set(oldId, Number(result.lastInsertRowid));
        importedGoals += 1;
      }

      const insertGoalStep = db.prepare(
        'INSERT INTO goal_steps (goal_id, title, sort_order, completed, completed_at) VALUES (?, ?, ?, ?, ?)'
      );
      for (const gs of src.goalSteps ?? []) {
        const newGoalId = goalIdMap.get(Number(gs.goal_id ?? gs.goalId));
        if (!newGoalId) continue;
        insertGoalStep.run(
          newGoalId,
          String(gs.title ?? 'Adım'),
          Number(gs.sort_order ?? gs.sortOrder ?? 0),
          gs.completed ? 1 : 0,
          (gs.completed_at ?? gs.completedAt ?? null) as string | null
        );
      }

      const insertBadge = db.prepare(
        'INSERT OR IGNORE INTO unlocked_badges (user_id, badge_code, unlocked_at) VALUES (?, ?, ?)'
      );
      for (const b of src.unlockedBadges ?? []) {
        const code = String(b.badge_code ?? b.code ?? '');
        if (!code) continue;
        insertBadge.run(userId, code, String(b.unlocked_at ?? new Date().toISOString()));
      }

      if (importedHabits > 0) {
        db.prepare('UPDATE users SET onboarding_completed = 1 WHERE id = ?').run(userId);
      }

      return {
        habits: importedHabits,
        habitLogs: importedLogs,
        pauses: importedPauses,
        challenges: importedChallenges,
        goals: importedGoals,
      };
    });

    res.json({ ok: true, mode, imported: counts });
  })
);

export default router;
