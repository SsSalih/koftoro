import { describe, expect, it } from 'vitest';
import {
  addDays,
  diffDays,
  getDayOfWeek,
  getNextDueDates,
  getPeriodRange,
  getWeekDates,
  isDatePaused,
  isHabitDueOn,
  parseScheduleConfig,
} from '../src/engine/scheduler.js';
import {
  computeConsistencyReport,
  computeSavings,
  evaluateLimitOutcome,
  evaluateMoreOutcome,
  getPriorityWeight,
} from '../src/engine/scoring.js';
import {
  computePersonalRecords,
  evaluateBadges,
  getStageForScore,
  STAGES,
} from '../src/engine/gamification.js';
import { generateCoachInsights } from '../src/engine/coach.js';
import type {
  ChallengeRecord,
  GoalRecord,
  HabitLogRecord,
  HabitRecord,
  PauseRecord,
} from '../src/engine/types.js';

function makeHabit(overrides: Partial<HabitRecord> = {}): HabitRecord {
  return {
    id: 1,
    user_id: 1,
    name: 'Egzersiz',
    subtitle: null,
    kind: 'more',
    tracking_type: 'check',
    target_value: 1,
    unit: null,
    icon: 'dumbbell',
    color: '#10b981',
    schedule_type: 'daily',
    schedule_config: {},
    scheduled_time: '08:00',
    reminder_enabled: 0,
    reminder_time: null,
    priority: 'medium',
    unit_cost: 0,
    baseline_per_period: 0,
    currency: '₺',
    start_date: '2026-01-01',
    sort_order: 0,
    archived: 0,
    ...overrides,
  };
}

function makeLog(habitId: number, date: string, value: number, id = 1): HabitLogRecord {
  return { id, habit_id: habitId, user_id: 1, log_date: date, value };
}

