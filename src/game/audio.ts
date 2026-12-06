import { CharacterId } from './types';

export type MusicMode = 'none' | 'lobby' | 'battle';
export type StrikeKind = 'punch' | 'kick';

const AUDIO_PREFS_KEY = 'sunset_knuckle_audio_prefs_v1';

interface AudioPrefs {
  bgmEnabled: boolean;
  bgmVolume: number;
  sfxVolume: number;
  lobbySfxEnabled: boolean;
  lobbySfxVolume: number;
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

class ArcadeAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private bgmLimiter: DynamicsCompressorNode | null = null;
  private sfxGain: GainNode | null = null;
  private combatSfxGain: GainNode | null = null;
  private sfxCompressor: DynamicsCompressorNode | null = null;

  private muted = false;
  private sfxSuppressed = false;
  private bgmEnabled = true;
  private bgmVolume = 0.75;
  private sfxVolume = 0.85;
  private lobbySfxEnabled = true;
  private lobbySfxVolume = 0.22;
  private ducked = false;
  private resumeStartedAt = 0;
  private noiseBuffer: AudioBuffer | null = null;
  private activeVoices = 0;
  private readonly maxVoices = 20;
  private lastChannelMs: Record<string, number> = {};

  // Lookahead BGM scheduler state
  private musicMode: MusicMode = 'none';
  private schedulerId: number | null = null;
  private nextStepTime = 0;
  private stepIndex = 0;

  // Built-in theme song (/bgm.mp3) + optional user-uploaded overrides for Lobby & Battle
  private defaultBgmEl: HTMLAudioElement | null = null;
  private defaultBgmErrored = false;
  private customUrls: { lobby: string | null; battle: string | null } = {
    lobby: null,
    battle: null,
  };
  private customNames: { lobby: string | null; battle: string | null } = {
    lobby: null,
    battle: null,
  };
  private customEls: { lobby: HTMLAudioElement | null; battle: HTMLAudioElement | null } = {
    lobby: null,
    battle: null,
  };

