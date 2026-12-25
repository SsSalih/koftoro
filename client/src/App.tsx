import React, { useCallback, useEffect, useState } from 'react';
import { StatusBar, Style } from '@capacitor/status-bar';
import { Loader2 } from 'lucide-react';
import { BottomNav, type TabKey } from './components/BottomNav';
import { HabitEditorModal } from './components/HabitEditorModal';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { ToastStack } from './components/Toast';
import { api, hydrateClientConfig, isNativePlatform, setToken, setUnauthorizedHandler } from './lib/api';
import { getTodayStr } from './lib/date';
import {
  attachAppResumeNotificationSync,
  registerReminderToastHandler,
  startWebReminderWatcher,
  stopWebReminderWatcher,
  syncLocalNotifications,
  triggerHaptic,
} from './lib/notifications';
import { AuthScreen } from './screens/AuthScreen';
import { CoachScreen } from './screens/CoachScreen';
import { OnboardingWizard } from './screens/OnboardingWizard';
import { ProScreen } from './screens/ProScreen';
import { ReportsScreen } from './screens/ReportsScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { TodayScreen } from './screens/TodayScreen';
import type {
  BadgeStatus,
  CoachAction,
  Habit,
  HabitInput,
  HabitKind,
  LogMutationResponse,
  TodayHabitItem,
  TodayResponse,
  ToastMessage,
  User,
} from './types';

function isOnboardingDone(user: User | null): boolean {
  if (!user) return false;
  return Boolean(user.onboarding_completed ?? user.onboardingCompleted);
}

