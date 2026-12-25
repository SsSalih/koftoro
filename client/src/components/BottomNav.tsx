import React from 'react';
import { BarChart3, Route, Settings, Sparkles, Trophy } from 'lucide-react';

export type TabKey = 'today' | 'reports' | 'pro' | 'coach' | 'settings';

interface BottomNavProps {
  active: TabKey;
  onChange: (tab: TabKey) => void;
}

const ITEMS: Array<{ key: TabKey; label: string; Icon: React.ComponentType<{ className?: string }> }> = [
  { key: 'today', label: 'Bugün', Icon: Route },
  { key: 'reports', label: 'Raporlar', Icon: BarChart3 },
  { key: 'pro', label: 'Pro', Icon: Trophy },
  { key: 'coach', label: 'Koç', Icon: Sparkles },
  { key: 'settings', label: 'Ayarlar', Icon: Settings },
];

export const BottomNav: React.FC<BottomNavProps> = ({ active, onChange }) => {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-[#262a31] bg-[#14171b]/95 backdrop-blur-lg bottom-nav-safe">
      <div className="mx-auto grid max-w-lg grid-cols-5 px-1 pt-1.5">
        {ITEMS.map(({ key, label, Icon }) => {
          const isActive = active === key;
          return (
            <button
              key={key}
              onClick={() => onChange(key)}
              className={`group flex flex-col items-center gap-0.5 rounded-xl py-1.5 transition-colors ${
                isActive ? 'text-[#14c38e]' : 'text-[#7c8390] hover:text-[#d0d5dd]'
              }`}
            >
              <div
                className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                  isActive ? 'bg-[#14c38e]/16' : 'bg-transparent group-hover:bg-[#22262d]'
                }`}
              >
                <Icon className="h-[19px] w-[19px]" />
              </div>
              <span className="text-[11px] font-medium leading-none">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
