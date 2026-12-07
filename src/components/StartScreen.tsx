import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  Image,
  Keyboard,
  Maximize2,
  Minimize2,
  Music,
  RotateCw,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Swords,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { CHARACTERS, CHARACTER_LIST } from '../game/characters';
import { audio } from '../game/audio';
import { ControlSettings, formatKeyCode } from '../game/controls';
import { LogoSettings } from '../game/logo';
import { formatModeLabel } from '../game/storage';
import { ViewportState } from '../game/useViewport';
import { ArenaStageId, CharacterId, Difficulty, GameMode, HighScoreEntry } from '../game/types';
import { FighterAvatar } from './FighterAvatar';
import { GameLogo } from './GameLogo';

interface StartScreenProps {
  p1Char: CharacterId;
  p2Char: CharacterId;
  mode: GameMode;
  difficulty: Difficulty;
  stageId: ArenaStageId;
  highScores: HighScoreEntry[];
  muted: boolean;
  musicOn: boolean;
  audioUnlocked: boolean;
  controls: ControlSettings;
  logoSettings: LogoSettings;
  viewport: ViewportState;
  orientationNotice: string | null;
  onDismissNotice: () => void;
  onSelectP1: (id: CharacterId) => void;
  onSelectP2: (id: CharacterId) => void;
  onSelectMode: (mode: GameMode) => void;
  onSelectDifficulty: (diff: Difficulty) => void;
  onSelectStage: (stage: ArenaStageId) => void;
  onToggleMute: () => void;
  onToggleMusic: () => void;
  onUnlockAudio: () => void;
  onOpenControls: () => void;
  onOpenLogoCustomize: () => void;
  onEnterLandscape: () => void;
  onExitFullscreen: () => void;
  onStartFight: () => void;
}

