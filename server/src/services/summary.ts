import { getDb } from '../db/database.js';
import type {
  HabitRecord,
  HabitLogRecord,
  PauseRecord,
  ChallengeRecord,
  GoalRecord,
  LimitPeriod,
  StageInfo,
  HabitScoreSummary,
  UpcomingReminder,
} from '../engine/types.js';
import {
  isDatePaused,
  isHabitDueOn,
  getPeriodRange,
  parseScheduleConfig,
  getNextDueDates,
  addDays,
} from '../engine/scheduler.js';
import { computeConsistencyReport, computeSavings } from '../engine/scoring.js';
import { getStageForScore, evaluateBadges, computePersonalRecords } from '../engine/gamification.js';
import { generateCoachInsights } from '../engine/coach.js';
import {
  normalizeHabitRow,
  normalizeLogRow,
  normalizePauseRow,
  normalizeChallengeRow,
  normalizeGoalRow,
  getTodayInTimezone,
  getNowTimeInTimezone,
  buildIsoInTimezone,
  TIME_REGEX,
  type RawHabitRow,
} from '../utils/dates.js';

export interface UserContext {
  id: number;
  weekStartDay: number;
  timezone: string;
}

export function loadUserDomainData(userId: number) {
  const db = getDb();
  const habitRows = db
    .prepare('SELECT * FROM habits WHERE user_id = ? ORDER BY sort_order ASC, id ASC')
    .all(userId) as unknown as RawHabitRow[];
  const logRows = db
    .prepare('SELECT * FROM habit_logs WHERE user_id = ? ORDER BY log_date ASC, id ASC')
    .all(userId) as Record<string, unknown>[];
  const pauseRows = db
    .prepare('SELECT * FROM pauses WHERE user_id = ? ORDER BY start_date DESC, id DESC')
    .all(userId) as Record<string, unknown>[];
  const challengeRows = db
    .prepare('SELECT * FROM challenges WHERE user_id = ? ORDER BY created_at DESC, id DESC')
    .all(userId) as Record<string, unknown>[];
  const goalRows = db
    .prepare('SELECT * FROM goals WHERE user_id = ? ORDER BY created_at DESC, id DESC')
    .all(userId) as Record<string, unknown>[];
  const badgeRows = db
    .prepare('SELECT badge_code, unlocked_at FROM unlocked_badges WHERE user_id = ?')
    .all(userId) as Array<{ badge_code: string; unlocked_at: string }>;

  const habits = habitRows.map(normalizeHabitRow);
  const logs = logRows.map(normalizeLogRow);
  const pauses = pauseRows.map(normalizePauseRow);
  const challenges = challengeRows.map(normalizeChallengeRow);
  const goals = goalRows.map(normalizeGoalRow);
  const unlockedCodes = badgeRows.map((b) => b.badge_code);

  return { habits, logs, pauses, challenges, goals, unlockedCodes, badgeRows };
}

export function getHabitPeriodUsage(
  habit: HabitRecord,
  logs: HabitLogRecord[],
  dateStr: string,
  weekStartDay: number
): { period: LimitPeriod; start: string; end: string; used: number; limit: number; status: 'ok' | 'slight_over' | 'over' } {
  const cfg = parseScheduleConfig(habit.schedule_config);
  const period: LimitPeriod = cfg.period ?? 'daily';
  const range = getPeriodRange(dateStr, period, weekStartDay);
  const used = logs
    .filter((l) => l.habit_id === habit.id && l.log_date >= range.start && l.log_date <= range.end)
    .reduce((sum, l) => sum + Number(l.value || 0), 0);
  const limit = Math.max(0, Number(habit.target_value ?? 0));

  let status: 'ok' | 'slight_over' | 'over' = 'ok';
  if (used > limit) {
    const slightCap = limit === 0 ? 1 : limit + Math.max(1, Math.ceil(limit * 0.25));
    status = used <= slightCap ? 'slight_over' : 'over';
  }
  return { period, start: range.start, end: range.end, used, limit, status };
}

