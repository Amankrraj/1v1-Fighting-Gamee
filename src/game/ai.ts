import { Difficulty, FighterState, InputState, Projectile } from './types';

export function emptyInput(): InputState {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    block: false,
    light: false,
    heavy: false,
    special: false,
    ultimate: false,
    dash: false,
  };
}

export class FighterAI {
  private decisionCooldown = 0;
  private currentPlan: 'approach' | 'retreat' | 'pressure' | 'guard' | 'wait' = 'approach';
  private planTimer = 0;
  private blockTimer = 0;
  private comboStep = 0;
  private comboDelay = 0;

  public reset(): void {
    this.decisionCooldown = 10;
    this.currentPlan = 'approach';
    this.planTimer = 25;
    this.blockTimer = 0;
    this.comboStep = 0;
    this.comboDelay = 0;
  }

  public computeInput(
    me: FighterState,
    opp: FighterState,
    projectiles: Projectile[],
    difficulty: Difficulty
  ): InputState {
    const input = emptyInput();

    // Tuned difficulty curve: Rookie is welcoming, Fighter is classic arcade, Master is intense!
    const reactionRate = difficulty === 'rookie' ? 0.28 : difficulty === 'fighter' ? 0.56 : 0.82;
    const aggression = difficulty === 'rookie' ? 0.34 : difficulty === 'fighter' ? 0.62 : 0.86;
    const blockChance = difficulty === 'rookie' ? 0.22 : difficulty === 'fighter' ? 0.48 : 0.72;
    const ultUseRate = difficulty === 'rookie' ? 0.25 : difficulty === 'fighter' ? 0.55 : 0.85;

    const dx = opp.x - me.x;
    const dist = Math.abs(dx);
    const dirToOpp: 1 | -1 = dx >= 0 ? 1 : -1;

    const moveToward = () => {
      if (dirToOpp === 1) input.right = true;
      else input.left = true;
    };
    const moveAway = () => {
      if (dirToOpp === 1) input.left = true;
      else input.right = true;
    };

    // Continue active guard timer
    if (this.blockTimer > 0) {
      this.blockTimer--;
      input.block = true;
      moveAway();
      return input;
    }

    // Check incoming enemy projectiles — jump over or block
    const incomingProj = projectiles.find(
      (p) =>
        p.ownerSlot !== me.slot &&
        Math.abs(p.x - me.x) < 210 &&
        Math.sign(p.vx) === Math.sign(me.x - p.x)
    );

    if (incomingProj && me.y === 0) {
      if (Math.random() < reactionRate * 0.16) {
        input.up = true;
        moveToward();
        return input;
      } else if (Math.random() < blockChance * 0.2) {
        this.blockTimer = 16;
        input.block = true;
        return input;
      }
    }

    // Reactive defense when opponent attacks up close
    const oppAttacking =
      opp.action === 'light_1' ||
      opp.action === 'light_2' ||
      opp.action === 'light_3' ||
      opp.action === 'heavy' ||
      opp.action === 'crouch_kick' ||
      opp.action === 'air_kick' ||
      opp.action === 'special';

    if (oppAttacking && dist < 135 && me.y === 0 && this.decisionCooldown <= 0) {
      if (Math.random() < blockChance) {
        this.blockTimer = 14 + Math.floor(Math.random() * 12);
        this.decisionCooldown = 14;
        input.block = true;
        return input;
      }
    }

    // Active combo continuation
    if (this.comboStep > 0) {
      this.comboDelay--;
      if (this.comboDelay <= 0) {
        if (this.comboStep === 1) {
          input.light = true;
          this.comboStep = Math.random() < aggression ? 2 : 0;
          this.comboDelay = 9;
          return input;
        } else if (this.comboStep === 2) {
          if (Math.random() < 0.55) {
            input.heavy = true;
          } else {
            input.light = true;
          }
          this.comboStep = 0;
          this.decisionCooldown = difficulty === 'rookie' ? 28 : difficulty === 'fighter' ? 16 : 9;
          return input;
        }
      }
    }

    // Trigger ULTIMATE when gauge is 100% and in good position!
    if (
      me.meter >= 100 &&
      dist < 380 &&
      me.y === 0 &&
      opp.action !== 'knockdown' &&
      opp.invulnFrames <= 0 &&
      this.decisionCooldown <= 0
    ) {
      if (Math.random() < ultUseRate * 0.08) {
        input.ultimate = true;
        this.decisionCooldown = 36;
        return input;
      }
    }

    if (this.decisionCooldown > 0) this.decisionCooldown--;
    this.planTimer--;

    if (this.planTimer <= 0) {
      const r = Math.random();
      if (dist > 250) {
        this.currentPlan = r < 0.72 ? 'approach' : 'wait';
        this.planTimer = 22 + Math.floor(Math.random() * 20);
      } else if (dist > 115) {
        this.currentPlan = r < 0.62 ? 'approach' : r < 0.84 ? 'pressure' : 'retreat';
        this.planTimer = 16 + Math.floor(Math.random() * 18);
      } else {
        this.currentPlan = r < 0.65 ? 'pressure' : r < 0.85 ? 'retreat' : 'guard';
        this.planTimer = 14 + Math.floor(Math.random() * 15);
      }
    }

    // Execute current tactical plan
    if (this.currentPlan === 'approach') {
      moveToward();
      if (dist > 220 && me.y === 0 && Math.random() < aggression * 0.045) {
        input.dash = true;
      } else if (dist > 170 && dist < 340 && me.specialCooldown <= 0 && this.decisionCooldown <= 0) {
        if (Math.random() < aggression * 0.05) {
          input.special = true;
          this.decisionCooldown = difficulty === 'rookie' ? 40 : 24;
        }
      } else if (dist < 175 && dist > 105 && me.y === 0 && Math.random() < 0.018 * aggression) {
        input.up = true;
      }
    } else if (this.currentPlan === 'retreat') {
      moveAway();
      if (dist > 160 && me.specialCooldown <= 0 && Math.random() < aggression * 0.03) {
        input.special = true;
        this.decisionCooldown = 28;
      }
    } else if (this.currentPlan === 'guard') {
      input.block = true;
    }

    // Air kick when jumping toward opponent
    if (me.y < -35 && dist < 130 && me.vy > -3 && Math.random() < aggression * 0.16) {
      input.light = true;
      return input;
    }

    // Close-range combat choices
    if (dist < 118 && this.decisionCooldown <= 0 && opp.action !== 'knockdown') {
      const roll = Math.random();
      if (roll < aggression * 0.12) {
        const moveRoll = Math.random();
        if (moveRoll < 0.42) {
          input.light = true;
          this.comboStep = Math.random() < aggression ? 1 : 0;
          this.comboDelay = 8;
          this.decisionCooldown = difficulty === 'rookie' ? 24 : 12;
        } else if (moveRoll < 0.68) {
          input.heavy = true;
          this.decisionCooldown = difficulty === 'rookie' ? 30 : 18;
        } else if (moveRoll < 0.84) {
          input.down = true;
          input.light = true;
          this.decisionCooldown = difficulty === 'rookie' ? 28 : 16;
        } else if (me.specialCooldown <= 0) {
          input.special = true;
          this.decisionCooldown = difficulty === 'rookie' ? 36 : 22;
        }
      }
    }

    return input;
  }
}
