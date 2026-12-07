import { useCallback, useEffect, useRef, useState } from 'react';
import { ControlsModal, ControlsModalTab } from './components/ControlsModal';
import { GameHUD } from './components/GameHUD';
import { GameOverModal } from './components/GameOverModal';
import { PauseModal } from './components/PauseModal';
import { StartScreen } from './components/StartScreen';
import { TouchControls } from './components/TouchControls';
import { FighterAI, emptyInput } from './game/ai';
import { audio } from './game/audio';
import {
  ControlSettings,
  get1PAltMap,
  get2PP2AltMap,
  loadControlSettings,
  readBoundInput,
  saveControlSettings,
} from './game/controls';
import { FightingEngine } from './game/engine';
import {
  LogoSettings,
  loadLogoSettings,
  saveLogoSettings,
  syncWebsiteFavicon,
} from './game/logo';
import { GameRenderer } from './game/renderer';
import { loadHighScores } from './game/storage';
import { useViewport } from './game/useViewport';
import {
  ArenaStageId,
  CharacterId,
  Difficulty,
  GameMode,
  HighScoreEntry,
  InputState,
  MatchHudSnapshot,
} from './game/types';

const STAGE_PREF_KEY = 'sunset_knuckle_stage_v3';

function loadStageId(): ArenaStageId {
  try {
    const saved = localStorage.getItem(STAGE_PREF_KEY);
    if (saved === 'shrine' || saved === 'altar' || saved === 'dojo' || saved === 'temple') {
      return saved;
    }
  } catch {
    // ignore
  }
  return 'shrine';
}

type ScreenState = 'title' | 'playing';

