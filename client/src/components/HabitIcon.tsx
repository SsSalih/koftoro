import React from 'react';

interface PaletteEntry {
  outer: string;
  inner: string;
  glow: string;
}

const PALETTES: Record<string, PaletteEntry> = {
  indigo: { outer: '#8585ff', inner: '#6f6ef2', glow: 'rgba(124, 124, 242, 0.45)' },
  yellow: { outer: '#f2d34c', inner: '#e0b81d', glow: 'rgba(233, 200, 55, 0.42)' },
  red: { outer: '#f47272', inner: '#e64d4d', glow: 'rgba(238, 93, 93, 0.45)' },
  purple: { outer: '#ba82ff', inner: '#9b58eb', glow: 'rgba(168, 109, 242, 0.45)' },
  pink: { outer: '#ff7fb8', inner: '#e94f97', glow: 'rgba(240, 98, 165, 0.45)' },
  rose: { outer: '#ff708c', inner: '#e84364', glow: 'rgba(242, 91, 120, 0.45)' },
  blue: { outer: '#639cff', inner: '#3f7cf0', glow: 'rgba(74, 133, 246, 0.45)' },
  sky: { outer: '#74a5ff', inner: '#4c86f5', glow: 'rgba(91, 143, 249, 0.45)' },
  emerald: { outer: '#3cd8a4', inner: '#1bb784', glow: 'rgba(20, 195, 142, 0.45)' },
  green: { outer: '#62cf79', inner: '#3aa853', glow: 'rgba(72, 184, 97, 0.45)' },
  orange: { outer: '#ff9d54', inner: '#ec7424', glow: 'rgba(245, 136, 61, 0.45)' },
  brown: { outer: '#c99c72', inner: '#a17349', glow: 'rgba(179, 134, 92, 0.42)' },
  slate: { outer: '#9ba9bd', inner: '#728299', glow: 'rgba(134, 149, 170, 0.38)' },
};

