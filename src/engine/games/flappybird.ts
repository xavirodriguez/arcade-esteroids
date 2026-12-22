import { createArcadeController, type ArcadeGameContext } from '../arcadeShared';
import { computeFlappyPipeGap, rectOverlap } from '../catalogRules';
import {
  DASH_ENERGY_COST,
  FLAPPY_LEVELS,
  SHIELD_ENERGY_COST,
  SLOWMO_ENERGY_DRAIN_PER_SEC,
  TRICK_REWARDS,
  computeComboMultiplier,
  computeLevelStars,
  evaluatePipePassTrick,
  getFlappyLevelSpec,
  getUnlockedSkillsForLevel,
  loadFlappyProgression,
  recordLevelCompletion,
  saveFlappyProgression,
  type FlappyProgression,
  type FlappyTrickId,
} from '../flappyRules';
import { FLAPPY_GROUND_Y, renderFlappyScene } from './flappyRenderer';

const W = 800;
const BIRD_X = 210;

interface FlappyRuntime {
  levelId: number;
  pipesCleared: number;
  pipesSpawned: number;
  energy: number;
  dashTimer: number;
  dashCooldown: number;
  shieldActive: boolean;
  shieldUsedThisLevel: boolean;
  slowMoActive: boolean;
  glideActive: boolean;
  meteorActive: boolean;
  barrelRollTimer: number;
  comboCount: number;
  comboTimer: number;
  feathersCollected: number;
  tricksCount: number;
  bannerText: string;
  bannerSub: string;
  bannerTimer: number;
  lightningAlpha: number;
  lightningTimer: number;
  squashX: number;
  squashY: number;
  finalPortalX: number | null;
  progress: FlappyProgression;
  lastStartLevelCfg: number;
  trailTimer: number;
  launchGrace: number;
}

function createRuntime(startLevel: number): FlappyRuntime {
  const clamped = Math.max(1, Math.min(FLAPPY_LEVELS.length, Math.round(startLevel)));
  const lvl = getFlappyLevelSpec(clamped);
  return {
    levelId: clamped,
    pipesCleared: 0,
    pipesSpawned: 0,
    energy: 100,
    dashTimer: 0,
    dashCooldown: 0,
    shieldActive: false,
    shieldUsedThisLevel: false,
    slowMoActive: false,
    glideActive: false,
    meteorActive: false,
    barrelRollTimer: 0,
    comboCount: 0,
    comboTimer: 0,
    feathersCollected: 0,
    tricksCount: 0,
    bannerText: `NIVEL ${lvl.id} · ${lvl.name.toUpperCase()}`,
    bannerSub: `Desbloqueado: ${lvl.unlockLabel} — ${lvl.unlockHint}`,
    bannerTimer: 2.8,
    lightningAlpha: 0,
    lightningTimer: 3.5,
    squashX: 1,
    squashY: 1,
    finalPortalX: null,
    progress: loadFlappyProgression(),
    lastStartLevelCfg: clamped,
    trailTimer: 0,
    launchGrace: 1.1,
  };
}

