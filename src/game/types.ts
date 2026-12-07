export type CharacterId = 'ryuji' | 'kira' | 'titan' | 'meilin' | 'valen';

export type ArenaStageId = 'shrine' | 'altar' | 'temple' | 'dojo';
export type GameMode = 'arcade' | 'quick' | 'versus';
export type Difficulty = 'rookie' | 'fighter' | 'master';

export type FighterAction =
  | 'idle'
  | 'walk_fwd'
  | 'walk_back'
  | 'crouch'
  | 'jump'
  | 'dash'
  | 'block'
  | 'light_1'
  | 'light_2'
  | 'light_3'
  | 'heavy'
  | 'crouch_kick'
  | 'air_kick'
  | 'special'
  | 'ultimate_startup'
  | 'ultimate_active'
  | 'hitstun'
  | 'knockdown'
  | 'wakeup'
  | 'victory'
  | 'defeat';

export interface CharacterPalette {
  primary: string;       // Main outfit color
  secondary: string;     // Trim / accent outfit color
  accent: string;        // Headband / scarf / glowing energy color
  skin: string;
  hair: string;
  glow: string;          // Energy / ultimate aura color
  energySecondary: string;
  uiGradient: [string, string];
}

export interface CharacterDimensions {
  height: number;
  width: number;
  torsoScale: number;
  shoulderWidth: number;
  limbThickness: number;
  headRadius: number;
}

export interface CharacterStats {
  maxHp: number;
  walkSpeed: number;
  jumpForce: number;
  dashSpeed: number;
  weight: number;        // Knockback resistance multiplier
  powerScale: number;    // Damage multiplier
  speedRating: number;   // 1..10 UI display
  powerRating: number;   // 1..10 UI display
  rangeRating: number;   // 1..10 UI display
}

export interface CharacterDef {
  id: CharacterId;
  name: string;
  title: string;
  archetype: string;
  quote: string;
  specialName: string;
  specialDesc: string;
  ultimateName: string;
  ultimateDesc: string;
  palette: CharacterPalette;
  dims: CharacterDimensions;
  stats: CharacterStats;
  weapon?: 'gauntlets' | 'daggers' | 'katana' | 'ribbons' | 'fists';
}

export interface MoveData {
  id: FighterAction;
  startup: number;       // frames before hitbox activates
  active: number;        // frames hitbox stays live
  recovery: number;      // frames after hitbox ends
  damage: number;
  chipDamage: number;
  hitstun: number;
  blockstun: number;
  hitstop: number;
  knockbackX: number;
  knockbackY: number;
  knockdown?: boolean;
  low?: boolean;         // Sweeps standing opponents
  rangeX: number;
  rangeY: number;
  offsetX: number;
  offsetY: number;
  meterGain: number;
  lungeX?: number;       // Forward momentum on startup/active
  invulnFrames?: number;
  armor?: boolean;       // Heavy armor absorbs light hits
}

export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  block: boolean;
  light: boolean;
  heavy: boolean;
  special: boolean;
  ultimate: boolean;
  dash: boolean;
}

export interface BufferedPress {
  action: 'light' | 'heavy' | 'special' | 'ultimate' | 'dash' | 'jump';
  timer: number; // frames left
}

export interface Afterimage {
  x: number;
  y: number;
  facing: 1 | -1;
  action: FighterAction;
  actionFrame: number;
  alpha: number;
  tint: string;
}

export interface FighterState {
  slot: 0 | 1; // 0 = P1, 1 = P2/CPU
  charId: CharacterId;
  x: number;
  y: number; // 0 = ground, negative = up in air
  vx: number;
  vy: number;
  facing: 1 | -1;
  hp: number;
  displayHp: number; // delayed white/red trail hp
  maxHp: number;
  meter: number; // 0..100
  action: FighterAction;
  actionFrame: number;
  hitstunFrames: number;
  invulnFrames: number;
  specialCooldown: number;
  hasHitCurrentMove: boolean;
  multiHitTick: number;
  comboCount: number;
  comboTimer: number;
  comboDamage: number;
  maxComboMatch: number;
  flashFrames: number; // white hit flash
  shakeOffset: number;
  scarfWave: number;
  buffer: BufferedPress[];
  prevInput: InputState;
  lastTapDir: -1 | 0 | 1;
  lastTapTimer: number;
  airJumpsLeft: number;
  afterimages: Afterimage[];
  // Ultimate choreography trackers
  ultPhase: number;
  ultTargetX: number;
  ultTargetY: number;
  ultHitCount: number;
}

export interface Projectile {
  id: number;
  ownerSlot: 0 | 1;
  charId: CharacterId;
  kind: 'hadou' | 'seismic' | 'crescent' | 'solar_beam' | 'lotus_wave' | 'thunder_bolt';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  width: number;
  height: number;
  damage: number;
  chipDamage: number;
  knockbackX: number;
  knockbackY: number;
  knockdown?: boolean;
  life: number;
  maxLife: number;
  color: string;
  secondaryColor: string;
  hitIds: Set<number>;
  piercing?: boolean;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  endSize?: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  kind: 'spark' | 'dust' | 'ring' | 'slash' | 'petal' | 'lightning' | 'ember' | 'shard' | 'star';
  angle: number;
  spin: number;
}

export interface FloatingCallout {
  id: number;
  text: string;
  subtext?: string;
  x: number;
  y: number;
  vy: number;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

export interface SlashArc {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  width: number;
  life: number;
  maxLife: number;
}

export interface UltimateCutin {
  active: boolean;
  ownerSlot: 0 | 1;
  charId: CharacterId;
  ultimateName: string;
  timer: number;
  maxTimer: number;
}

export type RoundPhase =
  | 'intro'      // "ROUND 1" -> "FIGHT!"
  | 'fighting'   // Active combat
  | 'ko_slowmo'  // Dramatic slow-mo K.O.
  | 'round_end'  // Winner pose & round tally
  | 'match_over'; // Final victory / defeat modal

export interface ScoreBreakdown {
  combatPoints: number;
  comboBonus: number;
  firstStrikeBonus: number;
  ultimateFinishBonus: number;
  perfectBonus: number;
  healthTimeBonus: number;
  total: number;
}

export interface HighScoreEntry {
  id: string;
  name: string;
  score: number;
  charId: CharacterId;
  mode: GameMode;
  stageReached: number;
  maxCombo: number;
  date: string;
}

export interface MatchHudSnapshot {
  p1: {
    charId: CharacterId;
    hp: number;
    displayHp: number;
    maxHp: number;
    meter: number;
    comboCount: number;
    comboDamage: number;
    roundsWon: number;
    action: FighterAction;
  };
  p2: {
    charId: CharacterId;
    hp: number;
    displayHp: number;
    maxHp: number;
    meter: number;
    comboCount: number;
    comboDamage: number;
    roundsWon: number;
    action: FighterAction;
  };
  timerSeconds: number;
  roundNumber: number;
  phase: RoundPhase;
  announcement: string;
  announcementSub: string;
  score: number;
  arcadeStage: number;
  arcadeTotalStages: number;
  winnerSlot: 0 | 1 | -1; // -1 = draw
  lastScoreBreakdown: ScoreBreakdown;
  maxComboRun: number;
  ultCutin: UltimateCutin | null;
}
