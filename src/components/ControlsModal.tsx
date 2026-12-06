import React, { useEffect, useState } from 'react';
import { Gamepad2, Image, Keyboard, Maximize2, Music, RotateCcw, Smartphone, Trash2, Upload, Volume2, X } from 'lucide-react';
import { audio } from '../game/audio';
import { CHARACTER_LIST } from '../game/characters';
import {
  CONTROL_ACTION_META,
  ControlAction,
  ControlSettings,
  DEFAULT_P1_BINDINGS,
  DEFAULT_P1_VERSUS_BINDINGS,
  DEFAULT_P2_BINDINGS,
  TouchSize,
  formatKeyCode,
  getDefaultControlSettings,
} from '../game/controls';
import {
  LOGO_THEME_STYLES,
  LogoPreset,
  LogoSettings,
  LogoShape,
  LogoTheme,
  getDefaultLogoSettings,
} from '../game/logo';
import { GameLogo } from './GameLogo';

export type ControlsModalTab = 'p1' | 'p2' | 'touch' | 'audio' | 'logo';

interface ControlsModalProps {
  initialTab?: ControlsModalTab;
  settings: ControlSettings;
  logoSettings: LogoSettings;
  showTouch: boolean;
  isLandscape: boolean;
  isFullscreen: boolean;
  onUpdateSettings: (next: ControlSettings) => void;
  onUpdateLogoSettings: (next: LogoSettings) => void;
  onToggleTouch: () => void;
  onEnterLandscape: () => void;
  onExitFullscreen: () => void;
  onClose: () => void;
}

