import { getDayOfWeek } from './scheduler.js';
import type {
  ChallengeRecord,
  CoachInsight,
  CoachReport,
  GoalRecord,
  HabitLogRecord,
  HabitRecord,
  PauseRecord,
  SavingsSummary,
  ScoreSummary,
  StageInfo,
} from './types.js';

export interface CoachInput {
  habits: HabitRecord[];
  logs: HabitLogRecord[];
  pauses: PauseRecord[];
  challenges: ChallengeRecord[];
  goals: GoalRecord[];
  scoreReport: ScoreSummary;
  savings: SavingsSummary;
  stage: StageInfo;
  asOfDate: string;
  weekStartDay: number;
}

const WEEKDAY_LONG_TR = [
  'Pazar',
  'Pazartesi',
  'Salı',
  'Çarşamba',
  'Perşembe',
  'Cuma',
  'Cumartesi',
];

function formatSigned(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  const formatted = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace('.', ',');
  return rounded > 0 ? `+${formatted}` : formatted;
}

function buildWeeklySummaryText(scoreReport: ScoreSummary, activeHabitCount: number): string {
  if (activeHabitCount === 0) {
    return 'Henüz aktif alışkanlığın yok. Tek bir küçük adımla başla; Koftoro ritmini seninle birlikte kursun.';
  }

  const scoreText = formatSigned(scoreReport.overallScore);
  const deltaText = formatSigned(scoreReport.weeklyDelta);
  const sortedPos = scoreReport.habitImpacts
    .filter((h) => h.impactPoints > 0)
    .sort((a, b) => b.impactPoints - a.impactPoints);
  const sortedNeg = scoreReport.habitImpacts
    .filter((h) => h.impactPoints < 0)
    .sort((a, b) => a.impactPoints - b.impactPoints);

  const head = `Bu hafta genel skorun ${scoreText} (${deltaText} puan).`;
  const topPos = sortedPos[0];
  const topNeg = sortedNeg[0];

  if (topPos && topNeg) {
    return `${head} ${topPos.name} skorunu ${formatSigned(topPos.impactPoints)} puan yükseltti; ${topNeg.name} ${formatSigned(topNeg.impactPoints)} puan aşağı çekti.`;
  }
  if (topPos) {
    return `${head} En güçlü katkıyı ${topPos.name} (${formatSigned(topPos.impactPoints)} puan) sağladı.`;
  }
  if (topNeg) {
    return `${head} Bu hafta ${topNeg.name} (${formatSigned(topNeg.impactPoints)} puan) biraz zorladı; küçük bir adım yeterli.`;
  }
  return `${head} Dengeli bir başlangıçtayız; birkaç gün içinde trendler netleşecek.`;
}

