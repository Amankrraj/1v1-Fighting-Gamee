import { CHARACTERS, getMoveData } from './characters';
import { FightingEngine, STAGE_LEFT, STAGE_RIGHT } from './engine';
import { CharacterDef, FighterAction, FighterState, Projectile } from './types';

export const VIRTUAL_WIDTH = 1280;
export const VIRTUAL_HEIGHT = 720;
export const GROUND_Y = 592;

interface FighterPose {
  bodyOffsetY: number;
  torsoTilt: number;
  headTilt: number;
  frontArmAngle: number; // shoulder -> hand angle in radians (0 = forward, PI/2 = down)
  frontArmExt: number;   // reach multiplier
  backArmAngle: number;
  backArmExt: number;
  frontLegAngle: number; // hip -> foot angle (PI/2 = straight down, 0 = forward high kick)
  frontLegExt: number;
  backLegAngle: number;
  backLegExt: number;
  squashX: number;
  squashY: number;
  smear?: {
    angleStart: number;
    angleEnd: number;
    radius: number;
    originY: number;
    color?: string;
  };
}

export class GameRenderer {
  private ctx: CanvasRenderingContext2D;
  private templeBgImage: HTMLImageElement | null = null;
  private templeBgLoaded = false;
  private altarBgImage: HTMLImageElement | null = null;
  private altarBgLoaded = false;

  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx;
    if (typeof Image !== 'undefined') {
      const templeImg = new Image();
      templeImg.onload = () => {
        this.templeBgLoaded = true;
      };
      templeImg.src = '/arena-temple.jpg';
      this.templeBgImage = templeImg;

      const altarImg = new Image();
      altarImg.onload = () => {
        this.altarBgLoaded = true;
      };
      altarImg.src = '/arena-altar.jpg';
      this.altarBgImage = altarImg;
    }
  }

  public render(
    engine: FightingEngine,
    canvasWidth: number,
    canvasHeight: number,
    touchActive = false
  ): void {
    const ctx = this.ctx;
    ctx.save();

    // Adaptive viewport scaling: full-bleed on desktop widescreen, tablet-safe & fighter-safe framing across portrait/landscape!
    const scaleX = canvasWidth / VIRTUAL_WIDTH;
    const scaleY = canvasHeight / VIRTUAL_HEIGHT;
    const aspect = canvasWidth / Math.max(1, canvasHeight);
    const fighterSpan = Math.abs(engine.fighters[1].x - engine.fighters[0].x) + 360;
    const minNeededScaleX = canvasWidth / Math.max(600, fighterSpan);
    const baseScale = Math.max(scaleX, scaleY);
    const scale = aspect < 1.5 ? Math.min(baseScale, minNeededScaleX) : baseScale;

    const offsetX = (canvasWidth - VIRTUAL_WIDTH * scale) * 0.5;
    // Keep ground nicely positioned slightly higher on portrait or touch-enabled landscape screens so Touch Controls never hide fighters!
    const touchLift =
      aspect < 0.9
        ? -canvasHeight * 0.08
        : touchActive && aspect >= 1.1
          ? -canvasHeight * 0.055
          : 0;
    const offsetY = (canvasHeight - VIRTUAL_HEIGHT * scale) * 0.5 + touchLift;

    // Seamless sky-to-courtyard backdrop fill so extreme aspect ratios never show black letterbox bars
    const outerGrad = ctx.createLinearGradient(0, 0, 0, canvasHeight);
    if (engine.stageId === 'altar') {
      outerGrad.addColorStop(0, '#1c2b21');
      outerGrad.addColorStop(0.45, '#465c36');
      outerGrad.addColorStop(0.76, '#2f291c');
      outerGrad.addColorStop(1, '#16140f');
    } else if (engine.stageId === 'temple') {
      outerGrad.addColorStop(0, '#1e2720');
      outerGrad.addColorStop(0.45, '#594228');
      outerGrad.addColorStop(0.74, '#36271c');
      outerGrad.addColorStop(1, '#1a130e');
    } else {
      outerGrad.addColorStop(0, '#1e2b58');
      outerGrad.addColorStop(0.55, '#5b2b6e');
      outerGrad.addColorStop(0.7, '#3b2232');
      outerGrad.addColorStop(1, '#1a0f1c');
    }
    ctx.fillStyle = outerGrad;
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);

    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    // 1. Sky & Distant Horizon (screen-space parallax)
    const hasLoadedBackdrop =
      (engine.stageId === 'altar' && this.altarBgLoaded) ||
      (engine.stageId === 'temple' && this.templeBgLoaded);
    if (!hasLoadedBackdrop) {
      this.drawSkyAndHorizon(engine);
    }

    // 2. Apply dynamic camera zoom, tracking, and directional screen shake
    ctx.save();
    const pivotY = GROUND_Y - 115;
    const effectiveZoom = aspect < 1.15 ? Math.min(engine.camZoom, 1.0) : engine.camZoom;
    ctx.translate(VIRTUAL_WIDTH * 0.5 + engine.shakeX, pivotY + engine.shakeY);
    ctx.scale(effectiveZoom, effectiveZoom);
    ctx.translate(-engine.camX, -pivotY);

    // 3 & 4. Stage Architecture, Courtyard / Altar Floor & Animated Spectators
    if (engine.stageId === 'altar') {
      this.drawAltarArenaBackground(engine);
    } else if (engine.stageId === 'temple') {
      this.drawTempleArenaBackground(engine);
    } else {
      this.drawDojoBackground(engine);
      this.drawArenaFloor(engine);
    }

    // 5. Dramatic Ultimate / Eclipse Backdrops behind fighters
    if (engine.darkOverlayAlpha > 0.01) {
      ctx.fillStyle = `rgba(12, 8, 26, ${engine.darkOverlayAlpha.toFixed(3)})`;
      ctx.fillRect(-300, -300, VIRTUAL_WIDTH + 600, VIRTUAL_HEIGHT + 500);
    }
    if (engine.eclipseOverlayAlpha > 0.01) {
      this.drawBloodMoonEclipse(engine);
    }

    // 6. Ground Shadows under fighters & projectiles
    for (const f of engine.fighters) {
      this.drawFighterShadow(f);
    }

    // 7. Afterimages
    for (const f of engine.fighters) {
      for (const img of f.afterimages) {
        this.drawFighterBody(
          {
            ...f,
            x: img.x,
            y: img.y,
            facing: img.facing,
            action: img.action,
            actionFrame: img.actionFrame,
            flashFrames: 0,
            shakeOffset: 0,
          },
          img.alpha * 0.55,
          img.tint
        );
      }
    }

    // 8. Draw Fighters (active attacker drawn on top for crisp silhouette clarity)
    const [f0, f1] = engine.fighters;
    const f0Attacking = f0.action.startsWith('light') || f0.action === 'heavy' || f0.action === 'special' || f0.action === 'ultimate_active';
    const order = f0Attacking ? [f1, f0] : [f0, f1];
    for (const fighter of order) {
      this.drawFighterBody(fighter, 1, null);
    }

    // 9. Projectiles
    for (const proj of engine.projectiles) {
      this.drawProjectile(proj, engine.bgTime);
    }

    // 10. Slash Arcs & Lightning Rifts
    this.drawSlashArcs(engine);

    // 11. Particles (sparks, rings, embers, petals, dust)
    this.drawParticles(engine);

    // 12. Floating Combat Callouts ("COUNTER!", "GUARD", "FIRST STRIKE!")
    this.drawCallouts(engine);

    ctx.restore(); // End world camera space

    // 13. Full-screen Radial Speed Lines during K.O. Slow-Mo or Ultimate Activation
    if (engine.phase === 'ko_slowmo' || engine.ultCutin?.active) {
      this.drawSpeedLines(engine);
    }

    // 14. Screen Flash (Impacts / Ultimate / K.O.)
    if (engine.screenFlashAlpha > 0.01) {
      ctx.fillStyle = engine.screenFlashColor;
      ctx.globalAlpha = engine.screenFlashAlpha;
      ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  private drawSkyAndHorizon(engine: FightingEngine): void {
    const ctx = this.ctx;
    const parallax = (engine.camX - VIRTUAL_WIDTH * 0.5) * 0.12;

    // Luminous Golden-Hour Neo-Arcade Sky Gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    skyGrad.addColorStop(0, '#1e2b58');
    skyGrad.addColorStop(0.28, '#5b2b6e');
    skyGrad.addColorStop(0.56, '#c2410c');
    skyGrad.addColorStop(0.82, '#fb923c');
    skyGrad.addColorStop(1, '#fde68a');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, VIRTUAL_WIDTH, GROUND_Y + 40);

    // Radiant Setting Sun
    const sunX = VIRTUAL_WIDTH * 0.5 - parallax * 0.4;
    const sunY = 330;
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 20, sunX, sunY, 270);
    sunGlow.addColorStop(0, 'rgba(255, 251, 214, 0.96)');
    sunGlow.addColorStop(0.28, 'rgba(253, 186, 116, 0.65)');
    sunGlow.addColorStop(0.65, 'rgba(249, 115, 22, 0.18)');
    sunGlow.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 270, 0, Math.PI * 2);
    ctx.fill();

    // Crisp Stylized Arcade Sun Disc with retro horizontal sunset slices
    ctx.save();
    ctx.beginPath();
    ctx.arc(sunX, sunY, 82, 0, Math.PI * 2);
    ctx.clip();
    const discGrad = ctx.createLinearGradient(sunX, sunY - 82, sunX, sunY + 82);
    discGrad.addColorStop(0, '#fffbeb');
    discGrad.addColorStop(0.65, '#fde047');
    discGrad.addColorStop(1, '#f97316');
    ctx.fillStyle = discGrad;
    ctx.fillRect(sunX - 85, sunY - 85, 170, 170);
    ctx.restore();

    // Drifting Golden Clouds
    const t = engine.bgTime;
    ctx.fillStyle = 'rgba(254, 215, 170, 0.34)';
    for (let i = 0; i < 6; i++) {
      const cx = ((i * 270 + t * (9 + i * 2.5) - parallax * 0.5) % (VIRTUAL_WIDTH + 320)) - 160;
      const cy = 115 + (i % 3) * 62;
      const w = 130 + (i % 2) * 55;
      ctx.beginPath();
      ctx.roundRect(cx, cy, w, 18, 9);
      ctx.roundRect(cx + 22, cy - 11, w * 0.62, 16, 8);
      ctx.fill();
    }

    // Distant Iconic Mountain Peak & Coastal Skyline Silhouette
    ctx.fillStyle = '#4c1d45';
    ctx.beginPath();
    ctx.moveTo(-100, GROUND_Y);
    ctx.lineTo(180 - parallax, 370);
    ctx.lineTo(440 - parallax, 415);
    ctx.lineTo(640 - parallax, 285); // Majestic peak
    ctx.lineTo(845 - parallax, 410);
    ctx.lineTo(1120 - parallax, 355);
    ctx.lineTo(VIRTUAL_WIDTH + 120, GROUND_Y);
    ctx.closePath();
    ctx.fill();

    // Snow cap / sunset highlight on mountain peak
    ctx.fillStyle = 'rgba(253, 186, 116, 0.45)';
    ctx.beginPath();
    ctx.moveTo(640 - parallax, 285);
    ctx.lineTo(604 - parallax, 326);
    ctx.lineTo(626 - parallax, 318);
    ctx.lineTo(644 - parallax, 330);
    ctx.lineTo(676 - parallax, 324);
    ctx.closePath();
    ctx.fill();

    // Distant Sunset Harbor Water Shimmer Band
    const waterGrad = ctx.createLinearGradient(0, 445, 0, GROUND_Y);
    waterGrad.addColorStop(0, '#7c2d4a');
    waterGrad.addColorStop(0.5, '#b45309');
    waterGrad.addColorStop(1, '#451a34');
    ctx.fillStyle = waterGrad;
    ctx.fillRect(0, 448, VIRTUAL_WIDTH, GROUND_Y - 448);

    // Animated golden shimmer streaks on harbor water
    ctx.fillStyle = 'rgba(253, 224, 71, 0.35)';
    for (let i = 0; i < 14; i++) {
      const sy = 458 + i * 7;
      const sway = Math.sin(t * 2.2 + i * 0.8) * 18;
      const sw = 120 - i * 4;
      ctx.fillRect(sunX - sw * 0.5 + sway, sy, sw, 2.5);
    }
  }

  private drawDojoBackground(engine: FightingEngine): void {
    const ctx = this.ctx;
    const t = engine.bgTime;

    // Stone Harbor Balustrade Wall behind courtyard
    ctx.fillStyle = '#331c2e';
    ctx.fillRect(-100, 480, VIRTUAL_WIDTH + 200, 115);
    ctx.fillStyle = '#5c3448';
    ctx.fillRect(-100, 476, VIRTUAL_WIDTH + 200, 12);

    // Left & Right Traditional Pagoda Pillars & Curved Roof Eaves
    const drawPagodaWing = (x: number, flip: number) => {
      ctx.save();
      ctx.translate(x, 482);
      ctx.scale(flip, 1);

      // Pillar
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(-18, -210, 32, 210);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-14, -210, 10, 210);

      // Pagoda Swept Eaves
      ctx.fillStyle = '#1f1629';
      ctx.beginPath();
      ctx.moveTo(-75, -205);
      ctx.quadraticCurveTo(10, -225, 115, -255);
      ctx.lineTo(135, -225);
      ctx.quadraticCurveTo(15, -195, -80, -182);
      ctx.closePath();
      ctx.fill();

      // Gold roof trim
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-78, -184);
      ctx.quadraticCurveTo(15, -196, 134, -226);
      ctx.stroke();

      // Swaying Warm Paper Lantern hanging from eave
      const sway = Math.sin(t * 2.1 + x * 0.01) * 5;
      ctx.strokeStyle = '#1f1629';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(70, -214);
      ctx.lineTo(70 + sway, -175);
      ctx.stroke();

      const lx = 70 + sway;
      const ly = -156;
      const lanternGlow = ctx.createRadialGradient(lx, ly, 4, lx, ly, 42);
      lanternGlow.addColorStop(0, 'rgba(254, 240, 138, 0.7)');
      lanternGlow.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = lanternGlow;
      ctx.beginPath();
      ctx.arc(lx, ly, 42, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.ellipse(lx, ly, 15, 21, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.ellipse(lx, ly, 8, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1e1326';
      ctx.fillRect(lx - 9, ly - 22, 18, 4);
      ctx.fillRect(lx - 8, ly + 19, 16, 4);

      ctx.restore();
    };

    drawPagodaWing(120, 1);
    drawPagodaWing(1160, -1);

    // Center Vermilion Torii Archway Framing the Arena
    ctx.save();
    ctx.translate(640, 480);
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(-152, -230, 22, 230);
    ctx.fillRect(130, -230, 22, 230);
    // Lower lintel
    ctx.fillRect(-182, -182, 364, 16);
    // Upper curved kasagi lintel
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(-215, -235);
    ctx.quadraticCurveTo(0, -218, 215, -235);
    ctx.lineTo(205, -210);
    ctx.quadraticCurveTo(0, -198, -205, -210);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1e1427';
    ctx.beginPath();
    ctx.moveTo(-220, -242);
    ctx.quadraticCurveTo(0, -224, 220, -242);
    ctx.lineTo(215, -232);
    ctx.quadraticCurveTo(0, -216, -215, -232);
    ctx.closePath();
    ctx.fill();
    // Center gilded dojo plaque
    ctx.fillStyle = '#1e1427';
    ctx.fillRect(-28, -214, 56, 36);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(-28, -214, 56, 36);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 18px "Russo One", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('武', 0, -190);
    ctx.restore();

    // Animated Cheering Spectator Silhouettes Along the Balustrade!
    const cheerBoost = engine.crowdCheerTimer > 0 ? 1 : 0;
    const specPositions = [225, 275, 325, 390, 445, 835, 895, 955, 1015, 1065];
    specPositions.forEach((sx, idx) => {
      const speed = cheerBoost ? 11 : 3.2;
      const bounce = Math.abs(Math.sin(t * speed + idx * 1.15)) * (cheerBoost ? 11 : 3);
      const y = 478 - bounce;
      ctx.fillStyle = idx % 2 === 0 ? '#27152b' : '#351b38';
      // Torso
      ctx.beginPath();
      ctx.roundRect(sx - 15, y - 34, 30, 38, 10);
      ctx.fill();
      // Head
      ctx.beginPath();
      ctx.arc(sx, y - 46, 11, 0, Math.PI * 2);
      ctx.fill();
      // Raised cheering arms during combos / ultimates!
      if (cheerBoost) {
        ctx.strokeStyle = idx % 2 === 0 ? '#27152b' : '#351b38';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx - 12, y - 28);
        ctx.lineTo(sx - 20, y - 54 - (idx % 2) * 5);
        ctx.moveTo(sx + 12, y - 28);
        ctx.lineTo(sx + 20, y - 54);
        ctx.stroke();
      }
    });
  }

  private drawArenaFloor(engine: FightingEngine): void {
    const ctx = this.ctx;

    // Warm sunlit stone courtyard floor
    const floorGrad = ctx.createLinearGradient(0, 520, 0, VIRTUAL_HEIGHT + 120);
    floorGrad.addColorStop(0, '#78484c');
    floorGrad.addColorStop(0.24, '#5a3542');
    floorGrad.addColorStop(0.65, '#3b2232');
    floorGrad.addColorStop(1, '#1e121e');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(-200, 522, VIRTUAL_WIDTH + 400, 260);

    // Warm sunset specular reflection across center courtyard
    const reflectGrad = ctx.createRadialGradient(640, 540, 30, 640, 575, 420);
    reflectGrad.addColorStop(0, 'rgba(253, 186, 116, 0.25)');
    reflectGrad.addColorStop(1, 'rgba(253, 186, 116, 0)');
    ctx.fillStyle = reflectGrad;
    ctx.fillRect(-100, 522, VIRTUAL_WIDTH + 200, 150);

    // Perspective stone tile seams
    ctx.strokeStyle = 'rgba(255, 220, 185, 0.14)';
    ctx.lineWidth = 2;
    const vanishX = engine.camX;
    for (let x = -160; x <= VIRTUAL_WIDTH + 160; x += 96) {
      ctx.beginPath();
      ctx.moveTo(x, 522);
      const dx = x - vanishX;
      ctx.lineTo(x + dx * 0.95, VIRTUAL_HEIGHT + 100);
      ctx.stroke();
    }
    // Horizontal stone rows
    [548, 580, 622, 674].forEach((rowY) => {
      ctx.beginPath();
      ctx.moveTo(-200, rowY);
      ctx.lineTo(VIRTUAL_WIDTH + 200, rowY);
      ctx.stroke();
    });

    // Crisp Painted Crimson Dojo Combat Ring Border
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.65)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(STAGE_LEFT - 25, GROUND_Y + 26);
    ctx.lineTo(STAGE_RIGHT + 25, GROUND_Y + 26);
    ctx.stroke();

    // Subtle Center Arena Emblem
    ctx.save();
    ctx.translate(640, GROUND_Y + 4);
    ctx.scale(1, 0.28);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.28)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, 100, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawTempleArenaBackground(engine: FightingEngine): void {
    const ctx = this.ctx;
    const t = engine.bgTime;

    // Warm temple stone & foliage bleed outside the 16:9 canvas for ultrawide zoom/shake safety
    ctx.fillStyle = '#201814';
    ctx.fillRect(-520, -240, VIRTUAL_WIDTH + 1040, VIRTUAL_HEIGHT + 520);

    if (this.templeBgLoaded && this.templeBgImage) {
      // 16:9 digital painting anchored cleanly so foreground cracked courtyard aligns with GROUND_Y=592
      ctx.drawImage(this.templeBgImage, -160, -90, 1600, 900);
    } else {
      // Fallback courtyard while image loads
      this.drawArenaFloor(engine);
    }

    // Subtle drifting golden-hour sunbeams piercing diagonally from upper-right canopy
    ctx.save();
    const rayPulse = 0.065 + Math.sin(t * 0.9) * 0.015;
    const beamOffsets = [290, 500, 740];
    beamOffsets.forEach((bx, idx) => {
      const grad = ctx.createLinearGradient(bx + 180, -70, bx - 140, 580);
      grad.addColorStop(0, `rgba(254, 240, 138, ${(rayPulse * (1 + idx * 0.15)).toFixed(3)})`);
      grad.addColorStop(0.6, `rgba(253, 186, 116, ${(rayPulse * 0.55).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(253, 186, 116, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(bx + 140, -90);
      ctx.lineTo(bx + 250, -90);
      ctx.lineTo(bx - 110, 620);
      ctx.lineTo(bx - 210, 620);
      ctx.closePath();
      ctx.fill();
    });
    ctx.restore();

    // Animated Cheering Audience Spectators flanking the King on the stone terrace & wing steps
    this.drawTempleCheeringAudience(engine);

    // Animated King on Royal Throne centered on the stone terrace watching the fight
    this.drawRoyalKingOnThrone(engine);

    // Floating warm golden dust motes in the sunbeams
    ctx.save();
    for (let i = 0; i < 18; i++) {
      const mx = ((i * 89 + t * (12 + (i % 4) * 4)) % 1340) - 30;
      const my = 140 + ((i * 53 + Math.sin(t * 1.1 + i) * 26) % 390);
      const r = 1.4 + (i % 3) * 0.65;
      const a = 0.25 + 0.22 * Math.sin(t * 2.1 + i * 1.4);
      ctx.fillStyle = `rgba(254, 240, 138, ${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(mx, my, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawTempleCheeringAudience(engine: FightingEngine): void {
    const ctx = this.ctx;
    const t = engine.bgTime;
    const cheerBoost =
      engine.crowdCheerTimer > 0 || engine.ultCutin?.active || engine.phase === 'ko_slowmo';
    const lookDir = engine.camX >= 640 ? 1 : -1;

    const spectators: {
      x: number;
      y: number;
      cloak: string;
      trim: string;
      skin: string;
      hair: string;
      hasBanner?: boolean;
      hasHat?: boolean;
    }[] = [
      // Left wing step watcher
      { x: 348, y: 518, cloak: '#7f1d1d', trim: '#fbbf24', skin: '#d6a37a', hair: '#1c1917', hasHat: true },
      // Left terrace audience
      { x: 432, y: 486, cloak: '#14532d', trim: '#fde047', skin: '#c68b63', hair: '#292524' },
      { x: 468, y: 484, cloak: '#991b1b', trim: '#fcd34d', skin: '#e0b088', hair: '#1c1917', hasBanner: true },
      { x: 506, y: 486, cloak: '#78350f', trim: '#fbbf24', skin: '#b97c52', hair: '#0f172a', hasHat: true },
      { x: 544, y: 485, cloak: '#1e3a8a', trim: '#fde047', skin: '#d8a47c', hair: '#27272a' },
      // Right terrace audience
      { x: 736, y: 485, cloak: '#9a3412', trim: '#fde047', skin: '#c88c62', hair: '#1c1917' },
      { x: 774, y: 486, cloak: '#166534', trim: '#fbbf24', skin: '#e2b58e', hair: '#292524', hasHat: true },
      { x: 812, y: 484, cloak: '#881337', trim: '#fcd34d', skin: '#d1986e', hair: '#09090b', hasBanner: true },
      { x: 848, y: 486, cloak: '#3f3f46', trim: '#f59e0b', skin: '#be8359', hair: '#18181b' },
      // Right wing step watcher
      { x: 932, y: 518, cloak: '#7f1d1d', trim: '#fbbf24', skin: '#d8a67e', hair: '#1c1917', hasHat: true },
    ];

    spectators.forEach((s, idx) => {
      const speed = cheerBoost ? 11.5 : 4.1 + (idx % 3) * 0.55;
      const amp = cheerBoost ? 9.5 : 2.6;
      const bounce = Math.abs(Math.sin(t * speed + idx * 1.17)) * amp;
      const wave = Math.sin(t * (cheerBoost ? 14 : 4.8) + idx * 1.6);
      const px = s.x;
      const py = s.y - bounce;

      ctx.save();

      // Ground contact shadow on stone terrace
      ctx.fillStyle = 'rgba(18, 10, 8, 0.42)';
      ctx.beginPath();
      ctx.ellipse(s.x, s.y + 3, 14, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Fluttering cheering banner held by key spectators
      if (s.hasBanner) {
        const poleX = px + (s.x < 640 ? -15 : 15);
        const flagDir = s.x < 640 ? -1 : 1;
        const flagTip = poleX + flagDir * (22 + wave * 4);
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(poleX, py - 10);
        ctx.lineTo(poleX, py - 76 - wave * 2);
        ctx.stroke();

        ctx.fillStyle = '#b91c1c';
        ctx.beginPath();
        ctx.moveTo(poleX, py - 74 - wave * 2);
        ctx.quadraticCurveTo(poleX + flagDir * 14, py - 68, flagTip, py - 58);
        ctx.lineTo(poleX, py - 48 - wave * 2);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Cloak / Robe body
      ctx.fillStyle = s.cloak;
      ctx.strokeStyle = '#18100c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px - 13, py + 2);
      ctx.lineTo(px - 10, py - 30);
      ctx.lineTo(px + 10, py - 30);
      ctx.lineTo(px + 13, py + 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Waist sash trim
      ctx.fillStyle = s.trim;
      ctx.fillRect(px - 10, py - 16, 20, 4);

      // Cheering Arms (always lively cheering wave, boosted high during action!)
      const leftUp = cheerBoost || idx % 2 === 0 || wave > 0.35;
      const rightUp = cheerBoost || idx % 2 === 1 || wave < -0.35;
      ctx.strokeStyle = s.cloak;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';

      ctx.beginPath();
      ctx.moveTo(px - 9, py - 26);
      ctx.lineTo(px - 16, leftUp ? py - 46 - wave * 5 : py - 18);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(px + 9, py - 26);
      ctx.lineTo(px + 16, rightUp ? py - 46 + wave * 5 : py - 18);
      ctx.stroke();

      // Hands
      ctx.fillStyle = s.skin;
      ctx.beginPath();
      ctx.arc(px - 16, leftUp ? py - 46 - wave * 5 : py - 18, 3, 0, Math.PI * 2);
      ctx.arc(px + 16, rightUp ? py - 46 + wave * 5 : py - 18, 3, 0, Math.PI * 2);
      ctx.fill();

      // Head + subtle facing toward fighters
      ctx.fillStyle = s.skin;
      ctx.strokeStyle = '#18100c';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(px + lookDir * 1, py - 39, 9.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Expressive Audience Face (eyes tracking combat, brows, nose & cheering mouth)
      this.drawSpectatorFace(px + lookDir * 1, py - 39, 9.2, lookDir * 1.1, cheerBoost);

      // Hair or Woven Temple Hat
      if (s.hasHat) {
        ctx.fillStyle = '#a16207';
        ctx.beginPath();
        ctx.moveTo(px - 14, py - 44);
        ctx.lineTo(px + lookDir * 1, py - 55);
        ctx.lineTo(px + 14, py - 44);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = s.hair;
        ctx.beginPath();
        ctx.arc(px + lookDir * 1, py - 42.5, 8.8, Math.PI * 1.05, Math.PI * 1.95);
        ctx.fill();
        // Cheer headband
        ctx.fillStyle = s.trim;
        ctx.fillRect(px - 7.5, py - 45.5, 16, 2.4);
      }

      ctx.restore();
    });
  }

  private drawSpectatorFace(
    cx: number,
    cy: number,
    radius: number,
    lookShift: number,
    cheering: boolean
  ): void {
    const ctx = this.ctx;
    const eyeY = cy - radius * 0.14;
    const eyeSpread = radius * 0.34;
    const ex = cx + lookShift;

    // Expressive eyebrows (raised excitedly when cheering)
    const browLift = cheering ? -1.4 : 0;
    ctx.strokeStyle = '#1c120d';
    ctx.lineWidth = 1.3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - eyeSpread - 1.6, eyeY - 2.3 + browLift);
    ctx.lineTo(ex - eyeSpread + 1.4, eyeY - 2.9 + browLift);
    ctx.moveTo(ex + eyeSpread - 1.4, eyeY - 2.9 + browLift);
    ctx.lineTo(ex + eyeSpread + 1.6, eyeY - 2.3 + browLift);
    ctx.stroke();

    // Eyes with crisp white sclera + dark pupils looking toward fighters
    [-eyeSpread, eyeSpread].forEach((dx) => {
      ctx.fillStyle = '#fffbeb';
      ctx.beginPath();
      ctx.ellipse(ex + dx, eyeY, 1.85, 1.45, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#18100c';
      ctx.beginPath();
      ctx.arc(ex + dx + lookShift * 0.35, eyeY, 1.0, 0, Math.PI * 2);
      ctx.fill();
    });

    // Subtle nose highlight
    ctx.fillStyle = 'rgba(110, 62, 38, 0.45)';
    ctx.beginPath();
    ctx.arc(ex + lookShift * 0.25, cy + radius * 0.1, 0.9, 0, Math.PI * 2);
    ctx.fill();

    // Smiling / open cheering mouth
    const mouthY = cy + radius * 0.38;
    if (cheering) {
      ctx.fillStyle = '#6b141a';
      ctx.beginPath();
      ctx.ellipse(ex, mouthY, 2.7, 2.0, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(ex - 1.6, mouthY - 1.5, 3.2, 0.9);
    } else {
      ctx.strokeStyle = '#3b1f16';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(ex, mouthY - 0.8, 2.3, 0.18 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();
    }
  }

  private drawAltarArenaBackground(engine: FightingEngine): void {
    const ctx = this.ctx;
    const t = engine.bgTime;

    // Deep sunlit canyon & mossy temple stone outer bleed for full-screen zoom/shake safety
    ctx.fillStyle = '#18211b';
    ctx.fillRect(-520, -240, VIRTUAL_WIDTH + 1040, VIRTUAL_HEIGHT + 520);

    if (this.altarBgLoaded && this.altarBgImage && this.altarBgImage.naturalWidth > 0) {
      // Frame the monumental upper Giant Stone Ring Archway, Waterfalls & Sunbeams wide like the Temple map!
      const sw = Math.floor(this.altarBgImage.naturalWidth * 0.94);
      const sh = Math.floor(this.altarBgImage.naturalHeight * 0.69);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(this.altarBgImage, 0, 0, sw, sh, -135, -108, 1660, 650);
    } else {
      this.drawSkyAndHorizon(engine);
    }

    // Smooth horizon mist blend bridging distant canyon waterfalls seamlessly into the huge foreground Altar rim
    const rimMist = ctx.createLinearGradient(0, 445, 0, 526);
    rimMist.addColorStop(0, 'rgba(186, 220, 214, 0)');
    rimMist.addColorStop(0.7, 'rgba(155, 195, 188, 0.22)');
    rimMist.addColorStop(1, 'rgba(34, 42, 34, 0.78)');
    ctx.fillStyle = rimMist;
    ctx.fillRect(-520, 445, VIRTUAL_WIDTH + 1040, 82);

    // 1. Graceful Altar-themed Birds Flying across the Sunlit Canyon Sky & Giant Ring Archway
    this.drawAltarFlyingBirds(engine);

    // 2. Massive Edge-to-Edge Stone Rune Altar Courtyard (same grand fighting scale as the Temple stage!)
    this.drawBigAltarCourtyardFloor(engine, t);
  }

  private drawAltarFlyingBirds(engine: FightingEngine): void {
    const ctx = this.ctx;
    const t = engine.bgTime;
    const excite = 1 + engine.stagePulse * 0.45;

    // Birds matched to the Altar theme: sunlit ivory-gold temple doves & slate canyon swifts gliding across sunbeams & stone ring
    const birds = [
      // Distant misty canyon cliff birds wheeling near the Stone Ring interior & distant waterfalls
      { x0: 420, y0: 215, speed: 26, scale: 0.46, flapHz: 5.2, phase: 0.3, dir: 1, palette: 'swift' as const },
      { x0: 475, y0: 235, speed: 24, scale: 0.42, flapHz: 5.5, phase: 1.7, dir: 1, palette: 'swift' as const },
      { x0: 685, y0: 195, speed: 28, scale: 0.5, flapHz: 4.9, phase: 2.8, dir: -1, palette: 'dove' as const },
      { x0: 760, y0: 248, speed: 22, scale: 0.4, flapHz: 5.8, phase: 4.1, dir: -1, palette: 'swift' as const },
      // Mid-sky golden sunbeam Altar doves soaring smoothly left-to-right & right-to-left
      { x0: 140, y0: 112, speed: 46, scale: 0.85, flapHz: 4.4, phase: 0.9, dir: 1, palette: 'dove' as const },
      { x0: 215, y0: 138, speed: 44, scale: 0.78, flapHz: 4.6, phase: 2.2, dir: 1, palette: 'dove' as const },
      { x0: 960, y0: 94, speed: 50, scale: 0.9, flapHz: 4.2, phase: 3.4, dir: -1, palette: 'dove' as const },
      { x0: 1055, y0: 122, speed: 47, scale: 0.76, flapHz: 4.7, phase: 5.0, dir: -1, palette: 'swift' as const },
      { x0: 560, y0: 84, speed: 38, scale: 0.7, flapHz: 4.5, phase: 1.4, dir: 1, palette: 'dove' as const },
    ];

    const spanW = VIRTUAL_WIDTH + 340;
    ctx.save();

    birds.forEach((b, idx) => {
      const travel = t * b.speed * b.dir;
      const bx = (((b.x0 + travel + 170) % spanW) + spanW) % spanW - 170;
      const glideBob = Math.sin(t * 1.4 + b.phase) * 10;
      const by = b.y0 + glideBob;

      // Alternate active flapping bursts with serene gliding pauses
      const glideGate = Math.sin(t * 0.85 + idx * 1.7);
      const wingPhase =
        glideGate > 0.55
          ? 0.25 // Serene outstretched glide!
          : Math.sin(t * b.flapHz * excite + b.phase);
      const wingTipY = -12 * wingPhase;
      const innerJointY = -6 * wingPhase;

      ctx.save();
      ctx.translate(bx, by);
      ctx.scale(b.dir * b.scale, b.scale);

      const wingTopColor = b.palette === 'dove' ? '#f8f5e8' : '#7b8c94';
      const wingUnderColor = b.palette === 'dove' ? '#b8b09c' : '#39464d';
      const rimGold = 'rgba(254, 240, 138, 0.72)';

      // Far wing (slightly shaded & angled forward)
      ctx.strokeStyle = wingUnderColor;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(1, -1);
      ctx.quadraticCurveTo(-4, innerJointY - 2, -13, wingTipY - 2);
      ctx.stroke();

      // Slender streamlined bird body + tail fan
      ctx.fillStyle = wingTopColor;
      ctx.beginPath();
      ctx.moveTo(-12, 1.5);
      ctx.lineTo(-6, -1.5);
      ctx.quadraticCurveTo(3, -3.2, 10, -0.4);
      ctx.lineTo(13, 0.6); // Beak silhouette
      ctx.lineTo(9, 1.8);
      ctx.quadraticCurveTo(0, 2.8, -11, 2.4);
      ctx.closePath();
      ctx.fill();

      // Near primary wing with sunlit golden-hour upper rim
      ctx.strokeStyle = wingTopColor;
      ctx.lineWidth = 3.1;
      ctx.beginPath();
      ctx.moveTo(2, 0);
      ctx.quadraticCurveTo(-3, innerJointY, -16, wingTipY);
      ctx.stroke();

      ctx.strokeStyle = rimGold;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(2, -0.8);
      ctx.quadraticCurveTo(-3, innerJointY - 1, -15, wingTipY - 0.8);
      ctx.stroke();

      ctx.restore();
    });

    ctx.restore();
  }

  private drawBigAltarCourtyardFloor(engine: FightingEngine, t: number): void {
    const ctx = this.ctx;
    const pulse = engine.stagePulse;

    // 1. Mossy Weathered Back Altar Balustrade Wall framing the massive fighting platform (y = 504..524)
    const wallGrad = ctx.createLinearGradient(0, 500, 0, 526);
    wallGrad.addColorStop(0, '#6a7059');
    wallGrad.addColorStop(0.45, '#464b3b');
    wallGrad.addColorStop(1, '#262b21');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(-320, 502, VIRTUAL_WIDTH + 640, 24);

    // Top sunlit stone rim bevel matching diagonal upper-right sunbeams
    ctx.fillStyle = 'rgba(235, 224, 185, 0.35)';
    ctx.fillRect(-320, 502, VIRTUAL_WIDTH + 640, 3);

    // Carved terrace balustrade blocks & lush green moss pockets
    for (let bx = -240; bx <= VIRTUAL_WIDTH + 240; bx += 64) {
      ctx.fillStyle = 'rgba(18, 24, 18, 0.42)';
      ctx.fillRect(bx, 504, 3, 20);
      if (Math.abs(bx) % 128 === 0) {
        ctx.fillStyle = '#3f5c30';
        ctx.beginPath();
        ctx.ellipse(bx + 18, 505, 14, 4, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Left & Right Carved Cyan-Rune Stone Altar Corner Pillars (matching the user's Altar pillar style!)
    [76, 1204].forEach((px, idx) => {
      const pGrad = ctx.createLinearGradient(px - 22, 422, px + 22, 524);
      pGrad.addColorStop(0, '#3a4236');
      pGrad.addColorStop(0.65, '#646e59');
      pGrad.addColorStop(1, '#989e7c');
      ctx.fillStyle = pGrad;
      ctx.fillRect(px - 20, 428, 40, 96);

      // Pillar cap & stepped stone plinth
      ctx.fillStyle = '#737b63';
      ctx.fillRect(px - 26, 420, 52, 11);
      ctx.fillRect(px - 24, 514, 48, 12);

      // Glowing engraved Mystic Cyan Rune on pillar face
      const runeGlow = 0.65 + 0.25 * Math.sin(t * 2.8 + idx * 1.6) + pulse * 0.35;
      ctx.strokeStyle = `rgba(103, 232, 249, ${Math.min(1, runeGlow).toFixed(2)})`;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(px, 446);
      ctx.lineTo(px, 492);
      ctx.moveTo(px - 7, 456);
      ctx.lineTo(px + 7, 466);
      ctx.lineTo(px - 6, 478);
      ctx.stroke();
    });

    // 2. MASSIVE Edge-to-Edge Carved Stone Courtyard Floor (y = 522..820, full Temple-scale combat arena!)
    const floorGrad = ctx.createLinearGradient(0, 522, 0, VIRTUAL_HEIGHT + 110);
    floorGrad.addColorStop(0, '#696d59');
    floorGrad.addColorStop(0.22, '#535948');
    floorGrad.addColorStop(0.58, '#363c31');
    floorGrad.addColorStop(1, '#1a1f19');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(-320, 522, VIRTUAL_WIDTH + 640, 280);

    // Warm golden-hour diagonal sunlit reflection cast onto the broad center Altar floor
    const sunWash = ctx.createRadialGradient(640, 560, 40, 640, 590, 520);
    sunWash.addColorStop(0, 'rgba(253, 224, 155, 0.26)');
    sunWash.addColorStop(0.55, 'rgba(245, 188, 108, 0.1)');
    sunWash.addColorStop(1, 'rgba(245, 188, 108, 0)');
    ctx.fillStyle = sunWash;
    ctx.fillRect(-200, 522, VIRTUAL_WIDTH + 400, 190);

    // Crisp perspective carved stone tile seams matching camera center
    ctx.strokeStyle = 'rgba(22, 28, 22, 0.48)';
    ctx.lineWidth = 2.2;
    const vanishX = engine.camX;
    for (let x = -220; x <= VIRTUAL_WIDTH + 220; x += 92) {
      ctx.beginPath();
      ctx.moveTo(x, 522);
      const dx = x - vanishX;
      ctx.lineTo(x + dx * 0.96, VIRTUAL_HEIGHT + 110);
      ctx.stroke();
    }
    [546, 578, 620, 672].forEach((rowY) => {
      ctx.beginPath();
      ctx.moveTo(-320, rowY);
      ctx.lineTo(VIRTUAL_WIDTH + 320, rowY);
      ctx.stroke();
    });

    // Moss patches inlaid lightly along terrace seams
    [220, 410, 880, 1080].forEach((mx, idx) => {
      ctx.fillStyle = 'rgba(63, 98, 44, 0.42)';
      ctx.beginPath();
      ctx.ellipse(mx, 540 + (idx % 2) * 32, 34, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    // 3. MASSIVE Carved Center Stone Rune Altar Ring inlaid flat across the fighting floor (rx = 335!)
    ctx.save();
    ctx.translate(640, GROUND_Y + 8);
    ctx.scale(1, 0.24);

    // Outer & inner weathered carved stone ring grooves
    ctx.strokeStyle = 'rgba(20, 26, 20, 0.72)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(0, 0, 336, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(20, 26, 20, 0.6)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, 238, 0, Math.PI * 2);
    ctx.stroke();

    // Glowing inlaid Mystic Cyan-Turquoise Altar Runes matching the picture's Altar platform!
    const runeStrength = 0.42 + 0.14 * Math.sin(t * 2.3) + pulse * 0.44;
    const runeColor = pulse > 0.25 ? engine.stagePulseColor : `rgba(103, 232, 249, ${Math.min(0.95, runeStrength).toFixed(2)})`;
    ctx.strokeStyle = runeColor;
    ctx.lineWidth = 4 + pulse * 4;
    ctx.beginPath();
    ctx.arc(0, 0, 290, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 3 + pulse * 3;
    ctx.beginPath();
    ctx.arc(0, 0, 145, 0, Math.PI * 2);
    ctx.stroke();

    // 12 Carved Cyan Altar Rune Glyphs around the huge stone ring
    ctx.fillStyle = runeColor;
    for (let g = 0; g < 12; g++) {
      const ang = (g / 12) * Math.PI * 2;
      const gx = Math.cos(ang) * 264;
      const gy = Math.sin(ang) * 264;
      ctx.fillRect(gx - 8, gy - 8, 16, 16);
    }

    // Center mystic Altar sigil cross-rings
    ctx.strokeStyle = `rgba(165, 243, 252, ${Math.min(0.9, runeStrength).toFixed(2)})`;
    ctx.lineWidth = 3.5;
    for (let s = 0; s < 4; s++) {
      const a = (s / 4) * Math.PI;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * -135, Math.sin(a) * -135);
      ctx.lineTo(Math.cos(a) * 135, Math.sin(a) * 135);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawRoyalKingOnThrone(engine: FightingEngine): void {
    const ctx = this.ctx;
    const t = engine.bgTime;
    const cx = 640;
    const baseY = 486;
    const excited =
      engine.crowdCheerTimer > 0 ||
      Boolean(engine.ultCutin?.active) ||
      engine.phase === 'ko_slowmo' ||
      engine.phase === 'round_end';

    const breath = Math.sin(t * 2.2) * 1.4;
    const cheerBounce = excited ? Math.abs(Math.sin(t * 10)) * 4.5 : 0;
    const gazeShift = Math.max(-3, Math.min(3, (engine.camX - 640) * 0.015));

    ctx.save();

    // Royal Crimson Carpet Runner cascading down the terrace step
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.moveTo(cx - 32, baseY - 12);
    ctx.lineTo(cx + 32, baseY - 12);
    ctx.lineTo(cx + 42, baseY + 34);
    ctx.lineTo(cx - 42, baseY + 34);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Throne Base Shadow
    ctx.fillStyle = 'rgba(15, 8, 6, 0.5)';
    ctx.beginPath();
    ctx.ellipse(cx, baseY + 2, 42, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ornate Stone & Gold Throne Backrest
    const backGrad = ctx.createLinearGradient(cx, baseY - 110, cx, baseY - 10);
    backGrad.addColorStop(0, '#44352a');
    backGrad.addColorStop(1, '#261d17');
    ctx.fillStyle = backGrad;
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(cx - 34, baseY - 104, 68, 92, [28, 28, 4, 4]);
    ctx.fill();
    ctx.stroke();

    // Inner Crimson Velvet Throne Cushion
    ctx.fillStyle = '#991b1b';
    ctx.beginPath();
    ctx.roundRect(cx - 26, baseY - 94, 52, 74, [20, 20, 4, 4]);
    ctx.fill();

    // Royal Gold Finials flanking Throne Crest
    [cx - 32, cx, cx + 32].forEach((fx, idx) => {
      const fy = idx === 1 ? baseY - 111 : baseY - 101;
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(fx, fy, idx === 1 ? 7 : 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });

    // Seated King Torso & Royal Crimson Mantle
    const ky = baseY - 16 - cheerBounce;
    ctx.fillStyle = '#b91c1c';
    ctx.strokeStyle = '#18100c';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx - 26, ky + 14);
    ctx.quadraticCurveTo(cx - 22, ky - 30 + breath, cx - 14, ky - 34 + breath);
    ctx.lineTo(cx + 14, ky - 34 + breath);
    ctx.quadraticCurveTo(cx + 22, ky - 30 + breath, cx + 26, ky + 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Gold Breastplate Trim & Royal Belt
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(cx - 12, ky - 22 + breath, 24, 16);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(cx - 16, ky - 6 + breath, 32, 5);

    // White Ermine Fur Collar
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(cx - 19, ky - 36 + breath, 38, 12, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1c1917';
    [-11, -3, 5, 12].forEach((sx) => {
      ctx.fillRect(cx + sx, ky - 32 + breath, 2, 3);
    });

    // King's Legs / Robe Draped Over Seat
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(cx - 18, baseY - 22, 36, 20);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(cx - 18, baseY - 5, 36, 4);

    // Throne Gold Armrests
    ctx.fillStyle = '#d97706';
    ctx.strokeStyle = '#18100c';
    ctx.lineWidth = 2;
    ctx.fillRect(cx - 36, baseY - 32, 14, 30);
    ctx.strokeRect(cx - 36, baseY - 32, 14, 30);
    ctx.fillRect(cx + 22, baseY - 32, 14, 30);
    ctx.strokeRect(cx + 22, baseY - 32, 14, 30);

    // King's Left Hand resting on armrest (raises slightly when cheering!)
    ctx.fillStyle = '#e2b48c';
    ctx.beginPath();
    ctx.arc(cx - 27, excited ? ky - 38 : baseY - 33, 5, 0, Math.PI * 2);
    ctx.fill();
    if (excited) {
      ctx.strokeStyle = '#b91c1c';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 17, ky - 28);
      ctx.lineTo(cx - 27, ky - 38);
      ctx.stroke();
    }

    // King's Right Arm Holding the Golden Royal Scepter (lifts up excitedly during big fights!)
    const scepterRaise = excited ? -22 - Math.sin(t * 14) * 5 : Math.sin(t * 2.2) * 2;
    const handX = cx + 27;
    const handY = baseY - 34 + scepterRaise;

    ctx.strokeStyle = '#b91c1c';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + 16, ky - 28 + breath);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    // Golden Scepter Staff & Glowing Ruby Orb
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(handX + 2, handY + 20);
    ctx.lineTo(handX + 4, handY - 38);
    ctx.stroke();

    if (excited) {
      const orbGlow = ctx.createRadialGradient(handX + 4, handY - 41, 2, handX + 4, handY - 41, 22);
      orbGlow.addColorStop(0, 'rgba(254, 240, 138, 0.9)');
      orbGlow.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = orbGlow;
      ctx.beginPath();
      ctx.arc(handX + 4, handY - 41, 22, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(handX + 4, handY - 41, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(handX + 4, handY - 41, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#e2b48c';
    ctx.beginPath();
    ctx.arc(handX, handY, 5, 0, Math.PI * 2);
    ctx.fill();

    // King's Head, Beard & Gaze Tracking Fighters
    const headX = cx + gazeShift * 0.5;
    const headY = ky - 47 + breath;
    ctx.fillStyle = '#e2b48c';
    ctx.strokeStyle = '#18100c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(headX, headY, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Royal Silver-White Beard & Mustache
    ctx.fillStyle = '#f5f5f4';
    ctx.beginPath();
    ctx.moveTo(headX - 10, headY + 2);
    ctx.quadraticCurveTo(headX, headY + 18, headX + 10, headY + 2);
    ctx.lineTo(headX + 6, headY + 8);
    ctx.lineTo(headX - 6, headY + 8);
    ctx.closePath();
    ctx.fill();

    // Eyes tracking camX
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(headX - 5 + gazeShift * 0.6, headY - 2, 2.5, 2.5);
    ctx.fillRect(headX + 2.5 + gazeShift * 0.6, headY - 2, 2.5, 2.5);

    // Ornate 5-Point Golden Crown with Crimson Ruby Jewel
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(headX - 12, headY - 8);
    ctx.lineTo(headX - 14, headY - 22);
    ctx.lineTo(headX - 6, headY - 14);
    ctx.lineTo(headX, headY - 26);
    ctx.lineTo(headX + 6, headY - 14);
    ctx.lineTo(headX + 14, headY - 22);
    ctx.lineTo(headX + 12, headY - 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(headX, headY - 12, 2.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawBloodMoonEclipse(engine: FightingEngine): void {
    const ctx = this.ctx;
    const a = engine.eclipseOverlayAlpha;
    ctx.save();
    ctx.globalAlpha = a;
    const cx = engine.camX;
    const cy = 280;

    // Crimson corona
    const grad = ctx.createRadialGradient(cx, cy, 70, cx, cy, 240);
    grad.addColorStop(0, 'rgba(244, 63, 94, 0.95)');
    grad.addColorStop(0.5, 'rgba(159, 18, 57, 0.45)');
    grad.addColorStop(1, 'rgba(159, 18, 57, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 240, 0, Math.PI * 2);
    ctx.fill();

    // Pitch-black eclipsed sun core with glowing crimson ring
    ctx.fillStyle = '#09040c';
    ctx.beginPath();
    ctx.arc(cx, cy, 86, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fda4af';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.restore();
  }

  private drawFighterShadow(f: FighterState): void {
    const ctx = this.ctx;
    const dims = CHARACTERS[f.charId].dims;
    const heightFactor = Math.max(0.32, 1 + f.y / 280);
    ctx.save();
    // Crisp dark grounded shadow
    ctx.fillStyle = `rgba(14, 6, 20, ${(0.5 * heightFactor).toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(f.x, GROUND_Y + 6, dims.width * 0.74 * heightFactor, 12 * heightFactor, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle P1 (gold) vs P2 (rose) ring for instant visual tracking even in mirror matches
    ctx.strokeStyle = f.slot === 0 ? 'rgba(251, 191, 36, 0.55)' : 'rgba(244, 63, 94, 0.55)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(f.x, GROUND_Y + 6, dims.width * 0.88 * heightFactor, 14 * heightFactor, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawFighterBody(f: FighterState, alpha: number, tintOverride: string | null): void {
    const ctx = this.ctx;
    const def = CHARACTERS[f.charId];
    const dims = def.dims;
    const pal = def.palette;
    const pose = this.computePose(f);

    ctx.save();
    ctx.globalAlpha = alpha;

    // Grounded origin at fighter's feet
    const footX = f.x + f.shakeOffset;
    const footY = GROUND_Y + f.y;
    ctx.translate(footX, footY);

    // Ultimate READY aura shimmer OR active Ultimate full power envelope!
    if (!tintOverride && (f.meter >= 100 || f.action === 'ultimate_active' || f.action === 'ultimate_startup') && f.hp > 0) {
      const isActiveUlt = f.action === 'ultimate_active' || f.action === 'ultimate_startup';
      const pulse = isActiveUlt ? 1.25 + Math.sin(f.actionFrame * 0.7) * 0.18 : 0.65 + Math.sin(f.scarfWave * 1.4) * 0.35;
      const radius = isActiveUlt ? 115 : 84;
      const auraGrad = ctx.createRadialGradient(0, -dims.height * 0.45, 10, 0, -dims.height * 0.45, radius);
      auraGrad.addColorStop(0, isActiveUlt ? `${pal.energySecondary}99` : `${pal.glow}55`);
      auraGrad.addColorStop(0.55, isActiveUlt ? `${pal.glow}66` : `${pal.energySecondary}25`);
      auraGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(0, -dims.height * 0.45, radius * pulse, 0, Math.PI * 2);
      ctx.fill();

      // Mei-Lin's Emerald Hurricane spinning vortex rings!
      if (isActiveUlt && f.charId === 'meilin' && f.actionFrame > 12) {
        ctx.save();
        for (let ring = 0; ring < 4; ring++) {
          const ry = -20 - ring * 34;
          const rw = 44 + ring * 18 + Math.sin(f.actionFrame * 0.6 + ring) * 10;
          ctx.strokeStyle = ring % 2 === 0 ? '#6ee7b7' : '#fbbf24';
          ctx.lineWidth = 4;
          ctx.globalAlpha = 0.85;
          ctx.beginPath();
          ctx.ellipse(0, ry, rw, 13, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    ctx.scale(f.facing * pose.squashX, pose.squashY);

    // Knockdown / Defeat lying flat rotation
    if (f.action === 'knockdown' || f.action === 'defeat') {
      const fallProgress = Math.min(1, f.actionFrame / 10);
      ctx.translate(0, -18 * fallProgress);
      ctx.rotate(-Math.PI * 0.48 * fallProgress);
    }

    const hipY = -dims.height * 0.46 + pose.bodyOffsetY;
    const shoulderY = hipY - dims.height * 0.33;
    const legLen = dims.height * 0.44;
    const armLen = dims.height * 0.34;
    const outline = tintOverride ? tintOverride : '#140c1c';

    const fillColor = (base: string) => {
      if (tintOverride) return tintOverride;
      if (f.flashFrames > 0) return '#ffffff';
      return base;
    };

    // Draw Attack Smear Arc BEHIND or AROUND limb for snappy comic punch!
    if (pose.smear && !tintOverride) {
      ctx.save();
      ctx.translate(10, pose.smear.originY);
      const smearColor = pose.smear.color || pal.energySecondary;
      ctx.strokeStyle = smearColor;
      ctx.lineWidth = 18;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(0, 0, pose.smear.radius, pose.smear.angleStart, pose.smear.angleEnd);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(0, 0, pose.smear.radius + 3, pose.smear.angleStart + 0.1, pose.smear.angleEnd);
      ctx.stroke();
      ctx.restore();
    }

    // Flowing Cape / Coattails / Scarf / Ribbons behind character
    this.drawFlowingAccessory(def, f, shoulderY, hipY, fillColor, outline);

    // Helper for stylized tapered limbs with crisp comic outline
    const drawLimb = (
      sx: number,
      sy: number,
      angle: number,
      len: number,
      thick: number,
      color: string,
      endAccent?: string
    ) => {
      const ex = sx + Math.cos(angle) * len;
      const ey = sy + Math.sin(angle) * len;
      const mx = (sx + ex) * 0.5 - Math.sin(angle) * 5;
      const my = (sy + ey) * 0.5 + Math.cos(angle) * 5;

      // Dark outline pass
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = outline;
      ctx.lineWidth = thick + 5;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(mx, my, ex, ey);
      ctx.stroke();

      // Inner color pass
      ctx.strokeStyle = fillColor(color);
      ctx.lineWidth = thick;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(mx, my, ex, ey);
      ctx.stroke();

      // Fist / Boot / Gauntlet tip
      if (endAccent) {
        const fistR = def.weapon === 'gauntlets' ? thick * 0.92 : thick * 0.62;
        ctx.fillStyle = fillColor(endAccent);
        ctx.strokeStyle = outline;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ex, ey, fistR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      return { ex, ey };
    };

    // 1. BACK LEG
    drawLimb(
      -8,
      hipY,
      pose.backLegAngle,
      legLen * pose.backLegExt,
      dims.limbThickness * 1.08,
      pal.secondary,
      pal.accent
    );

    // 2. BACK ARM
    drawLimb(
      -dims.shoulderWidth * 0.22,
      shoulderY + 6,
      pose.backArmAngle,
      armLen * pose.backArmExt,
      dims.limbThickness * 0.92,
      f.charId === 'ryuji' || f.charId === 'titan' ? pal.skin : pal.primary,
      def.weapon === 'gauntlets' ? pal.secondary : pal.accent
    );

    // 3. TORSO (tilted dynamically for weight & impact)
    ctx.save();
    ctx.translate(0, hipY);
    ctx.rotate(pose.torsoTilt);

    const torsoH = dims.height * 0.37;
    const topW = dims.shoulderWidth * 0.55;
    const botW = dims.width * 0.34;

    ctx.fillStyle = fillColor(pal.primary);
    ctx.strokeStyle = outline;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-botW, 4);
    ctx.lineTo(-topW, -torsoH);
    ctx.lineTo(topW, -torsoH);
    ctx.lineTo(botW, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Character-specific torso details (Gi V-neck / Cyber chest plate / Sash / Gold trim)
    if (!tintOverride && f.flashFrames === 0) {
      if (f.charId === 'ryuji') {
        // Open gi chest V-neck & black martial arts belt
        ctx.fillStyle = pal.skin;
        ctx.beginPath();
        ctx.moveTo(-8, -torsoH);
        ctx.lineTo(10, -torsoH);
        ctx.lineTo(2, -torsoH + 22);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#18181b';
        ctx.fillRect(-botW - 2, -9, botW * 2 + 4, 9);
      } else if (f.charId === 'kira') {
        // Glowing cyan cyber chest stripes
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-topW * 0.5, -torsoH + 10);
        ctx.lineTo(topW * 0.55, -torsoH + 26);
        ctx.moveTo(-botW * 0.6, -12);
        ctx.lineTo(botW * 0.6, -12);
        ctx.stroke();
      } else if (f.charId === 'titan') {
        // Muscular bronze torso strap & championship gold buckle
        ctx.fillStyle = pal.skin;
        ctx.beginPath();
        ctx.roundRect(-topW * 0.88, -torsoH + 3, topW * 1.76, torsoH * 0.72, 10);
        ctx.fill();
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(-topW * 0.75, -torsoH + 4);
        ctx.lineTo(botW * 0.85, -4);
        ctx.stroke();
        ctx.fillStyle = '#facc15';
        ctx.fillRect(-botW - 3, -10, botW * 2 + 6, 11);
      } else if (f.charId === 'meilin') {
        // Gold brocade lotus trim across jade tunic
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-topW * 0.4, -torsoH + 4);
        ctx.lineTo(botW * 0.5, -14);
        ctx.stroke();
        ctx.fillStyle = pal.accent;
        ctx.fillRect(-botW - 1, -10, botW * 2 + 2, 8);
      } else if (f.charId === 'valen') {
        // Crimson lapel duelist coat
        ctx.fillStyle = pal.secondary;
        ctx.beginPath();
        ctx.moveTo(-4, -torsoH);
        ctx.lineTo(13, -torsoH);
        ctx.lineTo(6, -10);
        ctx.lineTo(-4, -10);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 4. HEAD, HAIR & SIGNATURE HEADGEAR
    ctx.save();
    ctx.translate(2, -torsoH - dims.headRadius * 0.82);
    ctx.rotate(pose.headTilt);

    // Head base
    ctx.fillStyle = fillColor(pal.skin);
    ctx.strokeStyle = outline;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, dims.headRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Character-specific hair / visor / headband
    this.drawHeadStyle(def, f, fillColor, outline);
    ctx.restore();

    ctx.restore(); // End torso tilt

    // 5. FRONT LEG
    drawLimb(
      8,
      hipY,
      pose.frontLegAngle,
      legLen * pose.frontLegExt,
      dims.limbThickness * 1.12,
      pal.primary === '#f5f2eb' ? pal.primary : pal.secondary,
      pal.accent
    );

    // 6. FRONT ARM + WEAPON (Katana / Volt Dagger / Heavy Gauntlets)
    const hand = drawLimb(
      dims.shoulderWidth * 0.24,
      shoulderY + 5,
      pose.frontArmAngle,
      armLen * pose.frontArmExt,
      dims.limbThickness,
      f.charId === 'ryuji' || f.charId === 'titan' ? pal.skin : pal.primary,
      def.weapon === 'gauntlets' ? pal.accent : pal.accent
    );

    if (!tintOverride) {
      this.drawWeapon(def, hand.ex, hand.ey, pose.frontArmAngle, f);
    }

    // 7. Crisp Glowing Cyan Guard Shield when actively blocking!
    if (f.action === 'block' && !tintOverride) {
      ctx.save();
      ctx.translate(34, -dims.height * 0.56);
      const grad = ctx.createRadialGradient(0, 0, 5, 0, 0, 44);
      grad.addColorStop(0, 'rgba(186, 230, 253, 0.72)');
      grad.addColorStop(0.6, 'rgba(56, 189, 248, 0.45)');
      grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 0, 20, 48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  private drawFlowingAccessory(
    def: CharacterDef,
    f: FighterState,
    shoulderY: number,
    hipY: number,
    fillColor: (c: string) => string,
    outline: string
  ): void {
    const ctx = this.ctx;
    const w = f.scarfWave;
    const pal = def.palette;

    if (def.id === 'ryuji') {
      // Twin flowing crimson headband tails!
      ctx.strokeStyle = fillColor(pal.accent);
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      for (let t = 0; t < 2; t++) {
        ctx.beginPath();
        ctx.moveTo(-10, shoulderY - 22);
        ctx.quadraticCurveTo(
          -34,
          shoulderY - 26 + Math.sin(w + t * 1.4) * 10,
          -56 - t * 10,
          shoulderY - 12 + Math.cos(w + t) * 12
        );
        ctx.stroke();
      }
    } else if (def.id === 'kira') {
      // Billowing electric-cyan cyber ninja scarf!
      ctx.strokeStyle = fillColor(pal.accent);
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-6, shoulderY - 2);
      ctx.bezierCurveTo(
        -35,
        shoulderY - 14 + Math.sin(w) * 12,
        -60,
        shoulderY + 8 + Math.cos(w * 1.2) * 14,
        -88,
        shoulderY - 4 + Math.sin(w * 1.4) * 15
      );
      ctx.stroke();
    } else if (def.id === 'meilin') {
      // Twin emerald & gold flowing martial ribbons!
      ctx.strokeStyle = fillColor(pal.accent);
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      for (let r = 0; r < 2; r++) {
        ctx.beginPath();
        ctx.moveTo(-10, hipY - 6);
        ctx.quadraticCurveTo(
          -38,
          hipY - 20 + Math.sin(w + r * 2) * 16,
          -66,
          hipY + 4 + Math.cos(w + r) * 18
        );
        ctx.stroke();
      }
    } else if (def.id === 'valen') {
      // Sweeping aristocratic dark-violet & crimson duelist coattails
      ctx.fillStyle = fillColor(pal.secondary);
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.5;
      const sway = Math.sin(w * 0.9) * 10;
      ctx.beginPath();
      ctx.moveTo(-8, hipY - 6);
      ctx.lineTo(-48 + sway * 0.4, hipY + 38);
      ctx.lineTo(-14 + sway * 0.3, hipY + 32);
      ctx.lineTo(4, hipY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  private drawHeadStyle(
    def: CharacterDef,
    f: FighterState,
    fillColor: (c: string) => string,
    outline: string
  ): void {
    const ctx = this.ctx;
    const r = def.dims.headRadius;
    const pal = def.palette;

    if (def.id === 'ryuji') {
      // Spiky shoto hair + iconic crimson headband
      ctx.fillStyle = fillColor(pal.hair);
      ctx.beginPath();
      ctx.moveTo(-r - 2, -2);
      ctx.lineTo(-r - 7, -14);
      ctx.lineTo(-5, -r - 8);
      ctx.lineTo(3, -r - 12);
      ctx.lineTo(12, -r - 4);
      ctx.lineTo(r + 3, -5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = fillColor(pal.accent);
      ctx.fillRect(-r, -9, r * 2, 6);
    } else if (def.id === 'kira') {
      // Sleek shinobi cowl + glowing cyan visor eyes
      ctx.fillStyle = fillColor(pal.primary);
      ctx.beginPath();
      ctx.arc(0, 0, r + 1.5, Math.PI * 0.72, Math.PI * 2.15);
      ctx.fill();
      ctx.fillStyle = fillColor(pal.accent);
      ctx.fillRect(2, -5, r - 1, 5);
    } else if (def.id === 'titan') {
      // Fierce mohawk + heavy brow
      ctx.fillStyle = fillColor(pal.hair);
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-8, -r + 2);
      ctx.lineTo(-4, -r - 14);
      ctx.lineTo(9, -r - 12);
      ctx.lineTo(12, -r + 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (def.id === 'meilin') {
      // Hair + twin buns with gold lotus pins
      ctx.fillStyle = fillColor(pal.hair);
      ctx.beginPath();
      ctx.arc(0, -3, r, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-12, -13, 8, 0, Math.PI * 2);
      ctx.arc(8, -14, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = fillColor(pal.accent);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(-12, -13, 8, 0, Math.PI * 2);
      ctx.stroke();
    } else if (def.id === 'valen') {
      // Swept silver duelist hair
      ctx.fillStyle = fillColor(pal.hair);
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-r - 4, 2);
      ctx.lineTo(-r - 9, -11);
      ctx.lineTo(-2, -r - 7);
      ctx.lineTo(r + 6, -r + 3);
      ctx.lineTo(r + 2, -2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Fierce glowing eyes (extra bright during ultimate!)
    if (f.flashFrames === 0 && def.id !== 'kira') {
      ctx.fillStyle = f.action === 'ultimate_active' || f.meter >= 100 ? pal.energySecondary : '#181020';
      ctx.fillRect(5, -3, 6, 3.5);
    }
  }

  private drawWeapon(
    def: CharacterDef,
    hx: number,
    hy: number,
    armAngle: number,
    f: FighterState
  ): void {
    const ctx = this.ctx;
    const isAttacking =
      f.action.startsWith('light') ||
      f.action === 'heavy' ||
      f.action === 'special' ||
      f.action === 'ultimate_active';

    if (def.weapon === 'katana') {
      // Valen's luminous Crimson Odachi / Katana!
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(armAngle - (isAttacking ? 0.12 : 0.7));
      // Hilt
      ctx.fillStyle = '#1e1b2e';
      ctx.fillRect(-10, -3, 14, 6);
      // Gold guard
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(3, -7, 4, 14);
      // Glowing Ruby Blade
      ctx.shadowColor = '#f43f5e';
      ctx.shadowBlur = isAttacking ? 16 : 6;
      ctx.fillStyle = '#ffe4e6';
      ctx.strokeStyle = '#e11d48';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(7, -3.5);
      ctx.lineTo(66, -1.5);
      ctx.lineTo(74, 1);
      ctx.lineTo(7, 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (def.weapon === 'daggers') {
      // Kira's Volt Plasma Dagger
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(armAngle + 0.15);
      ctx.shadowColor = '#22d3ee';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#ecfeff';
      ctx.strokeStyle = '#06b6d4';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.lineTo(30, 0);
      ctx.lineTo(0, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (def.weapon === 'gauntlets' && isAttacking) {
      // Titan's molten glowing Forge Gauntlet burst
      ctx.save();
      ctx.fillStyle = 'rgba(251, 191, 36, 0.55)';
      ctx.beginPath();
      ctx.arc(hx, hy, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private computePose(f: FighterState): FighterPose {
    const t = f.actionFrame;
    const breathe = Math.sin(t * 0.12);
    const pose: FighterPose = {
      bodyOffsetY: breathe * 2.5,
      torsoTilt: 0.08,
      headTilt: 0,
      frontArmAngle: -0.25 + breathe * 0.06,
      frontArmExt: 0.85,
      backArmAngle: 0.45 - breathe * 0.06,
      backArmExt: 0.78,
      frontLegAngle: 1.32,
      frontLegExt: 1.0,
      backLegAngle: 1.88,
      backLegExt: 1.0,
      squashX: 1,
      squashY: 1,
    };

    const act: FighterAction = f.action;

    if (act === 'walk_fwd' || act === 'walk_back') {
      const stride = Math.sin(t * 0.28);
      pose.bodyOffsetY = Math.abs(stride) * -4;
      pose.torsoTilt = act === 'walk_fwd' ? 0.18 : -0.06;
      pose.frontLegAngle = 1.55 + stride * 0.45;
      pose.backLegAngle = 1.55 - stride * 0.45;
      pose.frontArmAngle = -0.2 - stride * 0.22;
      pose.backArmAngle = 0.5 + stride * 0.22;
    } else if (act === 'crouch') {
      pose.bodyOffsetY = 30;
      pose.torsoTilt = 0.24;
      pose.frontLegAngle = 1.15;
      pose.frontLegExt = 0.72;
      pose.backLegAngle = 2.05;
      pose.backLegExt = 0.72;
      pose.squashX = 1.08;
      pose.squashY = 0.9;
    } else if (act === 'jump') {
      pose.bodyOffsetY = -6;
      pose.torsoTilt = 0.14;
      pose.frontLegAngle = 1.05;
      pose.frontLegExt = 0.85;
      pose.backLegAngle = 2.1;
      pose.backLegExt = 0.82;
      pose.frontArmAngle = -0.8;
      pose.backArmAngle = 2.3;
    } else if (act === 'dash') {
      pose.torsoTilt = 0.42;
      pose.bodyOffsetY = 8;
      pose.frontArmAngle = 2.4;
      pose.backArmAngle = 2.6;
      pose.frontLegAngle = 1.1;
      pose.backLegAngle = 2.25;
      pose.squashX = 1.14;
      pose.squashY = 0.9;
    } else if (act === 'block') {
      pose.torsoTilt = -0.14;
      pose.frontArmAngle = -0.75;
      pose.frontArmExt = 0.78;
      pose.backArmAngle = -0.5;
      pose.backArmExt = 0.72;
    } else if (act === 'light_1') {
      const move = getMoveData(f.charId, act)!;
      const inStrike = t >= move.startup && t < move.startup + move.active + 2;
      pose.torsoTilt = inStrike ? 0.26 : -0.05;
      pose.frontArmAngle = inStrike ? -0.04 : 0.6;
      pose.frontArmExt = inStrike ? 1.42 : 0.75;
      if (inStrike) {
        pose.smear = { angleStart: -0.7, angleEnd: 0.25, radius: 56, originY: -82 };
      }
    } else if (act === 'light_2') {
      const move = getMoveData(f.charId, act)!;
      const inStrike = t >= move.startup && t < move.startup + move.active + 2;
      pose.torsoTilt = inStrike ? 0.32 : -0.1;
      if (f.charId === 'meilin' || f.charId === 'kira') {
        // Snappy high roundhouse kick!
        pose.frontLegAngle = inStrike ? -0.15 : 1.1;
        pose.frontLegExt = inStrike ? 1.38 : 0.9;
        if (inStrike) pose.smear = { angleStart: -0.95, angleEnd: 0.45, radius: 66, originY: -66 };
      } else {
        pose.frontArmAngle = inStrike ? -0.22 : 1.2;
        pose.frontArmExt = inStrike ? 1.52 : 0.72;
        if (inStrike) pose.smear = { angleStart: -1.1, angleEnd: 0.35, radius: 64, originY: -78 };
      }
    } else if (act === 'light_3' || act === 'heavy') {
      const move = getMoveData(f.charId, act)!;
      const inStrike = t >= move.startup && t < move.startup + move.active + 3;
      const windup = t < move.startup;
      pose.torsoTilt = windup ? -0.28 : inStrike ? 0.4 : 0.12;
      pose.frontArmAngle = windup ? -2.1 : inStrike ? 0.08 : 0.55;
      pose.frontArmExt = inStrike ? 1.6 : 0.8;
      if (f.charId === 'meilin') {
        pose.frontLegAngle = inStrike ? -0.35 : 1.2;
        pose.frontLegExt = inStrike ? 1.5 : 0.9;
      }
      if (inStrike) {
        pose.squashX = 1.12;
        pose.squashY = 0.92;
        pose.smear = {
          angleStart: -1.45,
          angleEnd: 0.55,
          radius: f.charId === 'valen' ? 92 : 74,
          originY: -76,
          color: CHARACTERS[f.charId].palette.glow,
        };
      }
    } else if (act === 'crouch_kick') {
      const move = getMoveData(f.charId, act)!;
      const inStrike = t >= move.startup && t < move.startup + move.active + 3;
      pose.bodyOffsetY = 34;
      pose.torsoTilt = -0.25;
      pose.frontLegAngle = inStrike ? 0.06 : 1.1;
      pose.frontLegExt = inStrike ? 1.48 : 0.78;
      if (inStrike) {
        pose.smear = { angleStart: -0.2, angleEnd: 0.65, radius: 66, originY: -22 };
      }
    } else if (act === 'air_kick') {
      pose.torsoTilt = -0.3;
      pose.frontLegAngle = 0.28;
      pose.frontLegExt = 1.45;
      pose.backLegAngle = 2.0;
      pose.backLegExt = 0.75;
      pose.frontArmAngle = -1.6;
      pose.smear = { angleStart: -0.1, angleEnd: 0.8, radius: 60, originY: -45 };
    } else if (act === 'special') {
      if (f.charId === 'meilin') {
        // Spinning hurricane lotus kick!
        pose.bodyOffsetY = -14;
        pose.torsoTilt = 0.15;
        pose.frontLegAngle = Math.sin(t * 0.9) > 0 ? -0.1 : 3.05;
        pose.frontLegExt = 1.42;
        pose.smear = { angleStart: 0, angleEnd: Math.PI * 1.4, radius: 68, originY: -65, color: '#34d399' };
      } else if (f.charId === 'titan') {
        // Seismic double-fist ground slam!
        const slam = t >= 10;
        pose.bodyOffsetY = slam ? 24 : -14;
        pose.torsoTilt = slam ? 0.45 : -0.2;
        pose.frontArmAngle = slam ? 1.15 : -1.5;
        pose.backArmAngle = slam ? 1.25 : -1.6;
        pose.frontArmExt = 1.35;
      } else {
        // Classic Hadou / Crescent wave double-palm thrust!
        pose.torsoTilt = 0.32;
        pose.frontArmAngle = 0.0;
        pose.backArmAngle = 0.15;
        pose.frontArmExt = 1.45;
        pose.backArmExt = 1.25;
      }
    } else if (act === 'ultimate_startup' || act === 'ultimate_active') {
      pose.torsoTilt = 0.25;
      pose.frontArmAngle = -0.9 + Math.sin(t * 0.5) * 0.6;
      pose.frontArmExt = 1.5;
      pose.backArmAngle = 2.2;
      pose.squashX = 1.06;
      pose.squashY = 1.06;
      pose.smear = {
        angleStart: -1.6,
        angleEnd: 1.0,
        radius: 86,
        originY: -76,
        color: CHARACTERS[f.charId].palette.glow,
      };
    } else if (act === 'hitstun') {
      pose.torsoTilt = -0.34;
      pose.headTilt = -0.35;
      pose.frontArmAngle = -1.2;
      pose.backArmAngle = 2.2;
      pose.squashX = 0.9;
      pose.squashY = 1.08;
    } else if (act === 'victory') {
      pose.bodyOffsetY = -Math.abs(Math.sin(t * 0.1)) * 6;
      pose.torsoTilt = -0.08;
      pose.frontArmAngle = -1.45;
      pose.frontArmExt = 1.32;
      pose.backArmAngle = 0.65;
    }

    return pose;
  }

  private drawProjectile(p: Projectile, time: number): void {
    const ctx = this.ctx;
    const py = GROUND_Y + p.y;
    ctx.save();
    ctx.translate(p.x, py);

    if (p.kind === 'hadou') {
      const dir = Math.sign(p.vx) || 1;
      ctx.scale(dir, 1);
      // Outer fiery comet aura
      const grad = ctx.createRadialGradient(4, 0, 4, -8, 0, p.radius * 1.7);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.32, p.secondaryColor);
      grad.addColorStop(0.68, p.color);
      grad.addColorStop(1, 'rgba(249,115,22,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(-8, 0, p.radius * 1.8, p.radius * 1.15, 0, 0, Math.PI * 2);
      ctx.fill();
      // White hot core
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(8, 0, p.radius * 0.48, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'seismic') {
      // Volcanic erupting rock + magma wave!
      const pulse = 0.85 + Math.sin(time * 28) * 0.15;
      ctx.fillStyle = '#f97316';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-36, 26);
      ctx.lineTo(-14, -22 * pulse);
      ctx.lineTo(6, 4);
      ctx.lineTo(22, -34 * pulse);
      ctx.lineTo(38, 26);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (p.kind === 'crescent') {
      const dir = Math.sign(p.vx) || 1;
      ctx.scale(dir, 1);
      ctx.shadowColor = '#f43f5e';
      ctx.shadowBlur = 18;
      ctx.fillStyle = '#ffe4e6';
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(-10, 0, 46, -1.15, 1.15);
      ctx.quadraticCurveTo(16, 0, -10 + Math.cos(-1.15) * 46, Math.sin(-1.15) * 46);
      ctx.fill();
      ctx.stroke();
    } else if (p.kind === 'solar_beam') {
      // Ryuji's colossal sky-piercing Solar Pillar!
      const alpha = Math.min(1, p.life / 8);
      ctx.globalAlpha = alpha;
      const beamGrad = ctx.createLinearGradient(-p.width * 0.5, 0, p.width * 0.5, 0);
      beamGrad.addColorStop(0, 'rgba(249,115,22,0)');
      beamGrad.addColorStop(0.22, '#f97316');
      beamGrad.addColorStop(0.5, '#fffbeb');
      beamGrad.addColorStop(0.78, '#f97316');
      beamGrad.addColorStop(1, 'rgba(249,115,22,0)');
      ctx.fillStyle = beamGrad;
      ctx.fillRect(-p.width * 0.65, -240, p.width * 1.3, 440);
    }

    ctx.restore();
  }

  private drawSlashArcs(engine: FightingEngine): void {
    const ctx = this.ctx;
    for (const s of engine.slashArcs) {
      const t = s.life / s.maxLife;
      ctx.save();
      ctx.globalAlpha = t;
      ctx.shadowColor = s.color;
      ctx.shadowBlur = 16;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width * t + 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(s.x1, GROUND_Y + s.y1);
      ctx.lineTo(s.x2, GROUND_Y + s.y2);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.5, s.width * t * 0.45);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawParticles(engine: FightingEngine): void {
    const ctx = this.ctx;
    for (const p of engine.particles) {
      const py = GROUND_Y + p.y;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
      ctx.translate(p.x, py);

      if (p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 4.5 * p.alpha + 1;
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'spark' || p.kind === 'lightning') {
        ctx.rotate(Math.atan2(p.vy, p.vx));
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 2.2, p.size * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 1.1, p.size * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'star') {
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2;
          ctx.lineTo(Math.cos(a) * p.size * 1.7, Math.sin(a) * p.size * 1.7);
          ctx.lineTo(Math.cos(a + Math.PI / 4) * p.size * 0.45, Math.sin(a + Math.PI / 4) * p.size * 0.45);
        }
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'petal') {
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 1.2, p.size * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'slash' || p.kind === 'shard') {
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(-p.size * 1.4, 0);
        ctx.lineTo(0, -p.size * 0.45);
        ctx.lineTo(p.size * 1.4, 0);
        ctx.lineTo(0, p.size * 0.45);
        ctx.closePath();
        ctx.fill();
      } else {
        // Dust / Ember
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * (p.kind === 'dust' ? 1.2 - p.alpha * 0.3 : 1), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  private drawCallouts(engine: FightingEngine): void {
    const ctx = this.ctx;
    for (const c of engine.callouts) {
      const alpha = Math.min(1, (c.life / c.maxLife) * 2.2);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(c.x, GROUND_Y + c.y);
      ctx.scale(c.scale, c.scale);
      ctx.font = 'italic 800 24px "Russo One", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#140b1c';
      ctx.strokeText(c.text, 0, 0);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, 0, 0);

      if (c.subtext) {
        ctx.font = 'bold 14px "Chakra Petch", sans-serif';
        ctx.lineWidth = 3.5;
        ctx.strokeText(c.subtext, 0, 19);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(c.subtext, 0, 19);
      }
      ctx.restore();
    }
  }

  private drawSpeedLines(engine: FightingEngine): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(VIRTUAL_WIDTH * 0.5, VIRTUAL_HEIGHT * 0.5);
    const count = 28;
    ctx.strokeStyle = engine.ultCutin?.active ? 'rgba(254, 240, 138, 0.36)' : 'rgba(255, 255, 255, 0.3)';
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + engine.bgTime * 0.4;
      const innerR = 320 + ((i * 37) % 90);
      const outerR = 820;
      ctx.lineWidth = 2 + (i % 3) * 1.5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * innerR, Math.sin(angle) * innerR);
      ctx.lineTo(Math.cos(angle) * outerR, Math.sin(angle) * outerR);
      ctx.stroke();
    }
    ctx.restore();
  }
}
