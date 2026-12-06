import React from 'react';
import { Gamepad2, Keyboard, Maximize2, Minimize2, Music, Pause, Volume2, VolumeX, Zap } from 'lucide-react';
import { CHARACTERS } from '../game/characters';
import { ControlSettings, formatKeyCode } from '../game/controls';
import { ViewportState } from '../game/useViewport';
import { GameMode, MatchHudSnapshot } from '../game/types';
import { FighterAvatar } from './FighterAvatar';

interface GameHUDProps {
  hud: MatchHudSnapshot;
  mode: GameMode;
  muted: boolean;
  musicOn: boolean;
  showTouch: boolean;
  controls: ControlSettings;
  viewport: ViewportState;
  onToggleMute: () => void;
  onToggleMusic: () => void;
  onToggleTouch: () => void;
  onOpenControls: () => void;
  onEnterLandscape: () => void;
  onExitFullscreen: () => void;
  onPause: () => void;
}

function comboRankLabel(hits: number): string {
  if (hits >= 9) return 'UNSTOPPABLE!!';
  if (hits >= 6) return 'SAVAGE!';
  if (hits >= 4) return 'BRUTAL!';
  if (hits >= 2) return 'COMBO!';
  return '';
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  mode,
  muted,
  musicOn,
  showTouch,
  controls,
  viewport,
  onToggleMute,
  onToggleMusic,
  onToggleTouch,
  onOpenControls,
  onEnterLandscape,
  onExitFullscreen,
  onPause,
}) => {
  const p1Def = CHARACTERS[hud.p1.charId];
  const p2Def = CHARACTERS[hud.p2.charId];

  const p1Pct = Math.max(0, Math.min(100, (hud.p1.hp / hud.p1.maxHp) * 100));
  const p1TrailPct = Math.max(p1Pct, Math.min(100, (hud.p1.displayHp / hud.p1.maxHp) * 100));

  const p2Pct = Math.max(0, Math.min(100, (hud.p2.hp / hud.p2.maxHp) * 100));
  const p2TrailPct = Math.max(p2Pct, Math.min(100, (hud.p2.displayHp / hud.p2.maxHp) * 100));

  const p1Danger = p1Pct < 26;
  const p2Danger = p2Pct < 26;

  const compact = viewport.isCompactLandscape;
  const topSuperPlacement = showTouch && compact;
  const ultKeyLabel = formatKeyCode(controls.p1.ultimate);

  const renderUltimateMeters = (tight: boolean) => (
    <div
      className={`mx-auto flex w-full max-w-6xl items-end justify-between gap-3 sm:gap-4 ${
        tight ? 'mt-1.5' : showTouch ? 'mb-40 sm:mb-44' : 'mb-1'
      }`}
    >
      {/* P1 ULTIMATE METER */}
      <div className={tight ? 'w-[42%] max-w-[260px]' : 'w-[44%] max-w-xs'}>
        <div
          className={`mb-0.5 flex items-center justify-between font-extrabold tracking-wider ${
            tight ? 'text-[9px]' : 'text-[10px] sm:text-[11px]'
          }`}
        >
          <span className="flex items-center gap-1 truncate text-amber-200">
            <Zap
              className={`h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5 ${
                hud.p1.meter >= 100 ? 'fill-yellow-300 text-yellow-300' : 'text-amber-400'
              }`}
            />
            {hud.p1.meter >= 100 ? (
              <span className="animate-pulse text-yellow-300">
                ULT READY! {!showTouch && `[${ultKeyLabel}]`}
              </span>
            ) : (
              <span className="truncate">SUPER • {p1Def.ultimateName}</span>
            )}
          </span>
          <span className="font-arcade text-amber-300">{Math.floor(hud.p1.meter)}%</span>
        </div>
        <div
          className={`skew-hud-left relative overflow-hidden rounded-sm border-2 bg-[#160a22]/90 ${
            tight ? 'h-2.5' : 'h-3.5 sm:h-4'
          } ${hud.p1.meter >= 100 ? 'animate-ult-ready border-yellow-300' : 'border-amber-400/55'}`}
        >
          <div
            className="h-full transition-all duration-100"
            style={{
              width: `${hud.p1.meter}%`,
              background:
                hud.p1.meter >= 100
                  ? 'linear-gradient(90deg, #f97316, #fde047, #ffffff)'
                  : `linear-gradient(90deg, ${p1Def.palette.uiGradient[1]}, ${p1Def.palette.uiGradient[0]}, #fde047)`,
            }}
          />
        </div>
      </div>

      {/* Desktop Subtle Keybind Pill */}
      {!showTouch && !tight && (
        <div className="hidden rounded-full border border-white/10 bg-[#140a1e]/75 px-3 py-1 text-[11px] font-semibold text-white/80 backdrop-blur-sm lg:flex lg:items-center lg:gap-2.5">
          <span>
            <b className="text-amber-300">
              {formatKeyCode(controls.p1.left)}/{formatKeyCode(controls.p1.right)}/{formatKeyCode(controls.p1.up)}/
              {formatKeyCode(controls.p1.down)}
            </b>{' '}
            Move
          </span>
          <span>
            <b className="text-emerald-300">{formatKeyCode(controls.p1.light)}</b> Light
          </span>
          <span>
            <b className="text-orange-300">{formatKeyCode(controls.p1.heavy)}</b> Heavy
          </span>
          <span>
            <b className="text-fuchsia-300">{formatKeyCode(controls.p1.special)}</b> Special
          </span>
          <span>
            <b className="text-yellow-300">{ultKeyLabel}</b> Ult
          </span>
          <span>
            <b className="text-cyan-300">{formatKeyCode(controls.p1.dash)}</b> Dash
          </span>
        </div>
      )}

      {/* P2 ULTIMATE METER */}
      <div className={tight ? 'w-[42%] max-w-[260px]' : 'w-[44%] max-w-xs'}>
        <div
          className={`mb-0.5 flex flex-row-reverse items-center justify-between font-extrabold tracking-wider ${
            tight ? 'text-[9px]' : 'text-[10px] sm:text-[11px]'
          }`}
        >
          <span className="flex items-center gap-1 truncate text-rose-200">
            {hud.p2.meter >= 100 ? (
              <span className="animate-pulse text-yellow-300">MAX ULTIMATE!</span>
            ) : (
              <span className="truncate">{p2Def.ultimateName}</span>
            )}
            <Zap
              className={`h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5 ${
                hud.p2.meter >= 100 ? 'fill-yellow-300 text-yellow-300' : 'text-rose-400'
              }`}
            />
          </span>
          <span className="font-arcade text-rose-300">{Math.floor(hud.p2.meter)}%</span>
        </div>
        <div
          className={`skew-hud-right relative overflow-hidden rounded-sm border-2 bg-[#160a22]/90 ${
            tight ? 'h-2.5' : 'h-3.5 sm:h-4'
          } ${hud.p2.meter >= 100 ? 'animate-ult-ready border-yellow-300' : 'border-rose-400/55'}`}
        >
          <div
            className="ml-auto h-full transition-all duration-100"
            style={{
              width: `${hud.p2.meter}%`,
              background:
                hud.p2.meter >= 100
                  ? 'linear-gradient(270deg, #f43f5e, #fde047, #ffffff)'
                  : `linear-gradient(270deg, ${p2Def.palette.uiGradient[1]}, ${p2Def.palette.uiGradient[0]}, #fda4af)`,
            }}
          />
        </div>
      </div>
    </div>
  );

  return (
    <div className="safe-area-hud pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2 sm:p-4">
      {/* TOP BAR: Score, Health Bars, Timer, Quick Controls */}
      <div className="mx-auto w-full max-w-6xl">
        {/* Micro Utility Row */}
        <div className="mb-1 flex items-center justify-between gap-2 text-xs font-bold tracking-wider">
          <div className="flex items-center gap-2 rounded-full border border-amber-400/35 bg-[#160b21]/80 px-2.5 py-0.5 backdrop-blur-sm sm:px-3 sm:py-1">
            <span className="text-[10px] text-amber-300 sm:text-xs">SCORE</span>
            <span className="font-arcade text-xs text-white sm:text-sm">{hud.score.toLocaleString()}</span>
            {mode === 'arcade' && (
              <span className="ml-0.5 rounded bg-orange-500/30 px-1.5 py-0.5 text-[9px] text-orange-200 sm:text-[10px]">
                STAGE {hud.arcadeStage}/{hud.arcadeTotalStages}
              </span>
            )}
          </div>

          <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={onOpenControls}
              title="Customize Keys & Touch"
              className="flex h-7 items-center gap-1 rounded-lg border border-white/15 bg-[#160b21]/75 px-2 text-[10px] font-bold text-white/85 transition hover:border-cyan-300/60 hover:bg-white/15 sm:h-8 sm:text-[11px]"
            >
              <Keyboard className="h-3.5 w-3.5 text-cyan-300" />
              <span className="hidden md:inline">KEYS</span>
            </button>
            <button
              type="button"
              onClick={viewport.isFullscreen ? onExitFullscreen : onEnterLandscape}
              title={viewport.isFullscreen ? 'Exit Fullscreen' : 'Landscape Fullscreen'}
              className={`flex h-7 w-7 items-center justify-center rounded-lg border transition sm:h-8 sm:w-8 ${
                viewport.isFullscreen
                  ? 'border-cyan-300/70 bg-cyan-500/25 text-cyan-200'
                  : 'border-white/15 bg-[#160b21]/75 text-white/80 hover:bg-white/15'
              }`}
            >
              {viewport.isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={onToggleTouch}
              title="Toggle On-Screen Touch Controls"
              className={`flex h-7 items-center gap-1 rounded-lg border px-2 text-[10px] font-bold transition sm:h-8 sm:text-[11px] ${
                showTouch
                  ? 'border-amber-400/70 bg-amber-500/25 text-amber-200'
                  : 'border-white/15 bg-[#160b21]/75 text-white/75 hover:bg-white/15'
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">TOUCH</span>
            </button>
            <button
              type="button"
              onClick={onToggleMusic}
              title={musicOn ? 'Turn Fight Music Off' : 'Turn Fight Music On'}
              className={`flex h-7 w-7 items-center justify-center rounded-lg border transition sm:h-8 sm:w-8 ${
                musicOn && !muted
                  ? 'border-amber-300/60 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                  : 'border-white/15 bg-[#160b21]/75 text-white/45 hover:bg-white/15'
              }`}
            >
              <Music className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              title={muted ? 'Unmute Sound' : 'Mute Sound'}
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-[#160b21]/75 text-white/85 transition hover:bg-white/15 sm:h-8 sm:w-8"
            >
              {muted ? <VolumeX className="h-3.5 w-3.5 text-rose-400 sm:h-4 sm:w-4" /> : <Volume2 className="h-3.5 w-3.5 text-amber-300 sm:h-4 sm:w-4" />}
            </button>
            <button
              type="button"
              onClick={onPause}
              title="Pause (Esc / P)"
              className="flex h-7 items-center gap-1 rounded-lg border border-white/20 bg-[#160b21]/80 px-2 text-[10px] font-bold text-white transition hover:border-amber-400/60 hover:bg-amber-500/20 sm:h-8 sm:px-2.5 sm:text-xs"
            >
              <Pause className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">PAUSE</span>
            </button>
          </div>
        </div>

        {/* Classic Street Fighter Health & Timer Row */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-3">
          {/* PLAYER 1 HEALTH */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div className="relative shrink-0 overflow-hidden rounded-xl border-2 border-amber-400/80 shadow-lg shadow-black/50">
              <FighterAvatar
                charId={hud.p1.charId}
                size={46}
                className={compact ? 'h-9 w-9' : 'h-10 w-10 sm:h-12 sm:w-12'}
              />
              <span className="absolute bottom-0 left-0 rounded-tr bg-amber-400 px-1 text-[8px] font-black text-black sm:text-[9px]">
                P1
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <div className="mb-0.5 flex items-baseline justify-between px-1">
                <div className="flex items-baseline gap-1.5 truncate">
                  <span
                    className={`font-arcade tracking-wide text-white arcade-text-shadow ${
                      compact ? 'text-xs' : 'text-sm sm:text-lg'
                    }`}
                  >
                    {p1Def.name}
                  </span>
                  <span className="hidden text-[11px] font-bold uppercase text-amber-300/90 md:inline">
                    {p1Def.title}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  {[0, 1].map((idx) => (
                    <span
                      key={idx}
                      className={`h-2.5 w-2.5 rounded-full border border-black/70 transition-all sm:h-3 sm:w-3 ${
                        hud.p1.roundsWon > idx
                          ? 'bg-gradient-to-br from-yellow-300 to-orange-500 shadow-[0_0_8px_rgba(251,191,36,0.95)]'
                          : 'bg-black/50'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div
                className={`skew-hud-left relative overflow-hidden rounded-sm border-2 border-amber-300/90 bg-[#1a0d22]/90 shadow-lg ${
                  compact ? 'h-4' : 'h-5 sm:h-6'
                }`}
              >
                <div
                  className="absolute inset-y-0 right-0 bg-gradient-to-l from-rose-500 to-amber-200 transition-all duration-75"
                  style={{ width: `${p1TrailPct}%` }}
                />
                <div
                  className={`absolute inset-y-0 right-0 transition-all duration-75 ${
                    p1Danger
                      ? 'bg-gradient-to-l from-red-600 via-rose-500 to-amber-400'
                      : 'bg-gradient-to-l from-emerald-400 via-lime-400 to-yellow-300'
                  }`}
                  style={{ width: `${p1Pct}%` }}
                />
                <div className="absolute inset-x-0 top-0 h-1/2 bg-white/25" />
              </div>
            </div>
          </div>

          {/* CENTER TIMER MEDALLION */}
          <div className="flex flex-col items-center">
            <div
              className={`flex flex-col items-center justify-center rounded-xl border-2 border-amber-300 bg-gradient-to-b from-[#2c1238] to-[#13071d] shadow-[0_0_20px_rgba(251,146,60,0.45)] ${
                compact ? 'h-10 w-12' : 'h-12 w-14 sm:h-14 sm:w-16'
              }`}
            >
              <span
                className={`font-arcade leading-none ${
                  compact ? 'text-xl' : 'text-2xl sm:text-3xl'
                } ${hud.timerSeconds <= 15 ? 'animate-pulse text-rose-400' : 'text-amber-300'}`}
              >
                {String(hud.timerSeconds).padStart(2, '0')}
              </span>
              <span className="mt-0.5 text-[8px] font-bold tracking-widest text-orange-200/80 sm:text-[9px]">
                RND {hud.roundNumber}
              </span>
            </div>
          </div>

          {/* PLAYER 2 / CPU HEALTH */}
          <div className="flex flex-row-reverse items-center gap-1.5 sm:gap-2">
            <div className="relative shrink-0 overflow-hidden rounded-xl border-2 border-rose-400/80 shadow-lg shadow-black/50">
              <FighterAvatar
                charId={hud.p2.charId}
                size={46}
                flip
                className={compact ? 'h-9 w-9' : 'h-10 w-10 sm:h-12 sm:w-12'}
              />
              <span className="absolute bottom-0 right-0 rounded-tl bg-rose-500 px-1 text-[8px] font-black text-white sm:text-[9px]">
                {mode === 'versus' ? 'P2' : 'CPU'}
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <div className="mb-0.5 flex flex-row-reverse items-baseline justify-between px-1">
                <div className="flex items-baseline gap-1.5 truncate">
                  <span className="hidden text-[11px] font-bold uppercase text-rose-300/90 md:inline">
                    {p2Def.title}
                  </span>
                  <span
                    className={`font-arcade tracking-wide text-white arcade-text-shadow ${
                      compact ? 'text-xs' : 'text-sm sm:text-lg'
                    }`}
                  >
                    {p2Def.name}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  {[0, 1].map((idx) => (
                    <span
                      key={idx}
                      className={`h-2.5 w-2.5 rounded-full border border-black/70 transition-all sm:h-3 sm:w-3 ${
                        hud.p2.roundsWon > idx
                          ? 'bg-gradient-to-br from-rose-400 to-orange-500 shadow-[0_0_8px_rgba(244,63,94,0.95)]'
                          : 'bg-black/50'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div
                className={`skew-hud-right relative overflow-hidden rounded-sm border-2 border-rose-300/90 bg-[#1a0d22]/90 shadow-lg ${
                  compact ? 'h-4' : 'h-5 sm:h-6'
                }`}
              >
                <div
                  className="absolute inset-y-0 left-0 bg-gradient-to-r from-rose-500 to-amber-200 transition-all duration-75"
                  style={{ width: `${p2TrailPct}%` }}
                />
                <div
                  className={`absolute inset-y-0 left-0 transition-all duration-75 ${
                    p2Danger
                      ? 'bg-gradient-to-r from-red-600 via-rose-500 to-amber-400'
                      : 'bg-gradient-to-r from-orange-500 via-amber-400 to-yellow-300'
                  }`}
                  style={{ width: `${p2Pct}%` }}
                />
                <div className="absolute inset-x-0 top-0 h-1/2 bg-white/25" />
              </div>
            </div>
          </div>
        </div>

        {/* On compact Android landscape with Touch Controls on, place Ultimate meters cleanly under HP bars */}
        {topSuperPlacement && renderUltimateMeters(true)}

        {/* COMBO CALLOUTS */}
        <div className="mt-2 flex items-start justify-between px-1 sm:mt-3 sm:px-2">
          <div>
            {hud.p1.comboCount >= 2 && (
              <div
                key={`p1-combo-${hud.p1.comboCount}`}
                className="animate-combo-pop inline-flex flex-col rounded-xl border border-amber-300/50 bg-[#1a0b26]/75 px-2.5 py-1 backdrop-blur-sm sm:px-3 sm:py-1.5"
              >
                <div className="flex items-baseline gap-1.5">
                  <span className="font-arcade text-2xl leading-none text-amber-300 arcade-text-shadow sm:text-4xl">
                    {hud.p1.comboCount}
                  </span>
                  <span className="font-arcade text-xs text-white sm:text-sm">HITS</span>
                </div>
                <span className="text-[10px] font-black tracking-widest text-orange-300 sm:text-[11px]">
                  {comboRankLabel(hud.p1.comboCount)} • {hud.p1.comboDamage} DMG
                </span>
              </div>
            )}
          </div>

          <div>
            {hud.p2.comboCount >= 2 && (
              <div
                key={`p2-combo-${hud.p2.comboCount}`}
                className="animate-combo-pop inline-flex flex-col items-end rounded-xl border border-rose-400/50 bg-[#1a0b26]/75 px-2.5 py-1 backdrop-blur-sm sm:px-3 sm:py-1.5"
              >
                <div className="flex items-baseline gap-1.5">
                  <span className="font-arcade text-xs text-white sm:text-sm">HITS</span>
                  <span className="font-arcade text-2xl leading-none text-rose-400 arcade-text-shadow sm:text-4xl">
                    {hud.p2.comboCount}
                  </span>
                </div>
                <span className="text-[10px] font-black tracking-widest text-rose-200 sm:text-[11px]">
                  {comboRankLabel(hud.p2.comboCount)} • {hud.p2.comboDamage} DMG
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* CENTER DRAMATIC ANNOUNCEMENTS ("ROUND 1", "FIGHT!", "K.O.!") */}
      {hud.announcement && hud.phase !== 'match_over' && (
        <div className="pointer-events-none fixed inset-0 flex flex-col items-center justify-center px-4 text-center">
          <div key={hud.announcement} className="animate-banner-pop flex flex-col items-center">
            <h2
              className={`font-arcade arcade-outline arcade-text-shadow italic tracking-wider ${
                hud.announcement === 'K.O.!'
                  ? 'text-6xl text-yellow-300 sm:text-8xl'
                  : hud.announcement === 'FIGHT!'
                    ? 'text-5xl text-orange-400 sm:text-8xl'
                    : 'text-4xl text-white sm:text-7xl'
              }`}
            >
              {hud.announcement}
            </h2>
            {hud.announcementSub && (
              <div className="mt-2 rounded-full border border-amber-300/60 bg-black/70 px-4 py-1 text-xs font-bold tracking-[0.2em] text-amber-200 uppercase backdrop-blur-sm sm:px-5 sm:text-base">
                {hud.announcementSub}
              </div>
            )}
          </div>
        </div>
      )}

      {/* DRAMATIC FULL-WIDTH ULTIMATE CUT-IN FLASH BANNER */}
      {hud.ultCutin?.active && (
        <div className="pointer-events-none fixed inset-x-0 top-1/2 z-30 -translate-y-1/2">
          <div
            className="relative flex items-center justify-center gap-3 overflow-hidden border-y-4 border-amber-300 py-2.5 shadow-[0_0_60px_rgba(251,146,60,0.85)] sm:gap-4 sm:py-4"
            style={{
              background: `linear-gradient(90deg, rgba(16,8,24,0.94), ${CHARACTERS[hud.ultCutin.charId].palette.uiGradient[0]}, ${CHARACTERS[hud.ultCutin.charId].palette.uiGradient[1]}, rgba(16,8,24,0.94))`,
            }}
          >
            <div className="overflow-hidden rounded-2xl border-2 border-white shadow-2xl">
              <FighterAvatar
                charId={hud.ultCutin.charId}
                size={compact ? 58 : 84}
                flip={hud.ultCutin.ownerSlot === 1}
              />
            </div>
            <div className="flex flex-col">
              <span className="flex items-center gap-1 text-[10px] font-black tracking-[0.28em] text-yellow-200 uppercase sm:text-sm">
                <Zap className="h-3.5 w-3.5 fill-yellow-300 text-yellow-300 sm:h-4 sm:w-4" />
                {CHARACTERS[hud.ultCutin.charId].name} ULTIMATE ART
              </span>
              <span className="font-arcade arcade-text-shadow text-2xl italic tracking-wider text-white sm:text-5xl">
                {hud.ultCutin.ultimateName}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* BOTTOM ULTIMATE METERS (when not placed under HP bars in compact touch landscape) */}
      {!topSuperPlacement ? renderUltimateMeters(false) : <div />}
    </div>
  );
};