describe('scheduler', () => {
  it('handles UTC date math cleanly', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29');
    expect(diffDays('2026-01-10', '2026-01-05')).toBe(5);
    expect(diffDays('2026-01-05', '2026-01-10')).toBe(-5);
    // 2026-01-05 is Monday (1)
    expect(getDayOfWeek('2026-01-05')).toBe(1);
    expect(getDayOfWeek('2026-01-04')).toBe(0);
  });

  it('parses schedule config JSON safely', () => {
    expect(parseScheduleConfig('{"days":[1,3,5]}')).toEqual({ days: [1, 3, 5] });
    expect(parseScheduleConfig({ interval: 3 })).toEqual({ interval: 3 });
    expect(parseScheduleConfig('invalid-json')).toEqual({});
    expect(parseScheduleConfig(null)).toEqual({});
  });

  it('evaluates global and habit-specific pauses', () => {
    const pauses: PauseRecord[] = [
      { id: 1, user_id: 1, habit_id: null, start_date: '2026-01-10', end_date: '2026-01-12', reason: 'Tatil' },
      { id: 2, user_id: 1, habit_id: 5, start_date: '2026-01-20', end_date: '2026-01-22', reason: 'Hastalık' },
    ];
    expect(isDatePaused('2026-01-11', 1, pauses)).toBe(true);
    expect(isDatePaused('2026-01-11', 99, pauses)).toBe(true);
    expect(isDatePaused('2026-01-13', 1, pauses)).toBe(false);
    expect(isDatePaused('2026-01-21', 5, pauses)).toBe(true);
    expect(isDatePaused('2026-01-21', 1, pauses)).toBe(false);
  });

  it('computes week dates and period ranges', () => {
    const week = getWeekDates('2026-01-07', 1); // Wed, Mon start
    expect(week).toHaveLength(7);
    expect(week[0]).toBe('2026-01-05');
    expect(week[6]).toBe('2026-01-11');

    expect(getPeriodRange('2026-01-07', 'daily', 1)).toEqual({
      start: '2026-01-07',
      end: '2026-01-07',
    });
    expect(getPeriodRange('2026-02-14', 'monthly', 1)).toEqual({
      start: '2026-02-01',
      end: '2026-02-28',
    });
    expect(getPeriodRange('2026-01-07', 'weekly', 0)).toEqual({
      start: '2026-01-04',
      end: '2026-01-10',
    });
  });

  it('handles all 8 schedule types accurately', () => {
    // Respects archived and before start_date
    const archivedHabit = makeHabit({ archived: 1 });
    expect(isHabitDueOn(archivedHabit, '2026-01-05', 1)).toBe(false);
    const futureHabit = makeHabit({ start_date: '2026-02-01' });
    expect(isHabitDueOn(futureHabit, '2026-01-15', 1)).toBe(false);

    // 1. daily
    expect(isHabitDueOn(makeHabit({ schedule_type: 'daily' }), '2026-01-04', 1)).toBe(true);

    // 2. weekdays (Mon-Fri)
    const weekdays = makeHabit({ schedule_type: 'weekdays' });
    expect(isHabitDueOn(weekdays, '2026-01-05', 1)).toBe(true); // Mon
    expect(isHabitDueOn(weekdays, '2026-01-09', 1)).toBe(true); // Fri
    expect(isHabitDueOn(weekdays, '2026-01-10', 1)).toBe(false); // Sat
    expect(isHabitDueOn(weekdays, '2026-01-11', 1)).toBe(false); // Sun

    // 3. specific_days
    const spec = makeHabit({
      schedule_type: 'specific_days',
      schedule_config: JSON.stringify({ days: [1, 3, 5] }),
    });
    expect(isHabitDueOn(spec, '2026-01-05', 1)).toBe(true); // Mon
    expect(isHabitDueOn(spec, '2026-01-06', 1)).toBe(false); // Tue
    expect(isHabitDueOn(spec, '2026-01-07', 1)).toBe(true); // Wed

    // 4. every_n_days
    const every3 = makeHabit({
      schedule_type: 'every_n_days',
      start_date: '2026-01-01',
      schedule_config: { interval: 3 },
    });
    expect(isHabitDueOn(every3, '2026-01-01', 1)).toBe(true);
    expect(isHabitDueOn(every3, '2026-01-02', 1)).toBe(false);
    expect(isHabitDueOn(every3, '2026-01-04', 1)).toBe(true);
    expect(isHabitDueOn(every3, '2026-01-07', 1)).toBe(true);

    // 5. times_per_week
    const tpw = makeHabit({
      schedule_type: 'times_per_week',
      schedule_config: { count: 3 },
    });
    expect(isHabitDueOn(tpw, '2026-01-06', 1)).toBe(true);

    // 6. times_per_month
    const tpm = makeHabit({
      schedule_type: 'times_per_month',
      schedule_config: { count: 8 },
    });
    expect(isHabitDueOn(tpm, '2026-01-18', 1)).toBe(true);

    // 7. nth_weekday_of_month (2nd Tuesday + last Friday nth=-1)
    const secondTue = makeHabit({
      schedule_type: 'nth_weekday_of_month',
      schedule_config: { nth: 2, weekday: 2 },
    });
    expect(isHabitDueOn(secondTue, '2026-01-06', 1)).toBe(false); // 1st Tue
    expect(isHabitDueOn(secondTue, '2026-01-13', 1)).toBe(true); // 2nd Tue
    expect(isHabitDueOn(secondTue, '2026-01-20', 1)).toBe(false); // 3rd Tue

    const lastFri = makeHabit({
      schedule_type: 'nth_weekday_of_month',
      schedule_config: { nth: -1, weekday: 5 },
    });
    expect(isHabitDueOn(lastFri, '2026-01-23', 1)).toBe(false);
    expect(isHabitDueOn(lastFri, '2026-01-30', 1)).toBe(true);

    // 8. yearly_date (including leap-day fallback)
    const yearly = makeHabit({
      schedule_type: 'yearly_date',
      schedule_config: { month: 2, day: 29 },
    });
    expect(isHabitDueOn(yearly, '2026-02-28', 1)).toBe(true);
    expect(isHabitDueOn(yearly, '2028-02-29', 1)).toBe(true);
    expect(isHabitDueOn(yearly, '2028-02-28', 1)).toBe(false);
  });

  it('returns next due dates correctly', () => {
    const monWed = makeHabit({
      schedule_type: 'specific_days',
      start_date: '2026-01-05',
      schedule_config: { days: [1, 3] },
    });
    expect(getNextDueDates(monWed, '2026-01-05', 4, 1)).toEqual([
      '2026-01-05',
      '2026-01-07',
      '2026-01-12',
      '2026-01-14',
    ]);
  });
});

