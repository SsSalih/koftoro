import {
  addDays,
  diffDays,
  getDayOfWeek,
  getPeriodRange,
  getWeekDates,
  isDatePaused,
  isHabitDueOn,
  parseScheduleConfig,
  resolveHabitLimitPeriod,
} from './scheduler.js';
import type {
  DailyScorePoint,
  DayEvaluation,
  DayEvaluationStatus,
  HabitImpact,
  HabitLogRecord,
  HabitRecord,
  HabitScoreSummary,
  PauseRecord,
  PriorityLevel,
  SavingsByHabit,
  SavingsSummary,
  ScoreSummary,
  WeekStripDay,
} from './types.js';

export const PRIORITY_WEIGHTS: Record<PriorityLevel, number> = {
  low: 1,
  medium: 2,
  high: 3,
  very_high: 4,
};

export const ALPHA_FREQUENT = 0.14;
export const ALPHA_PERIODIC = 0.22;

const WEEKDAY_SHORT_TR = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];

export function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function getPriorityWeight(priority: PriorityLevel | string | undefined): number {
  if (priority && priority in PRIORITY_WEIGHTS) {
    return PRIORITY_WEIGHTS[priority as PriorityLevel];
  }
  return PRIORITY_WEIGHTS.medium;
}

export function evaluateMoreOutcome(value: number, targetValue: number): {
  outcome: number;
  ratio: number;
  status: 'done' | 'partial' | 'missed';
} {
  const safeTarget = Math.max(Number(targetValue) || 1, 1);
  const safeValue = Math.max(Number(value) || 0, 0);
  const ratio = clamp(safeValue / safeTarget, 0, 1);
  const outcome = ratio * 2 - 1;
  const status = ratio >= 1 ? 'done' : ratio > 0 ? 'partial' : 'missed';
  return { outcome, ratio, status };
}

export function evaluateLimitOutcome(periodTotal: number, limitValue: number): {
  outcome: number;
  status: 'done' | 'over_slight' | 'over_far';
} {
  const limit = Math.max(0, Number(limitValue) || 0);
  const total = Math.max(0, Number(periodTotal) || 0);

  if (total <= limit) {
    return { outcome: 1.0, status: 'done' };
  }

  const slightCeiling = limit === 0 ? 1 : limit + Math.max(1, Math.ceil(limit * 0.25));
  if (total <= slightCeiling) {
    return { outcome: -0.25, status: 'over_slight' };
  }

  const farSpan = limit === 0 ? 2 : Math.max(2, Math.ceil(limit * 0.75));
  const excess = total - slightCeiling;
  const outcome = Math.max(-1.0, -0.25 - 0.75 * clamp(excess / farSpan, 0, 1));
  return { outcome, status: 'over_far' };
}

function getHabitAlpha(habit: HabitRecord): number {
  if (habit.kind === 'less') {
    const period = resolveHabitLimitPeriod(habit);
    return period === 'daily' ? ALPHA_FREQUENT : ALPHA_PERIODIC;
  }
  if (
    habit.schedule_type === 'times_per_week' ||
    habit.schedule_type === 'times_per_month' ||
    habit.schedule_type === 'nth_weekday_of_month' ||
    habit.schedule_type === 'yearly_date'
  ) {
    return ALPHA_PERIODIC;
  }
  return ALPHA_FREQUENT;
}

function buildLogLookup(logs: HabitLogRecord[]): Map<number, Map<string, number>> {
  const map = new Map<number, Map<string, number>>();
  for (const log of logs) {
    let byDate = map.get(log.habit_id);
    if (!byDate) {
      byDate = new Map<string, number>();
      map.set(log.habit_id, byDate);
    }
    const existing = byDate.get(log.log_date) ?? 0;
    byDate.set(log.log_date, existing + Number(log.value || 0));
  }
  return map;
}

function sumLogsInRange(
  byDate: Map<string, number> | undefined,
  start: string,
  end: string,
): number {
  if (!byDate) return 0;
  let total = 0;
  let cur = start;
  while (cur <= end) {
    total += byDate.get(cur) ?? 0;
    cur = addDays(cur, 1);
  }
  return total;
}