function spawnPipeSet(ctx: ArcadeGameContext, rt: FlappyRuntime, x: number): void {
  const lvl = getFlappyLevelSpec(rt.levelId);
  const gapOverride = ctx.config.pipeGap;
  const baseGap = gapOverride && gapOverride !== 156 ? Math.max(114, Math.min(220, gapOverride - (lvl.id - 1) * 2)) : lvl.pipeGap;
  const gap = computeFlappyPipeGap(baseGap, Math.floor(rt.pipesCleared / 2));
  const minTop = 66;
  const maxTop = Math.max(minTop + 40, FLAPPY_GROUND_Y - gap - 72);
  const topH = minTop + ctx.world.gameplayRandom.nextFloat() * (maxTop - minTop);

  // extra: 0 = static, 1 = moving, 2 = timed shutter
  const isTimed = lvl.timedGate && rt.pipesSpawned % 2 === 1;
  const isMoving = !isTimed && lvl.movingPipeAmp > 0;
  const pipeMode = isTimed ? 2 : isMoving ? 1 : 0;

  ctx.spawnActor('pipe', x, topH, {
    w: 68,
    h: gap,
    flag: 0,
    extra: pipeMode,
    timer: topH, // anchor base Y
    phase: ctx.world.gameplayRandom.nextFloat() * Math.PI * 2,
    hp: gap, // base gap for timed shutter
  });
  rt.pipesSpawned += 1;

  // Breakable crystal gate inside gap (can be smashed with Dash or Meteor Dive!)
  const hasCrystal = lvl.crystalChance > 0 && rt.pipesSpawned >= 2 && ctx.world.gameplayRandom.nextFloat() < lvl.crystalChance;
  if (hasCrystal) {
    ctx.spawnActor('crystal', x + 24, topH + 4, {
      w: 20,
      h: Math.max(40, gap - 8),
      extra: pipeMode,
      timer: topH + 4,
      phase: ctx.world.gameplayRandom.nextFloat() * Math.PI * 2,
    });
  }

  // Golden trick/turbo ring inside gap or between pipes
  if (ctx.world.gameplayRandom.nextFloat() < lvl.ringChance) {
    const ringX = hasCrystal ? x + 150 : x + 34;
    const ringY = hasCrystal
      ? Math.max(96, Math.min(FLAPPY_GROUND_Y - 96, topH + gap * 0.5 + (ctx.world.gameplayRandom.nextFloat() - 0.5) * 80))
      : topH + gap * 0.5;
    ctx.spawnActor('ring', ringX, ringY, {
      w: 26,
      h: 72,
      flag: 0,
    });
  }

  // Collectible golden feather between pipes
  if (ctx.world.gameplayRandom.nextFloat() < lvl.featherChance) {
    const fx = x + 146;
    const fy = 100 + ctx.world.gameplayRandom.nextFloat() * (FLAPPY_GROUND_Y - 190);
    ctx.spawnActor('feather', fx, fy, {
      w: 20,
      h: 12,
      phase: ctx.world.gameplayRandom.nextFloat() * Math.PI * 2,
    });
  }
}

function awardTrick(
  ctx: ArcadeGameContext,
  rt: FlappyRuntime,
  trickId: FlappyTrickId,
  x: number,
  y: number,
): void {
  const r = TRICK_REWARDS[trickId];
  const unlocked = getUnlockedSkillsForLevel(rt.levelId);
  rt.comboCount += 1;
  rt.comboTimer = 4.2;
  rt.tricksCount += 1;
  const mult = computeComboMultiplier(rt.comboCount, unlocked.has('super_chain'));
  const gained = r.basePoints * mult;
  ctx.meta.score += gained;
  rt.energy = Math.min(100, rt.energy + r.energyGain + (unlocked.has('solar_charge') && trickId === 'turbo_ring' ? 12 : 0));

  ctx.vfx.floatText(x, y - 18, `${r.label} +${gained}`, r.color, mult >= 3 ? 1.25 : 1.0, 0.95);
  ctx.vfx.ring(x, y, r.color, trickId === 'barrel_roll' ? 84 : 54, 0.38, 3);
  ctx.vfx.burst(x, y, r.color, trickId === 'smash_crystal' ? 18 : 10, {
    kind: trickId === 'smash_crystal' ? 'shard' : 'spark',
    speedMin: 80,
    speedMax: 260,
    maxAge: 0.52,
  });
  ctx.vfx.triggerPulseGlow(0.55);
}

