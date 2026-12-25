import { getDayOfWeek } from './scheduler.js';
import { clamp } from './scoring.js';
import type {
  BadgeCategory,
  BadgeEvaluationResult,
  BadgeStatus,
  ChallengeRecord,
  GoalRecord,
  HabitLogRecord,
  HabitRecord,
  PauseRecord,
  PersonalRecords,
  SavingsSummary,
  ScoreSummary,
  StageInfo,
  StageKey,
} from './types.js';

interface StageDefinition {
  key: StageKey;
  name: string;
  minScore: number;
  maxScore: number;
  color: string;
  description: string;
}

export const STAGES: StageDefinition[] = [
  {
    key: 'intention',
    name: 'Niyet',
    minScore: -100,
    maxScore: -20,
    color: '#94a3b8',
    description: 'Başlangıç niyetin burada. Küçük ve kolay adımlarla yeniden ivme kazanabilirsin.',
  },
  {
    key: 'spark',
    name: 'Kıvılcım',
    minScore: -19,
    maxScore: 14,
    color: '#f59e0b',
    description: 'İlk kıvılcım çaktı! Her küçük tamamlama seni ileri taşıyor.',
  },
  {
    key: 'rhythm',
    name: 'Ritim',
    minScore: 15,
    maxScore: 39,
    color: '#38bdf8',
    description: 'Alışkanlıkların bir ritim yakaladı. Ara sıra aksasa da yönün yukarı.',
  },
  {
    key: 'flow',
    name: 'Akış',
    minScore: 40,
    maxScore: 64,
    color: '#10b981',
    description: 'Güzel bir akıştasın. Çoğu gün doğal ve zahmetsiz ilerliyor.',
  },
  {
    key: 'balance',
    name: 'Denge',
    minScore: 65,
    maxScore: 84,
    color: '#14c38e',
    description: 'Harika bir denge kurdun. Bir günü kaçırsan bile temel sağlam.',
  },
  {
    key: 'mastery',
    name: 'Ustalık',
    minScore: 85,
    maxScore: 100,
    color: '#a855f7',
    description: 'Alışkanlıkların kimliğinin bir parçası oldu. İstikrarlı ustalığın tadını çıkar.',
  },
];

const WEEKDAY_LONG_TR = [
  'Pazar',
  'Pazartesi',
  'Salı',
  'Çarşamba',
  'Perşembe',
  'Cuma',
  'Cumartesi',
];

export function getStageForScore(score: number): StageInfo {
  const s = Math.round(clamp(Number(score) || 0, -100, 100));
  let index = STAGES.findIndex((st) => s >= st.minScore && s <= st.maxScore);
  if (index === -1) {
    index = s < -20 ? 0 : STAGES.length - 1;
  }

  const current = STAGES[index];
  const next = index < STAGES.length - 1 ? STAGES[index + 1] : null;
  const span = current.maxScore - current.minScore;
  const progressPercent = next
    ? Math.round(clamp(((s - current.minScore) / (span + 1)) * 100, 0, 100))
    : 100;
  const pointsToNext = next ? Math.max(0, next.minScore - s) : 0;

  return {
    code: current.key,
    key: current.key,
    name: current.name,
    minScore: current.minScore,
    maxScore: current.maxScore,
    score: s,
    color: current.color,
    description: current.description,
    nextStage: next
      ? {
          code: next.key,
          key: next.key,
          name: next.name,
          minScore: next.minScore,
        }
      : null,
    pointsToNext,
    progressPercent,
  };
}

interface BadgeDefinition {
  code: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  category: BadgeCategory;
  target: number;
  getProgress: () => number;
}

