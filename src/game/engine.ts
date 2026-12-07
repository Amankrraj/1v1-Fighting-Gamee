import { FighterAI, emptyInput } from './ai';
import { audio } from './audio';
import { CHARACTERS, CHARACTER_LIST, getMoveData } from './characters';
import {
  ArenaStageId,
  CharacterId,
  Difficulty,
  FighterAction,
  FighterState,
  FloatingCallout,
  GameMode,
  InputState,
  MatchHudSnapshot,
  Particle,
  Projectile,
  RoundPhase,
  ScoreBreakdown,
  SlashArc,
  UltimateCutin,
} from './types';

export const STAGE_LEFT = 80;
export const STAGE_RIGHT = 1200;
export const STAGE_CENTER = 640;
export const GRAVITY = 0.86;
export const ROUND_TIME_SECONDS = 99;

export class FightingEngine {
  public fighters: [FighterState, FighterState];
  public projectiles: Projectile[] = [];
  public particles: Particle[] = [];
  public callouts: FloatingCallout[] = [];
  public slashArcs: SlashArc[] = [];

  public mode: GameMode = 'arcade';
  public difficulty: Difficulty = 'fighter';
  public stageId: ArenaStageId = 'shrine';
  public arcadeQueue: CharacterId[] = [];
  public arcadeStage = 1;
  public arcadeTotalStages = 4;

  public roundNumber = 1;
  public roundsWon: [number, number] = [0, 0];
  public phase: RoundPhase = 'intro';
  public phaseTimer = 0;
  public roundClockFrames = ROUND_TIME_SECONDS * 60;

  public announcement = 'ROUND 1';
  public announcementSub = 'GET READY';

  // Juice & Camera
  public hitstopFrames = 0;
  public slowmoFrames = 0;
  public slowmoAccum = 0;
  public screenShake = 0;
  public shakeX = 0;
  public shakeY = 0;
  public screenFlashAlpha = 0;
  public screenFlashColor = '#ffffff';
  public darkOverlayAlpha = 0;
  public eclipseOverlayAlpha = 0;
  public crowdCheerTimer = 0;
  public stagePulse = 0;
  public stagePulseColor = '#fbbf24';
  public stagePulseX = STAGE_CENTER;
  public bgTime = 0;

  public camX = STAGE_CENTER;
  public camZoom = 1.02;

  public ultCutin: UltimateCutin | null = null;
  public firstStrikeAwarded = false;
  public winnerSlot: 0 | 1 | -1 = -1;

  // Score tracking
  public score = 0;
  public maxComboRun = 0;
  public lastScoreBreakdown: ScoreBreakdown = {
    combatPoints: 0,
    comboBonus: 0,
    firstStrikeBonus: 0,
    ultimateFinishBonus: 0,
    perfectBonus: 0,
    healthTimeBonus: 0,
    total: 0,
  };
  private roundScoreData: ScoreBreakdown = { ...this.lastScoreBreakdown };

  private ai = new FighterAI();
  private nextId = 1;

  constructor(
    p1Char: CharacterId = 'ryuji',
    p2Char: CharacterId = 'kira',
    mode: GameMode = 'arcade',
    difficulty: Difficulty = 'fighter'
  ) {
    this.fighters = [
      this.createFighter(0, p1Char, STAGE_CENTER - 210, 1),
      this.createFighter(1, p2Char, STAGE_CENTER + 210, -1),
    ];
    this.startMatch(p1Char, p2Char, mode, difficulty);
  }

  private createFighter(slot: 0 | 1, charId: CharacterId, x: number, facing: 1 | -1): FighterState {
    const def = CHARACTERS[charId];
    return {
      slot,
      charId,
      x,
      y: 0,
      vx: 0,
      vy: 0,
      facing,
      hp: def.stats.maxHp,
      displayHp: def.stats.maxHp,
      maxHp: def.stats.maxHp,
      meter: 25, // Start with 25% meter so first Ultimate arrives rapidly & thrillingly!
      action: 'idle',
      actionFrame: 0,
      hitstunFrames: 0,
      invulnFrames: 0,
      specialCooldown: 0,
      hasHitCurrentMove: false,
      multiHitTick: 0,
      comboCount: 0,
      comboTimer: 0,
      comboDamage: 0,
      maxComboMatch: 0,
      flashFrames: 0,
      shakeOffset: 0,
      scarfWave: Math.random() * Math.PI * 2,
      buffer: [],
      prevInput: emptyInput(),
      lastTapDir: 0,
      lastTapTimer: 0,
      airJumpsLeft: 1,
      afterimages: [],
      ultPhase: 0,
      ultTargetX: 0,
      ultTargetY: 0,
      ultHitCount: 0,
    };
  }

  public startMatch(
    p1Char: CharacterId,
    p2Char: CharacterId,
    mode: GameMode,
    difficulty: Difficulty,
    keepArcadeRun = false
  ): void {
    this.mode = mode;
    this.difficulty = difficulty;

    if (!keepArcadeRun) {
      this.score = 0;
      this.maxComboRun = 0;
      this.arcadeStage = 1;
      if (mode === 'arcade') {
        const rivals = CHARACTER_LIST.map((c) => c.id).filter((id) => id !== p1Char);
        // Deterministic escalating rival roster order
        this.arcadeQueue = rivals;
        this.arcadeTotalStages = rivals.length;
        p2Char = this.arcadeQueue[0];
      } else {
        this.arcadeQueue = [p2Char];
        this.arcadeTotalStages = 1;
      }
    }

    this.roundsWon = [0, 0];
    this.roundNumber = 1;
    this.winnerSlot = -1;
    this.fighters = [
      this.createFighter(0, p1Char, STAGE_CENTER - 210, 1),
      this.createFighter(1, p2Char, STAGE_CENTER + 210, -1),
    ];
    this.startRound(false);
  }

  public advanceArcadeStage(): boolean {
    if (this.mode !== 'arcade' || this.arcadeStage >= this.arcadeTotalStages) {
      return false;
    }
    this.arcadeStage++;
    const p1Char = this.fighters[0].charId;
    const nextOpp = this.arcadeQueue[this.arcadeStage - 1];
    // Escalate AI difficulty across arcade ladder
    const stageDiff: Difficulty =
      this.arcadeStage === 1
        ? 'rookie'
        : this.arcadeStage <= 3
          ? 'fighter'
          : 'master';
    this.startMatch(p1Char, nextOpp, 'arcade', stageDiff, true);
    return true;
  }

  public startRound(preserveMeter = true): void {
    const m0 = preserveMeter ? Math.min(100, this.fighters[0].meter + 20) : 25;
    const m1 = preserveMeter ? Math.min(100, this.fighters[1].meter + 20) : 25;

    this.fighters[0] = this.createFighter(0, this.fighters[0].charId, STAGE_CENTER - 210, 1);
    this.fighters[1] = this.createFighter(1, this.fighters[1].charId, STAGE_CENTER + 210, -1);
    this.fighters[0].meter = m0;
    this.fighters[1].meter = m1;

    this.projectiles = [];
    this.particles = [];
    this.callouts = [];
    this.slashArcs = [];
    this.ultCutin = null;
    this.hitstopFrames = 0;
    this.slowmoFrames = 0;
    this.screenShake = 0;
    this.screenFlashAlpha = 0;
    this.darkOverlayAlpha = 0;
    this.eclipseOverlayAlpha = 0;
    this.roundClockFrames = ROUND_TIME_SECONDS * 60;
    this.firstStrikeAwarded = false;
    this.ai.reset();

    this.roundScoreData = {
      combatPoints: 0,
      comboBonus: 0,
      firstStrikeBonus: 0,
      ultimateFinishBonus: 0,
      perfectBonus: 0,
      healthTimeBonus: 0,
      total: 0,
    };

    this.phase = 'intro';
    this.phaseTimer = 86;
    this.announcement = this.roundNumber === 3 ? 'FINAL ROUND' : `ROUND ${this.roundNumber}`;
    this.announcementSub =
      this.mode === 'arcade'
        ? `STAGE ${this.arcadeStage} / ${this.arcadeTotalStages}`
        : `${CHARACTERS[this.fighters[0].charId].name} VS ${CHARACTERS[this.fighters[1].charId].name}`;
    audio.playRoundAnnounce(false);
  }

