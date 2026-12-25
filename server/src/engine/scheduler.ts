import type {
  HabitRecord,
  LimitPeriod,
  PauseRecord,
  ScheduleConfig,
} from './types.js';

const MS_PER_DAY = 86_400_000;

function parseDateParts(dateStr: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
  if (!match) {
    throw new Error(`Invalid date string: ${dateStr}`);
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

function toUtcMs(dateStr: string): number {
  const { year, month, day } = parseDateParts(dateStr);
  return Date.UTC(year, month - 1, day);
}

function formatUtcDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDaysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function addDays(dateStr: string, delta: number): string {
  const ms = toUtcMs(dateStr) + Math.trunc(delta) * MS_PER_DAY;
  return formatUtcDate(new Date(ms));
}

/**
 * Signed difference in whole calendar days: (a - b).
 * Example: diffDays('2026-01-10', '2026-01-05') === 5
 */
export function diffDays(a: string, b: string): number {
  return Math.round((toUtcMs(a) - toUtcMs(b)) / MS_PER_DAY);
}

/**
 * Returns JS Date weekday: 0 = Sunday, 1 = Monday, ..., 6 = Saturday.
 */
export function getDayOfWeek(dateStr: string): number {
  return new Date(toUtcMs(dateStr)).getUTCDay();
}

export function parseScheduleConfig(
  raw: ScheduleConfig | string | null | undefined,
): ScheduleConfig {
  if (!raw) return {};
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return {};
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as ScheduleConfig;
      }
      return {};
    } catch {
      return {};
    }
  }
  return raw;
}

export function isDatePaused(
  dateStr: string,
  habitId: number,
  pauses: PauseRecord[],
): boolean {
  for (const pause of pauses) {
    if (pause.habit_id === null || pause.habit_id === undefined || pause.habit_id === habitId) {
      if (dateStr >= pause.start_date && dateStr <= pause.end_date) {
        return true;
      }
    }
  }
  return false;
}

export function getPeriodRange(
  dateStr: string,
  period: LimitPeriod,
  weekStartDay = 1,
): { start: string; end: string } {
  if (period === 'daily') {
    return { start: dateStr, end: dateStr };
  }
  if (period === 'weekly') {
    const normalizedStart = ((weekStartDay % 7) + 7) % 7;
    const dow = getDayOfWeek(dateStr);
    const offset = (dow - normalizedStart + 7) % 7;
    const start = addDays(dateStr, -offset);
    return { start, end: addDays(start, 6) };
  }
  // monthly
  const { year, month } = parseDateParts(dateStr);
  const mm = String(month).padStart(2, '0');
  const lastDay = String(getDaysInMonth(year, month)).padStart(2, '0');
  return {
    start: `${year}-${mm}-01`,
    end: `${year}-${mm}-${lastDay}`,
  };
}

export function getWeekDates(anchorDateStr: string, weekStartDay = 1): string[] {
  const { start } = getPeriodRange(anchorDateStr, 'weekly', weekStartDay);
  const dates: string[] = [];
  for (let i = 0; i < 7; i += 1) {
    dates.push(addDays(start, i));
  }
  return dates;
}

export function resolveHabitLimitPeriod(habit: HabitRecord): LimitPeriod {
  const config = parseScheduleConfig(habit.schedule_config);
  if (config.period === 'daily' || config.period === 'weekly' || config.period === 'monthly') {
    return config.period;
  }
  if (habit.schedule_type === 'times_per_week') return 'weekly';
  if (habit.schedule_type === 'times_per_month') return 'monthly';
  return 'daily';
}

function isNthWeekdayOfMonth(
  dateStr: string,
  nth: number,
  weekday: number,
): boolean {
  const { year, month, day } = parseDateParts(dateStr);
  const normalizedWeekday = ((weekday % 7) + 7) % 7;
  const dow = getDayOfWeek(dateStr);
  if (dow !== normalizedWeekday) return false;

  if (nth === -1) {
    const totalDays = getDaysInMonth(year, month);
    return day + 7 > totalDays;
  }

  if (nth < 1 || nth > 5) return false;
  const occurrence = Math.floor((day - 1) / 7) + 1;
  return occurrence === nth;
}

export function isHabitDueOn(
  habit: HabitRecord,
  dateStr: string,
  _weekStartDay = 1,
): boolean {
  if (Boolean(habit.archived)) return false;
  if (habit.start_date && dateStr < habit.start_date) return false;

  const config = parseScheduleConfig(habit.schedule_config);
  const dow = getDayOfWeek(dateStr);

  switch (habit.schedule_type) {
    case 'daily':
      return true;

    case 'weekdays':
      return dow >= 1 && dow <= 5;

    case 'specific_days': {
      const days = Array.isArray(config.days) ? config.days : [];
      return days.includes(dow);
    }

    case 'every_n_days': {
      const interval = Math.max(1, Math.floor(Number(config.interval ?? 2)));
      const anchor = habit.start_date || dateStr;
      const diff = diffDays(dateStr, anchor);
      return diff >= 0 && diff % interval === 0;
    }

    case 'times_per_week':
      // Flexible weekly habit — eligible on any day from start_date onward.
      return true;

    case 'times_per_month':
      // Flexible monthly habit — eligible on any day from start_date onward.
      return true;

    case 'nth_weekday_of_month': {
      const startDow = habit.start_date ? getDayOfWeek(habit.start_date) : dow;
      const targetWeekday = config.weekday !== undefined ? Number(config.weekday) : startDow;
      const nth = config.nth !== undefined ? Number(config.nth) : 1;
      return isNthWeekdayOfMonth(dateStr, nth, targetWeekday);
    }

    case 'yearly_date': {
      const { year, month, day } = parseDateParts(dateStr);
      const startParts = habit.start_date ? parseDateParts(habit.start_date) : { month, day };
      const targetMonth = config.month !== undefined ? Number(config.month) : startParts.month;
      const targetDay = config.day !== undefined ? Number(config.day) : startParts.day;
      if (month !== targetMonth) return false;
      if (targetMonth === 2 && targetDay === 29 && !isLeapYear(year)) {
        return day === 28;
      }
      const maxDay = getDaysInMonth(year, targetMonth);
      return day === Math.min(targetDay, maxDay);
    }

    default:
      return true;
  }
}

export function getNextDueDates(
  habit: HabitRecord,
  fromDateStr: string,
  count: number,
  weekStartDay = 1,
): string[] {
  if (Boolean(habit.archived) || count <= 0) return [];
  const results: string[] = [];
  const start = habit.start_date && habit.start_date > fromDateStr ? habit.start_date : fromDateStr;
  const maxScanDays = habit.schedule_type === 'yearly_date' ? Math.max(400 * count, 800) : Math.max(120 * count, 400);

  for (let offset = 0; offset < maxScanDays && results.length < count; offset += 1) {
    const candidate = addDays(start, offset);
    if (isHabitDueOn(habit, candidate, weekStartDay)) {
      results.push(candidate);
    }
  }
  return results;
}