function sumCompletionUnitsInRange(
  byDate: Map<string, number> | undefined,
  start: string,
  end: string,
  perDayTarget: number,
): number {
  if (!byDate) return 0;
  const safeTarget = Math.max(perDayTarget, 1);
  let total = 0;
  let cur = start;
  while (cur <= end) {
    const v = Math.max(0, byDate.get(cur) ?? 0);
    if (v > 0) {
      total += clamp(v / safeTarget, 0, 1);
    }
    cur = addDays(cur, 1);
  }
  return total;
}

function enumeratePeriods(
  startDate: string,
  asOfDate: string,
  period: 'weekly' | 'monthly',
  weekStartDay: number,
): Array<{ start: string; end: string }> {
  const periods: Array<{ start: string; end: string }> = [];
  if (startDate > asOfDate) return periods;

  let cursor = startDate;
  while (cursor <= asOfDate) {
    const range = getPeriodRange(cursor, period, weekStartDay);
    periods.push(range);
    cursor = addDays(range.end, 1);
  }
  return periods;
}

function evaluateHabit(
  habit: HabitRecord,
  byDate: Map<string, number> | undefined,
  pauses: PauseRecord[],
  asOfDate: string,
  weekStartDay: number,
): HabitScoreSummary {
  const weight = getPriorityWeight(habit.priority);
  const alpha = getHabitAlpha(habit);
  const config = parseScheduleConfig(habit.schedule_config);
  const effectiveStart = habit.start_date && habit.start_date <= asOfDate ? habit.start_date : asOfDate;

  const evaluations: DayEvaluation[] = [];
  const scoreHistory: Record<string, number> = {};

  let ewma = 0;
  let activeDays = 0;
  let completedDays = 0;
  let partialDays = 0;
  let missedDays = 0;
  let slightOverDays = 0;
  let farOverDays = 0;
  let pausedDays = 0;
  let currentStreak = 0;
  let bestStreak = 0;
  let latestOutcome: number | null = null;
  let latestPeriodTotal = 0;
  let latestPeriodStart = asOfDate;
  let latestPeriodEnd = asOfDate;

  if (habit.start_date && habit.start_date > asOfDate) {
    return {
      habitId: habit.id,
      name: habit.name,
      kind: habit.kind,
      priority: habit.priority,
      weight,
      score: 0,
      weeklyDelta: 0,
      impact: 0,
      activeDays: 0,
      dueDays: 0,
      completedDays: 0,
      partialDays: 0,
      missedDays: 0,
      slightOverDays: 0,
      farOverDays: 0,
      pausedDays: 0,
      currentStreak: 0,
      bestStreak: 0,
      completionRate: 0,
      latestOutcome: null,
      periodTotal: 0,
      periodStart: asOfDate,
      periodEnd: asOfDate,
      evaluations,
      scoreHistory,
    };
  }

  // Case 1: Flexible frequency "more" habits (times_per_week / times_per_month)
  if (
    habit.kind === 'more' &&
    (habit.schedule_type === 'times_per_week' || habit.schedule_type === 'times_per_month')
  ) {
    const periodType = habit.schedule_type === 'times_per_week' ? 'weekly' : 'monthly';
    const targetCount = Math.max(
      1,
      Math.floor(Number(config.count ?? (periodType === 'weekly' ? 3 : 8))),
    );
    const perDayTarget = Math.max(1, Number(habit.target_value) || 1);
    const periods = enumeratePeriods(effectiveStart, asOfDate, periodType, weekStartDay);

    for (const p of periods) {
      const scanStart = p.start < effectiveStart ? effectiveStart : p.start;
      const scanEnd = p.end > asOfDate ? asOfDate : p.end;
      const periodClosed = p.end <= asOfDate;
      const periodCompleted = sumCompletionUnitsInRange(byDate, scanStart, scanEnd, perDayTarget);

      let activeInPeriod = 0;
      let pausedInPeriod = 0;
      let d = scanStart;
      while (d <= scanEnd) {
        const paused = isDatePaused(d, habit.id, pauses);
        if (paused) pausedInPeriod += 1;
        else activeInPeriod += 1;

        const val = byDate?.get(d) ?? 0;
        let dayStatus: DayEvaluationStatus;
        if (paused) {
          dayStatus = 'paused';
          pausedDays += 1;
        } else if (val >= perDayTarget) {
          dayStatus = 'done';
          completedDays += 1;
        } else if (val > 0) {
          dayStatus = 'partial';
          partialDays += 1;
        } else if (periodClosed) {
          dayStatus = 'pending';
        } else {
          dayStatus = 'pending';
        }

        evaluations.push({
          date: d,
          due: true,
          paused,
          value: val,
          target: perDayTarget,
          periodTotal: round2(periodCompleted),
          periodStart: p.start,
          periodEnd: p.end,
          periodClosed,
          status: dayStatus,
          outcome: null,
        });

        // Provisional score tracking per day while inside an open period
        const runningCompleted = sumCompletionUnitsInRange(byDate, scanStart, d, perDayTarget);
        let dayEwma = ewma;
        if (runningCompleted > 0) {
          const progressOutcome = clamp(runningCompleted / targetCount, 0, 1);
          dayEwma = (1 - alpha) * ewma + alpha * progressOutcome;
        }
        scoreHistory[d] = Math.round(clamp(dayEwma * 100, -100, 100));
        d = addDays(d, 1);
      }

      if (p.start <= asOfDate && asOfDate <= p.end) {
        latestPeriodTotal = round2(periodCompleted);
        latestPeriodStart = p.start;
        latestPeriodEnd = p.end;
      }

      if (activeInPeriod === 0 && pausedInPeriod > 0) {
        // Entire period paused — neutral, no EWMA shift
        continue;
      }

      if (periodClosed) {
        // Scale shortfall fairly if started mid-period or partly paused
        const totalPeriodDays = diffDays(p.end, p.start) + 1;
        const effectiveTarget =
          activeInPeriod < totalPeriodDays
            ? Math.max(1, Math.round((targetCount * activeInPeriod) / totalPeriodDays))
            : targetCount;
        const ratio = clamp(periodCompleted / effectiveTarget, 0, 1);
        const outcome = ratio * 2 - 1;
        ewma = (1 - alpha) * ewma + alpha * outcome;
        activeDays += 1;
        latestOutcome = outcome;

        if (ratio >= 1) {
          currentStreak += 1;
          if (currentStreak > bestStreak) bestStreak = currentStreak;
        } else if (ratio === 0) {
          missedDays += 1;
          currentStreak = 0;
        } else {
          currentStreak = 0;
        }

        const closedScore = Math.round(clamp(ewma * 100, -100, 100));
        scoreHistory[scanEnd] = closedScore;
        const lastEval = evaluations[evaluations.length - 1];
        if (lastEval) {
          lastEval.outcome = outcome;
          if (ratio >= 1 && lastEval.status === 'pending') lastEval.status = 'done';
          else if (ratio < 1 && lastEval.status === 'pending') lastEval.status = 'missed';
        }
      } else {
        // Open period: NEVER penalize before period ends! Grant positive credit as completions happen.
        if (periodCompleted > 0) {
          const outcome = clamp(periodCompleted / targetCount, 0, 1);
          ewma = (1 - alpha) * ewma + alpha * outcome;
          latestOutcome = outcome;
          if (periodCompleted >= targetCount) {
            currentStreak += 1;
            if (currentStreak > bestStreak) bestStreak = currentStreak;
          }
          const openScore = Math.round(clamp(ewma * 100, -100, 100));
          scoreHistory[scanEnd] = openScore;
          const lastEval = evaluations[evaluations.length - 1];
          if (lastEval) {
            lastEval.outcome = outcome;
          }
        }
      }
    }

    const finalScore = Math.round(clamp(ewma * 100, -100, 100));
    const weekAgo = addDays(asOfDate, -7);
    const prevScore = scoreHistory[weekAgo] ?? (weekAgo < effectiveStart ? 0 : finalScore);
    const totalAttempts = completedDays + partialDays + missedDays;
    const completionRate = totalAttempts > 0 ? Math.round(((completedDays + partialDays * 0.5) / totalAttempts) * 100) : 0;

    return {
      habitId: habit.id,
      name: habit.name,
      kind: habit.kind,
      priority: habit.priority,
      weight,
      score: finalScore,
      weeklyDelta: finalScore - prevScore,
      impact: 0,
      activeDays,
      dueDays: activeDays,
      completedDays,
      partialDays,
      missedDays,
      slightOverDays,
      farOverDays,
      pausedDays,
      currentStreak,
      bestStreak,
      completionRate,
      latestOutcome,
      periodTotal: latestPeriodTotal,
      periodStart: latestPeriodStart,
      periodEnd: latestPeriodEnd,
      evaluations,
      scoreHistory,
    };
  }

  // Case 2: Weekly / Monthly "less" (limit) habits
  if (habit.kind === 'less') {
    const limitPeriod = resolveHabitLimitPeriod(habit);
    const limitValue = Math.max(0, Number(habit.target_value) || 0);

    if (limitPeriod === 'weekly' || limitPeriod === 'monthly') {
      const periods = enumeratePeriods(effectiveStart, asOfDate, limitPeriod, weekStartDay);

      for (const p of periods) {
        const scanStart = p.start < effectiveStart ? effectiveStart : p.start;
        const scanEnd = p.end > asOfDate ? asOfDate : p.end;
        const periodClosed = p.end <= asOfDate;
        const periodTotal = sumLogsInRange(byDate, scanStart, scanEnd);
        const evalResult = evaluateLimitOutcome(periodTotal, limitValue);

        let activeInPeriod = 0;
        let pausedInPeriod = 0;
        let d = scanStart;
        while (d <= scanEnd) {
          const paused = isDatePaused(d, habit.id, pauses);
          if (paused) {
            pausedInPeriod += 1;
            pausedDays += 1;
          } else {
            activeInPeriod += 1;
          }
          const val = byDate?.get(d) ?? 0;
          const runningTotal = sumLogsInRange(byDate, scanStart, d);
          const runningEval = evaluateLimitOutcome(runningTotal, limitValue);
          const dayStatus: DayEvaluationStatus = paused ? 'paused' : runningEval.status;

          evaluations.push({
            date: d,
            due: true,
            paused,
            value: val,
            target: limitValue,
            periodTotal: runningTotal,
            periodStart: p.start,
            periodEnd: p.end,
            periodClosed,
            status: dayStatus,
            outcome: paused ? null : runningEval.outcome,
          });

          if (!paused) {
            const tempEwma = (1 - alpha) * ewma + alpha * runningEval.outcome;
            scoreHistory[d] = Math.round(clamp(tempEwma * 100, -100, 100));
          } else {
            scoreHistory[d] = Math.round(clamp(ewma * 100, -100, 100));
          }
          d = addDays(d, 1);
        }

        if (p.start <= asOfDate && asOfDate <= p.end) {
          latestPeriodTotal = periodTotal;
          latestPeriodStart = p.start;
          latestPeriodEnd = p.end;
        }

        if (activeInPeriod === 0 && pausedInPeriod > 0) {
          continue;
        }

        activeDays += activeInPeriod;
        latestOutcome = evalResult.outcome;
        ewma = (1 - alpha) * ewma + alpha * evalResult.outcome;

        if (evalResult.status === 'done') {
          completedDays += activeInPeriod;
          currentStreak += activeInPeriod;
          if (currentStreak > bestStreak) bestStreak = currentStreak;
        } else if (evalResult.status === 'over_slight') {
          slightOverDays += 1;
          currentStreak = 0;
        } else {
          farOverDays += 1;
          currentStreak = 0;
        }

        const pScore = Math.round(clamp(ewma * 100, -100, 100));
        scoreHistory[scanEnd] = pScore;
      }

      const finalScore = Math.round(clamp(ewma * 100, -100, 100));
      const weekAgo = addDays(asOfDate, -7);
      const prevScore = scoreHistory[weekAgo] ?? (weekAgo < effectiveStart ? 0 : finalScore);
      const completionRate = activeDays > 0 ? Math.round((completedDays / activeDays) * 100) : 0;

      return {
        habitId: habit.id,
        name: habit.name,
        kind: habit.kind,
        priority: habit.priority,
        weight,
        score: finalScore,
        weeklyDelta: finalScore - prevScore,
        impact: 0,
        activeDays,
        dueDays: activeDays,
        completedDays,
        partialDays: 0,
        missedDays: slightOverDays + farOverDays,
        slightOverDays,
        farOverDays,
        pausedDays,
        currentStreak,
        bestStreak,
        completionRate,
        latestOutcome,
        periodTotal: latestPeriodTotal,
        periodStart: latestPeriodStart,
        periodEnd: latestPeriodEnd,
        evaluations,
        scoreHistory,
      };
    }

    // Daily limit habit
    let d = effectiveStart;
    while (d <= asOfDate) {
      const paused = isDatePaused(d, habit.id, pauses);
      const value = byDate?.get(d) ?? 0;

      if (paused) {
        pausedDays += 1;
        evaluations.push({
          date: d,
          due: true,
          paused: true,
          value,
          target: limitValue,
          periodTotal: value,
          periodStart: d,
          periodEnd: d,
          periodClosed: true,
          status: 'paused',
          outcome: null,
        });
        scoreHistory[d] = Math.round(clamp(ewma * 100, -100, 100));
        d = addDays(d, 1);
        continue;
      }

      const res = evaluateLimitOutcome(value, limitValue);
      ewma = (1 - alpha) * ewma + alpha * res.outcome;
      activeDays += 1;
      latestOutcome = res.outcome;

      if (res.status === 'done') {
        completedDays += 1;
        currentStreak += 1;
        if (currentStreak > bestStreak) bestStreak = currentStreak;
      } else if (res.status === 'over_slight') {
        slightOverDays += 1;
        currentStreak = 0;
      } else {
        farOverDays += 1;
        currentStreak = 0;
      }

      evaluations.push({
        date: d,
        due: true,
        paused: false,
        value,
        target: limitValue,
        periodTotal: value,
        periodStart: d,
        periodEnd: d,
        periodClosed: true,
        status: res.status,
        outcome: res.outcome,
      });

      scoreHistory[d] = Math.round(clamp(ewma * 100, -100, 100));
      if (d === asOfDate) {
        latestPeriodTotal = value;
        latestPeriodStart = d;
        latestPeriodEnd = d;
      }
      d = addDays(d, 1);
    }

    const finalScore = Math.round(clamp(ewma * 100, -100, 100));
    const weekAgo = addDays(asOfDate, -7);
    const prevScore = scoreHistory[weekAgo] ?? (weekAgo < effectiveStart ? 0 : finalScore);
    const completionRate = activeDays > 0 ? Math.round((completedDays / activeDays) * 100) : 0;

    return {
      habitId: habit.id,
      name: habit.name,
      kind: habit.kind,
      priority: habit.priority,
      weight,
      score: finalScore,
      weeklyDelta: finalScore - prevScore,
      impact: 0,
      activeDays,
      dueDays: activeDays,
      completedDays,
      partialDays: 0,
      missedDays: slightOverDays + farOverDays,
      slightOverDays,
      farOverDays,
      pausedDays,
      currentStreak,
      bestStreak,
      completionRate,
      latestOutcome,
      periodTotal: latestPeriodTotal,
      periodStart: latestPeriodStart,
      periodEnd: latestPeriodEnd,
      evaluations,
      scoreHistory,
    };
  }

  // Case 3: Scheduled "more" habits (daily, weekdays, specific_days, every_n_days, nth_weekday_of_month, yearly_date)
  const targetValue = Math.max(1, Number(habit.target_value) || 1);
  let d = effectiveStart;
  while (d <= asOfDate) {
    const due = isHabitDueOn(habit, d, weekStartDay);
    const paused = isDatePaused(d, habit.id, pauses);
    const value = byDate?.get(d) ?? 0;

    if (!due) {
      evaluations.push({
        date: d,
        due: false,
        paused,
        value,
        target: targetValue,
        status: 'not_due',
        outcome: null,
      });
      scoreHistory[d] = Math.round(clamp(ewma * 100, -100, 100));
      d = addDays(d, 1);
      continue;
    }

    if (paused) {
      pausedDays += 1;
      evaluations.push({
        date: d,
        due: true,
        paused: true,
        value,
        target: targetValue,
        status: 'paused',
        outcome: null,
      });
      scoreHistory[d] = Math.round(clamp(ewma * 100, -100, 100));
      d = addDays(d, 1);
      continue;
    }

    const res = evaluateMoreOutcome(value, targetValue);
    ewma = (1 - alpha) * ewma + alpha * res.outcome;
    activeDays += 1;
    latestOutcome = res.outcome;

    if (res.status === 'done') {
      completedDays += 1;
      currentStreak += 1;
      if (currentStreak > bestStreak) bestStreak = currentStreak;
    } else if (res.status === 'partial') {
      partialDays += 1;
      // Forgiving: partial credit keeps streak alive only if >= 0.5? Keep streak conservative but no hard zeroing of score.
      if (res.ratio >= 0.5) {
        currentStreak += 1;
        if (currentStreak > bestStreak) bestStreak = currentStreak;
      } else {
        currentStreak = 0;
      }
    } else {
      missedDays += 1;
      currentStreak = 0;
    }

    evaluations.push({
      date: d,
      due: true,
      paused: false,
      value,
      target: targetValue,
      status: res.status,
      outcome: res.outcome,
    });
    scoreHistory[d] = Math.round(clamp(ewma * 100, -100, 100));
    if (d === asOfDate) {
      latestPeriodTotal = value;
      latestPeriodStart = d;
      latestPeriodEnd = d;
    }
    d = addDays(d, 1);
  }

  const finalScore = Math.round(clamp(ewma * 100, -100, 100));
  const weekAgo = addDays(asOfDate, -7);
  const prevScore = scoreHistory[weekAgo] ?? (weekAgo < effectiveStart ? 0 : finalScore);
  const completionRate =
    activeDays > 0 ? Math.round(((completedDays + partialDays * 0.5) / activeDays) * 100) : 0;

  return {
    habitId: habit.id,
    name: habit.name,
    kind: habit.kind,
    priority: habit.priority,
    weight,
    score: finalScore,
    weeklyDelta: finalScore - prevScore,
    impact: 0,
    activeDays,
    dueDays: activeDays,
    completedDays,
    partialDays,
    missedDays,
    slightOverDays,
    farOverDays,
    pausedDays,
    currentStreak,
    bestStreak,
    completionRate,
    latestOutcome,
    periodTotal: latestPeriodTotal,
    periodStart: latestPeriodStart,
    periodEnd: latestPeriodEnd,
    evaluations,
    scoreHistory,
  };
}

