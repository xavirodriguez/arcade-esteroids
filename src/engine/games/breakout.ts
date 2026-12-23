import type { Entity } from '@tiny-aster/core';
import {
  GAME_TEMPLATES,
  type GameRunState,
  type HudSnapshot,
  type SnapshotRecord,
  type StudioGameController,
} from '../types';
import {
  collectEntitySummaries,
  createStudioWorld,
  createTransform,
  createVelocity,
  drawParticles,
  makeSnapshotRecord,
  restoreWorldFromSnapshot,
  spawnParticles,
  updateParticles,
  type MetaStateComponent,
  type StudioWorld,
} from './shared';
import {
  circleIntersectsRect,
  clamp,
  computeBrickScore,
  computePaddleBounce,
} from '../rules';
import { VfxEngine, VFX_PROFILES } from '../vfxEngine';
import type { JuiceEventId } from '../sharedVisuals';
import {
  JUICE_EVENT_NAME,
  bindJuiceEventBus,
  buildThemePackFromGameProfile,
  type JuiceEventPayload,
} from '../juiceChannel';
import { BreakoutFxBuffers } from './breakoutFx';
import {
  renderBreakoutScene,
  type BreakoutRenderBall,
  type BreakoutRenderBrick,
  type BreakoutRenderPowerUp,
} from './breakoutRenderer';

const META = GAME_TEMPLATES.breakout;
const BEST_KEY = 'tiny-aster-best-breakout';
const ROW_COLORS = ['#F43F5E', '#FB923C', '#F59E0B', '#10B981', '#38BDF8', '#818CF8', '#A78BFA'];

