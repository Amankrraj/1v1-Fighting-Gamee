import React, { useId } from 'react';
import { CHARACTERS } from '../game/characters';
import { CharacterId } from '../game/types';

interface FighterAvatarProps {
  charId: CharacterId;
  size?: number;
  className?: string;
  flip?: boolean;
  transparentBg?: boolean;
  circle?: boolean;
}

export const FighterAvatar: React.FC<FighterAvatarProps> = ({
  charId,
  size = 64,
  className = '',
  flip = false,
  transparentBg = false,
  circle = false,
}) => {
  const uid = useId().replace(/:/g, '');
  const def = CHARACTERS[charId];
  const pal = def.palette;
  const bgGradId = `bg-${charId}-${uid}`;
  const clipId = `clip-${charId}-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={className}
      style={{ transform: flip ? 'scaleX(-1)' : undefined }}
      aria-label={def.name}
    >
      <defs>
        <linearGradient id={bgGradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={pal.uiGradient[0]} />
          <stop offset="100%" stopColor={pal.uiGradient[1]} />
        </linearGradient>
        {circle && (
          <clipPath id={clipId}>
            <circle cx="50" cy="50" r="48" />
          </clipPath>
        )}
      </defs>

      <g clipPath={circle ? `url(#${clipId})` : undefined}>
        {/* Vibrant backdrop with diagonal arcade speed-stripe (omitted when transparentBg is true) */}
        {!transparentBg && (
          <>
            {circle ? (
              <circle cx="50" cy="50" r="48" fill={`url(#${bgGradId})`} />
            ) : (
              <rect width="100" height="100" rx="14" fill={`url(#${bgGradId})`} />
            )}
            <polygon points="0,78 100,45 100,100 0,100" fill="rgba(16,8,24,0.38)" />
            <polygon points="62,0 82,0 52,100 32,100" fill="rgba(255,255,255,0.12)" />
          </>
        )}

      {/* Shoulders */}
      <path
        d="M14,100 Q22,68 50,68 Q78,68 86,100 Z"
        fill={pal.primary}
        stroke="#150d1e"
        strokeWidth="4"
      />

      {/* Neck */}
      <rect x="42" y="54" width="16" height="18" rx="4" fill={pal.skin} stroke="#150d1e" strokeWidth="3" />

      {/* Face */}
      <ellipse cx="50" cy="44" rx="22" ry="23" fill={pal.skin} stroke="#150d1e" strokeWidth="4" />

      {/* Character-specific silhouette features */}
      {charId === 'ryuji' && (
        <>
          {/* Spiky dark hair */}
          <path
            d="M25,38 L18,22 L34,24 L42,10 L54,21 L68,12 L72,26 L82,28 L73,40 Z"
            fill={pal.hair}
            stroke="#150d1e"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          {/* Crimson headband & flying tail */}
          <rect x="26" y="29" width="48" height="9" rx="3" fill={pal.accent} stroke="#150d1e" strokeWidth="3" />
          <path d="M27,33 L8,42 L13,49 L28,38 Z" fill={pal.accent} stroke="#150d1e" strokeWidth="2.5" />
          {/* Determined eyes */}
          <path d="M36,44 L46,46 L38,48 Z" fill="#181020" />
          <path d="M64,44 L54,46 L62,48 Z" fill="#181020" />
          <path d="M43,56 Q50,53 57,56" stroke="#181020" strokeWidth="3" fill="none" strokeLinecap="round" />
        </>
      )}

      {charId === 'kira' && (
        <>
          {/* Cyber shinobi cowl & scarf */}
          <path d="M24,44 Q24,14 50,14 Q76,14 76,44 Z" fill={pal.primary} stroke="#150d1e" strokeWidth="3.5" />
          <path d="M26,48 Q50,56 74,48 L72,66 Q50,74 28,66 Z" fill={pal.secondary} stroke="#150d1e" strokeWidth="3.5" />
          {/* Glowing electric cyan visor */}
          <path d="M30,36 L70,36 L66,46 L34,46 Z" fill="#22d3ee" stroke="#150d1e" strokeWidth="3" />
          <line x1="36" y1="40" x2="62" y2="40" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" />
          {/* Flowing volt scarf */}
          <path d="M22,68 L6,78 L12,88 L30,74 Z" fill={pal.accent} stroke="#150d1e" strokeWidth="3" />
        </>
      )}

      {charId === 'titan' && (
        <>
          {/* Bold Mohawk */}
          <path
            d="M41,24 L43,6 L58,8 L59,24 Z"
            fill={pal.hair}
            stroke="#150d1e"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          {/* Heavy brow & scar */}
          <path d="M33,38 L47,42 M67,38 L53,42" stroke="#181020" strokeWidth="4.5" strokeLinecap="round" />
          <circle cx="41" cy="45" r="2.6" fill="#fef08a" />
          <circle cx="59" cy="45" r="2.6" fill="#fef08a" />
          {/* Grinning jawline */}
          <path d="M39,56 L61,56 L58,61 L42,61 Z" fill="#ffffff" stroke="#181020" strokeWidth="2.5" />
          {/* Gold shoulder pauldron hints */}
          <circle cx="20" cy="84" r="14" fill={pal.secondary} stroke="#150d1e" strokeWidth="3.5" />
          <circle cx="80" cy="84" r="14" fill={pal.secondary} stroke="#150d1e" strokeWidth="3.5" />
        </>
      )}

      {charId === 'meilin' && (
        <>
          {/* Hair buns with gold lotus rings */}
          <circle cx="24" cy="24" r="11" fill={pal.hair} stroke={pal.accent} strokeWidth="3.5" />
          <circle cx="76" cy="24" r="11" fill={pal.hair} stroke={pal.accent} strokeWidth="3.5" />
          {/* Sleek bangs */}
          <path d="M27,40 Q27,18 50,18 Q73,18 73,40 L63,31 L50,36 L37,31 Z" fill={pal.hair} stroke="#150d1e" strokeWidth="3" />
          {/* Sharp emerald eyes */}
          <ellipse cx="40" cy="45" rx="4.2" ry="3" fill="#064e3b" />
          <ellipse cx="60" cy="45" rx="4.2" ry="3" fill="#064e3b" />
          <circle cx="41" cy="44" r="1.2" fill="#ffffff" />
          <circle cx="61" cy="44" r="1.2" fill="#ffffff" />
          <path d="M44,56 Q50,60 56,56" stroke="#181020" strokeWidth="2.8" fill="none" strokeLinecap="round" />
          {/* Gold collar */}
          <path d="M34,70 L50,82 L66,70" fill="none" stroke={pal.accent} strokeWidth="4" />
        </>
      )}

      {charId === 'valen' && (
        <>
          {/* Swept silver duelist hair */}
          <path
            d="M23,46 Q21,14 52,14 Q79,14 78,44 L66,30 L52,40 L36,28 Z"
            fill={pal.hair}
            stroke="#150d1e"
            strokeWidth="3.5"
          />
          {/* Crimson eyes */}
          <path d="M35,44 L46,45 L38,48 Z" fill="#e11d48" />
          <path d="M65,44 L54,45 L62,48 Z" fill="#e11d48" />
          <path d="M44,57 L56,55" stroke="#181020" strokeWidth="2.8" strokeLinecap="round" />
          {/* High crimson collar */}
          <polygon points="22,82 36,64 44,86" fill={pal.secondary} stroke="#150d1e" strokeWidth="3" />
          <polygon points="78,82 64,64 56,86" fill={pal.secondary} stroke="#150d1e" strokeWidth="3" />
        </>
      )}
      </g>
    </svg>
  );
};
