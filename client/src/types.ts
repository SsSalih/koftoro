export type HabitKind = 'more' | 'less';
export type TrackingType = 'check' | 'steps' | 'measured';
export type PriorityLevel = 'low' | 'medium' | 'high' | 'very_high';
export type ScheduleType =
  | 'daily'
  | 'weekdays'
  | 'specific_days'
  | 'every_n_days'
  | 'times_per_week'
  | 'times_per_month'
  | 'nth_weekday_of_month'
  | 'yearly_date';

export type LimitPeriod = 'daily' | 'weekly' | 'monthly';

export interface ScheduleConfig {
  days?: number[];
  interval?: number;
  count?: number;
  nth?: number;
  weekday?: number;
  month?: number;
  day?: number;
  period?: LimitPeriod;
}

export interface User {
  id: number | string;
  email: string;
  username: string;
  display_name?: string;
  displayName?: string;
  week_start_day?: number;
  weekStartDay?: number;
  timezone?: string;
  onboarding_completed?: boolean | number;
  onboardingCompleted?: boolean;
  created_at?: string;
}

export interface PeriodUsage {
  period: LimitPeriod;
  start: string;
  end: string;
  used: number;
  limit: number;
  status: 'ok' | 'slight_over' | 'over';
}

export interface Habit {
  id: number;
  user_id?: number;
  name: string;
  subtitle: string;
  kind: HabitKind;
  tracking_type: TrackingType;
  target_value: number;
  unit: string;
  icon: string;
  color: string;
  schedule_type: ScheduleType;
  schedule_config: ScheduleConfig;
  scheduled_time: string | null;
  reminder_enabled: boolean | number;
  reminder_time: string | null;
  priority: PriorityLevel;
  unit_cost: number;
  baseline_per_period: number;
  currency: string;
  start_date: string;
  sort_order: number;
  archived: boolean | number;
  created_at?: string;
  updated_at?: string;
  // Computed by API
  score?: number;
  currentScore?: number;
  periodUsage?: PeriodUsage | null;
  periodLimit?: number;
  periodStatus?: 'within' | 'slight_over' | 'over';
}

export interface HabitInput {
  name: string;
  subtitle?: string;
  kind: HabitKind;
  tracking_type?: TrackingType;
  target_value?: number;
  unit?: string;
  icon: string;
  color: string;
  schedule_type: ScheduleType;
  schedule_config?: ScheduleConfig;
  scheduled_time?: string | null;
  reminder_enabled?: boolean;
  reminder_time?: string | null;
  priority?: PriorityLevel;
  unit_cost?: number;
  baseline_per_period?: number;
  currency?: string;
  start_date?: string;
  sort_order?: number;
}

export interface PauseRecord {
  id: number;
  user_id?: number;
  habit_id: number | null;
  start_date: string;
  end_date: string;
  reason: string;
  created_at?: string;
}

export interface StageInfo {
  id?: string;
  code?: string;
  key?: string;
  label?: string;
  name?: string;
  minScore?: number;
  maxScore?: number;
  color: string;
  description: string;
  nextStage?: string | { code: string; name: string; minScore: number } | null;
  nextStageLabel?: string | null;
  pointsToNext?: number;
  progressPercent: number;
}

export interface WeekStripDay {
  date: string;
  score: number | null;
  label?: string;
  dayOfWeek?: number;
  isPaused?: boolean;
  completedCount?: number;
  dueCount?: number;
  hasLogs?: boolean;
}

export interface TodayHabitItem extends Habit {
  todayValue: number;
  value?: number;
  outcome?: number;
  completed?: boolean;
  isDue?: boolean;
  isPaused?: boolean;
  periodTotal?: number;
  periodLimit?: number;
  periodLabel?: string;
  periodRange?: { start: string; end: string };
  periodUsage?: PeriodUsage | null;
  limitStatus?: 'within' | 'slight_over' | 'over';
  savings?: SavingsByHabit | null;
  moneySaved?: number;
  unitsSaved?: number;
  note?: string;
  completionRate?: number;
}

export interface SavingsByHabit {
  habitId: number;
  name: string;
  icon: string;
  color: string;
  unitsSaved: number;
  moneySaved: number;
  daysTracked: number;
  currency?: string;
}

export interface SavingsSummary {
  totalSaved: number;
  currency: string;
  byHabit: SavingsByHabit[];
}

export interface TodayResponse {
  date: string;
  overallScore: number;
  weeklyDelta: number;
  stage: StageInfo;
  isPaused: boolean;
  activePauses: PauseRecord[];
  weekStrip: WeekStripDay[];
  roadHabits: TodayHabitItem[];
  limitHabits: TodayHabitItem[];
  totalSavings: number | SavingsSummary;
  unreadNotifications: number;
}