export function App() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [forceOnboarding, setForceOnboarding] = useState(false);

  const [tab, setTab] = useState<TabKey>('today');
  const [selectedDate, setSelectedDate] = useState(getTodayStr());

  const [todayData, setTodayData] = useState<TodayResponse | null>(null);
  const [todayLoading, setTodayLoading] = useState(false);
  const [habits, setHabits] = useState<Habit[]>([]);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [editorDefaultKind, setEditorDefaultKind] = useState<HabitKind>('more');

  const [notifOpen, setNotifOpen] = useState(false);
  const [presetChallengeHabitId, setPresetChallengeHabitId] = useState<number | null>(null);
  const [scrollToPauses, setScrollToPauses] = useState(false);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback(
    (title: string, body?: string, tone: ToastMessage['tone'] = 'info') => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, body, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const loadTodayAndHabits = useCallback(
    async (dateStr = selectedDate) => {
      setTodayLoading(true);
      try {
        const [todayRes, habitsRes] = await Promise.all([api.getToday(dateStr), api.getHabits()]);
        setTodayData(todayRes);
        setHabits(habitsRes.habits || []);
      } catch (err) {
        pushToast('Veriler yüklenemedi', err instanceof Error ? err.message : undefined, 'error');
      } finally {
        setTodayLoading(false);
      }
    },
    [selectedDate, pushToast],
  );

  useEffect(() => {
    registerReminderToastHandler((title, body) => pushToast(title, body, 'info'));
    attachAppResumeNotificationSync();

    if (isNativePlatform()) {
      StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
      StatusBar.setBackgroundColor({ color: '#0f1114' }).catch(() => {});
    }

    setUnauthorizedHandler(() => {
      void setToken(null);
      setUser(null);
      setTodayData(null);
      setHabits([]);
    });

    (async () => {
      try {
        const { token } = await hydrateClientConfig();
        if (token) {
          const res = await api.me();
          setUser(res.user);
          if (isOnboardingDone(res.user)) {
            void syncLocalNotifications();
          }
        }
      } catch {
        await setToken(null);
        setUser(null);
      } finally {
        setBooting(false);
      }
    })();

    return () => {
      registerReminderToastHandler(null);
      stopWebReminderWatcher();
    };
  }, [pushToast]);

  useEffect(() => {
    if (user && isOnboardingDone(user) && !forceOnboarding) {
      void loadTodayAndHabits(selectedDate);
      startWebReminderWatcher();
    }
  }, [user, forceOnboarding, selectedDate, loadTodayAndHabits]);

  const handleMutationCelebrations = useCallback(
    (res: LogMutationResponse) => {
      if (res.todaySummary) {
        setTodayData(res.todaySummary);
      }
      const newBadges: BadgeStatus[] = res.newlyUnlockedBadges || [];
      for (const b of newBadges) {
        pushToast(`Yeni Rozet: ${b.title || b.name}`, b.description, 'success');
      }
      if (res.newStage) {
        const toLabel = res.newStage.name || res.newStage.label || '';
        if (toLabel) {
          pushToast(`Seviye Atladın: ${toLabel}`, 'Tutarlılık yolculuğun güçleniyor!', 'success');
        }
      } else if (
        res.stageChanged &&
        typeof res.stageChanged === 'object' &&
        'to' in res.stageChanged &&
        res.stageChanged.to
      ) {
        const toLabel =
          typeof res.stageChanged.to === 'string'
            ? res.stageChanged.to
            : res.stageChanged.to.name || res.stageChanged.to.label;
        pushToast(`Seviye Atladın: ${toLabel}`, 'Tutarlılık yolculuğun güçleniyor!', 'success');
      }
      void syncLocalNotifications();
    },
    [pushToast],
  );

  const handleToggleHabit = async (habit: TodayHabitItem) => {
    const current = habit.todayValue ?? habit.value ?? 0;
    const target = Math.max(1, habit.target_value || 1);
    const nextValue = current >= target ? 0 : target;
    try {
      await triggerHaptic(nextValue > 0 ? 'medium' : 'light');
      const res = await api.putLog({ habitId: habit.id, date: selectedDate, value: nextValue });
      handleMutationCelebrations(res);
    } catch (err) {
      pushToast('Kayıt güncellenemedi', err instanceof Error ? err.message : undefined, 'error');
    }
  };

  const handleIncrementHabit = async (habit: TodayHabitItem, delta: number) => {
    try {
      await triggerHaptic('light');
      const res = await api.incrementLog({ habitId: habit.id, date: selectedDate, delta });
      handleMutationCelebrations(res);
    } catch (err) {
      pushToast('Sayaç güncellenemedi', err instanceof Error ? err.message : undefined, 'error');
    }
  };

  const handleSetHabitValue = async (habit: TodayHabitItem, value: number) => {
    try {
      await triggerHaptic('medium');
      const res = await api.putLog({ habitId: habit.id, date: selectedDate, value });
      handleMutationCelebrations(res);
    } catch (err) {
      pushToast('Kayıt güncellenemedi', err instanceof Error ? err.message : undefined, 'error');
    }
  };

  const handleSaveHabit = async (input: HabitInput, editId?: number) => {
    if (editId) {
      await api.updateHabit(editId, input);
      pushToast('Alışkanlık güncellendi', input.name, 'success');
    } else {
      await api.createHabit(input);
      pushToast('Alışkanlık oluşturuldu', input.name, 'success');
    }
    await loadTodayAndHabits(selectedDate);
    void syncLocalNotifications();
  };

  const handleDeleteHabit = async (id: number, archive: boolean) => {
    try {
      await api.deleteHabit(id, archive);
      pushToast(archive ? 'Alışkanlık arşivlendi' : 'Alışkanlık silindi', undefined, 'info');
      await loadTodayAndHabits(selectedDate);
      void syncLocalNotifications();
    } catch (err) {
      pushToast('İşlem başarısız', err instanceof Error ? err.message : undefined, 'error');
    }
  };

  const handleCoachAction = (action: CoachAction) => {
    if (action.type === 'open_pause') {
      setTab('settings');
      setScrollToPauses(true);
    } else if (action.type === 'create_challenge') {
      setPresetChallengeHabitId(action.habitId || null);
      setTab('pro');
    } else if (action.type === 'edit_habit' || action.type === 'add_reminder') {
      const target = habits.find((h) => h.id === action.habitId);
      if (target) {
        setEditingHabit(target);
        setEditorDefaultKind(target.kind);
        setEditorOpen(true);
      } else {
        setTab('today');
      }
    }
  };

  const handleLogout = async () => {
    await setToken(null);
    stopWebReminderWatcher();
    setUser(null);
    setTodayData(null);
    setHabits([]);
    setForceOnboarding(false);
    setTab('today');
    pushToast('Çıkış yapıldı', undefined, 'info');
  };

  if (booting) {
    return (
      <div className="flex min-h-full w-full flex-col items-center justify-center bg-[#0f1114] text-white">
        <Loader2 className="h-8 w-8 animate-spin text-[#14c38e]" />
        <p className="mt-3 text-sm font-medium text-[#9aa1ad]">Koftoro yükleniyor...</p>
      </div>
    );
  }

  return (
    <div className="min-h-full w-full bg-[#0f1114] text-[#f5f6f8]">
      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      {!user ? (
        <AuthScreen
          onAuthenticated={(authedUser) => {
            setUser(authedUser);
            setForceOnboarding(false);
            if (isOnboardingDone(authedUser)) {
              void syncLocalNotifications();
            }
          }}
          onToast={pushToast}
        />
      ) : !isOnboardingDone(user) || forceOnboarding ? (
        <OnboardingWizard
          onCompleted={(updatedUser) => {
            setUser(updatedUser);
            setForceOnboarding(false);
            setTab('today');
            void loadTodayAndHabits(selectedDate);
          }}
          onToast={pushToast}
        />
      ) : (
        <>
          <main className="min-h-full w-full">
            {tab === 'today' && (
              <TodayScreen
                data={todayData}
                loading={todayLoading}
                selectedDate={selectedDate}
                onSelectDate={setSelectedDate}
                onToggleHabit={handleToggleHabit}
                onIncrementHabit={handleIncrementHabit}
                onSetHabitValue={handleSetHabitValue}
                onAddHabit={(defaultKind = 'more') => {
                  setEditingHabit(null);
                  setEditorDefaultKind(defaultKind);
                  setEditorOpen(true);
                }}
                onEditHabit={(habit) => {
                  setEditingHabit(habit);
                  setEditorDefaultKind(habit.kind);
                  setEditorOpen(true);
                }}
                onOpenNotifications={() => setNotifOpen(true)}
                onOpenPauses={() => {
                  setTab('settings');
                  setScrollToPauses(true);
                }}
              />
            )}

            {tab === 'reports' && <ReportsScreen selectedDate={selectedDate} onToast={pushToast} />}

            {tab === 'pro' && (
              <ProScreen
                habits={habits}
                onToast={pushToast}
                presetChallengeHabitId={presetChallengeHabitId}
                onClearPresetChallenge={() => setPresetChallengeHabitId(null)}
              />
            )}

            {tab === 'coach' && (
              <CoachScreen selectedDate={selectedDate} onCoachAction={handleCoachAction} onToast={pushToast} />
            )}

            {tab === 'settings' && (
              <SettingsScreen
                user={user}
                habits={habits}
                onUserUpdated={setUser}
                onLogout={handleLogout}
                onOpenNotifications={() => setNotifOpen(true)}
                onReopenOnboarding={() => setForceOnboarding(true)}
                onDataImported={() => void loadTodayAndHabits(selectedDate)}
                onToast={pushToast}
                scrollToPauses={scrollToPauses}
                onClearScrollToPauses={() => setScrollToPauses(false)}
              />
            )}
          </main>

          <BottomNav active={tab} onChange={setTab} />

          <HabitEditorModal
            open={editorOpen}
            habit={editingHabit}
            defaultKind={editorDefaultKind}
            onClose={() => setEditorOpen(false)}
            onSave={handleSaveHabit}
            onDelete={handleDeleteHabit}
          />

          <NotificationsDrawer
            open={notifOpen}
            onClose={() => setNotifOpen(false)}
            onUnreadChange={(count) =>
              setTodayData((prev) => (prev ? { ...prev, unreadNotifications: count } : prev))
            }
            onToast={pushToast}
          />
        </>
      )}
    </div>
  );
}

export default App;