export function generateCoachInsights(input: CoachInput): CoachReport {
  const { habits, scoreReport, savings, stage } = input;
  const activeHabits = habits.filter((h) => !Boolean(h.archived));
  const insights: CoachInsight[] = [];

  const weeklySummaryText = buildWeeklySummaryText(scoreReport, activeHabits.length);

  // 1. Starter state when no active habits exist
  if (activeHabits.length === 0) {
    insights.push({
      id: 'starter-first-habit',
      category: 'starter',
      severity: 'tip',
      title: 'Küçük başla, büyük ilerle',
      body: 'İlk olarak günde 2 dakikanı alacak tek bir alışkanlık ekle. Mükemmel değil, sürdürülebilir olan kazanır.',
      metric: '0 aktif alışkanlık',
      action: {
        label: 'Alışkanlık Ekle',
        type: 'edit_habit',
      },
    });
    return { weeklySummaryText, insights };
  }

  // 2. Weekly summary card
  insights.push({
    id: 'weekly-summary',
    category: 'weekly',
    severity: scoreReport.weeklyDelta >= 0 ? 'positive' : 'tip',
    title:
      scoreReport.weeklyDelta > 0
        ? 'Haftan yukarı yönlü'
        : scoreReport.weeklyDelta < 0
          ? 'Bu hafta hafif bir dalgalanma var'
          : 'Haftalık ritmin sabit',
    body: weeklySummaryText,
    metric: `${formatSigned(scoreReport.overallScore)} (${formatSigned(scoreReport.weeklyDelta)})`,
  });

  // 3. Stage progress / celebration
  if (stage.nextStage) {
    if (stage.pointsToNext <= 15) {
      insights.push({
        id: 'stage-almost-there',
        category: 'stage',
        severity: 'positive',
        title: `${stage.nextStage.name} aşamasına çok yakınsın`,
        body: `Sadece ${stage.pointsToNext} puan sonra ${stage.nextStage.name} seviyesine geçiyorsun. Yarınki en kolay alışkanlığınla devam et.`,
        metric: `${stage.pointsToNext} puan kaldı`,
      });
    } else {
      insights.push({
        id: 'stage-progress',
        category: 'stage',
        severity: 'tip',
        title: `Şu anki aşaman: ${stage.name}`,
        body: stage.description,
        metric: `%${stage.progressPercent} ilerleme`,
      });
    }
  } else {
    insights.push({
      id: 'stage-mastery',
      category: 'stage',
      severity: 'positive',
      title: 'Ustalık seviyesindesin',
      body: 'Tutarlılığın harika. Enerjini korumak için ara sıra dinlenme molası vermekten çekinme.',
      metric: `${formatSigned(scoreReport.overallScore)} puan`,
      action: {
        label: 'Mola Planla',
        type: 'open_pause',
      },
    });
  }

  // 4. Weak weekday detection
  const weekdayStats: Array<{ sum: number; count: number }> = Array.from({ length: 7 }, () => ({
    sum: 0,
    count: 0,
  }));
  for (const pt of scoreReport.dailyScores) {
    if (pt.paused || pt.dueCount === 0) continue;
    const dow = getDayOfWeek(pt.date);
    weekdayStats[dow].sum += pt.score;
    weekdayStats[dow].count += 1;
  }
  const eligibleWeekdays = weekdayStats
    .map((stat, dow) => ({
      dow,
      count: stat.count,
      avg: stat.count > 0 ? Math.round(stat.sum / stat.count) : 0,
    }))
    .filter((w) => w.count >= 2);

  if (eligibleWeekdays.length >= 3) {
    eligibleWeekdays.sort((a, b) => a.avg - b.avg);
    const weakest = eligibleWeekdays[0];
    const strongest = eligibleWeekdays[eligibleWeekdays.length - 1];
    if (strongest.avg - weakest.avg >= 12) {
      insights.push({
        id: `weak-day-${weakest.dow}`,
        category: 'weak_day',
        severity: 'tip',
        title: `${WEEKDAY_LONG_TR[weakest.dow]} günleri biraz daha zor`,
        body: `${WEEKDAY_LONG_TR[weakest.dow]} ortalama skorun ${formatSigned(weakest.avg)}, ${WEEKDAY_LONG_TR[strongest.dow]} ise ${formatSigned(strongest.avg)}. O günler için daha hafif bir hatırlatıcı ya da küçük hedef deneyebilirsin.`,
        metric: `${WEEKDAY_LONG_TR[weakest.dow]}: ${formatSigned(weakest.avg)}`,
        action: {
          label: 'Hatırlatıcı Ekle',
          type: 'add_reminder',
        },
      });
    }
  }

  const findSummary = (habitId: number) =>
    scoreReport.perHabitScores.find((s) => s.habitId === habitId);

  // 5. Limit habit coaching (forgiving slight-over vs far-over)
  for (const habit of activeHabits) {
    if (habit.kind !== 'less') continue;
    const summary = findSummary(habit.id);
    if (!summary) continue;

    if (summary.farOverDays >= 2) {
      insights.push({
        id: `limit-far-${habit.id}`,
        category: 'limit',
        severity: 'warning',
        title: `${habit.name} sınırını birkaç kez aştın`,
        body: 'Suçluluk yok — sadece stratejiyi yumuşatalım. Kısa bir 7 günlük meydan okuma ya da biraz daha gerçekçi bir sınır denemek işe yarar.',
        metric: `${summary.farOverDays} gün aşım`,
        action: {
          label: 'Meydan Okuma Başlat',
          type: 'create_challenge',
          habitId: habit.id,
        },
      });
      break;
    }

    if (summary.slightOverDays >= 1) {
      insights.push({
        id: `limit-slight-${habit.id}`,
        category: 'limit',
        severity: 'tip',
        title: `${habit.name}: biraz aşmak da sorun değil`,
        body: 'Küçük aşımlar skorunu sıfırlamaz, sadece hafifçe uyarır. Yarın yeniden sınırın içinde kalarak ritmi kolayca toparlayabilirsin.',
        metric: `${summary.slightOverDays} hafif aşım`,
        action: {
          label: 'Düzenle',
          type: 'edit_habit',
          habitId: habit.id,
        },
      });
      break;
    }
  }

  // 6. Partial credit celebration ("yarım da sayılır")
  const partialHabit = activeHabits
    .map((h) => ({ habit: h, summary: findSummary(h.id) }))
    .filter((item): item is { habit: HabitRecord; summary: NonNullable<typeof item.summary> } => Boolean(item.summary && item.summary.partialDays >= 2))
    .sort((a, b) => b.summary.partialDays - a.summary.partialDays)[0];

  if (partialHabit) {
    insights.push({
      id: `partial-${partialHabit.habit.id}`,
      category: 'partial',
      severity: 'positive',
      title: 'Kısmi adımlar da sayılıyor',
      body: `${partialHabit.habit.name} için ${partialHabit.summary.partialDays} kez yarım/kısmi tamamlama yaptın. Hiç yapmamaktansa biraz yapmak tutarlılığını canlı tutar.`,
      metric: `${partialHabit.summary.partialDays} kısmi gün`,
    });
  }

  // 7. Overload / pause suggestion
  const dailyActiveCount = activeHabits.filter((h) => h.schedule_type === 'daily').length;
  const veryHighCount = activeHabits.filter((h) => h.priority === 'very_high').length;
  if (dailyActiveCount >= 7 || veryHighCount >= 4 || scoreReport.overallScore <= -20) {
    insights.push({
      id: 'overload-simplify',
      category: 'overload',
      severity: 'warning',
      title: 'Yükünü biraz hafifletmek ister misin?',
      body:
        scoreReport.overallScore <= -20
          ? 'Yoğun bir dönemden geçiyor olabilirsin. Kısa bir mola tanımlayarak skorunu koruyabilir ve hazır olduğunda dönebilirsin.'
          : `${activeHabits.length} aktif alışkanlığın var. En önemli 2–3 alışkanlığa odaklanmak sürdürülebilirliği ciddi şekilde artırır.`,
      metric: `${activeHabits.length} alışkanlık`,
      action: {
        label: 'Mola Ver',
        type: 'open_pause',
      },
    });
  }

  // 8. Savings encouragement
  if (savings.totalSaved > 0) {
    const topSaving = savings.byHabit[0];
    insights.push({
      id: 'savings-highlight',
      category: 'savings',
      severity: 'positive',
      title: `${savings.totalSaved.toLocaleString('tr-TR')} ${savings.currency} cepte kaldı`,
      body: topSaving
        ? `Özellikle ${topSaving.name} alışkanlığında azalma sağlayarak ${topSaving.moneySaved.toLocaleString('tr-TR')} ${savings.currency} tasarruf ettin.`
        : 'Azaltma alışkanlıkların bütçene doğrudan katkı sağlıyor.',
      metric: `${savings.totalSaved.toLocaleString('tr-TR')} ${savings.currency}`,
    });
  }

  // 9. Reminder suggestion for struggling habit without reminders
  const reminderCandidate = activeHabits.find((h) => {
    const summary = findSummary(h.id);
    return !Boolean(h.reminder_enabled) && summary && summary.score < 20 && summary.activeDays >= 3;
  });
  if (reminderCandidate) {
    const candidateSummary = findSummary(reminderCandidate.id)!;
    insights.push({
      id: `reminder-nudge-${reminderCandidate.id}`,
      category: 'weekly',
      severity: 'tip',
      title: `${reminderCandidate.name} için hatırlatıcı ekleyelim mi?`,
      body: 'Bu alışkanlık için nazik bir günlük hatırlatma unutmayı azaltıp skorunu yukarı çekebilir.',
      metric: `${formatSigned(candidateSummary.score)} puan`,
      action: {
        label: 'Hatırlatıcı Ekle',
        type: 'add_reminder',
        habitId: reminderCandidate.id,
      },
    });
  }

  return {
    weeklySummaryText,
    insights,
  };
}