export function getUnreadNotificationsCount(userId: number): number {
  const db = getDb();
  const row = db
    .prepare('SELECT COUNT(*) as cnt FROM notifications WHERE user_id = ? AND is_read = 0')
    .get(userId) as { cnt: number };
  return Number(row?.cnt ?? 0);
}

export function enrichHabitsWithStats(
  habits: Array<HabitRecord & { scheduleConfig: ReturnType<typeof parseScheduleConfig> }>,
  logs: HabitLogRecord[],
  pauses: PauseRecord[],
  asOfDate: string,
  weekStartDay: number
) {
  const activeHabits = habits.filter((h) => !h.archived);
  const scoreReport = computeConsistencyReport(activeHabits, logs, pauses, asOfDate, weekStartDay);
  const scoreMap = new Map<number, HabitScoreSummary>();
  for (const s of scoreReport.perHabitScores) {
    scoreMap.set(s.habitId, s);
  }

  return habits.map((h) => {
    const scoreInfo = scoreMap.get(h.id);
    const todayLog = logs.find((l) => l.habit_id === h.id && l.log_date === asOfDate);
    const periodUsage =
      h.kind === 'less'
        ? getHabitPeriodUsage(h, logs, asOfDate, weekStartDay)
        : null;
    const isDueToday = !h.archived && isHabitDueOn(h, asOfDate, weekStartDay);
    const isPausedToday = isDatePaused(asOfDate, h.id, pauses);
    const nextDueDates = h.archived ? [] : getNextDueDates(h, asOfDate, 3, weekStartDay);

    return {
      ...h,
      score: scoreInfo?.score ?? 0,
      weeklyDelta: scoreInfo?.weeklyDelta ?? 0,
      completionRate: scoreInfo?.completionRate ?? 0,
      todayValue: todayLog ? Number(todayLog.value) : 0,
      periodUsage,
      isDueToday,
      isPausedToday,
      nextDueDates,
    };
  });
}

export function buildTodaySummary(user: UserContext, dateStr: string) {
  const { habits, logs, pauses } = loadUserDomainData(user.id);
  const activeHabits = habits.filter((h) => !h.archived);

  const scoreReport = computeConsistencyReport(activeHabits, logs, pauses, dateStr, user.weekStartDay);
  const stage = getStageForScore(scoreReport.overallScore);
  const savings = computeSavings(activeHabits, logs, pauses, dateStr, user.weekStartDay);

  const scoreMap = new Map<number, HabitScoreSummary>();
  for (const s of scoreReport.perHabitScores) {
    scoreMap.set(s.habitId, s);
  }

  const activePauses = pauses.filter((p) => p.start_date <= dateStr && p.end_date >= dateStr);
  const isPaused = activePauses.some((p) => p.habit_id === null);

  const logByHabit = new Map<number, HabitLogRecord>();
  for (const l of logs) {
    if (l.log_date === dateStr) {
      logByHabit.set(l.habit_id, l);
    }
  }

  const roadHabits = activeHabits
    .filter((h) => h.kind === 'more' && isHabitDueOn(h, dateStr, user.weekStartDay))
    .map((h) => {
      const log = logByHabit.get(h.id);
      const todayValue = log ? Number(log.value) : 0;
      const target = Math.max(1, Number(h.target_value || 1));
      const ratio = Math.min(1, Math.max(0, todayValue / target));
      const scoreInfo = scoreMap.get(h.id);
      return {
        ...h,
        todayValue,
        note: log?.note ?? '',
        progressRatio: ratio,
        completed: todayValue >= target,
        partial: todayValue > 0 && todayValue < target,
        isPaused: isDatePaused(dateStr, h.id, pauses),
        score: scoreInfo?.score ?? 0,
        weeklyDelta: scoreInfo?.weeklyDelta ?? 0,
      };
    })
    .sort((a, b) => {
      const ta = a.scheduled_time ?? '99:99';
      const tb = b.scheduled_time ?? '99:99';
      if (ta !== tb) return ta.localeCompare(tb);
      if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
      return a.id - b.id;
    });

  const limitHabits = activeHabits
    .filter((h) => h.kind === 'less' && h.start_date <= dateStr)
    .map((h) => {
      const log = logByHabit.get(h.id);
      const todayValue = log ? Number(log.value) : 0;
      const periodUsage = getHabitPeriodUsage(h, logs, dateStr, user.weekStartDay);
      const scoreInfo = scoreMap.get(h.id);
      const savingInfo = savings.byHabit.find((b) => b.habitId === h.id) ?? null;
      return {
        ...h,
        todayValue,
        note: log?.note ?? '',
        periodUsage,
        isPaused: isDatePaused(dateStr, h.id, pauses),
        score: scoreInfo?.score ?? 0,
        weeklyDelta: scoreInfo?.weeklyDelta ?? 0,
        savings: savingInfo,
      };
    })
    .sort((a, b) => {
      if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
      return a.id - b.id;
    });

  const unreadNotifications = getUnreadNotificationsCount(user.id);

  return {
    date: dateStr,
    overallScore: scoreReport.overallScore,
    weeklyDelta: scoreReport.weeklyDelta,
    stage,
    isPaused,
    activePauses,
    weekStrip: scoreReport.weekStrip,
    roadHabits,
    limitHabits,
    totalSavings: savings,
    unreadNotifications,
  };
}