  private unlockListeners = new Set<(unlocked: boolean) => void>();
  private prefsListeners = new Set<() => void>();

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem(AUDIO_PREFS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<AudioPrefs>;
          if (typeof parsed.bgmEnabled === 'boolean') this.bgmEnabled = parsed.bgmEnabled;
          if (typeof parsed.bgmVolume === 'number') {
            this.bgmVolume = Math.max(0, Math.min(1, parsed.bgmVolume));
          }
          if (typeof parsed.sfxVolume === 'number') {
            this.sfxVolume = Math.max(0, Math.min(1, parsed.sfxVolume));
          }
          if (typeof parsed.lobbySfxEnabled === 'boolean') {
            this.lobbySfxEnabled = parsed.lobbySfxEnabled;
          }
          if (typeof parsed.lobbySfxVolume === 'number') {
            this.lobbySfxVolume = Math.max(0, Math.min(1, parsed.lobbySfxVolume));
          }
        }
      } catch {
        // ignore
      }
    }
  }

  public onPrefsChange(cb: () => void): () => void {
    this.prefsListeners.add(cb);
    return () => {
      this.prefsListeners.delete(cb);
    };
  }

  private notifyPrefsChange(): void {
    this.prefsListeners.forEach((cb) => cb());
  }

  private savePrefs(): void {
    try {
      const prefs: AudioPrefs = {
        bgmEnabled: this.bgmEnabled,
        bgmVolume: this.bgmVolume,
        sfxVolume: this.sfxVolume,
        lobbySfxEnabled: this.lobbySfxEnabled,
        lobbySfxVolume: this.lobbySfxVolume,
      };
      localStorage.setItem(AUDIO_PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
    this.notifyPrefsChange();
  }

  public isUnlocked(): boolean {
    return Boolean(
      (this.ctx && this.ctx.state === 'running') ||
        (this.defaultBgmEl && !this.defaultBgmEl.paused) ||
        (this.customEls.lobby && !this.customEls.lobby.paused) ||
        (this.customEls.battle && !this.customEls.battle.paused)
    );
  }

  private ensureDefaultBgmElement(): HTMLAudioElement | null {
    if (this.defaultBgmErrored || typeof Audio === 'undefined') return null;
    if (!this.defaultBgmEl) {
      const el = new Audio('/bgm.mp3');
      el.loop = true;
      el.preload = 'auto';
      el.addEventListener('error', () => {
        this.defaultBgmErrored = true;
        this.syncBgmOutput();
      });
      this.defaultBgmEl = el;
    }
    return this.defaultBgmEl;
  }

  public onUnlockChange(cb: (unlocked: boolean) => void): () => void {
    this.unlockListeners.add(cb);
    return () => {
      this.unlockListeners.delete(cb);
    };
  }

  private notifyUnlock(): void {
    const unlocked = this.isUnlocked();
    this.unlockListeners.forEach((cb) => cb(unlocked));
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    // Trigger HTML5 BGM playback synchronously inside the user gesture before any async resume
    this.syncCustomAudioElements(true);

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.setupMasterChain(this.ctx);
      this.createNoiseBuffer();
      this.ctx.onstatechange = () => {
        this.syncBgmOutput();
        this.notifyUnlock();
      };
    }

    if (this.ctx && this.ctx.state !== 'running') {
      try {
        const silent = this.ctx.createBuffer(1, 1, 22050);
        const src = this.ctx.createBufferSource();
        src.buffer = silent;
        src.connect(this.ctx.destination);
        src.start(0);
        src.onended = () => {
          try {
            src.disconnect();
          } catch {
            // ignore
          }
        };
      } catch {
        // ignore
      }

      const nowMs = performance.now();
      if (nowMs - this.resumeStartedAt > 350) {
        this.resumeStartedAt = nowMs;
        this.ctx
          .resume()
          .then(() => {
            this.resumeStartedAt = 0;
            this.syncBgmOutput();
            this.notifyUnlock();
          })
          .catch(() => {
            this.resumeStartedAt = 0;
          });
      }
    } else if (this.ctx && this.ctx.state === 'running') {
      this.resumeStartedAt = 0;
      this.syncBgmOutput();
      this.notifyUnlock();
    }
  }

  private setupMasterChain(ctx: AudioContext): void {
    const masterLimiter = ctx.createDynamicsCompressor();
    masterLimiter.threshold.setValueAtTime(-1.5, ctx.currentTime);
    masterLimiter.knee.setValueAtTime(4, ctx.currentTime);
    masterLimiter.ratio.setValueAtTime(12, ctx.currentTime);
    masterLimiter.attack.setValueAtTime(0.002, ctx.currentTime);
    masterLimiter.release.setValueAtTime(0.08, ctx.currentTime);
    masterLimiter.connect(ctx.destination);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(this.muted ? 0 : 0.95, ctx.currentTime);
    masterGain.connect(masterLimiter);

    const sfxCompressor = ctx.createDynamicsCompressor();
    sfxCompressor.threshold.setValueAtTime(-14, ctx.currentTime);
    sfxCompressor.knee.setValueAtTime(14, ctx.currentTime);
    sfxCompressor.ratio.setValueAtTime(10, ctx.currentTime);
    sfxCompressor.attack.setValueAtTime(0.004, ctx.currentTime);
    sfxCompressor.release.setValueAtTime(0.14, ctx.currentTime);

    const sfxGain = ctx.createGain();
    sfxGain.gain.setValueAtTime(this.targetSfxGain(), ctx.currentTime);
    sfxCompressor.connect(sfxGain);
    sfxGain.connect(masterGain);

    const combatSfxGain = ctx.createGain();
    combatSfxGain.gain.setValueAtTime(this.targetCombatSfxGain(), ctx.currentTime);
    combatSfxGain.connect(sfxCompressor);

    const bgmLimiter = ctx.createDynamicsCompressor();
    bgmLimiter.threshold.setValueAtTime(-10, ctx.currentTime);
    bgmLimiter.knee.setValueAtTime(12, ctx.currentTime);
    bgmLimiter.ratio.setValueAtTime(6, ctx.currentTime);
    bgmLimiter.attack.setValueAtTime(0.006, ctx.currentTime);
    bgmLimiter.release.setValueAtTime(0.18, ctx.currentTime);

    const bgmGain = ctx.createGain();
    bgmGain.gain.setValueAtTime(this.targetBgmGain(), ctx.currentTime);
    bgmLimiter.connect(bgmGain);
    bgmGain.connect(masterGain);

    this.masterGain = masterGain;
    this.sfxCompressor = sfxCompressor;
    this.sfxGain = sfxGain;
    this.combatSfxGain = combatSfxGain;
    this.bgmLimiter = bgmLimiter;
    this.bgmGain = bgmGain;
  }

  private targetSfxGain(): number {
    if (this.muted) return 0;
    return this.sfxVolume * 0.9;
  }

  private targetCombatSfxGain(): number {
    if (this.musicMode === 'lobby') {
      return this.lobbySfxEnabled ? this.lobbySfxVolume : 0;
    }
    return 1;
  }

  private targetBgmGain(): number {
    if (this.muted || !this.bgmEnabled || this.musicMode === 'none') return 0;
    const base = (this.musicMode === 'battle' ? 0.56 : 0.58) * this.bgmVolume;
    return this.ducked ? base * 0.35 : base;
  }

  private updateBusGains(): void {
    if (this.ctx) {
      if (this.masterGain) {
        this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.95, this.ctx.currentTime, 0.02);
      }
      if (this.sfxGain) {
        this.sfxGain.gain.setTargetAtTime(this.targetSfxGain(), this.ctx.currentTime, 0.02);
      }
      if (this.combatSfxGain) {
        this.combatSfxGain.gain.setTargetAtTime(this.targetCombatSfxGain(), this.ctx.currentTime, 0.03);
      }
      if (this.bgmGain) {
        this.bgmGain.gain.setTargetAtTime(this.targetBgmGain(), this.ctx.currentTime, 0.04);
      }
    }
    this.syncCustomAudioElements();
  }

  public setSfxSuppressed(suppressed: boolean): void {
    this.sfxSuppressed = suppressed;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    this.updateBusGains();
    this.syncBgmOutput();
    this.notifyPrefsChange();
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) this.unlock();
    return this.muted;
  }

  public isMusicEnabled(): boolean {
    return this.bgmEnabled;
  }

  public setMusicEnabled(enabled: boolean): void {
    this.bgmEnabled = enabled;
    this.savePrefs();
    this.updateBusGains();
    this.syncBgmOutput();
  }

  public toggleMusic(): boolean {
    this.setMusicEnabled(!this.bgmEnabled);
    if (this.bgmEnabled) this.unlock();
    return this.bgmEnabled;
  }

  public getBgmVolume(): number {
    return this.bgmVolume;
  }

  public setBgmVolume(vol: number): void {
    this.bgmVolume = Math.max(0, Math.min(1, vol));
    this.savePrefs();
    this.updateBusGains();
  }

  public getSfxVolume(): number {
    return this.sfxVolume;
  }

  public setSfxVolume(vol: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, vol));
    this.savePrefs();
    this.updateBusGains();
  }

  public isLobbySfxEnabled(): boolean {
    return this.lobbySfxEnabled;
  }

  public setLobbySfxEnabled(enabled: boolean): void {
    this.lobbySfxEnabled = enabled;
    this.savePrefs();
    this.updateBusGains();
  }

  public toggleLobbySfx(): boolean {
    this.setLobbySfxEnabled(!this.lobbySfxEnabled);
    if (this.lobbySfxEnabled) this.unlock();
    return this.lobbySfxEnabled;
  }

  public getLobbySfxVolume(): number {
    return this.lobbySfxVolume;
  }

  public setLobbySfxVolume(vol: number): void {
    this.lobbySfxVolume = Math.max(0, Math.min(1, vol));
    this.savePrefs();
    this.updateBusGains();
  }

  public getCustomTrackNames(): { lobby: string | null; battle: string | null } {
    return { ...this.customNames };
  }

  public setCustomTrack(slot: 'lobby' | 'battle', url: string | null, name?: string): void {
    const prevEl = this.customEls[slot];
    if (prevEl) {
      prevEl.pause();
      prevEl.src = '';
      this.customEls[slot] = null;
    }
    if (this.customUrls[slot] && this.customUrls[slot]!.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(this.customUrls[slot]!);
      } catch {
        // ignore
      }
    }

    this.customUrls[slot] = url;
    this.customNames[slot] = url ? name || 'Custom Audio' : null;

    if (url && typeof Audio !== 'undefined') {
      const el = new Audio(url);
      el.loop = true;
      el.preload = 'auto';
      this.customEls[slot] = el;
    }
    this.syncBgmOutput();
  }

  public setDucked(ducked: boolean): void {
    this.ducked = ducked;
    this.updateBusGains();
  }

  public setMusicMode(mode: MusicMode): void {
    if (this.musicMode === mode) return;
    this.musicMode = mode;
    this.stepIndex = 0;
    if (this.ctx) {
      this.nextStepTime = this.ctx.currentTime + 0.05;
    }
    this.updateBusGains();
    this.syncBgmOutput();
  }

  private syncCustomAudioElements(fromGesture = false): void {
    const activeVol =
      this.muted || !this.bgmEnabled
        ? 0
        : Math.max(0, Math.min(1, (this.ducked ? 0.35 : 1) * this.bgmVolume));
    const canStartPlayback =
      !this.muted && this.bgmEnabled && (fromGesture || this.isUnlocked());

    const activeCustomSlot =
      this.musicMode !== 'none' && this.customEls[this.musicMode] ? this.musicMode : null;

    (['lobby', 'battle'] as const).forEach((slot) => {
      const el = this.customEls[slot];
      if (!el) return;
      el.volume = activeVol;
      const shouldPlay = this.musicMode === slot && canStartPlayback;
      if (shouldPlay) {
        if (el.paused) {
          el.play()
            .then(() => this.notifyUnlock())
            .catch(() => {});
        }
      } else if (!el.paused) {
        el.pause();
      }
    });

    const defaultEl =
      this.musicMode !== 'none' && !activeCustomSlot
        ? this.ensureDefaultBgmElement()
        : this.defaultBgmEl;
    if (defaultEl) {
      defaultEl.volume = Math.max(0, Math.min(1, activeVol * 0.72));
      const shouldPlayDefault =
        this.musicMode !== 'none' && !activeCustomSlot && !this.defaultBgmErrored && canStartPlayback;
      if (shouldPlayDefault) {
        if (defaultEl.paused) {
          defaultEl.play()
            .then(() => this.notifyUnlock())
            .catch(() => {});
        }
      } else if (!defaultEl.paused) {
        defaultEl.pause();
      }
    }
  }

  private syncBgmOutput(): void {
    this.syncCustomAudioElements();
    if (typeof window === 'undefined') return;

    const usingCustom =
      (this.musicMode === 'lobby' && Boolean(this.customEls.lobby)) ||
      (this.musicMode === 'battle' && Boolean(this.customEls.battle));
    const usingDefaultTrack =
      (this.musicMode === 'lobby' || this.musicMode === 'battle') &&
      !usingCustom &&
      !this.defaultBgmErrored &&
      typeof Audio !== 'undefined';

    const shouldRunSynth =
      !usingCustom &&
      !usingDefaultTrack &&
      Boolean(this.ctx) &&
      this.ctx!.state === 'running' &&
      !this.muted &&
      this.bgmEnabled &&
      this.musicMode !== 'none';

    if (!shouldRunSynth) {
      if (this.schedulerId !== null) {
        window.clearInterval(this.schedulerId);
        this.schedulerId = null;
      }
      return;
    }

    if (this.schedulerId === null) {
      this.nextStepTime = Math.max(this.nextStepTime, this.ctx!.currentTime + 0.04);
      this.schedulerId = window.setInterval(() => this.scheduleMusicAhead(), 50);
    }
  }

  private scheduleMusicAhead(): void {
    if (!this.ctx || !this.bgmLimiter || this.ctx.state !== 'running') return;
    if (this.muted || !this.bgmEnabled || this.musicMode === 'none') return;

    const lookahead = 0.14;
    if (this.nextStepTime < this.ctx.currentTime - 0.2) {
      this.nextStepTime = this.ctx.currentTime + 0.04;
    }

    while (this.nextStepTime < this.ctx.currentTime + lookahead) {
      if (this.musicMode === 'lobby') {
        this.playLobbyStep(this.stepIndex, this.nextStepTime);
        this.nextStepTime += 60 / 106 / 4; // 106 BPM 16th-notes
      } else if (this.musicMode === 'battle') {
        this.playBattleStep(this.stepIndex, this.nextStepTime);
        this.nextStepTime += 60 / 134 / 4; // 134 BPM 16th-notes
      }
      this.stepIndex = (this.stepIndex + 1) % 128;
    }
  }

  private scheduleTone(
    time: number,
    freq: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    cutoffHz = 2400
  ): void {
    if (!this.ctx || !this.bgmLimiter) return;
    const ctx = this.ctx;
    const t = Math.max(time, ctx.currentTime + 0.004);
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, t);

    const attack = Math.min(0.024, dur * 0.22);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    gain.gain.linearRampToValueAtTime(0.00001, t + dur + 0.015);

    osc.connect(filter).connect(gain).connect(this.bgmLimiter);
    osc.onended = () => {
      try {
        osc.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };
    osc.start(t);
    osc.stop(t + dur + 0.025);
  }

  private scheduleKick(time: number, vol = 0.42): void {
    if (!this.ctx || !this.bgmLimiter) return;
    const ctx = this.ctx;
    const t = Math.max(time, ctx.currentTime + 0.004);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(128, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.13);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    gain.gain.linearRampToValueAtTime(0.00001, t + 0.16);
    osc.connect(gain).connect(this.bgmLimiter);
    osc.onended = () => {
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };
    osc.start(t);
    osc.stop(t + 0.175);
  }

  private scheduleWarmSnare(time: number, vol = 0.24): void {
    if (!this.ctx || !this.bgmLimiter || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const t = Math.max(time, ctx.currentTime + 0.004);

    const body = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(185, t);
    body.frequency.exponentialRampToValueAtTime(92, t + 0.08);
    bodyGain.gain.setValueAtTime(0.0001, t);
    bodyGain.gain.linearRampToValueAtTime(vol * 0.72, t + 0.006);
    bodyGain.gain.linearRampToValueAtTime(0.00001, t + 0.095);
    body.connect(bodyGain).connect(this.bgmLimiter);
    body.onended = () => {
      try {
        body.disconnect();
        bodyGain.disconnect();
      } catch {
        // ignore
      }
    };
    body.start(t);
    body.stop(t + 0.11);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1050, t);
    filter.Q.value = 0.9;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, t);
    nGain.gain.linearRampToValueAtTime(vol * 0.55, t + 0.008);
    nGain.gain.linearRampToValueAtTime(0.00001, t + 0.11);
    src.connect(filter).connect(nGain).connect(this.bgmLimiter);
    src.onended = () => {
      try {
        src.disconnect();
        filter.disconnect();
        nGain.disconnect();
      } catch {
        // ignore
      }
    };
    src.start(t);
    src.stop(t + 0.125);
  }

  // 8-Bar Synthwave Dojo Lobby Song (Am9 -> Fmaj7 -> Dm9 -> E7 -> Am9 -> Fmaj7 -> G6 -> E7)
  private playLobbyStep(step: number, time: number): void {
    const bar = Math.floor(step / 16); // 0..7
    const sub = step % 16;

    const chordRoots = [45, 41, 38, 40, 45, 41, 43, 40];
    const pads = [
      [57, 60, 64, 67], // Am7
      [53, 57, 60, 64], // Fmaj7
      [50, 53, 57, 64], // Dm9
      [52, 56, 59, 62], // E7
      [57, 60, 64, 71], // Am9
      [53, 57, 60, 64], // Fmaj7
      [55, 59, 62, 64], // G6
      [52, 56, 59, 64], // E7sus
    ];
    const arpPattern = [0, 2, 1, 3, 2, 1, 3, 2];

    const root = chordRoots[bar];
    const chord = pads[bar];

    // Lush chord pad
    if (sub === 0) {
      for (const note of chord) {
        this.scheduleTone(time, midiToFreq(note), 1.85, 'triangle', 0.14, 1250);
      }
    }

    // Warm round groove bass
    if (sub === 0 || sub === 6 || sub === 8 || sub === 12 || sub === 14) {
      const oct = sub === 8 || sub === 14 ? 12 : 0;
      this.scheduleTone(time, midiToFreq(root + oct - 12), 0.25, 'triangle', 0.24, 520);
    }

    // Gentle arpeggio shimmer
    if (sub % 2 === 0) {
      const idx = arpPattern[(sub / 2) % arpPattern.length];
      this.scheduleTone(time, midiToFreq(chord[idx] + 12), 0.22, 'sine', 0.1, 2400);
    }

    // Catchy Lobby Song Lead Hook
    const lobbyLead: number[] = [
      72, 0, 0, 76, 0, 0, 74, 0, 72, 0, 71, 0, 69, 0, 0, 0,
      69, 0, 0, 72, 0, 0, 71, 0, 69, 0, 67, 0, 64, 0, 0, 0,
      65, 0, 0, 69, 0, 0, 72, 0, 71, 0, 69, 0, 67, 0, 64, 0,
      64, 0, 67, 0, 68, 0, 71, 0, 76, 0, 0, 0, 74, 0, 71, 0,
      72, 0, 0, 76, 0, 0, 79, 0, 76, 0, 74, 0, 72, 0, 0, 0,
      72, 0, 74, 0, 76, 0, 74, 0, 72, 0, 69, 0, 67, 0, 0, 0,
      67, 0, 71, 0, 74, 0, 76, 0, 74, 0, 71, 0, 67, 0, 0, 0,
      68, 0, 71, 0, 76, 0, 79, 0, 76, 0, 0, 0, 0, 0, 0, 0,
    ];
    const leadNote = lobbyLead[step];
    if (leadNote > 0) {
      this.scheduleTone(time, midiToFreq(leadNote), 0.36, 'triangle', 0.16, 2200);
    }

    if (sub === 0 || sub === 10) this.scheduleKick(time, 0.3);
    if (sub === 8) this.scheduleWarmSnare(time, 0.16);
  }

  // 8-Bar High-Energy Neo-Arcade Fighting Song (Em -> C -> D -> Bm -> Em -> C -> D -> B7)
  private playBattleStep(step: number, time: number): void {
    const bar = Math.floor(step / 16); // 0..7
    const sub = step % 16;

    const barRoots = [40, 36, 38, 35, 40, 36, 38, 35];
    const root = barRoots[bar];

    // Driving arcade synth bass
    if (sub % 2 === 0) {
      const oct = sub === 6 || sub === 14 ? 12 : 0;
      this.scheduleTone(time, midiToFreq(root + oct), 0.17, 'sawtooth', 0.25, 760);
    }

    // Punchy Kick & Warm Snare (zero clicking hats!)
    if (sub === 0 || sub === 6 || sub === 8 || (bar % 4 === 3 && sub === 14)) {
      this.scheduleKick(time, 0.45);
    }
    if (sub === 4 || sub === 12) {
      this.scheduleWarmSnare(time, 0.26);
    }

    // Energetic chord stabs
    if (sub === 0 || sub === 6 || sub === 10) {
      this.scheduleTone(time, midiToFreq(root + 12), 0.26, 'triangle', 0.14, 1500);
      this.scheduleTone(time, midiToFreq(root + 19), 0.26, 'triangle', 0.12, 1500);
    }

    // 8-Bar Heroic Fighting Lead Melody
    const battleLead: number[] = [
      // Bars 1-4
      64, 0, 67, 0, 71, 0, 69, 67, 64, 0, 62, 64, 67, 0, 71, 0,
      72, 0, 71, 0, 67, 0, 64, 0, 67, 0, 69, 0, 72, 0, 74, 0,
      74, 0, 72, 0, 71, 0, 69, 67, 69, 0, 71, 0, 74, 0, 76, 0,
      75, 0, 71, 0, 69, 0, 66, 0, 67, 69, 71, 74, 76, 0, 79, 0,
      // Bars 5-8 (soaring chorus!)
      76, 0, 79, 0, 83, 0, 81, 79, 76, 0, 74, 0, 71, 0, 76, 0,
      79, 0, 76, 0, 74, 0, 72, 0, 74, 0, 76, 0, 79, 0, 0, 0,
      78, 0, 76, 0, 74, 0, 71, 0, 74, 0, 76, 0, 78, 0, 81, 0,
      79, 0, 78, 0, 75, 0, 71, 0, 75, 0, 78, 0, 83, 0, 0, 0,
    ];
    const leadNote = battleLead[step];
    if (leadNote > 0) {
      const isLong = step + 1 < battleLead.length && battleLead[step + 1] === 0;
      this.scheduleTone(
        time,
        midiToFreq(leadNote),
        isLong ? 0.26 : 0.14,
        'sawtooth',
        0.16,
        2200
      );
      // Warm triangle doubling an octave below for rich arcade lead body
      this.scheduleTone(
        time,
        midiToFreq(leadNote - 12),
        isLong ? 0.26 : 0.14,
        'triangle',
        0.11,
        1600
      );
    }
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * 0.55);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.4));
    }
    this.noiseBuffer = buffer;
  }

  private ready(channel?: string, minIntervalMs = 0): { ctx: AudioContext; out: AudioNode } | null {
    if (this.muted || this.sfxSuppressed) return null;
    const isUiChannel = channel === 'ui' || channel === 'ui_confirm';
    if (this.musicMode === 'lobby' && !isUiChannel) {
      if (!this.lobbySfxEnabled || this.lobbySfxVolume <= 0.005) return null;
      if (channel === 'ko' || channel === 'victory' || channel === 'announce' || channel === 'ult_ready') {
        return null;
      }
    }
    if (!this.ctx) this.unlock();
    if (!this.ctx || !this.sfxCompressor || this.ctx.state !== 'running') return null;

    if (this.activeVoices >= this.maxVoices) return null;

    if (channel && minIntervalMs > 0) {
      const nowMs = performance.now();
      const prev = this.lastChannelMs[channel] ?? 0;
      if (nowMs - prev < minIntervalMs) {
        return null;
      }
      this.lastChannelMs[channel] = nowMs;
    }

    const out = isUiChannel ? this.sfxCompressor : (this.combatSfxGain ?? this.sfxCompressor);
    return { ctx: this.ctx, out };
  }

  private trackVoice(node: AudioScheduledSourceNode, cleanupNodes: AudioNode[], maxLifeMs = 1100): void {
    this.activeVoices++;
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      for (const n of cleanupNodes) {
        try {
          n.disconnect();
        } catch {
          // ignore
        }
      }
    };
    node.onended = cleanup;
    if (typeof window !== 'undefined') {
      window.setTimeout(cleanup, maxLifeMs);
    }
  }

  public playUiSelect(): void {
    const audio = this.ready('ui', 40);
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.06);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.008);
    gain.gain.linearRampToValueAtTime(0.00001, now + 0.08);
    osc.connect(gain).connect(out);
    this.trackVoice(osc, [osc, gain]);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playUiConfirm(): void {
    const audio = this.ready('ui_confirm', 85);
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    [440, 660, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.045;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.1, t + 0.01);
      gain.gain.linearRampToValueAtTime(0.00001, t + 0.15);
      osc.connect(gain).connect(out);
      this.trackVoice(osc, [osc, gain]);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }

  public playSwing(kind: StrikeKind = 'punch', heavy = false): void {
    const audio = this.ready('swing', 50);
    if (!audio || !this.noiseBuffer) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const dur = kind === 'kick' ? (heavy ? 0.2 : 0.14) : heavy ? 0.16 : 0.1;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    if (kind === 'kick') {
      filter.frequency.setValueAtTime(heavy ? 720 : 960, now);
      filter.frequency.exponentialRampToValueAtTime(190, now + dur);
      filter.Q.value = 1.9;
    } else {
      filter.frequency.setValueAtTime(heavy ? 540 : 780, now);
      filter.frequency.exponentialRampToValueAtTime(220, now + dur);
      filter.Q.value = 1.4;
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(heavy ? 0.26 : 0.18, now + 0.012);
    gain.gain.linearRampToValueAtTime(0.00001, now + dur);

    src.connect(filter).connect(gain).connect(out);
    this.trackVoice(src, [src, filter, gain]);
    src.start(now);
    src.stop(now + dur + 0.015);
  }

  public playHit(strength: 'light' | 'heavy' | 'ultimate', kind: StrikeKind = 'punch'): void {
    const channel = strength === 'ultimate' ? 'ult_hit' : 'hit';
    const audio = this.ready(channel, strength === 'ultimate' ? 35 : 42);
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = strength === 'ultimate' ? 'sawtooth' : kind === 'kick' ? 'triangle' : 'sine';

    const startFreq =
      strength === 'ultimate'
        ? 145
        : kind === 'kick'
          ? strength === 'heavy'
            ? 210
            : 245
          : strength === 'heavy'
            ? 155
            : 185;
    const endFreq = strength === 'ultimate' ? 30 : kind === 'kick' ? 46 : 42;
    const dur = strength === 'light' ? 0.13 : strength === 'heavy' ? 0.22 : 0.36;

    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);

    const oscVol = strength === 'light' ? 0.36 : strength === 'heavy' ? 0.5 : 0.58;
    oscGain.gain.setValueAtTime(0.0001, now);
    oscGain.gain.linearRampToValueAtTime(oscVol, now + 0.006);
    oscGain.gain.exponentialRampToValueAtTime(0.002, now + dur);
    oscGain.gain.linearRampToValueAtTime(0.00001, now + dur + 0.015);

    if (strength === 'ultimate') {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1600, now);
      lp.frequency.exponentialRampToValueAtTime(220, now + dur);
      osc.connect(lp).connect(oscGain).connect(out);
      this.trackVoice(osc, [osc, lp, oscGain]);
    } else {
      osc.connect(oscGain).connect(out);
      this.trackVoice(osc, [osc, oscGain]);
    }
    osc.start(now);
    osc.stop(now + dur + 0.025);

    if (this.noiseBuffer && this.activeVoices < this.maxVoices) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(
        strength === 'ultimate' ? 950 : kind === 'kick' ? 760 : 480,
        now
      );
      filter.frequency.exponentialRampToValueAtTime(
        strength === 'ultimate' ? 180 : 160,
        now + (strength === 'ultimate' ? 0.28 : 0.12)
      );
      filter.Q.value = kind === 'kick' ? 1.5 : 1.0;

      const nDur = strength === 'ultimate' ? 0.3 : strength === 'heavy' ? 0.15 : 0.1;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, now);
      nGain.gain.linearRampToValueAtTime(
        strength === 'light' ? 0.24 : strength === 'heavy' ? 0.34 : 0.44,
        now + 0.006
      );
      nGain.gain.linearRampToValueAtTime(0.00001, now + nDur);

      src.connect(filter).connect(nGain).connect(out);
      this.trackVoice(src, [src, filter, nGain]);
      src.start(now);
      src.stop(now + nDur + 0.015);
    }
  }

  public playBlock(): void {
    const audio = this.ready('block', 45);
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc2.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.1);
    osc2.frequency.setValueAtTime(980, now);
    osc2.frequency.exponentialRampToValueAtTime(420, now + 0.09);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.006);
    gain.gain.linearRampToValueAtTime(0.00001, now + 0.12);
    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(out);
    this.trackVoice(osc, [osc, osc2, gain]);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.13);
    osc2.stop(now + 0.13);
  }

  public playJump(isDoubleJump = false): void {
    const audio = this.ready('jump', 60);
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isDoubleJump ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isDoubleJump ? 250 : 175, now);
    osc.frequency.exponentialRampToValueAtTime(isDoubleJump ? 540 : 400, now + 0.12);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.01);
    gain.gain.linearRampToValueAtTime(0.00001, now + 0.13);
    osc.connect(gain).connect(out);
    this.trackVoice(osc, [osc, gain]);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playDash(): void {
    const audio = this.ready('dash', 70);
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.15);
    oGain.gain.setValueAtTime(0.0001, now);
    oGain.gain.linearRampToValueAtTime(0.25, now + 0.012);
    oGain.gain.linearRampToValueAtTime(0.00001, now + 0.16);
    osc.connect(oGain).connect(out);
    this.trackVoice(osc, [osc, oGain]);
    osc.start(now);
    osc.stop(now + 0.17);

    if (this.noiseBuffer && this.activeVoices < this.maxVoices) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(380, now);
      filter.frequency.exponentialRampToValueAtTime(1150, now + 0.05);
      filter.frequency.exponentialRampToValueAtTime(220, now + 0.18);
      filter.Q.value = 1.4;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.28, now + 0.015);
      gain.gain.linearRampToValueAtTime(0.00001, now + 0.19);
      src.connect(filter).connect(gain).connect(out);
      this.trackVoice(src, [src, filter, gain]);
      src.start(now);
      src.stop(now + 0.2);
    }
  }

  public playSpecial(charId: CharacterId): void {
    const audio = this.ready('special', 85);
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, now);
    const gain = ctx.createGain();

    if (charId === 'ryuji') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(580, now + 0.12);
      osc.frequency.exponentialRampToValueAtTime(150, now + 0.28);
    } else if (charId === 'kira') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1100, now);
      osc.frequency.exponentialRampToValueAtTime(230, now + 0.18);
    } else if (charId === 'titan') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(36, now + 0.32);
    } else if (charId === 'meilin') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(390, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.22);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(860, now);
      osc.frequency.exponentialRampToValueAtTime(210, now + 0.22);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.012);
    gain.gain.linearRampToValueAtTime(0.00001, now + 0.32);
    osc.connect(filter).connect(gain).connect(out);
    this.trackVoice(osc, [osc, filter, gain]);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  public playUltimateReady(): void {
    const audio = this.ready('ult_ready', 200);
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.045;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.13, t + 0.01);
      gain.gain.linearRampToValueAtTime(0.00001, t + 0.22);
      osc.connect(gain).connect(out);
      this.trackVoice(osc, [osc, gain]);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playUltimateFlash(): void {
    const audio = this.ready('ult_flash', 180);
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const shimmer = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2800, now);
    const sGain = ctx.createGain();
    shimmer.type = 'sawtooth';
    shimmer.frequency.setValueAtTime(220, now);
    shimmer.frequency.exponentialRampToValueAtTime(1320, now + 0.22);
    shimmer.frequency.exponentialRampToValueAtTime(440, now + 0.52);
    sGain.gain.setValueAtTime(0.0001, now);
    sGain.gain.linearRampToValueAtTime(0.24, now + 0.015);
    sGain.gain.linearRampToValueAtTime(0.00001, now + 0.54);
    shimmer.connect(filter).connect(sGain).connect(out);
    this.trackVoice(shimmer, [shimmer, filter, sGain]);
    shimmer.start(now);
    shimmer.stop(now + 0.56);

    const bass = ctx.createOscillator();
    const bGain = ctx.createGain();
    bass.type = 'sine';
    bass.frequency.setValueAtTime(160, now);
    bass.frequency.exponentialRampToValueAtTime(32, now + 0.52);
    bGain.gain.setValueAtTime(0.0001, now);
    bGain.gain.linearRampToValueAtTime(0.46, now + 0.01);
    bGain.gain.linearRampToValueAtTime(0.00001, now + 0.54);
    bass.connect(bGain).connect(out);
    this.trackVoice(bass, [bass, bGain]);
    bass.start(now);
    bass.stop(now + 0.56);
  }

  public playRoundAnnounce(isFight: boolean): void {
    const audio = this.ready('announce', 120);
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const freqs = isFight ? [330, 440, 660] : [262, 330];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.06;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.012);
      gain.gain.linearRampToValueAtTime(0.00001, t + (isFight ? 0.34 : 0.22));
      osc.connect(gain).connect(out);
      this.trackVoice(osc, [osc, gain]);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playKO(): void {
    const audio = this.ready('ko', 250);
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const boom = ctx.createOscillator();
    const bGain = ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(140, now);
    boom.frequency.exponentialRampToValueAtTime(26, now + 0.8);
    bGain.gain.setValueAtTime(0.0001, now);
    bGain.gain.linearRampToValueAtTime(0.45, now + 0.01);
    bGain.gain.linearRampToValueAtTime(0.00001, now + 0.85);
    boom.connect(bGain).connect(out);
    this.trackVoice(boom, [boom, bGain]);
    boom.start(now);
    boom.stop(now + 0.88);

    [220, 311, 466].forEach((freq) => {
      const gong = ctx.createOscillator();
      const gGain = ctx.createGain();
      gong.type = 'triangle';
      gong.frequency.setValueAtTime(freq, now);
      gong.frequency.exponentialRampToValueAtTime(freq * 0.92, now + 0.88);
      gGain.gain.setValueAtTime(0.0001, now);
      gGain.gain.linearRampToValueAtTime(0.11, now + 0.012);
      gGain.gain.linearRampToValueAtTime(0.00001, now + 0.9);
      gong.connect(gGain).connect(out);
      this.trackVoice(gong, [gong, gGain]);
      gong.start(now);
      gong.stop(now + 0.92);
    });
  }

  public playVictoryFanfare(): void {
    const audio = this.ready('victory', 250);
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.1;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.15, t + 0.012);
      gain.gain.linearRampToValueAtTime(0.00001, t + (idx === 3 ? 0.5 : 0.22));
      osc.connect(gain).connect(out);
      this.trackVoice(osc, [osc, gain]);
      osc.start(t);
      osc.stop(t + 0.55);
    });
  }
}

export const audio = new ArcadeAudio();
