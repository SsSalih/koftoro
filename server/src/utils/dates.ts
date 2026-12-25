import type { AuthUser } from '../types/express.js';
import type { HabitRecord, HabitLogRecord, PauseRecord, ChallengeRecord, GoalRecord, ScheduleConfig } from '../engine/types.js';
import { parseScheduleConfig } from '../engine/scheduler.js';

export const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidDateStr(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_REGEX.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function getTodayInTimezone(timeZone = 'Europe/Istanbul'): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const parts = formatter.formatToParts(new Date());
    const year = parts.find((p) => p.type === 'year')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    if (year && month && day) {
      return `${year}-${month}-${day}`;
    }
  } catch {
    // Fallback to UTC if invalid timezone
  }
  return new Date().toISOString().slice(0, 10);
}

export function getNowTimeInTimezone(timeZone = 'Europe/Istanbul'): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const formatted = formatter.format(new Date());
    if (TIME_REGEX.test(formatted)) return formatted;
  } catch {
    // ignore
  }
  return new Date().toISOString().slice(11, 16);
}

export function buildIsoInTimezone(dateStr: string, timeStr: string, timeZone = 'Europe/Istanbul'): string {
  // Compute exact UTC instant corresponding to local dateStr + timeStr in given timeZone.
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  const utcGuess = new Date(Date.UTC(y, m - 1, d, hh, mm, 0));
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(utcGuess);
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? '0');
    const hVal = get('hour') === 24 ? 0 : get('hour');
    const tzAsUtc = Date.UTC(get('year'), get('month') - 1, get('day'), hVal, get('minute'), get('second'));
    const offsetMs = tzAsUtc - utcGuess.getTime();
    return new Date(utcGuess.getTime() - offsetMs).toISOString();
  } catch {
    return utcGuess.toISOString();
  }
}

export function csvEscape(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export interface UserRow {
  id: number;
  email: string;
  username: string;
  display_name: string;
  password_hash: string;
  week_start_day: number;
  timezone: string;
  onboarding_completed: number;
  created_at: string;
}

export function toPublicUser(row: UserRow): AuthUser {
  return {
    id: Number(row.id),
    email: row.email,
    username: row.username,
    displayName: row.display_name || row.username,
    weekStartDay: Number(row.week_start_day ?? 1),
    timezone: row.timezone || 'Europe/Istanbul',
    onboardingCompleted: Boolean(row.onboarding_completed),
    createdAt: row.created_at,
  };
}

export interface RawHabitRow {
  id: number;
  user_id: number;
  name: string;
  subtitle: string;
  kind: 'more' | 'less';
  tracking_type: 'check' | 'steps' | 'measured';
  target_value: number;
  unit: string;
  icon: string;
  color: string;
  schedule_type: HabitRecord['schedule_type'];
  schedule_config: string;
  scheduled_time: string | null;
  reminder_enabled: number;
  reminder_time: string | null;
  priority: HabitRecord['priority'];
  unit_cost: number;
  baseline_per_period: number;
  currency: string;
  start_date: string;
  sort_order: number;
  archived: number;
  created_at: string;
  updated_at: string;
}

export function normalizeHabitRow(row: RawHabitRow): HabitRecord & { scheduleConfig: ScheduleConfig } {
  const parsed = parseScheduleConfig(row.schedule_config);
  return {
    id: Number(row.id),
    user_id: Number(row.user_id),
    name: row.name,
    subtitle: row.subtitle ?? '',
    kind: row.kind,
    tracking_type: row.tracking_type,
    target_value: Number(row.target_value),
    unit: row.unit ?? '',
    icon: row.icon ?? 'sparkles',
    color: row.color ?? '#14c38e',
    schedule_type: row.schedule_type,
    schedule_config: parsed,
    scheduleConfig: parsed,
    scheduled_time: row.scheduled_time ?? null,
    reminder_enabled: Boolean(row.reminder_enabled),
    reminder_time: row.reminder_time ?? null,
    priority: row.priority,
    unit_cost: Number(row.unit_cost ?? 0),
    baseline_per_period: Number(row.baseline_per_period ?? 0),
    currency: row.currency ?? '₺',
    start_date: row.start_date,
    sort_order: Number(row.sort_order ?? 0),
    archived: Boolean(row.archived),
    created_at: row.created_at,
    updated_at: row.updated_at,
  } as HabitRecord & { scheduleConfig: ScheduleConfig };
}

export function normalizeLogRow(row: Record<string, unknown>): HabitLogRecord {
  return {
    id: Number(row.id),
    habit_id: Number(row.habit_id),
    user_id: Number(row.user_id),
    log_date: String(row.log_date),
    value: Number(row.value),
    note: row.note ? String(row.note) : '',
    updated_at: String(row.updated_at),
  };
}

export function normalizePauseRow(row: Record<string, unknown>): PauseRecord {
  return {
    id: Number(row.id),
    user_id: Number(row.user_id),
    habit_id: row.habit_id === null || row.habit_id === undefined ? null : Number(row.habit_id),
    start_date: String(row.start_date),
    end_date: String(row.end_date),
    reason: row.reason ? String(row.reason) : '',
    created_at: String(row.created_at),
  };
}

export function normalizeChallengeRow(row: Record<string, unknown>): ChallengeRecord {
  return {
    id: Number(row.id),
    user_id: Number(row.user_id),
    title: String(row.title),
    description: row.description ? String(row.description) : '',
    icon: row.icon ? String(row.icon) : 'trophy',
    color: row.color ? String(row.color) : '#14c38e',
    habit_id: row.habit_id === null || row.habit_id === undefined ? null : Number(row.habit_id),
    start_date: String(row.start_date),
    duration_days: Number(row.duration_days),
    target_days: Number(row.target_days),
    status: String(row.status) as ChallengeRecord['status'],
    created_at: String(row.created_at),
  };
}

export function normalizeGoalRow(row: Record<string, unknown>): GoalRecord {
  return {
    id: Number(row.id),
    user_id: Number(row.user_id),
    title: String(row.title),
    description: row.description ? String(row.description) : '',
    icon: row.icon ? String(row.icon) : 'target',
    color: row.color ? String(row.color) : '#3b82f6',
    habit_id: row.habit_id === null || row.habit_id === undefined ? null : Number(row.habit_id),
    target_date: row.target_date ? String(row.target_date) : null,
    status: String(row.status) as GoalRecord['status'],
    created_at: String(row.created_at),
  };
}