export function evaluateAndPersistProgress(
  user: UserContext,
  habitId: number,
  dateStr: string,
  previousScore: number | null,
  previousStageCode: string | null
) {
  const db = getDb();
  const { habits, logs, pauses, challenges, goals, unlockedCodes } = loadUserDomainData(user.id);
  const activeHabits = habits.filter((h) => !h.archived);
  const scoreReport = computeConsistencyReport(activeHabits, logs, pauses, dateStr, user.weekStartDay);
  const savings = computeSavings(activeHabits, logs, pauses, dateStr, user.weekStartDay);
  const stage = getStageForScore(scoreReport.overallScore);

  const badgeEval = evaluateBadges(
    habits,
    logs,
    pauses,
    challenges,
    goals,
    scoreReport,
    savings,
    unlockedCodes
  );

  const newlyUnlockedBadges = badgeEval.newlyUnlocked ?? [];
  const insertBadge = db.prepare(
    'INSERT OR IGNORE INTO unlocked_badges (user_id, badge_code) VALUES (?, ?)'
  );
  const insertNotif = db.prepare(
    `INSERT OR IGNORE INTO notifications (user_id, type, title, body, habit_id, ref_key)
     VALUES (?, ?, ?, ?, ?, ?)`
  );

  for (const badge of newlyUnlockedBadges) {
    insertBadge.run(user.id, badge.code);
    insertNotif.run(
      user.id,
      'badge',
      `Yeni Rozet: ${badge.name}`,
      badge.description,
      null,
      `badge:${badge.code}`
    );
  }

  let stageChanged = false;
  let newStage: StageInfo | null = null;
  if (previousStageCode && stage.code !== previousStageCode) {
    stageChanged = true;
    newStage = stage;
    const isUp = previousScore !== null && scoreReport.overallScore >= previousScore;
    if (isUp) {
      insertNotif.run(
        user.id,
        'stage',
        `Yeni Aşama: ${stage.name}!`,
        `Tutarlılık skorun ${scoreReport.overallScore} seviyesine ulaştı. ${stage.description}`,
        null,
        `stage:${stage.code}:${dateStr}`
      );
    }
  }

  // Create forgiving limit warning notification when a 'less' habit crosses over its limit
  const habit = activeHabits.find((h) => h.id === habitId);
  if (habit && habit.kind === 'less') {
    const usage = getHabitPeriodUsage(habit, logs, dateStr, user.weekStartDay);
    if (usage.status === 'slight_over') {
      insertNotif.run(
        user.id,
        'limit_warning',
        `${habit.name}: Sınırına hafifçe yaklaştın`,
        `Bu dönem ${usage.used}/${usage.limit} oldu. Sorun değil, yarın yeniden dengeye dönebilirsin.`,
        habit.id,
        `limit:slight:${habit.id}:${usage.start}`
      );
    } else if (usage.status === 'over') {
      insertNotif.run(
        user.id,
        'limit_warning',
        `${habit.name}: Dönem sınırı aşıldı`,
        `Bu dönem ${usage.used}/${usage.limit} kaydın var. Küçük bir nefes al, kendini yıpratma — sonraki adım önemli.`,
        habit.id,
        `limit:over:${habit.id}:${usage.start}`
      );
    }
  }

  return { newlyUnlockedBadges, stageChanged, newStage, scoreReport, stage, savings };
}