describe('scoring', () => {
  it('uses priority weights 1,2,3,4', () => {
    expect(getPriorityWeight('low')).toBe(1);
    expect(getPriorityWeight('medium')).toBe(2);
    expect(getPriorityWeight('high')).toBe(3);
    expect(getPriorityWeight('very_high')).toBe(4);
  });

  it('computes partial credit smoothly for more habits', () => {
    expect(evaluateMoreOutcome(0, 10).outcome).toBe(-1);
    expect(evaluateMoreOutcome(5, 10).outcome).toBe(0);
    expect(evaluateMoreOutcome(5, 10).status).toBe('partial');
    expect(evaluateMoreOutcome(10, 10).outcome).toBe(1);
    expect(evaluateMoreOutcome(15, 10).outcome).toBe(1);
  });

  it('computes forgiving limit outcomes (within / slight-over / far-over)', () => {
    expect(evaluateLimitOutcome(2, 2)).toEqual({ outcome: 1.0, status: 'done' });
    expect(evaluateLimitOutcome(0, 0)).toEqual({ outcome: 1.0, status: 'done' });
    expect(evaluateLimitOutcome(1, 0)).toEqual({ outcome: -0.25, status: 'over_slight' });
    expect(evaluateLimitOutcome(3, 2)).toEqual({ outcome: -0.25, status: 'over_slight' });
    const far = evaluateLimitOutcome(6, 2);
    expect(far.status).toBe('over_far');
    expect(far.outcome).toBeLessThan(-0.25);
    expect(far.outcome).toBeGreaterThanOrEqual(-1.0);
    expect(evaluateLimitOutcome(20, 2).outcome).toBe(-1.0);
  });

  it('uses forgiving EWMA score — missing 1 day dips gently, never wipes to 0', () => {
    const habit = makeHabit({ id: 1, start_date: '2026-01-01', schedule_type: 'daily' });
    const logs: HabitLogRecord[] = [];
    for (let i = 0; i < 14; i += 1) {
      logs.push(makeLog(1, addDays('2026-01-01', i), 1, i + 1));
    }
    const beforeMiss = computeConsistencyReport([habit], logs, [], '2026-01-14', 1);
    expect(beforeMiss.overallScore).toBeGreaterThan(80);

    // Miss day 15
    const afterMiss = computeConsistencyReport([habit], logs, [], '2026-01-15', 1);
    expect(afterMiss.overallScore).toBeLessThan(beforeMiss.overallScore);
    expect(afterMiss.overallScore).toBeGreaterThan(50);
  });

  it('respects pauses by freezing habit score', () => {
    const habit = makeHabit({ id: 1, start_date: '2026-01-01', schedule_type: 'daily' });
    const logs: HabitLogRecord[] = [];
    for (let i = 0; i < 10; i += 1) {
      logs.push(makeLog(1, addDays('2026-01-01', i), 1, i + 1));
    }
    const pauses: PauseRecord[] = [
      { id: 1, user_id: 1, habit_id: null, start_date: '2026-01-11', end_date: '2026-01-15', reason: 'Tatil' },
    ];
    const before = computeConsistencyReport([habit], logs, pauses, '2026-01-10', 1);
    const during = computeConsistencyReport([habit], logs, pauses, '2026-01-15', 1);
    expect(during.overallScore).toBe(before.overallScore);
    expect(during.perHabitScores.find((s) => s.habitId === 1)?.pausedDays).toBe(5);
  });

  it('weights overall score according to habit priorities', () => {
    const hHigh = makeHabit({ id: 1, name: 'Ana', priority: 'very_high', start_date: '2026-01-01' });
    const hLow = makeHabit({ id: 2, name: 'Yan', priority: 'low', start_date: '2026-01-01' });
    const logs: HabitLogRecord[] = [];
    for (let i = 0; i < 10; i += 1) {
      logs.push(makeLog(1, addDays('2026-01-01', i), 1, i + 1));
    }
    const report = computeConsistencyReport([hHigh, hLow], logs, [], '2026-01-10', 1);
    // Weight 4 positive vs weight 1 negative => strongly positive overall
    expect(report.overallScore).toBeGreaterThan(40);
  });

  it('does not penalize times_per_week before the week ends, grants credit as completions happen', () => {
    const habit = makeHabit({
      id: 1,
      schedule_type: 'times_per_week',
      schedule_config: { count: 3 },
      start_date: '2026-01-05', // Monday
    });
    // Mid-week (Wed) with 0 completions: score must NOT be negative!
    const midZero = computeConsistencyReport([habit], [], [], '2026-01-07', 1);
    expect(midZero.overallScore).toBe(0);

    // Mid-week (Wed) with 1 completion: positive credit!
    const midOne = computeConsistencyReport([habit], [makeLog(1, '2026-01-06', 1)], [], '2026-01-07', 1);
    expect(midOne.overallScore).toBeGreaterThan(0);

    // After week closes (next Monday) with 0 completions: penalized!
    const closedZero = computeConsistencyReport([habit], [], [], '2026-01-12', 1);
    expect(closedZero.overallScore).toBeLessThan(0);
  });

  it('computes savings for daily and weekly limit habits', () => {
    const sigara = makeHabit({
      id: 1,
      name: 'Sigara',
      kind: 'less',
      target_value: 2,
      unit_cost: 10,
      baseline_per_period: 5,
      currency: '₺',
      schedule_config: { period: 'daily' },
      start_date: '2026-01-01',
    });
    const logs = [makeLog(1, '2026-01-01', 2), makeLog(1, '2026-01-02', 1)];
    const savings = computeSavings([sigara], logs, [], '2026-01-03', 1);
    // Day 1: 5-2=3, Day 2: 5-1=4, Day 3: 5-0=5 => 12 units * 10 = 120 ₺
    expect(savings.currency).toBe('₺');
    expect(savings.totalSaved).toBe(120);
    expect(savings.byHabit[0].unitsSaved).toBe(12);
    expect(savings.byHabit[0].daysTracked).toBe(3);

    // Pause excludes day 3
    const pauses: PauseRecord[] = [
      { id: 1, user_id: 1, habit_id: 1, start_date: '2026-01-03', end_date: '2026-01-03' },
    ];
    const pausedSavings = computeSavings([sigara], logs, pauses, '2026-01-03', 1);
    expect(pausedSavings.totalSaved).toBe(70);
  });
});

