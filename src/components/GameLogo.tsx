import React from 'react';
import { Flame } from 'lucide-react';
import { LOGO_THEME_STYLES, LogoSettings } from '../game/logo';
import { CharacterId } from '../game/types';
import { FighterAvatar } from './FighterAvatar';

interface GameLogoProps {
  settings: LogoSettings;
  sizeClass?: string;
  onClick?: () => void;
  showCustomizeBadge?: boolean;
}

const FIGHTER_IDS: CharacterId[] = ['ryuji', 'kira', 'titan', 'meilin', 'valen'];

export const GameLogo: React.FC<GameLogoProps> = ({
  settings,
  sizeClass = 'h-10 w-10 sm:h-12 sm:w-12',
  onClick,
  showCustomizeBadge = false,
}) => {
  const theme = LOGO_THEME_STYLES[settings.theme];
  const shapeClass =
    settings.shape === 'circle'
      ? 'rounded-full'
      : settings.shape === 'hex'
        ? 'rounded-2xl rotate-3'
        : 'rounded-xl';

  const isFighter = FIGHTER_IDS.includes(settings.preset as CharacterId);

  const innerContent = () => {
    if (settings.preset === 'custom_upload' && settings.customDataUrl) {
      return (
        <img
          src={settings.customDataUrl}
          alt="Custom Game Logo"
          className={`h-full w-full object-cover ${settings.shape === 'hex' ? '-rotate-3 scale-105' : ''}`}
        />
      );
    }

    if (isFighter) {
      return (
        <div className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${theme.bg} p-0.5`}>
          <FighterAvatar
            charId={settings.preset as CharacterId}
            size={64}
            transparentBg
            className="h-full w-full"
          />
        </div>
      );
    }

    // Default: Sunset Knuckle Blazing Arcade Crest
    return (
      <div className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${theme.bg}`}>
        <Flame className="h-[62%] w-[62%] text-yellow-200 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]" />
      </div>
    );
  };

  const Tag = onClick ? 'button' : 'div';

  return (
    <Tag
      {...(onClick ? { type: 'button' as const, onClick, title: 'Customize Website & Game Logo' } : {})}
      className={`group relative shrink-0 overflow-hidden border-2 ${theme.border} ${theme.glow} ${shapeClass} ${sizeClass} ${
        onClick ? 'cursor-pointer transition hover:scale-105 active:scale-95' : ''
      }`}
    >
      {innerContent()}
      {showCustomizeBadge && (
        <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-black/70 py-0.5 text-center text-[7px] font-black tracking-wider text-amber-200 opacity-0 transition group-hover:opacity-100">
          LOGO
        </span>
      )}
    </Tag>
  );
};