export function buildReportsPayload(user: UserContext, range: '7d' | '30d' | '90d' | 'year', asOfDate: string) {
  const { habits, logs, pauses, challenges, goals, unlockedCodes } = loadUserDomainData(user.id);
  const activeHabits = habits.filter((h) => !h.archived);

  const scoreReport = computeConsistencyReport(activeHabits, logs, pauses, asOfDate, user.weekStartDay);
  const stage = getStageForScore(scoreReport.overallScore);
  const savings = computeSavings(activeHabits, logs, pauses, asOfDate, user.weekStartDay);
  const badgeEval = evaluateBadges(
    habits,
    logs,
    pauses,
    challenges,
    goals,
    scoreReport,
    savings,
    unlockedCodes
  );
  const records = computePersonalRecords(habits, logs, scoreReport, savings);
  const coach = generateCoachInsights({
    habits: activeHabits,
    logs,
    pauses,
    challenges,
    goals,
    scoreReport,
    savings,
    stage,
    asOfDate,
    weekStartDay: user.weekStartDay,
  });

  const rangeDays = range === '7d' ? 7 : range === '30d' ? 30 : range === '90d' ? 90 : 365;
  const startDate = addDays(asOfDate, -(rangeDays - 1));

  // Build trendSeries from scoreReport.dailyScores (filtered to range, fallback to empty-safe dates)
  const scoreByDate = new Map<string, number>();
  for (const ds of scoreReport.dailyScores) {
    scoreByDate.set(ds.date, ds.score);
  }
  const trendSeries: Array<{ date: string; score: number }> = [];
  let lastKnown = scoreReport.dailyScores.length > 0 ? scoreReport.dailyScores[0].score : 0;
  for (let i = rangeDays - 1; i >= 0; i--) {
    const d = addDays(asOfDate, -i);
    if (scoreByDate.has(d)) {
      lastKnown = scoreByDate.get(d)!;
      trendSeries.push({ date: d, score: lastKnown });
    } else if (d >= (scoreReport.dailyScores[0]?.date ?? asOfDate)) {
      trendSeries.push({ date: d, score: lastKnown });
    } else {
      trendSeries.push({ date: d, score: 0 });
    }
  }

  // Build calendarHeatmap (30 days or current range up to 90) and yearHeatmap (365 days)
  const dailyMap = new Map<string, number>();
  for (const d of scoreReport.dailyScores) {
    dailyMap.set(d.date, d.score);
  }
  const logsByDate = new Map<string, number>();
  for (const l of logs) {
    if (l.value > 0) {
      logsByDate.set(l.log_date, (logsByDate.get(l.log_date) ?? 0) + 1);
    }
  }

  const calendarDays = 35;
  const calendarHeatmap = Array.from({ length: calendarDays }, (_, idx) => {
    const d = addDays(asOfDate, -(calendarDays - 1 - idx));
    const score = dailyMap.get(d) ?? null;
    const count = logsByDate.get(d) ?? 0;
    return { date: d, score, count };
  });

  const yearHeatmap = Array.from({ length: 365 }, (_, idx) => {
    const d = addDays(asOfDate, -(364 - idx));
    const score = dailyMap.get(d) ?? null;
    const count = logsByDate.get(d) ?? 0;
    return { date: d, score, count };
  });

  // Compute weekdayAverages (0=Sun..6=Sat ordered Mon..Sun for Turkish UI)
  const weekdayTotals = Array.from({ length: 7 }, () => ({ sum: 0, count: 0 }));
  for (const ds of scoreReport.dailyScores) {
    if (ds.date < startDate) continue;
    const [y, m, d] = ds.date.split('-').map(Number);
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    weekdayTotals[dow].sum += ds.score;
    weekdayTotals[dow].count += 1;
  }
  const turkishDays = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
  const order = [1, 2, 3, 4, 5, 6, 0];
  const weekdayAverages = order.map((dow) => ({
    dayIndex: dow,
    label: turkishDays[dow],
    averageScore: weekdayTotals[dow].count > 0 ? Math.round(weekdayTotals[dow].sum / weekdayTotals[dow].count) : 0,
    samples: weekdayTotals[dow].count,
  }));

  const impactMap = new Map<number, number>();
  for (const imp of scoreReport.habitImpacts) {
    impactMap.set(imp.habitId, imp.impact);
  }

  const habitBreakdowns = activeHabits.map((h) => {
    const scoreInfo = scoreReport.perHabitScores.find((s) => s.habitId === h.id);
    const periodLogs = logs.filter((l) => l.habit_id === h.id && l.log_date >= startDate && l.log_date <= asOfDate);
    const totalValue = periodLogs.reduce((sum, l) => sum + Number(l.value || 0), 0);
    return {
      habitId: h.id,
      name: h.name,
      kind: h.kind,
      icon: h.icon,
      color: h.color,
      priority: h.priority,
      score: scoreInfo?.score ?? 0,
      weeklyDelta: scoreInfo?.weeklyDelta ?? 0,
      completionRate: scoreInfo?.completionRate ?? 0,
      completedDays: scoreInfo?.completedDays ?? 0,
      dueDays: scoreInfo?.dueDays ?? 0,
      impact: impactMap.get(h.id) ?? 0,
      totalValue,
      unit: h.unit,
    };
  });

  return {
    range,
    date: asOfDate,
    overallScore: scoreReport.overallScore,
    weeklyDelta: scoreReport.weeklyDelta,
    stage,
    weeklySummaryText: coach.weeklySummaryText,
    trendSeries,
    weekdayAverages,
    calendarHeatmap,
    yearHeatmap,
    habitBreakdowns,
    savings,
    badges: badgeEval.badges,
    records,
  };
}