  public step(p1Input: InputState, p2Input?: InputState): void {
    this.bgTime += 1 / 60;

    // Decay ambient screen overlays smoothly even during hitstop
    if (this.screenFlashAlpha > 0) this.screenFlashAlpha = Math.max(0, this.screenFlashAlpha - 0.045);
    if (this.crowdCheerTimer > 0) this.crowdCheerTimer--;
    if (this.stagePulse > 0) {
      this.stagePulse *= 0.91;
      if (this.stagePulse < 0.01) this.stagePulse = 0;
    }

    // Screen shake decay
    if (this.screenShake > 0) {
      this.shakeX = (Math.random() * 2 - 1) * this.screenShake;
      this.shakeY = (Math.random() * 2 - 1) * this.screenShake * 0.7;
      this.screenShake *= 0.84;
      if (this.screenShake < 0.4) {
        this.screenShake = 0;
        this.shakeX = 0;
        this.shakeY = 0;
      }
    }

    // Ultimate super flash freeze (cinematic pause while banner flies across!)
    if (this.ultCutin && this.ultCutin.active) {
      this.ultCutin.timer--;
      this.darkOverlayAlpha = Math.min(0.68, this.darkOverlayAlpha + 0.14);
      this.updateParticles();
      if (this.ultCutin.timer <= 0) {
        this.ultCutin.active = false;
        this.ultCutin = null;
        // Transition owner from ultimate_startup -> ultimate_active
        for (const f of this.fighters) {
          if (f.action === 'ultimate_startup') {
            f.action = 'ultimate_active';
            f.actionFrame = 0;
            f.ultPhase = 0;
            f.ultHitCount = 0;
          }
        }
      }
      this.updateCamera();
      return;
    }

    // Hitstop freeze frames (weighty impact!)
    if (this.hitstopFrames > 0) {
      this.hitstopFrames--;
      for (const f of this.fighters) {
        if (f.flashFrames > 0) f.shakeOffset = (this.hitstopFrames % 2 === 0 ? 1 : -1) * 4.5;
        else f.shakeOffset = 0;
      }
      this.updateParticles();
      this.updateSlashArcs();
      return;
    }
    this.fighters[0].shakeOffset = 0;
    this.fighters[1].shakeOffset = 0;

    // Slow-motion during dramatic K.O.
    if (this.slowmoFrames > 0) {
      this.slowmoFrames--;
      this.slowmoAccum += 0.24;
      if (this.slowmoAccum < 1) {
        this.updateParticles();
        this.updateSlashArcs();
        this.updateCallouts();
        this.updateCamera();
        return;
      }
      this.slowmoAccum -= 1;
    }

    // Fade cinematic backdrops if no ultimate active
    const someoneUlting = this.fighters.some((f) => f.action === 'ultimate_active');
    if (!someoneUlting) {
      this.darkOverlayAlpha = Math.max(0, this.darkOverlayAlpha - 0.045);
      this.eclipseOverlayAlpha = Math.max(0, this.eclipseOverlayAlpha - 0.035);
    }

    // Delayed white/red health bar catch-up
    for (const f of this.fighters) {
      if (f.displayHp > f.hp) {
        const diff = f.displayHp - f.hp;
        f.displayHp = Math.max(f.hp, f.displayHp - Math.max(2.8, diff * 0.09));
      } else {
        f.displayHp = f.hp;
      }
    }

    // Round phase flow
    if (this.phase === 'intro') {
      this.phaseTimer--;
      if (this.phaseTimer === 28) {
        this.announcement = 'FIGHT!';
        this.announcementSub = '';
        this.screenFlashAlpha = 0.25;
        this.screenFlashColor = '#fde047';
        audio.playRoundAnnounce(true);
      }
      if (this.phaseTimer <= 0) {
        this.phase = 'fighting';
        this.announcement = '';
        this.announcementSub = '';
      }
      this.fighters.forEach((f) => {
        f.actionFrame++;
        f.scarfWave += 0.14;
      });
      this.updateCamera();
      return;
    }

    if (this.phase === 'ko_slowmo') {
      this.phaseTimer--;
      this.stepPhysicsOnly();
      this.updateParticles();
      this.updateSlashArcs();
      this.updateCallouts();
      this.updateCamera();
      if (this.phaseTimer <= 0) {
        this.finishRound();
      }
      return;
    }

    if (this.phase === 'round_end') {
      this.phaseTimer--;
      this.stepPhysicsOnly();
      this.updateParticles();
      this.updateSlashArcs();
      this.updateCallouts();
      this.updateCamera();
      if (this.phaseTimer <= 0) {
        if (this.roundsWon[0] >= 2 || this.roundsWon[1] >= 2) {
          this.phase = 'match_over';
          this.winnerSlot = this.roundsWon[0] >= 2 ? 0 : 1;
          this.announcement = this.winnerSlot === 0 ? 'VICTORY!' : 'DEFEAT';
          this.announcementSub =
            this.winnerSlot === 0
              ? CHARACTERS[this.fighters[0].charId].quote
              : CHARACTERS[this.fighters[1].charId].quote;
        } else {
          this.roundNumber++;
          this.startRound(true);
        }
      }
      return;
    }

    if (this.phase === 'match_over') {
      this.fighters.forEach((f) => {
        f.actionFrame++;
        f.scarfWave += 0.12;
      });
      this.updateParticles();
      this.updateCallouts();
      this.updateCamera();
      return;
    }

    // Active combat clock
    if (!someoneUlting && this.roundClockFrames > 0) {
      this.roundClockFrames--;
      if (this.roundClockFrames === 0) {
        this.handleTimeOver();
        return;
      }
    }

    // Gather inputs (P1 human, P2 human in versus or CPU otherwise)
    const activeP2Input =
      this.mode === 'versus' && p2Input
        ? p2Input
        : this.ai.computeInput(this.fighters[1], this.fighters[0], this.projectiles, this.difficulty);

    this.updateFighter(this.fighters[0], this.fighters[1], p1Input);
    this.updateFighter(this.fighters[1], this.fighters[0], activeP2Input);

    // Pushbox separation & auto-facing when idle/walking
    this.resolvePushboxes();
    this.updateFacing();

    // Melee & Projectile collision
    this.checkMeleeHit(this.fighters[0], this.fighters[1]);
    this.checkMeleeHit(this.fighters[1], this.fighters[0]);
    this.updateProjectiles();

    // VFX & Camera
    this.updateParticles();
    this.updateSlashArcs();
    this.updateCallouts();
    this.updateCamera();

    // Check K.O.
    if (this.fighters[0].hp <= 0 || this.fighters[1].hp <= 0) {
      this.triggerKO();
    }
  }