export const ControlsModal: React.FC<ControlsModalProps> = ({
  initialTab = 'p1',
  settings,
  logoSettings,
  showTouch,
  isLandscape,
  isFullscreen,
  onUpdateSettings,
  onUpdateLogoSettings,
  onToggleTouch,
  onEnterLandscape,
  onExitFullscreen,
  onClose,
}) => {
  const [tab, setTab] = useState<ControlsModalTab>(initialTab);
  const [listening, setListening] = useState<{ player: 'p1' | 'p2'; action: ControlAction } | null>(null);
  const [muted, setMuted] = useState<boolean>(() => audio.isMuted());
  const [musicEnabled, setMusicEnabled] = useState<boolean>(() => audio.isMusicEnabled());
  const [bgmVol, setBgmVol] = useState<number>(() => audio.getBgmVolume());
  const [sfxVol, setSfxVol] = useState<number>(() => audio.getSfxVolume());
  const [lobbySfxEnabled, setLobbySfxEnabled] = useState<boolean>(() => audio.isLobbySfxEnabled());
  const [lobbySfxVol, setLobbySfxVol] = useState<number>(() => audio.getLobbySfxVolume());
  const [customTracks, setCustomTracks] = useState(() => audio.getCustomTrackNames());

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    return audio.onPrefsChange(() => {
      setMuted(audio.isMuted());
      setMusicEnabled(audio.isMusicEnabled());
      setBgmVol(audio.getBgmVolume());
      setSfxVol(audio.getSfxVolume());
      setLobbySfxEnabled(audio.isLobbySfxEnabled());
      setLobbySfxVol(audio.getLobbySfxVolume());
    });
  }, []);

  useEffect(() => {
    if (!listening) return;

    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.code === 'Escape') {
        setListening(null);
        return;
      }

      if (e.code === 'MetaLeft' || e.code === 'MetaRight' || e.code === 'OSLeft' || e.code === 'OSRight') {
        return;
      }

      const player = listening.player;
      const targetAction = listening.action;
      const currentMap = { ...settings[player] };
      const previousCode = currentMap[targetAction];

      for (const { action } of CONTROL_ACTION_META) {
        if (action !== targetAction && currentMap[action] === e.code) {
          currentMap[action] = previousCode;
        }
      }
      currentMap[targetAction] = e.code;

      audio.playUiSelect();
      onUpdateSettings({
        ...settings,
        [player]: currentMap,
      });
      setListening(null);
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [listening, settings, onUpdateSettings]);

  const handleResetDefaults = () => {
    audio.playUiConfirm();
    setListening(null);
    if (tab === 'logo') {
      onUpdateLogoSettings(getDefaultLogoSettings());
    } else {
      onUpdateSettings(getDefaultControlSettings());
    }
  };

  const handleApplyVersusPreset = () => {
    audio.playUiConfirm();
    setListening(null);
    onUpdateSettings({
      ...settings,
      p1: { ...DEFAULT_P1_VERSUS_BINDINGS },
      p2: { ...DEFAULT_P2_BINDINGS },
    });
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        audio.playUiConfirm();
        onUpdateLogoSettings({
          ...logoSettings,
          preset: 'custom_upload',
          customDataUrl: reader.result,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAudioUpload = (slot: 'lobby' | 'battle', e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    audio.unlock();
    const url = URL.createObjectURL(file);
    audio.setCustomTrack(slot, url, file.name);
    setCustomTracks(audio.getCustomTrackNames());
    audio.playUiConfirm();
  };

  const handleClearCustomTrack = (slot: 'lobby' | 'battle') => {
    audio.setCustomTrack(slot, null);
    setCustomTracks(audio.getCustomTrackNames());
    audio.playUiSelect();
  };

  const activePlayer = tab === 'p2' ? 'p2' : 'p1';
  const activeBindings = settings[activePlayer];

  const logoPresets: { id: LogoPreset; label: string }[] = [
    { id: 'sunset_crest', label: 'Sunset Crest' },
    ...CHARACTER_LIST.map((c) => ({ id: c.id as LogoPreset, label: c.name })),
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2.5 backdrop-blur-md sm:p-4">
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border-2 border-amber-400/70 bg-gradient-to-b from-[#251034] via-[#190b24] to-[#110619] shadow-[0_24px_80px_rgba(0,0,0,0.85)]">
        {/* HEADER */}
        <div className="flex items-center justify-between border-b border-white/15 bg-gradient-to-r from-orange-500/30 via-amber-500/15 to-transparent px-4 py-3 sm:px-6 sm:py-4">
          <div className="flex items-center gap-2.5">
            {tab === 'logo' ? (
              <Image className="h-5 w-5 text-amber-300 sm:h-6 sm:w-6" />
            ) : (
              <Keyboard className="h-5 w-5 text-amber-300 sm:h-6 sm:w-6" />
            )}
            <div>
              <h2 className="font-arcade text-lg tracking-wider text-amber-300 sm:text-2xl">
                {tab === 'logo' ? 'CUSTOMIZE GAME LOGO' : 'CONTROLS, LOGO & LANDSCAPE'}
              </h2>
              <p className="text-[10px] font-bold tracking-widest text-orange-200/75 uppercase sm:text-xs">
                KEYS • LOGO STYLE • TOUCH PAD • ANDROID / TABLET VIEW
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setListening(null);
              onClose();
            }}
            aria-label="Close Controls"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white transition hover:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* TABS */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-black/30 px-4 py-2.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setListening(null);
                setTab('p1');
              }}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-arcade text-xs tracking-wider transition ${
                tab === 'p1'
                  ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-black shadow'
                  : 'bg-white/5 text-white/75 hover:bg-white/15'
              }`}
            >
              <Keyboard className="h-3.5 w-3.5" />
              P1 KEYS
            </button>
            <button
              type="button"
              onClick={() => {
                setListening(null);
                setTab('p2');
              }}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-arcade text-xs tracking-wider transition ${
                tab === 'p2'
                  ? 'bg-gradient-to-r from-rose-500 to-orange-500 text-white shadow'
                  : 'bg-white/5 text-white/75 hover:bg-white/15'
              }`}
            >
              <Keyboard className="h-3.5 w-3.5" />
              P2 KEYS
            </button>
            <button
              type="button"
              onClick={() => {
                setListening(null);
                setTab('touch');
              }}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-arcade text-xs tracking-wider transition ${
                tab === 'touch'
                  ? 'bg-gradient-to-r from-cyan-400 to-sky-500 text-black shadow'
                  : 'bg-white/5 text-white/75 hover:bg-white/15'
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
              TOUCH &amp; VIEW
            </button>
            <button
              type="button"
              onClick={() => {
                setListening(null);
                setTab('audio');
              }}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-arcade text-xs tracking-wider transition ${
                tab === 'audio'
                  ? 'bg-gradient-to-r from-emerald-400 to-teal-500 text-black shadow'
                  : 'bg-white/5 text-white/75 hover:bg-white/15'
              }`}
            >
              <Music className="h-3.5 w-3.5" />
              BGM &amp; SFX
            </button>
            <button
              type="button"
              onClick={() => {
                setListening(null);
                setTab('logo');
              }}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-arcade text-xs tracking-wider transition ${
                tab === 'logo'
                  ? 'bg-gradient-to-r from-yellow-300 to-amber-500 text-black shadow'
                  : 'bg-white/5 text-white/75 hover:bg-white/15'
              }`}
            >
              <Image className="h-3.5 w-3.5" />
              LOGO
            </button>
          </div>

          {tab !== 'touch' && (
            <div className="flex items-center gap-1.5">
              {tab !== 'logo' && (
                <button
                  type="button"
                  onClick={handleApplyVersusPreset}
                  className="rounded-lg border border-rose-400/40 bg-rose-500/15 px-2.5 py-1 text-[10px] font-extrabold tracking-wider text-rose-200 hover:bg-rose-500/25"
                >
                  2P SPLIT PRESET
                </button>
              )}
              <button
                type="button"
                onClick={handleResetDefaults}
                className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[10px] font-extrabold tracking-wider text-white/80 hover:bg-white/15"
              >
                <RotateCcw className="h-3 w-3" />
                RESET
              </button>
            </div>
          )}
        </div>

        {/* BODY */}
        <div className="arcade-scroll flex-1 overflow-y-auto p-4 sm:p-5">
          {tab === 'p1' || tab === 'p2' ? (
            <div className="space-y-3">
              <p className="rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-[11px] font-semibold text-white/75">
                {tab === 'p1' ? (
                  <>
                    Click any action below and press a new key to bind it for <b className="text-amber-300">Player 1</b>.
                    Jump supports <b className="text-amber-200">Double Jump</b> &amp; mid-air steering! Press{' '}
                    <b className="text-white">Esc</b> to cancel.
                  </>
                ) : (
                  <>
                    Click any action below to customize <b className="text-rose-300">Player 2</b> keys for local{' '}
                    <b className="text-white">2P Versus</b> matches on one keyboard.
                  </>
                )}
              </p>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {CONTROL_ACTION_META.map(({ action, label, accentClass }) => {
                  const isListening = listening?.player === activePlayer && listening?.action === action;
                  const code = activeBindings[action];
                  const isDefault =
                    activePlayer === 'p1'
                      ? code === DEFAULT_P1_BINDINGS[action]
                      : code === DEFAULT_P2_BINDINGS[action];

                  return (
                    <button
                      key={action}
                      type="button"
                      onClick={() => {
                        audio.playUiSelect();
                        setListening({ player: activePlayer, action });
                      }}
                      className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
                        isListening
                          ? 'animate-pulse border-yellow-300 bg-amber-500/25 shadow-[0_0_18px_rgba(251,191,36,0.35)]'
                          : 'border-white/12 bg-black/35 hover:border-amber-300/50 hover:bg-white/10'
                      }`}
                    >
                      <div>
                        <div className={`text-xs font-extrabold tracking-wide ${accentClass}`}>{label}</div>
                        <div className="text-[10px] font-semibold text-white/45">
                          {isListening ? 'Press any key (Esc = cancel)' : isDefault ? 'Default' : 'Custom key'}
                        </div>
                      </div>
                      <span
                        className={`min-w-[68px] rounded-lg border px-2.5 py-1 text-center font-arcade text-xs tracking-wider ${
                          isListening
                            ? 'border-yellow-200 bg-yellow-300 text-black'
                            : 'border-white/20 bg-white/10 text-white'
                        }`}
                      >
                        {isListening ? 'KEY...' : formatKeyCode(code)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : tab === 'touch' ? (
            <div className="space-y-4">
              {/* Landscape & Fullscreen Card for Android / Tablet */}
              <div className="rounded-2xl border border-cyan-400/35 bg-cyan-950/25 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 font-arcade text-sm text-cyan-200">
                      <Maximize2 className="h-4 w-4 text-cyan-300" />
                      ANDROID &amp; TABLET LANDSCAPE MODE
                    </div>
                    <p className="mt-1 text-xs text-white/75">
                      Current orientation:{' '}
                      <b className={isLandscape ? 'text-emerald-300' : 'text-amber-300'}>
                        {isLandscape ? 'LANDSCAPE' : 'PORTRAIT'}
                      </b>
                      . Enter fullscreen to lock landscape orientation on supported Android browsers &amp; tablets.
                    </p>
                  </div>

                  {isFullscreen ? (
                    <button
                      type="button"
                      onClick={onExitFullscreen}
                      className="rounded-xl border border-white/20 bg-white/10 px-4 py-2 font-arcade text-xs text-white hover:bg-white/20"
                    >
                      EXIT FULLSCREEN
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onEnterLandscape}
                      className="rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 px-4 py-2 font-arcade text-xs text-black shadow-lg hover:brightness-110"
                    >
                      LANDSCAPE FULLSCREEN
                    </button>
                  )}
                </div>
              </div>

              {/* On-Screen Touch Controls Toggle & Sizing */}
              <div className="space-y-3 rounded-2xl border border-white/12 bg-black/35 p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Gamepad2 className="h-5 w-5 text-amber-300" />
                    <div>
                      <div className="font-arcade text-sm text-white">ON-SCREEN TOUCH CONTROLS</div>
                      <div className="text-xs text-white/60">Includes dedicated JUMP, DASH, D-Pad &amp; Attack Triad</div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onToggleTouch}
                    className={`rounded-xl px-4 py-2 font-arcade text-xs transition ${
                      showTouch
                        ? 'bg-emerald-400 text-black shadow'
                        : 'border border-white/20 bg-white/10 text-white/80'
                    }`}
                  >
                    {showTouch ? 'ENABLED' : 'DISABLED'}
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2">
                  <div>
                    <div className="mb-1.5 text-[11px] font-bold tracking-wider text-white/70 uppercase">
                      BUTTON SIZE
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['compact', 'normal', 'large'] as TouchSize[]).map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => onUpdateSettings({ ...settings, touchSize: sz })}
                          className={`rounded-lg border py-1.5 text-[11px] font-extrabold uppercase transition ${
                            settings.touchSize === sz
                              ? 'border-amber-300 bg-amber-400/25 text-amber-200'
                              : 'border-white/10 bg-white/5 text-white/65 hover:text-white'
                          }`}
                        >
                          {sz}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 flex justify-between text-[11px] font-bold tracking-wider text-white/70 uppercase">
                      <span>BUTTON OPACITY</span>
                      <span className="text-amber-300">{Math.round(settings.touchOpacity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.35}
                      max={1}
                      step={0.05}
                      value={settings.touchOpacity}
                      onChange={(e) =>
                        onUpdateSettings({ ...settings, touchOpacity: Number(e.target.value) })
                      }
                      className="h-2 w-full cursor-pointer accent-amber-400"
                    />
                  </div>
                </div>
              </div>
            </div>
          ) : tab === 'audio' ? (
            /* BGM & FIGHTING SFX AUDIO MIXER */
            <div className="space-y-4">
              <div className="space-y-3 rounded-2xl border border-emerald-400/35 bg-emerald-950/20 p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Music className="h-5 w-5 text-emerald-300" />
                    <div>
                      <div className="font-arcade text-sm text-white">LOBBY &amp; IN-GAME BGM SONGS</div>
                      <div className="text-xs text-white/70">
                        Plays Sunset Dojo Lounge in lobby &amp; Fighting Arena Theme in match
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      audio.unlock();
                      const next = audio.toggleMusic();
                      setMusicEnabled(next);
                    }}
                    className={`rounded-xl px-4 py-2 font-arcade text-xs transition ${
                      musicEnabled
                        ? 'bg-emerald-400 text-black shadow'
                        : 'border border-white/20 bg-white/10 text-white/75'
                    }`}
                  >
                    {musicEnabled ? 'BGM ON' : 'BGM OFF'}
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-3">
                  <div>
                    <div className="mb-1.5 flex justify-between text-[11px] font-bold tracking-wider text-emerald-200 uppercase">
                      <span className="flex items-center gap-1">
                        <Music className="h-3.5 w-3.5" /> BGM VOLUME
                      </span>
                      <span>{Math.round(bgmVol * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={bgmVol}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        audio.unlock();
                        audio.setBgmVolume(v);
                        setBgmVol(v);
                      }}
                      className="h-2 w-full cursor-pointer accent-emerald-400"
                    />
                  </div>

                  <div>
                    <div className="mb-1.5 flex justify-between text-[11px] font-bold tracking-wider text-orange-200 uppercase">
                      <span className="flex items-center gap-1">
                        <Volume2 className="h-3.5 w-3.5" /> LOBBY FIGHT SFX (LOW)
                      </span>
                      <span>{lobbySfxEnabled ? `${Math.round(lobbySfxVol * 100)}%` : 'OFF'}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={lobbySfxVol}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        audio.unlock();
                        if (!lobbySfxEnabled && v > 0) audio.setLobbySfxEnabled(true);
                        audio.setLobbySfxVolume(v);
                        setLobbySfxVol(v);
                      }}
                      className="h-2 w-full cursor-pointer accent-orange-400"
                    />
                  </div>

                  <div>
                    <div className="mb-1.5 flex justify-between text-[11px] font-bold tracking-wider text-amber-200 uppercase">
                      <span className="flex items-center gap-1">
                        <Volume2 className="h-3.5 w-3.5" /> BATTLE SFX VOLUME
                      </span>
                      <span>{Math.round(sfxVol * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={sfxVol}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        audio.unlock();
                        audio.setSfxVolume(v);
                        setSfxVol(v);
                      }}
                      className="h-2 w-full cursor-pointer accent-amber-400"
                    />
                  </div>
                </div>
              </div>

              {/* Optional Custom MP3 / Audio Song Upload for Lobby & Battle */}
              <div className="space-y-2.5 rounded-2xl border border-white/12 bg-black/35 p-4">
                <div className="font-arcade text-xs tracking-wider text-amber-300">
                  CUSTOM BGM SONGS (OPTIONAL MP3 / WAV / OGG)
                </div>
                <p className="text-[11px] text-white/65">
                  Your custom background soundtrack plays in both Lobby &amp; In-Game Battle automatically. You can override either slot below:
                </p>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {(['lobby', 'battle'] as const).map((slot) => {
                    const trackName = customTracks[slot];
                    return (
                      <div
                        key={slot}
                        className="flex items-center justify-between gap-2 rounded-xl border border-white/12 bg-black/40 p-2.5"
                      >
                        <div className="min-w-0">
                          <div className="font-arcade text-[11px] text-white uppercase">
                            {slot === 'lobby' ? 'LOBBY BGM SONG' : 'IN-GAME FIGHT BGM'}
                          </div>
                          <div className="truncate text-[10px] text-amber-200/80">
                            {trackName ?? 'Built-in: Custom Soundtrack (bgm.mp3)'}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <label className="flex cursor-pointer items-center gap-1 rounded-lg border border-amber-300/50 bg-amber-500/20 px-2.5 py-1.5 font-arcade text-[10px] text-amber-200 hover:bg-amber-500/30">
                            <Upload className="h-3 w-3" />
                            SONG
                            <input
                              type="file"
                              accept="audio/*"
                              onChange={(e) => handleAudioUpload(slot, e)}
                              className="hidden"
                            />
                          </label>
                          {trackName && (
                            <button
                              type="button"
                              onClick={() => handleClearCustomTrack(slot)}
                              title="Revert to built-in BGM"
                              className="rounded-lg border border-rose-400/40 bg-rose-500/15 p-1.5 text-rose-300 hover:bg-rose-500/30"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            /* LOGO CUSTOMIZER BASED ON GAME */
            <div className="space-y-4">
              {/* Live Preview */}
              <div className="flex items-center justify-between gap-4 rounded-2xl border border-amber-300/35 bg-black/40 p-4">
                <div className="flex items-center gap-3.5">
                  <GameLogo settings={logoSettings} sizeClass="h-16 w-16" />
                  <div>
                    <div className="font-arcade text-base text-amber-300">LIVE WEBSITE &amp; GAME LOGO</div>
                    <p className="text-xs text-white/75">
                      Customize with your photo, game fighters, Sunset Crest, or upload your own emblem.
                    </p>
                  </div>
                </div>

                <label className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-amber-300/60 bg-amber-500/20 px-3 py-2 font-arcade text-[11px] text-amber-200 transition hover:bg-amber-500/30">
                  <Upload className="h-3.5 w-3.5" />
                  UPLOAD
                  <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                </label>
              </div>

              {/* Logo Emblem Preset */}
              <div>
                <div className="mb-2 text-[11px] font-extrabold tracking-widest text-white/70 uppercase">
                  EMBLEM / FIGHTER ICON
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {logoPresets.map((p) => {
                    const active = logoSettings.preset === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          audio.playUiSelect();
                          onUpdateLogoSettings({ ...logoSettings, preset: p.id });
                        }}
                        className={`flex items-center gap-2 rounded-xl border p-2 text-left transition ${
                          active
                            ? 'border-amber-300 bg-amber-400/20 text-yellow-200 shadow'
                            : 'border-white/12 bg-black/35 text-white/80 hover:border-white/35'
                        }`}
                      >
                        <GameLogo
                          settings={{ ...logoSettings, preset: p.id }}
                          sizeClass="h-8 w-8"
                        />
                        <span className="truncate font-arcade text-[11px]">{p.label}</span>
                      </button>
                    );
                  })}
                  {logoSettings.customDataUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        audio.playUiSelect();
                        onUpdateLogoSettings({ ...logoSettings, preset: 'custom_upload' });
                      }}
                      className={`flex items-center gap-2 rounded-xl border p-2 text-left transition ${
                        logoSettings.preset === 'custom_upload'
                          ? 'border-amber-300 bg-amber-400/20 text-yellow-200 shadow'
                          : 'border-white/12 bg-black/35 text-white/80 hover:border-white/35'
                      }`}
                    >
                      <GameLogo
                        settings={{ ...logoSettings, preset: 'custom_upload' }}
                        sizeClass="h-8 w-8"
                      />
                      <span className="truncate font-arcade text-[11px]">Custom</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Shape & Glow Theme */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <div className="mb-1.5 text-[11px] font-extrabold tracking-widest text-white/70 uppercase">
                    FRAME SHAPE
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'circle', label: 'Circle' },
                        { id: 'rounded', label: 'Square' },
                        { id: 'hex', label: 'Badge' },
                      ] as { id: LogoShape; label: string }[]
                    ).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          audio.playUiSelect();
                          onUpdateLogoSettings({ ...logoSettings, shape: s.id });
                        }}
                        className={`rounded-xl border py-2 text-xs font-extrabold transition ${
                          logoSettings.shape === s.id
                            ? 'border-amber-300 bg-amber-400/25 text-amber-200'
                            : 'border-white/12 bg-black/35 text-white/70 hover:text-white'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-[11px] font-extrabold tracking-widest text-white/70 uppercase">
                    GAME GLOW THEME
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                    {(Object.keys(LOGO_THEME_STYLES) as LogoTheme[]).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => {
                          audio.playUiSelect();
                          onUpdateLogoSettings({ ...logoSettings, theme: t });
                        }}
                        className={`rounded-xl border py-2 text-[10px] font-extrabold uppercase transition ${
                          logoSettings.theme === t
                            ? 'border-yellow-300 bg-amber-400/25 text-yellow-200'
                            : 'border-white/12 bg-black/35 text-white/70 hover:text-white'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Sound Control inside Logo Section */}
              <div className="space-y-3 rounded-2xl border border-amber-300/30 bg-black/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-arcade text-xs tracking-wider text-amber-300">
                    <Volume2 className="h-4 w-4" />
                    LOGO &amp; LOBBY SOUND CONTROL
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        audio.unlock();
                        audio.toggleMute();
                      }}
                      className={`rounded-lg border px-2.5 py-1 font-arcade text-[10px] transition ${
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
                        audio.toggleMusic();
                      }}
                      className={`rounded-lg border px-2.5 py-1 font-arcade text-[10px] transition ${
                        musicEnabled && !muted
                          ? 'border-emerald-300/60 bg-emerald-500/20 text-emerald-200'
                          : 'border-white/15 bg-white/5 text-white/55'
                      }`}
                    >
                      {musicEnabled ? 'BGM ON' : 'BGM OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        audio.unlock();
                        audio.toggleLobbySfx();
                      }}
                      className={`rounded-lg border px-2.5 py-1 font-arcade text-[10px] transition ${
                        lobbySfxEnabled && !muted
                          ? 'border-orange-300/60 bg-orange-500/20 text-orange-200'
                          : 'border-white/15 bg-white/5 text-white/55'
                      }`}
                    >
                      {lobbySfxEnabled ? 'LOBBY SFX ON' : 'LOBBY SFX OFF'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <div className="mb-1 flex justify-between text-[10px] font-bold text-emerald-200 uppercase">
                      <span>BGM Volume</span>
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
                      className="h-2 w-full cursor-pointer accent-emerald-400"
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
                        if (!lobbySfxEnabled && Number(e.target.value) > 0) {
                          audio.setLobbySfxEnabled(true);
                        }
                        audio.setLobbySfxVolume(Number(e.target.value));
                      }}
                      className="h-2 w-full cursor-pointer accent-orange-400"
                    />
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between text-[10px] font-bold text-amber-200 uppercase">
                      <span>Battle SFX Volume</span>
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
                      className="h-2 w-full cursor-pointer accent-amber-400"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* FOOTER */}
        <div className="flex items-center justify-end border-t border-white/10 bg-black/40 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => {
              setListening(null);
              onClose();
            }}
            className="rounded-xl bg-gradient-to-r from-orange-500 via-amber-400 to-yellow-300 px-6 py-2.5 font-arcade text-sm text-[#180a12] shadow-lg transition hover:brightness-110"
          >
            SAVE &amp; DONE
          </button>
        </div>
      </div>
    </div>
  );
};
