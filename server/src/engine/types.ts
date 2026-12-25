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

export interface HabitRecord {
  id: number;
  user_id: number;
  name: string;
  subtitle?: string | null;
  kind: HabitKind;
  tracking_type: TrackingType;
  target_value: number;
  unit?: string | null;
  icon?: string | null;
  color?: string | null;
  schedule_type: ScheduleType;
  schedule_config: ScheduleConfig | string | null;
  scheduled_time?: string | null;
  reminder_enabled: number | boolean;
  reminder_time?: string | null;
  priority: PriorityLevel;
  unit_cost: number;
  baseline_per_period: number;
  currency: string;
  start_date: string;
  sort_order: number;
  archived: number | boolean;
  created_at?: string;
  updated_at?: string;
}

export interface HabitLogRecord {
  id: number;
  habit_id: number;
  user_id: number;
  log_date: string;
  value: number;
  note?: string | null;
  updated_at?: string;
}

export interface PauseRecord {
  id: number;
  user_id: number;
  habit_id: number | null;
  start_date: string;
  end_date: string;
  reason?: string | null;
  created_at?: string;
}

export interface ChallengeLogEntry {
  log_date: string;
  completed: number | boolean;
}

export interface ChallengeRecord {
  id: number;
  user_id: number;
  title: string;
  description?: string | null;
  icon?: string | null;
  color?: string | null;
  habit_id?: number | null;
  start_date: string;
  duration_days: number;
  target_days: number;
  status: string;
  created_at?: string;
  completed_days?: number;
  logs?: ChallengeLogEntry[];
}

export interface GoalStepRecord {
  id?: number;
  goal_id?: number;
  title: string;
  sort_order?: number;
  completed: number | boolean;
  completed_at?: string | null;
}

export interface GoalRecord {
  id: number;
  user_id: number;
  title: string;
  description?: string | null;
  icon?: string | null;
  color?: string | null;
  habit_id?: number | null;
  target_date?: string | null;
  status: string;
  created_at?: string;
  steps?: GoalStepRecord[];
}

export type DayEvaluationStatus =
  | 'done'
  | 'partial'
  | 'missed'
  | 'over_slight'
  | 'over_far'
  | 'paused'
  | 'not_due'
  | 'pending';

export interface DayEvaluation {
  date: string;
  due: boolean;
  paused: boolean;
  value: number;
  target: number;
  periodTotal?: number;
  periodStart?: string;
  periodEnd?: string;
  periodClosed?: boolean;
  status: DayEvaluationStatus;
  outcome: number | null;
}

export interface HabitScoreSummary {
  habitId: number;
  name: string;
  kind: HabitKind;
  priority: PriorityLevel;
  weight: number;
  score: number;
  weeklyDelta: number;
  impact: number;
  activeDays: number;
  dueDays: number;
  completedDays: number;
  partialDays: number;
  missedDays: number;
  slightOverDays: number;
  farOverDays: number;
  pausedDays: number;
  currentStreak: number;
  bestStreak: number;
  completionRate: number;
  latestOutcome: number | null;
  periodTotal: number;
  periodStart: string;
  periodEnd: string;
  evaluations: DayEvaluation[];
  scoreHistory: Record<string, number>;
}

export interface HabitImpact {
  habitId: number;
  name: string;
  kind: HabitKind;
  icon: string | null;
  color: string | null;
  score: number;
  weeklyDelta: number;
  impact: number;
  impactPoints: number;
  weight: number;
}

export interface WeekStripDay {
  date: string;
  weekday: number;
  label: string;
  score: number | null;
  delta: number | null;
  isPaused: boolean;
  dueCount: number;
  completedCount: number;
  status: 'great' | 'good' | 'neutral' | 'low' | 'poor' | 'paused' | 'empty';
}

export interface DailyScorePoint {
  date: string;
  score: number;
  dueCount: number;
  completedCount: number;
  paused: boolean;
}

export interface ScoreSummary {
  overallScore: number;
  weeklyDelta: number;
  perHabitScores: HabitScoreSummary[];
  habitImpacts: HabitImpact[];
  dailyScores: DailyScorePoint[];
  weekStrip: WeekStripDay[];
}

export type StageKey = 'intention' | 'spark' | 'rhythm' | 'flow' | 'balance' | 'mastery';

export interface StageInfo {
  code: StageKey;
  key: StageKey;
  name: string;
  minScore: number;
  maxScore: number;
  score: number;
  color: string;
  description: string;
  nextStage: {
    code: StageKey;
    key: StageKey;
    name: string;
    minScore: number;
  } | null;
  pointsToNext: number;
  progressPercent: number;
}

export type BadgeCategory =
  | 'consistency'
  | 'milestone'
  | 'limit'
  | 'savings'
  | 'challenge'
  | 'goal'
  | 'balance';

export interface BadgeStatus {
  code: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  category: BadgeCategory;
  unlocked: boolean;
  progress: number;
  target: number;
  progressPercent: number;
}

export interface BadgeEvaluationResult {
  badges: BadgeStatus[];
  newlyUnlocked: BadgeStatus[];
  newlyUnlockedCodes: string[];
}

export interface PersonalRecords {
  highestScore: {
    value: number;
    date: string | null;
  };
  bestWeek: {
    score: number;
    weekStart: string | null;
    weekEnd: string | null;
  };
  bestWeekday: {
    weekday: number;
    label: string;
    averageScore: number;
  } | null;
  totalCheckIns: number;
  bestLimitStreak: {
    days: number;
    habitId: number | null;
    habitName: string | null;
  };
  totalSavings: {
    amount: number;
    currency: string;
  };
}

export type CoachInsightCategory =
  | 'weekly'
  | 'weak_day'
  | 'limit'
  | 'partial'
  | 'overload'
  | 'savings'
  | 'stage'
  | 'starter';

export type CoachInsightSeverity = 'positive' | 'tip' | 'warning';

export type CoachActionType =
  | 'create_challenge'
  | 'add_reminder'
  | 'open_pause'
  | 'edit_habit';

export interface CoachInsight {
  id: string;
  category: CoachInsightCategory;
  severity: CoachInsightSeverity;
  title: string;
  body: string;
  metric: string;
  action?: {
    label: string;
    type: CoachActionType;
    habitId?: number;
  };
}

export interface CoachReport {
  weeklySummaryText: string;
  insights: CoachInsight[];
}

export interface SavingsByHabit {
  habitId: number;
  name: string;
  icon: string | null;
  color: string | null;
  unitsSaved: number;
  moneySaved: number;
  daysTracked: number;
}

export interface SavingsSummary {
  totalSaved: number;
  currency: string;
  byHabit: SavingsByHabit[];
}

export interface UpcomingReminder {
  id: string;
  habitId: number;
  habitName: string;
  title: string;
  body: string;
  triggerAtISO: string;
  date: string;
  time: string;
  kind: HabitKind;
}
