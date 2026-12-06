import React from 'react';
import { Home, Keyboard, Music, Play, RotateCcw, Sparkles, Volume2, VolumeX, Zap } from 'lucide-react';
import { CHARACTERS } from '../game/characters';
import { ControlSettings, formatKeyCode } from '../game/controls';
import { CharacterId, GameMode } from '../game/types';
import { FighterAvatar } from './FighterAvatar';

interface PauseModalProps {
  p1Char: CharacterId;
  mode: GameMode;
  muted: boolean;
  musicOn: boolean;
  controls: ControlSettings;
  onResume: () => void;
  onRestart: () => void;
  onToggleMute: () => void;
  onToggleMusic: () => void;
  onOpenControls: () => void;
  onQuitToTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  p1Char,
  mode,
  muted,
  musicOn,
  controls,
  onResume,
  onRestart,
  onToggleMute,
  onToggleMusic,
  onOpenControls,
  onQuitToTitle,
}) => {
  const def = CHARACTERS[p1Char];
  const p1 = controls.p1;
  const p2 = controls.p2;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-3 backdrop-blur-md sm:p-4">
      <div className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border-2 border-amber-400/60 bg-gradient-to-b from-[#251133] to-[#13081c] shadow-[0_24px_80px_rgba(0,0,0,0.75)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 bg-gradient-to-r from-orange-600/30 via-amber-500/20 to-transparent px-5 py-3 sm:px-6 sm:py-4">
          <div>
            <h2 className="font-arcade text-2xl tracking-wider text-amber-300 arcade-text-shadow sm:text-3xl">
              PAUSED
            </h2>
            <p className="text-[10px] font-bold tracking-widest text-orange-200/75 uppercase sm:text-xs">
              PRESS ESC OR P TO RESUME
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenControls}
              className="flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3 py-2 text-xs font-bold text-cyan-200 transition hover:bg-cyan-500/25"
            >
              <Keyboard className="h-4 w-4" />
              KEYS
            </button>
            <button
              type="button"
              onClick={onToggleMusic}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                musicOn && !muted
                  ? 'border-amber-300/45 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                  : 'border-white/15 bg-white/10 text-white/55 hover:bg-white/20'
              }`}
            >
              <Music className="h-4 w-4" />
              <span className="hidden sm:inline">{musicOn && !muted ? 'BGM ON' : 'BGM OFF'}</span>
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-bold text-white transition hover:bg-white/20"
            >
              {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-amber-300" />}
              <span className="hidden sm:inline">{muted ? 'MUTED' : 'SFX ON'}</span>
            </button>
          </div>
        </div>

        <div className="arcade-scroll flex-1 space-y-3 overflow-y-auto p-4 sm:space-y-4 sm:p-6">
          {/* Active Fighter Moves Card */}
          <div className="flex items-center gap-3.5 rounded-2xl border border-white/10 bg-black/35 p-3">
            <FighterAvatar charId={p1Char} size={56} className="shrink-0 rounded-xl border border-amber-400/60" />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-arcade text-base text-white">{def.name}</span>
                <span className="rounded bg-amber-500/25 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                  {def.archetype}
                </span>
              </div>
              <p className="flex items-center gap-1.5 text-xs text-purple-200">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-fuchsia-400" />
                <span>
                  <b className="text-white">{def.specialName}:</b> {def.specialDesc}
                </span>
              </p>
              <p className="flex items-center gap-1.5 text-xs text-amber-200">
                <Zap className="h-3.5 w-3.5 shrink-0 text-yellow-300" />
                <span>
                  <b className="text-yellow-300">{def.ultimateName}:</b> {def.ultimateDesc}
                </span>
              </p>
            </div>
          </div>

          {/* Dynamic Controls Legend */}
          <div className="grid grid-cols-2 gap-2 rounded-2xl border border-white/10 bg-black/30 p-3 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-white/65">Move / Jump</span>
              <span className="font-bold text-amber-300">
                {formatKeyCode(p1.left)}/{formatKeyCode(p1.right)}/{formatKeyCode(p1.up)}/{formatKeyCode(p1.down)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-white/65">Light Combo (x3)</span>
              <span className="font-bold text-emerald-300">
                {mode === 'versus' ? `${formatKeyCode(p1.light)} (P2: ${formatKeyCode(p2.light)})` : formatKeyCode(p1.light)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-white/65">Heavy Strike</span>
              <span className="font-bold text-orange-300">
                {mode === 'versus' ? `${formatKeyCode(p1.heavy)} (P2: ${formatKeyCode(p2.heavy)})` : formatKeyCode(p1.heavy)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-white/65">Special Art</span>
              <span className="font-bold text-fuchsia-300">
                {mode === 'versus' ? `${formatKeyCode(p1.special)} (P2: ${formatKeyCode(p2.special)})` : formatKeyCode(p1.special)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-white/65">ULTIMATE (100%)</span>
              <span className="font-bold text-yellow-300">
                {mode === 'versus' ? `${formatKeyCode(p1.ultimate)} (P2: ${formatKeyCode(p2.ultimate)})` : formatKeyCode(p1.ultimate)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-white/65">Dash / Guard</span>
              <span className="font-bold text-sky-300">
                {formatKeyCode(p1.dash)} / {formatKeyCode(p1.block)}
              </span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-2.5">
            <button
              type="button"
              onClick={onResume}
              className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-400 px-4 py-2.5 font-arcade text-sm text-[#1a0b16] shadow-lg shadow-orange-500/30 transition hover:brightness-110 active:scale-95 sm:py-3"
            >
              <Play className="h-4 w-4 fill-current" />
              RESUME
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="flex items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/20 px-4 py-2.5 font-arcade text-sm text-amber-200 transition hover:bg-amber-500/30 active:scale-95 sm:py-3"
            >
              <RotateCcw className="h-4 w-4" />
              RESTART
            </button>
            <button
              type="button"
              onClick={onQuitToTitle}
              className="flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 font-arcade text-sm text-white/90 transition hover:bg-white/20 active:scale-95 sm:py-3"
            >
              <Home className="h-4 w-4" />
              ROSTER
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
