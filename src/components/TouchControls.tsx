import React from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Shield, Sparkles, Wind, Zap } from 'lucide-react';
import { TouchSize } from '../game/controls';
import { InputState } from '../game/types';

interface TouchControlsProps {
  meter: number;
  opacity?: number;
  size?: TouchSize;
  isCompactLandscape?: boolean;
  onSetInput: (key: keyof InputState, active: boolean) => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  meter,
  opacity = 0.85,
  size = 'normal',
  isCompactLandscape = false,
  onSetInput,
}) => {
  const ultReady = meter >= 100;

  const bindBtn = (key: keyof InputState, vibrateMs = 0) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      onSetInput(key, true);
      if (vibrateMs > 0 && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(vibrateMs);
        } catch {
          // ignore
        }
      }
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      onSetInput(key, false);
    },
    onPointerCancel: (e: React.PointerEvent) => {
      e.preventDefault();
      onSetInput(key, false);
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  // Responsive sizing tailored for Android phones in landscape, tablets, and portrait phones
  const dpadClass =
    size === 'compact' || isCompactLandscape
      ? 'h-10 w-10 sm:h-11 sm:w-11'
      : size === 'large'
        ? 'h-14 w-14 sm:h-16 sm:w-16'
        : 'h-12 w-12 sm:h-14 sm:w-14';

  const atkBtnClass =
    size === 'compact' || isCompactLandscape
      ? 'h-12 w-12 sm:h-13 sm:w-13'
      : size === 'large'
        ? 'h-16 w-16 sm:h-18 sm:w-18'
        : 'h-14 w-14 sm:h-16 sm:w-16';

  const dashClass =
    size === 'compact' || isCompactLandscape
      ? 'h-9 px-3 text-[10px]'
      : size === 'large'
        ? 'h-12 px-4 text-xs'
        : 'h-10 px-3.5 text-xs';

  const ultClass =
    size === 'compact' || isCompactLandscape
      ? 'h-10 px-3 text-[11px]'
      : size === 'large'
        ? 'h-13 px-5 text-sm'
        : 'h-11 px-4 text-xs sm:h-12 sm:px-5 sm:text-sm';

  return (
    <div
      style={{ opacity }}
      className="safe-area-touch pointer-events-none fixed inset-x-0 bottom-0 z-30 flex items-end justify-between pt-2 select-none"
    >
      {/* LEFT CLUSTER: D-PAD + GUARD */}
      <div className="pointer-events-auto flex items-end gap-2 touch-none">
        <div className="grid grid-cols-3 grid-rows-3 gap-1 sm:gap-1.5">
          <div />
          <button
            type="button"
            aria-label="Jump"
            {...bindBtn('up', 8)}
            className={`flex ${dpadClass} touch-none flex-col items-center justify-center rounded-xl border border-white/25 bg-[#190c26]/75 text-white shadow-lg backdrop-blur-sm active:scale-95 active:border-amber-300 active:bg-amber-500/40`}
          >
            <ArrowUp className="h-4 w-4 sm:h-5 sm:w-5" />
            <span className="text-[7px] font-black tracking-wider text-amber-200/90">JMP</span>
          </button>
          <div />

          <button
            type="button"
            aria-label="Move Left"
            {...bindBtn('left')}
            className={`flex ${dpadClass} touch-none items-center justify-center rounded-xl border border-white/25 bg-[#190c26]/75 text-white shadow-lg backdrop-blur-sm active:scale-95 active:border-amber-300 active:bg-amber-500/40`}
          >
            <ArrowLeft className="h-5 w-5 sm:h-6 sm:w-6" />
          </button>
          <button
            type="button"
            aria-label="Block"
            {...bindBtn('block')}
            className={`flex ${dpadClass} touch-none items-center justify-center rounded-xl border border-sky-400/45 bg-sky-950/75 text-sky-300 shadow-lg backdrop-blur-sm active:scale-95 active:bg-sky-500/45`}
          >
            <Shield className="h-4 w-4 sm:h-5 sm:w-5" />
          </button>
          <button
            type="button"
            aria-label="Move Right"
            {...bindBtn('right')}
            className={`flex ${dpadClass} touch-none items-center justify-center rounded-xl border border-white/25 bg-[#190c26]/75 text-white shadow-lg backdrop-blur-sm active:scale-95 active:border-amber-300 active:bg-amber-500/40`}
          >
            <ArrowRight className="h-5 w-5 sm:h-6 sm:w-6" />
          </button>

          <div />
          <button
            type="button"
            aria-label="Crouch"
            {...bindBtn('down')}
            className={`flex ${dpadClass} touch-none items-center justify-center rounded-xl border border-white/25 bg-[#190c26]/75 text-white shadow-lg backdrop-blur-sm active:scale-95 active:border-amber-300 active:bg-amber-500/40`}
          >
            <ArrowDown className="h-5 w-5 sm:h-6 sm:w-6" />
          </button>
          <div />
        </div>
      </div>

      {/* RIGHT CLUSTER: ULTIMATE + ARCADE ATTACK BUTTONS */}
      <div className="pointer-events-auto flex flex-col items-end gap-1.5 touch-none sm:gap-2">
        {/* Top Row: JUMP + DASH + ULTIMATE */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            aria-label="Jump Button"
            {...bindBtn('up', 8)}
            className={`flex ${dashClass} touch-none items-center gap-1 rounded-full border border-amber-300/60 bg-amber-950/75 font-extrabold tracking-wider text-amber-200 shadow-lg backdrop-blur-sm active:scale-95 active:bg-amber-500/40`}
          >
            <ArrowUp className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            JUMP
          </button>

          <button
            type="button"
            {...bindBtn('dash', 8)}
            className={`flex ${dashClass} touch-none items-center gap-1 rounded-full border border-cyan-300/50 bg-cyan-950/75 font-extrabold tracking-wider text-cyan-200 shadow-lg backdrop-blur-sm active:scale-95 active:bg-cyan-500/40`}
          >
            <Wind className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            DASH
          </button>

          <button
            type="button"
            {...bindBtn('ultimate', 25)}
            className={`flex ${ultClass} touch-none items-center gap-1.5 rounded-full border-2 font-arcade tracking-wider shadow-xl transition active:scale-95 ${
              ultReady
                ? 'animate-ult-ready border-yellow-200 bg-gradient-to-r from-orange-500 via-amber-400 to-yellow-300 text-[#1b0b12]'
                : 'border-white/15 bg-black/55 text-white/40'
            }`}
          >
            <Zap className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${ultReady ? 'fill-black text-black' : ''}`} />
            ULTIMATE
          </button>
        </div>

        {/* Bottom Arcade Triad: LIGHT, HEAVY, SPECIAL */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            {...bindBtn('light', 10)}
            className={`flex ${atkBtnClass} touch-none flex-col items-center justify-center rounded-full border-2 border-emerald-300/80 bg-emerald-600/80 font-arcade text-xs text-white shadow-xl backdrop-blur-sm active:scale-90 active:bg-emerald-400`}
          >
            <span className="text-sm leading-none sm:text-base">L</span>
            <span className="text-[8px] font-bold tracking-wider opacity-90 sm:text-[9px]">LIGHT</span>
          </button>

          <button
            type="button"
            {...bindBtn('heavy', 15)}
            className={`flex ${atkBtnClass} touch-none flex-col items-center justify-center rounded-full border-2 border-orange-300/85 bg-orange-600/85 font-arcade text-xs text-white shadow-xl backdrop-blur-sm active:scale-90 active:bg-orange-400`}
          >
            <span className="text-sm leading-none sm:text-base">H</span>
            <span className="text-[8px] font-bold tracking-wider opacity-90 sm:text-[9px]">HEAVY</span>
          </button>

          <button
            type="button"
            {...bindBtn('special', 18)}
            className={`flex ${atkBtnClass} touch-none flex-col items-center justify-center rounded-full border-2 border-fuchsia-300/85 bg-purple-600/85 font-arcade text-xs text-white shadow-xl backdrop-blur-sm active:scale-90 active:bg-purple-400`}
          >
            <Sparkles className="mb-0.5 h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span className="text-[8px] font-bold tracking-wider sm:text-[9px]">SPEC</span>
          </button>
        </div>
      </div>
    </div>
  );
};