export function evaluateBadges(
  habits: HabitRecord[],
  logs: HabitLogRecord[],
  _pauses: PauseRecord[],
  challenges: ChallengeRecord[],
  goals: GoalRecord[],
  scoreReport: ScoreSummary,
  savings: SavingsSummary,
  unlockedCodes: string[] = [],
): BadgeEvaluationResult {
  const previouslyUnlocked = new Set(unlockedCodes);

  const positiveCheckIns = logs.filter((l) => Number(l.value) > 0).length;

  let highestScoreEver = scoreReport.overallScore;
  for (const pt of scoreReport.dailyScores) {
    if (pt.score > highestScoreEver) highestScoreEver = pt.score;
  }

  let bestLimitStreak = 0;
  for (const habit of habits) {
    if (habit.kind !== 'less') continue;
    const summary = scoreReport.perHabitScores.find((s) => s.habitId === habit.id);
    if (summary && summary.bestStreak > bestLimitStreak) {
      bestLimitStreak = summary.bestStreak;
    }
  }

  const completedChallenges = challenges.filter((c) => {
    if (c.status === 'completed') return true;
    const doneDays =
      c.completed_days ??
      (c.logs ? c.logs.filter((l) => Boolean(l.completed)).length : 0);
    return doneDays >= Math.max(1, c.target_days || c.duration_days);
  }).length;

  const completedGoals = goals.filter((g) => {
    if (g.status === 'completed') return true;
    if (g.steps && g.steps.length > 0 && g.steps.every((st) => Boolean(st.completed))) {
      return true;
    }
    return false;
  }).length;

  const completedGoalSteps = goals.reduce(
    (sum, g) => sum + (g.steps ? g.steps.filter((st) => Boolean(st.completed)).length : 0),
    0,
  );

  const definitions: BadgeDefinition[] = [
    {
      code: 'first_step',
      name: 'İlk Adım',
      description: 'İlk alışkanlık kaydını tamamladın.',
      icon: 'footprints',
      color: '#10b981',
      category: 'milestone',
      target: 1,
      getProgress: () => positiveCheckIns,
    },
    {
      code: 'week_in_motion',
      name: 'Hareketli Hafta',
      description: 'Toplam 7 alışkanlık kaydı tamamladın.',
      icon: 'flame',
      color: '#f59e0b',
      category: 'milestone',
      target: 7,
      getProgress: () => positiveCheckIns,
    },
    {
      code: 'thirty_checkins',
      name: 'İstikrarlı Yolcu',
      description: 'Toplam 30 alışkanlık kaydı biriktirdin.',
      icon: 'compass',
      color: '#38bdf8',
      category: 'milestone',
      target: 30,
      getProgress: () => positiveCheckIns,
    },
    {
      code: 'hundred_checkins',
      name: 'Yüzlük Kulüp',
      description: '100 kez kendine verdiğin sözü tuttun.',
      icon: 'award',
      color: '#a855f7',
      category: 'milestone',
      target: 100,
      getProgress: () => positiveCheckIns,
    },
    {
      code: 'stage_rhythm',
      name: 'Ritim Yakalandı',
      description: 'Tutarlılık skorunda Ritim (+15) aşamasına ulaştın.',
      icon: 'activity',
      color: '#38bdf8',
      category: 'consistency',
      target: 15,
      getProgress: () => Math.max(0, highestScoreEver),
    },
    {
      code: 'stage_flow',
      name: 'Akış Hali',
      description: 'Tutarlılık skorunda Akış (+40) aşamasına ulaştın.',
      icon: 'waves',
      color: '#10b981',
      category: 'consistency',
      target: 40,
      getProgress: () => Math.max(0, highestScoreEver),
    },
    {
      code: 'stage_balance',
      name: 'İç Denge',
      description: 'Tutarlılık skorunda Denge (+65) aşamasına ulaştın.',
      icon: 'scale',
      color: '#14c38e',
      category: 'balance',
      target: 65,
      getProgress: () => Math.max(0, highestScoreEver),
    },
    {
      code: 'stage_mastery',
      name: 'Ustalık Yolu',
      description: 'Tutarlılık skorunda Ustalık (+85) aşamasına ulaştın.',
      icon: 'crown',
      color: '#eab308',
      category: 'consistency',
      target: 85,
      getProgress: () => Math.max(0, highestScoreEver),
    },
    {
      code: 'limit_keeper',
      name: 'Sınır Koruyucusu',
      description: 'Bir azaltma alışkanlığında 7 gün sınırı aşmadın.',
      icon: 'shield',
      color: '#22c55e',
      category: 'limit',
      target: 7,
      getProgress: () => bestLimitStreak,
    },
    {
      code: 'smart_saver',
      name: 'Akıllı Tasarruf',
      description: 'Azaltma alışkanlıklarınla 250 birim tasarruf ettin.',
      icon: 'piggy-bank',
      color: '#14b8a6',
      category: 'savings',
      target: 250,
      getProgress: () => Math.floor(savings.totalSaved),
    },
    {
      code: 'challenge_finisher',
      name: 'Meydan Okuyucu',
      description: 'İlk meydan okumanı başarıyla tamamladın.',
      icon: 'trophy',
      color: '#f97316',
      category: 'challenge',
      target: 1,
      getProgress: () => completedChallenges,
    },
    {
      code: 'goal_achiever',
      name: 'Hedef Avcısı',
      description: 'Bir hedefi veya 3 hedef adımını tamamladın.',
      icon: 'target',
      color: '#ec4899',
      category: 'goal',
      target: 1,
      getProgress: () => (completedGoals >= 1 || completedGoalSteps >= 3 ? 1 : 0),
    },
  ];

  const badges: BadgeStatus[] = [];
  const newlyUnlocked: BadgeStatus[] = [];
  const newlyUnlockedCodes: string[] = [];

  for (const def of definitions) {
    const rawProgress = Math.max(0, def.getProgress());
    const metNow = rawProgress >= def.target;
    const unlocked = metNow || previouslyUnlocked.has(def.code);
    const progressPercent = unlocked
      ? 100
      : Math.round(clamp((rawProgress / def.target) * 100, 0, 99));

    const badge: BadgeStatus = {
      code: def.code,
      name: def.name,
      description: def.description,
      icon: def.icon,
      color: def.color,
      category: def.category,
      unlocked,
      progress: unlocked ? Math.max(rawProgress, def.target) : rawProgress,
      target: def.target,
      progressPercent,
    };

    badges.push(badge);
    if (metNow && !previouslyUnlocked.has(def.code)) {
      newlyUnlocked.push(badge);
      newlyUnlockedCodes.push(def.code);
    }
  }

  return {
    badges,
    newlyUnlocked,
    newlyUnlockedCodes,
  };
}