function renderGlyph(icon: string) {
  const stroke = '#181a1f';
  const sw = 1.85;

  switch (icon) {
    case 'early_bed':
      return (
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M17.8 14.5A7 7 0 0 1 9.5 6.2a7 7 0 1 0 8.3 8.3Z"
            fill="#f7f9ff"
          />
          <path d="M14.5 5.2h2.4l-2.4 2.8h2.4" fill="none" strokeWidth="1.5" />
          <path d="M18.2 8.2h1.8l-1.8 2h1.8" fill="none" strokeWidth="1.35" />
        </g>
      );

    case 'early_wake':
      return (
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <path d="M6.2 5.4 4 7.4M17.8 5.4 20 7.4" fill="none" />
          <path d="M7 18.8 5.8 20.5M17 18.8 18.2 20.5" fill="none" />
          <circle cx="12" cy="12.6" r="6.8" fill="#ffffff" />
          <path d="M12 8.8v3.9l2.6 1.5" fill="none" />
        </g>
      );

    case 'exercise':
      return (
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <path d="M11 8.8a2.3 2.3 0 1 1 4.6 0" fill="none" />
          <circle cx="13.4" cy="12.8" r="4.1" fill="#ffffff" />
          <rect x="4.5" y="13.2" width="2.6" height="5.2" rx="1" fill="#f05a5a" transform="rotate(-20 5.8 15.8)" />
          <rect x="11.2" y="11" width="2.6" height="5.2" rx="1" fill="#f05a5a" transform="rotate(-20 12.5 13.6)" />
          <line x1="7" y1="15.2" x2="11.4" y2="13.6" stroke="#181a1f" strokeWidth="2.4" />
          <line x1="7" y1="15.2" x2="11.4" y2="13.6" stroke="#ffffff" strokeWidth="1" />
        </g>
      );

    case 'read':
      return (
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <path d="M3.5 7.2c2.8-.7 5.7-.3 8.5 1.4 2.8-1.7 5.7-2.1 8.5-1.4v10.1c-2.8-.7-5.7-.3-8.5 1.4-2.8-1.7-5.7-2.1-8.5-1.4V7.2Z" fill="#ffffff" />
          <line x1="12" y1="8.6" x2="12" y2="18.6" />
          <path d="M6.4 10.6h3M6.4 13.2h3M14.6 10.6h3M14.6 13.2h3" fill="none" strokeWidth="1.4" />
        </g>
      );

    case 'skincare':
      return (
        <g stroke={stroke} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4.2l1.6 4.7 4.7 1.6-4.7 1.6L12 16.8l-1.6-4.7-4.7-1.6 4.7-1.6L12 4.2Z" fill="#ff9ac7" />
          <path d="M17.8 4.8l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2Z" fill="#ffd1e6" />
          <path d="M7 15.2l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z" fill="#ffd1e6" />
        </g>
      );

    case 'study':
      return (
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <path d="M2.8 10.2 12 5.6l9.2 4.6L12 14.8 2.8 10.2Z" fill="#7aaeff" />
          <path d="M6.8 12.4v4c0 1.4 2.4 2.6 5.2 2.6s5.2-1.2 5.2-2.6v-4" fill="#5e96f7" />
          <path d="M20.2 10.8v5.5" fill="none" />
          <circle cx="20.2" cy="17" r="1.2" fill="#e9c837" />
        </g>
      );

    case 'meditation':
      return (
        <g stroke={stroke} strokeWidth={1.65} strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M11.8 6.2a2.6 2.6 0 0 0-4.9.9 2.4 2.4 0 0 0-1.6 4.1 2.6 2.6 0 0 0 1 4.4A2.5 2.5 0 0 0 11 18h.8V6.2Z"
            fill="#ffffff"
          />
          <path
            d="M12.2 6.2a2.6 2.6 0 0 1 4.9.9 2.4 2.4 0 0 1 1.6 4.1 2.6 2.6 0 0 1-1 4.4A2.5 2.5 0 0 1 13 18h-.8V6.2Z"
            fill="#ffffff"
          />
          <path d="M9.5 10.4c.9.1 1.4.8 1.4 1.6M14.5 10.4c-.9.1-1.4.8-1.4 1.6M8.8 14.2c1-.2 1.8.4 2.1 1.2M15.2 14.2c-1-.2-1.8.4-2.1 1.2" fill="none" strokeWidth="1.3" />
        </g>
      );

    case 'vitamin':
      return (
        <g stroke={stroke} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
          <rect x="6.5" y="4" width="7.2" height="2.6" rx="0.8" fill="#ffffff" />
          <rect x="5.4" y="6.8" width="9.4" height="12.2" rx="1.6" fill="#ff7326" />
          <rect x="5.4" y="10.2" width="9.4" height="5.6" fill="#ffffff" />
          <path d="M10.1 11.4v3.2M8.5 13h3.2" stroke="#f05a1b" strokeWidth="1.9" />
          <rect x="13" y="15.2" width="6.2" height="3.2" rx="1.6" fill="#ffffff" transform="rotate(-30 16.1 16.8)" />
        </g>
      );

    case 'walk':
      return (
        <g stroke={stroke} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12.5" cy="5.8" r="2" fill="#f7dec8" />
          <rect x="8.2" y="8.8" width="2.8" height="4.8" rx="0.8" fill="#6b513d" transform="rotate(14 9.6 11.2)" />
          <path d="M12.2 8.4l1.2 4.6" stroke="#c89266" strokeWidth="3.2" />
          <path d="M12.2 8.8l3 2.8" fill="none" />
          <path d="M12.5 13.4l-2.6 5.4M13.3 13.4l2.7 5.4" fill="none" strokeWidth="2.1" />
        </g>
      );

    case 'water':
      return (
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <path d="M5.5 6.2h9l-1.3 12.2H6.8L5.5 6.2Z" fill="#ffffff" />
          <path d="M6.1 10.6h7.8l-.8 7.8H6.9l-.8-7.8Z" fill="#4f93ff" />
          <path d="M17.2 12.6c0 0 2.5 2.7 2.5 4.2a2.5 2.5 0 0 1-5 0c0-1.5 2.5-4.2 2.5-4.2Z" fill="#7fc4ff" />
        </g>
      );

    case 'journal':
      return (
        <g stroke={stroke} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
          <rect x="5.5" y="4.8" width="13" height="14.6" rx="1.8" fill="#ffffff" />
          <path d="M8.5 3.6v2.4M12 3.6v2.4M15.5 3.6v2.4" fill="none" />
          <path d="M8.2 9.4l1 1 1.8-1.8M12.6 9.6h3.8" fill="none" strokeWidth="1.5" />
          <path d="M8.2 13l1 1 1.8-1.8M12.6 13.2h3.8" fill="none" strokeWidth="1.5" />
          <path d="M8.2 16.6l1 1 1.8-1.8M12.6 16.8h3.8" fill="none" strokeWidth="1.5" />
        </g>
      );

    case 'language':
      return (
        <g stroke={stroke} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="4.5" width="9.5" height="9.5" rx="1.6" fill="#ffffff" />
          <text x="8.75" y="11.4" textAnchor="middle" fontSize="6.8" fontWeight="700" fill="#181a1f" stroke="none">A</text>
          <rect x="10.5" y="10.2" width="9.5" height="9.5" rx="1.6" fill="#bdf0c6" />
          <text x="15.25" y="17.1" textAnchor="middle" fontSize="6.4" fontWeight="700" fill="#181a1f" stroke="none">文</text>
        </g>
      );

    case 'junk_food':
      return (
        <g stroke={stroke} strokeWidth={1.65} strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 11.2h14l-1.5 6.8a2 2 0 0 1-2 1.6h-7a2 2 0 0 1-2-1.6L5 11.2Z" fill="#ffffff" />
          <path d="M6.8 11c.2-2.2 2.2-3.5 5.2-3.5s5 1.3 5.2 3.5" fill="#e9ecf2" />
          <path d="M9.5 6.5c0-.9.8-1.4.8-2.2M13.5 6.5c0-.9.8-1.4.8-2.2" fill="none" strokeWidth="1.35" />
          <path d="M8.5 14.2h7" fill="none" strokeWidth="1.35" />
        </g>
      );

    case 'procrastination':
      return (
        <g stroke={stroke} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
          <path d="M6.8 4.8h10.4M6.8 19.2h10.4" fill="none" strokeWidth="2.1" />
          <path d="M8 5.2h8v2.2c0 2.1-4 4.1-4 4.6s4 2.5 4 4.6v2.2H8v-2.2c0-2.1 4-4.1 4-4.6s-4-2.5-4-4.6V5.2Z" fill="#ffffff" />
          <path d="M9.5 17.5h5l-2.5-3.2-2.5 3.2Z" fill="#f5883d" stroke="none" />
        </g>
      );

    case 'snacking':
      return (
        <g stroke={stroke} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
          <path d="M12.2 6.8c-1.8-.9-5.8-.5-6.2 4.3-.4 4.4 2.5 8.2 4.6 8.2.9 0 1.3-.4 1.6-.4s.7.4 1.6.4c2.1 0 5-3.8 4.6-8.2-.4-4.8-4.4-5.2-6.2-4.3Z" fill="#ef4d4d" />
          <path d="M12.2 6.6c.2-1.8 1.5-2.6 2.8-2.6" fill="none" />
          <path d="M12.8 5.2c1.2-1.6 3.1-1.3 3.4.3-1.4.8-2.7.5-3.4-.3Z" fill="#48c774" />
        </g>
      );

    case 'online_shopping':
      return (
        <g stroke={stroke} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
          <rect x="4.8" y="8.8" width="14.4" height="10.4" rx="1.4" fill="#ffffff" />
          <rect x="4" y="6.8" width="16" height="3.2" rx="1" fill="#d9ffe9" />
          <line x1="12" y1="6.8" x2="12" y2="19.2" stroke="#10b981" strokeWidth="2.2" />
          <path d="M12 6.8c-1.8-3.4-5.2-2.1-4.2-.2.4.7 2 .8 4.2.2ZM12 6.8c1.8-3.4 5.2-2.1 4.2-.2-.4.7-2 .8-4.2.2Z" fill="#14c38e" />
        </g>
      );

    case 'sugary_drinks':
      return (
        <g stroke={stroke} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
          <path d="M5.5 5.8h9.5l-1.4 13H6.9l-1.4-13Z" fill="#ffffff" />
          <path d="M6.2 10.6h8.1l-.9 8.2H7.1l-.9-8.2Z" fill="#f769ad" />
          <path d="M17.8 13.5s2.2 2.4 2.2 3.7a2.2 2.2 0 0 1-4.4 0c0-1.3 2.2-3.7 2.2-3.7Z" fill="#ff9ac7" />
        </g>
      );

    case 'video_games':
      return (
        <g stroke={stroke} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
          <path d="M6.2 9h11.6a3.2 3.2 0 0 1 3.1 2.7l.7 4.2a2.4 2.4 0 0 1-4.1 2l-2-2H8.5l-2 2a2.4 2.4 0 0 1-4.1-2l.7-4.2A3.2 3.2 0 0 1 6.2 9Z" fill="#f5eeff" />
          <path d="M8 11.4v3.2M6.4 13h3.2" fill="none" strokeWidth="1.6" />
          <circle cx="15.8" cy="12" r="0.9" fill="#9b58eb" stroke="none" />
          <circle cx="17.8" cy="13.8" r="0.9" fill="#f062a5" stroke="none" />
        </g>
      );

    case 'smoking':
      return (
        <g stroke={stroke} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="13.2" width="16" height="3.8" rx="0.8" fill="#ffffff" />
          <rect x="4" y="13.2" width="4.5" height="3.8" rx="0.6" fill="#9aa5b5" />
          <rect x="17.6" y="13.2" width="2.4" height="3.8" fill="#5e6878" />
          <path d="M18.6 11.2c0-1.4-1.4-1.8-1.4-3.2s1.2-1.8 1.2-3" fill="none" stroke="#f0f2f5" strokeWidth="1.4" />
          <path d="M15.8 11c0-1.2-1-1.6-1-2.8" fill="none" stroke="#e2e6ec" strokeWidth="1.2" />
        </g>
      );

    case 'coffee':
      return (
        <g stroke={stroke} strokeWidth={1.65} strokeLinecap="round" strokeLinejoin="round">
          <path d="M6.2 10.2h9.2v4.3a4.6 4.6 0 0 1-9.2 0v-4.3Z" fill="#ffffff" />
          <path d="M15.4 11.2h1.6a2 2 0 0 1 0 4h-1.8" fill="none" />
          <ellipse cx="10.8" cy="10.2" rx="4.6" ry="1.3" fill="#8b5a34" />
          <ellipse cx="11" cy="18.8" rx="6.2" ry="1.5" fill="#f5ede5" />
          <path d="M9 7.2c0-.9.6-1.2.6-2M12.4 7.2c0-.9.6-1.2.6-2" fill="none" strokeWidth="1.3" />
        </g>
      );

    case 'social_media':
      return (
        <g stroke={stroke} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
          <rect x="6.8" y="3.8" width="10.4" height="16.4" rx="2" fill="#e8f1ff" />
          <rect x="8.2" y="5.8" width="7.6" height="11.2" rx="0.8" fill="#5e96f7" />
          <circle cx="12" cy="18.6" r="0.7" fill="#181a1f" stroke="none" />
          <path d="M9.6 10.4 13.8 7.6" stroke="#ffffff" strokeWidth="1.35" opacity="0.85" />
        </g>
      );

    case 'nail_biting':
      return (
        <g stroke={stroke} strokeWidth={1.65} strokeLinecap="round" strokeLinejoin="round">
          <path d="M7.5 13V8a1.2 1.2 0 0 1 2.4 0v3.2M9.9 10.8V6.2a1.2 1.2 0 0 1 2.4 0v4.6M12.3 10.8V6.8a1.2 1.2 0 0 1 2.4 0v4.4M14.7 11.4V8.5a1.2 1.2 0 0 1 2.4 0v5.5a5 5 0 0 1-5 5h-1.2a4.5 4.5 0 0 1-4.3-3.2L5.3 12.6a1.1 1.1 0 0 1 2.1-.6l.1.9" fill="#fff0f3" />
        </g>
      );

    case 'screen_in_bed':
      return (
        <g stroke={stroke} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
          <rect x="3.5" y="12.5" width="17" height="5.5" rx="1.2" fill="#ffffff" />
          <path d="M3.5 9.5v9.8M20.5 13v6.3" fill="none" strokeWidth="1.9" />
          <circle cx="7.4" cy="10.8" r="2.2" fill="#fff6eb" />
          <path d="M9.8 11.2h6.8a2 2 0 0 1 2 2v1.8H9.8v-3.8Z" fill="#a5b4fc" />
          <path d="M13 5.2h1.6l-1.6 1.8h1.6M15.8 7h1.4l-1.4 1.6h1.4" fill="none" strokeWidth="1.25" />
        </g>
      );

    case 'late_nights':
      return (
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <path d="M17 14.8A6.8 6.8 0 0 1 9.5 5.4a7.2 7.2 0 1 0 7.5 9.4Z" fill="#ffffff" />
        </g>
      );

    case 'target':
      return (
        <g stroke={stroke} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="7.5" fill="#ffffff" />
          <circle cx="12" cy="12" r="4.5" fill="#14c38e" />
          <circle cx="12" cy="12" r="1.8" fill="#ffffff" />
        </g>
      );

    case 'trophy':
      return (
        <g stroke={stroke} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
          <path d="M7.5 5.5h9v4.2a4.5 4.5 0 0 1-9 0V5.5Z" fill="#ffd94a" />
          <path d="M7.5 7H5a2 2 0 0 0 2 2.8M16.5 7H19a2 2 0 0 1-2 2.8" fill="none" />
          <path d="M12 14.2v3.6M8.5 18.8h7" fill="none" strokeWidth="2" />
        </g>
      );

    case 'flame':
      return (
        <g stroke={stroke} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
          <path d="M12.2 4.2s5 4 5 8.8a5.2 5.2 0 0 1-10.4 0c0-2.5 1.4-4.6 2.8-6.1.2 1.7 1.3 2.5 1.3 2.5s.3-3.2 1.3-5.2Z" fill="#ff9d54" />
          <path d="M12 12.2s2 1.4 2 3.1a2 2 0 0 1-4 0c0-1.7 2-3.1 2-3.1Z" fill="#fff099" />
        </g>
      );

    case 'heart':
    default:
      return (
        <g stroke={stroke} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 18.8s-6.8-4.2-6.8-8.8a3.8 3.8 0 0 1 6.8-2.2 3.8 3.8 0 0 1 6.8 2.2c0 4.6-6.8 8.8-6.8 8.8Z" fill="#ffffff" />
        </g>
      );
  }
}