export const StartScreen: React.FC<StartScreenProps> = ({
  p1Char,
  p2Char,
  mode,
  difficulty,
  stageId,
  highScores,
  muted,
  musicOn,
  audioUnlocked,
  controls,
  logoSettings,
  viewport,
  orientationNotice,
  onDismissNotice,
  onSelectP1,
  onSelectP2,
  onSelectMode,
  onSelectDifficulty,
  onSelectStage,
  onToggleMute,
  onToggleMusic,
  onUnlockAudio,
  onOpenControls,
  onOpenLogoCustomize,
  onEnterLandscape,
  onExitFullscreen,
  onStartFight,
}) => {
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [showLogoSoundPanel, setShowLogoSoundPanel] = useState(false);
  const [selectingSlot, setSelectingSlot] = useState<0 | 1>(0);
  const [dismissPortraitHint, setDismissPortraitHint] = useState(false);
  const [bgmVol, setBgmVol] = useState<number>(() => audio.getBgmVolume());
  const [sfxVol, setSfxVol] = useState<number>(() => audio.getSfxVolume());
  const [lobbySfxOn, setLobbySfxOn] = useState<boolean>(() => audio.isLobbySfxEnabled());
  const [lobbySfxVol, setLobbySfxVol] = useState<number>(() => audio.getLobbySfxVolume());

  useEffect(() => {
    return audio.onPrefsChange(() => {
      setBgmVol(audio.getBgmVolume());
      setSfxVol(audio.getSfxVolume());
      setLobbySfxOn(audio.isLobbySfxEnabled());
      setLobbySfxVol(audio.getLobbySfxVolume());
    });
  }, []);

  const p1Def = CHARACTERS[p1Char];
  const p2Def = CHARACTERS[p2Char];
  const needsP2Selection = mode === 'quick' || mode === 'versus';
  const compact = viewport.isCompactLandscape;

  const handleRosterClick = (id: CharacterId) => {
    audio.unlock();
    audio.playUiSelect();
    if (!needsP2Selection || selectingSlot === 0) {
      onSelectP1(id);
      if (mode === 'quick' && id === p2Char) {
        const alt = CHARACTER_LIST.find((c) => c.id !== id);
        if (alt) onSelectP2(alt.id);
      }
    } else {
      onSelectP2(id);
    }
  };

  const StatBar = ({ label, value, color }: { label: string; value: number; color: string }) => (
    <div className="flex items-center gap-1.5 text-[10px] font-bold sm:gap-2 sm:text-[11px]">
      <span className="w-9 text-white/75 sm:w-11">{label}</span>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15 sm:h-2">
        <div className="h-full rounded-full transition-all duration-300" style={{ width: `${value * 10}%`, background: color }} />
      </div>
      <span className="w-4 text-right text-white/95">{value}</span>
    </div>
  );

  const showPortraitLandscapeBanner =
    viewport.isTouchDevice && !viewport.isLandscape && !dismissPortraitHint;

  return (
    <div
      className={`safe-area-hud fixed inset-0 z-30 flex flex-col justify-between bg-gradient-to-b from-[#160922]/15 via-transparent to-[#12071b]/45 ${
        compact ? 'px-3 py-1.5' : 'p-3 sm:p-5'
      }`}
    >
      {/* PORTRAIT MOBILE/TABLET LANDSCAPE PROMPT */}
      {showPortraitLandscapeBanner && (
        <div className="mx-auto mb-1.5 flex w-full max-w-6xl items-center justify-between gap-2 rounded-xl border border-cyan-400/50 bg-[#0e1b2d]/90 px-3 py-1.5 text-xs text-cyan-100 shadow-lg backdrop-blur-sm">
          <div className="flex items-center gap-2">
            <RotateCw className="h-4 w-4 shrink-0 text-cyan-300" />
            <span className="font-semibold">
              Rotate device for <b className="text-cyan-300">Android / Tablet Landscape Mode</b>
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onEnterLandscape}
              className="rounded-lg bg-cyan-400 px-2.5 py-1 font-arcade text-[10px] text-black hover:brightness-110"
            >
              LANDSCAPE
            </button>
            <button
              type="button"
              onClick={() => setDismissPortraitHint(true)}
              aria-label="Dismiss landscape hint"
              className="rounded p-1 text-white/60 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {orientationNotice && (
        <div className="mx-auto mb-1.5 flex w-full max-w-6xl items-center justify-between gap-2 rounded-xl border border-amber-300/50 bg-black/80 px-3 py-1.5 text-xs text-amber-200">
          <span>{orientationNotice}</span>
          <button type="button" onClick={onDismissNotice} className="text-white/70 hover:text-white">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* TOP HEADER BAR */}
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2">
        <div className="relative flex flex-wrap items-center gap-2 sm:gap-3">
          <GameLogo
            settings={logoSettings}
            sizeClass={compact ? 'h-9 w-9' : 'h-11 w-11 sm:h-14 sm:w-14'}
            onClick={() => {
              audio.unlock();
              audio.playUiSelect();
              onOpenLogoCustomize();
            }}
            showCustomizeBadge
          />
          <div>
            <h1
              className={`title-3d-wrap font-arcade tracking-wider ${
                compact ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-4xl'
              }`}
            >
              <span aria-hidden="true" className="title-3d-depth">
                SUNSET KNUCKLE
              </span>
              <span className="title-3d-face">SUNSET KNUCKLE</span>
            </h1>
            {!compact && (
              <p className="mt-0.5 text-[10px] font-extrabold tracking-[0.22em] text-yellow-100/95 uppercase drop-shadow sm:text-xs">
                1V1 NEO-ARCADE FIGHTER • 5 FIGHTERS &amp; ULTIMATES
              </p>
            )}
          </div>

          {/* SOUND CONTROL RIGHT IN THE LOGO SECTION */}
          <div className="flex items-center gap-1 rounded-xl border border-amber-300/35 bg-black/50 p-1 backdrop-blur-sm">
            <button
              type="button"
              onClick={() => {
                audio.unlock();
                onToggleMute();
              }}
              title={muted ? 'Unmute All Sound' : 'Mute All Sound'}
              aria-label="Logo Sound Mute Toggle"
              className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-extrabold tracking-wider transition ${
                muted
                  ? 'bg-rose-500/30 text-rose-200'
                  : 'bg-amber-400/20 text-amber-200 hover:bg-amber-400/30'
              }`}
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{muted ? 'MUTED' : 'SOUND'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                audio.unlock();
                audio.toggleLobbySfx();
              }}
              title="Toggle Low Fighting Sound in Lobby"
              className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-extrabold tracking-wider transition ${
                lobbySfxOn && !muted
                  ? 'bg-orange-500/25 text-orange-200 hover:bg-orange-500/35'
                  : 'bg-white/5 text-white/50 hover:bg-white/10'
              }`}
            >
              <Swords className="h-3 w-3" />
              <span className="hidden md:inline">
                {lobbySfxOn && !muted ? `LOBBY ${Math.round(lobbySfxVol * 100)}%` : 'LOBBY OFF'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                audio.unlock();
                audio.playUiSelect();
                setShowLogoSoundPanel((v) => !v);
              }}
              title="Open Logo Sound Controls"
              aria-label="Open Logo Sound Controls"
              className={`flex items-center gap-0.5 rounded-lg px-1.5 py-1 text-[10px] font-extrabold transition ${
                showLogoSoundPanel
                  ? 'bg-amber-300 text-black'
                  : 'bg-white/10 text-white/85 hover:bg-white/20'
              }`}
            >
              <SlidersHorizontal className="h-3 w-3" />
              <ChevronDown
                className={`h-3 w-3 transition-transform ${showLogoSoundPanel ? 'rotate-180' : ''}`}
              />
            </button>
          </div>

          {showLogoSoundPanel && (
            <div className="absolute top-full left-0 z-50 mt-2 w-72 rounded-2xl border border-amber-300/50 bg-[#1a0b26]/95 p-3.5 shadow-2xl backdrop-blur-md sm:w-80">
              <div className="mb-2.5 flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-arcade text-xs tracking-wider text-amber-300">
                  <Volume2 className="h-4 w-4" />
                  LOGO SOUND CONTROL
                </div>
                <button
                  type="button"
                  onClick={() => setShowLogoSoundPanel(false)}
                  aria-label="Close Logo Sound Control"
                  className="rounded-lg p-1 text-white/60 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mb-3 grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    audio.unlock();
                    onToggleMute();
                  }}
                  className={`rounded-lg border px-2 py-1.5 font-arcade text-[10px] transition ${
                    !muted
                      ? 'border-amber-300/60 bg-amber-400/20 text-amber-200'
                      : 'border-rose-400/50 bg-rose-500/20 text-rose-200'
                  }`}
                >
                  {muted ? 'MUTED' : 'SOUND ON'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audio.unlock();
                    onToggleMusic();
                  }}
                  className={`rounded-lg border px-2 py-1.5 font-arcade text-[10px] transition ${
                    musicOn && !muted
                      ? 'border-emerald-300/60 bg-emerald-500/20 text-emerald-200'
                      : 'border-white/15 bg-white/5 text-white/55'
                  }`}
                >
                  {musicOn ? 'BGM ON' : 'BGM OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audio.unlock();
                    audio.toggleLobbySfx();
                  }}
                  className={`rounded-lg border px-2 py-1.5 font-arcade text-[10px] transition ${
                    lobbySfxOn && !muted
                      ? 'border-orange-300/60 bg-orange-500/20 text-orange-200'
                      : 'border-white/15 bg-white/5 text-white/55'
                  }`}
                >
                  {lobbySfxOn ? 'LOBBY SFX' : 'NO L-SFX'}
                </button>
              </div>

              <div className="space-y-2.5">
                <div>
                  <div className="mb-1 flex justify-between text-[10px] font-bold text-emerald-200 uppercase">
                    <span>BGM Song Volume</span>
                    <span>{Math.round(bgmVol * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={bgmVol}
                    onChange={(e) => {
                      audio.unlock();
                      audio.setBgmVolume(Number(e.target.value));
                    }}
                    className="h-1.5 w-full cursor-pointer accent-emerald-400"
                  />
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-[10px] font-bold text-orange-200 uppercase">
                    <span>Lobby Fight SFX (Low)</span>
                    <span>{Math.round(lobbySfxVol * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={lobbySfxVol}
                    onChange={(e) => {
                      audio.unlock();
                      audio.setLobbySfxVolume(Number(e.target.value));
                    }}
                    className="h-1.5 w-full cursor-pointer accent-orange-400"
                  />
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-[10px] font-bold text-amber-200 uppercase">
                    <span>Battle Fighting SFX</span>
                    <span>{Math.round(sfxVol * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={sfxVol}
                    onChange={(e) => {
                      audio.unlock();
                      audio.setSfxVolume(Number(e.target.value));
                    }}
                    className="h-1.5 w-full cursor-pointer accent-amber-400"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => {
              audio.unlock();
              audio.playUiSelect();
              onOpenLogoCustomize();
            }}
            title="Customize Website & Game Logo"
            className="flex items-center gap-1 rounded-xl border border-amber-300/35 bg-black/45 px-2.5 py-1.5 text-[11px] font-extrabold tracking-wider text-amber-200 transition hover:border-amber-300 hover:bg-white/10 sm:px-3 sm:py-2 sm:text-xs"
          >
            <Image className="h-3.5 w-3.5 text-amber-300 sm:h-4 sm:w-4" />
            <span className="hidden sm:inline">LOGO</span>
          </button>

          <button
            type="button"
            onClick={() => {
              audio.unlock();
              audio.playUiSelect();
              onOpenControls();
            }}
            className="flex items-center gap-1.5 rounded-xl border border-white/20 bg-black/45 px-2.5 py-1.5 text-[11px] font-extrabold tracking-wider text-white/90 transition hover:border-amber-300/60 hover:bg-white/10 sm:px-3 sm:py-2 sm:text-xs"
          >
            <Keyboard className="h-3.5 w-3.5 text-cyan-300 sm:h-4 sm:w-4" />
            <span>KEYS</span>
          </button>

          <button
            type="button"
            onClick={() => {
              audio.unlock();
              audio.playUiSelect();
              if (viewport.isFullscreen) {
                onExitFullscreen();
              } else {
                onEnterLandscape();
              }
            }}
            title={viewport.isFullscreen ? 'Exit Fullscreen' : 'Landscape Fullscreen Mode'}
            className={`flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-extrabold tracking-wider transition sm:px-3 sm:py-2 sm:text-xs ${
              viewport.isFullscreen
                ? 'border-cyan-300/70 bg-cyan-500/25 text-cyan-200'
                : 'border-white/20 bg-black/45 text-white/90 hover:border-cyan-300/60 hover:bg-white/10'
            }`}
          >
            {viewport.isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5 text-cyan-300 sm:h-4 sm:w-4" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5 text-cyan-300 sm:h-4 sm:w-4" />
            )}
            <span className="hidden md:inline">{viewport.isFullscreen ? 'EXIT FULL' : 'LANDSCAPE'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              audio.unlock();
              audio.playUiSelect();
              setShowLeaderboard((v) => !v);
            }}
            className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-extrabold tracking-wider transition sm:px-3 sm:py-2 sm:text-xs ${
              showLeaderboard
                ? 'border-amber-300 bg-amber-400/25 text-yellow-200'
                : 'border-white/20 bg-black/45 text-white/90 hover:border-amber-300/60 hover:bg-white/10'
            }`}
          >
            <Trophy className="h-3.5 w-3.5 text-amber-300 sm:h-4 sm:w-4" />
            <span className="hidden sm:inline">HIGH SCORES</span>
            <span className="rounded bg-amber-400/20 px-1.5 py-0.5 font-arcade text-[10px] text-amber-300 sm:text-[11px]">
              {(highScores[0]?.score ?? 0).toLocaleString()}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              audio.unlock();
              if (!audioUnlocked) {
                onUnlockAudio();
                if (!musicOn) onToggleMusic();
              } else {
                onToggleMusic();
              }
            }}
            title={musicOn ? 'Turn Lobby/Battle Music Off' : 'Turn Lobby/Battle Music On'}
            aria-label="Toggle Background Music"
            className={`flex h-8 items-center gap-1 rounded-xl border px-2 text-[10px] font-extrabold tracking-wider transition sm:h-9 sm:px-2.5 sm:text-xs ${
              !audioUnlocked && musicOn && !muted
                ? 'animate-pulse border-emerald-300 bg-emerald-500/30 text-emerald-100 shadow-[0_0_14px_rgba(16,185,129,0.5)]'
                : musicOn && !muted
                  ? 'border-amber-300/45 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                  : 'border-white/20 bg-black/45 text-white/50 hover:bg-white/15'
            }`}
          >
            <Music className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span className="hidden md:inline">
              {!audioUnlocked && musicOn && !muted ? 'PLAY BGM' : musicOn && !muted ? 'BGM' : 'NO BGM'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              audio.unlock();
              onToggleMute();
            }}
            aria-label="Toggle Sound"
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/20 bg-black/45 text-white/90 transition hover:bg-white/15 sm:h-9 sm:w-9"
          >
            {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-amber-300" />}
          </button>
        </div>
      </div>

      {/* MAIN CENTER CONTENT: Either Character Select OR High Scores Table */}
      <div className="arcade-scroll mx-auto my-1 flex w-full max-w-6xl flex-1 flex-col justify-center overflow-y-auto py-1">
        {showLeaderboard ? (
          <div className="mx-auto w-full max-w-2xl rounded-3xl border-2 border-amber-400/60 bg-[#1a0b26]/85 p-4 shadow-2xl backdrop-blur-sm sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-yellow-300 sm:h-6 sm:w-6" />
                <h2 className="font-arcade text-xl tracking-wide text-amber-300 sm:text-2xl">HALL OF FIGHTERS</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowLeaderboard(false)}
                className="rounded-lg border border-white/20 bg-white/10 px-3 py-1 text-xs font-bold text-white hover:bg-white/20"
              >
                BACK TO ROSTER
              </button>
            </div>
            <div className="space-y-1.5">
              {highScores.map((entry, idx) => (
                <div
                  key={entry.id}
                  className={`grid grid-cols-[36px_36px_1fr_auto_auto] items-center gap-3 rounded-xl px-3 py-2 text-xs sm:text-sm ${
                    idx === 0
                      ? 'border border-amber-300/60 bg-gradient-to-r from-amber-500/25 to-orange-500/10 text-yellow-100'
                      : 'bg-white/[0.05] text-white/90'
                  }`}
                >
                  <span className="font-arcade text-base text-amber-300">#{idx + 1}</span>
                  <FighterAvatar charId={entry.charId} size={32} circle className="rounded-full" />
                  <div className="min-w-0 truncate">
                    <span className="font-arcade tracking-wider">{entry.name}</span>
                    <span className="ml-2 rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-orange-200">
                      {CHARACTERS[entry.charId].name} • {formatModeLabel(entry.mode)}
                    </span>
                  </div>
                  <span className="hidden text-xs font-bold text-amber-200/80 sm:inline">
                    {entry.maxCombo} HIT MAX
                  </span>
                  <span className="font-arcade text-base text-amber-300">
                    {entry.score.toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className={compact ? 'space-y-1.5' : 'space-y-2.5 sm:space-y-3.5'}>
            {/* MODE & DIFFICULTY BAR */}
            <div
              className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/15 bg-black/40 backdrop-blur-sm ${
                compact ? 'px-2.5 py-1.5' : 'p-2'
              }`}
            >
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'arcade', label: 'ARCADE RUN', icon: Trophy },
                    { id: 'quick', label: '1V1 VS CPU', icon: Swords },
                    { id: 'versus', label: '2P VERSUS', icon: Users },
                  ] as const
                ).map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      audio.unlock();
                      audio.playUiSelect();
                      onSelectMode(id);
                      if (id === 'arcade') setSelectingSlot(0);
                    }}
                    className={`flex items-center gap-1.5 rounded-xl font-arcade tracking-wider transition ${
                      compact ? 'px-2.5 py-1 text-[10px]' : 'px-3 py-1.5 text-xs sm:px-4 sm:py-2'
                    } ${
                      mode === id
                        ? 'bg-gradient-to-r from-orange-500 to-amber-400 text-[#190912] shadow-md shadow-orange-500/35'
                        : 'bg-white/5 text-white/75 hover:bg-white/15 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1">
                  <span className="hidden text-[11px] font-extrabold tracking-wider text-white/55 sm:inline">
                    MAP:
                  </span>
                  {(
                    [
                      { id: 'shrine', label: 'SHRINE' },
                      { id: 'altar', label: 'ALTAR' },
                      { id: 'temple', label: 'TEMPLE' },
                      { id: 'dojo', label: 'DOJO' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        audio.unlock();
                        audio.playUiSelect();
                        onSelectStage(m.id);
                      }}
                      className={`rounded-lg px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider transition sm:px-2.5 sm:text-[11px] ${
                        stageId === m.id
                          ? 'border border-emerald-300 bg-emerald-500/30 text-emerald-200'
                          : 'border border-white/10 bg-white/5 text-white/60 hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {mode !== 'versus' && (
                  <div className="flex items-center gap-1.5">
                    <span className="hidden text-[11px] font-extrabold tracking-wider text-white/55 sm:inline">
                      CPU:
                    </span>
                    {(['rookie', 'fighter', 'master'] as Difficulty[]).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          audio.unlock();
                          audio.playUiSelect();
                          onSelectDifficulty(d);
                        }}
                        className={`rounded-lg px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider transition sm:px-2.5 sm:text-[11px] ${
                          difficulty === d
                            ? 'border border-amber-300 bg-amber-500/30 text-yellow-200'
                            : 'border border-white/10 bg-white/5 text-white/60 hover:text-white'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* FIGHTER SHOWCASE CARDS (Transparent background so live arena shows behind selected fighter!) */}
            <div
              className={`grid gap-2 sm:gap-3 ${
                viewport.isLandscape ? 'grid-cols-2' : 'grid-cols-1 lg:grid-cols-2'
              }`}
            >
              {/* P1 SELECTED CARD (TRANSPARENT) */}
              <div
                onClick={() => setSelectingSlot(0)}
                className={`cursor-pointer rounded-2xl border-2 bg-transparent transition ${
                  compact ? 'p-2' : 'p-3 sm:p-4'
                } ${
                  selectingSlot === 0 || !needsP2Selection
                    ? 'border-amber-400/90 shadow-[0_0_24px_rgba(251,191,36,0.22)]'
                    : 'border-white/20 opacity-85 hover:opacity-100'
                }`}
              >
                <div className="flex items-start gap-2.5 sm:gap-3.5">
                  <div className="relative shrink-0">
                    <FighterAvatar
                      charId={p1Char}
                      size={compact ? 56 : 84}
                      circle
                      className={`overflow-hidden rounded-full border-2 border-amber-300/80 drop-shadow-[0_6px_14px_rgba(0,0,0,0.85)] ${
                        compact ? 'h-14 w-14' : 'h-16 w-16 sm:h-24 sm:w-24'
                      }`}
                    />
                    <span className="absolute -top-2 -left-2 rounded-md bg-amber-400 px-1.5 py-0.5 font-arcade text-[9px] text-black shadow sm:px-2 sm:text-[10px]">
                      PLAYER 1
                    </span>
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-1">
                      <div>
                        <h2
                          className={`font-arcade arcade-text-shadow leading-none text-white ${
                            compact ? 'text-base' : 'text-lg sm:text-2xl'
                          }`}
                        >
                          {p1Def.name}{' '}
                          <span className="text-xs text-amber-300 sm:text-sm">“{p1Def.title}”</span>
                        </h2>
                        <span className="text-[10px] font-bold tracking-widest text-orange-200/90 sm:text-[11px]">
                          {p1Def.archetype} • {p1Def.stats.maxHp} HP
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 pt-0.5 sm:gap-2">
                      <StatBar label="SPD" value={p1Def.stats.speedRating} color="#38bdf8" />
                      <StatBar label="PWR" value={p1Def.stats.powerRating} color="#f97316" />
                      <StatBar label="RNG" value={p1Def.stats.rangeRating} color="#a855f7" />
                    </div>

                    {!compact && (
                      <div className="space-y-1 rounded-xl border border-white/10 bg-black/20 p-2 text-[11px]">
                        <div className="flex items-center gap-1.5 text-purple-200">
                          <Sparkles className="h-3.5 w-3.5 shrink-0 text-fuchsia-400" />
                          <span className="truncate">
                            <b className="text-white">{p1Def.specialName}:</b> {p1Def.specialDesc}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-amber-200">
                          <Zap className="h-3.5 w-3.5 shrink-0 fill-yellow-300 text-yellow-300" />
                          <span className="truncate">
                            <b className="text-yellow-300">{p1Def.ultimateName}:</b> {p1Def.ultimateDesc}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* P2 / ARCADE OPPONENT CARD (TRANSPARENT) */}
              {needsP2Selection ? (
                <div
                  onClick={() => setSelectingSlot(1)}
                  className={`cursor-pointer rounded-2xl border-2 bg-transparent transition ${
                    compact ? 'p-2' : 'p-3 sm:p-4'
                  } ${
                    selectingSlot === 1
                      ? 'border-rose-400/90 shadow-[0_0_24px_rgba(244,63,94,0.25)]'
                      : 'border-white/20 opacity-85 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-start gap-2.5 sm:gap-3.5">
                    <div className="relative shrink-0">
                      <FighterAvatar
                        charId={p2Char}
                        size={compact ? 56 : 84}
                        flip
                        circle
                        className={`overflow-hidden rounded-full border-2 border-rose-400/80 drop-shadow-[0_6px_14px_rgba(0,0,0,0.85)] ${
                          compact ? 'h-14 w-14' : 'h-16 w-16 sm:h-24 sm:w-24'
                        }`}
                      />
                      <span className="absolute -top-2 -left-2 rounded-md bg-rose-500 px-1.5 py-0.5 font-arcade text-[9px] text-white shadow sm:px-2 sm:text-[10px]">
                        {mode === 'versus' ? 'PLAYER 2' : 'CPU RIVAL'}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div>
                        <h2
                          className={`font-arcade arcade-text-shadow leading-none text-white ${
                            compact ? 'text-base' : 'text-lg sm:text-2xl'
                          }`}
                        >
                          {p2Def.name}{' '}
                          <span className="text-xs text-rose-300 sm:text-sm">“{p2Def.title}”</span>
                        </h2>
                        <span className="text-[10px] font-bold tracking-widest text-rose-200/85 sm:text-[11px]">
                          {selectingSlot === 1 ? 'PICK RIVAL BELOW' : 'TAP TO CHANGE RIVAL'}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 pt-0.5 sm:gap-2">
                        <StatBar label="SPD" value={p2Def.stats.speedRating} color="#38bdf8" />
                        <StatBar label="PWR" value={p2Def.stats.powerRating} color="#f97316" />
                        <StatBar label="RNG" value={p2Def.stats.rangeRating} color="#a855f7" />
                      </div>

                      {!compact && (
                        <div className="space-y-1 rounded-xl border border-white/10 bg-black/20 p-2 text-[11px]">
                          <div className="flex items-center gap-1.5 text-purple-200">
                            <Sparkles className="h-3.5 w-3.5 shrink-0 text-fuchsia-400" />
                            <span className="truncate">
                              <b className="text-white">{p2Def.specialName}:</b> {p2Def.specialDesc}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 text-amber-200">
                            <Zap className="h-3.5 w-3.5 shrink-0 fill-yellow-300 text-yellow-300" />
                            <span className="truncate">
                              <b className="text-yellow-300">{p2Def.ultimateName}:</b> {p2Def.ultimateDesc}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                /* ARCADE LADDER GAUNTLET CARD */
                <div
                  className={`flex flex-col justify-between rounded-2xl border-2 border-orange-400/35 bg-black/25 backdrop-blur-[2px] ${
                    compact ? 'p-2' : 'p-3 sm:p-4'
                  }`}
                >
                  <div>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="font-arcade text-xs tracking-wider text-amber-300 sm:text-sm">
                        4-STAGE ARCADE GAUNTLET
                      </span>
                      <span className="rounded-full bg-orange-500/25 px-2 py-0.5 text-[9px] font-extrabold text-orange-200 sm:text-[10px]">
                        BEST OF 3
                      </span>
                    </div>
                    {!compact && (
                      <p className="mb-2.5 text-xs text-white/80">
                        Defeat all 4 rival masters in escalating difficulty to claim the Sunset Dojo Championship!
                      </p>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-1.5 sm:gap-2">
                    {CHARACTER_LIST.filter((c) => c.id !== p1Char).map((rival, i) => (
                      <div
                        key={rival.id}
                        className="flex flex-1 flex-col items-center rounded-xl border border-white/10 bg-black/30 p-1 sm:p-1.5"
                      >
                        <span className="mb-0.5 text-[8px] font-black text-amber-300/85 sm:text-[9px]">
                          STG {i + 1}
                        </span>
                        <FighterAvatar
                          charId={rival.id}
                          size={compact ? 30 : 42}
                          flip
                          circle
                          className="overflow-hidden rounded-full"
                        />
                        <span className="mt-0.5 font-arcade text-[9px] text-white/90 sm:text-[10px]">
                          {rival.name}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 5-CHARACTER ROSTER PICKER (All fighters including Ryuji share character backdrop in full circle!) */}
            <div>
              <div className="mb-1 flex items-center justify-between px-1 text-[10px] font-extrabold tracking-widest text-amber-200/90 uppercase sm:text-[11px]">
                <span>
                  SELECT {needsP2Selection && selectingSlot === 1 ? 'OPPONENT / P2' : 'YOUR FIGHTER'} (5 ROSTER)
                </span>
                {needsP2Selection && (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectingSlot(0)}
                      className={`rounded px-2 py-0.5 text-[10px] ${
                        selectingSlot === 0 ? 'bg-amber-400 text-black' : 'bg-white/10 text-white/70'
                      }`}
                    >
                      EDIT P1
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectingSlot(1)}
                      className={`rounded px-2 py-0.5 text-[10px] ${
                        selectingSlot === 1 ? 'bg-rose-500 text-white' : 'bg-white/10 text-white/70'
                      }`}
                    >
                      EDIT {mode === 'versus' ? 'P2' : 'CPU'}
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-5 gap-1.5 sm:gap-3">
                {CHARACTER_LIST.map((char) => {
                  const isP1 = p1Char === char.id;
                  const isP2 = needsP2Selection && p2Char === char.id;
                  const isSelected = isP1 || isP2;
                  return (
                    <button
                      key={char.id}
                      type="button"
                      onClick={() => handleRosterClick(char.id)}
                      className={`group relative flex flex-col items-center overflow-hidden rounded-2xl border-2 bg-black/45 transition-all ${
                        compact ? 'p-1' : 'p-1.5 sm:p-2.5'
                      } ${
                        isP1 && isP2
                          ? 'scale-[1.03] border-yellow-300 shadow-[0_0_22px_rgba(253,224,71,0.38)]'
                          : isP1
                            ? 'scale-[1.03] border-amber-400 shadow-[0_0_22px_rgba(251,191,36,0.4)]'
                            : isP2
                              ? 'scale-[1.02] border-rose-400 shadow-[0_0_20px_rgba(244,63,94,0.36)]'
                              : 'border-white/15 hover:border-white/45 hover:bg-white/10'
                      }`}
                    >
                      <FighterAvatar
                        charId={char.id}
                        size={compact ? 44 : 68}
                        circle
                        className={`overflow-hidden rounded-full transition-transform group-hover:scale-105 ${
                          compact
                            ? 'h-10 w-10'
                            : 'h-12 w-12 sm:h-16 sm:w-16'
                        } ${isSelected ? 'ring-2 ring-amber-300/80 drop-shadow-[0_4px_10px_rgba(0,0,0,0.9)]' : ''}`}
                      />
                      <span
                        className={`mt-1 font-arcade tracking-wide text-white arcade-text-shadow ${
                          compact ? 'text-[10px]' : 'text-[11px] sm:text-sm'
                        }`}
                      >
                        {char.name}
                      </span>
                      {!compact && (
                        <span className="hidden text-[9px] font-bold text-amber-200/80 sm:block">
                          {char.title}
                        </span>
                      )}

                      {isP1 && (
                        <span className="absolute top-1 left-1 rounded bg-amber-400 px-1 py-0.5 font-arcade text-[8px] text-black sm:px-1.5 sm:text-[9px]">
                          P1
                        </span>
                      )}
                      {isP2 && (
                        <span className="absolute top-1 right-1 rounded bg-rose-500 px-1 py-0.5 font-arcade text-[8px] text-white sm:px-1.5 sm:text-[9px]">
                          {mode === 'versus' ? 'P2' : 'CPU'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM LAUNCH CTA & CUSTOMIZED CONTROLS STRIP */}
      <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-2 sm:flex-row">
        <div className="hidden flex-wrap items-center gap-2.5 rounded-xl border border-white/10 bg-black/45 px-3 py-1.5 text-[11px] font-semibold text-white/85 md:flex">
          <span className="flex items-center gap-1">
            <Shield className="h-3.5 w-3.5 text-sky-400" />
            <b className="text-sky-300">{formatKeyCode(controls.p1.block)}</b> Guard
          </span>
          <span>•</span>
          <span>
            <b className="text-amber-300">{formatKeyCode(controls.p1.up)}</b> Jump (x2)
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
            <b className="text-yellow-300">{formatKeyCode(controls.p1.ultimate)}</b> Ult
          </span>
          <span>
            <b className="text-cyan-300">{formatKeyCode(controls.p1.dash)}</b> Dash
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            audio.unlock();
            audio.playUiConfirm();
            onStartFight();
          }}
          className={`flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-yellow-200 bg-gradient-to-r from-orange-500 via-amber-400 to-yellow-300 font-arcade tracking-wider text-[#1a0912] shadow-[0_0_28px_rgba(249,115,22,0.6)] transition hover:scale-[1.02] hover:brightness-110 active:scale-95 sm:w-auto sm:min-w-[230px] ${
            compact ? 'px-6 py-2 text-base' : 'px-8 py-3 text-lg sm:py-3.5 sm:text-xl'
          }`}
        >
          <Swords className={compact ? 'h-5 w-5' : 'h-6 w-6'} />
          FIGHT NOW!
        </button>
      </div>
    </div>
  );
};