export function buildCoachPayload(user: UserContext, asOfDate: string) {
  const { habits, logs, pauses, challenges, goals } = loadUserDomainData(user.id);
  const activeHabits = habits.filter((h) => !h.archived);
  const scoreReport = computeConsistencyReport(activeHabits, logs, pauses, asOfDate, user.weekStartDay);
  const stage = getStageForScore(scoreReport.overallScore);
  const savings = computeSavings(activeHabits, logs, pauses, asOfDate, user.weekStartDay);
  const coach = generateCoachInsights({
    habits: activeHabits,
    logs,
    pauses,
    challenges,
    goals,
    scoreReport,
    savings,
    stage,
    asOfDate,
    weekStartDay: user.weekStartDay,
  });

  return {
    date: asOfDate,
    weeklySummaryText: coach.weeklySummaryText,
    stage,
    overallScore: scoreReport.overallScore,
    insights: coach.insights,
  };
}

export function syncDueNotificationsForToday(user: UserContext): void {
  const db = getDb();
  const today = getTodayInTimezone(user.timezone);
  const nowTime = getNowTimeInTimezone(user.timezone);
  const { habits, logs, pauses } = loadUserDomainData(user.id);

  const insertNotif = db.prepare(
    `INSERT OR IGNORE INTO notifications (user_id, type, title, body, habit_id, ref_key)
     VALUES (?, 'reminder', ?, ?, ?, ?)`
  );

  for (const h of habits) {
    if (h.archived || !h.reminder_enabled) continue;
    const time = h.reminder_time && TIME_REGEX.test(h.reminder_time) ? h.reminder_time : h.scheduled_time;
    if (!time || !TIME_REGEX.test(time)) continue;
    if (time > nowTime) continue;
    if (!isHabitDueOn(h, today, user.weekStartDay)) continue;
    if (isDatePaused(today, h.id, pauses)) continue;

    if (h.kind === 'more') {
      const log = logs.find((l) => l.habit_id === h.id && l.log_date === today);
      const val = log ? Number(log.value) : 0;
      if (val >= Math.max(1, Number(h.target_value || 1))) continue;

      insertNotif.run(
        user.id,
        `Hatırlatma: ${h.name}`,
        h.subtitle || `Bugünkü "${h.name}" hedefin seni bekliyor.`,
        h.id,
        `rem:${h.id}:${today}`
      );
    } else {
      const usage = getHabitPeriodUsage(h, logs, today, user.weekStartDay);
      if (usage.used > usage.limit) continue;
      insertNotif.run(
        user.id,
        `Sınır Hatırlatması: ${h.name}`,
        `Bu dönem ${usage.used}/${usage.limit} kullandın. Dengede kalmaya devam et!`,
        h.id,
        `rem:${h.id}:${today}`
      );
    }
  }
}

