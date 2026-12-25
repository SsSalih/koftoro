import React, { useMemo } from 'react';
import {
  AlertTriangle,
  Bell,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Minus,
  PauseCircle,
  Pencil,
  Plus,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { HabitIcon } from '../components/HabitIcon';
import {
  addDaysLocal,
  formatDateHeaderTR,
  formatDateShortTR,
  formatMoneyTR,
  getScoreColor,
  getTodayStr,
  parseLocalDate,
  TR_WEEKDAYS_SHORT,
} from '../lib/date';
import type { Habit, TodayHabitItem, TodayResponse } from '../types';

interface TodayScreenProps {
  data: TodayResponse | null;
  loading: boolean;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  onToggleHabit: (habit: TodayHabitItem) => Promise<void>;
  onIncrementHabit: (habit: TodayHabitItem, delta: number) => Promise<void>;
  onSetHabitValue: (habit: TodayHabitItem, value: number) => Promise<void>;
  onAddHabit: (defaultKind?: 'more' | 'less') => void;
  onEditHabit: (habit: Habit) => void;
  onOpenNotifications: () => void;
  onOpenPauses: () => void;
}

export const TodayScreen: React.FC<TodayScreenProps> = ({
  data,
  loading,
  selectedDate,
  onSelectDate,
  onToggleHabit,
  onIncrementHabit,
  onSetHabitValue,
  onAddHabit,
  onEditHabit,
  onOpenNotifications,
  onOpenPauses,
}) => {
  const todayStr = getTodayStr();
  const isToday = selectedDate === todayStr;

  const totalSavingsValue = useMemo(() => {
    if (!data) return 0;
    if (typeof data.totalSavings === 'number') return data.totalSavings;
    return data.totalSavings?.totalSaved || 0;
  }, [data]);

  const savingsCurrency = useMemo(() => {
    if (!data || typeof data.totalSavings === 'number') return '₺';
    return data.totalSavings?.currency || '₺';
  }, [data]);

  const roadHabits = data?.roadHabits || [];
  const limitHabits = data?.limitHabits || [];

  const completedRoadCount = roadHabits.filter(
    (h) => (h.todayValue ?? h.value ?? 0) >= Math.max(1, h.target_value || 1),
  ).length;

  const overallScore = data?.overallScore ?? 0;
  const weeklyDelta = data?.weeklyDelta ?? 0;
  const stage = data?.stage;

  return (
    <div className="mx-auto w-full max-w-lg px-4 pt-safe pb-24">
      {/* Top Header */}
      <header className="flex items-center justify-between pt-2 pb-3">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-9 w-9 items-center justify-center rounded-full"
            style={{
              background: 'radial-gradient(circle at 30% 25%, #3cd8a4, #14b886)',
            }}
          >
            <Check className="h-5 w-5 text-[#062016]" strokeWidth={3} />
          </div>
          <div>
            <h1 className="text-[17px] font-extrabold leading-none tracking-tight text-white">Koftoro</h1>
            <p className="mt-1 text-[11px] font-medium text-[#9aa1ad]">{formatDateShortTR(selectedDate)}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onAddHabit('more')}
            className="flex items-center gap-1 rounded-full bg-[#14c38e] px-3 py-1.5 text-xs font-bold text-[#062016] shadow-md shadow-[#14c38e]/20 transition hover:bg-[#10b981]"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2.8} />
            Alışkanlık
          </button>

          <button
            onClick={onOpenNotifications}
            className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[#2a2e36] bg-[#1b1e23] text-[#d1d5db] hover:border-[#14c38e]/50 hover:text-white"
            aria-label="Bildirimler"
          >
            <Bell className="h-[18px] w-[18px]" />
            {(data?.unreadNotifications || 0) > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#ef4444] px-1 text-[9px] font-bold text-white">
                {data!.unreadNotifications > 9 ? '9+' : data!.unreadNotifications}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Score & Stage Hero Card */}
      <section className="rounded-3xl border border-[#2a2e36] bg-[#1b1e23] p-4 shadow-xl">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8e95a3]">
              Tutarlılık Skoru
            </p>
            <div className="mt-1 flex items-baseline gap-2.5">
              <span
                className="text-3xl font-extrabold tabular-nums tracking-tight"
                style={{ color: getScoreColor(overallScore) }}
              >
                {overallScore > 0 ? `+${overallScore}` : overallScore}
              </span>
              <span
                className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  weeklyDelta >= 0
                    ? 'bg-[#14c38e]/16 text-[#5ee6b8]'
                    : 'bg-[#f97316]/16 text-[#fdb077]'
                }`}
              >
                {weeklyDelta >= 0 ? (
                  <TrendingUp className="h-3 w-3" />
                ) : (
                  <TrendingDown className="h-3 w-3" />
                )}
                {weeklyDelta >= 0 ? `+${weeklyDelta}` : weeklyDelta} hf
              </span>
            </div>
          </div>

          <div className="flex flex-col items-end gap-1.5">
            {stage && (
              <span
                className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold"
                style={{
                  backgroundColor: `${stage.color}22`,
                  borderColor: `${stage.color}55`,
                  color: stage.color,
                }}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: stage.color }} />
                {stage.name || stage.label}
              </span>
            )}
            {totalSavingsValue > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5ee6b8]">
                <Wallet className="h-3 w-3" />
                {formatMoneyTR(totalSavingsValue, savingsCurrency)} tasarruf
              </span>
            )}
          </div>
        </div>

        {/* Date Selector Row */}
        <div className="mt-3.5 flex items-center justify-between border-t border-[#262a31] pt-3">
          <button
            onClick={() => onSelectDate(addDaysLocal(selectedDate, -1))}
            className="rounded-lg p-1.5 text-[#9aa1ad] hover:bg-[#242830] hover:text-white"
            aria-label="Önceki gün"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-2">
            <Calendar className="h-3.5 w-3.5 text-[#14c38e]" />
            <span className="text-sm font-bold text-white">{formatDateHeaderTR(selectedDate)}</span>
            {!isToday && (
              <button
                onClick={() => onSelectDate(todayStr)}
                className="rounded-full bg-[#14c38e]/16 px-2 py-0.5 text-[10px] font-bold text-[#14c38e]"
              >
                Bugüne dön
              </button>
            )}
          </div>

          <button
            onClick={() => onSelectDate(addDaysLocal(selectedDate, 1))}
            className="rounded-lg p-1.5 text-[#9aa1ad] hover:bg-[#242830] hover:text-white"
            aria-label="Sonraki gün"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* Week Strip (red-to-green fill per day) */}
        {data?.weekStrip && data.weekStrip.length > 0 && (
          <div className="mt-3 grid grid-cols-7 gap-1.5">
            {data.weekStrip.map((day) => {
              const d = parseLocalDate(day.date);
              const dowLabel = TR_WEEKDAYS_SHORT[d.getDay()];
              const isSelected = day.date === selectedDate;
              const isFuture = day.date > todayStr;
              const scoreColor = day.isPaused ? '#6366f1' : getScoreColor(day.score);

              return (
                <button
                  key={day.date}
                  onClick={() => onSelectDate(day.date)}
                  className={`flex flex-col items-center rounded-2xl border py-2 transition ${
                    isSelected
                      ? 'border-[#14c38e] bg-[#14c38e]/14 ring-1 ring-[#14c38e]/50'
                      : 'border-[#262a31] bg-[#14171b] hover:border-[#373d47]'
                  }`}
                >
                  <span className={`text-[10px] font-semibold ${isSelected ? 'text-[#14c38e]' : 'text-[#8e95a3]'}`}>
                    {dowLabel}
                  </span>
                  <span className={`mt-0.5 text-xs font-bold ${isFuture ? 'text-[#6e7582]' : 'text-white'}`}>
                    {d.getDate()}
                  </span>
                  <div
                    className="mt-1.5 h-2 w-7 rounded-full"
                    style={{
                      backgroundColor: isFuture ? '#252932' : scoreColor,
                      opacity: day.score === null && !day.isPaused ? 0.35 : 0.92,
                    }}
                  />
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Paused banner */}
      {data?.isPaused && (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-indigo-400/35 bg-indigo-500/12 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <PauseCircle className="h-5 w-5 shrink-0 text-indigo-300" />
            <div>
              <p className="text-xs font-bold text-indigo-200">Mola Aktif — Skorun Korunuyor</p>
              <p className="text-[11px] text-indigo-200/80">
                {data.activePauses?.[0]?.reason || 'Tatil / Hastalık Molası'}
              </p>
            </div>
          </div>
          <button
            onClick={onOpenPauses}
            className="shrink-0 rounded-lg bg-indigo-400/20 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-200 hover:bg-indigo-400/30"
          >
            Yönet
          </button>
        </div>
      )}

      {/* Loading skeleton */}
      {loading && !data && (
        <div className="mt-6 space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-3xl bg-[#1b1e23]" />
          ))}
        </div>
      )}

      {/* THE ROAD (More habits vertical chronological timeline) */}
      <section className="mt-6">
        <div className="mb-3 flex items-center justify-between px-1">
          <h2 className="text-sm font-bold text-white">Yol</h2>
          <span className="text-xs font-semibold text-[#9aa1ad]">
            {completedRoadCount}/{roadHabits.length} tamamlandı
          </span>
        </div>

        {roadHabits.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[#2f3540] bg-[#16191e] px-5 py-8 text-center">
            <p className="text-sm font-semibold text-[#d1d5db]">Bu gün için planlanmış durak yok</p>
            <p className="mt-1 text-xs text-[#6e7582]">
              Yeni bir alışkanlık ekleyerek yolunu şekillendirebilirsin.
            </p>
            <button
              onClick={() => onAddHabit('more')}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#14c38e] px-4 py-2 text-xs font-bold text-[#062016]"
            >
              <Plus className="h-3.5 w-3.5" />
              Alışkanlık Ekle
            </button>
          </div>
        ) : (
          <div className="relative">
            {/* Vertical Road Rail */}
            <div
              className="pointer-events-none absolute top-7 bottom-7 left-[30px] w-[6px] rounded-full"
              style={{
                background: 'linear-gradient(180deg, rgba(127,134,153,0.45) 0%, #7f8699 12%, #7f8699 88%, rgba(127,134,153,0.3) 100%)',
              }}
            />

            <div className="space-y-3.5">
              {roadHabits.map((habit) => {
                const value = habit.todayValue ?? habit.value ?? 0;
                const target = Math.max(1, habit.target_value || 1);
                const done = value >= target;
                const partial = value > 0 && value < target;
                const pct = Math.min(100, Math.round((value / target) * 100));
                const isCheck = habit.tracking_type === 'check';

                return (
                  <div key={habit.id} className="relative flex items-start gap-3">
                    {/* Rail node icon */}
                    <button
                      type="button"
                      onClick={() => void (isCheck ? onToggleHabit(habit) : onIncrementHabit(habit, 1))}
                      className="relative z-10 mt-1 shrink-0 transition-transform active:scale-95"
                      aria-label={habit.name}
                    >
                      <HabitIcon
                        icon={habit.icon}
                        color={habit.color}
                        size={64}
                        selected={done}
                      />
                      {done && (
                        <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#0f1114] bg-[#14c38e] text-[#062016] shadow">
                          <Check className="h-3.5 w-3.5" strokeWidth={3.2} />
                        </span>
                      )}
                    </button>

                    {/* Stop Card */}
                    <div
                      className={`min-w-0 flex-1 rounded-2xl border p-3.5 transition ${
                        done
                          ? 'border-[#14c38e]/45 bg-[#14c38e]/[0.08]'
                          : partial
                            ? 'border-[#e9c837]/35 bg-[#1b1e23]'
                            : 'border-[#2a2e36] bg-[#1b1e23]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            {habit.scheduled_time && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-[#252a33] px-1.5 py-0.5 text-[10px] font-semibold text-[#b4bac4]">
                                <Clock className="h-2.5 w-2.5" />
                                {habit.scheduled_time}
                              </span>
                            )}
                            {habit.isPaused && (
                              <span className="rounded-md bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-300">
                                Molada
                              </span>
                            )}
                          </div>
                          <p
                            className={`mt-1 text-[15px] font-bold leading-snug ${
                              done ? 'text-[#72f5cb]' : 'text-white'
                            }`}
                          >
                            {habit.name}
                          </p>
                          {habit.subtitle && (
                            <p className="text-xs text-[#9aa1ad]">{habit.subtitle}</p>
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => onEditHabit(habit)}
                            className="rounded-lg p-1.5 text-[#6e7582] hover:bg-[#2a2e36] hover:text-white"
                            aria-label="Düzenle"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          {isCheck && (
                            <button
                              onClick={() => void onToggleHabit(habit)}
                              className={`flex h-9 w-9 items-center justify-center rounded-xl border transition active:scale-90 ${
                                done
                                  ? 'border-[#14c38e] bg-[#14c38e] text-[#062016]'
                                  : 'border-[#3a404c] bg-[#14171b] text-[#9aa1ad] hover:border-[#14c38e]/60'
                              }`}
                              aria-label={done ? 'Tamamlandı işaretini kaldır' : 'Tamamla'}
                            >
                              <Check className="h-4.5 w-4.5" strokeWidth={2.8} />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Stepper / Measured progress */}
                      {!isCheck && (
                        <div className="mt-3">
                          <div className="mb-1.5 flex items-center justify-between text-xs">
                            <span className="font-semibold text-[#d1d5db] tabular-nums">
                              {value} / {target} {habit.unit}
                            </span>
                            <span className={`font-bold ${done ? 'text-[#14c38e]' : 'text-[#9aa1ad]'}`}>
                              %{pct}
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-[#111317]">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: done ? '#14c38e' : partial ? '#e9c837' : '#3a404c',
                              }}
                            />
                          </div>
                          <div className="mt-2.5 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => void onIncrementHabit(habit, -1)}
                                disabled={value <= 0}
                                className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#2f3540] bg-[#14171b] text-white hover:bg-[#22262d] disabled:opacity-40"
                                aria-label="Azalt"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() => void onIncrementHabit(habit, habit.tracking_type === 'measured' && target >= 10 ? 5 : 1)}
                                className="flex h-8 items-center gap-1 rounded-xl bg-[#14c38e] px-3 text-xs font-bold text-[#062016] hover:bg-[#10b981] active:scale-95"
                              >
                                <Plus className="h-3.5 w-3.5" strokeWidth={2.8} />
                                {habit.tracking_type === 'measured' && target >= 10 ? '+5' : '+1'}
                              </button>
                            </div>

                            {!done && (
                              <button
                                onClick={() => void onSetHabitValue(habit, target)}
                                className="rounded-xl border border-[#14c38e]/40 bg-[#14c38e]/12 px-2.5 py-1.5 text-[11px] font-bold text-[#5ee6b8] hover:bg-[#14c38e]/20"
                              >
                                Tamamla
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* YOL KENARI (Limit / Less habits) */}
      <section className="mt-7">
        <div className="mb-3 flex items-center justify-between px-1">
          <div>
            <h2 className="text-sm font-bold text-white">Yol Kenarı</h2>
            <p className="text-[11px] text-[#8e95a3]">Azaltmak istediklerin · Tek dokunuşla kaydet</p>
          </div>
          <button
            onClick={() => onAddHabit('less')}
            className="text-xs font-semibold text-[#14c38e] hover:underline"
          >
            + Sınır ekle
          </button>
        </div>

        {limitHabits.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#2a2e36] bg-[#16191e] px-4 py-5 text-center text-xs text-[#6e7582]">
            Henüz azaltmak istediğin bir alışkanlık eklemedin.
          </div>
        ) : (
          <div className="space-y-2.5">
            {limitHabits.map((habit) => {
              const todayVal = habit.todayValue ?? habit.value ?? 0;
              const pu = habit.periodUsage;
              const periodTotal = pu?.used ?? habit.periodTotal ?? todayVal;
              const limit = pu?.limit ?? habit.periodLimit ?? habit.target_value ?? 0;
              const period = pu?.period || habit.schedule_config?.period || 'daily';
              const periodLabel =
                habit.periodLabel || (period === 'weekly' ? 'bu hafta' : period === 'monthly' ? 'bu ay' : 'bugün');

              const status: 'within' | 'slight_over' | 'over' = pu
                ? pu.status === 'ok'
                  ? 'within'
                  : pu.status
                : habit.limitStatus ||
                  (periodTotal <= limit
                    ? 'within'
                    : limit === 0
                      ? periodTotal <= 1
                        ? 'slight_over'
                        : 'over'
                      : periodTotal <= limit + Math.max(1, Math.ceil(limit * 0.25))
                        ? 'slight_over'
                        : 'over');

              const savedMoney = habit.savings?.moneySaved ?? habit.moneySaved ?? 0;

              const borderClass =
                status === 'within'
                  ? 'border-[#2a2e36]'
                  : status === 'slight_over'
                    ? 'border-[#f59e0b]/45'
                    : 'border-[#ef4444]/45';

              return (
                <div
                  key={habit.id}
                  className={`rounded-2xl border ${borderClass} bg-[#1b1e23] p-3.5 transition`}
                >
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => void onIncrementHabit(habit, 1)}
                      className="shrink-0 transition-transform active:scale-95"
                      title="1 kez kaydet"
                    >
                      <HabitIcon icon={habit.icon} color={habit.color} size={52} />
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-[14.5px] font-bold text-white">{habit.name}</p>
                        <button
                          onClick={() => onEditHabit(habit)}
                          className="rounded p-0.5 text-[#6e7582] hover:text-white"
                          aria-label="Düzenle"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                            status === 'within'
                              ? 'bg-[#14c38e]/16 text-[#5ee6b8]'
                              : status === 'slight_over'
                                ? 'bg-[#f59e0b]/18 text-[#fcd34d]'
                                : 'bg-[#ef4444]/18 text-[#fca5a5]'
                          }`}
                        >
                          {periodTotal}/{limit} {periodLabel}
                        </span>

                        {status === 'slight_over' && (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#fcd34d]">
                            <AlertTriangle className="h-3 w-3" />
                            Biraz aştın, sorun değil
                          </span>
                        )}
                        {status === 'over' && (
                          <span className="text-[10.5px] font-medium text-[#fca5a5]">Sınır aşıldı</span>
                        )}
                        {status === 'within' && savedMoney > 0 && (
                          <span className="text-[10.5px] font-semibold text-[#5ee6b8]">
                            {formatMoneyTR(savedMoney, habit.currency || '₺')} tasarruf
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {todayVal > 0 && (
                        <button
                          onClick={() => void onIncrementHabit(habit, -1)}
                          className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#2f3540] bg-[#14171b] text-[#d1d5db] hover:bg-[#22262d]"
                          aria-label="Geri al"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() => void onIncrementHabit(habit, 1)}
                        className={`flex h-9 items-center gap-1 rounded-xl px-3 text-xs font-bold transition active:scale-95 ${
                          status === 'within'
                            ? 'bg-[#2a2e36] text-white hover:bg-[#353b46]'
                            : 'bg-[#f5883d]/20 text-[#ffb074] border border-[#f5883d]/40'
                        }`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        {todayVal > 0 ? todayVal : 'Ekle'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
