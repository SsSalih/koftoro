import React, { useMemo, useState } from 'react';
import { ChevronLeft, Loader2 } from 'lucide-react';
import { HabitIcon } from '../components/HabitIcon';
import {
  LESS_PRESETS,
  LIMIT_CHIP_OPTIONS,
  MORE_PRESETS,
  ONBOARDING_FREQUENCY_CHIPS,
  type PresetHabit,
} from '../data/presets';
import { api } from '../lib/api';
import { describeScheduleTR, getNextDueLabelsTR, getTodayStr } from '../lib/date';
import { syncLocalNotifications } from '../lib/notifications';
import type { Habit, HabitInput, LimitPeriod, ScheduleConfig, ScheduleType, User } from '../types';

interface OnboardingWizardProps {
  onCompleted: (user: User, habits: Habit[]) => void;
  onToast: (title: string, body?: string, tone?: 'success' | 'info' | 'warning' | 'error') => void;
}

interface DraftHabitConfig {
  preset: PresetHabit;
  schedule_type: ScheduleType;
  schedule_config: ScheduleConfig;
  reminder_enabled: boolean;
  reminder_time: string;
  limitValue: number;
  limitPeriod: LimitPeriod;
  limitSubtitle: string;
}

function defaultLimitSubtitle(period: LimitPeriod, limit: number): string {
  if (limit === 0) return 'Günde hiç olmasın';
  if (period === 'daily') return `Günde en fazla ${limit}`;
  if (period === 'weekly') return `Haftada en fazla ${limit}`;
  return `Ayda en fazla ${limit}`;
}

