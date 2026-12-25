import React from 'react';
import { CheckCircle2, AlertTriangle, Info, X, XCircle } from 'lucide-react';
import type { ToastMessage } from '../types';

interface ToastStackProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastStack: React.FC<ToastStackProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-50 mx-auto flex max-w-md flex-col gap-2 px-3 pt-safe">
      {toasts.map((t) => {
        const tone = t.tone || 'info';
        const border =
          tone === 'success'
            ? 'border-[#14c38e]/50'
            : tone === 'warning'
              ? 'border-[#f59e0b]/50'
              : tone === 'error'
                ? 'border-[#ef4444]/50'
                : 'border-[#3a404c]';
        const Icon =
          tone === 'success'
            ? CheckCircle2
            : tone === 'warning'
              ? AlertTriangle
              : tone === 'error'
                ? XCircle
                : Info;
        const iconColor =
          tone === 'success'
            ? 'text-[#14c38e]'
            : tone === 'warning'
              ? 'text-[#f59e0b]'
              : tone === 'error'
                ? 'text-[#ef4444]'
                : 'text-[#60a5fa]';

        return (
          <div
            key={t.id}
            className={`pointer-events-auto animate-slide-up flex items-start gap-2.5 rounded-2xl border ${border} bg-[#1b1e23]/95 px-3.5 py-3 shadow-2xl backdrop-blur-md`}
          >
            <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${iconColor}`} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-white">{t.title}</p>
              {t.body && <p className="mt-0.5 text-xs leading-relaxed text-[#b4bac4]">{t.body}</p>}
            </div>
            <button
              onClick={() => onDismiss(t.id)}
              className="rounded-lg p-1 text-[#6e7582] hover:bg-[#2a2e36] hover:text-white"
              aria-label="Kapat"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