function classifyDayStatus(
  score: number | null,
  paused: boolean,
  dueCount: number,
): WeekStripDay['status'] {
  if (paused) return 'paused';
  if (score === null || dueCount === 0) return 'empty';
  if (score >= 65) return 'great';
  if (score >= 30) return 'good';
  if (score >= -10) return 'neutral';
  if (score >= -45) return 'low';
  return 'poor';
}

export function computeConsistencyReport(
  habits: HabitRecord[],
  logs: HabitLogRecord[],
  pauses: PauseRecord[],
  asOfDate: string,
  weekStartDay = 1,
): ScoreSummary {
  const activeHabits = habits.filter((h) => !Boolean(h.archived));
  const logLookup = buildLogLookup(logs);
  const perHabitMap = new Map<number, HabitScoreSummary>();
  const perHabitScores: HabitScoreSummary[] = [];

  for (const habit of activeHabits) {
    const evaluated = evaluateHabit(
      habit,
      logLookup.get(habit.id),
      pauses,
      asOfDate,
      weekStartDay,
    );
    perHabitMap.set(habit.id, evaluated);
    perHabitScores.push(evaluated);
  }

  const startedHabits = activeHabits.filter((h) => !h.start_date || h.start_date <= asOfDate);

  const computeWeightedScoreOnDate = (dateStr: string): number => {
    let weightedSum = 0;
    let totalWeight = 0;
    for (const habit of startedHabits) {
      if (habit.start_date && habit.start_date > dateStr) continue;
      const summary = perHabitMap.get(habit.id);
      if (!summary) continue;
      const scoreOnDate = summary.scoreHistory[dateStr];
      if (scoreOnDate === undefined) continue;
      weightedSum += scoreOnDate * summary.weight;
      totalWeight += summary.weight;
    }
    if (totalWeight === 0) return 0;
    return Math.round(clamp(weightedSum / totalWeight, -100, 100));
  };

  const overallScore = computeWeightedScoreOnDate(asOfDate);
  const weekAgoDate = addDays(asOfDate, -7);
  const overallWeekAgo = computeWeightedScoreOnDate(weekAgoDate);
  const weeklyDelta = overallScore - overallWeekAgo;

  const totalCurrentWeight = startedHabits.reduce(
    (sum, h) => sum + (perHabitMap.get(h.id)?.weight ?? 0),
    0,
  );

  const habitImpacts: HabitImpact[] = startedHabits
    .map((habit) => {
      const summary = perHabitMap.get(habit.id)!;
      const impactPoints =
        totalCurrentWeight > 0
          ? round1((summary.weeklyDelta * summary.weight) / totalCurrentWeight)
          : 0;
      summary.impact = impactPoints;
      return {
        habitId: habit.id,
        name: habit.name,
        kind: habit.kind,
        icon: habit.icon ?? null,
        color: habit.color ?? null,
        score: summary.score,
        weeklyDelta: summary.weeklyDelta,
        impact: impactPoints,
        impactPoints,
        weight: summary.weight,
      };
    })
    .sort((a, b) => Math.abs(b.impactPoints) - Math.abs(a.impactPoints));

  // Build dailyScores from earliest habit start_date (up to 365 days back) through asOfDate
  const minAllowedDate = addDays(asOfDate, -364);
  let earliestStart = asOfDate;
  for (const habit of startedHabits) {
    if (habit.start_date && habit.start_date < earliestStart) {
      earliestStart = habit.start_date;
    }
  }
  const seriesStart = earliestStart < minAllowedDate ? minAllowedDate : earliestStart;

  const dailyScores: DailyScorePoint[] = [];
  if (startedHabits.length > 0) {
    let cursor = seriesStart;
    while (cursor <= asOfDate) {
      let dueCount = 0;
      let completedCount = 0;
      let allPaused = true;
      let anyEligible = false;

      for (const habit of startedHabits) {
        if (habit.start_date && habit.start_date > cursor) continue;
        anyEligible = true;
        const paused = isDatePaused(cursor, habit.id, pauses);
        if (!paused) allPaused = false;
        const summary = perHabitMap.get(habit.id)!;
        const dayEval = summary.evaluations.find((ev) => ev.date === cursor);
        if (dayEval && dayEval.due && !dayEval.paused) {
          dueCount += 1;
          if (dayEval.status === 'done' || dayEval.status === 'partial') {
            completedCount += 1;
          }
        }
      }

      dailyScores.push({
        date: cursor,
        score: computeWeightedScoreOnDate(cursor),
        dueCount,
        completedCount,
        paused: anyEligible && allPaused,
      });

      cursor = addDays(cursor, 1);
    }
  }

  const dailyScoreMap = new Map<string, DailyScorePoint>();
  for (const pt of dailyScores) {
    dailyScoreMap.set(pt.date, pt);
  }

  const weekDates = getWeekDates(asOfDate, weekStartDay);
  const weekStrip: WeekStripDay[] = weekDates.map((dateStr) => {
    const weekday = getDayOfWeek(dateStr);
    const pt = dailyScoreMap.get(dateStr);
    if (!pt || dateStr > asOfDate) {
      const globalPaused =
        startedHabits.length > 0 &&
        startedHabits.every((h) => isDatePaused(dateStr, h.id, pauses));
      return {
        date: dateStr,
        weekday,
        label: WEEKDAY_SHORT_TR[weekday],
        score: null,
        delta: null,
        isPaused: globalPaused,
        dueCount: 0,
        completedCount: 0,
        status: globalPaused ? 'paused' : 'empty',
      };
    }

    const prev = dailyScoreMap.get(addDays(dateStr, -1));
    const delta = prev ? pt.score - prev.score : null;
    return {
      date: dateStr,
      weekday,
      label: WEEKDAY_SHORT_TR[weekday],
      score: pt.score,
      delta,
      isPaused: pt.paused,
      dueCount: pt.dueCount,
      completedCount: pt.completedCount,
      status: classifyDayStatus(pt.score, pt.paused, pt.dueCount),
    };
  });

  return {
    overallScore,
    weeklyDelta,
    perHabitScores,
    habitImpacts,
    dailyScores,
    weekStrip,
  };
}

