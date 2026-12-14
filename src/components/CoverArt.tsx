import React, { useEffect, useState } from 'react';
import { CoverPreset } from '../types/thivify';

interface CoverArtProps {
  preset: CoverPreset;
  label: string;
  imageUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  isPlaying?: boolean;
  className?: string;
}

const PRESET_STYLES: Record<
  CoverPreset,
  { bg: string; accent: string; ring: string; secondary: string }
> = {
  amber: {
    bg: 'from-[#8E431E] via-[#412014] to-[#1A1310]',
    accent: '#FF8A36',
    ring: '#FFC06B',
    secondary: '#D96B27',
  },
  cobalt: {
    bg: 'from-[#284B70] via-[#18293D] to-[#111720]',
    accent: '#63A4FF',
    ring: '#A8D0FF',
    secondary: '#3C74B3',
  },
  crimson: {
    bg: 'from-[#882D3B] via-[#411721] to-[#1A1014]',
    accent: '#FF6B7A',
    ring: '#FFB3BB',
    secondary: '#C94455',
  },
  emerald: {
    bg: 'from-[#245C4B] via-[#153129] to-[#0F1B18]',
    accent: '#49C69B',
    ring: '#9AE8CC',
    secondary: '#2D8A6B',
  },
  plum: {
    bg: 'from-[#653B6E] via-[#311D38] to-[#17111B]',
    accent: '#D28CE0',
    ring: '#ECC7F5',
    secondary: '#9355A1',
  },
  obsidian: {
    bg: 'from-[#423832] via-[#241E1B] to-[#131110]',
    accent: '#FFC06B',
    ring: '#F5EFE8',
    secondary: '#A89C92',
  },
};

const SIZE_CLASSES = {
  xs: 'w-10 h-10 rounded-lg',
  sm: 'w-12 h-12 rounded-xl',
  md: 'w-full aspect-square rounded-xl',
  lg: 'w-32 h-32 sm:w-40 sm:h-40 rounded-2xl',
  xl: 'w-48 h-48 sm:w-56 sm:h-56 rounded-2xl',
};

export const CoverArt: React.FC<CoverArtProps> = ({
  preset,
  label,
  imageUrl,
  size = 'md',
  isPlaying = false,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [imageUrl]);

  const palette = PRESET_STYLES[preset] || PRESET_STYLES.amber;
  const initials = label
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  if (imageUrl && !imgFailed) {
    return (
      <div
        className={`relative overflow-hidden bg-[#1A1816] ${SIZE_CLASSES[size]} shrink-0 select-none border border-white/[0.08] ${className}`}
      >
        <img
          src={imageUrl}
          alt={label}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`w-full h-full object-cover transition-transform duration-500 ${
            isPlaying ? 'scale-105' : ''
          }`}
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br ${palette.bg} ${SIZE_CLASSES[size]} shrink-0 select-none border border-white/[0.08] ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 120 120"
        className={`w-full h-full opacity-85 transition-transform duration-700 ${
          isPlaying ? 'scale-105' : ''
        }`}
      >
        <circle
          cx="60"
          cy="60"
          r="46"
          fill="none"
          stroke={palette.ring}
          strokeOpacity="0.18"
          strokeWidth="1"
        />
        <circle
          cx="60"
          cy="60"
          r="34"
          fill="none"
          stroke={palette.accent}
          strokeOpacity="0.28"
          strokeWidth="1.2"
          strokeDasharray="6 4"
        />
        <circle
          cx="60"
          cy="60"
          r="20"
          fill={palette.secondary}
          fillOpacity="0.22"
          stroke={palette.ring}
          strokeOpacity="0.45"
          strokeWidth="1.2"
        />
        <path
          d="M 14 96 Q 42 74 60 88 T 106 72"
          fill="none"
          stroke={palette.accent}
          strokeOpacity="0.42"
          strokeWidth="1.6"
        />
        <circle cx="60" cy="60" r="4.5" fill="#11100F" stroke={palette.ring} strokeWidth="1.5" />
      </svg>
      {(size === 'lg' || size === 'xl' || size === 'md') && (
        <span
          className="absolute bottom-2.5 left-3 font-display font-bold tracking-tight text-white/80 text-xs"
          style={{ textShadow: '0 1px 6px rgba(0,0,0,0.65)' }}
        >
          {initials}
        </span>
      )}
    </div>
  );
};
