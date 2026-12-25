import React, { useEffect, useState } from 'react';
import { Check, CheckCircle2, ChevronDown, ChevronUp, Plus, Target, Trash2, Trophy, X } from 'lucide-react';
import { HabitIcon } from '../components/HabitIcon';
import { CHALLENGE_TEMPLATES } from '../data/presets';
import { api } from '../lib/api';
import { getTodayStr } from '../lib/date';
import { triggerHaptic } from '../lib/notifications';
import type { Challenge, Goal, Habit } from '../types';

interface ProScreenProps {
  habits: Habit[];
  onToast: (title: string, body?: string, tone?: 'success' | 'info' | 'warning' | 'error') => void;
  presetChallengeHabitId?: number | null;
  onClearPresetChallenge?: () => void;
}

export const ProScreen: React.FC<ProScreenProps> = ({
  habits,
  onToast,
  presetChallengeHabitId,
  onClearPresetChallenge,
}) => {
  const [subTab, setSubTab] = useState<'challenges' | 'goals'>('challenges');
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);

  const [showChallengeModal, setShowChallengeModal] = useState(false);
  const [cTitle, setCTitle] = useState('');
  const [cDesc, setCDesc] = useState('');
  const [cIcon, setCIcon] = useState('flame');
  const [cColor, setCColor] = useState('orange');
  const [cHabitId, setCHabitId] = useState<string>('');
  const [cDuration, setCDuration] = useState(14);
  const [cTarget, setCTarget] = useState(12);

  const [showGoalModal, setShowGoalModal] = useState(false);
  const [gTitle, setGTitle] = useState('');
  const [gDesc, setGDesc] = useState('');
  const [gHabitId, setGHabitId] = useState<string>('');
  const [gTargetDate, setGTargetDate] = useState('');

  const [expandedGoalId, setExpandedGoalId] = useState<number | null>(null);
  const [newStepText, setNewStepText] = useState<Record<number, string>>({});

  const today = getTodayStr();

  const loadAll = async () => {
    setLoading(true);
    try {
      const [chRes, gRes] = await Promise.all([api.getChallenges(), api.getGoals()]);
      setChallenges(chRes.challenges || []);
      setGoals(gRes.goals || []);
    } catch (err) {
      onToast('Veriler yüklenemedi', err instanceof Error ? err.message : undefined, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  useEffect(() => {
    if (presetChallengeHabitId) {
      const h = habits.find((item) => item.id === presetChallengeHabitId);
      setSubTab('challenges');
      setCHabitId(String(presetChallengeHabitId));
      setCTitle(h ? `14 Gün ${h.name}` : '14 Gün Meydan Okuma');
      setCDesc(h ? `${h.name} alışkanlığını 2 hafta boyunca kesintisiz sürdür.` : '');
      setCIcon(h?.icon || 'flame');
      setCColor(h?.color || 'emerald');
      setCDuration(14);
      setCTarget(12);
      setShowChallengeModal(true);
      onClearPresetChallenge?.();
    }
  }, [presetChallengeHabitId, habits, onClearPresetChallenge]);

  const handleCreateChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cTitle.trim()) return;
    try {
      await api.createChallenge({
        title: cTitle.trim(),
        description: cDesc.trim(),
        icon: cIcon,
        color: cColor,
        habit_id: cHabitId ? Number(cHabitId) : null,
        start_date: today,
        duration_days: Math.max(1, cDuration),
        target_days: Math.max(1, Math.min(cDuration, cTarget)),
      });
      setShowChallengeModal(false);
      setCTitle('');
      setCDesc('');
      setCHabitId('');
      await loadAll();
      onToast('Meydan okuma başlatıldı!', undefined, 'success');
    } catch (err) {
      onToast('Oluşturulamadı', err instanceof Error ? err.message : undefined, 'error');
    }
  };

  const applyTemplate = (tpl: (typeof CHALLENGE_TEMPLATES)[number]) => {
    setCTitle(tpl.title);
    setCDesc(tpl.description);
    setCIcon(tpl.icon);
    setCColor(tpl.color);
    setCDuration(tpl.duration_days);
    setCTarget(tpl.target_days);
    setShowChallengeModal(true);
  };

  const toggleChallengeCheckin = async (c: Challenge) => {
    const isTodayDone =
      c.todayCompleted ||
      Boolean(c.completedDates?.includes(today)) ||
      Boolean(c.logs?.some((l) => (l.date || l.log_date) === today && Boolean(l.completed)));
    try {
      await triggerHaptic('light');
      await api.checkinChallenge(c.id, { date: today, completed: !isTodayDone });
      await loadAll();
      onToast(!isTodayDone ? 'Günlük işaretlendi!' : 'İşaret kaldırıldı', c.title, 'success');
    } catch (err) {
      onToast('Güncellenemedi', err instanceof Error ? err.message : undefined, 'error');
    }
  };

  const removeChallenge = async (id: number) => {
    if (!window.confirm('Bu meydan okumayı silmek istiyor musun?')) return;
    try {
      await api.deleteChallenge(id);
      setChallenges((prev) => prev.filter((c) => c.id !== id));
    } catch {
      // ignore
    }
  };

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gTitle.trim()) return;
    try {
      const res = await api.createGoal({
        title: gTitle.trim(),
        description: gDesc.trim(),
        icon: 'target',
        color: 'emerald',
        habit_id: gHabitId ? Number(gHabitId) : null,
        target_date: gTargetDate || null,
      });
      setShowGoalModal(false);
      setGTitle('');
      setGDesc('');
      setGHabitId('');
      setGTargetDate('');
      setExpandedGoalId(res.goal.id);
      await loadAll();
      onToast('Hedef eklendi!', 'Şimdi küçük adımlarını ekleyebilirsin.', 'success');
    } catch (err) {
      onToast('Oluşturulamadı', err instanceof Error ? err.message : undefined, 'error');
    }
  };

  const handleAddStep = async (goalId: number) => {
    const title = (newStepText[goalId] || '').trim();
    if (!title) return;
    try {
      await api.addGoalStep(goalId, title);
      setNewStepText((prev) => ({ ...prev, [goalId]: '' }));
      await loadAll();
    } catch (err) {
      onToast('Adım eklenemedi', err instanceof Error ? err.message : undefined, 'error');
    }
  };

  const toggleStep = async (goalId: number, stepId: number, current: boolean) => {
    try {
      await triggerHaptic('light');
      await api.updateGoalStep(goalId, stepId, { completed: !current });
      await loadAll();
    } catch {
      // ignore
    }
  };

  const removeStep = async (goalId: number, stepId: number) => {
    try {
      await api.deleteGoalStep(goalId, stepId);
      await loadAll();
    } catch {
      // ignore
    }
  };

  const removeGoal = async (id: number) => {
    if (!window.confirm('Bu hedefi silmek istiyor musun?')) return;
    try {
      await api.deleteGoal(id);
      setGoals((prev) => prev.filter((g) => g.id !== id));
    } catch {
      // ignore
    }
  };

  return (
    <div className="mx-auto w-full max-w-lg px-4 pt-safe pb-24">
      <header className="flex items-center justify-between pt-2 pb-4">
        <div>
          <h1 className="text-xl font-extrabold text-white">Pro</h1>
          <p className="text-xs text-[#9aa1ad]">Meydan Okumalar ve Adım Adım Hedefler</p>
        </div>
        <button
          onClick={() => (subTab === 'challenges' ? setShowChallengeModal(true) : setShowGoalModal(true))}
          className="flex items-center gap-1 rounded-full bg-[#14c38e] px-3 py-1.5 text-xs font-bold text-[#062016]"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={2.8} />
          {subTab === 'challenges' ? 'Meydan Okuma' : 'Hedef'}
        </button>
      </header>

      {/* Sub Tabs */}
      <div className="mb-4 grid grid-cols-2 gap-1 rounded-2xl border border-[#2a2e36] bg-[#1b1e23] p-1">
        <button
          onClick={() => setSubTab('challenges')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
            subTab === 'challenges' ? 'bg-[#14c38e] text-[#062016]' : 'text-[#9aa1ad] hover:text-white'
          }`}
        >
          <Trophy className="h-3.5 w-3.5" />
          Meydan Okumalar
        </button>
        <button
          onClick={() => setSubTab('goals')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
            subTab === 'goals' ? 'bg-[#14c38e] text-[#062016]' : 'text-[#9aa1ad] hover:text-white'
          }`}
        >
          <Target className="h-3.5 w-3.5" />
          Hedefler
        </button>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-3xl bg-[#1b1e23]" />
          ))}
        </div>
      ) : subTab === 'challenges' ? (
        <div className="space-y-4">
          {challenges.length > 0 && (
            <div className="space-y-3">
              {challenges.map((c) => {
                const doneDays =
                  c.completedCount ??
                  c.completedDays ??
                  c.completed_days ??
                  (c.logs ? c.logs.filter((l) => Boolean(l.completed)).length : 0);
                const pct =
                  c.progressPercent ?? Math.min(100, Math.round((doneDays / Math.max(1, c.target_days)) * 100));
                const todayDone =
                  c.todayCompleted ||
                  Boolean(c.completedDates?.includes(today)) ||
                  Boolean(c.logs?.some((l) => (l.date || l.log_date) === today && Boolean(l.completed)));

                return (
                  <div key={c.id} className="rounded-3xl border border-[#2a2e36] bg-[#1b1e23] p-4">
                    <div className="flex items-start gap-3">
                      <HabitIcon icon={c.icon || 'flame'} color={c.color || 'orange'} size={48} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-sm font-bold text-white">{c.title}</p>
                          <button
                            onClick={() => void removeChallenge(c.id)}
                            className="rounded-lg p-1 text-[#6e7582] hover:text-[#ef4444]"
                            aria-label="Sil"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        {c.description && <p className="mt-0.5 text-xs text-[#9aa1ad]">{c.description}</p>}
                        <div className="mt-2.5 flex items-center justify-between text-[11px] font-semibold">
                          <span className="text-[#d1d5db]">
                            {doneDays}/{c.target_days} gün · {c.duration_days} günlük plan
                          </span>
                          <span className="text-[#14c38e]">%{pct}</span>
                        </div>
                        <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[#111317]">
                          <div
                            className="h-full rounded-full bg-[#14c38e] transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <button
                          onClick={() => void toggleChallengeCheckin(c)}
                          className={`mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
                            todayDone
                              ? 'bg-[#14c38e]/16 text-[#5ee6b8] border border-[#14c38e]/45'
                              : 'bg-[#14c38e] text-[#062016] hover:bg-[#10b981]'
                          }`}
                        >
                          <Check className="h-4 w-4" strokeWidth={2.8} />
                          {todayDone ? 'Bugün Tamamlandı' : 'Bugünü İşaretle'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Templates */}
          <section>
            <h2 className="mb-2.5 px-1 text-sm font-bold text-white">Hazır Şablonlar</h2>
            <div className="grid grid-cols-2 gap-2.5">
              {CHALLENGE_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.title}
                  onClick={() => applyTemplate(tpl)}
                  className="flex flex-col items-start rounded-2xl border border-[#2a2e36] bg-[#1b1e23] p-3 text-left transition hover:border-[#14c38e]/50"
                >
                  <HabitIcon icon={tpl.icon} color={tpl.color} size={38} />
                  <p className="mt-2.5 text-xs font-bold text-white">{tpl.title}</p>
                  <p className="mt-0.5 text-[10.5px] text-[#8e95a3]">
                    {tpl.duration_days} gün · hedef {tpl.target_days}
                  </p>
                </button>
              ))}
            </div>
          </section>
        </div>
      ) : (
        <div className="space-y-3">
          {goals.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-[#2f3540] bg-[#16191e] p-8 text-center">
              <Target className="mx-auto mb-2 h-8 w-8 text-[#6e7582]" />
              <p className="text-sm font-semibold text-white">Henüz bir hedefin yok</p>
              <p className="mt-1 text-xs text-[#8e95a3]">
                Büyük hedefleri küçük, yapılabilir adımlara böl.
              </p>
              <button
                onClick={() => setShowGoalModal(true)}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#14c38e] px-4 py-2 text-xs font-bold text-[#062016]"
              >
                <Plus className="h-3.5 w-3.5" />
                İlk Hedefi Ekle
              </button>
            </div>
          ) : (
            goals.map((g) => {
              const steps = g.steps || [];
              const doneSteps = steps.filter((s) => Boolean(s.completed)).length;
              const pct =
                g.progressPercent ??
                (steps.length > 0 ? Math.round((doneSteps / steps.length) * 100) : 0);
              const expanded = expandedGoalId === g.id || goals.length === 1;

              return (
                <div key={g.id} className="rounded-3xl border border-[#2a2e36] bg-[#1b1e23] p-4">
                  <div className="flex items-start gap-3">
                    <HabitIcon icon={g.icon || 'target'} color={g.color || 'emerald'} size={44} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-bold text-white">{g.title}</p>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => setExpandedGoalId(expanded ? null : g.id)}
                            className="rounded-lg p-1 text-[#9aa1ad] hover:text-white"
                          >
                            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                          </button>
                          <button
                            onClick={() => void removeGoal(g.id)}
                            className="rounded-lg p-1 text-[#6e7582] hover:text-[#ef4444]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      {g.description && <p className="mt-0.5 text-xs text-[#9aa1ad]">{g.description}</p>}
                      <div className="mt-2 flex items-center justify-between text-[11px] font-semibold">
                        <span className="text-[#b4bac4]">
                          {doneSteps}/{steps.length} adım
                        </span>
                        <span className="text-[#14c38e]">%{pct}</span>
                      </div>
                      <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[#111317]">
                        <div className="h-full rounded-full bg-[#14c38e] transition-all" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  </div>

                  {expanded && (
                    <div className="mt-4 space-y-2 border-t border-[#262a31] pt-3">
                      {steps.map((s) => {
                        const checked = Boolean(s.completed);
                        return (
                          <div key={s.id} className="flex items-center gap-2 rounded-xl bg-[#14171b] px-3 py-2">
                            <button
                              onClick={() => void toggleStep(g.id, s.id, checked)}
                              className={`shrink-0 transition ${checked ? 'text-[#14c38e]' : 'text-[#5e6573]'}`}
                            >
                              <CheckCircle2 className="h-4.5 w-4.5" />
                            </button>
                            <span
                              className={`flex-1 text-xs ${
                                checked ? 'text-[#6e7582] line-through' : 'text-[#e5e7eb]'
                              }`}
                            >
                              {s.title}
                            </span>
                            <button
                              onClick={() => void removeStep(g.id, s.id)}
                              className="p-1 text-[#6e7582] hover:text-[#ef4444]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );
                      })}

                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={newStepText[g.id] || ''}
                          onChange={(e) => setNewStepText((prev) => ({ ...prev, [g.id]: e.target.value }))}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleAddStep(g.id);
                            }
                          }}
                          placeholder="Yeni adım ekle..."
                          className="flex-1 rounded-xl border border-[#2f3540] bg-[#14171b] px-3 py-2 text-xs text-white placeholder-[#5e6573] outline-none focus:border-[#14c38e]"
                        />
                        <button
                          onClick={() => void handleAddStep(g.id)}
                          className="rounded-xl bg-[#14c38e] px-3 py-2 text-xs font-bold text-[#062016]"
                        >
                          Ekle
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Challenge Modal */}
      {showChallengeModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          onClick={() => setShowChallengeModal(false)}
        >
          <form
            onSubmit={handleCreateChallenge}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm space-y-3.5 rounded-3xl border border-[#2a2e36] bg-[#14171b] p-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Yeni Meydan Okuma</h3>
              <button type="button" onClick={() => setShowChallengeModal(false)} className="text-[#9aa1ad]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <input
              type="text"
              required
              value={cTitle}
              onChange={(e) => setCTitle(e.target.value)}
              placeholder="Başlık (ör. 14 Gün Yürüyüş)"
              className="w-full rounded-xl border border-[#2f3540] bg-[#1b1e23] px-3 py-2.5 text-sm text-white outline-none focus:border-[#14c38e]"
            />
            <textarea
              value={cDesc}
              onChange={(e) => setCDesc(e.target.value)}
              placeholder="Kısa açıklama"
              rows={2}
              className="w-full rounded-xl border border-[#2f3540] bg-[#1b1e23] px-3 py-2 text-sm text-white outline-none focus:border-[#14c38e]"
            />
            <select
              value={cHabitId}
              onChange={(e) => setCHabitId(e.target.value)}
              className="w-full rounded-xl border border-[#2f3540] bg-[#1b1e23] px-3 py-2.5 text-sm text-white outline-none focus:border-[#14c38e]"
            >
              <option value="">Bağlı alışkanlık (opsiyonel)</option>
              {habits.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs text-[#9aa1ad]">Süre (gün)</label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={cDuration}
                  onChange={(e) => setCDuration(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#2f3540] bg-[#1b1e23] px-3 py-2 text-sm text-white outline-none focus:border-[#14c38e]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#9aa1ad]">Hedef gün</label>
                <input
                  type="number"
                  min={1}
                  max={cDuration}
                  value={cTarget}
                  onChange={(e) => setCTarget(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#2f3540] bg-[#1b1e23] px-3 py-2 text-sm text-white outline-none focus:border-[#14c38e]"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full rounded-2xl bg-[#14c38e] py-3 text-sm font-bold text-[#062016]"
            >
              Başlat
            </button>
          </form>
        </div>
      )}

      {/* Goal Modal */}
      {showGoalModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          onClick={() => setShowGoalModal(false)}
        >
          <form
            onSubmit={handleCreateGoal}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm space-y-3.5 rounded-3xl border border-[#2a2e36] bg-[#14171b] p-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Yeni Hedef</h3>
              <button type="button" onClick={() => setShowGoalModal(false)} className="text-[#9aa1ad]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <input
              type="text"
              required
              value={gTitle}
              onChange={(e) => setGTitle(e.target.value)}
              placeholder="Başlık (ör. İlk 5 km koşusu)"
              className="w-full rounded-xl border border-[#2f3540] bg-[#1b1e23] px-3 py-2.5 text-sm text-white outline-none focus:border-[#14c38e]"
            />
            <textarea
              value={gDesc}
              onChange={(e) => setGDesc(e.target.value)}
              placeholder="Açıklama (opsiyonel)"
              rows={2}
              className="w-full rounded-xl border border-[#2f3540] bg-[#1b1e23] px-3 py-2 text-sm text-white outline-none focus:border-[#14c38e]"
            />
            <select
              value={gHabitId}
              onChange={(e) => setGHabitId(e.target.value)}
              className="w-full rounded-xl border border-[#2f3540] bg-[#1b1e23] px-3 py-2.5 text-sm text-white outline-none focus:border-[#14c38e]"
            >
              <option value="">Bağlı alışkanlık (opsiyonel)</option>
              {habits.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
            <div>
              <label className="mb-1 block text-xs text-[#9aa1ad]">Hedef Tarih (opsiyonel)</label>
              <input
                type="date"
                value={gTargetDate}
                onChange={(e) => setGTargetDate(e.target.value)}
                className="w-full rounded-xl border border-[#2f3540] bg-[#1b1e23] px-3 py-2 text-sm text-white outline-none focus:border-[#14c38e]"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-2xl bg-[#14c38e] py-3 text-sm font-bold text-[#062016]"
            >
              Hedef Oluştur
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
