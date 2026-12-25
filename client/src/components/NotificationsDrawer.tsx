import React, { useEffect, useState } from 'react';
import { Bell, BellRing, Check, CheckCheck, Trash2, X } from 'lucide-react';
import { api } from '../lib/api';
import { sendTestLocalNotification } from '../lib/notifications';
import type { NotificationItem } from '../types';

interface NotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
  onUnreadChange: (count: number) => void;
  onToast: (title: string, body?: string, tone?: 'success' | 'info' | 'warning' | 'error') => void;
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({
  open,
  onClose,
  onUnreadChange,
  onToast,
}) => {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getNotifications();
      setItems(res.notifications || []);
      onUnreadChange(res.unreadCount || 0);
    } catch (err) {
      onToast('Bildirimler yüklenemedi', err instanceof Error ? err.message : undefined, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) void load();
  }, [open]);

  if (!open) return null;

  const markRead = async (id: number) => {
    try {
      await api.markNotificationRead(id);
      const next = items.map((n) => (n.id === id ? { ...n, is_read: true } : n));
      setItems(next);
      onUnreadChange(next.filter((n) => !n.is_read).length);
    } catch {
      // ignore
    }
  };

  const markAllRead = async () => {
    try {
      await api.markAllNotificationsRead();
      setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
      onUnreadChange(0);
      onToast('Tümü okundu olarak işaretlendi', undefined, 'success');
    } catch {
      // ignore
    }
  };

  const remove = async (id: number) => {
    try {
      await api.deleteNotification(id);
      const next = items.filter((n) => n.id !== id);
      setItems(next);
      onUnreadChange(next.filter((n) => !n.is_read).length);
    } catch {
      // ignore
    }
  };

  const testNotif = async () => {
    try {
      await sendTestLocalNotification();
      onToast('Test bildirimi gönderildi', 'Yerel bildirim kanalı aktif.', 'success');
    } catch (err) {
      onToast('Test bildirimi gönderilemedi', err instanceof Error ? err.message : undefined, 'warning');
    }
  };

  const unread = items.filter((i) => !i.is_read).length;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs animate-fade-in" onClick={onClose}>
      <div
        className="flex h-full w-full max-w-sm flex-col border-l border-[#2a2e36] bg-[#13161a] shadow-2xl pt-safe pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#262a31] px-4 py-3.5">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-[#14c38e]" />
            <h2 className="text-base font-bold text-white">Bildirimler</h2>
            {unread > 0 && (
              <span className="rounded-full bg-[#14c38e]/20 px-2 py-0.5 text-xs font-semibold text-[#14c38e]">
                {unread}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            {unread > 0 && (
              <button
                onClick={markAllRead}
                className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#14c38e] hover:bg-[#14c38e]/10"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Tümü okundu
              </button>
            )}
            <button
              onClick={onClose}
              className="rounded-xl p-1.5 text-[#9aa1ad] hover:bg-[#22262d] hover:text-white"
              aria-label="Kapat"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="border-b border-[#22262d] px-4 py-2.5">
          <button
            onClick={testNotif}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#2f3540] bg-[#1b1e23] px-3 py-2 text-xs font-semibold text-[#e5e7eb] transition hover:border-[#14c38e]/50 hover:text-[#14c38e]"
          >
            <BellRing className="h-4 w-4" />
            Yerel Test Bildirimi Gönder
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-3">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-sm text-[#6e7582]">Yükleniyor...</div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#1b1e23] text-[#6e7582]">
                <Bell className="h-6 w-6" />
              </div>
              <p className="text-sm font-medium text-[#d1d5db]">Henüz bildirim yok</p>
              <p className="mt-1 max-w-[220px] text-xs text-[#6e7582]">
                Hatırlatıcılar, rozetler ve seviye atlamalar burada görünür.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {items.map((n) => {
                const isUnread = !n.is_read;
                return (
                  <div
                    key={n.id}
                    className={`rounded-2xl border p-3 transition ${
                      isUnread
                        ? 'border-[#14c38e]/40 bg-[#14c38e]/[0.07]'
                        : 'border-[#262a31] bg-[#1b1e23]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          {isUnread && <span className="h-2 w-2 shrink-0 rounded-full bg-[#14c38e]" />}
                          <p className="truncate text-sm font-semibold text-white">{n.title}</p>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[#b4bac4]">{n.body}</p>
                        <p className="mt-1.5 text-[10px] text-[#6e7582]">
                          {new Date(n.created_at).toLocaleString('tr-TR', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col gap-1">
                        {isUnread && (
                          <button
                            onClick={() => markRead(n.id)}
                            className="rounded-lg p-1.5 text-[#14c38e] hover:bg-[#14c38e]/15"
                            title="Okundu işaretle"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => remove(n.id)}
                          className="rounded-lg p-1.5 text-[#6e7582] hover:bg-[#ef4444]/15 hover:text-[#ef4444]"
                          title="Sil"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
