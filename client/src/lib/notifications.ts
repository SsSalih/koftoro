import { App } from '@capacitor/app';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { ScheduledReminder } from '../types';
import { api, getToken, isNativePlatform } from './api';
import { getTodayStr } from './date';

const CHANNEL_ID = 'koftoro_reminders';
const WEB_FIRED_KEY = 'koftoro_web_fired_reminders';

type ToastCallback = (title: string, body: string) => void;
let toastCallback: ToastCallback | null = null;
let webTimerId: number | null = null;
let cachedSchedule: ScheduledReminder[] = [];
let appResumeAttached = false;

export function registerReminderToastHandler(cb: ToastCallback | null) {
  toastCallback = cb;
}

export async function triggerHaptic(style: 'light' | 'medium' = 'light'): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await Haptics.impact({
      style: style === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light,
    });
  } catch {
    // ignore on unsupported devices
  }
}

function hashToIntId(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i++) {
    h = (Math.imul(31, h) + input.charCodeAt(i)) | 0;
  }
  const positive = Math.abs(h) % 2000000000;
  return positive > 0 ? positive : 1;
}

function loadFiredWebReminders(): Set<string> {
  try {
    const raw = localStorage.getItem(WEB_FIRED_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as string[];
    return new Set(arr.slice(-150));
  } catch {
    return new Set();
  }
}

function saveFiredWebReminders(set: Set<string>) {
  try {
    localStorage.setItem(WEB_FIRED_KEY, JSON.stringify([...set].slice(-150)));
  } catch {
    // ignore
  }
}

export async function getNotificationPermissionState(): Promise<'granted' | 'denied' | 'prompt' | 'unsupported'> {
  if (isNativePlatform()) {
    try {
      const status = await LocalNotifications.checkPermissions();
      if (status.display === 'granted') return 'granted';
      if (status.display === 'denied') return 'denied';
      return 'prompt';
    } catch {
      return 'unsupported';
    }
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  return 'prompt';
}

export async function ensureAndroidChannel(): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await LocalNotifications.createChannel({
      id: CHANNEL_ID,
      name: 'Koftoro Hatırlatıcılar',
      description: 'Günlük alışkanlık ve rutin hatırlatıcıları',
      importance: 4, // HIGH
      visibility: 1,
      vibration: true,
      lights: true,
      lightColor: '#14c38e',
    });
  } catch {
    // ignore if non-Android native or already created
  }
}

export async function requestNotificationPermissions(): Promise<'granted' | 'denied' | 'prompt' | 'unsupported'> {
  if (isNativePlatform()) {
    try {
      await ensureAndroidChannel();
      const res = await LocalNotifications.requestPermissions();
      if (res.display === 'granted') return 'granted';
      if (res.display === 'denied') return 'denied';
      return 'prompt';
    } catch {
      return 'unsupported';
    }
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const res = await Notification.requestPermission();
    return res === 'granted' ? 'granted' : res === 'denied' ? 'denied' : 'prompt';
  } catch {
    return 'unsupported';
  }
}

function checkDueWebReminders() {
  if (isNativePlatform()) return;
  const now = Date.now();
  const fired = loadFiredWebReminders();
  let changed = false;

  for (const r of cachedSchedule) {
    const triggerMs = new Date(r.triggerAtISO).getTime();
    if (!Number.isFinite(triggerMs)) continue;
    const key = `${r.id}_${r.date}_${r.time}`;
    if (fired.has(key)) continue;

    // Fire if due within the last 10 minutes
    if (triggerMs <= now && now - triggerMs <= 10 * 60 * 1000) {
      fired.add(key);
      changed = true;
      toastCallback?.(r.title || r.habitName, r.body || `${r.habitName} için zamanı geldi!`);
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification(r.title || 'Koftoro Hatırlatıcı', {
            body: r.body || r.habitName,
            icon: '/favicon.svg',
            tag: key,
          });
        } catch {
          // ignore browser notification block
        }
      }
    }
  }

  if (changed) saveFiredWebReminders(fired);
}

export function startWebReminderWatcher() {
  if (isNativePlatform()) return;
  if (webTimerId !== null) return;
  checkDueWebReminders();
  webTimerId = window.setInterval(checkDueWebReminders, 60000);
}

export function stopWebReminderWatcher() {
  if (webTimerId !== null) {
    window.clearInterval(webTimerId);
    webTimerId = null;
  }
}

export async function syncLocalNotifications(): Promise<{ scheduledCount: number }> {
  if (!getToken()) return { scheduledCount: 0 };

  let reminders: ScheduledReminder[] = [];
  try {
    const res = await api.getNotificationSchedule(7, getTodayStr());
    reminders = Array.isArray(res.reminders) ? res.reminders : [];
    cachedSchedule = reminders;
  } catch {
    return { scheduledCount: 0 };
  }

  const now = Date.now();
  const futureReminders = reminders.filter((r) => {
    const ms = new Date(r.triggerAtISO).getTime();
    return Number.isFinite(ms) && ms > now + 5000;
  });

  if (isNativePlatform()) {
    try {
      await ensureAndroidChannel();
      const pending = await LocalNotifications.getPending();
      if (pending.notifications.length > 0) {
        await LocalNotifications.cancel({
          notifications: pending.notifications.map((n) => ({ id: n.id })),
        });
      }

      if (futureReminders.length > 0) {
        const perm = await LocalNotifications.checkPermissions();
        if (perm.display === 'granted') {
          const notifications = futureReminders.slice(0, 60).map((r) => ({
            id: hashToIntId(`${r.id}_${r.date}_${r.time}`),
            title: r.title || r.habitName,
            body: r.body || `${r.habitName} için hazır mısın?`,
            channelId: CHANNEL_ID,
            schedule: { at: new Date(r.triggerAtISO), allowWhileIdle: true },
            sound: undefined,
            extra: { habitId: r.habitId, date: r.date },
          }));
          await LocalNotifications.schedule({ notifications });
          return { scheduledCount: notifications.length };
        }
      }
    } catch {
      // swallow native scheduling errors silently
    }
    return { scheduledCount: 0 };
  }

  startWebReminderWatcher();
  checkDueWebReminders();
  return { scheduledCount: futureReminders.length };
}

export async function sendTestLocalNotification(): Promise<void> {
  const title = 'Koftoro Test Bildirimi';
  const body = 'Harika! Hatırlatıcıların sorunsuz çalışıyor.';

  if (isNativePlatform()) {
    const perm = await requestNotificationPermissions();
    if (perm !== 'granted') {
      throw new Error('Bildirim izni verilmedi. Android ayarlarından bildirimleri açabilirsin.');
    }
    await ensureAndroidChannel();
    await LocalNotifications.schedule({
      notifications: [
        {
          id: Math.floor(Date.now() % 2000000000),
          title,
          body,
          channelId: CHANNEL_ID,
          schedule: { at: new Date(Date.now() + 2000) },
        },
      ],
    });
    return;
  }

  toastCallback?.(title, body);
  if (typeof window !== 'undefined' && 'Notification' in window) {
    if (Notification.permission === 'default') {
      await Notification.requestPermission();
    }
    if (Notification.permission === 'granted') {
      try {
        new Notification(title, { body, icon: '/favicon.svg' });
      } catch {
        // toast already shown
      }
    }
  }
}

export function attachAppResumeNotificationSync() {
  if (!isNativePlatform() || appResumeAttached) return;
  appResumeAttached = true;
  App.addListener('appStateChange', ({ isActive }) => {
    if (isActive && getToken()) {
      void syncLocalNotifications();
    }
  }).catch(() => {});
}