describe('gamification', () => {
  it('maps all 6 stages with accurate boundaries and progression', () => {
    expect(STAGES).toHaveLength(6);
    expect(getStageForScore(-100).key).toBe('intention');
    expect(getStageForScore(-20).name).toBe('Niyet');
    expect(getStageForScore(-19).key).toBe('spark');
    expect(getStageForScore(14).name).toBe('Kıvılcım');
    expect(getStageForScore(15).key).toBe('rhythm');
    expect(getStageForScore(39).name).toBe('Ritim');
    expect(getStageForScore(40).key).toBe('flow');
    expect(getStageForScore(64).name).toBe('Akış');
    expect(getStageForScore(65).key).toBe('balance');
    expect(getStageForScore(84).name).toBe('Denge');
    expect(getStageForScore(85).key).toBe('mastery');
    expect(getStageForScore(100).name).toBe('Ustalık');

    const flow = getStageForScore(50);
    expect(flow.nextStage?.key).toBe('balance');
    expect(flow.pointsToNext).toBe(15);
    expect(flow.progressPercent).toBeGreaterThan(0);

    const mastery = getStageForScore(95);
    expect(mastery.nextStage).toBeNull();
    expect(mastery.pointsToNext).toBe(0);
    expect(mastery.progressPercent).toBe(100);
  });

  it('evaluates all 12 Turkish badges and detects newly unlocked ones', () => {
    const more = makeHabit({ id: 1, name: 'Su', start_date: '2026-01-01' });
    const less = makeHabit({
      id: 2,
      name: 'Kahve',
      kind: 'less',
      target_value: 2,
      unit_cost: 50,
      baseline_per_period: 5,
      currency: '₺',
      schedule_config: { period: 'daily' },
      start_date: '2026-01-01',
    });
    const logs: HabitLogRecord[] = [];
    for (let i = 0; i < 10; i += 1) {
      logs.push(makeLog(1, addDays('2026-01-01', i), 1, i + 1));
    }
    const challenges: ChallengeRecord[] = [
      { id: 1, user_id: 1, title: '7 Gün Su', start_date: '2026-01-01', duration_days: 7, target_days: 7, status: 'completed' },
    ];
    const goals: GoalRecord[] = [
      { id: 1, user_id: 1, title: 'Sağlık', status: 'completed', steps: [] },
    ];
    const scoreReport = computeConsistencyReport([more, less], logs, [], '2026-01-10', 1);
    const savings = computeSavings([more, less], logs, [], '2026-01-10', 1);

    const res = evaluateBadges([more, less], logs, [], challenges, goals, scoreReport, savings, ['first_step']);
    expect(res.badges).toHaveLength(12);
    expect(res.newlyUnlockedCodes).not.toContain('first_step');
    expect(res.newlyUnlockedCodes).toContain('week_in_motion');
    expect(res.newlyUnlockedCodes).toContain('limit_keeper');
    expect(res.newlyUnlockedCodes).toContain('smart_saver');
    expect(res.newlyUnlockedCodes).toContain('challenge_finisher');
    expect(res.newlyUnlockedCodes).toContain('goal_achiever');
    expect(res.newlyUnlocked.map((b) => b.code)).toEqual(res.newlyUnlockedCodes);
  });

  it('computes personal records accurately', () => {
    const more = makeHabit({ id: 1, start_date: '2026-01-01' });
    const less = makeHabit({
      id: 2,
      name: 'Abur cubur',
      kind: 'less',
      target_value: 1,
      unit_cost: 30,
      baseline_per_period: 3,
      start_date: '2026-01-01',
    });
    const logs = Array.from({ length: 10 }, (_, i) => makeLog(1, addDays('2026-01-01', i), 1, i + 1));
    const report = computeConsistencyReport([more, less], logs, [], '2026-01-10', 1);
    const savings = computeSavings([more, less], logs, [], '2026-01-10', 1);
    const records = computePersonalRecords([more, less], logs, report, savings);

    expect(records.highestScore.date).toBeTruthy();
    expect(records.bestWeek.weekStart).toBeTruthy();
    expect(records.bestWeekday).not.toBeNull();
    expect(records.totalCheckIns).toBe(10);
    expect(records.bestLimitStreak.days).toBe(10);
    expect(records.bestLimitStreak.habitName).toBe('Abur cubur');
    expect(records.totalSavings.amount).toBe(900);
  });
});