export function createBreakoutGame(initialSeed = 2026, initialConfig?: Record<string, number>): StudioGameController {
  let seed = initialSeed;
  let config: Record<string, number> = { ...META.defaultConfig, ...(initialConfig ?? {}) };
  let state: GameRunState = 'title';
  let bestScore = readBestScore();
  let world!: StudioWorld;
  let eventBus!: ReturnType<typeof createStudioWorld>['eventBus'];
  let metaEntity: Entity = 0;
  let paddleEntity: Entity = 0;
  let pointerX: number | null = null;
  const keys = new Set<string>();
  const vfx = new VfxEngine(initialSeed ^ 0x1b873593);
  const fx = new BreakoutFxBuffers();
  const vfxProfile = VFX_PROFILES.breakout;
  const gameTheme = buildThemePackFromGameProfile('breakout');
  let unbindJuice: (() => void) | null = null;
  let juiceTestSeq = 1;

  function emitJuice(eventId: JuiceEventId, x: number, y: number, opts?: Omit<JuiceEventPayload, 'eventId' | 'x' | 'y'>): void {
    eventBus.emit(JUICE_EVENT_NAME, { eventId, x, y, ...opts } satisfies JuiceEventPayload);
  }

  function readBestScore(): number {
    try { return Number(localStorage.getItem(BEST_KEY) ?? '0') || 0; } catch { return 0; }
  }

  function saveBestScore(score: number): void {
    if (score > bestScore) {
      bestScore = score;
      try { localStorage.setItem(BEST_KEY, String(bestScore)); } catch { /* ignore */ }
    }
  }

  function buildBricks(waveNum: number): void {
    const rows = Math.round(clamp(config.brickRows, 3, 7));
    const cols = 10;
    const gap = 8;
    const padX = 52;
    const brickW = (META.worldWidth - padX * 2 - gap * (cols - 1)) / cols;
    const brickH = 22;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const bx = padX + c * (brickW + gap) + brickW / 2;
        const by = 74 + r * (brickH + gap) + brickH / 2;
        const maxHp = r === 0 && waveNum >= 2 ? 2 : r < 2 && waveNum >= 3 ? 2 : 1;
        const e = world.createEntity();
        world.addComponent(e, createTransform(bx, by));
        world.addComponent(e, { type: 'Role', label: 'bloque', color: ROW_COLORS[r % ROW_COLORS.length] });
        world.addComponent(e, { type: 'BoxGeom', width: brickW, height: brickH });
        world.addComponent(e, { type: 'BrickData', row: r, col: c, totalRows: rows });
        world.addComponent(e, { type: 'Life', hp: maxHp, maxHp, flashTimer: 0 });
      }
    }
  }

  function spawnBall(stuck = false): void {
    const pt = world.getComponent(paddleEntity, 'Transform');
    const x = pt ? pt.x : META.worldWidth / 2;
    const y = pt ? pt.y - 22 : META.worldHeight - 70;
    const rng = world.gameplayRandom;
    const vel = computePaddleBounce(config.ballSpeed, (rng.nextFloat() - 0.5) * 0.7, 'up', Math.PI / 4);
    const e = world.createEntity();
    world.addComponent(e, createTransform(x, y));
    world.addComponent(e, createVelocity(vel.vx, vel.vy));
    world.addComponent(e, { type: 'Role', label: 'bola', color: '#F8FAFC' });
    world.addComponent(e, { type: 'CircleGeom', radius: 7.5 });
    world.addComponent(e, { type: 'BallData', stuck, trail: [] });
  }

  function spawnPowerUp(x: number, y: number): void {
    const rng = world.gameplayRandom;
    const roll = rng.nextFloat();
    const kind = roll < 0.45 ? 'multiball' : roll < 0.85 ? 'wide' : 'life';
    const color = kind === 'multiball' ? '#38BDF8' : kind === 'wide' ? '#F59E0B' : '#10B981';
    const e = world.createEntity();
    world.addComponent(e, createTransform(x, y));
    world.addComponent(e, createVelocity(0, 145));
    world.addComponent(e, { type: 'Role', label: `bonus_${kind}`, color });
    world.addComponent(e, { type: 'BoxGeom', width: 26, height: 14 });
    world.addComponent(e, { type: 'PowerUpData', kind });
  }

  function initWorld(newSeed: number): void {
    seed = newSeed;
    unbindJuice?.();
    const created = createStudioWorld(seed);
    world = created.world;
    eventBus = created.eventBus;
    unbindJuice = bindJuiceEventBus(eventBus, vfx, () => ({
      worldSeed: seed,
      tick: world.getMutableComponent(metaEntity, 'MetaState')?.tick ?? 0,
      theme: gameTheme,
    }));
    vfx.reset();
    fx.reset();
    world.setResource('ScreenConfig', { width: META.worldWidth, height: META.worldHeight });
    world.setResource('GameConfig', { ...config });

    metaEntity = world.createEntity();
    world.addComponent(metaEntity, {
      type: 'MetaState',
      score: 0,
      lives: 3,
      maxLives: 3,
      wave: 1,
      tick: 0,
      outcome: 'none',
      combo: 0,
      secondaryValue: 0,
      enemyDir: 1,
      enemyFireTimer: 0,
      respawnTimer: 0,
      invulnTimer: 0,
      fireCooldown: 0,
      bonusTimer: 0,
      hitstop: 0,
      shake: 0,
      elapsed: 0,
      aiTargetY: 0,
    });

    paddleEntity = world.createEntity();
    world.addComponent(paddleEntity, createTransform(META.worldWidth / 2, META.worldHeight - 40));
    world.addComponent(paddleEntity, createVelocity(0, 0));
    world.addComponent(paddleEntity, { type: 'Role', label: 'paleta', color: '#38BDF8' });
    world.addComponent(paddleEntity, { type: 'BoxGeom', width: config.paddleWidth, height: 14 });
    world.addComponent(paddleEntity, { type: 'PaddleData', side: 'bottom', lastVy: 0 });

    buildBricks(1);
    spawnBall(false);
    pointerX = null;
    keys.clear();
  }

  function getMeta(): MetaStateComponent {
    return world.getMutableComponent(metaEntity, 'MetaState')!;
  }

  function resolveHandles(): void {
    const metas = world.query('MetaState');
    if (metas.length > 0) metaEntity = metas[0];
    const paddles = world.query('PaddleData');
    if (paddles.length > 0) paddleEntity = paddles[0];
  }

  function stepSimulation(rawDt: number): void {
    const dt = Math.min(rawDt, 0.05) * config.timeScale;
    const meta = getMeta();
    if (!meta) return;
    meta.tick += 1;
    meta.elapsed += dt;
    vfx.update(Math.min(rawDt, 0.05));
    fx.update(Math.min(rawDt, 0.05));
    meta.shake = Math.max(0, meta.shake - rawDt * 3);
    if (meta.bonusTimer > 0) meta.bonusTimer = Math.max(0, meta.bonusTimer - dt);

    const pt = world.getMutableComponent(paddleEntity, 'Transform');
    const pb = world.getMutableComponent(paddleEntity, 'BoxGeom');
    if (pb) {
      pb.width = config.paddleWidth + (meta.bonusTimer > 0 ? 44 : 0);
    }

    const halfW = (pb?.width ?? config.paddleWidth) / 2;
    const balls = [...world.query('BallData', 'Transform', 'Velocity', 'CircleGeom')];
    const attract = state === 'title';

    if (pt) {
      if (attract && balls.length > 0) {
        const bt = world.getMutableComponent(balls[0], 'Transform');
        if (bt) {
          const diff = bt.x - pt.x;
          pt.x = clamp(pt.x + clamp(diff, -config.paddleSpeed * 0.85 * dt, config.paddleSpeed * 0.85 * dt), halfW + 10, META.worldWidth - halfW - 10);
        }
      } else if (keys.has('ArrowLeft') || keys.has('KeyA')) {
        pointerX = null;
        pt.x = clamp(pt.x - config.paddleSpeed * dt, halfW + 10, META.worldWidth - halfW - 10);
      } else if (keys.has('ArrowRight') || keys.has('KeyD')) {
        pointerX = null;
        pt.x = clamp(pt.x + config.paddleSpeed * dt, halfW + 10, META.worldWidth - halfW - 10);
      } else if (pointerX !== null) {
        const diff = pointerX - pt.x;
        pt.x = clamp(pt.x + diff * Math.min(1, dt * 18), halfW + 10, META.worldWidth - halfW - 10);
      }
    }

    // Update powerups
    for (const p of [...world.query('PowerUpData', 'Transform', 'Velocity', 'BoxGeom')]) {
      const pwt = world.getMutableComponent(p, 'Transform');
      const pwv = world.getMutableComponent(p, 'Velocity');
      const pwd = world.getMutableComponent(p, 'PowerUpData');
      if (!pwt || !pwv || !pwd) continue;
      pwt.y += pwv.vy * dt;
      if (pwt.y > META.worldHeight + 20) {
        world.removeEntity(p);
        continue;
      }
      if (pt && pb && Math.abs(pwt.x - pt.x) < halfW + 14 && Math.abs(pwt.y - pt.y) < 16) {
        world.removeEntity(p);
        eventBus.emit('PlaySFX', { name: 'powerup' });
        fx.pushRipple(pwt.x, pwt.y, pwd.kind === 'multiball' ? '#38BDF8' : pwd.kind === 'wide' ? '#F59E0B' : '#10B981', 165);
        emitJuice('powerup', pwt.x, pwt.y, {
          entityId: p,
          label: pwd.kind === 'multiball' ? 'MULTIBOLA' : pwd.kind === 'wide' ? 'PALETA+' : '+1 VIDA',
          scale: 0.9,
        });
        if (pwd.kind === 'multiball') {
          spawnBall(false);
        } else if (pwd.kind === 'wide') {
          meta.bonusTimer = 8;
        } else if (pwd.kind === 'life') {
          meta.lives = Math.min(5, meta.lives + 1);
        }
      }
    }

    // Update balls
    for (const b of balls) {
      const bt = world.getMutableComponent(b, 'Transform');
      const bv = world.getMutableComponent(b, 'Velocity');
      const bg = world.getMutableComponent(b, 'CircleGeom');
      const bd = world.getMutableComponent(b, 'BallData');
      if (!bt || !bv || !bg || !bd) continue;

      if (bd.stuck && pt) {
        bt.x = pt.x;
        bt.y = pt.y - 20;
        if (keys.has('Space')) {
          bd.stuck = false;
          const vel = computePaddleBounce(config.ballSpeed, (world.gameplayRandom.nextFloat() - 0.5) * 0.5, 'up');
          bv.vx = vel.vx;
          bv.vy = vel.vy;
          eventBus.emit('PlaySFX', { name: 'bounce' });
        }
        continue;
      }

      bd.trail.push({ x: bt.x, y: bt.y });
      if (bd.trail.length > 12) bd.trail.shift();

      bt.x += bv.vx * dt;
      bt.y += bv.vy * dt;

      if (bt.x - bg.radius < 10) {
        bt.x = 10 + bg.radius;
        bv.vx = Math.abs(bv.vx);
        fx.squashBall(b, Math.PI * 0.5);
        fx.pushBounceRing(10, bt.y, 0, '#38BDF8', 22);
        eventBus.emit('PlaySFX', { name: 'bounce' });
      } else if (bt.x + bg.radius > META.worldWidth - 10) {
        bt.x = META.worldWidth - 10 - bg.radius;
        bv.vx = -Math.abs(bv.vx);
        fx.squashBall(b, Math.PI * 0.5);
        fx.pushBounceRing(META.worldWidth - 10, bt.y, Math.PI, '#38BDF8', 22);
        eventBus.emit('PlaySFX', { name: 'bounce' });
      }
      if (bt.y - bg.radius < 10) {
        bt.y = 10 + bg.radius;
        bv.vy = Math.abs(bv.vy);
        fx.squashBall(b, 0);
        fx.pushBounceRing(bt.x, 10, Math.PI * 0.5, '#38BDF8', 22);
        eventBus.emit('PlaySFX', { name: 'bounce' });
      }

      // Paddle bounce
      if (pt && pb && bv.vy > 0) {
        const hit = circleIntersectsRect(bt.x, bt.y, bg.radius, pt.x - halfW, pt.y - pb.height / 2, pb.width, pb.height);
        if (hit.hit) {
          const offset = (bt.x - pt.x) / halfW;
          const spd = Math.max(config.ballSpeed, Math.hypot(bv.vx, bv.vy));
          const next = computePaddleBounce(spd, offset, 'up', Math.PI / 3);
          bv.vx = next.vx;
          bv.vy = next.vy;
          bt.y = pt.y - pb.height / 2 - bg.radius - 1;
          meta.combo = 0;
          fx.paddleSquash = 1;
          fx.squashBall(b, 0);
          fx.pushBounceRing(bt.x, pt.y - pb.height / 2, -Math.PI * 0.5, meta.bonusTimer > 0 ? '#F59E0B' : '#38BDF8', 28);
          spawnParticles(world, bt.x, bt.y, '#38BDF8', 5, 40, 120, 0.25);
          eventBus.emit('PlaySFX', { name: 'bounce' });
        }
      }

      // Brick collisions
      const bricks = [...world.query('BrickData', 'Transform', 'BoxGeom', 'Life', 'Role')];
      for (const br of bricks) {
        const brt = world.getMutableComponent(br, 'Transform');
        const brb = world.getMutableComponent(br, 'BoxGeom');
        const brd = world.getMutableComponent(br, 'BrickData');
        const life = world.getMutableComponent(br, 'Life');
        const role = world.getMutableComponent(br, 'Role');
        if (!brt || !brb || !brd || !life || !role) continue;
        const hit = circleIntersectsRect(
          bt.x,
          bt.y,
          bg.radius,
          brt.x - brb.width / 2,
          brt.y - brb.height / 2,
          brb.width,
          brb.height,
        );
        if (hit.hit) {
          bt.x += hit.nx * hit.overlap;
          bt.y += hit.ny * hit.overlap;
          if (Math.abs(hit.nx) > Math.abs(hit.ny)) bv.vx = -bv.vx;
          else bv.vy = -bv.vy;

          life.hp -= 1;
          life.flashTimer = 0.08;
          fx.squashBall(b, Math.atan2(hit.ny, hit.nx) + Math.PI * 0.5);
          fx.pushBounceRing(bt.x, bt.y, Math.atan2(hit.ny, hit.nx), role.color, 26);
          if (life.hp <= 0) {
            world.removeEntity(br);
            fx.spawnBrickShards(brt.x, brt.y, brb.width, brb.height, role.color, br + meta.tick);
            fx.pushRipple(brt.x, brt.y, role.color, 138);
            fx.pushDecal(brt.x, brt.y, role.color, 34);
            if (!attract) {
              meta.combo += 1;
              meta.score += computeBrickScore(brd.row, brd.totalRows, meta.combo);
              saveBestScore(meta.score);
              if (world.gameplayRandom.nextFloat() < 0.16) {
                spawnPowerUp(brt.x, brt.y);
              }
            }
            eventBus.emit('PlaySFX', { name: 'hit' });
            emitJuice('explosion_small', brt.x, brt.y, {
              entityId: br,
              colorOverride: role.color,
              label: meta.combo >= 3 ? `x${meta.combo}` : undefined,
              scale: 0.85,
            });
          } else {
            eventBus.emit('PlaySFX', { name: 'bounce' });
            emitJuice('impact', brt.x, brt.y, { entityId: br, colorOverride: role.color });
          }
          break;
        }
      }

      // Fell below
      if (bt.y > META.worldHeight + 20) {
        world.removeEntity(b);
        if (!attract && world.query('BallData').length === 0) {
          meta.lives -= 1;
          meta.combo = 0;
          emitJuice('player_hit', bt.x, META.worldHeight - 28, { entityId: b, colorOverride: '#F43F5E' });
          eventBus.emit('PlaySFX', { name: 'hurt' });
          if (meta.lives <= 0) {
            meta.outcome = 'defeat';
            state = 'gameover';
            eventBus.emit('PlaySFX', { name: 'gameover' });
          } else {
            spawnBall(true);
          }
        } else if (attract && world.query('BallData').length === 0) {
          spawnBall(false);
        }
      }
    }

    // Brick flash cooldown
    for (const br of world.query('BrickData', 'Life')) {
      const life = world.getMutableComponent(br, 'Life');
      if (life && life.flashTimer > 0) life.flashTimer = Math.max(0, life.flashTimer - dt);
    }

    // Wave clear
    if (!attract && state === 'playing' && world.query('BrickData').length === 0) {
      meta.wave += 1;
      meta.score += 300;
      saveBestScore(meta.score);
      buildBricks(meta.wave);
      fx.triggerWaveReveal();
      fx.pushRipple(META.worldWidth * 0.5, META.worldHeight * 0.36, '#38BDF8', 290);
      emitJuice('level_clear', META.worldWidth * 0.5, META.worldHeight * 0.36, {
        label: `OLEADA ${meta.wave}`,
        scale: 1.2,
      });
      eventBus.emit('PlaySFX', { name: 'victory' });
    }

    updateParticles(world, dt);
  }

  initWorld(initialSeed);

  return {
    gameId: 'breakout',
    get seed() { return seed; },
    worldWidth: META.worldWidth,
    worldHeight: META.worldHeight,
    start() {
      initWorld(seed);
      state = 'playing';
      eventBus.emit('PlaySFX', { name: 'start' });
    },
    pause() {
      if (state === 'playing') {
        state = 'paused';
        keys.clear();
        eventBus.emit('PlaySFX', { name: 'pause' });
      }
    },
    resume() { if (state === 'paused') state = 'playing'; },
    restart(newSeed?: number) {
      initWorld(newSeed ?? seed);
      state = 'playing';
      eventBus.emit('PlaySFX', { name: 'start' });
    },
    stepOnce() {
      if (state === 'paused' || state === 'title') {
        const prev = state;
        state = 'playing';
        stepSimulation(1 / 60);
        state = prev;
      }
    },
    setConfig(patch: Record<string, number>) {
      const rowsChanged = patch.brickRows !== undefined && Math.round(patch.brickRows) !== Math.round(config.brickRows);
      config = { ...config, ...patch };
      world.setResource('GameConfig', { ...config });
      if (rowsChanged && state !== 'playing') {
        for (const br of [...world.query('BrickData')]) world.removeEntity(br);
        buildBricks(getMeta()?.wave ?? 1);
      }
    },
    getConfig() { return { ...config }; },
    spawnExtra() {
      spawnBall(false);
      eventBus.emit('PlaySFX', { name: 'powerup' });
    },
    captureSnapshot(label?: string): SnapshotRecord {
      return makeSnapshotRecord(world, 'breakout', getMeta()?.tick ?? 0, label);
    },
    restoreSnapshot(record: SnapshotRecord) {
      restoreWorldFromSnapshot(world, record);
      resolveHandles();
      if (getMeta()?.outcome === 'none' && state === 'gameover') state = 'paused';
      eventBus.emit('PlaySFX', { name: 'powerup' });
    },
    getHudSnapshot(includeEntities = false): HudSnapshot {
      const meta = getMeta();
      return {
        state,
        score: meta?.score ?? 0,
        bestScore,
        lives: meta?.lives ?? 0,
        maxLives: meta?.maxLives ?? 3,
        wave: meta?.wave ?? 1,
        tick: meta?.tick ?? 0,
        entityCount: world.getAllEntities().length,
        outcome: meta?.outcome ?? 'none',
        secondaryLabel: 'Bloques',
        secondaryValue: String(world.query('BrickData').length),
        entities: includeEntities ? collectEntitySummaries(world) : [],
      };
    },
    renderFrame(ctx: CanvasRenderingContext2D) {
      if (state === 'playing' || state === 'title') stepSimulation(1 / 60);
      else {
        vfx.update(1 / 60);
        fx.update(1 / 60);
      }
      const meta = getMeta();
      const shake = vfx.getShakeOffset();

      ctx.save();
      if (shake.x !== 0 || shake.y !== 0) {
        ctx.translate(shake.x, shake.y);
      }

      const bricks: BreakoutRenderBrick[] = [];
      for (const br of world.query('BrickData', 'Transform', 'BoxGeom', 'Life', 'Role')) {
        const t = world.getMutableComponent(br, 'Transform');
        const b = world.getMutableComponent(br, 'BoxGeom');
        const d = world.getMutableComponent(br, 'BrickData');
        const r = world.getMutableComponent(br, 'Role');
        const l = world.getMutableComponent(br, 'Life');
        if (!t || !b || !d || !r || !l) continue;
        bricks.push({
          id: br,
          x: t.x,
          y: t.y,
          w: b.width,
          h: b.height,
          row: d.row,
          col: d.col,
          hp: l.hp,
          maxHp: l.maxHp,
          color: r.color,
          flashTimer: l.flashTimer,
        });
      }

      const powerUps: BreakoutRenderPowerUp[] = [];
      for (const p of world.query('PowerUpData', 'Transform', 'BoxGeom', 'Role')) {
        const t = world.getMutableComponent(p, 'Transform');
        const b = world.getMutableComponent(p, 'BoxGeom');
        const r = world.getMutableComponent(p, 'Role');
        const d = world.getMutableComponent(p, 'PowerUpData');
        if (!t || !b || !r || !d) continue;
        powerUps.push({ x: t.x, y: t.y, w: b.width, h: b.height, kind: d.kind, color: r.color });
      }

      const pt = world.getMutableComponent(paddleEntity, 'Transform');
      const pb = world.getMutableComponent(paddleEntity, 'BoxGeom');

      const balls: BreakoutRenderBall[] = [];
      for (const b of world.query('BallData', 'Transform', 'Velocity', 'CircleGeom')) {
        const bd = world.getComponent(b, 'BallData');
        const bt = world.getComponent(b, 'Transform');
        const bv = world.getComponent(b, 'Velocity');
        const bg = world.getComponent(b, 'CircleGeom');
        if (!bd || !bt || !bv || !bg) continue;
        balls.push({
          id: b,
          x: bt.x,
          y: bt.y,
          radius: bg.radius,
          vx: bv.vx,
          vy: bv.vy,
          stuck: bd.stuck,
          trail: bd.trail,
        });
      }

      renderBreakoutScene(ctx, {
        width: META.worldWidth,
        height: META.worldHeight,
        elapsed: meta?.elapsed ?? 0,
        wave: meta?.wave ?? 1,
        combo: meta?.combo ?? 0,
        bonusTimer: meta?.bonusTimer ?? 0,
        isTitle: state === 'title',
        isPlaying: state === 'playing',
        paddle: pt && pb ? { x: pt.x, y: pt.y, w: pb.width, h: pb.height } : null,
        bricks,
        powerUps,
        balls,
        fx,
      });

      drawParticles(world, ctx);
      vfx.renderAmbient(ctx, META.worldWidth, META.worldHeight, vfxProfile);
      vfx.renderWorldEffects(ctx);
      ctx.restore();
      vfx.renderScreenPostFx(ctx, META.worldWidth, META.worldHeight, vfxProfile);
    },
    handleKeyDown(code: string) { keys.add(code); },
    handleKeyUp(code: string) { keys.delete(code); },
    handlePointerMove(wx: number) { pointerX = wx; },
    clearInputs() { keys.clear(); },
    triggerJuice(eventId) {
      emitJuice(eventId, META.worldWidth * 0.5, META.worldHeight * 0.5, {
        entityId: 900000 + juiceTestSeq++,
        label: eventId === 'impact' ? 'IMPACTO' : eventId === 'explosion_large' ? 'EXPLOSIÓN' : eventId === 'shield_pulse' ? 'ESCUDO' : 'POWER-UP',
        scale: 0.95,
      });
    },
    dispose() {
      unbindJuice?.();
      unbindJuice = null;
      keys.clear();
      world.clear();
    },
  };
}
