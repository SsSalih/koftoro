import React, { useEffect, useState } from 'react';
import {
  Award,
  BarChart3,
  Flame,
  Lock,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Trophy,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { HabitIcon } from '../components/HabitIcon';
import { STAGES_LIST } from '../data/presets';
import { api } from '../lib/api';
import { formatDateShortTR, formatMoneyTR, getHeatmapStyle, getScoreColor } from '../lib/date';
import type { ReportsResponse } from '../types';

interface ReportsScreenProps {
  selectedDate: string;
  onToast: (title: string, body?: string, tone?: 'success' | 'info' | 'warning' | 'error') => void;
}

const RANGES: Array<{ key: '7d' | '30d' | '90d' | 'year'; label: string }> = [
  { key: '7d', label: '7g' },
  { key: '30d', label: '30g' },
  { key: '90d', label: '90g' },
  { key: 'year', label: 'Yıl' },
];

export const ReportsScreen: React.FC<ReportsScreenProps> = ({ selectedDate, onToast }) => {
  const [range, setRange] = useState<'7d' | '30d' | '90d' | 'year'>('30d');
  const [data, setData] = useState<ReportsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getReports(range, selectedDate);
      setData(res);
    } catch (err) {
      onToast('Raporlar yüklenemedi', err instanceof Error ? err.message : undefined, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [range, selectedDate]);

  const stage = data?.stage;
  const stageCode = stage?.id || stage?.code || 'spark';
  const stageIdx = Math.max(0, STAGES_LIST.findIndex((s) => s.id === stageCode));

  const trendChartData = (data?.trendSeries || []).map((pt) => ({
    ...pt,
    label: pt.label || pt.date.slice(5),
  }));

  const weekdayChartData = (data?.weekdayAverages || []).map((w) => ({
    label: w.label,
    score: Math.round(w.averageScore ?? w.average ?? w.score ?? 0),
  }));

  const unlockedBadges = (data?.badges || []).filter((b) => b.unlocked).length;

  return (
    <div className="mx-auto w-full max-w-lg px-4 pt-safe pb-24">
      <header className="flex items-center justify-between pt-2 pb-4">
        <div>
          <h1 className="text-xl font-extrabold text-white">Raporlar</h1>
          <p className="text-xs text-[#9aa1ad]">Pro Analiz, Tasarruf ve Rozetler</p>
        </div>
        <button
          onClick={() => void load()}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-[#2a2e36] bg-[#1b1e23] text-[#b4bac4] hover:text-white"
          aria-label="Yenile"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </header>

      {/* Range Selector */}
      <div className="mb-4 grid grid-cols-4 gap-1 rounded-2xl border border-[#2a2e36] bg-[#1b1e23] p-1">
        {RANGES.map((r) => (
          <button
            key={r.key}
            onClick={() => setRange(r.key)}
            className={`rounded-xl py-2 text-xs font-bold transition ${
              range === r.key ? 'bg-[#14c38e] text-[#062016]' : 'text-[#9aa1ad] hover:text-white'
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {loading && !data ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-3xl bg-[#1b1e23]" />
          ))}
        </div>
      ) : !data ? (
        <div className="rounded-3xl border border-[#2a2e36] bg-[#1b1e23] p-6 text-center text-sm text-[#9aa1ad]">
          Henüz analiz edilecek veri bulunmuyor.
        </div>
      ) : (
        <div className="space-y-4">
          {/* Plain-word Summary Card */}
          <section className="rounded-3xl border border-[#2a2e36] bg-[#1b1e23] p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8e95a3]">Genel Durum</p>
                <div className="mt-1 flex items-baseline gap-2.5">
                  <span
                    className="text-4xl font-extrabold tabular-nums"
                    style={{ color: getScoreColor(data.overallScore) }}
                  >
                    {data.overallScore > 0 ? `+${data.overallScore}` : data.overallScore}
                  </span>
                  <span
                    className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-bold ${
                      data.weeklyDelta >= 0
                        ? 'bg-[#14c38e]/16 text-[#5ee6b8]'
                        : 'bg-[#f97316]/16 text-[#fdb077]'
                    }`}
                  >
                    {data.weeklyDelta >= 0 ? (
                      <TrendingUp className="h-3.5 w-3.5" />
                    ) : (
                      <TrendingDown className="h-3.5 w-3.5" />
                    )}
                    {data.weeklyDelta >= 0 ? `+${data.weeklyDelta}` : data.weeklyDelta}
                  </span>
                </div>
              </div>

              {stage && (
                <div className="text-right">
                  <span
                    className="inline-flex rounded-full border px-3 py-1 text-xs font-bold"
                    style={{
                      backgroundColor: `${stage.color}20`,
                      borderColor: `${stage.color}55`,
                      color: stage.color,
                    }}
                  >
                    {stage.name || stage.label}
                  </span>
                  {typeof stage.pointsToNext === 'number' && stage.pointsToNext > 0 && (
                    <p className="mt-1 text-[11px] text-[#9aa1ad]">
                      Sonraki seviyeye {stage.pointsToNext} puan
                    </p>
                  )}
                </div>
              )}
            </div>

            {data.weeklySummaryText && (
              <p className="mt-3 rounded-2xl bg-[#14171b] px-3.5 py-2.5 text-xs leading-relaxed text-[#d1d5db]">
                {data.weeklySummaryText}
              </p>
            )}

            {/* Stage Progress Bar (Niyet -> Ustalık) */}
            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold text-[#8e95a3]">
                <span>Niyet</span>
                <span>Ustalık</span>
              </div>
              <div className="grid grid-cols-6 gap-1">
                {STAGES_LIST.map((st, idx) => {
                  const passed = idx < stageIdx;
                  const current = idx === stageIdx;
                  return (
                    <div key={st.id} className="flex flex-col items-center gap-1">
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#111317]">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: passed ? '100%' : current ? `${Math.max(18, stage?.progressPercent || 45)}%` : '0%',
                            backgroundColor: st.color,
                          }}
                        />
                      </div>
                      <span
                        className={`text-[9px] font-semibold ${
                          current ? 'text-white' : passed ? 'text-[#9aa1ad]' : 'text-[#5b616e]'
                        }`}
                      >
                        {st.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Trend Chart */}
          <section className="rounded-3xl border border-[#2a2e36] bg-[#1b1e23] p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">Tutarlılık Trendi</h2>
              <span className="text-[11px] text-[#8e95a3]">-100 .. +100</span>
            </div>
            {trendChartData.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#6e7582]">Trend verisi yok.</p>
            ) : (
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trendChartData} margin={{ top: 6, right: 8, left: -24, bottom: 0 }}>
                    <defs>
                      <linearGradient id="scoreGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#14c38e" stopOpacity={0.45} />
                        <stop offset="95%" stopColor="#14c38e" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#262a31" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: '#8e95a3', fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                      interval="preserveStartEnd"
                    />
                    <YAxis
                      domain={[-100, 100]}
                      tick={{ fill: '#8e95a3', fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#14171b',
                        border: '1px solid #2f3540',
                        borderRadius: '12px',
                        fontSize: '12px',
                        color: '#fff',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="score"
                      name="Skor"
                      stroke="#14c38e"
                      strokeWidth={2.5}
                      fill="url(#scoreGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          {/* Weekday Chart */}
          <section className="rounded-3xl border border-[#2a2e36] bg-[#1b1e23] p-4">
            <div className="mb-3 flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-[#14c38e]" />
              <h2 className="text-sm font-bold text-white">Haftanın Günleri</h2>
            </div>
            <div className="h-40 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weekdayChartData} margin={{ top: 4, right: 6, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#262a31" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: '#8e95a3', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis domain={[-100, 100]} tick={{ fill: '#8e95a3', fontSize: 10 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#14171b',
                      border: '1px solid #2f3540',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: '#fff',
                    }}
                  />
                  <Bar dataKey="score" name="Ort. Skor" radius={[6, 6, 0, 0]}>
                    {weekdayChartData.map((entry, idx) => (
                      <Cell key={idx} fill={getScoreColor(entry.score)} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Month Heatmap */}
          {data.calendarHeatmap && data.calendarHeatmap.length > 0 && (
            <section className="rounded-3xl border border-[#2a2e36] bg-[#1b1e23] p-4">
              <h2 className="mb-3 text-sm font-bold text-white">Aylık Isı Haritası</h2>
              <div className="grid grid-cols-7 gap-1.5">
                {data.calendarHeatmap.slice(-35).map((day) => {
                  const st = getHeatmapStyle(day.score, day.isPaused);
                  return (
                    <div
                      key={day.date}
                      title={`${formatDateShortTR(day.date)}: ${day.isPaused ? 'Mola' : day.score ?? '-'}`}
                      className="flex h-9 items-center justify-center rounded-lg border text-[10px] font-bold text-white/90"
                      style={st}
                    >
                      {Number(day.date.slice(8))}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Year-at-a-Glance Heatmap */}
          {data.yearHeatmap && data.yearHeatmap.length > 0 && (
            <section className="rounded-3xl border border-[#2a2e36] bg-[#1b1e23] p-4">
              <h2 className="mb-3 text-sm font-bold text-white">Yıllık Genel Bakış</h2>
              <div className="overflow-x-auto hide-scrollbar pb-1">
                <div className="grid grid-flow-col grid-rows-7 gap-1 w-max">
                  {data.yearHeatmap.slice(-210).map((day) => {
                    const st = getHeatmapStyle(day.score, day.isPaused);
                    return (
                      <div
                        key={day.date}
                        title={`${formatDateShortTR(day.date)}: ${day.isPaused ? 'Mola' : day.score ?? '-'}`}
                        className="h-3 w-3 rounded-[3px] border"
                        style={st}
                      />
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {/* Per-Habit Breakdown */}
          {data.habitBreakdowns && data.habitBreakdowns.length > 0 && (
            <section className="rounded-3xl border border-[#2a2e36] bg-[#1b1e23] p-4">
              <h2 className="mb-3 text-sm font-bold text-white">Alışkanlık Bazlı Skor</h2>
              <div className="space-y-3">
                {data.habitBreakdowns.map((hb) => {
                  const pct = Math.max(0, Math.min(100, Math.round((hb.score + 100) / 2)));
                  return (
                    <div key={hb.habitId} className="flex items-center gap-3">
                      <HabitIcon icon={hb.icon} color={hb.color} size={40} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-xs font-bold text-white">{hb.name}</p>
                          <span
                            className="text-xs font-extrabold tabular-nums"
                            style={{ color: getScoreColor(hb.score) }}
                          >
                            {hb.score > 0 ? `+${hb.score}` : hb.score}
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#111317]">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{ width: `${pct}%`, backgroundColor: getScoreColor(hb.score) }}
                          />
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[10px] text-[#8e95a3]">
                          <span>
                            {hb.completionRate !== undefined ? `%${Math.round(hb.completionRate)} tamamlanma` : hb.kind === 'less' ? 'Sınır' : 'Alışkanlık'}
                          </span>
                          {hb.bestStreak !== undefined && hb.bestStreak > 0 && (
                            <span className="inline-flex items-center gap-0.5">
                              <Flame className="h-2.5 w-2.5 text-[#f5883d]" /> En iyi seri: {hb.bestStreak}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Savings Counter */}
          {data.savings && (
            <section className="rounded-3xl border border-[#14c38e]/30 bg-gradient-to-br from-[#14c38e]/12 to-[#1b1e23] p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Wallet className="h-5 w-5 text-[#14c38e]" />
                  <h2 className="text-sm font-bold text-white">Tasarruf Sayacı</h2>
                </div>
                <span className="text-xl font-extrabold text-[#5ee6b8] tabular-nums">
                  {formatMoneyTR(data.savings.totalSaved || 0, data.savings.currency || '₺')}
                </span>
              </div>
              {data.savings.byHabit && data.savings.byHabit.length > 0 ? (
                <div className="mt-3 space-y-2">
                  {data.savings.byHabit.map((s) => (
                    <div
                      key={s.habitId}
                      className="flex items-center justify-between rounded-2xl bg-[#14171b]/80 px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <HabitIcon icon={s.icon} color={s.color} size={32} />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-white">{s.name}</p>
                          <p className="text-[10px] text-[#8e95a3]">{s.unitsSaved} birim azaltıldı</p>
                        </div>
                      </div>
                      <span className="text-xs font-bold text-[#5ee6b8] tabular-nums">
                        {formatMoneyTR(s.moneySaved, s.currency || data.savings.currency || '₺')}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-xs text-[#9aa1ad]">
                  Azaltmak istediğin alışkanlıklara birim maliyet ekleyerek ne kadar tasarruf ettiğini görebilirsin.
                </p>
              )}
            </section>
          )}

          {/* Personal Records */}
          {data.records && (
            <section className="rounded-3xl border border-[#2a2e36] bg-[#1b1e23] p-4">
              <div className="mb-3 flex items-center gap-2">
                <Trophy className="h-4 w-4 text-[#e9c837]" />
                <h2 className="text-sm font-bold text-white">Kişisel Rekorlar</h2>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl bg-[#14171b] p-3">
                  <p className="text-[10px] font-semibold text-[#8e95a3]">En Yüksek Skor</p>
                  <p className="mt-1 text-lg font-extrabold text-[#14c38e]">
                    {(() => {
                      const v =
                        typeof data.records.highestScore === 'object' && data.records.highestScore !== null
                          ? data.records.highestScore.value
                          : data.records.highestScore ?? 0;
                      return v > 0 ? `+${v}` : v;
                    })()}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#14171b] p-3">
                  <p className="text-[10px] font-semibold text-[#8e95a3]">Toplam Kayıt</p>
                  <p className="mt-1 text-lg font-extrabold text-white">
                    {data.records.totalCheckIns ?? data.records.totalCheckins ?? 0}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#14171b] p-3">
                  <p className="text-[10px] font-semibold text-[#8e95a3]">En İyi Gün</p>
                  <p className="mt-1 text-sm font-bold text-[#e9c837]">
                    {typeof data.records.bestWeekday === 'object' && data.records.bestWeekday !== null
                      ? data.records.bestWeekday.label
                      : data.records.bestWeekdayLabel || data.records.bestWeekday || '-'}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#14171b] p-3">
                  <p className="text-[10px] font-semibold text-[#8e95a3]">Sınır Serisi</p>
                  <p className="mt-1 text-lg font-extrabold text-[#60a5fa]">
                    {typeof data.records.bestLimitStreak === 'object' && data.records.bestLimitStreak !== null
                      ? data.records.bestLimitStreak.days
                      : data.records.bestLimitStreak ?? 0}{' '}
                    gün
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* 12 Badges */}
          {data.badges && data.badges.length > 0 && (
            <section className="rounded-3xl border border-[#2a2e36] bg-[#1b1e23] p-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Award className="h-4 w-4 text-[#14c38e]" />
                  <h2 className="text-sm font-bold text-white">Rozetler</h2>
                </div>
                <span className="rounded-full bg-[#14c38e]/16 px-2.5 py-0.5 text-[11px] font-bold text-[#5ee6b8]">
                  {unlockedBadges}/{data.badges.length}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                {data.badges.map((b) => (
                  <div
                    key={b.code}
                    className={`flex flex-col items-center rounded-2xl border p-2.5 text-center transition ${
                      b.unlocked
                        ? 'border-[#14c38e]/45 bg-[#14c38e]/[0.08]'
                        : 'border-[#252931] bg-[#14171b] opacity-60'
                    }`}
                  >
                    <div className="relative">
                      <HabitIcon
                        icon={b.icon === 'flame' || b.icon === 'trophy' || b.icon === 'target' ? b.icon : 'trophy'}
                        color={b.unlocked ? b.color || 'emerald' : 'slate'}
                        size={40}
                        dimmed={!b.unlocked}
                      />
                      {!b.unlocked && (
                        <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#2a2e36] text-[#9aa1ad]">
                          <Lock className="h-2.5 w-2.5" />
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-[11px] font-bold leading-tight text-white">
                      {b.title || b.name}
                    </p>
                    <p className="mt-0.5 text-[9.5px] leading-tight text-[#8e95a3]">{b.description}</p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