export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({ onCompleted, onToast }) => {
  // Phase: 'more' | 'less' | 'configure'
  const [phase, setPhase] = useState<'more' | 'less' | 'configure'>('more');
  const [selectedMore, setSelectedMore] = useState<string[]>([]);
  const [selectedLess, setSelectedLess] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<DraftHabitConfig[]>([]);
  const [configIndex, setConfigIndex] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const toggleMore = (key: string) => {
    setSelectedMore((prev) => {
      if (prev.includes(key)) return prev.filter((k) => k !== key);
      if (prev.length >= 3) {
        onToast('En fazla 3 alışkanlık', 'Başlamak için 1 ile 3 arası seç. Sonra istediğin kadar ekleyebilirsin.', 'info');
        return prev;
      }
      return [...prev, key];
    });
  };

  const toggleLess = (key: string) => {
    setSelectedLess((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const buildDrafts = (moreKeys: string[], lessKeys: string[]): DraftHabitConfig[] => {
    const moreDrafts = moreKeys
      .map((k) => MORE_PRESETS.find((p) => p.key === k))
      .filter((p): p is PresetHabit => Boolean(p))
      .map((preset) => ({
        preset,
        schedule_type: preset.schedule_type,
        schedule_config: { ...preset.schedule_config },
        reminder_enabled: preset.reminder_enabled,
        reminder_time: preset.reminder_time || preset.scheduled_time || '18:00',
        limitValue: preset.target_value,
        limitPeriod: (preset.schedule_config.period || 'daily') as LimitPeriod,
        limitSubtitle: preset.subtitle,
      }));

    const lessDrafts = lessKeys
      .map((k) => LESS_PRESETS.find((p) => p.key === k))
      .filter((p): p is PresetHabit => Boolean(p))
      .map((preset) => ({
        preset,
        schedule_type: 'daily' as ScheduleType,
        schedule_config: { period: (preset.schedule_config.period || 'daily') as LimitPeriod },
        reminder_enabled: false,
        reminder_time: '20:00',
        limitValue: preset.target_value,
        limitPeriod: (preset.schedule_config.period || 'daily') as LimitPeriod,
        limitSubtitle: defaultLimitSubtitle((preset.schedule_config.period || 'daily') as LimitPeriod, preset.target_value),
      }));

    return [...moreDrafts, ...lessDrafts];
  };

  const finishOnboarding = async (finalDrafts: DraftHabitConfig[]) => {
    setSubmitting(true);
    try {
      const today = getTodayStr();
      const payload: HabitInput[] = finalDrafts.map((d, idx) => {
        const isLess = d.preset.kind === 'less';
        return {
          name: d.preset.name,
          subtitle: isLess ? d.limitSubtitle : d.preset.subtitle,
          kind: d.preset.kind,
          tracking_type: isLess ? 'steps' : d.preset.tracking_type,
          target_value: isLess ? d.limitValue : d.preset.target_value,
          unit: d.preset.unit,
          icon: d.preset.icon,
          color: d.preset.color,
          schedule_type: isLess ? 'daily' : d.schedule_type,
          schedule_config: isLess ? { period: d.limitPeriod } : d.schedule_config,
          scheduled_time: isLess ? null : d.reminder_enabled ? d.reminder_time : d.preset.scheduled_time,
          reminder_enabled: isLess ? false : d.reminder_enabled,
          reminder_time: isLess ? null : d.reminder_enabled ? d.reminder_time : null,
          priority: d.preset.priority,
          unit_cost: d.preset.unit_cost,
          baseline_per_period: d.preset.baseline_per_period,
          currency: '₺',
          start_date: today,
          sort_order: idx,
        };
      });

      const res = await api.completeOnboarding(payload);
      void syncLocalNotifications();
      onToast('Yolculuğun başladı!', `${res.habits.length} alışkanlık eklendi.`, 'success');
      onCompleted(res.user, res.habits);
    } catch (err) {
      onToast('Kaydedilemedi', err instanceof Error ? err.message : undefined, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBack = () => {
    if (phase === 'configure') {
      if (configIndex > 0) {
        setConfigIndex((i) => i - 1);
      } else {
        setPhase('less');
      }
    } else if (phase === 'less') {
      setPhase('more');
    }
  };

  // Segmented top progress bar matching Oftaro screenshots (9 pills)
  const totalSegments = 9;
  const filledSegments = useMemo(() => {
    if (phase === 'more') return 6;
    if (phase === 'less') return 7;
    const base = 7;
    if (drafts.length === 0) return totalSegments;
    const extra = Math.min(2, Math.max(1, Math.round(((configIndex + 1) / drafts.length) * 2)));
    return Math.min(totalSegments, base + extra - (configIndex + 1 === drafts.length ? 0 : 1));
  }, [phase, configIndex, drafts.length]);

  const currentDraft = phase === 'configure' ? drafts[configIndex] : null;
  const moreCount = drafts.filter((d) => d.preset.kind === 'more').length;
  const lessCount = drafts.filter((d) => d.preset.kind === 'less').length;

  const updateCurrentDraft = (patch: Partial<DraftHabitConfig>) => {
    setDrafts((prev) => prev.map((item, idx) => (idx === configIndex ? { ...item, ...patch } : item)));
  };

  // Calculate display counter like "1/2" for More or "2/2" for Less
  const sectionCounter = useMemo(() => {
    if (!currentDraft) return '';
    if (currentDraft.preset.kind === 'more') {
      return `${configIndex + 1}/${moreCount}`;
    }
    return `${configIndex - moreCount + 1}/${lessCount}`;
  }, [currentDraft, configIndex, moreCount, lessCount]);

  return (
    <div className="flex min-h-full w-full flex-col bg-[#0f1114] text-white pt-safe pb-safe">
      {/* Top bar: back button + segmented emerald progress */}
      <div className="mx-auto flex w-full max-w-md items-center gap-3 px-4 pt-3 pb-2">
        <button
          type="button"
          onClick={handleBack}
          disabled={phase === 'more'}
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition ${
            phase === 'more' ? 'opacity-40' : 'text-white hover:bg-[#1b1e23]'
          }`}
          aria-label="Geri"
        >
          <ChevronLeft className="h-6 w-6" />
        </button>

        <div className="grid flex-1 grid-cols-9 gap-1.5">
          {Array.from({ length: totalSegments }).map((_, idx) => (
            <div
              key={idx}
              className={`h-[5px] rounded-full transition-colors duration-300 ${
                idx < filledSegments ? 'bg-[#14c38e]' : 'bg-[#2a2e36]'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Main Content */}
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 pt-4 pb-5">
        {/* STEP 1: MORE */}
        {phase === 'more' && (
          <>
            <h1 className="text-[24px] font-bold leading-tight tracking-tight text-white">
              Hayatında neleri <span className="text-[#14c38e]">daha çok</span> yapmak istiyorsun?
            </h1>
            <p className="mt-2.5 text-[14px] leading-relaxed text-[#b4bac4]">
              Küçük başlayanlar devam ediyor. İstediğin zaman daha fazlasını ekleyebilirsin.
            </p>

            <div className="mt-6 grid grid-cols-3 gap-x-2 gap-y-5">
              {MORE_PRESETS.map((preset) => {
                const isSelected = selectedMore.includes(preset.key);
                return (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => toggleMore(preset.key)}
                    className="group flex flex-col items-center text-center focus:outline-none"
                  >
                    <HabitIcon icon={preset.icon} color={preset.color} size={64} selected={isSelected} />
                    <span className={`mt-2.5 text-[13.5px] font-semibold leading-tight ${isSelected ? 'text-[#14c38e]' : 'text-white'}`}>
                      {preset.name}
                    </span>
                    <span className="mt-0.5 text-[11px] leading-tight text-[#9aa1ad]">{preset.hint}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-auto pt-6">
              <p className="mb-4 text-[13px] text-[#b4bac4]">
                Başlamak için bir ile üç arası seç.
                {selectedMore.length > 0 && (
                  <span className="ml-1.5 font-semibold text-[#14c38e]">({selectedMore.length}/3)</span>
                )}
              </p>
              <button
                type="button"
                disabled={selectedMore.length === 0}
                onClick={() => setPhase('less')}
                className={`w-full rounded-2xl py-3.5 text-[15px] font-bold transition ${
                  selectedMore.length > 0
                    ? 'bg-[#14c38e] text-white shadow-lg shadow-[#14c38e]/20 hover:bg-[#10b981]'
                    : 'bg-[#154134] text-[#6d9e8f] cursor-not-allowed'
                }`}
              >
                Devam
              </button>
              <p className="mt-4 text-center text-[13px] text-[#b4bac4]">
                Kendi alışkanlıklarını sonra ekleyebilirsin.
              </p>
            </div>
          </>
        )}

        {/* STEP 2: LESS */}
        {phase === 'less' && (
          <>
            <h1 className="text-[24px] font-bold leading-tight tracking-tight text-white">
              Biraz <span className="text-[#14c38e]">azaltmak</span> istediğin bir şey var mı?
            </h1>
            <p className="mt-2.5 text-[14px] leading-relaxed text-[#b4bac4]">
              İsteğe bağlı. İstediğin kadar seç; her sınır sonra değişebilir.
            </p>

            <div className="mt-5 grid grid-cols-3 gap-x-2 gap-y-4">
              {LESS_PRESETS.map((preset) => {
                const isSelected = selectedLess.includes(preset.key);
                return (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => toggleLess(preset.key)}
                    className="group flex flex-col items-center text-center focus:outline-none"
                  >
                    <HabitIcon icon={preset.icon} color={preset.color} size={62} selected={isSelected} />
                    <span className={`mt-2 text-[13px] font-semibold leading-tight ${isSelected ? 'text-[#14c38e]' : 'text-white'}`}>
                      {preset.name}
                    </span>
                    <span className="mt-0.5 text-[11px] leading-tight text-[#9aa1ad]">{preset.hint}</span>
                  </button>
                );
              })}
            </div>

            {/* 3-orange-dot callout card matching screenshot */}
            <div className="mt-5 flex items-center gap-3.5 rounded-2xl border border-[#2a2e36] bg-[#1b1e23] px-4 py-3.5">
              <div className="flex shrink-0 items-center gap-1">
                <span className="h-3.5 w-3.5 rounded-full bg-[#f5883d]" />
                <span className="h-3.5 w-3.5 rounded-full bg-[#f5883d]" />
                <span className="h-3.5 w-3.5 rounded-full border border-[#8e95a3] bg-transparent" />
              </div>
              <p className="text-[12.5px] leading-snug text-[#d1d5db]">
                Her biri Bugün&apos;de tek dokunuş. Sınır içinde kalmak tam sayılır; biraz aşmak da sorun değil.
              </p>
            </div>

            <div className="mt-4 space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  const built = buildDrafts(selectedMore, selectedLess);
                  setDrafts(built);
                  setConfigIndex(0);
                  setPhase('configure');
                }}
                className="w-full rounded-2xl bg-[#14c38e] py-3.5 text-[15px] font-bold text-white shadow-lg shadow-[#14c38e]/20 transition hover:bg-[#10b981]"
              >
                Devam
              </button>
              <button
                type="button"
                onClick={() => {
                  const built = buildDrafts(selectedMore, []);
                  setDrafts(built);
                  setConfigIndex(0);
                  setPhase('configure');
                }}
                className="w-full rounded-2xl border border-[#2a2e36] bg-[#1b1e23] py-3.5 text-[15px] font-semibold text-white transition hover:bg-[#22262d]"
              >
                Şimdi değil
              </button>
            </div>
          </>
        )}

        {/* STEP 3+: CONFIGURE EACH SELECTED HABIT */}
        {phase === 'configure' && currentDraft && (
          <>
            <p className="text-[14px] font-medium text-[#b4bac4]">{sectionCounter}</p>

            {/* Road-stripe preview card matching screenshots */}
            <div className="relative mt-2.5 overflow-hidden rounded-2xl border border-[#2d323b] bg-[#1b1e23] px-5 pt-4 pb-5">
              <div className="pointer-events-none absolute inset-x-0 top-[54px] h-3.5 bg-[#7f8699]" />
              <div className="relative flex flex-col items-center text-center">
                <HabitIcon icon={currentDraft.preset.icon} color={currentDraft.preset.color} size={76} />
                <h2 className="mt-3.5 text-[20px] font-bold text-white">{currentDraft.preset.name}</h2>

                {currentDraft.preset.kind === 'more' ? (
                  <>
                    <p className="mt-1 text-[13.5px] text-[#c7ccd6]">
                      {describeScheduleTR(
                        currentDraft.schedule_type,
                        currentDraft.schedule_config,
                        currentDraft.reminder_enabled ? currentDraft.reminder_time : null,
                      )}
                    </p>
                    <p className="mt-1.5 text-[13.5px] font-medium text-[#14c38e]">
                      {currentDraft.preset.subtitle}
                    </p>
                  </>
                ) : (
                  <p className="mt-1 text-[13.5px] text-[#c7ccd6]">{currentDraft.limitSubtitle}</p>
                )}
              </div>
            </div>

            {currentDraft.preset.kind === 'more' ? (
              <div className="mt-6 space-y-6">
                <div>
                  <h3 className="mb-3 text-[16px] font-bold text-white">Ne sıklıkla</h3>
                  <div className="flex flex-wrap gap-2.5">
                    {ONBOARDING_FREQUENCY_CHIPS.map((chip) => {
                      const active =
                        currentDraft.schedule_type === chip.schedule_type &&
                        JSON.stringify(currentDraft.schedule_config) === JSON.stringify(chip.schedule_config);
                      return (
                        <button
                          key={chip.id}
                          type="button"
                          onClick={() =>
                            updateCurrentDraft({
                              schedule_type: chip.schedule_type,
                              schedule_config: { ...chip.schedule_config },
                            })
                          }
                          className={`rounded-xl px-4 py-3 text-[13.5px] font-semibold transition ${
                            active
                              ? 'bg-[#14c38e] text-white shadow-md shadow-[#14c38e]/20'
                              : 'border border-[#2f3540] bg-[#1b1e23] text-[#f3f4f6] hover:border-[#414957]'
                          }`}
                        >
                          {chip.label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-3 text-[13px] text-[#c7ccd6]">
                    Sonraki:{' '}
                    {getNextDueLabelsTR(currentDraft.schedule_type, currentDraft.schedule_config, 3).join(', ')}
                  </p>
                </div>

                <div>
                  <h3 className="mb-3 text-[16px] font-bold text-white">Hatırlatıcı</h3>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => updateCurrentDraft({ reminder_enabled: true })}
                      className={`rounded-xl px-4 py-3 text-[13.5px] font-semibold transition ${
                        currentDraft.reminder_enabled
                          ? 'bg-[#14c38e] text-white'
                          : 'border border-[#2f3540] bg-[#1b1e23] text-white'
                      }`}
                    >
                      {currentDraft.reminder_time}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateCurrentDraft({ reminder_enabled: false })}
                      className={`rounded-xl px-4 py-3 text-[13.5px] font-semibold transition ${
                        !currentDraft.reminder_enabled
                          ? 'bg-[#14c38e] text-white'
                          : 'border border-[#2f3540] bg-[#1b1e23] text-white'
                      }`}
                    >
                      Hatırlatıcı yok
                    </button>
                    {currentDraft.reminder_enabled && (
                      <input
                        type="time"
                        value={currentDraft.reminder_time}
                        onChange={(e) => updateCurrentDraft({ reminder_time: e.target.value })}
                        className="rounded-xl border border-[#2f3540] bg-[#1b1e23] px-3 py-2.5 text-sm text-white outline-none focus:border-[#14c38e]"
                        aria-label="Hatırlatıcı saati"
                      />
                    )}
                  </div>
                  <p className="mt-4 text-[13px] leading-relaxed text-[#b4bac4]">
                    Her kuralı daha sonra alışkanlıktan değiştirebilirsin. Haftalar Pazartesi günü başlıyor: bunu Ayarlar&apos;dan değiştir.
                  </p>
                </div>
              </div>
            ) : (
              <div className="mt-6 space-y-4">
                <h3 className="text-[16px] font-bold text-white">Sınırın</h3>
                <div className="flex flex-wrap gap-2.5">
                  {LIMIT_CHIP_OPTIONS.map((chip) => {
                    const active =
                      currentDraft.limitPeriod === chip.period && currentDraft.limitValue === chip.limit;
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() =>
                          updateCurrentDraft({
                            limitPeriod: chip.period,
                            limitValue: chip.limit,
                            limitSubtitle: chip.subtitle,
                            schedule_config: { period: chip.period },
                          })
                        }
                        className={`rounded-xl px-4 py-3 text-[13.5px] font-semibold transition ${
                          active
                            ? 'bg-[#14c38e] text-white shadow-md shadow-[#14c38e]/20'
                            : 'border border-[#2f3540] bg-[#1b1e23] text-[#f3f4f6] hover:border-[#414957]'
                        }`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[13px] leading-relaxed text-[#c7ccd6]">
                  Her biri Bugün&apos;de tek dokunuş. Sınır içinde kalmak tam sayılır; biraz aşmak da sorun değil.
                </p>
              </div>
            )}

            <div className="mt-auto pt-8">
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  if (configIndex + 1 < drafts.length) {
                    setConfigIndex((i) => i + 1);
                  } else {
                    void finishOnboarding(drafts);
                  }
                }}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#14c38e] py-3.5 text-[15px] font-bold text-white shadow-lg shadow-[#14c38e]/20 transition hover:bg-[#10b981] disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {configIndex + 1 < drafts.length ? 'Devam' : 'Başla'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