export interface HabitIconProps {
  icon: string;
  color?: string;
  size?: number;
  selected?: boolean;
  dimmed?: boolean;
  className?: string;
}

export const HabitIcon: React.FC<HabitIconProps> = ({
  icon,
  color = 'emerald',
  size = 64,
  selected = false,
  dimmed = false,
  className = '',
}) => {
  const palette = PALETTES[color] || PALETTES.emerald;
  const innerSize = Math.round(size * 0.74);
  const svgSize = Math.round(size * 0.56);

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center rounded-full transition-transform duration-150 ${
        selected ? 'scale-105' : ''
      } ${dimmed ? 'opacity-45 grayscale-[35%]' : ''} ${className}`}
      style={{
        width: size,
        height: size,
        background: `radial-gradient(circle at 30% 25%, ${palette.outer}, ${palette.inner})`,
        boxShadow: selected
          ? `0 0 0 3px #14c38e, 0 0 22px ${palette.glow}`
          : `0 6px 16px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255,255,255,0.22)`,
      }}
    >
      <div
        className="flex items-center justify-center rounded-full"
        style={{
          width: innerSize,
          height: innerSize,
          backgroundColor: palette.inner,
          boxShadow: 'inset 0 2px 5px rgba(0,0,0,0.16), 0 0 0 1px rgba(255,255,255,0.12)',
        }}
      >
        <svg viewBox="0 0 24 24" width={svgSize} height={svgSize} className="overflow-visible">
          {renderGlyph(icon)}
        </svg>
      </div>
    </div>
  );
};