function resetLevelEntities(ctx: ArcadeGameContext, rt: FlappyRuntime, keepBirdPos = true): void {
  const bird = ctx.getActors('bird')[0]?.actor;
  const savedY = keepBirdPos && bird ? bird.y : 230;
  for (const kind of ['pipe', 'ring', 'feather', 'crystal']) {
    for (const { id } of ctx.getActors(kind)) {
      ctx.removeActor(id);
    }
  }
  if (bird) {
    bird.y = Math.max(64, Math.min(FLAPPY_GROUND_Y - 100, savedY));
    bird.vy = -120;
    bird.angle = 0;
  }
  rt.pipesCleared = 0;
  rt.pipesSpawned = 0;
  rt.finalPortalX = null;
  rt.energy = 100;
  rt.shieldUsedThisLevel = false;
  rt.dashTimer = 0;
  rt.meteorActive = false;

  const lvl = getFlappyLevelSpec(rt.levelId);
  rt.bannerText = `NIVEL ${lvl.id} · ${lvl.name.toUpperCase()}`;
  rt.bannerSub = `Nuevo poder: ${lvl.unlockLabel} — ${lvl.unlockHint}`;
  rt.bannerTimer = 3.0;

  spawnPipeSet(ctx, rt, 620);
  spawnPipeSet(ctx, rt, 910);
  spawnPipeSet(ctx, rt, 1200);
  ctx.setStage(lvl.id, lvl.name, FLAPPY_LEVELS.length);
  ctx.vfx.flash(lvl.accent, 0.25);
  ctx.vfx.triggerPulseGlow(0.9);
  ctx.emitSfx('victory');
}

function readUrlStartLevel(): number | undefined {
  if (typeof window === 'undefined') return undefined;
  const raw = new URLSearchParams(window.location.search).get('level');
  if (raw === null) return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? Math.max(1, Math.min(10, Math.round(parsed))) : undefined;
}