export function computePersonalRecords(
  habits: HabitRecord[],
  logs: HabitLogRecord[],
  scoreReport: ScoreSummary,
  savings: SavingsSummary,
): PersonalRecords {
  // 1. Highest score
  let highestScoreValue = scoreReport.dailyScores.length > 0 ? -101 : 0;
  let highestScoreDate: string | null = null;
  for (const pt of scoreReport.dailyScores) {
    if (pt.score >= highestScoreValue) {
      highestScoreValue = pt.score;
      highestScoreDate = pt.date;
    }
  }
  if (scoreReport.dailyScores.length === 0) {
    highestScoreValue = scoreReport.overallScore;
  }

  // 2. Best 7-day rolling window
  let bestWeekScore = -101;
  let bestWeekStart: string | null = null;
  let bestWeekEnd: string | null = null;
  const ds = scoreReport.dailyScores;
  if (ds.length >= 7) {
    let windowSum = 0;
    for (let i = 0; i < ds.length; i += 1) {
      windowSum += ds[i].score;
      if (i >= 7) {
        windowSum -= ds[i - 7].score;
      }
      if (i >= 6) {
        const avg = Math.round(windowSum / 7);
        if (avg > bestWeekScore) {
          bestWeekScore = avg;
          bestWeekStart = ds[i - 6].date;
          bestWeekEnd = ds[i].date;
        }
      }
    }
  } else if (ds.length > 0) {
    const avg = Math.round(ds.reduce((acc, p) => acc + p.score, 0) / ds.length);
    bestWeekScore = avg;
    bestWeekStart = ds[0].date;
    bestWeekEnd = ds[ds.length - 1].date;
  } else {
    bestWeekScore = 0;
  }

  // 3. Best weekday average
  const weekdayBuckets: Array<{ sum: number; count: number }> = Array.from({ length: 7 }, () => ({
    sum: 0,
    count: 0,
  }));
  for (const pt of ds) {
    if (pt.paused) continue;
    const dow = getDayOfWeek(pt.date);
    weekdayBuckets[dow].sum += pt.score;
    weekdayBuckets[dow].count += 1;
  }
  let bestWeekday: PersonalRecords['bestWeekday'] = null;
  for (let dow = 0; dow < 7; dow += 1) {
    const bucket = weekdayBuckets[dow];
    if (bucket.count === 0) continue;
    const avg = Math.round(bucket.sum / bucket.count);
    if (!bestWeekday || avg > bestWeekday.averageScore) {
      bestWeekday = {
        weekday: dow,
        label: WEEKDAY_LONG_TR[dow],
        averageScore: avg,
      };
    }
  }

  // 4. Total check-ins
  const totalCheckIns = logs.filter((l) => Number(l.value) > 0).length;

  // 5. Best limit streak
  let bestLimitStreak: PersonalRecords['bestLimitStreak'] = {
    days: 0,
    habitId: null,
    habitName: null,
  };
  for (const habit of habits) {
    if (habit.kind !== 'less') continue;
    const summary = scoreReport.perHabitScores.find((s) => s.habitId === habit.id);
    if (summary && summary.bestStreak > bestLimitStreak.days) {
      bestLimitStreak = {
        days: summary.bestStreak,
        habitId: habit.id,
        habitName: habit.name,
      };
    }
  }

  return {
    highestScore: {
      value: highestScoreValue,
      date: highestScoreDate,
    },
    bestWeek: {
      score: bestWeekScore,
      weekStart: bestWeekStart,
      weekEnd: bestWeekEnd,
    },
    bestWeekday,
    totalCheckIns,
    bestLimitStreak,
    totalSavings: {
      amount: savings.totalSaved,
      currency: savings.currency,
    },
  };
}