export interface BadgeStatus {
  code: string;
  title?: string;
  name?: string;
  description: string;
  icon: string;
  color?: string;
  unlocked: boolean;
  unlockedAt?: string | null;
  progress?: number;
  target?: number;
}

export interface PersonalRecords {
  highestScore?: number | { value: number; date: string | null };
  highestScoreDate?: string | null;
  bestWeekScore?: number;
  bestWeek?: string | { score: number; weekStart: string | null; weekEnd: string | null } | null;
  bestWeekAverage?: number;
  bestWeekday?: string | { weekday: number; label: string; averageScore: number } | null;
  bestWeekdayLabel?: string | null;
  totalCheckIns?: number;
  totalCheckins?: number;
  bestLimitStreak?: number | { days: number; habitId: number | null; habitName: string | null };
  totalSavings?: number | { amount: number; currency: string };
  currency?: string;
}

export interface HabitBreakdown {
  habitId: number;
  name: string;
  kind: HabitKind;
  icon: string;
  color: string;
  score: number;
  impact?: number;
  completionRate?: number;
  dueDays?: number;
  completedDays?: number;
  currentStreak?: number;
  bestStreak?: number;
  totalValue?: number;
}

export interface TrendPoint {
  date: string;
  score: number;
  label?: string;
}

export interface WeekdayAverage {
  weekday?: number;
  day?: number;
  dayIndex?: number;
  label: string;
  average?: number;
  averageScore?: number;
  score?: number;
  samples?: number;
}

export interface HeatmapDay {
  date: string;
  score: number | null;
  level?: number;
  isPaused?: boolean;
  count?: number;
}

export interface ReportsResponse {
  range?: string;
  overallScore: number;
  weeklyDelta: number;
  stage: StageInfo;
  weeklySummaryText: string;
  trendSeries: TrendPoint[];
  weekdayAverages: WeekdayAverage[];
  calendarHeatmap: HeatmapDay[];
  yearHeatmap: HeatmapDay[];
  habitBreakdowns: HabitBreakdown[];
  savings: SavingsSummary;
  badges: BadgeStatus[];
  records: PersonalRecords;
}

export interface CoachAction {
  label: string;
  type: 'create_challenge' | 'add_reminder' | 'open_pause' | 'edit_habit';
  habitId?: number;
}

export interface CoachInsight {
  id: string;
  category: 'weekly' | 'weak_day' | 'limit' | 'partial' | 'overload' | 'savings' | 'stage' | 'starter';
  severity: 'positive' | 'tip' | 'warning';
  title: string;
  body: string;
  metric?: string;
  action?: CoachAction;
}

export interface CoachResponse {
  weeklySummaryText: string;
  stage: StageInfo;
  overallScore: number;
  insights: CoachInsight[];
}

export interface Challenge {
  id: number;
  user_id?: number;
  title: string;
  description: string;
  icon: string;
  color: string;
  habit_id: number | null;
  start_date: string;
  duration_days: number;
  target_days: number;
  status: string;
  created_at?: string;
  completedCount?: number;
  completedDates?: string[];
  completedDays?: number;
  completed_days?: number;
  progressPercent?: number;
  todayCompleted?: boolean;
  logs?: Array<{ date?: string; log_date?: string; completed: number | boolean }>;
}

export interface GoalStep {
  id: number;
  goal_id: number;
  title: string;
  sort_order: number;
  completed: boolean | number;
  completed_at?: string | null;
}

export interface Goal {
  id: number;
  user_id?: number;
  title: string;
  description: string;
  icon: string;
  color: string;
  habit_id: number | null;
  target_date: string | null;
  status: string;
  created_at?: string;
  steps: GoalStep[];
  progressPercent?: number;
}

export interface NotificationItem {
  id: number;
  user_id?: number;
  type: string;
  title: string;
  body: string;
  habit_id: number | null;
  ref_key?: string | null;
  is_read: boolean | number;
  created_at: string;
}

export interface ScheduledReminder {
  id: string | number;
  habitId: number;
  habitName: string;
  title: string;
  body: string;
  triggerAtISO: string;
  date: string;
  time: string;
  kind: HabitKind;
}

export interface LogMutationResponse {
  log: {
    id?: number;
    habit_id: number;
    log_date: string;
    value: number;
    note?: string;
  };
  todaySummary: TodayResponse;
  newlyUnlockedBadges: BadgeStatus[];
  stageChanged?: {
    from?: StageInfo | string;
    to?: StageInfo | string;
  } | boolean | null;
  newStage?: StageInfo | null;
}

export interface ToastMessage {
  id: string;
  title: string;
  body?: string;
  tone?: 'success' | 'info' | 'warning' | 'error';
}