describe('coach', () => {
  it('returns welcoming starter insight when there are no habits', () => {
    const report = computeConsistencyReport([], [], [], '2026-01-10', 1);
    const savings = computeSavings([], [], [], '2026-01-10', 1);
    const stage = getStageForScore(0);
    const coach = generateCoachInsights({
      habits: [],
      logs: [],
      pauses: [],
      challenges: [],
      goals: [],
      scoreReport: report,
      savings,
      stage,
      asOfDate: '2026-01-10',
      weekStartDay: 1,
    });
    expect(coach.insights.some((i) => i.category === 'starter')).toBe(true);
    expect(coach.weeklySummaryText).toContain('Henüz aktif alışkanlığın yok');
  });

  it('generates natural Turkish weekly summary and actionable insights', () => {
    const exercise = makeHabit({ id: 1, name: 'Egzersiz', target_value: 30, start_date: '2026-01-01' });
    const screen = makeHabit({
      id: 2,
      name: 'Yatakta ekran',
      kind: 'less',
      target_value: 1,
      unit_cost: 20,
      baseline_per_period: 3,
      schedule_config: { period: 'daily' },
      start_date: '2026-01-01',
    });
    const logs: HabitLogRecord[] = [];
    for (let i = 0; i < 14; i += 1) {
      const d = addDays('2026-01-01', i);
      // Mix of full and partial exercise logs
      logs.push(makeLog(1, d, i % 3 === 0 ? 15 : 30, i * 2 + 1));
      // Far over on recent 3 days for screen limit
      if (i >= 11) {
        logs.push(makeLog(2, d, 5, i * 2 + 2));
      }
    }
    const report = computeConsistencyReport([exercise, screen], logs, [], '2026-01-14', 1);
    const savings = computeSavings([exercise, screen], logs, [], '2026-01-14', 1);
    const stage = getStageForScore(report.overallScore);
    const coach = generateCoachInsights({
      habits: [exercise, screen],
      logs,
      pauses: [],
      challenges: [],
      goals: [],
      scoreReport: report,
      savings,
      stage,
      asOfDate: '2026-01-14',
      weekStartDay: 1,
    });

    expect(coach.weeklySummaryText).toContain('Bu hafta genel skorun');
    expect(coach.insights.some((i) => i.category === 'weekly')).toBe(true);
    expect(coach.insights.some((i) => i.category === 'partial')).toBe(true);
    expect(coach.insights.some((i) => i.category === 'limit')).toBe(true);
    expect(coach.insights.some((i) => i.category === 'savings')).toBe(true);
  });
});