export function computeSavings(
  habits: HabitRecord[],
  logs: HabitLogRecord[],
  pauses: PauseRecord[],
  asOfDate: string,
  weekStartDay = 1,
): SavingsSummary {
  const logLookup = buildLogLookup(logs);
  const byHabit: SavingsByHabit[] = [];
  let currency = '₺';
  let currencySet = false;

  for (const habit of habits) {
    if (Boolean(habit.archived)) continue;
    if (habit.kind !== 'less') continue;
    if (habit.start_date && habit.start_date > asOfDate) continue;

    const unitCost = Math.max(0, Number(habit.unit_cost) || 0);
    const baseline = Math.max(0, Number(habit.baseline_per_period) || 0);
    if (unitCost <= 0 || baseline <= 0) continue;

    if (!currencySet && habit.currency) {
      currency = habit.currency;
      currencySet = true;
    }

    const period = resolveHabitLimitPeriod(habit);
    const byDate = logLookup.get(habit.id);
    const start = habit.start_date || asOfDate;

    let unitsSaved = 0;
    let daysTracked = 0;

    if (period === 'daily') {
      let d = start;
      while (d <= asOfDate) {
        if (!isDatePaused(d, habit.id, pauses)) {
          const val = Math.max(0, byDate?.get(d) ?? 0);
          unitsSaved += Math.max(0, baseline - val);
          daysTracked += 1;
        }
        d = addDays(d, 1);
      }
    } else {
      const periods = enumeratePeriods(start, asOfDate, period, weekStartDay);
      for (const p of periods) {
        const scanStart = p.start < start ? start : p.start;
        const scanEnd = p.end > asOfDate ? asOfDate : p.end;
        const totalPeriodDays = diffDays(p.end, p.start) + 1;

        let activeInPeriod = 0;
        let usedInPeriod = 0;
        let d = scanStart;
        while (d <= scanEnd) {
          if (!isDatePaused(d, habit.id, pauses)) {
            activeInPeriod += 1;
            usedInPeriod += Math.max(0, byDate?.get(d) ?? 0);
          }
          d = addDays(d, 1);
        }

        if (activeInPeriod > 0) {
          const expectedBaseline = (baseline * activeInPeriod) / totalPeriodDays;
          unitsSaved += Math.max(0, expectedBaseline - usedInPeriod);
          daysTracked += activeInPeriod;
        }
      }
    }

    const roundedUnits = round2(unitsSaved);
    const moneySaved = round2(roundedUnits * unitCost);

    byHabit.push({
      habitId: habit.id,
      name: habit.name,
      icon: habit.icon ?? null,
      color: habit.color ?? null,
      unitsSaved: roundedUnits,
      moneySaved,
      daysTracked,
    });
  }

  byHabit.sort((a, b) => b.moneySaved - a.moneySaved);
  const totalSaved = round2(byHabit.reduce((sum, item) => sum + item.moneySaved, 0));

  return {
    totalSaved,
    currency,
    byHabit,
  };
}
