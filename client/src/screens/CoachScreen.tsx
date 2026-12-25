import React, { useEffect, useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, Lightbulb, RefreshCw, Sparkles } from 'lucide-react';
import { api } from '../lib/api';
import { getScoreColor } from '../lib/date';
import type { CoachAction, CoachResponse } from '../types';

interface CoachScreenProps {
  selectedDate: string;
  onCoachAction: (action: CoachAction) => void;
  onToast: (title: string, body?: string, tone?: 'success' | 'info' | 'warning' | 'error') => void;
}

export const CoachScreen: React.FC<CoachScreenProps> = ({ selectedDate, onCoachAction, onToast }) => {
  const [data, setData] = useState<CoachResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getCoach(selectedDate);
      setData(res);
    } catch (err) {
      onToast('Koç önerileri alınamadı', err instanceof Error ? err.message : undefined, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [selectedDate]);

  return (
    <div className="mx-auto w-full max-w-lg px-4 pt-safe pb-24">
      <header className="flex items-center justify-between pt-2 pb-4">
        <div>
          <h1 className="text-xl font-extrabold text-white">Akıllı Koç</h1>
          <p className="text-xs text-[#9aa1ad]">%100 çevrimdışı kişisel rutin analizi</p>
        </div>
        <button
          onClick={() => void load()}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-[#2a2e36] bg-[#1b1e23] text-[#b4bac4] hover:text-white"
          aria-label="Yenile"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </header>

      {loading && !data ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-3xl bg-[#1b1e23]" />
          ))}
        </div>
      ) : !data ? (
        <div className="rounded-3xl border border-[#2a2e36] bg-[#1b1e23] p-6 text-center text-sm text-[#9aa1ad]">
          Koç şu an analiz oluşturamadı.
        </div>
      ) : (
        <div className="space-y-4">
          {/* Hero Summary Card */}
          <section className="rounded-3xl border border-[#14c38e]/35 bg-gradient-to-br from-[#14c38e]/14 via-[#1b1e23] to-[#1b1e23] p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#14c38e]/20 text-[#14c38e]">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#5ee6b8]">Haftalık Özet</p>
                  <p className="text-[11px] text-[#9aa1ad]">{data.stage?.name || data.stage?.label} seviyesi</p>
                </div>
              </div>
              <span
                className="text-2xl font-extrabold tabular-nums"
                style={{ color: getScoreColor(data.overallScore) }}
              >
                {data.overallScore > 0 ? `+${data.overallScore}` : data.overallScore}
              </span>
            </div>
            <p className="mt-3.5 text-sm leading-relaxed text-[#f3f4f6]">{data.weeklySummaryText}</p>
          </section>

          {/* Insight cards */}
          <div className="space-y-3">
            {(data.insights || []).map((insight) => {
              const Icon =
                insight.severity === 'positive'
                  ? CheckCircle2
                  : insight.severity === 'warning'
                    ? AlertTriangle
                    : Lightbulb;
              const toneBorder =
                insight.severity === 'positive'
                  ? 'border-[#14c38e]/40'
                  : insight.severity === 'warning'
                    ? 'border-[#f59e0b]/40'
                    : 'border-[#4a85f6]/35';
              const toneBadge =
                insight.severity === 'positive'
                  ? 'bg-[#14c38e]/16 text-[#5ee6b8]'
                  : insight.severity === 'warning'
                    ? 'bg-[#f59e0b]/16 text-[#fcd34d]'
                    : 'bg-[#4a85f6]/16 text-[#93c5fd]';

              return (
                <div key={insight.id} className={`rounded-3xl border ${toneBorder} bg-[#1b1e23] p-4`}>
                  <div className="flex items-start gap-3">
                    <div className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl ${toneBadge}`}>
                      <Icon className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-white">{insight.title}</h3>
                        {insight.metric && (
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${toneBadge}`}>
                            {insight.metric}
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#b4bac4]">{insight.body}</p>
                      {insight.action && (
                        <button
                          onClick={() => onCoachAction(insight.action!)}
                          className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-[#2f3540] bg-[#14171b] px-3 py-2 text-xs font-bold text-white transition hover:border-[#14c38e]/50 hover:text-[#5ee6b8]"
                        >
                          {insight.action.label}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
