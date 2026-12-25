import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCircle2,
  Download,
  KeyRound,
  LogOut,
  PauseCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Server,
  Trash2,
  Upload,
  User as UserIcon,
  Wifi,
} from 'lucide-react';
import { api, getServerUrl, normalizeServerUrl, setServerUrl } from '../lib/api';
import { formatDateShortTR, getTodayStr } from '../lib/date';
import {
  getNotificationPermissionState,
  requestNotificationPermissions,
  sendTestLocalNotification,
  syncLocalNotifications,
} from '../lib/notifications';
import type { Habit, PauseRecord, User } from '../types';

interface SettingsScreenProps {
  user: User;
  habits: Habit[];
  onUserUpdated: (user: User) => void;
  onLogout: () => void;
  onOpenNotifications: () => void;
  onReopenOnboarding: () => void;
  onDataImported: () => void;
  onToast: (title: string, body?: string, tone?: 'success' | 'info' | 'warning' | 'error') => void;
  scrollToPauses?: boolean;
  onClearScrollToPauses?: () => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  user,
  habits,
  onUserUpdated,
  onLogout,
  onOpenNotifications,
  onReopenOnboarding,
  onDataImported,
  onToast,
  scrollToPauses,
  onClearScrollToPauses,
}) => {
  const pausesRef = useRef<HTMLElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [displayName, setDisplayName] = useState(user.display_name || user.displayName || user.username);
  const [weekStartDay, setWeekStartDay] = useState(user.week_start_day ?? user.weekStartDay ?? 1);
  const [timezone, setTimezone] = useState(user.timezone || 'Europe/Istanbul');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);

  const [pauses, setPauses] = useState<PauseRecord[]>([]);
  const [pauseHabitId, setPauseHabitId] = useState<string>('');
  const [pauseStart, setPauseStart] = useState(getTodayStr());
  const [pauseEnd, setPauseEnd] = useState(getTodayStr());
  const [pauseReason, setPauseReason] = useState('Tatil');

  const [serverInput, setServerInput] = useState(getServerUrl());
  const [testingServer, setTestingServer] = useState(false);

  const [permState, setPermState] = useState<'granted' | 'denied' | 'prompt' | 'unsupported'>('prompt');
  const [syncingNotifs, setSyncingNotifs] = useState(false);

  useEffect(() => {
    void api.getPauses().then((r) => setPauses(r.pauses || [])).catch(() => {});
    void getNotificationPermissionState().then(setPermState);
  }, []);

  useEffect(() => {
    if (scrollToPauses && pausesRef.current) {
      pausesRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      onClearScrollToPauses?.();
    }
  }, [scrollToPauses, onClearScrollToPauses]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await api.updateSettings({
        displayName: displayName.trim(),
        weekStartDay: Number(weekStartDay),
        timezone: timezone.trim() || 'Europe/Istanbul',
      });
      onUserUpdated(res.user);
      onToast('Profil güncellendi', undefined, 'success');
    } catch (err) {
      onToast('Güncellenemedi', err instanceof Error ? err.message : undefined, 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      onToast('Şifre en az 6 karakter olmalı', undefined, 'warning');
      return;
    }
    setSavingPwd(true);
    try {
      await api.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      onToast('Şifre değiştirildi', undefined, 'success');
    } catch (err) {
      onToast('Şifre değiştirilemedi', err instanceof Error ? err.message : undefined, 'error');
    } finally {
      setSavingPwd(false);
    }
  };

  const handleAddPause = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createPause({
        habit_id: pauseHabitId ? Number(pauseHabitId) : null,
        start_date: pauseStart,
        end_date: pauseEnd,
        reason: pauseReason.trim() || 'Mola',
      });
      const r = await api.getPauses();
      setPauses(r.pauses || []);
      void syncLocalNotifications();
      onToast('Mola eklendi', 'Seçili günlerde skorun korunacak.', 'success');
    } catch (err) {
      onToast('Mola eklenemedi', err instanceof Error ? err.message : undefined, 'error');
    }
  };

  const handleDeletePause = async (id: number) => {
    try {
      await api.deletePause(id);
      setPauses((prev) => prev.filter((p) => p.id !== id));
      void syncLocalNotifications();
      onToast('Mola silindi', undefined, 'info');
    } catch {
      // ignore
    }
  };

  const handleTestAndSaveServer = async () => {
    setTestingServer(true);
    const normalized = normalizeServerUrl(serverInput);
    try {
      const res = await api.testHealth(normalized);
      if (res.ok) {
        await setServerUrl(normalized);
        setServerInput(normalized);
        onToast('Sunucu kaydedildi ve doğrulandı', normalized || 'Aynı kaynak (web)', 'success');
      }
    } catch (err) {
      onToast('Sunucu bağlantısı başarısız', err instanceof Error ? err.message : undefined, 'error');
    } finally {
      setTestingServer(false);
    }
  };

  const triggerDownload = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = async () => {
    try {
      const text = await api.exportBackupJson();
      triggerDownload(text, `koftoro-yedek-${getTodayStr()}.json`, 'application/json');
      onToast('JSON yedek indirildi', undefined, 'success');
    } catch (err) {
      onToast('Yedek alınamadı', err instanceof Error ? err.message : undefined, 'error');
    }
  };

  const handleExportCsv = async () => {
    try {
      const text = await api.exportBackupCsv();
      triggerDownload(text, `koftoro-kayitlar-${getTodayStr()}.csv`, 'text/csv;charset=utf-8');
      onToast('CSV yedek indirildi', undefined, 'success');
    } catch (err) {
      onToast('CSV alınamadı', err instanceof Error ? err.message : undefined, 'error');
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const raw = await file.text();
      const parsed = JSON.parse(raw);
      await api.importBackupJson(parsed);
      onDataImported();
      onToast('Yedek içe aktarıldı!', 'Verilerin güncellendi.', 'success');
    } catch (err) {
      onToast('İçe aktarma başarısız', err instanceof Error ? err.message : 'Geçerli bir JSON dosyası seç.', 'error');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="mx-auto w-full max-w-lg space-y-4 px-4 pt-safe pb-24">
      <header className="pt-2 pb-1">
        <h1 className="text-xl font-extrabold text-white">Ayarlar</h1>
        <p className="text-xs text-[#9aa1ad]">{user.email} · @{user.username}</p>
      </header>

      {/* Profile */}
      <section className="rounded-3xl border border-[#2a2e36] bg-[#1b1e23] p-4">
        <div className="mb-3 flex items-center gap-2">
          <UserIcon className="h-4 w-4 text-[#14c38e]" />
          <h2 className="text-sm font-bold text-white">Profil ve Tercihler</h2>
        </div>
        <form onSubmit={handleSaveProfile} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs text-[#9aa1ad]">Ad Soyad</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-xl border border-[#2f3540] bg-[#14171b] px-3 py-2.5 text-sm text-white outline-none focus:border-[#14c38e]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-xs text-[#9aa1ad]">Hafta Başlangıcı</label>
              <select
                value={weekStartDay}
                onChange={(e) => setWeekStartDay(Number(e.target.value))}
                className="w-full rounded-xl border border-[#2f3540] bg-[#14171b] px-3 py-2.5 text-sm text-white outline-none focus:border-[#14c38e]"
              >
                <option value={1}>Pazartesi</option>
                <option value={0}>Pazar</option>
                <option value={6}>Cumartesi</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#9aa1ad]">Saat Dilimi</label>
              <input
                type="text"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full rounded-xl border border-[#2f3540] bg-[#14171b] px-3 py-2.5 text-sm text-white outline-none focus:border-[#14c38e]"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={savingProfile}
            className="w-full rounded-xl bg-[#14c38e] py-2.5 text-xs font-bold text-[#062016]"
          >
            {savingProfile ? 'Kaydediliyor...' : 'Kaydet'}
          </button>
        </form>
      </section>

      {/* Notifications */}
      <section className="rounded-3xl border border-[#2a2e36] bg-[#1b1e23] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#14c38e]" />
            <h2 className="text-sm font-bold text-white">Bildirimler</h2>
          </div>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
              permState === 'granted'
                ? 'bg-[#14c38e]/16 text-[#5ee6b8]'
                : 'bg-[#f59e0b]/16 text-[#fcd34d]'
            }`}
          >
            {permState === 'granted' ? 'İzin Açık' : permState === 'denied' ? 'Engelli' : 'Bekleniyor'}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={async () => {
              const p = await requestNotificationPermissions();
              setPermState(p);
              if (p === 'granted') {
                void syncLocalNotifications();
                onToast('Bildirim izni verildi', undefined, 'success');
              }
            }}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-[#2f3540] bg-[#14171b] py-2.5 text-xs font-semibold text-white hover:border-[#14c38e]/50"
          >
            <CheckCircle2 className="h-3.5 w-3.5 text-[#14c38e]" />
            İzin İste
          </button>
          <button
            onClick={async () => {
              setSyncingNotifs(true);
              const { scheduledCount } = await syncLocalNotifications();
              setSyncingNotifs(false);
              onToast('Hatırlatıcılar eşitlendi', `Gelecek 7 gün için ${scheduledCount} bildirim hazır.`, 'success');
            }}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-[#2f3540] bg-[#14171b] py-2.5 text-xs font-semibold text-white hover:border-[#14c38e]/50"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#14c38e] ${syncingNotifs ? 'animate-spin' : ''}`} />
            Eşitle
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={async () => {
              try {
                await sendTestLocalNotification();
                onToast('Test bildirimi gönderildi', undefined, 'success');
              } catch (err) {
                onToast('Gönderilemedi', err instanceof Error ? err.message : undefined, 'warning');
              }
            }}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-[#2f3540] bg-[#14171b] py-2.5 text-xs font-semibold text-white hover:border-[#14c38e]/50"
          >
            <BellRing className="h-3.5 w-3.5 text-[#14c38e]" />
            Test Gönder
          </button>
          <button
            onClick={onOpenNotifications}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-[#2f3540] bg-[#14171b] py-2.5 text-xs font-semibold text-white hover:border-[#14c38e]/50"
          >
            Bildirim Merkezi
          </button>
        </div>
      </section>

      {/* Pauses Manager */}
      <section ref={pausesRef} className="rounded-3xl border border-[#2a2e36] bg-[#1b1e23] p-4 space-y-3">
        <div className="flex items-center gap-2">
          <PauseCircle className="h-4 w-4 text-indigo-400" />
          <h2 className="text-sm font-bold text-white">Molalar (Tatil / Hastalık)</h2>
        </div>
        <p className="text-xs text-[#9aa1ad]">
          Mola günlerinde alışkanlıkların kaçırılsa bile tutarlılık skorun düşmez.
        </p>

        {pauses.length > 0 && (
          <div className="space-y-2">
            {pauses.map((p) => {
              const habitName = p.habit_id ? habits.find((h) => h.id === p.habit_id)?.name || 'Alışkanlık' : 'Tüm Alışkanlıklar';
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-xl border border-indigo-400/25 bg-indigo-500/10 px-3 py-2"
                >
                  <div>
                    <p className="text-xs font-bold text-indigo-200">
                      {p.reason} · <span className="font-normal">{habitName}</span>
                    </p>
                    <p className="text-[10.5px] text-indigo-200/75">
                      {formatDateShortTR(p.start_date)} — {formatDateShortTR(p.end_date)}
                    </p>
                  </div>
                  <button
                    onClick={() => void handleDeletePause(p.id)}
                    className="rounded-lg p-1.5 text-indigo-200/70 hover:text-[#ef4444]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <form onSubmit={handleAddPause} className="space-y-2.5 border-t border-[#262a31] pt-3">
          <div className="grid grid-cols-2 gap-2">
            <input
              type="date"
              value={pauseStart}
              onChange={(e) => setPauseStart(e.target.value)}
              className="rounded-xl border border-[#2f3540] bg-[#14171b] px-2.5 py-2 text-xs text-white outline-none focus:border-[#14c38e]"
            />
            <input
              type="date"
              value={pauseEnd}
              onChange={(e) => setPauseEnd(e.target.value)}
              className="rounded-xl border border-[#2f3540] bg-[#14171b] px-2.5 py-2 text-xs text-white outline-none focus:border-[#14c38e]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={pauseHabitId}
              onChange={(e) => setPauseHabitId(e.target.value)}
              className="rounded-xl border border-[#2f3540] bg-[#14171b] px-2.5 py-2 text-xs text-white outline-none focus:border-[#14c38e]"
            >
              <option value="">Tüm alışkanlıklar</option>
              {habits.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={pauseReason}
              onChange={(e) => setPauseReason(e.target.value)}
              placeholder="Sebep (ör. Tatil)"
              className="rounded-xl border border-[#2f3540] bg-[#14171b] px-2.5 py-2 text-xs text-white outline-none focus:border-[#14c38e]"
            />
          </div>
          <button
            type="submit"
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-500/25 py-2.5 text-xs font-bold text-indigo-200 hover:bg-indigo-500/35"
          >
            <Plus className="h-3.5 w-3.5" />
            Mola Planla
          </button>
        </form>
      </section>

      {/* Server URL */}
      <section className="rounded-3xl border border-[#2a2e36] bg-[#1b1e23] p-4 space-y-2.5">
        <div className="flex items-center gap-2">
          <Server className="h-4 w-4 text-[#14c38e]" />
          <h2 className="text-sm font-bold text-white">Sunucu Bağlantısı</h2>
        </div>
        <input
          type="url"
          value={serverInput}
          onChange={(e) => setServerInput(e.target.value)}
          placeholder="http://192.168.1.25:3000 (web için boş bırak)"
          className="w-full rounded-xl border border-[#2f3540] bg-[#14171b] px-3 py-2.5 text-xs text-white outline-none focus:border-[#14c38e]"
        />
        <button
          onClick={() => void handleTestAndSaveServer()}
          disabled={testingServer}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#2f3540] bg-[#14171b] py-2.5 text-xs font-semibold text-white hover:border-[#14c38e]/50"
        >
          <Wifi className="h-3.5 w-3.5 text-[#14c38e]" />
          {testingServer ? 'Test ediliyor...' : 'Test Et ve Kaydet'}
        </button>
      </section>

      {/* Backup & Restore */}
      <section className="rounded-3xl border border-[#2a2e36] bg-[#1b1e23] p-4 space-y-2.5">
        <h2 className="text-sm font-bold text-white">Yedekleme ve Geri Yükleme</h2>
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => void handleExportJson()}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-[#2f3540] bg-[#14171b] py-2.5 text-xs font-semibold text-white hover:border-[#14c38e]/50"
          >
            <Download className="h-3.5 w-3.5 text-[#14c38e]" />
            JSON İndir
          </button>
          <button
            onClick={() => void handleExportCsv()}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-[#2f3540] bg-[#14171b] py-2.5 text-xs font-semibold text-white hover:border-[#14c38e]/50"
          >
            <Download className="h-3.5 w-3.5 text-[#60a5fa]" />
            CSV İndir
          </button>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleImportFile}
          className="hidden"
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#3a404c] bg-[#14171b] py-2.5 text-xs font-semibold text-[#d1d5db] hover:border-[#14c38e]/60"
        >
          <Upload className="h-3.5 w-3.5 text-[#14c38e]" />
          JSON Yedeği İçe Aktar
        </button>
      </section>

      {/* Change Password */}
      <section className="rounded-3xl border border-[#2a2e36] bg-[#1b1e23] p-4">
        <div className="mb-3 flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[#14c38e]" />
          <h2 className="text-sm font-bold text-white">Şifre Değiştir</h2>
        </div>
        <form onSubmit={handleChangePassword} className="space-y-2.5">
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Mevcut şifre"
            className="w-full rounded-xl border border-[#2f3540] bg-[#14171b] px-3 py-2.5 text-xs text-white outline-none focus:border-[#14c38e]"
          />
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Yeni şifre (en az 6 karakter)"
            className="w-full rounded-xl border border-[#2f3540] bg-[#14171b] px-3 py-2.5 text-xs text-white outline-none focus:border-[#14c38e]"
          />
          <button
            type="submit"
            disabled={savingPwd}
            className="w-full rounded-xl border border-[#2f3540] bg-[#14171b] py-2.5 text-xs font-bold text-white hover:border-[#14c38e]/50"
          >
            {savingPwd ? 'Güncelleniyor...' : 'Şifreyi Güncelle'}
          </button>
        </form>
      </section>

      {/* Utilities */}
      <div className="space-y-2">
        <button
          onClick={onReopenOnboarding}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[#2a2e36] bg-[#1b1e23] py-3 text-xs font-semibold text-[#d1d5db] hover:bg-[#22262d]"
        >
          <RotateCcw className="h-4 w-4" />
          Kurulum Sihirbazını Tekrar Aç
        </button>

        <button
          onClick={onLogout}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[#ef4444]/35 bg-[#ef4444]/10 py-3 text-sm font-bold text-[#fca5a5] hover:bg-[#ef4444]/20"
        >
          <LogOut className="h-4 w-4" />
          Çıkış Yap
        </button>
      </div>
    </div>
  );
};
