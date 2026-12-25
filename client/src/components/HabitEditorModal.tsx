import React, { useEffect, useState } from 'react';
import { Archive, Trash2, X } from 'lucide-react';
import {
  COLOR_OPTIONS,
  ICON_CHOICES,
  PRIORITY_LABELS,
  SCHEDULE_TYPE_LABELS,
  TRACKING_TYPE_LABELS,
} from '../data/presets';
import { getNextDueLabelsTR, getTodayStr, TR_MONTHS_LONG, TR_WEEKDAYS_LONG, TR_WEEKDAYS_SHORT } from '../lib/date';
import type {
  Habit,
  HabitInput,
  HabitKind,
  LimitPeriod,
  PriorityLevel,
  ScheduleConfig,
  ScheduleType,
  TrackingType,
} from '../types';
import { HabitIcon } from './HabitIcon';

interface HabitEditorModalProps {
  open: boolean;
  habit: Habit | null;
  defaultKind?: HabitKind;
  onClose: () => void;
  onSave: (input: HabitInput, editId?: number) => Promise<void>;
  onDelete?: (id: number, archive: boolean) => Promise<void>;
}

const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Pzt..Paz

export const HabitEditorModal: React.FC<HabitEditorModalProps> = ({
  open,
  habit,
  defaultKind = 'more',
  onClose,
  onSave,
  onDelete,
}) => {
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [kind, setKind] = useState<HabitKind>('more');
  const [trackingType, setTrackingType] = useState<TrackingType>('check');
  const [targetValue, setTargetValue] = useState(1);
  const [unit, setUnit] = useState('kez');
  const [icon, setIcon] = useState('exercise');
  const [color, setColor] = useState('emerald');
  const [scheduleType, setScheduleType] = useState<ScheduleType>('daily');
  const [scheduleConfig, setScheduleConfig] = useState<ScheduleConfig>({});
  const [scheduledTime, setScheduledTime] = useState('09:00');
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [reminderTime, setReminderTime] = useState('09:00');
  const [priority, setPriority] = useState<PriorityLevel>('medium');
  const [unitCost, setUnitCost] = useState(0);
  const [baselinePerPeriod, setBaselinePerPeriod] = useState(0);
  const [currency, setCurrency] = useState('₺');
  const [startDate, setStartDate] = useState(getTodayStr());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (habit) {
      const cfg =
        typeof habit.schedule_config === 'string'
          ? (JSON.parse(habit.schedule_config || '{}') as ScheduleConfig)
          : habit.schedule_config || {};
      setName(habit.name);
      setSubtitle(habit.subtitle || '');
      setKind(habit.kind);
      setTrackingType(habit.tracking_type || 'check');
      setTargetValue(habit.target_value ?? 1);
      setUnit(habit.unit || 'kez');
      setIcon(habit.icon || 'target');
      setColor(habit.color || 'emerald');
      setScheduleType(habit.schedule_type || 'daily');
      setScheduleConfig(cfg);
      setScheduledTime(habit.scheduled_time || '');
      setReminderEnabled(Boolean(habit.reminder_enabled));
      setReminderTime(habit.reminder_time || habit.scheduled_time || '09:00');
      setPriority(habit.priority || 'medium');
      setUnitCost(habit.unit_cost || 0);
      setBaselinePerPeriod(habit.baseline_per_period || 0);
      setCurrency(habit.currency || '₺');
      setStartDate(habit.start_date || getTodayStr());
    } else {
      setName('');
      setSubtitle('');
      setKind(defaultKind);
      setTrackingType(defaultKind === 'less' ? 'steps' : 'check');
      setTargetValue(defaultKind === 'less' ? 1 : 1);
      setUnit('kez');
      setIcon(defaultKind === 'less' ? 'screen_in_bed' : 'exercise');
      setColor(defaultKind === 'less' ? 'orange' : 'emerald');
      setScheduleType('daily');
      setScheduleConfig(defaultKind === 'less' ? { period: 'daily' } : {});
      setScheduledTime(defaultKind === 'less' ? '' : '09:00');
      setReminderEnabled(defaultKind === 'more');
      setReminderTime('09:00');
      setPriority('medium');
      setUnitCost(0);
      setBaselinePerPeriod(0);
      setCurrency('₺');
      setStartDate(getTodayStr());
    }
  }, [open, habit, defaultKind]);

  if (!open) return null;

  const toggleDay = (d: number) => {
    const curr = new Set(scheduleConfig.days || []);
    if (curr.has(d)) curr.delete(d);
    else curr.add(d);
    setScheduleConfig({ ...scheduleConfig, days: [...curr] });
  };

  const nextDates = getNextDueLabelsTR(scheduleType, scheduleConfig, 3, startDate);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Lütfen bir alışkanlık adı gir.');
      return;
    }
    if (scheduleType === 'specific_days' && (!scheduleConfig.days || scheduleConfig.days.length === 0)) {
      setError('En az bir gün seçmelisin.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const cleanConfig: ScheduleConfig = { ...scheduleConfig };
      if (kind === 'less' && !cleanConfig.period) {
        cleanConfig.period = 'daily';
      }
      await onSave(
        {
          name: name.trim(),
          subtitle: subtitle.trim(),
          kind,
          tracking_type: kind === 'less' ? 'steps' : trackingType,
          target_value: Math.max(kind === 'less' ? 0 : 1, Number(targetValue) || 0),
          unit: unit.trim() || 'kez',
          icon,
          color,
          schedule_type: kind === 'less' ? 'daily' : scheduleType,
          schedule_config: cleanConfig,
          scheduled_time: scheduledTime.trim() || null,
          reminder_enabled: reminderEnabled,
          reminder_time: reminderEnabled ? reminderTime || '09:00' : null,
          priority,
          unit_cost: Math.max(0, Number(unitCost) || 0),
          baseline_per_period: Math.max(0, Number(baselinePerPeriod) || 0),
          currency: currency || '₺',
          start_date: startDate || getTodayStr(),
        },
        habit?.id,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kaydedilirken bir hata oluştu.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-xs sm:items-center sm:p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-3xl border border-[#2a2e36] bg-[#14171b] shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#262a31] px-5 py-4">
          <h2 className="text-base font-bold text-white">
            {habit ? 'Alışkanlığı Düzenle' : 'Yeni Alışkanlık'}
          </h2>
          <button
            onClick={onClose}
            className="rounded-xl p-1.5 text-[#9aa1ad] hover:bg-[#22262d] hover:text-white"
            aria-label="Kapat"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* Preview strip */}
          <div className="relative overflow-hidden rounded-2xl border border-[#2a2e36] bg-[#1b1e23] px-4 py-4">
            <div className="pointer-events-none absolute inset-x-0 top-[44px] h-3.5 bg-[#7f8699]/60" />
            <div className="relative flex flex-col items-center text-center">
              <HabitIcon icon={icon} color={color} size={62} />
              <p className="mt-2.5 text-base font-bold text-white">{name.trim() || 'Alışkanlık Adı'}</p>
              <p className="text-xs text-[#9aa1ad]">
                {subtitle.trim() || (kind === 'less' ? `Sınır: ${targetValue} ${unit}` : nextDates.join(', '))}
              </p>
            </div>
          </div>

          {/* Kind toggle */}
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[#1b1e23] p-1 border border-[#2a2e36]">
            <button
              type="button"
              onClick={() => {
                setKind('more');
                if (targetValue === 0) setTargetValue(1);
              }}
              className={`rounded-xl py-2.5 text-sm font-semibold transition ${
                kind === 'more' ? 'bg-[#14c38e] text-[#082218]' : 'text-[#9aa1ad] hover:text-white'
              }`}
            >
              Daha Çok Yap
            </button>
            <button
              type="button"
              onClick={() => {
                setKind('less');
                setTrackingType('steps');
                setScheduleConfig((prev) => ({ ...prev, period: prev.period || 'daily' }));
              }}
              className={`rounded-xl py-2.5 text-sm font-semibold transition ${
                kind === 'less' ? 'bg-[#f5883d] text-[#241002]' : 'text-[#9aa1ad] hover:text-white'
              }`}
            >
              Azalt (Sınır)
            </button>
          </div>

          {/* Name & Subtitle */}
          <div className="space-y-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#b4bac4]">Adı</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={kind === 'less' ? 'Örn: Şekerli içecekler' : 'Örn: Kitap oku'}
                className="w-full rounded-xl border border-[#2f3540] bg-[#1b1e23] px-3.5 py-2.5 text-sm text-white placeholder-[#6e7582] outline-none focus:border-[#14c38e]"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#b4bac4]">Küçük Başlangıç / Alt Başlık</label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder={kind === 'less' ? 'Örn: Sadece özel günlerde' : 'Örn: 5 dakikayla başla'}
                className="w-full rounded-xl border border-[#2f3540] bg-[#1b1e23] px-3.5 py-2.5 text-sm text-white placeholder-[#6e7582] outline-none focus:border-[#14c38e]"
              />
            </div>
          </div>

          {/* Icon & Color */}
          <div>
            <label className="mb-2 block text-xs font-semibold text-[#b4bac4]">Renk</label>
            <div className="flex flex-wrap gap-2">
              {COLOR_OPTIONS.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setColor(c.key)}
                  title={c.label}
                  className={`h-7 w-7 rounded-full transition ${
                    color === c.key ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#14171b]' : 'opacity-80 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="mb-2 block text-xs font-semibold text-[#b4bac4]">Simge</label>
            <div className="grid grid-cols-7 gap-2">
              {ICON_CHOICES.map((ic) => (
                <button
                  key={ic.key}
                  type="button"
                  onClick={() => setIcon(ic.key)}
                  title={ic.label}
                  className={`flex items-center justify-center rounded-xl p-1 transition ${
                    icon === ic.key ? 'bg-[#14c38e]/20 ring-1 ring-[#14c38e]' : 'bg-[#1b1e23] hover:bg-[#22262d]'
                  }`}
                >
                  <HabitIcon icon={ic.key} color={color} size={34} />
                </button>
              ))}
            </div>
          </div>

          {/* Tracking / Limit */}
          {kind === 'more' ? (
            <div className="space-y-3 rounded-2xl border border-[#262a31] bg-[#1b1e23]/70 p-3.5">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#b4bac4]">Takip Tipi</label>
                <select
                  value={trackingType}
                  onChange={(e) => setTrackingType(e.target.value as TrackingType)}
                  className="w-full rounded-xl border border-[#2f3540] bg-[#14171b] px-3 py-2.5 text-sm text-white outline-none focus:border-[#14c38e]"
                >
                  {(Object.keys(TRACKING_TYPE_LABELS) as TrackingType[]).map((t) => (
                    <option key={t} value={t}>
                      {TRACKING_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>
              {trackingType !== 'check' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#b4bac4]">Günlük Hedef</label>
                    <input
                      type="number"
                      min={1}
                      step="any"
                      value={targetValue}
                      onChange={(e) => setTargetValue(Number(e.target.value))}
                      className="w-full rounded-xl border border-[#2f3540] bg-[#14171b] px-3 py-2 text-sm text-white outline-none focus:border-[#14c38e]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#b4bac4]">Birim</label>
                    <input
                      type="text"
                      value={unit}
                      onChange={(e) => setUnit(e.target.value)}
                      placeholder="dk, sayfa, bardak"
                      className="w-full rounded-xl border border-[#2f3540] bg-[#14171b] px-3 py-2 text-sm text-white outline-none focus:border-[#14c38e]"
                    />
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3 rounded-2xl border border-[#262a31] bg-[#1b1e23]/70 p-3.5">
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#b4bac4]">Dönem</label>
                  <select
                    value={scheduleConfig.period || 'daily'}
                    onChange={(e) =>
                      setScheduleConfig({ ...scheduleConfig, period: e.target.value as LimitPeriod })
                    }
                    className="w-full rounded-xl border border-[#2f3540] bg-[#14171b] px-2.5 py-2 text-sm text-white outline-none focus:border-[#14c38e]"
                  >
                    <option value="daily">Günlük</option>
                    <option value="weekly">Haftalık</option>
                    <option value="monthly">Aylık</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#b4bac4]">Sınır</label>
                  <input
                    type="number"
                    min={0}
                    value={targetValue}
                    onChange={(e) => setTargetValue(Math.max(0, Number(e.target.value)))}
                    className="w-full rounded-xl border border-[#2f3540] bg-[#14171b] px-2.5 py-2 text-sm text-white outline-none focus:border-[#14c38e]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#b4bac4]">Birim</label>
                  <input
                    type="text"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="kez, fincan"
                    className="w-full rounded-xl border border-[#2f3540] bg-[#14171b] px-2.5 py-2 text-sm text-white outline-none focus:border-[#14c38e]"
                  />
                </div>
              </div>

              {/* Savings Counter */}
              <div className="border-t border-[#262a31] pt-3">
                <p className="mb-2 text-xs font-semibold text-[#14c38e]">Tasarruf Sayacı (İsteğe bağlı)</p>
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[11px] text-[#9aa1ad]">Birim Maliyet</label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={unitCost}
                      onChange={(e) => setUnitCost(Number(e.target.value))}
                      className="w-full rounded-xl border border-[#2f3540] bg-[#14171b] px-2.5 py-2 text-sm text-white outline-none focus:border-[#14c38e]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-[#9aa1ad]">Eski Tüketim</label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={baselinePerPeriod}
                      onChange={(e) => setBaselinePerPeriod(Number(e.target.value))}
                      className="w-full rounded-xl border border-[#2f3540] bg-[#14171b] px-2.5 py-2 text-sm text-white outline-none focus:border-[#14c38e]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-[#9aa1ad]">Para Birimi</label>
                    <select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      className="w-full rounded-xl border border-[#2f3540] bg-[#14171b] px-2.5 py-2 text-sm text-white outline-none focus:border-[#14c38e]"
                    >
                      <option value="₺">₺</option>
                      <option value="$">$</option>
                      <option value="€">€</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Schedule (for More habits — all 8 schedule types!) */}
          {kind === 'more' && (
            <div className="space-y-3 rounded-2xl border border-[#262a31] bg-[#1b1e23]/70 p-3.5">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#b4bac4]">Sıklık Planı (8 Mod)</label>
                <select
                  value={scheduleType}
                  onChange={(e) => {
                    const next = e.target.value as ScheduleType;
                    setScheduleType(next);
                    if (next === 'specific_days' && !scheduleConfig.days?.length) {
                      setScheduleConfig({ days: [1, 3, 5] });
                    } else if (next === 'every_n_days' && !scheduleConfig.interval) {
                      setScheduleConfig({ interval: 2 });
                    } else if (next === 'times_per_week' && !scheduleConfig.count) {
                      setScheduleConfig({ count: 3 });
                    } else if (next === 'times_per_month' && !scheduleConfig.count) {
                      setScheduleConfig({ count: 4 });
                    } else if (next === 'nth_weekday_of_month') {
                      setScheduleConfig({ nth: 1, weekday: 6 });
                    } else if (next === 'yearly_date') {
                      setScheduleConfig({ month: 1, day: 1 });
                    }
                  }}
                  className="w-full rounded-xl border border-[#2f3540] bg-[#14171b] px-3 py-2.5 text-sm text-white outline-none focus:border-[#14c38e]"
                >
                  {(Object.keys(SCHEDULE_TYPE_LABELS) as ScheduleType[]).map((st) => (
                    <option key={st} value={st}>
                      {SCHEDULE_TYPE_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>

              {scheduleType === 'specific_days' && (
                <div className="flex flex-wrap gap-1.5">
                  {WEEKDAY_ORDER.map((d) => {
                    const active = scheduleConfig.days?.includes(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => toggleDay(d)}
                        className={`rounded-xl px-3 py-2 text-xs font-semibold transition ${
                          active ? 'bg-[#14c38e] text-[#082218]' : 'bg-[#14171b] text-[#9aa1ad] border border-[#2f3540]'
                        }`}
                      >
                        {TR_WEEKDAYS_SHORT[d]}
                      </button>
                    );
                  })}
                </div>
              )}

              {scheduleType === 'every_n_days' && (
                <div className="flex items-center gap-2 text-sm text-[#d1d5db]">
                  <span>Her</span>
                  <input
                    type="number"
                    min={2}
                    max={90}
                    value={scheduleConfig.interval || 2}
                    onChange={(e) => setScheduleConfig({ ...scheduleConfig, interval: Math.max(2, Number(e.target.value)) })}
                    className="w-20 rounded-xl border border-[#2f3540] bg-[#14171b] px-3 py-1.5 text-center text-white outline-none focus:border-[#14c38e]"
                  />
                  <span>günde bir</span>
                </div>
              )}

              {(scheduleType === 'times_per_week' || scheduleType === 'times_per_month') && (
                <div className="flex items-center gap-2 text-sm text-[#d1d5db]">
                  <span>{scheduleType === 'times_per_week' ? 'Haftada' : 'Ayda'}</span>
                  <input
                    type="number"
                    min={1}
                    max={scheduleType === 'times_per_week' ? 7 : 31}
                    value={scheduleConfig.count || 3}
                    onChange={(e) => setScheduleConfig({ ...scheduleConfig, count: Math.max(1, Number(e.target.value)) })}
                    className="w-20 rounded-xl border border-[#2f3540] bg-[#14171b] px-3 py-1.5 text-center text-white outline-none focus:border-[#14c38e]"
                  />
                  <span>kez (esnek)</span>
                </div>
              )}

              {scheduleType === 'nth_weekday_of_month' && (
                <div className="grid grid-cols-2 gap-2.5">
                  <select
                    value={scheduleConfig.nth ?? 1}
                    onChange={(e) => setScheduleConfig({ ...scheduleConfig, nth: Number(e.target.value) })}
                    className="rounded-xl border border-[#2f3540] bg-[#14171b] px-3 py-2 text-sm text-white outline-none focus:border-[#14c38e]"
                  >
                    <option value={1}>İlk (1.)</option>
                    <option value={2}>2.</option>
                    <option value={3}>3.</option>
                    <option value={4}>4.</option>
                    <option value={-1}>Son</option>
                  </select>
                  <select
                    value={scheduleConfig.weekday ?? 6}
                    onChange={(e) => setScheduleConfig({ ...scheduleConfig, weekday: Number(e.target.value) })}
                    className="rounded-xl border border-[#2f3540] bg-[#14171b] px-3 py-2 text-sm text-white outline-none focus:border-[#14c38e]"
                  >
                    {TR_WEEKDAYS_LONG.map((label, idx) => (
                      <option key={idx} value={idx}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {scheduleType === 'yearly_date' && (
                <div className="grid grid-cols-2 gap-2.5">
                  <select
                    value={scheduleConfig.month ?? 1}
                    onChange={(e) => setScheduleConfig({ ...scheduleConfig, month: Number(e.target.value) })}
                    className="rounded-xl border border-[#2f3540] bg-[#14171b] px-3 py-2 text-sm text-white outline-none focus:border-[#14c38e]"
                  >
                    {TR_MONTHS_LONG.map((m, idx) => (
                      <option key={idx} value={idx + 1}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={scheduleConfig.day ?? 1}
                    onChange={(e) => setScheduleConfig({ ...scheduleConfig, day: Math.min(31, Math.max(1, Number(e.target.value))) })}
                    className="rounded-xl border border-[#2f3540] bg-[#14171b] px-3 py-2 text-sm text-white outline-none focus:border-[#14c38e]"
                  />
                </div>
              )}

              <p className="text-xs text-[#9aa1ad]">
                <span className="text-[#14c38e] font-medium">Sonraki:</span> {nextDates.join(', ')}
              </p>
            </div>
          )}

          {/* Priority, Time & Reminder */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#b4bac4]">Öncelik</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                className="w-full rounded-xl border border-[#2f3540] bg-[#1b1e23] px-3 py-2.5 text-sm text-white outline-none focus:border-[#14c38e]"
              >
                {(Object.keys(PRIORITY_LABELS) as PriorityLevel[]).map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_LABELS[p]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#b4bac4]">Planlanan Saat</label>
              <input
                type="time"
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
                className="w-full rounded-xl border border-[#2f3540] bg-[#1b1e23] px-3 py-2.5 text-sm text-white outline-none focus:border-[#14c38e]"
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-[#262a31] bg-[#1b1e23] px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-white">Hatırlatıcı</p>
              <p className="text-xs text-[#6e7582]">Yerel bildirim gönder</p>
            </div>
            <div className="flex items-center gap-2.5">
              {reminderEnabled && (
                <input
                  type="time"
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                  className="rounded-lg border border-[#2f3540] bg-[#14171b] px-2 py-1 text-xs text-white outline-none focus:border-[#14c38e]"
                />
              )}
              <button
                type="button"
                onClick={() => setReminderEnabled((v) => !v)}
                className={`relative h-6 w-11 rounded-full transition ${
                  reminderEnabled ? 'bg-[#14c38e]' : 'bg-[#2a2e36]'
                }`}
              >
                <span
                  className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${
                    reminderEnabled ? 'left-[22px]' : 'left-0.5'
                  }`}
                />
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#b4bac4]">Başlangıç Tarihi</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-xl border border-[#2f3540] bg-[#1b1e23] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#14c38e]"
            />
          </div>

          {error && (
            <p className="rounded-xl border border-[#ef4444]/40 bg-[#ef4444]/10 px-3 py-2 text-xs text-[#fca5a5]">
              {error}
            </p>
          )}

          <div className="flex flex-col gap-2 pt-1 pb-2">
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-2xl bg-[#14c38e] py-3.5 text-sm font-bold text-white transition hover:bg-[#10b981] disabled:opacity-50"
            >
              {saving ? 'Kaydediliyor...' : habit ? 'Değişiklikleri Kaydet' : 'Alışkanlık Oluştur'}
            </button>

            {habit && onDelete && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={async () => {
                    await onDelete(habit.id, true);
                    onClose();
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-[#2f3540] bg-[#1b1e23] py-2.5 text-xs font-semibold text-[#d1d5db] hover:bg-[#22262d]"
                >
                  <Archive className="h-3.5 w-3.5" />
                  Arşivle
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (window.confirm(`"${habit.name}" kalıcı olarak silinsin mi?`)) {
                      await onDelete(habit.id, false);
                      onClose();
                    }
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-[#ef4444]/35 bg-[#ef4444]/10 py-2.5 text-xs font-semibold text-[#fca5a5] hover:bg-[#ef4444]/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Kalıcı Sil
                </button>
              </div>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
