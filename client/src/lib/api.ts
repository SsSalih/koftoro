import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import type {
  Challenge,
  CoachResponse,
  Goal,
  GoalStep,
  Habit,
  HabitInput,
  LogMutationResponse,
  NotificationItem,
  PauseRecord,
  ReportsResponse,
  ScheduledReminder,
  TodayResponse,
  User,
} from '../types';

const SERVER_URL_KEY = 'koftoro_server_url';
const TOKEN_KEY = 'koftoro_auth_token';

let cachedServerUrl = '';
let cachedToken: string | null = null;
let hydrated = false;

export const isNativePlatform = (): boolean => {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
};

export function normalizeServerUrl(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  let normalized = trimmed.replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(normalized)) {
    normalized = `http://${normalized}`;
  }
  return normalized;
}

async function storageGet(key: string): Promise<string | null> {
  if (isNativePlatform()) {
    try {
      const { value } = await Preferences.get({ key });
      return value;
    } catch {
      return localStorage.getItem(key);
    }
  }
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

async function storageSet(key: string, value: string): Promise<void> {
  if (isNativePlatform()) {
    try {
      await Preferences.set({ key, value });
    } catch {
      // fall through to localStorage
    }
  }
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignore quota errors
  }
}

async function storageRemove(key: string): Promise<void> {
  if (isNativePlatform()) {
    try {
      await Preferences.remove({ key });
    } catch {
      // fall through
    }
  }
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export async function hydrateClientConfig(): Promise<{ serverUrl: string; token: string | null }> {
  if (hydrated) {
    return { serverUrl: cachedServerUrl, token: cachedToken };
  }
  const [url, token] = await Promise.all([storageGet(SERVER_URL_KEY), storageGet(TOKEN_KEY)]);
  cachedServerUrl = url ? normalizeServerUrl(url) : '';
  cachedToken = token || null;
  hydrated = true;
  return { serverUrl: cachedServerUrl, token: cachedToken };
}

export function getServerUrl(): string {
  return cachedServerUrl;
}

export async function setServerUrl(url: string): Promise<string> {
  const normalized = normalizeServerUrl(url);
  cachedServerUrl = normalized;
  if (normalized) {
    await storageSet(SERVER_URL_KEY, normalized);
  } else {
    await storageRemove(SERVER_URL_KEY);
  }
  return normalized;
}

export function getToken(): string | null {
  return cachedToken;
}

export async function setToken(token: string | null): Promise<void> {
  cachedToken = token;
  if (token) {
    await storageSet(TOKEN_KEY, token);
  } else {
    await storageRemove(TOKEN_KEY);
  }
}

export function buildUrl(path: string, customBase?: string): string {
  const base = customBase !== undefined ? normalizeServerUrl(customBase) : cachedServerUrl;
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${base}${cleanPath}`;
}

export class ApiError extends Error {
  status: number;
  data?: unknown;
  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

type UnauthorizedHandler = () => void;
let onUnauthorized: UnauthorizedHandler | null = null;
export function setUnauthorizedHandler(fn: UnauthorizedHandler | null) {
  onUnauthorized = fn;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  opts: { skipAuth?: boolean; customBase?: string } = {},
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (!opts.skipAuth && cachedToken) {
    headers.set('Authorization', `Bearer ${cachedToken}`);
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path, opts.customBase), {
      ...options,
      headers,
    });
  } catch (err) {
    const msg =
      err instanceof Error && err.message
        ? `Sunucuya ulaşılamadı (${err.message}). Sunucu adresini ve ağ bağlantısını kontrol et.`
        : 'Sunucuya ulaşılamadı. Sunucu adresini ve ağ bağlantısını kontrol et.';
    throw new ApiError(msg, 0);
  }

  const contentType = response.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');

  if (!response.ok) {
    const data = isJson ? await response.json().catch(() => null) : await response.text().catch(() => '');
    const errMsg =
      (data && typeof data === 'object' && 'error' in data && String((data as { error: unknown }).error)) ||
      (data && typeof data === 'object' && 'message' in data && String((data as { message: unknown }).message)) ||
      `İstek başarısız (${response.status})`;
    if (response.status === 401 && !opts.skipAuth && onUnauthorized) {
      onUnauthorized();
    }
    throw new ApiError(errMsg, response.status, data);
  }

  if (!isJson) {
    return (await response.text()) as unknown as T;
  }
  return (await response.json()) as T;
}

function mapHabitInputToServer(payload: Partial<HabitInput> & { archived?: boolean }): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (payload.name !== undefined) out.name = payload.name;
  if (payload.subtitle !== undefined) out.subtitle = payload.subtitle;
  if (payload.kind !== undefined) out.kind = payload.kind;
  if (payload.tracking_type !== undefined) out.trackingType = payload.tracking_type;
  if (payload.target_value !== undefined) out.targetValue = payload.target_value;
  if (payload.unit !== undefined) out.unit = payload.unit;
  if (payload.icon !== undefined) out.icon = payload.icon;
  if (payload.color !== undefined) out.color = payload.color;
  if (payload.schedule_type !== undefined) out.scheduleType = payload.schedule_type;
  if (payload.schedule_config !== undefined) out.scheduleConfig = payload.schedule_config;
  if (payload.scheduled_time !== undefined) out.scheduledTime = payload.scheduled_time;
  if (payload.reminder_enabled !== undefined) out.reminderEnabled = Boolean(payload.reminder_enabled);
  if (payload.reminder_time !== undefined) out.reminderTime = payload.reminder_time;
  if (payload.priority !== undefined) out.priority = payload.priority;
  if (payload.unit_cost !== undefined) out.unitCost = payload.unit_cost;
  if (payload.baseline_per_period !== undefined) out.baselinePerPeriod = payload.baseline_per_period;
  if (payload.currency !== undefined) out.currency = payload.currency;
  if (payload.start_date !== undefined) out.startDate = payload.start_date;
  if (payload.sort_order !== undefined) out.sortOrder = payload.sort_order;
  if (payload.archived !== undefined) out.archived = payload.archived;
  return out;
}

export const api = {
  async testHealth(customUrl?: string): Promise<{ ok: boolean; app?: string; version?: string; time?: string }> {
    return request('/api/health', { method: 'GET' }, { skipAuth: true, customBase: customUrl });
  },

  async register(payload: {
    email: string;
    username: string;
    password: string;
    displayName: string;
  }): Promise<{ token: string; user: User }> {
    return request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, { skipAuth: true });
  },

  async login(payload: { identifier: string; password: string }): Promise<{ token: string; user: User }> {
    return request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, { skipAuth: true });
  },

  async me(): Promise<{ user: User }> {
    return request('/api/auth/me');
  },

  async updateSettings(payload: {
    displayName?: string;
    weekStartDay?: number;
    timezone?: string;
    onboardingCompleted?: boolean;
  }): Promise<{ user: User }> {
    return request('/api/auth/settings', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async changePassword(payload: { currentPassword: string; newPassword: string }): Promise<{ ok?: boolean; message?: string }> {
    return request('/api/auth/password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getHabits(): Promise<{ habits: Habit[] }> {
    return request('/api/habits');
  },

  async createHabit(payload: HabitInput): Promise<{ habit: Habit }> {
    return request('/api/habits', {
      method: 'POST',
      body: JSON.stringify(mapHabitInputToServer(payload)),
    });
  },

  async completeOnboarding(habits: HabitInput[]): Promise<{ habits: Habit[]; user: User }> {
    return request('/api/habits/onboarding', {
      method: 'POST',
      body: JSON.stringify({ habits: habits.map(mapHabitInputToServer) }),
    });
  },

  async updateHabit(id: number, payload: Partial<HabitInput> & { archived?: boolean }): Promise<{ habit: Habit }> {
    return request(`/api/habits/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(mapHabitInputToServer(payload)),
    });
  },

  async deleteHabit(id: number, archive = false): Promise<{ ok?: boolean }> {
    const query = archive ? '?archive=true' : '';
    return request(`/api/habits/${id}${query}`, { method: 'DELETE' });
  },

  async getToday(date: string): Promise<TodayResponse> {
    return request(`/api/today?date=${encodeURIComponent(date)}`);
  },

  async putLog(payload: { habitId: number; date: string; value: number; note?: string }): Promise<LogMutationResponse> {
    return request('/api/logs', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async incrementLog(payload: { habitId: number; date: string; delta: number }): Promise<LogMutationResponse> {
    return request('/api/logs/increment', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getReports(range: '7d' | '30d' | '90d' | 'year', date: string): Promise<ReportsResponse> {
    return request(`/api/reports?range=${range}&date=${encodeURIComponent(date)}`);
  },

  async getCoach(date: string): Promise<CoachResponse> {
    return request(`/api/coach?date=${encodeURIComponent(date)}`);
  },

  async getChallenges(): Promise<{ challenges: Challenge[] }> {
    return request('/api/challenges');
  },

  async createChallenge(payload: {
    title: string;
    description?: string;
    icon?: string;
    color?: string;
    habit_id?: number | null;
    start_date: string;
    duration_days: number;
    target_days: number;
  }): Promise<{ challenge: Challenge }> {
    return request('/api/challenges', {
      method: 'POST',
      body: JSON.stringify({
        title: payload.title,
        description: payload.description,
        icon: payload.icon,
        color: payload.color,
        habitId: payload.habit_id ?? null,
        startDate: payload.start_date,
        durationDays: payload.duration_days,
        targetDays: payload.target_days,
      }),
    });
  },

  async updateChallenge(id: number, payload: Partial<Challenge>): Promise<{ challenge: Challenge }> {
    return request(`/api/challenges/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async deleteChallenge(id: number): Promise<{ ok?: boolean }> {
    return request(`/api/challenges/${id}`, { method: 'DELETE' });
  },

  async checkinChallenge(id: number, payload: { date: string; completed: boolean }): Promise<{ challenge: Challenge }> {
    return request(`/api/challenges/${id}/checkin`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getGoals(): Promise<{ goals: Goal[] }> {
    return request('/api/goals');
  },

  async createGoal(payload: {
    title: string;
    description?: string;
    icon?: string;
    color?: string;
    habit_id?: number | null;
    target_date?: string | null;
  }): Promise<{ goal: Goal }> {
    return request('/api/goals', {
      method: 'POST',
      body: JSON.stringify({
        title: payload.title,
        description: payload.description,
        icon: payload.icon,
        color: payload.color,
        habitId: payload.habit_id ?? null,
        targetDate: payload.target_date ?? null,
      }),
    });
  },

  async updateGoal(id: number, payload: Partial<Goal>): Promise<{ goal: Goal }> {
    return request(`/api/goals/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async deleteGoal(id: number): Promise<{ ok?: boolean }> {
    return request(`/api/goals/${id}`, { method: 'DELETE' });
  },

  async addGoalStep(goalId: number, title: string): Promise<{ step: GoalStep; goal?: Goal }> {
    return request(`/api/goals/${goalId}/steps`, {
      method: 'POST',
      body: JSON.stringify({ title }),
    });
  },

  async updateGoalStep(goalId: number, stepId: number, payload: { title?: string; completed?: boolean }): Promise<{ step: GoalStep; goal?: Goal }> {
    return request(`/api/goals/${goalId}/steps/${stepId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async deleteGoalStep(goalId: number, stepId: number): Promise<{ ok?: boolean; goal?: Goal }> {
    return request(`/api/goals/${goalId}/steps/${stepId}`, { method: 'DELETE' });
  },

  async getPauses(): Promise<{ pauses: PauseRecord[] }> {
    return request('/api/pauses');
  },

  async createPause(payload: {
    habit_id?: number | null;
    start_date: string;
    end_date: string;
    reason: string;
  }): Promise<{ pause: PauseRecord }> {
    return request('/api/pauses', {
      method: 'POST',
      body: JSON.stringify({
        habitId: payload.habit_id ?? null,
        startDate: payload.start_date,
        endDate: payload.end_date,
        reason: payload.reason,
      }),
    });
  },

  async deletePause(id: number): Promise<{ ok?: boolean }> {
    return request(`/api/pauses/${id}`, { method: 'DELETE' });
  },

  async getNotifications(): Promise<{ notifications: NotificationItem[]; unreadCount: number }> {
    const res = await request<{ notifications: Array<Record<string, unknown>>; unreadCount: number }>('/api/notifications');
    const normalized: NotificationItem[] = (res.notifications || []).map((n) => ({
      id: Number(n.id),
      user_id: n.user_id !== undefined ? Number(n.user_id) : n.userId !== undefined ? Number(n.userId) : undefined,
      type: String(n.type || 'info'),
      title: String(n.title || ''),
      body: String(n.body || ''),
      habit_id: (n.habit_id ?? n.habitId ?? null) as number | null,
      ref_key: (n.ref_key ?? n.refKey ?? null) as string | null,
      is_read: Boolean(n.is_read ?? n.isRead),
      created_at: String(n.created_at ?? n.createdAt ?? new Date().toISOString()),
    }));
    return { notifications: normalized, unreadCount: res.unreadCount ?? 0 };
  },

  async markNotificationRead(id: number): Promise<{ ok?: boolean }> {
    return request(`/api/notifications/${id}/read`, { method: 'POST' });
  },

  async markAllNotificationsRead(): Promise<{ ok?: boolean }> {
    return request('/api/notifications/read-all', { method: 'POST' });
  },

  async deleteNotification(id: number): Promise<{ ok?: boolean }> {
    return request(`/api/notifications/${id}`, { method: 'DELETE' });
  },

  async getNotificationSchedule(days = 7, date?: string): Promise<{ reminders: ScheduledReminder[] }> {
    const q = new URLSearchParams({ days: String(days) });
    if (date) q.set('date', date);
    return request(`/api/notifications/schedule?${q.toString()}`);
  },

  async exportBackupJson(): Promise<string> {
    const res = await fetch(buildUrl('/api/backup/export.json'), {
      headers: cachedToken ? { Authorization: `Bearer ${cachedToken}` } : {},
    });
    if (!res.ok) throw new ApiError('JSON yedek alınamadı', res.status);
    return res.text();
  },

  async exportBackupCsv(): Promise<string> {
    const res = await fetch(buildUrl('/api/backup/export.csv'), {
      headers: cachedToken ? { Authorization: `Bearer ${cachedToken}` } : {},
    });
    if (!res.ok) throw new ApiError('CSV yedek alınamadı', res.status);
    return res.text();
  },

  async importBackupJson(data: unknown): Promise<{ ok?: boolean; imported?: unknown; message?: string }> {
    return request('/api/backup/import', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
};