  private stepPhysicsOnly(): void {
    for (const f of this.fighters) {
      f.actionFrame++;
      f.scarfWave += 0.12;
      if (f.flashFrames > 0) f.flashFrames--;
      f.x += f.vx;
      f.y += f.vy;
      if (f.y < 0) {
        f.vy += GRAVITY;
      } else {
        if (f.vy > 4) {
          this.spawnDustBurst(f.x, 0, 7);
          if (f.hp <= 0) {
            f.action = 'defeat';
            this.screenShake = Math.max(this.screenShake, 7);
          }
        }
        f.y = 0;
        f.vy = 0;
        f.vx *= 0.8;
      }
      f.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, f.x));
    }
  }

  private updateFighter(f: FighterState, opp: FighterState, input: InputState): void {
    const def = CHARACTERS[f.charId];
    f.scarfWave += 0.18 + Math.abs(f.vx) * 0.03;
    if (f.flashFrames > 0) f.flashFrames--;
    if (f.invulnFrames > 0) f.invulnFrames--;
    if (f.specialCooldown > 0) f.specialCooldown--;
    if (f.lastTapTimer > 0) f.lastTapTimer--;

    // Fade afterimages
    for (let i = f.afterimages.length - 1; i >= 0; i--) {
      f.afterimages[i].alpha -= 0.085;
      if (f.afterimages[i].alpha <= 0) f.afterimages.splice(i, 1);
    }

    // Combo decay timer
    if (f.comboTimer > 0) {
      f.comboTimer--;
      if (f.comboTimer === 0) {
        f.comboCount = 0;
        f.comboDamage = 0;
      }
    }

    // Edge-triggered input detection & 9-frame input buffering
    const justLight = input.light && !f.prevInput.light;
    const justHeavy = input.heavy && !f.prevInput.heavy;
    const justSpecial = input.special && !f.prevInput.special;
    const justUlt = input.ultimate && !f.prevInput.ultimate;
    const justDash = input.dash && !f.prevInput.dash;
    const justJump = input.up && !f.prevInput.up;

    // Double-tap Left/Right triggers Dash seamlessly!
    const justLeft = input.left && !f.prevInput.left;
    const justRight = input.right && !f.prevInput.right;
    let doubleTapDash = false;
    if (justLeft) {
      if (f.lastTapDir === -1 && f.lastTapTimer > 0) doubleTapDash = true;
      f.lastTapDir = -1;
      f.lastTapTimer = 14;
    } else if (justRight) {
      if (f.lastTapDir === 1 && f.lastTapTimer > 0) doubleTapDash = true;
      f.lastTapDir = 1;
      f.lastTapTimer = 14;
    }

    if (justUlt) this.pushBuffer(f, 'ultimate');
    if (justSpecial) this.pushBuffer(f, 'special');
    if (justHeavy) this.pushBuffer(f, 'heavy');
    if (justLight) this.pushBuffer(f, 'light');
    if (justDash || doubleTapDash) this.pushBuffer(f, 'dash');
    if (justJump) this.pushBuffer(f, 'jump');

    // Decrement existing buffer timers
    for (let i = f.buffer.length - 1; i >= 0; i--) {
      f.buffer[i].timer--;
      if (f.buffer[i].timer <= 0) f.buffer.splice(i, 1);
    }

    f.prevInput = { ...input };

    // Handle active ULTIMATE choreographies!
    if (f.action === 'ultimate_active') {
      this.stepUltimateMove(f, opp);
      return;
    }

    // Hitstun / Blockstun / Knockdown / Wakeup
    if (f.action === 'hitstun' || f.action === 'block') {
      f.actionFrame++;
      f.hitstunFrames--;
      f.x += f.vx;
      f.y += f.vy;
      if (f.y < 0) {
        f.vy += GRAVITY;
      } else {
        f.y = 0;
        f.vy = 0;
        f.vx *= 0.82;
      }
      f.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, f.x));
      if (f.hitstunFrames <= 0 && f.y === 0) {
        f.action = 'idle';
        f.actionFrame = 0;
      }
      return;
    }

    if (f.action === 'knockdown') {
      f.actionFrame++;
      f.x += f.vx;
      f.y += f.vy;
      if (f.y < 0) {
        f.vy += GRAVITY;
      } else {
        if (f.vy > 4.5) {
          this.spawnDustBurst(f.x, 0, 10);
          this.screenShake = Math.max(this.screenShake, 5);
          audio.playHit('light');
        }
        f.y = 0;
        f.vy = 0;
        f.vx *= 0.78;
      }
      f.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, f.x));
      if (f.y === 0 && f.actionFrame >= 28) {
        f.action = 'wakeup';
        f.actionFrame = 0;
        f.invulnFrames = 14;
      }
      return;
    }

    if (f.action === 'wakeup') {
      f.actionFrame++;
      f.vx *= 0.75;
      if (f.actionFrame >= 12) {
        f.action = 'idle';
        f.actionFrame = 0;
      }
      return;
    }

    // Dash state
    if (f.action === 'dash') {
      f.actionFrame++;
      f.x += f.vx;
      f.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, f.x));
      if (f.actionFrame % 2 === 0) {
        this.pushAfterimage(f, def.palette.accent, 0.45);
      }
      // Allow jump or attack cancel out of dash!
      if (f.actionFrame >= 2 && this.consumeBuffer(f, 'jump')) {
        f.vy = def.stats.jumpForce * 1.02;
        f.y = -1;
        f.action = 'jump';
        f.actionFrame = 0;
        f.airJumpsLeft = 1;
        this.spawnDustBurst(f.x, 0, 7);
        audio.playJump();
        return;
      }
      if (f.actionFrame >= 4 && this.tryTriggerActions(f, opp, input, true)) return;
      if (f.actionFrame >= 12) {
        f.action = 'idle';
        f.actionFrame = 0;
        f.vx *= 0.4;
      }
      return;
    }

    // Active attack states
    const move = getMoveData(f.charId, f.action);
    if (move) {
      f.actionFrame++;

      // Forward lunge during startup/early active
      if (move.lungeX && f.actionFrame >= move.startup - 2 && f.actionFrame <= move.startup + 4) {
        f.vx = f.facing * move.lungeX;
      }

      // Special move character-unique behaviors
      if (f.action === 'special') {
        this.stepSpecialBehavior(f, opp, move.startup);
      }

      // Physics during attacks (ground or air)
      f.x += f.vx;
      f.y += f.vy;
      if (f.y < 0) {
        f.vy += GRAVITY;
      } else {
        if (f.action === 'air_kick') {
          f.y = 0;
          f.vy = 0;
          f.airJumpsLeft = 1;
          f.action = 'idle';
          f.actionFrame = 0;
          this.spawnDustBurst(f.x, 0, 5);
          return;
        }
        f.y = 0;
        f.vy = 0;
        f.vx *= 0.8;
      }
      f.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, f.x));

      // Cancel windows: smooth combo chaining when current attack connected!
      const canCancel = f.hasHitCurrentMove && f.actionFrame >= move.startup + 1;
      if (canCancel) {
        if (f.meter >= 100 && this.consumeBuffer(f, 'ultimate')) {
          this.beginUltimate(f, opp);
          return;
        }
        if (
          (f.action === 'light_1' || f.action === 'light_2' || f.action === 'heavy') &&
          f.specialCooldown <= 0 &&
          this.consumeBuffer(f, 'special')
        ) {
          this.beginMove(f, 'special');
          return;
        }
        if (f.action === 'light_1' && this.consumeBuffer(f, 'light')) {
          this.beginMove(f, 'light_2');
          return;
        }
        if (f.action === 'light_2' && this.consumeBuffer(f, 'light')) {
          this.beginMove(f, 'light_3');
          return;
        }
        if ((f.action === 'light_1' || f.action === 'light_2') && this.consumeBuffer(f, 'heavy')) {
          this.beginMove(f, 'heavy');
          return;
        }
        if ((f.action === 'light_1' || f.action === 'light_2') && this.consumeBuffer(f, 'jump')) {
          f.vy = def.stats.jumpForce;
          f.vx = (input.right ? 1 : input.left ? -1 : f.facing) * def.stats.walkSpeed * 0.9;
          f.y = -1;
          f.action = 'jump';
          f.actionFrame = 0;
          f.airJumpsLeft = 1;
          this.spawnDustBurst(f.x, 0, 6);
          audio.playJump();
          return;
        }
      }

      const totalFrames = move.startup + move.active + move.recovery;
      if (f.actionFrame >= totalFrames) {
        f.action = f.y < 0 ? 'jump' : 'idle';
        f.actionFrame = 0;
      }
      return;
    }

    // Neutral states: idle, walk, crouch, jump
    f.actionFrame++;

    // Try buffered attacks / specials / ultimate / dash
    if (this.tryTriggerActions(f, opp, input, false)) {
      return;
    }

    // Airborne physics (with smooth air steering & Double Jump!)
    if (f.y < 0) {
      f.action = 'jump';
      if (f.airJumpsLeft > 0 && this.consumeBuffer(f, 'jump')) {
        f.airJumpsLeft--;
        f.vy = def.stats.jumpForce * 0.92;
        if (input.right && !input.left) f.vx = def.stats.walkSpeed * 1.1;
        else if (input.left && !input.right) f.vx = -def.stats.walkSpeed * 1.1;
        f.actionFrame = 0;
        this.spawnRing(f.x, f.y - 8, def.palette.energySecondary, 22);
        this.spawnDustBurst(f.x, f.y, 5);
        audio.playJump(true);
      } else {
        // Gentle mid-air horizontal control
        const airAccel = 0.42;
        const maxAirVx = def.stats.walkSpeed * 1.15;
        if (input.right && !input.left) f.vx = Math.min(maxAirVx, f.vx + airAccel);
        else if (input.left && !input.right) f.vx = Math.max(-maxAirVx, f.vx - airAccel);
      }
      f.x += f.vx;
      f.y += f.vy;
      f.vy += GRAVITY;
      if (f.y >= 0) {
        f.y = 0;
        f.vy = 0;
        f.vx *= 0.4;
        f.airJumpsLeft = 1;
        f.action = 'idle';
        f.actionFrame = 0;
        this.spawnDustBurst(f.x, 0, 6);
      }
      f.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, f.x));
      return;
    }

    // Jump trigger
    if (this.consumeBuffer(f, 'jump') || input.up) {
      f.vy = def.stats.jumpForce;
      f.vx = (input.right ? 1 : input.left ? -1 : 0) * def.stats.walkSpeed * 1.05;
      f.y = -1;
      f.action = 'jump';
      f.actionFrame = 0;
      f.airJumpsLeft = 1;
      this.spawnDustBurst(f.x, 0, 7);
      audio.playJump();
      return;
    }

    // Ground crouch / movement
    if (input.down) {
      f.action = 'crouch';
      f.vx *= 0.65;
    } else if (input.block) {
      f.action = 'idle';
      f.vx *= 0.7;
    } else if (input.right && !input.left) {
      const movingForward = f.facing === 1;
      f.vx = def.stats.walkSpeed * (movingForward ? 1 : 0.8);
      f.action = movingForward ? 'walk_fwd' : 'walk_back';
    } else if (input.left && !input.right) {
      const movingForward = f.facing === -1;
      f.vx = -def.stats.walkSpeed * (movingForward ? 1 : 0.8);
      f.action = movingForward ? 'walk_fwd' : 'walk_back';
    } else {
      f.vx *= 0.68;
      f.action = 'idle';
    }

    f.x += f.vx;
    f.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, f.x));
  }

  private tryTriggerActions(
    f: FighterState,
    opp: FighterState,
    input: InputState,
    fromDash: boolean
  ): boolean {
    const def = CHARACTERS[f.charId];

    // Airborne attack
    if (f.y < 0) {
      if (this.consumeBuffer(f, 'light') || this.consumeBuffer(f, 'heavy')) {
        this.beginMove(f, 'air_kick');
        return true;
      }
      return false;
    }

    // Ultimate (highest priority!)
    if (f.meter >= 100 && this.consumeBuffer(f, 'ultimate')) {
      this.beginUltimate(f, opp);
      return true;
    }

    // Special move
    if (f.specialCooldown <= 0 && this.consumeBuffer(f, 'special')) {
      this.beginMove(f, 'special');
      return true;
    }

    // Dash
    if (!fromDash && this.consumeBuffer(f, 'dash')) {
      const dashDir: 1 | -1 = input.left && !input.right ? -1 : input.right && !input.left ? 1 : f.facing;
      f.action = 'dash';
      f.actionFrame = 0;
      f.vx = dashDir * def.stats.dashSpeed;
      f.invulnFrames = 4;
      this.spawnDustBurst(f.x, 0, 8);
      audio.playDash();
      return true;
    }

    // Heavy attack
    if (this.consumeBuffer(f, 'heavy')) {
      this.beginMove(f, input.down ? 'crouch_kick' : 'heavy');
      return true;
    }

    // Light attack (or low sweep if holding down)
    if (this.consumeBuffer(f, 'light')) {
      this.beginMove(f, input.down ? 'crouch_kick' : 'light_1');
      return true;
    }

    return false;
  }

  private isKickMove(charId: CharacterId, action: FighterAction): boolean {
    if (action === 'crouch_kick' || action === 'air_kick') return true;
    if (charId === 'meilin' && (action === 'light_2' || action === 'light_3' || action === 'special')) return true;
    if (charId === 'kira' && (action === 'light_2' || action === 'special')) return true;
    return false;
  }

  private beginMove(f: FighterState, action: FighterAction): void {
    f.action = action;
    f.actionFrame = 0;
    f.hasHitCurrentMove = false;
    f.multiHitTick = 0;
    if (action === 'special') {
      f.specialCooldown = 38;
      audio.playSpecial(f.charId);
    } else {
      const kind = this.isKickMove(f.charId, action) ? 'kick' : 'punch';
      audio.playSwing(kind, action === 'heavy' || action === 'light_3');
    }
  }

  private stepSpecialBehavior(f: FighterState, opp: FighterState, startup: number): void {
    const def = CHARACTERS[f.charId];

    // RYUJI: Solar Hadou fireball
    if (f.charId === 'ryuji' && f.actionFrame === startup) {
      this.projectiles.push({
        id: this.nextId++,
        ownerSlot: f.slot,
        charId: 'ryuji',
        kind: 'hadou',
        x: f.x + f.facing * 52,
        y: -74,
        vx: f.facing * 12.2,
        vy: 0,
        radius: 26,
        width: 56,
        height: 46,
        damage: Math.round(96 * def.stats.powerScale),
        chipDamage: 18,
        knockbackX: 10,
        knockbackY: -4.5,
        life: 95,
        maxLife: 95,
        color: '#f97316',
        secondaryColor: '#fef08a',
        hitIds: new Set(),
      });
      this.spawnBurst(f.x + f.facing * 48, -74, '#fb923c', 12, 'ember');
    }

    // KIRA: Thunder Blink teleport strike
    if (f.charId === 'kira') {
      if (f.actionFrame === startup - 3) {
        this.spawnBurst(f.x, -64, '#22d3ee', 16, 'lightning');
        this.pushAfterimage(f, '#22d3ee', 0.85);
        // Blink aggressively into striking range of opponent
        const dist = Math.abs(opp.x - f.x);
        const targetX = dist > 130 ? opp.x - f.facing * 68 : opp.x + f.facing * 72;
        f.x = Math.max(STAGE_LEFT + 20, Math.min(STAGE_RIGHT - 20, targetX));
        f.facing = opp.x >= f.x ? 1 : -1;
        this.spawnBurst(f.x, -64, '#a5f3fc', 18, 'lightning');
        this.slashArcs.push({
          x1: f.x - f.facing * 90,
          y1: -76,
          x2: f.x + f.facing * 45,
          y2: -58,
          color: '#22d3ee',
          width: 7,
          life: 14,
          maxLife: 14,
        });
      }
    }

    // TITAN: Seismic Slam ground magma shockwave
    if (f.charId === 'titan') {
      if (f.actionFrame === startup) {
        this.screenShake = Math.max(this.screenShake, 10);
        this.spawnDustBurst(f.x + f.facing * 32, 0, 14);
        this.projectiles.push({
          id: this.nextId++,
          ownerSlot: f.slot,
          charId: 'titan',
          kind: 'seismic',
          x: f.x + f.facing * 56,
          y: -26,
          vx: f.facing * 9.8,
          vy: 0,
          radius: 30,
          width: 68,
          height: 52,
          damage: Math.round(112 * def.stats.powerScale),
          chipDamage: 22,
          knockbackX: 11.5,
          knockbackY: -8.5,
          knockdown: true,
          life: 62,
          maxLife: 62,
          color: '#f59e0b',
          secondaryColor: '#fef08a',
          hitIds: new Set(),
        });
      }
    }

    // MEI-LIN: Whirlwind Lotus multi-hit cyclone kick
    if (f.charId === 'meilin') {
      if (f.actionFrame >= startup && f.actionFrame <= startup + 20) {
        f.vx = f.facing * 7.8;
        if (f.actionFrame % 6 === 0) {
          f.hasHitCurrentMove = false; // Allow 3 crisp hits during whirlwind!
          this.spawnBurst(f.x + f.facing * 24, -68, '#34d399', 6, 'petal');
        }
        if (f.actionFrame % 3 === 0) {
          this.pushAfterimage(f, '#10b981', 0.45);
        }
      }
    }

    // VALEN: Crescent Rend wide crimson blade wave
    if (f.charId === 'valen' && f.actionFrame === startup) {
      this.projectiles.push({
        id: this.nextId++,
        ownerSlot: f.slot,
        charId: 'valen',
        kind: 'crescent',
        x: f.x + f.facing * 60,
        y: -76,
        vx: f.facing * 14.5,
        vy: 0,
        radius: 34,
        width: 58,
        height: 88,
        damage: Math.round(104 * def.stats.powerScale),
        chipDamage: 20,
        knockbackX: 10.8,
        knockbackY: -5.5,
        life: 65,
        maxLife: 65,
        color: '#f43f5e',
        secondaryColor: '#ffe4e6',
        hitIds: new Set(),
      });
      this.slashArcs.push({
        x1: f.x + f.facing * 20,
        y1: -125,
        x2: f.x + f.facing * 85,
        y2: -22,
        color: '#fb7185',
        width: 9,
        life: 14,
        maxLife: 14,
      });
    }
  }

  private beginUltimate(f: FighterState, opp: FighterState): void {
    const def = CHARACTERS[f.charId];
    f.meter = 0;
    f.action = 'ultimate_startup';
    f.actionFrame = 0;
    f.invulnFrames = 65;
    f.hasHitCurrentMove = false;
    f.vx = 0;
    f.vy = 0;
    f.facing = opp.x >= f.x ? 1 : -1;
    f.ultTargetX = opp.x;
    f.ultTargetY = opp.y;
    f.ultPhase = 0;
    f.ultHitCount = 0;

    this.ultCutin = {
      active: true,
      ownerSlot: f.slot,
      charId: f.charId,
      ultimateName: def.ultimateName,
      timer: 34,
      maxTimer: 34,
    };

    this.screenFlashAlpha = 0.72;
    this.screenFlashColor = def.palette.energySecondary;
    this.screenShake = 12;
    this.crowdCheerTimer = 90;
    this.triggerStagePulse(f.x, def.palette.glow, 1.0);
    this.spawnBurst(f.x, -72, def.palette.glow, 32, 'star');
    this.spawnRing(f.x, -72, def.palette.glow, 24);
    audio.playUltimateFlash();

    this.spawnCallout(f.x, -155, def.ultimateName, 'ULTIMATE!', def.palette.energySecondary, 1.25);
  }

  /**
   * All 5 custom choreographed ULTIMATE attacks!
   * Guaranteed exciting spectacle, huge hit sparks, camera drama, and massive impact.
   */
  private stepUltimateMove(f: FighterState, opp: FighterState): void {
    f.actionFrame++;
    const def = CHARACTERS[f.charId];
    const power = def.stats.powerScale;

    // 1. RYUJI — SUPERNOVA DRAGON
    if (f.charId === 'ryuji') {
      this.darkOverlayAlpha = 0.45;
      if (f.actionFrame <= 14) {
        // Blazing rush toward opponent
        const dx = opp.x - f.x;
        f.facing = dx >= 0 ? 1 : -1;
        f.vx = f.facing * Math.min(20, Math.max(10, Math.abs(dx) * 0.2));
        f.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, f.x + f.vx));
        this.pushAfterimage(f, '#fb923c', 0.65);
        this.spawnBurst(f.x, -52, '#f97316', 3, 'ember');
        if (Math.abs(opp.x - f.x) < 76 && f.actionFrame >= 5) {
          f.actionFrame = 15;
          f.vx = 0;
        }
      } else if (f.actionFrame <= 46) {
        // Rising Solar Dragon Uppercut + colossal Solar Pillar eruption!
        const local = f.actionFrame - 15;
        f.vy = local < 16 ? -9.5 : 4.5;
        f.y = Math.min(0, f.y + f.vy);
        f.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, f.x + f.facing * 2.5));
        this.pushAfterimage(f, '#facc15', 0.72);
        this.spawnBurst(f.x + f.facing * 26, f.y - 80, '#fb923c', 5, 'ember');

        if (local === 2 || local === 8 || local === 14 || local === 20 || local === 26) {
          const inRange = Math.abs(opp.x - f.x) < 175;
          if (inRange) {
            const isFinal = local === 26;
            this.applyDirectUltimateHit(
              f,
              opp,
              Math.round((isFinal ? 115 : 54) * power),
              isFinal ? 16 : 2.5,
              isFinal ? -13.5 : -6.5,
              isFinal,
              '#fb923c'
            );
            this.spawnRing(opp.x, opp.y - 70, '#fde047', isFinal ? 36 : 18);
          }
          // Spawn giant vertical solar flare beam column on peak
          if (local === 14) {
            this.projectiles.push({
              id: this.nextId++,
              ownerSlot: f.slot,
              charId: 'ryuji',
              kind: 'solar_beam',
              x: f.x + f.facing * 65,
              y: -180,
              vx: f.facing * 3.5,
              vy: 0,
              radius: 72,
              width: 120,
              height: 360,
              damage: Math.round(90 * power),
              chipDamage: 24,
              knockbackX: 15,
              knockbackY: -12,
              knockdown: true,
              life: 24,
              maxLife: 24,
              color: '#f97316',
              secondaryColor: '#fef08a',
              hitIds: new Set(),
              piercing: true,
            });
          }
        }
      } else {
        f.y = Math.min(0, f.y + 10);
        if (f.y >= 0 && f.actionFrame >= 58) {
          f.y = 0;
          f.vy = 0;
          f.vx = 0;
          f.action = 'idle';
          f.actionFrame = 0;
        }
      }
      return;
    }

    // 2. KIRA — THOUSAND VOLT TEMPEST
    if (f.charId === 'kira') {
      this.darkOverlayAlpha = 0.58;
      const strikeFrames = [4, 10, 16, 22, 28, 34];
      const idx = strikeFrames.indexOf(f.actionFrame);
      if (idx !== -1) {
        const oldX = f.x;
        const oldY = f.y - 68;
        const side = idx % 2 === 0 ? 1 : -1;
        f.x = Math.max(STAGE_LEFT + 30, Math.min(STAGE_RIGHT - 30, opp.x + side * (85 - idx * 6)));
        f.y = -20 - (idx % 3) * 35;
        f.facing = opp.x >= f.x ? 1 : -1;
        this.pushAfterimage(f, '#22d3ee', 0.9);
        this.slashArcs.push({
          x1: oldX,
          y1: oldY,
          x2: f.x,
          y2: f.y - 60,
          color: '#22d3ee',
          width: 11,
          life: 22,
          maxLife: 22,
        });
        this.spawnBurst(opp.x, opp.y - 70, '#67e8f9', 14, 'lightning');
        if (Math.abs(opp.x - f.x) < 220) {
          this.applyDirectUltimateHit(
            f,
            opp,
            Math.round(45 * power),
            side * -2,
            -3.5,
            false,
            '#22d3ee'
          );
        }
      } else if (f.actionFrame === 42) {
        // Teleport high above opponent for final sky thunderbolt dive!
        f.x = opp.x;
        f.y = -210;
        this.spawnBurst(f.x, f.y - 40, '#a5f3fc', 24, 'lightning');
      } else if (f.actionFrame > 42 && f.actionFrame <= 52) {
        f.y = Math.min(0, f.y + 32);
        this.pushAfterimage(f, '#38bdf8', 0.8);
        if (f.y === 0 && f.ultHitCount < 10) {
          f.ultHitCount = 10;
          this.screenShake = 18;
          this.screenFlashAlpha = 0.55;
          this.screenFlashColor = '#a5f3fc';
          this.spawnRing(f.x, -20, '#22d3ee', 44);
          this.spawnBurst(f.x, -20, '#67e8f9', 30, 'lightning');
          this.slashArcs.push({
            x1: f.x,
            y1: -440,
            x2: f.x,
            y2: 0,
            color: '#e0f2fe',
            width: 24,
            life: 18,
            maxLife: 18,
          });
          if (Math.abs(opp.x - f.x) < 190) {
            this.applyDirectUltimateHit(
              f,
              opp,
              Math.round(125 * power),
              f.facing * 14,
              -12,
              true,
              '#22d3ee'
            );
          }
        }
      } else if (f.actionFrame >= 64) {
        f.y = 0;
        f.vx = 0;
        f.vy = 0;
        f.action = 'idle';
        f.actionFrame = 0;
      }
      return;
    }

    // 3. TITAN — METEOR COLOSSUS
    if (f.charId === 'titan') {
      this.darkOverlayAlpha = 0.48;
      if (f.actionFrame <= 18) {
        // Golden armored bull-charge across arena
        const dx = opp.x - f.x;
        f.facing = dx >= 0 ? 1 : -1;
        f.vx = f.facing * 16.5;
        f.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, f.x + f.vx));
        this.pushAfterimage(f, '#f59e0b', 0.7);
        this.spawnDustBurst(f.x, 0, 2);
        if (Math.abs(opp.x - f.x) < 86 && f.actionFrame >= 4) {
          // Launching slam!
          this.applyDirectUltimateHit(f, opp, Math.round(95 * power), f.facing * 4, -18.5, false, '#fbbf24');
          this.spawnRing(opp.x, opp.y - 60, '#f59e0b', 28);
          f.actionFrame = 19;
          f.ultTargetX = opp.x;
        }
      } else if (f.actionFrame <= 34) {
        // Titan rockets into the sky!
        f.vy = -22;
        f.y += f.vy;
        f.x += (opp.x - f.x) * 0.14;
        this.pushAfterimage(f, '#facc15', 0.75);
        this.spawnBurst(f.x, f.y - 60, '#f97316', 4, 'ember');
      } else if (f.actionFrame <= 48) {
        // Blazing Meteor Descent!
        f.x += (opp.x - f.x) * 0.18;
        f.vy = 34;
        f.y = Math.min(0, f.y + f.vy);
        this.pushAfterimage(f, '#ef4444', 0.9);
        this.spawnBurst(f.x, f.y - 40, '#f59e0b', 8, 'ember');
        if (f.y === 0 && f.ultHitCount === 0) {
          f.ultHitCount = 1;
          this.screenShake = 26;
          this.screenFlashAlpha = 0.7;
          this.screenFlashColor = '#fde047';
          this.spawnRing(f.x, -12, '#f97316', 58);
          this.spawnRing(f.x, -12, '#fef08a', 34);
          this.spawnBurst(f.x, -10, '#f59e0b', 42, 'shard');
          this.spawnDustBurst(f.x, 0, 24);
          if (Math.abs(opp.x - f.x) < 250) {
            this.applyDirectUltimateHit(
              f,
              opp,
              Math.round(235 * power),
              f.facing * 17,
              -14,
              true,
              '#f59e0b'
            );
          }
        }
      } else if (f.actionFrame >= 66) {
        f.y = 0;
        f.vx = 0;
        f.vy = 0;
        f.action = 'idle';
        f.actionFrame = 0;
      }
      return;
    }

    // 4. MEI-LIN — EMERALD HURRICANE
    if (f.charId === 'meilin') {
      this.darkOverlayAlpha = 0.44;
      if (f.actionFrame <= 12) {
        // Graceful wind surge into opponent
        const dx = opp.x - f.x;
        f.facing = dx >= 0 ? 1 : -1;
        f.vx = f.facing * Math.min(18, Math.max(9, Math.abs(dx) * 0.22));
        f.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, f.x + f.vx));
        this.spawnBurst(f.x, -64, '#34d399', 4, 'petal');
        this.pushAfterimage(f, '#10b981', 0.6);
      } else if (f.actionFrame <= 52) {
        // Towering spinning jade lotus hurricane with 8 rapid aerial kicks!
        const local = f.actionFrame - 12;
        f.x += (opp.x - f.x) * 0.12;
        f.y = -Math.sin((local / 40) * Math.PI) * 140;
        this.pushAfterimage(f, '#34d399', 0.65);
        if (local % 2 === 0) {
          this.spawnBurst(f.x + (Math.random() - 0.5) * 90, f.y - 60, '#6ee7b7', 4, 'petal');
        }
        if (local % 5 === 0 && Math.abs(opp.x - f.x) < 175) {
          const isFinal = local === 40;
          this.applyDirectUltimateHit(
            f,
            opp,
            Math.round((isFinal ? 105 : 36) * power),
            isFinal ? f.facing * 16 : (local % 10 === 0 ? 2 : -2),
            isFinal ? -13 : -5.5,
            isFinal,
            '#10b981'
          );
          this.spawnRing(opp.x, opp.y - 65, isFinal ? '#fbbf24' : '#34d399', isFinal ? 46 : 20);
          if (isFinal) {
            this.screenShake = 18;
            this.screenFlashAlpha = 0.52;
            this.screenFlashColor = '#a7f3d0';
            this.spawnBurst(f.x, f.y - 60, '#fbbf24', 30, 'petal');
          }
        }
      } else {
        f.y = Math.min(0, f.y + 12);
        if (f.y === 0 && f.actionFrame >= 64) {
          f.vx = 0;
          f.vy = 0;
          f.action = 'idle';
          f.actionFrame = 0;
        }
      }
      return;
    }

    // 5. VALEN — ECLIPSE JUDGEMENT
    if (f.charId === 'valen') {
      this.eclipseOverlayAlpha = Math.min(0.82, this.eclipseOverlayAlpha + 0.08);
      this.darkOverlayAlpha = 0.55;

      if (f.actionFrame === 10) {
        // Blinding full-stage Iaido dash through the opponent!
        const startX = f.x;
        const endX = Math.max(STAGE_LEFT + 30, Math.min(STAGE_RIGHT - 30, opp.x + f.facing * 150));
        f.x = endX;
        f.facing = opp.x >= f.x ? 1 : -1;
        this.screenFlashAlpha = 0.68;
        this.screenFlashColor = '#fda4af';
        this.screenShake = 14;
        audio.playSwing('kick', true);

        // Full-stage horizontal slash rift
        this.slashArcs.push({
          x1: startX,
          y1: -76,
          x2: endX,
          y2: -76,
          color: '#f43f5e',
          width: 14,
          life: 32,
          maxLife: 32,
        });

        // Carve 6 intersecting dimensional crimson rifts around opponent!
        const cx = opp.x;
        const cy = opp.y - 74;
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI + (Math.random() - 0.5) * 0.3;
          const len = 135;
          this.slashArcs.push({
            x1: cx - Math.cos(ang) * len,
            y1: cy - Math.sin(ang) * len,
            x2: cx + Math.cos(ang) * len,
            y2: cy + Math.sin(ang) * len,
            color: i % 2 === 0 ? '#fb7185' : '#fff1f2',
            width: 8,
            life: 34,
            maxLife: 34,
          });
        }
        // Freeze opponent dramatically inside the dimensional crimson rifts before shattering!
        if (Math.abs(opp.x - startX) < 620) {
          this.applyDirectUltimateHit(f, opp, Math.round(65 * power), 0, 0, false, '#f43f5e');
          opp.hitstunFrames = Math.max(opp.hitstunFrames, 34);
          opp.vx = 0;
          opp.vy = 0;
        }
      } else if (f.actionFrame === 26 || f.actionFrame === 32 || f.actionFrame === 38) {
        // Delayed dimensional rift detonations!
        const isFinal = f.actionFrame === 38;
        this.applyDirectUltimateHit(
          f,
          opp,
          Math.round((isFinal ? 135 : 70) * power),
          isFinal ? -f.facing * 15 : 0,
          isFinal ? -13.5 : -2,
          isFinal,
          '#f43f5e'
        );
        this.spawnBurst(opp.x, opp.y - 74, '#fb7185', isFinal ? 36 : 16, 'slash');
        this.spawnRing(opp.x, opp.y - 74, '#f43f5e', isFinal ? 54 : 26);
        if (isFinal) {
          this.screenShake = 22;
          this.screenFlashAlpha = 0.65;
          this.screenFlashColor = '#fb7185';
        }
      } else if (f.actionFrame >= 56) {
        f.vx = 0;
        f.vy = 0;
        f.action = 'idle';
        f.actionFrame = 0;
      }
    }
  }

  private applyDirectUltimateHit(
    attacker: FighterState,
    defender: FighterState,
    rawDamage: number,
    kbX: number,
    kbY: number,
    knockdown: boolean,
    color: string
  ): void {
    if (defender.invulnFrames > 0) return;

    // Blocking reduces ultimate damage by 60% instead of full negation
    const isBlocking = this.isDefenderBlocking(defender, attacker, false);
    const dmg = isBlocking ? Math.max(12, Math.round(rawDamage * 0.32)) : rawDamage;

    defender.hp = Math.max(0, defender.hp - dmg);
    defender.flashFrames = 6;
    defender.meter = Math.min(100, defender.meter + 5);

    if (isBlocking) {
      defender.action = 'block';
      defender.actionFrame = 0;
      defender.hitstunFrames = 14;
      defender.vx = Math.sign(kbX || attacker.facing) * 6;
      audio.playBlock();
      this.spawnBurst(defender.x, defender.y - 72, '#38bdf8', 12, 'spark');
      this.hitstopFrames = 3;
    } else {
      defender.action = knockdown ? 'knockdown' : 'hitstun';
      defender.actionFrame = 0;
      defender.hitstunFrames = 26;
      const weight = CHARACTERS[defender.charId].stats.weight;
      defender.vx = kbX / weight;
      defender.vy = kbY / weight;
      if (kbY < 0 && defender.y === 0) defender.y = -2;

      this.registerComboHit(attacker, dmg, true, knockdown);
      this.hitstopFrames = knockdown ? 10 : 4;
      this.screenShake = Math.max(this.screenShake, knockdown ? 18 : 8);
      audio.playHit('ultimate', 'kick');
      this.spawnBurst(defender.x, defender.y - 72, color, knockdown ? 26 : 14, 'spark');
    }

    if (defender.hp <= 0 && attacker.slot === 0) {
      this.roundScoreData.ultimateFinishBonus = 1500;
    }
  }

  private checkMeleeHit(attacker: FighterState, defender: FighterState): void {
    if (attacker.hasHitCurrentMove || defender.invulnFrames > 0) return;
    if (defender.action === 'knockdown' || defender.action === 'defeat') return;

    const move = getMoveData(attacker.charId, attacker.action);
    if (!move) return;
    // Projectile-only specials don't also deal phantom melee hits
    if (attacker.action === 'special' && (attacker.charId === 'ryuji' || attacker.charId === 'titan' || attacker.charId === 'valen')) {
      return;
    }

    if (attacker.actionFrame < move.startup || attacker.actionFrame >= move.startup + move.active) {
      return;
    }

    // Compute hitbox rectangle in world coords
    const hitCenterX = attacker.x + attacker.facing * move.offsetX;
    const hitCenterY = attacker.y + move.offsetY;
    const hitLeft = hitCenterX - move.rangeX / 2;
    const hitRight = hitCenterX + move.rangeX / 2;
    const hitTop = hitCenterY - move.rangeY / 2;
    const hitBottom = hitCenterY + move.rangeY / 2;

    // Defender hurtbox
    const defDims = CHARACTERS[defender.charId].dims;
    const hurtH = defender.action === 'crouch' ? defDims.height * 0.62 : defDims.height;
    const hurtLeft = defender.x - defDims.width * 0.56;
    const hurtRight = defender.x + defDims.width * 0.56;
    const hurtTop = defender.y - hurtH;
    const hurtBottom = defender.y;

    const overlaps =
      hitLeft < hurtRight &&
      hitRight > hurtLeft &&
      hitTop < hurtBottom &&
      hitBottom > hurtTop;

    if (!overlaps) return;

    attacker.hasHitCurrentMove = true;
    const impactX = (hitCenterX + defender.x) * 0.5;
    const impactY = Math.max(hurtTop + 18, Math.min(hurtBottom - 16, hitCenterY));

    const blocked = this.isDefenderBlocking(defender, attacker, !!move.low);

    // Check Titan Heavy Armor!
    const defMove = getMoveData(defender.charId, defender.action);
    const armored = !blocked && !!defMove?.armor && move.id !== 'heavy' && move.id !== 'special';

    if (blocked) {
      defender.hp = Math.max(1, defender.hp - move.chipDamage);
      defender.action = 'block';
      defender.actionFrame = 0;
      defender.hitstunFrames = move.blockstun;
      defender.vx = attacker.facing * move.knockbackX * 0.65;
      attacker.vx = -attacker.facing * 2.5;

      this.addMeter(attacker, move.meterGain * 0.5);
      this.addMeter(defender, 8);
      this.hitstopFrames = Math.max(3, Math.floor(move.hitstop * 0.7));
      this.screenShake = Math.max(this.screenShake, 3.5);
      audio.playBlock();
      this.spawnRing(impactX, impactY, '#38bdf8', 16);
      this.spawnBurst(impactX, impactY, '#7dd3fc', 10, 'spark');
      this.spawnCallout(defender.x, defender.y - 135, 'GUARD', undefined, '#38bdf8', 0.85);
      return;
    }

    // Clean hit! Check Counter Hit bonus
    const isCounter = defMove !== null && defender.actionFrame < defMove.startup;
    const comboScaling = Math.max(0.55, 1 - attacker.comboCount * 0.08);
    const dmg = Math.round(move.damage * (isCounter ? 1.2 : 1) * comboScaling);

    defender.hp = Math.max(0, defender.hp - dmg);
    defender.flashFrames = 6;

    if (!armored) {
      const weight = CHARACTERS[defender.charId].stats.weight;
      defender.action = move.knockdown ? 'knockdown' : 'hitstun';
      defender.actionFrame = 0;
      defender.hitstunFrames = move.hitstun + (isCounter ? 4 : 0);
      defender.vx = (attacker.facing * move.knockbackX) / weight;
      defender.vy = move.knockbackY / weight;
      if (move.knockbackY < 0 && defender.y === 0) defender.y = -2;
    } else {
      this.spawnCallout(defender.x, defender.y - 145, 'ARMOR!', undefined, '#facc15', 0.9);
    }

    this.addMeter(attacker, move.meterGain);
    this.addMeter(defender, Math.round(move.meterGain * 0.75));
    this.registerComboHit(attacker, dmg, false, !!move.knockdown);

    const isHeavy = move.id === 'heavy' || move.id === 'light_3' || move.id === 'special';
    const strikeKind = this.isKickMove(attacker.charId, attacker.action) ? 'kick' : 'punch';
    this.hitstopFrames = move.hitstop + (isCounter ? 2 : 0);
    this.screenShake = Math.max(this.screenShake, isHeavy ? 10 : 5);
    audio.playHit(isHeavy ? 'heavy' : 'light', strikeKind);

    const atkPalette = CHARACTERS[attacker.charId].palette;
    this.triggerStagePulse(impactX, atkPalette.glow, isHeavy ? 0.95 : 0.45);
    this.spawnBurst(impactX, impactY, isHeavy ? atkPalette.glow : '#fde047', isHeavy ? 18 : 10, 'spark');
    this.spawnRing(impactX, impactY, isHeavy ? atkPalette.energySecondary : '#ffffff', isHeavy ? 24 : 14);

    if (isCounter) {
      this.spawnCallout(impactX, impactY - 36, 'COUNTER!', undefined, '#facc15', 1.0);
    }
  }

  private updateProjectiles(): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life--;

      // Trail particles
      if (p.life % 2 === 0) {
        this.particles.push({
          x: p.x + (Math.random() - 0.5) * 18,
          y: p.y + (Math.random() - 0.5) * 18,
          vx: -p.vx * 0.15,
          vy: (Math.random() - 0.5) * 1.5,
          size: 5 + Math.random() * 5,
          color: p.secondaryColor,
          alpha: 0.85,
          life: 14,
          maxLife: 14,
          gravity: -0.05,
          kind: 'ember',
          angle: Math.random() * Math.PI * 2,
          spin: 0.15,
        });
      }

      // Check collision with enemy fighter
      const target = this.fighters[p.ownerSlot === 0 ? 1 : 0];
      const owner = this.fighters[p.ownerSlot];
      const dims = CHARACTERS[target.charId].dims;
      const tTop = target.y - dims.height;
      const tBot = target.y;
      const tLeft = target.x - dims.width * 0.52;
      const tRight = target.x + dims.width * 0.52;

      const pLeft = p.x - p.width * 0.5;
      const pRight = p.x + p.width * 0.5;
      const pTop = p.y - p.height * 0.5;
      const pBot = p.y + p.height * 0.5;

      const hit =
        !p.hitIds.has(target.slot) &&
        target.invulnFrames <= 0 &&
        target.action !== 'knockdown' &&
        pLeft < tRight &&
        pRight > tLeft &&
        pTop < tBot &&
        pBot > tTop;

      if (hit) {
        p.hitIds.add(target.slot);
        const blocked = this.isDefenderBlocking(target, owner, p.kind === 'seismic');
        const dir = Math.sign(p.vx || owner.facing) || 1;

        if (blocked) {
          target.hp = Math.max(1, target.hp - p.chipDamage);
          target.action = 'block';
          target.actionFrame = 0;
          target.hitstunFrames = 14;
          target.vx = dir * 6;
          this.addMeter(target, 9);
          audio.playBlock();
          this.spawnRing(p.x, p.y, '#38bdf8', 20);
          this.spawnBurst(p.x, p.y, '#7dd3fc', 12, 'spark');
        } else {
          target.hp = Math.max(0, target.hp - p.damage);
          target.flashFrames = 6;
          const weight = CHARACTERS[target.charId].stats.weight;
          target.action = p.knockdown ? 'knockdown' : 'hitstun';
          target.actionFrame = 0;
          target.hitstunFrames = 22;
          target.vx = (dir * p.knockbackX) / weight;
          target.vy = p.knockbackY / weight;
          if (p.knockbackY < 0 && target.y === 0) target.y = -2;

          this.addMeter(owner, 12);
          this.addMeter(target, 10);
          this.registerComboHit(owner, p.damage, p.kind === 'solar_beam', !!p.knockdown);
          this.hitstopFrames = 5;
          this.screenShake = Math.max(this.screenShake, 9);
          audio.playHit('heavy');
          this.spawnBurst(p.x, p.y, p.color, 18, 'spark');
          this.spawnRing(p.x, p.y, p.secondaryColor, 26);
        }

        if (!p.piercing) {
          this.projectiles.splice(i, 1);
          continue;
        }
      }

      // Projectile vs Projectile clash!
      let clashed = false;
      for (let j = i - 1; j >= 0; j--) {
        const other = this.projectiles[j];
        if (other.ownerSlot === p.ownerSlot || p.piercing || other.piercing) continue;
        if (Math.hypot(other.x - p.x, other.y - p.y) < p.radius + other.radius) {
          this.spawnBurst((p.x + other.x) / 2, (p.y + other.y) / 2, '#fef08a', 20, 'star');
          this.spawnRing((p.x + other.x) / 2, (p.y + other.y) / 2, '#ffffff', 28);
          this.screenShake = Math.max(this.screenShake, 7);
          audio.playBlock();
          this.projectiles.splice(i, 1);
          this.projectiles.splice(j, 1);
          i--;
          clashed = true;
          break;
        }
      }
      if (clashed) continue;

      if (p.life <= 0 || p.x < STAGE_LEFT - 140 || p.x > STAGE_RIGHT + 140) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  private registerComboHit(
    attacker: FighterState,
    dmg: number,
    isUltimate: boolean,
    bigFinisher: boolean
  ): void {
    attacker.comboCount++;
    attacker.comboDamage += dmg;
    attacker.comboTimer = 85;
    if (attacker.comboCount > attacker.maxComboMatch) {
      attacker.maxComboMatch = attacker.comboCount;
    }

    if (attacker.comboCount >= 3 || bigFinisher) {
      this.crowdCheerTimer = Math.max(this.crowdCheerTimer, 45);
    }

    // Score points for Player 1
    if (attacker.slot === 0) {
      if (attacker.comboCount > this.maxComboRun) {
        this.maxComboRun = attacker.comboCount;
      }

      if (!this.firstStrikeAwarded) {
        this.firstStrikeAwarded = true;
        this.roundScoreData.firstStrikeBonus += 500;
        this.score += 500;
        this.spawnCallout(attacker.x, attacker.y - 160, 'FIRST STRIKE!', '+500', '#facc15', 1.0);
      }

      const mult = attacker.comboCount >= 6 ? 3 : attacker.comboCount >= 3 ? 2 : attacker.comboCount >= 2 ? 1.5 : 1;
      const basePts = Math.round(dmg * (isUltimate ? 2.6 : 1.8));
      const comboExtra = Math.round(basePts * (mult - 1));
      this.roundScoreData.combatPoints += basePts;
      this.roundScoreData.comboBonus += comboExtra;
      this.score += basePts + comboExtra;
    }
  }

  private isDefenderBlocking(defender: FighterState, attacker: FighterState, isLow: boolean): boolean {
    if (defender.y < 0) return false;
    const canGuardState =
      defender.action === 'idle' ||
      defender.action === 'walk_back' ||
      defender.action === 'crouch' ||
      defender.action === 'block';
    if (!canGuardState) return false;

    const holdingBack =
      (defender.facing === 1 && defender.prevInput.left) ||
      (defender.facing === -1 && defender.prevInput.right);
    const holdingGuard = defender.prevInput.block || holdingBack;

    if (!holdingGuard) return false;
    // Low sweep beats standing hold-back unless holding dedicated block or crouching!
    if (isLow && !defender.prevInput.down && !defender.prevInput.block) return false;
    // Must be facing attacker
    const attackerIsInFront = Math.sign(attacker.x - defender.x) === defender.facing || attacker.x === defender.x;
    return attackerIsInFront;
  }

  private addMeter(f: FighterState, amount: number): void {
    const wasFull = f.meter >= 100;
    f.meter = Math.min(100, f.meter + amount);
    if (!wasFull && f.meter >= 100) {
      audio.playUltimateReady();
      this.spawnRing(f.x, f.y - 68, CHARACTERS[f.charId].palette.energySecondary, 28);
      this.spawnCallout(f.x, f.y - 148, 'ULTIMATE READY!', 'PRESS ULT', '#fde047', 1.05);
    }
  }

  private resolvePushboxes(): void {
    const a = this.fighters[0];
    const b = this.fighters[1];
    // Allow cross-ups when one fighter jumps high over the other
    if (Math.abs(a.y - b.y) > 76) return;
    if (a.action === 'ultimate_active' || b.action === 'ultimate_active') return;

    const minDist = (CHARACTERS[a.charId].dims.width + CHARACTERS[b.charId].dims.width) * 0.48;
    const dx = b.x - a.x;
    const dist = Math.abs(dx);
    if (dist < minDist) {
      const push = (minDist - dist) * 0.52;
      const dir = dx >= 0 ? 1 : -1;
      a.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, a.x - dir * push));
      b.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, b.x + dir * push));
    }
  }

  private updateFacing(): void {
    const a = this.fighters[0];
    const b = this.fighters[1];
    const neutral = (act: FighterAction) =>
      act === 'idle' || act === 'walk_fwd' || act === 'walk_back' || act === 'crouch' || act === 'block';

    if (neutral(a.action) && Math.abs(b.x - a.x) > 4) {
      a.facing = b.x >= a.x ? 1 : -1;
    }
    if (neutral(b.action) && Math.abs(a.x - b.x) > 4) {
      b.facing = a.x >= b.x ? 1 : -1;
    }
  }

  private triggerKO(): void {
    this.phase = 'ko_slowmo';
    this.phaseTimer = 46;
    this.slowmoFrames = 44;
    this.hitstopFrames = 10;
    this.screenShake = 20;
    this.triggerStagePulse(STAGE_CENTER, '#f59e0b', 1.0);
    this.screenFlashAlpha = 0.78;
    this.screenFlashColor = '#ffffff';
    this.crowdCheerTimer = 140;
    this.announcement = 'K.O.!';
    this.announcementSub = '';
    audio.playKO();

    for (const f of this.fighters) {
      if (f.hp <= 0) {
        f.action = 'knockdown';
        f.actionFrame = 0;
        f.vx = -f.facing * 10;
        f.vy = -10.5;
        f.y = Math.min(f.y, -4);
        this.spawnBurst(f.x, f.y - 68, '#fde047', 36, 'star');
        this.spawnRing(f.x, f.y - 68, '#f97316', 54);
      }
    }
  }

  private handleTimeOver(): void {
    this.phase = 'round_end';
    this.phaseTimer = 95;
    this.announcement = 'TIME OVER';
    this.finishRound(true);
  }

  private finishRound(isTimeOver = false): void {
    const p1Pct = this.fighters[0].hp / this.fighters[0].maxHp;
    const p2Pct = this.fighters[1].hp / this.fighters[1].maxHp;

    let roundWinner: 0 | 1 | -1 = -1;
    if (p1Pct > p2Pct) roundWinner = 0;
    else if (p2Pct > p1Pct) roundWinner = 1;

    if (roundWinner === 0) {
      this.roundsWon[0]++;
      this.fighters[0].action = 'victory';
      this.fighters[0].actionFrame = 0;
      this.fighters[1].action = 'defeat';

      const perfect = this.fighters[0].hp === this.fighters[0].maxHp;
      const timeSec = Math.ceil(this.roundClockFrames / 60);
      const hpTimeBonus = Math.round(p1Pct * 2000 + timeSec * 15);
      this.roundScoreData.healthTimeBonus = hpTimeBonus;
      if (perfect) this.roundScoreData.perfectBonus = 3000;

      const addedBonus = hpTimeBonus + this.roundScoreData.perfectBonus + this.roundScoreData.ultimateFinishBonus;
      this.score += addedBonus;
      this.roundScoreData.total = this.score;
      this.lastScoreBreakdown = { ...this.roundScoreData };

      this.announcement = perfect ? 'PERFECT!' : `${CHARACTERS[this.fighters[0].charId].name} WINS!`;
      this.announcementSub = this.roundScoreData.ultimateFinishBonus > 0 ? 'ULTIMATE FINISH +1500' : `+${addedBonus} ROUND BONUS`;
      audio.playVictoryFanfare();
    } else if (roundWinner === 1) {
      this.roundsWon[1]++;
      this.fighters[1].action = 'victory';
      this.fighters[1].actionFrame = 0;
      this.fighters[0].action = 'defeat';
      this.lastScoreBreakdown = { ...this.roundScoreData, total: this.score };
      this.announcement = `${CHARACTERS[this.fighters[1].charId].name} WINS`;
      this.announcementSub = isTimeOver ? 'DECISION BY HEALTH' : '';
    } else {
      this.announcement = 'DOUBLE K.O.!';
      this.announcementSub = 'DRAW ROUND';
    }

    this.phase = 'round_end';
    this.phaseTimer = 105;
  }

  private pushBuffer(f: FighterState, action: 'light' | 'heavy' | 'special' | 'ultimate' | 'dash' | 'jump'): void {
    f.buffer.push({ action, timer: 9 });
  }

  private consumeBuffer(f: FighterState, action: 'light' | 'heavy' | 'special' | 'ultimate' | 'dash' | 'jump'): boolean {
    const idx = f.buffer.findIndex((b) => b.action === action);
    if (idx !== -1) {
      f.buffer.splice(idx, 1);
      return true;
    }
    return false;
  }

  private pushAfterimage(f: FighterState, tint: string, alpha: number): void {
    f.afterimages.push({
      x: f.x,
      y: f.y,
      facing: f.facing,
      action: f.action,
      actionFrame: f.actionFrame,
      alpha,
      tint,
    });
    if (f.afterimages.length > 8) f.afterimages.shift();
  }

  public spawnBurst(
    x: number,
    y: number,
    color: string,
    count: number,
    kind: Particle['kind']
  ): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = kind === 'dust' ? 1.5 + Math.random() * 3.5 : 3.5 + Math.random() * 10;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (kind === 'dust' ? 1.5 : 1),
        size: kind === 'star' ? 9 + Math.random() * 7 : 4 + Math.random() * 6,
        color,
        alpha: 1,
        life: 16 + Math.floor(Math.random() * 16),
        maxLife: 32,
        gravity: kind === 'ember' || kind === 'petal' ? 0.06 : kind === 'dust' ? -0.04 : 0.25,
        kind,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.32,
      });
    }
  }

  public spawnDustBurst(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 28,
        y: y - Math.random() * 8,
        vx: (Math.random() - 0.5) * 5.2,
        vy: -0.8 - Math.random() * 2.5,
        size: 7 + Math.random() * 9,
        color: '#f5d0a9',
        alpha: 0.72,
        life: 18 + Math.floor(Math.random() * 12),
        maxLife: 30,
        gravity: -0.02,
        kind: 'dust',
        angle: 0,
        spin: 0,
      });
    }
  }

  public spawnRing(x: number, y: number, color: string, endSize: number): void {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      size: 6,
      endSize: endSize * 2.5,
      color,
      alpha: 0.95,
      life: 16,
      maxLife: 16,
      gravity: 0,
      kind: 'ring',
      angle: 0,
      spin: 0,
    });
  }

  public spawnCallout(
    x: number,
    y: number,
    text: string,
    subtext: string | undefined,
    color: string,
    scale = 1
  ): void {
    this.callouts.push({
      id: this.nextId++,
      text,
      subtext,
      x,
      y,
      vy: -1.1,
      color,
      scale,
      life: 44,
      maxLife: 44,
    });
  }

  private updateParticles(): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life--;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.kind === 'ring' && p.endSize) {
        const t = 1 - p.life / p.maxLife;
        p.size = 6 + (p.endSize - 6) * (1 - Math.pow(1 - t, 3));
        p.alpha = 1 - t;
      } else {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.gravity;
        p.vx *= 0.96;
        p.angle += p.spin;
        p.alpha = p.life / p.maxLife;
      }
    }
    if (this.particles.length > 260) {
      this.particles.splice(0, this.particles.length - 260);
    }
  }

  private updateSlashArcs(): void {
    for (let i = this.slashArcs.length - 1; i >= 0; i--) {
      this.slashArcs[i].life--;
      if (this.slashArcs[i].life <= 0) {
        this.slashArcs.splice(i, 1);
      }
    }
  }

  private updateCallouts(): void {
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.y += c.vy;
      c.vy *= 0.95;
      c.life--;
      if (c.life <= 0) this.callouts.splice(i, 1);
    }
  }

  private triggerStagePulse(x: number, color: string, strength: number): void {
    this.stagePulseX = x;
    this.stagePulseColor = color;
    this.stagePulse = Math.max(this.stagePulse, Math.min(1, strength));
  }

  private updateCamera(): void {
    const midX = (this.fighters[0].x + this.fighters[1].x) * 0.5;
    const dist = Math.abs(this.fighters[0].x - this.fighters[1].x);

    const targetZoom =
      this.phase === 'ko_slowmo'
        ? 1.2
        : this.ultCutin?.active
          ? 1.16
          : Math.max(0.96, Math.min(1.08, 1.11 - dist * 0.00025));

    const minCamMargin = Math.max(320 / targetZoom, 640 / targetZoom - 95);
    const targetX = Math.max(minCamMargin, Math.min(1280 - minCamMargin, midX));

    this.camX += (targetX - this.camX) * 0.14;
    this.camZoom += (targetZoom - this.camZoom) * 0.11;
  }

  public getHudSnapshot(): MatchHudSnapshot {
    const f0 = this.fighters[0];
    const f1 = this.fighters[1];
    return {
      p1: {
        charId: f0.charId,
        hp: f0.hp,
        displayHp: f0.displayHp,
        maxHp: f0.maxHp,
        meter: f0.meter,
        comboCount: f0.comboCount,
        comboDamage: f0.comboDamage,
        roundsWon: this.roundsWon[0],
        action: f0.action,
      },
      p2: {
        charId: f1.charId,
        hp: f1.hp,
        displayHp: f1.displayHp,
        maxHp: f1.maxHp,
        meter: f1.meter,
        comboCount: f1.comboCount,
        comboDamage: f1.comboDamage,
        roundsWon: this.roundsWon[1],
        action: f1.action,
      },
      timerSeconds: Math.ceil(this.roundClockFrames / 60),
      roundNumber: this.roundNumber,
      phase: this.phase,
      announcement: this.announcement,
      announcementSub: this.announcementSub,
      score: this.score,
      arcadeStage: this.arcadeStage,
      arcadeTotalStages: this.arcadeTotalStages,
      winnerSlot: this.winnerSlot,
      lastScoreBreakdown: this.lastScoreBreakdown,
      maxComboRun: this.maxComboRun,
      ultCutin: this.ultCutin ? { ...this.ultCutin } : null,
    };
  }
}