export function createFlappyBirdGame(seed = 3101, config?: Record<string, number>) {
  const initialLevel = readUrlStartLevel() ?? config?.startLevel ?? 1;
  let rt = createRuntime(initialLevel);

  return createArcadeController(
    {
      gameId: 'flappybird',
      defaultSeed: 3101,
      initialLives: 1,
      onInit(ctx) {
        const startLvl = readUrlStartLevel() ?? ctx.config.startLevel ?? 1;
        rt = createRuntime(startLvl);
        const lvl = getFlappyLevelSpec(rt.levelId);
        ctx.spawnActor('bird', BIRD_X, 225, { vy: -210, w: 30, h: 24, angle: -0.2, color: lvl.birdTint });
        spawnPipeSet(ctx, rt, 580);
        spawnPipeSet(ctx, rt, 870);
        spawnPipeSet(ctx, rt, 1160);
        ctx.meta.wave = lvl.id;
        ctx.setStage(lvl.id, lvl.name, FLAPPY_LEVELS.length);
        ctx.setSecondary('Combo', `${rt.feathersCollected} pl.`);
      },
      onRestart(ctx) {
        const bird = ctx.getActors('bird')[0]?.actor;
        const lvl = getFlappyLevelSpec(rt.levelId);
        if (bird) {
          bird.y = 225;
          bird.vy = -210;
          bird.angle = -0.2;
        }
        rt.launchGrace = 1.1;
        rt.meteorActive = false;
        rt.glideActive = false;
        rt.bannerText = `NIVEL ${lvl.id} · ${lvl.name.toUpperCase()}`;
        rt.bannerSub = `Desbloqueado: ${lvl.unlockLabel} — ${lvl.unlockHint}`;
        rt.bannerTimer = 3.0;
        ctx.setStage(lvl.id, lvl.name, FLAPPY_LEVELS.length);
        ctx.setSecondary('Combo', `${rt.feathersCollected} pl.`);
      },
      onConfigChange(ctx, patch) {
        if (patch.startLevel !== undefined) {
          const requested = Math.max(1, Math.min(10, Math.round(patch.startLevel)));
          if (requested !== rt.lastStartLevelCfg) {
            rt.lastStartLevelCfg = requested;
            rt.levelId = requested;
            ctx.meta.wave = requested;
            resetLevelEntities(ctx, rt, false);
          }
        }
      },
      onStep(ctx, rawDt) {
        const bird = ctx.getActors('bird')[0]?.actor;
        if (!bird) return;

        const lvl = getFlappyLevelSpec(rt.levelId);
        const unlocked = getUnlockedSkillsForLevel(rt.levelId);

        // Smooth squash-and-stretch decay
        rt.squashX += (1 - rt.squashX) * Math.min(1, rawDt * 12);
        rt.squashY += (1 - rt.squashY) * Math.min(1, rawDt * 12);
        if (rt.bannerTimer > 0) rt.bannerTimer = Math.max(0, rt.bannerTimer - rawDt);

        if (rt.lightningAlpha > 0) rt.lightningAlpha = Math.max(0, rt.lightningAlpha - rawDt * 3.2);
        if (lvl.weather === 'storm') {
          rt.lightningTimer -= rawDt;
          if (rt.lightningTimer <= 0) {
            rt.lightningAlpha = 0.55;
            rt.lightningTimer = 2.8 + ctx.world.gameplayRandom.nextFloat() * 4.2;
          }
        }

        const baseSpeed = ctx.config.pipeSpeed && ctx.config.pipeSpeed !== 215 ? ctx.config.pipeSpeed : lvl.pipeSpeed;

        if (ctx.state === 'title') {
          bird.y = 232 + Math.sin(ctx.meta.elapsed * 3.2) * 18;
          bird.angle = Math.cos(ctx.meta.elapsed * 3.2) * 0.22;
          ctx.data.scrollX += baseSpeed * 0.5 * rawDt;
          for (const { actor } of ctx.getActors('pipe')) {
            actor.x -= baseSpeed * 0.5 * rawDt;
            if (actor.x < -80) actor.x += 870;
          }
          for (const { actor } of ctx.getActors('ring')) {
            actor.x -= baseSpeed * 0.5 * rawDt;
            if (actor.x < -80) actor.x += 870;
          }
          for (const { actor } of ctx.getActors('feather')) {
            actor.x -= baseSpeed * 0.5 * rawDt;
            if (actor.x < -80) actor.x += 870;
          }
          for (const { actor } of ctx.getActors('crystal')) {
            actor.x -= baseSpeed * 0.5 * rawDt;
            if (actor.x < -80) actor.x += 870;
          }
          return;
        }
        if (ctx.state !== 'playing') return;
        if (rt.launchGrace > 0) rt.launchGrace = Math.max(0, rt.launchGrace - rawDt);

        // ===== Active Skills =====
        // Slow-Motion Focus (hold K / X)
        const wantSlow = unlocked.has('slowmo') && (ctx.keys.has('KeyK') || ctx.keys.has('KeyX'));
        if (wantSlow && rt.energy > 4) {
          rt.slowMoActive = true;
          rt.energy = Math.max(0, rt.energy - SLOWMO_ENERGY_DRAIN_PER_SEC * rawDt);
        } else {
          rt.slowMoActive = false;
        }
        const dt = rt.slowMoActive ? rawDt * 0.45 : rawDt;

        // Dash / Sonic Burst (Shift / J / ArrowRight)
        if (rt.dashCooldown > 0) rt.dashCooldown = Math.max(0, rt.dashCooldown - rawDt);
        const wantDash =
          ctx.justPressed.has('ShiftLeft') ||
          ctx.justPressed.has('ShiftRight') ||
          ctx.justPressed.has('KeyJ') ||
          ctx.justPressed.has('ArrowRight');
        if (wantDash && unlocked.has('dash') && rt.dashCooldown <= 0 && rt.energy >= DASH_ENERGY_COST) {
          rt.dashTimer = 0.28;
          rt.dashCooldown = 0.45;
          rt.energy -= DASH_ENERGY_COST;
          bird.vy = Math.min(bird.vy, 0) * 0.25;
          rt.squashX = 1.38;
          rt.squashY = 0.72;
          ctx.vfx.setSpeedlines(0.85);
          ctx.vfx.ring(bird.x, bird.y, '#38BDF8', 56, 0.28, 3);
          ctx.vfx.burst(bird.x - 14, bird.y, '#BAE6FD', 12, {
            kind: 'spark',
            angleCenter: Math.PI,
            angleSpread: 0.9,
            speedMin: 120,
            speedMax: 300,
          });
          ctx.emitSfx('laser');
        }
        if (rt.dashTimer > 0) rt.dashTimer = Math.max(0, rt.dashTimer - rawDt);

        // Feather Shield (E / C / L)
        const wantShield =
          ctx.justPressed.has('KeyE') ||
          ctx.justPressed.has('KeyC') ||
          ctx.justPressed.has('KeyL');
        if (wantShield && unlocked.has('shield') && !rt.shieldActive && rt.energy >= SHIELD_ENERGY_COST) {
          rt.shieldActive = true;
          rt.energy -= SHIELD_ENERGY_COST;
          ctx.vfx.ring(bird.x, bird.y, '#5EEAD4', 60, 0.35, 3);
          ctx.vfx.floatText(bird.x, bird.y - 26, 'ESCUDO ACTIVO', '#5EEAD4', 0.95, 0.75);
          ctx.emitSfx('powerup');
        }

        // Passive energy regeneration
        if (!rt.slowMoActive) {
          rt.energy = Math.min(100, rt.energy + 6.5 * dt);
        }

        // Combo decay
        if (rt.comboTimer > 0) {
          rt.comboTimer = Math.max(0, rt.comboTimer - dt);
          if (rt.comboTimer <= 0) rt.comboCount = 0;
        }

        // Barrel roll visual animation
        if (rt.barrelRollTimer > 0) {
          rt.barrelRollTimer = Math.max(0, rt.barrelRollTimer - rawDt);
        }

        // Flap input
        const gravity = ctx.config.gravity && ctx.config.gravity !== 980 ? ctx.config.gravity : lvl.gravity;
        const flap = ctx.config.flapForce ?? 345;
        if (ctx.justPressed.has('Space') || ctx.justPressed.has('ArrowUp') || ctx.justPressed.has('KeyW')) {
          bird.vy = -flap;
          rt.meteorActive = false;
          rt.squashX = 0.84;
          rt.squashY = 1.22;
          ctx.vfx.burst(bird.x - 6, bird.y + 8, lvl.birdTint, 5, {
            kind: 'feather',
            angleCenter: Math.PI * 0.7,
            angleSpread: 1.4,
            speedMin: 40,
            speedMax: 120,
            maxAge: 0.45,
          });
          ctx.emitSfx('flap');
        }

        // Glide & Meteor Dive (hold ↓ / S)
        const holdDown = ctx.keys.has('ArrowDown') || ctx.keys.has('KeyS');
        rt.glideActive = unlocked.has('glide') && holdDown && bird.vy > 0 && !rt.meteorActive;
        if (unlocked.has('meteor') && holdDown && bird.vy > 210) {
          rt.meteorActive = true;
        }
        if (!holdDown && rt.meteorActive) {
          rt.meteorActive = false;
        }

        // Physics update
        const windAccel = lvl.windForce ? Math.sin(ctx.meta.elapsed * 1.15) * lvl.windForce : 0;
        const effGravity = rt.dashTimer > 0 ? 0 : rt.glideActive ? gravity * 0.28 : rt.meteorActive ? gravity * 1.75 : gravity;
        bird.vy += (effGravity + windAccel * 0.45) * dt;
        if (rt.glideActive && bird.vy > 135) bird.vy = 135;
        if (rt.meteorActive && bird.vy > 620) bird.vy = 620;
        bird.y += bird.vy * dt;
        bird.angle = Math.max(-0.55, Math.min(1.05, bird.vy / 460));

        const speed = rt.dashTimer > 0 ? baseSpeed * 2.15 : baseSpeed;
        ctx.data.scrollX += speed * dt;

        // Afterimage trail during dash/meteor/slowmo
        rt.trailTimer -= rawDt;
        if ((rt.dashTimer > 0 || rt.meteorActive || rt.slowMoActive) && rt.trailTimer <= 0) {
          rt.trailTimer = 0.032;
          ctx.vfx.trail(
            bird.x,
            bird.y,
            rt.dashTimer > 0 ? '#38BDF8' : rt.meteorActive ? '#FB923C' : '#A5B4FC',
            rt.dashTimer > 0 ? 15 : 12,
            0.22,
            bird.angle,
          );
          if (rt.dashTimer > 0) ctx.vfx.setSpeedlines(0.55);
        }

        // Ceiling clamp
        if (bird.y < 14) {
          bird.y = 14;
          bird.vy = Math.max(0, bird.vy);
        }

        // Ground collision (grace bounce on launch, shield can save!)
        if (bird.y + 12 >= FLAPPY_GROUND_Y) {
          if (rt.launchGrace > 0) {
            bird.y = FLAPPY_GROUND_Y - 18;
            bird.vy = -flap * 0.85;
            rt.squashX = 1.18;
            rt.squashY = 0.85;
            ctx.vfx.burst(bird.x, FLAPPY_GROUND_Y - 6, lvl.birdTint, 6, { kind: 'feather', speedMin: 35, speedMax: 110, maxAge: 0.4 });
          } else if (rt.shieldActive) {
            rt.shieldActive = false;
            rt.shieldUsedThisLevel = true;
            bird.y = FLAPPY_GROUND_Y - 18;
            bird.vy = -flap * 1.15;
            awardTrick(ctx, rt, 'shield_save', bird.x, bird.y);
            ctx.emitSfx('bounce');
          } else {
            ctx.vfx.burst(bird.x, FLAPPY_GROUND_Y - 6, lvl.birdTint, 22, { kind: 'feather', speedMin: 70, speedMax: 240 });
            ctx.meta.lives = 0;
            ctx.meta.shake = 0.65;
            ctx.emitSfx('crash');
            ctx.finish('defeat');
            return;
          }
        }

        // Helper for pipe damage
        const handleImpact = (x: number, y: number): boolean => {
          if (rt.dashTimer > 0) {
            // Dash grants brief phase-through grace on outer lips!
            return false;
          }
          if (rt.shieldActive) {
            rt.shieldActive = false;
            rt.shieldUsedThisLevel = true;
            bird.vy = -flap * 0.7;
            ctx.vfx.addTrauma(0.35);
            ctx.vfx.triggerHitstop(0.04);
            awardTrick(ctx, rt, 'shield_save', x, y);
            ctx.emitSfx('bounce');
            return false;
          }
          ctx.vfx.burst(bird.x, bird.y, lvl.birdTint, 24, { kind: 'feather', speedMin: 90, speedMax: 260 });
          ctx.meta.lives = 0;
          ctx.meta.shake = 0.7;
          ctx.emitSfx('crash');
          ctx.finish('defeat');
          return true;
        };

        // Update pipes
        let furthestX = 0;
        for (const { id, actor } of ctx.getActors('pipe')) {
          actor.x -= speed * dt;
          if (actor.x > furthestX) furthestX = actor.x;

          // Moving vertical pipes & timed shutters
          if (actor.extra === 1) {
            actor.y = actor.timer + Math.sin(ctx.meta.elapsed * lvl.movingPipeFreq + actor.phase) * lvl.movingPipeAmp;
            actor.y = Math.max(54, Math.min(FLAPPY_GROUND_Y - actor.h - 60, actor.y));
          } else if (actor.extra === 2) {
            const pulse = Math.sin(ctx.meta.elapsed * 2.1 + actor.phase);
            actor.h = Math.max(108, actor.hp + pulse * 26);
          }

          if (!actor.flag && actor.x + actor.w < BIRD_X) {
            actor.flag = 1;
            rt.pipesCleared += 1;
            const mult = computeComboMultiplier(rt.comboCount, unlocked.has('super_chain'));
            ctx.meta.score += 15 * mult;
            ctx.emitSfx('score');

            // Evaluate style tricks (Near Miss / Perfect Center)
            const trick = evaluatePipePassTrick(bird.y, actor.y, actor.h);
            if (trick) {
              awardTrick(ctx, rt, trick, bird.x + 12, bird.y);
            }
          }

          const hitTop = rectOverlap(bird.x - 12, bird.y - 10, 24, 20, actor.x, 0, actor.w, actor.y);
          const hitBot = rectOverlap(
            bird.x - 12,
            bird.y - 10,
            24,
            20,
            actor.x,
            actor.y + actor.h,
            actor.w,
            FLAPPY_GROUND_Y - (actor.y + actor.h),
          );
          if (hitTop || hitBot) {
            if (handleImpact(bird.x, bird.y)) return;
          }

          if (actor.x < -90) ctx.removeActor(id);
        }

        // Breakable crystal barriers
        for (const { id, actor } of ctx.getActors('crystal')) {
          actor.x -= speed * dt;
          if (actor.extra === 1) {
            actor.y = actor.timer + Math.sin(ctx.meta.elapsed * lvl.movingPipeFreq + actor.phase) * lvl.movingPipeAmp;
          }
          if (rectOverlap(bird.x - 13, bird.y - 11, 26, 22, actor.x, actor.y, actor.w, actor.h)) {
            if (rt.dashTimer > 0 || rt.meteorActive) {
              ctx.removeActor(id);
              ctx.vfx.triggerHitstop(0.045);
              ctx.vfx.addTrauma(0.32);
              ctx.vfx.flash('#7DD3FC', 0.22);
              awardTrick(ctx, rt, 'smash_crystal', actor.x + actor.w * 0.5, bird.y);
              ctx.emitSfx('heavy');
              continue;
            }
            if (handleImpact(actor.x, bird.y)) return;
            ctx.removeActor(id);
            continue;
          }
          if (actor.x < -80) ctx.removeActor(id);
        }

        // Golden turbo/trick rings
        for (const { id, actor } of ctx.getActors('ring')) {
          actor.x -= speed * dt;
          if (!actor.flag && Math.abs(actor.x - bird.x) < 22 && Math.abs(actor.y - bird.y) < actor.h * 0.55) {
            actor.flag = 1;
            if (rt.dashTimer > 0) {
              rt.barrelRollTimer = 0.45;
              awardTrick(ctx, rt, 'barrel_roll', actor.x, actor.y);
            } else if (rt.meteorActive) {
              bird.vy = -flap * 1.1;
              rt.meteorActive = false;
              awardTrick(ctx, rt, 'meteor_dive', actor.x, actor.y);
            } else {
              awardTrick(ctx, rt, 'turbo_ring', actor.x, actor.y);
            }
            ctx.emitSfx('powerup');
          }
          if (actor.x < -80) ctx.removeActor(id);
        }

        // Collectible feathers (with magnet pull from Level 6+)
        const hasMagnet = unlocked.has('magnet');
        for (const { id, actor } of ctx.getActors('feather')) {
          actor.x -= speed * dt;
          if (hasMagnet) {
            const dx = bird.x - actor.x;
            const dy = bird.y - actor.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 170 && dist > 1) {
              actor.x += (dx / dist) * 340 * dt;
              actor.y += (dy / dist) * 340 * dt;
            }
          }
          if (Math.hypot(actor.x - bird.x, actor.y - bird.y) < 24) {
            rt.feathersCollected += 1;
            ctx.meta.score += 35;
            rt.energy = Math.min(100, rt.energy + 18);
            ctx.vfx.burst(actor.x, actor.y, '#FDE047', 8, { kind: 'spark', maxAge: 0.35 });
            ctx.vfx.floatText(actor.x, actor.y - 12, '+35', '#FDE047', 0.85, 0.55);
            ctx.emitSfx('pickup');
            ctx.removeActor(id);
            continue;
          }
          if (actor.x < -60) ctx.removeActor(id);
        }

        // Spawn next pipe until targetPipes reached
        const pipesRemainingToSpawn = lvl.targetPipes - rt.pipesSpawned;
        if (pipesRemainingToSpawn > 0 && furthestX < W - 260) {
          spawnPipeSet(ctx, rt, Math.max(W + 30, furthestX + 290));
        } else if (pipesRemainingToSpawn <= 0 && rt.finalPortalX === null && rt.levelId === 10) {
          rt.finalPortalX = Math.max(W + 120, furthestX + 260);
        }

        if (rt.finalPortalX !== null) {
          rt.finalPortalX -= speed * dt;
        }

        // Check level clear
        const reachedPortal = rt.levelId === 10 && rt.finalPortalX !== null && rt.finalPortalX <= BIRD_X + 18;
        if (rt.pipesCleared >= lvl.targetPipes && (rt.levelId < 10 || reachedPortal)) {
          const stars = computeLevelStars(rt.tricksCount, rt.feathersCollected, rt.shieldUsedThisLevel);
          rt.progress = recordLevelCompletion(rt.progress, rt.levelId, stars, ctx.meta.score, rt.feathersCollected, rt.tricksCount);
          saveFlappyProgression(rt.progress);

          if (rt.levelId >= 10) {
            ctx.meta.score += 1000;
            ctx.finish('victory');
            return;
          }

          rt.levelId += 1;
          ctx.meta.wave = rt.levelId;
          resetLevelEntities(ctx, rt, true);
        }

        const activeMult = computeComboMultiplier(rt.comboCount, unlocked.has('super_chain'));
        ctx.setSecondary(
          'Combo',
          rt.comboCount > 0 ? `x${activeMult}` : `${rt.feathersCollected} pl.`,
        );
      },
      onSpawnExtra(ctx) {
        spawnPipeSet(ctx, rt, W + 40);
      },
      onHud() {
        const lvl = getFlappyLevelSpec(rt.levelId);
        return {
          wave: rt.levelId,
          stageIndex: rt.levelId,
          stageName: lvl.name,
          totalStages: FLAPPY_LEVELS.length,
          secondaryLabel: 'Combo',
          secondaryValue: rt.comboCount > 0 ? `x${computeComboMultiplier(rt.comboCount, getUnlockedSkillsForLevel(rt.levelId).has('super_chain'))}` : `${rt.feathersCollected} pl.`,
        };
      },
      onRender(ctx, g) {
        const lvl = getFlappyLevelSpec(rt.levelId);
        const unlocked = getUnlockedSkillsForLevel(rt.levelId);
        const barrelAngle = rt.barrelRollTimer > 0 ? (1 - rt.barrelRollTimer / 0.45) * Math.PI * 2 : 0;
        renderFlappyScene(g, {
          level: lvl,
          pipesCleared: rt.pipesCleared,
          scrollX: ctx.data.scrollX,
          elapsed: ctx.meta.elapsed,
          energy: rt.energy,
          dashTimer: rt.dashTimer,
          slowMoActive: rt.slowMoActive,
          shieldActive: rt.shieldActive,
          glideActive: rt.glideActive,
          meteorActive: rt.meteorActive,
          barrelRollAngle: barrelAngle,
          comboCount: rt.comboCount,
          comboMult: computeComboMultiplier(rt.comboCount, unlocked.has('super_chain')),
          comboTimer: rt.comboTimer,
          feathersCollected: rt.feathersCollected,
          tricksCount: rt.tricksCount,
          bannerText: rt.bannerText,
          bannerSub: rt.bannerSub,
          bannerTimer: rt.bannerTimer,
          windPulse: lvl.windForce,
          lightningAlpha: rt.lightningAlpha,
          squashX: rt.squashX,
          squashY: rt.squashY,
          unlocked,
          bird: ctx.getActors('bird')[0]?.actor,
          pipes: ctx.getActors('pipe'),
          rings: ctx.getActors('ring'),
          feathers: ctx.getActors('feather'),
          crystals: ctx.getActors('crystal'),
          isPlaying: ctx.state === 'playing',
          isTitle: ctx.state === 'title',
          finalPortalX: rt.finalPortalX,
        });
      },
    },
    seed,
    config,
  );
}