export function App() {
  const [screen, setScreen] = useState<ScreenState>('title');
  const [paused, setPaused] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [controlsModalTab, setControlsModalTab] = useState<ControlsModalTab>('p1');
  const [p1Char, setP1Char] = useState<CharacterId>('ryuji');
  const [p2Char, setP2Char] = useState<CharacterId>('kira');
  const [mode, setMode] = useState<GameMode>('arcade');
  const [difficulty, setDifficulty] = useState<Difficulty>('fighter');
  const [stageId, setStageId] = useState<ArenaStageId>(() => loadStageId());
  const [muted, setMuted] = useState(false);
  const [musicOn, setMusicOn] = useState<boolean>(() => audio.isMusicEnabled());
  const [audioUnlocked, setAudioUnlocked] = useState<boolean>(() => audio.isUnlocked());
  const [highScores, setHighScores] = useState<HighScoreEntry[]>(() => loadHighScores());
  const [controls, setControls] = useState<ControlSettings>(() => loadControlSettings());
  const [logoSettings, setLogoSettings] = useState<LogoSettings>(() => loadLogoSettings());
  const [showTouch, setShowTouch] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  });

  const {
    viewport,
    orientationNotice,
    clearOrientationNotice,
    enterLandscapeFullscreen,
    exitFullscreen,
  } = useViewport();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<FightingEngine>(new FightingEngine('ryuji', 'kira', 'arcade', 'fighter'));
  const demoAiP1Ref = useRef<FighterAI>(new FighterAI());
  const [hud, setHud] = useState<MatchHudSnapshot>(() => engineRef.current.getHudSnapshot());

  // Live mutable refs for 60fps loop (zero stale closures!)
  const screenRef = useRef<ScreenState>(screen);
  const pausedRef = useRef<boolean>(paused);
  const showControlsRef = useRef<boolean>(showControls);
  const modeRef = useRef<GameMode>(mode);
  const showTouchRef = useRef<boolean>(showTouch);
  const controlsRef = useRef<ControlSettings>(controls);
  const keysDownRef = useRef<Set<string>>(new Set());
  const touchInputRef = useRef<InputState>(emptyInput());

  useEffect(() => {
    screenRef.current = screen;
  }, [screen]);

  useEffect(() => {
    pausedRef.current = paused;
    if (paused) {
      keysDownRef.current.clear();
      touchInputRef.current = emptyInput();
    }
  }, [paused]);

  useEffect(() => {
    showControlsRef.current = showControls;
    if (showControls) {
      keysDownRef.current.clear();
      touchInputRef.current = emptyInput();
    }
  }, [showControls]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    showTouchRef.current = showTouch;
  }, [showTouch]);

  useEffect(() => {
    controlsRef.current = controls;
  }, [controls]);

  useEffect(() => {
    syncWebsiteFavicon(logoSettings);
  }, [logoSettings]);

  useEffect(() => {
    engineRef.current.stageId = stageId;
    try {
      localStorage.setItem(STAGE_PREF_KEY, stageId);
    } catch {
      // ignore
    }
  }, [stageId]);

  // Switch between Lobby BGM and In-Game Battle BGM
  useEffect(() => {
    audio.setMusicMode(screen === 'title' ? 'lobby' : 'battle');
  }, [screen]);

  // Gently lower music when paused or configuring controls
  useEffect(() => {
    audio.setDucked(screen === 'playing' && (paused || showControls));
  }, [screen, paused, showControls]);

  // Unlock Web Audio on first user gesture anywhere (capture phase for mobile touch + desktop click/key)
  useEffect(() => {
    const unsubUnlock = audio.onUnlockChange((unlocked) => setAudioUnlocked(unlocked));
    const unsubPrefs = audio.onPrefsChange(() => {
      setMuted(audio.isMuted());
      setMusicOn(audio.isMusicEnabled());
    });
    const unlockOnce = () => {
      audio.unlock();
    };
    const opts: AddEventListenerOptions = { passive: true, capture: true };
    window.addEventListener('click', unlockOnce, opts);
    window.addEventListener('touchend', unlockOnce, opts);
    window.addEventListener('mousedown', unlockOnce, opts);
    window.addEventListener('pointerup', unlockOnce, opts);
    window.addEventListener('keydown', unlockOnce, opts);
    return () => {
      unsubUnlock();
      unsubPrefs();
      window.removeEventListener('click', unlockOnce, opts);
      window.removeEventListener('touchend', unlockOnce, opts);
      window.removeEventListener('mousedown', unlockOnce, opts);
      window.removeEventListener('pointerup', unlockOnce, opts);
      window.removeEventListener('keydown', unlockOnce, opts);
    };
  }, []);

  const handleUpdateLogoSettings = useCallback((next: LogoSettings) => {
    setLogoSettings(next);
    saveLogoSettings(next);
  }, []);

  useEffect(() => {
    if (hud.phase === 'match_over') {
      touchInputRef.current = emptyInput();
    }
  }, [hud.phase]);

  // Keep live attract-mode background fighters synced with selected characters while on Title screen
  useEffect(() => {
    if (screen !== 'title') return;
    audio.setSfxSuppressed(true);
    engineRef.current.startMatch(p1Char, p2Char, 'quick', 'fighter');
    engineRef.current.phase = 'fighting';
    engineRef.current.announcement = '';
    engineRef.current.announcementSub = '';
    demoAiP1Ref.current.reset();
    audio.setSfxSuppressed(false);
  }, [p1Char, p2Char, screen]);

  const clearInputs = useCallback(() => {
    keysDownRef.current.clear();
    touchInputRef.current = emptyInput();
  }, []);

  const handleUpdateControls = useCallback((next: ControlSettings) => {
    setControls(next);
    saveControlSettings(next);
  }, []);

  const handleStartFight = useCallback(() => {
    audio.unlock();
    audio.setMuted(muted);
    clearInputs();
    engineRef.current.startMatch(p1Char, p2Char, mode, difficulty, false);
    setHud(engineRef.current.getHudSnapshot());
    setPaused(false);
    setScreen('playing');
  }, [p1Char, p2Char, mode, difficulty, muted, clearInputs]);

  const handleInstantRematch = useCallback(() => {
    audio.unlock();
    audio.playUiConfirm();
    clearInputs();
    engineRef.current.startMatch(p1Char, p2Char, mode, difficulty, false);
    setHud(engineRef.current.getHudSnapshot());
    setPaused(false);
  }, [p1Char, p2Char, mode, difficulty, clearInputs]);

  const handleNextStage = useCallback(() => {
    audio.unlock();
    audio.playUiConfirm();
    clearInputs();
    engineRef.current.advanceArcadeStage();
    setHud(engineRef.current.getHudSnapshot());
    setPaused(false);
  }, [clearInputs]);

  const handleQuitToTitle = useCallback(() => {
    audio.playUiSelect();
    clearInputs();
    setPaused(false);
    setScreen('title');
  }, [clearInputs]);

  const handleToggleMute = useCallback(() => {
    const next = audio.toggleMute();
    setMuted(next);
  }, []);

  const handleToggleMusic = useCallback(() => {
    audio.unlock();
    const next = audio.toggleMusic();
    setMusicOn(next);
  }, []);

  const handleSetTouchInput = useCallback((key: keyof InputState, active: boolean) => {
    audio.unlock();
    touchInputRef.current[key] = active;
  }, []);

  // Build keyboard InputState frames for P1 & P2 from customizable keybindings
  const readInputs = useCallback((): { p1: InputState; p2: InputState } => {
    const keys = keysDownRef.current;
    const t = touchInputRef.current;
    const cfg = controlsRef.current;

    if (modeRef.current === 'versus') {
      const p2Used = new Set(Object.values(cfg.p2));
      const p1Used = new Set(Object.values(cfg.p1));
      const p1Keys = readBoundInput(keys, cfg.p1, p2Used);
      const p2Keys = readBoundInput(keys, cfg.p2, p1Used, get2PP2AltMap());
      const p1: InputState = {
        left: p1Keys.left || t.left,
        right: p1Keys.right || t.right,
        up: p1Keys.up || t.up,
        down: p1Keys.down || t.down,
        block: p1Keys.block || t.block,
        light: p1Keys.light || t.light,
        heavy: p1Keys.heavy || t.heavy,
        special: p1Keys.special || t.special,
        ultimate: p1Keys.ultimate || t.ultimate,
        dash: p1Keys.dash || t.dash,
      };
      return { p1, p2: p2Keys };
    }

    const p1Keys = readBoundInput(keys, cfg.p1, new Set(), get1PAltMap());
    const p1: InputState = {
      left: p1Keys.left || t.left,
      right: p1Keys.right || t.right,
      up: p1Keys.up || t.up,
      down: p1Keys.down || t.down,
      block: p1Keys.block || t.block,
      light: p1Keys.light || t.light,
      heavy: p1Keys.heavy || t.heavy,
      special: p1Keys.special || t.special,
      ultimate: p1Keys.ultimate || t.ultimate,
      dash: p1Keys.dash || t.dash,
    };

    return { p1, p2: emptyInput() };
  }, []);

  // Global Keyboard listeners
  useEffect(() => {
    const blockedScrollKeys = new Set([
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'Space',
    ]);

    const onKeyDown = (e: KeyboardEvent) => {
      if (showControlsRef.current) return;

      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      audio.unlock();

      if (blockedScrollKeys.has(e.code)) {
        e.preventDefault();
      }

      if (screenRef.current === 'title') {
        if (e.code === 'Enter' && !e.repeat) {
          handleStartFight();
        }
        return;
      }

      if (screenRef.current === 'playing') {
        if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
          if (engineRef.current.phase !== 'match_over') {
            setPaused((p) => !p);
          }
          return;
        }
        // Quick restart shortcut while paused or on match-over
        if ((pausedRef.current || engineRef.current.phase === 'match_over') && e.code === 'KeyR' && !e.repeat) {
          handleInstantRematch();
          return;
        }
      }

      keysDownRef.current.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysDownRef.current.delete(e.code);
    };

    const onBlur = () => {
      keysDownRef.current.clear();
      touchInputRef.current = emptyInput();
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [handleInstantRematch, handleStartFight]);

  // 60FPS Fixed-Timestep Game Loop & High-DPI Canvas Renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const renderer = new GameRenderer(ctx);
    let rafId = 0;
    let lastTime = performance.now();
    let accumulator = 0;
    let hudTick = 0;
    const FIXED_STEP = 1000 / 60;

    const resizeCanvas = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(window.visualViewport?.width ?? window.innerWidth);
      const h = Math.round(window.visualViewport?.height ?? window.innerHeight);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    };

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    window.addEventListener('orientationchange', resizeCanvas);
    window.visualViewport?.addEventListener('resize', resizeCanvas);

    const loop = (now: number) => {
      const delta = Math.min(50, now - lastTime);
      lastTime = now;

      const engine = engineRef.current;
      const isPaused = pausedRef.current || showControlsRef.current;

      if (!isPaused) {
        accumulator += delta;

        while (accumulator >= FIXED_STEP) {
          accumulator -= FIXED_STEP;

          if (screenRef.current === 'title') {
            // Lively attract-mode AI vs AI exhibition behind the Start Screen with low fighting SFX
            if (engine.phase === 'match_over' || engine.phase === 'round_end') {
              audio.setSfxSuppressed(true);
              engine.startRound(false);
              engine.phase = 'fighting';
              engine.announcement = '';
              engine.announcementSub = '';
              audio.setSfxSuppressed(false);
            }
            const demoP1 = demoAiP1Ref.current.computeInput(
              engine.fighters[0],
              engine.fighters[1],
              engine.projectiles,
              'fighter'
            );
            engine.step(demoP1);
          } else {
            const { p1, p2 } = readInputs();
            engine.step(p1, p2);
            hudTick++;
          }
        }
      }

      // Render every display frame at native 60fps+
      const touchVisible = screenRef.current === 'playing' && showTouchRef.current;
      renderer.render(engine, canvas.width, canvas.height, touchVisible);

      // Sync lightweight HUD state smoothly without thrashing React
      if (screenRef.current === 'playing' && (hudTick >= 2 || engine.phase === 'match_over')) {
        hudTick = 0;
        setHud(engine.getHudSnapshot());
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resizeCanvas);
      window.removeEventListener('orientationchange', resizeCanvas);
      window.visualViewport?.removeEventListener('resize', resizeCanvas);
    };
  }, [readInputs]);

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-[#120b18] select-none">
      {/* FULL-VIEWPORT 60FPS FIGHTING ARENA CANVAS */}
      <canvas ref={canvasRef} className="block h-full w-full" />

      {/* TITLE / ROSTER SELECT SCREEN */}
      {screen === 'title' && (
        <StartScreen
          p1Char={p1Char}
          p2Char={p2Char}
          mode={mode}
          difficulty={difficulty}
          stageId={stageId}
          highScores={highScores}
          muted={muted}
          musicOn={musicOn}
          audioUnlocked={audioUnlocked}
          controls={controls}
          logoSettings={logoSettings}
          viewport={viewport}
          orientationNotice={orientationNotice}
          onDismissNotice={clearOrientationNotice}
          onSelectP1={setP1Char}
          onSelectP2={setP2Char}
          onSelectMode={setMode}
          onSelectDifficulty={setDifficulty}
          onSelectStage={setStageId}
          onToggleMute={handleToggleMute}
          onToggleMusic={handleToggleMusic}
          onUnlockAudio={() => audio.unlock()}
          onOpenControls={() => {
            setControlsModalTab('p1');
            setShowControls(true);
          }}
          onOpenLogoCustomize={() => {
            setControlsModalTab('logo');
            setShowControls(true);
          }}
          onEnterLandscape={enterLandscapeFullscreen}
          onExitFullscreen={exitFullscreen}
          onStartFight={handleStartFight}
        />
      )}

      {/* IN-GAME HUD & TOUCH CONTROLS */}
      {screen === 'playing' && (
        <>
          <GameHUD
            hud={hud}
            mode={mode}
            muted={muted}
            musicOn={musicOn}
            showTouch={showTouch}
            controls={controls}
            viewport={viewport}
            onToggleMute={handleToggleMute}
            onToggleMusic={handleToggleMusic}
            onToggleTouch={() => setShowTouch((v) => !v)}
            onOpenControls={() => {
              if (hud.phase !== 'match_over') setPaused(true);
              setControlsModalTab('p1');
              setShowControls(true);
            }}
            onEnterLandscape={enterLandscapeFullscreen}
            onExitFullscreen={exitFullscreen}
            onPause={() => {
              if (hud.phase !== 'match_over') setPaused(true);
            }}
          />

          {showTouch && !paused && !showControls && hud.phase !== 'match_over' && (
            <TouchControls
              meter={hud.p1.meter}
              opacity={controls.touchOpacity}
              size={controls.touchSize}
              isCompactLandscape={viewport.isCompactLandscape}
              onSetInput={handleSetTouchInput}
            />
          )}

          {paused && !showControls && hud.phase !== 'match_over' && (
            <PauseModal
              p1Char={hud.p1.charId}
              mode={mode}
              muted={muted}
              musicOn={musicOn}
              controls={controls}
              onResume={() => setPaused(false)}
              onRestart={handleInstantRematch}
              onToggleMute={handleToggleMute}
              onToggleMusic={handleToggleMusic}
              onOpenControls={() => {
                setControlsModalTab('p1');
                setShowControls(true);
              }}
              onQuitToTitle={handleQuitToTitle}
            />
          )}

          {hud.phase === 'match_over' && (
            <GameOverModal
              hud={hud}
              mode={mode}
              highScores={highScores}
              onHighScoresUpdate={setHighScores}
              onNextStage={handleNextStage}
              onInstantRematch={handleInstantRematch}
              onReturnToTitle={handleQuitToTitle}
            />
          )}
        </>
      )}

      {/* CUSTOMIZE KEYS, TOUCH, LANDSCAPE & LOGO MODAL */}
      {showControls && (
        <ControlsModal
          initialTab={controlsModalTab}
          settings={controls}
          logoSettings={logoSettings}
          showTouch={showTouch}
          isLandscape={viewport.isLandscape}
          isFullscreen={viewport.isFullscreen}
          onUpdateSettings={handleUpdateControls}
          onUpdateLogoSettings={handleUpdateLogoSettings}
          onToggleTouch={() => setShowTouch((v) => !v)}
          onEnterLandscape={enterLandscapeFullscreen}
          onExitFullscreen={exitFullscreen}
          onClose={() => {
            setMusicOn(audio.isMusicEnabled());
            setShowControls(false);
          }}
        />
      )}

      {/* SUBTLE TRANSPARENT SIGNATURE BOTTOM-RIGHT */}
      <div
        aria-label="Signature Aman"
        className="pointer-events-none fixed right-2.5 bottom-1 z-40 select-none bg-transparent text-[11px] font-semibold italic tracking-widest text-white/40 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)] sm:right-3.5 sm:bottom-1.5 sm:text-xs"
      >
        Aman
      </div>
    </div>
  );
}

export default App;