export function buildNotificationSchedule(
  user: UserContext,
  startDate: string,
  days: number
): UpcomingReminder[] {
  const safeDays = Math.min(30, Math.max(1, days));
  const { habits, logs, pauses } = loadUserDomainData(user.id);
  const nowIso = new Date().toISOString();
  const todayStr = getTodayInTimezone(user.timezone);

  const reminders: UpcomingReminder[] = [];

  for (let offset = 0; offset < safeDays; offset++) {
    const dateStr = addDays(startDate, offset);
    for (const h of habits) {
      if (h.archived || !h.reminder_enabled) continue;
      const time = h.reminder_time && TIME_REGEX.test(h.reminder_time) ? h.reminder_time : h.scheduled_time;
      if (!time || !TIME_REGEX.test(time)) continue;
      if (!isHabitDueOn(h, dateStr, user.weekStartDay)) continue;
      if (isDatePaused(dateStr, h.id, pauses)) continue;

      if (h.kind === 'more') {
        const log = logs.find((l) => l.habit_id === h.id && l.log_date === dateStr);
        const val = log ? Number(log.value) : 0;
        if (val >= Math.max(1, Number(h.target_value || 1))) continue;
      } else {
        // For today, skip limit reminders if already over limit
        if (dateStr === todayStr) {
          const usage = getHabitPeriodUsage(h, logs, dateStr, user.weekStartDay);
          if (usage.used >= usage.limit && usage.limit > 0) continue;
        }
      }

      const triggerAtISO = buildIsoInTimezone(dateStr, time, user.timezone);
      // Include future triggers or today's still-uncompleted triggers
      if (dateStr < todayStr) continue;
      if (dateStr === startDate && triggerAtISO < nowIso && offset > 0) continue;

      reminders.push({
        id: `koftoro-${h.id}-${dateStr}`,
        habitId: h.id,
        habitName: h.name,
        title: h.kind === 'more' ? h.name : `Sınır: ${h.name}`,
        body:
          h.kind === 'more'
            ? h.subtitle || `Bugünkü "${h.name}" alışkanlığını tamamlama zamanı.`
            : `"${h.name}" için sınırına dikkat et, dengede kal.`,
        triggerAtISO,
        date: dateStr,
        time,
        kind: h.kind,
      });
    }
  }

  reminders.sort((a, b) => a.triggerAtISO.localeCompare(b.triggerAtISO));
  return reminders;
}
