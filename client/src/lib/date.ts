import type { ScheduleConfig, ScheduleType } from '../types';

export const TR_WEEKDAYS_SHORT = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
export const TR_WEEKDAYS_LONG = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
export const TR_MONTHS_SHORT = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
export const TR_MONTHS_LONG = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
];

export function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayStr(): string {
  return formatLocalDate(new Date());
}

export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
}

export function addDaysLocal(dateStr: string, delta: number): string {
  const d = parseLocalDate(dateStr);
  d.setDate(d.getDate() + delta);
  return formatLocalDate(d);
}

export function formatDateShortTR(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  return `${d.getDate()} ${TR_MONTHS_SHORT[d.getMonth()]} ${TR_WEEKDAYS_SHORT[d.getDay()]}`;
}

export function formatDateHeaderTR(dateStr: string): string {
  const today = getTodayStr();
  if (dateStr === today) return 'Bugün';
  if (dateStr === addDaysLocal(today, -1)) return 'Dün';
  if (dateStr === addDaysLocal(today, 1)) return 'Yarın';
  const d = parseLocalDate(dateStr);
  return `${d.getDate()} ${TR_MONTHS_LONG[d.getMonth()]}`;
}

export function formatMoneyTR(amount: number, currency = '₺'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${Math.round(safe).toLocaleString('tr-TR')} ${currency}`;
}

export function isDueDateMatch(
  scheduleType: ScheduleType,
  config: ScheduleConfig,
  dateStr: string,
  startDateStr = getTodayStr(),
): boolean {
  const d = parseLocalDate(dateStr);
  const dow = d.getDay();
  if (dateStr < startDateStr) return false;

  switch (scheduleType) {
    case 'daily':
      return true;
    case 'weekdays':
      return dow >= 1 && dow <= 5;
    case 'specific_days':
      return Array.isArray(config.days) && config.days.includes(dow);
    case 'every_n_days': {
      const interval = Math.max(1, config.interval || 2);
      const start = parseLocalDate(startDateStr);
      const diff = Math.round((d.getTime() - start.getTime()) / 86400000);
      return diff >= 0 && diff % interval === 0;
    }
    case 'times_per_week':
    case 'times_per_month':
      return true;
    case 'nth_weekday_of_month': {
      const targetDow = config.weekday ?? 6;
      const nth = config.nth ?? 1;
      if (dow !== targetDow) return false;
      if (nth === -1) {
        const next = new Date(d);
        next.setDate(next.getDate() + 7);
        return next.getMonth() !== d.getMonth();
      }
      const occurrence = Math.floor((d.getDate() - 1) / 7) + 1;
      return occurrence === nth;
    }
    case 'yearly_date': {
      const month = (config.month ?? d.getMonth() + 1) - 1;
      const day = config.day ?? d.getDate();
      return d.getMonth() === month && d.getDate() === day;
    }
    default:
      return true;
  }
}

export function getNextDueLabelsTR(
  scheduleType: ScheduleType,
  config: ScheduleConfig,
  count = 3,
  startDateStr = getTodayStr(),
): string[] {
  const today = getTodayStr();
  const labels: string[] = [];

  if (scheduleType === 'times_per_week') {
    const n = config.count || 3;
    return [`Haftada herhangi ${n} gün esnek`];
  }
  if (scheduleType === 'times_per_month') {
    const n = config.count || 4;
    return [`Ayda herhangi ${n} gün esnek`];
  }

  for (let i = 0; i < 400 && labels.length < count; i++) {
    const candidate = addDaysLocal(today, i);
    if (isDueDateMatch(scheduleType, config, candidate, startDateStr)) {
      if (candidate === today) {
        labels.push('Bugün');
      } else {
        labels.push(formatDateShortTR(candidate));
      }
    }
  }
  return labels;
}

export function describeScheduleTR(
  scheduleType: ScheduleType,
  config: ScheduleConfig,
  scheduledTime?: string | null,
): string {
  let base = 'Her gün';
  switch (scheduleType) {
    case 'daily':
      base = 'Her gün';
      break;
    case 'weekdays':
      base = 'Hafta içi';
      break;
    case 'specific_days': {
      const days = [...(config.days || [])].sort((a, b) => {
        const map = (x: number) => (x === 0 ? 7 : x);
        return map(a) - map(b);
      });
      base = days.length
        ? `Her hafta: ${days.map((d) => TR_WEEKDAYS_SHORT[d]).join(', ')}`
        : 'Her hafta';
      break;
    }
    case 'every_n_days':
      base = `Her ${Math.max(1, config.interval || 2)} günde bir`;
      break;
    case 'times_per_week':
      base = `Haftada ${config.count || 3} kez`;
      break;
    case 'times_per_month':
      base = `Ayda ${config.count || 4} kez`;
      break;
    case 'nth_weekday_of_month': {
      const nthNames: Record<string, string> = {
        '1': 'ilk',
        '2': '2.',
        '3': '3.',
        '4': '4.',
        '-1': 'son',
      };
      const nthLabel = nthNames[String(config.nth ?? 1)] || 'ilk';
      const dowLabel = TR_WEEKDAYS_LONG[config.weekday ?? 6] || 'Cumartesi';
      base = `Her ay: ${nthLabel} ${dowLabel}`;
      break;
    }
    case 'yearly_date': {
      const m = TR_MONTHS_LONG[(config.month || 1) - 1] || 'Ocak';
      base = `Her yıl: ${config.day || 1} ${m}`;
      break;
    }
  }
  if (scheduledTime) {
    return `${base} · ${scheduledTime}`;
  }
  return base;
}

export function getScoreColor(score: number | null): string {
  if (score === null || score === undefined) return '#2a2e36';
  if (score >= 65) return '#14c38e';
  if (score >= 35) return '#22a87e';
  if (score >= 10) return '#5da84f';
  if (score >= -15) return '#d4a63a';
  if (score >= -45) return '#e07a3f';
  return '#dc4f58';
}

export function getScoreBgClass(score: number | null): string {
  if (score === null || score === undefined) return 'bg-[#1b1e23] border-[#2a2e36] text-[#6e7582]';
  if (score >= 60) return 'bg-[#14c38e]/22 border-[#14c38e]/50 text-[#72f5cb]';
  if (score >= 25) return 'bg-[#10b981]/18 border-[#10b981]/40 text-[#5ee6b8]';
  if (score >= -10) return 'bg-[#eab308]/16 border-[#eab308]/35 text-[#f7d86a]';
  if (score >= -45) return 'bg-[#f97316]/16 border-[#f97316]/35 text-[#fdb077]';
  return 'bg-[#ef4444]/18 border-[#ef4444]/40 text-[#fca5a5]';
}

export function getHeatmapStyle(score: number | null, isPaused?: boolean): { backgroundColor: string; borderColor: string } {
  if (isPaused) return { backgroundColor: 'rgba(99, 102, 241, 0.25)', borderColor: 'rgba(129, 140, 248, 0.4)' };
  if (score === null || score === undefined) return { backgroundColor: '#1b1e23', borderColor: '#252931' };
  if (score >= 70) return { backgroundColor: '#14c38e', borderColor: '#1be2a7' };
  if (score >= 40) return { backgroundColor: 'rgba(20, 195, 142, 0.65)', borderColor: 'rgba(20, 195, 142, 0.75)' };
  if (score >= 15) return { backgroundColor: 'rgba(20, 195, 142, 0.36)', borderColor: 'rgba(20, 195, 142, 0.48)' };
  if (score >= -15) return { backgroundColor: 'rgba(234, 179, 8, 0.34)', borderColor: 'rgba(234, 179, 8, 0.45)' };
  if (score >= -50) return { backgroundColor: 'rgba(249, 115, 22, 0.38)', borderColor: 'rgba(249, 115, 22, 0.5)' };
  return { backgroundColor: 'rgba(239, 68, 68, 0.42)', borderColor: 'rgba(239, 68, 68, 0.55)' };
}
