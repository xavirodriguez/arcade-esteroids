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
  drawSubtleArenaGrid,
  makeSnapshotRecord,
  restoreWorldFromSnapshot,
  spawnParticles,
  updateParticles,
  type MetaStateComponent,
  type StudioWorld,
} from './shared';
import { clamp, computePaddleBounce } from '../rules';
import { VfxEngine, VFX_PROFILES } from '../vfxEngine';
import type { JuiceEventId } from '../sharedVisuals';
import {
  JUICE_EVENT_NAME,
  bindJuiceEventBus,
  buildThemePackFromGameProfile,
  type JuiceEventPayload,
} from '../juiceChannel';

const META = GAME_TEMPLATES.pong;
const BEST_KEY = 'tiny-aster-best-pong';
const WIN_SCORE = 7;

export function createPongGame(initialSeed = 1337, initialConfig?: Record<string, number>): StudioGameController {
  let seed = initialSeed;
  let config: Record<string, number> = { ...META.defaultConfig, ...(initialConfig ?? {}) };
  let state: GameRunState = 'title';
  let bestScore = readBestScore();
  let world!: StudioWorld;
  let eventBus!: ReturnType<typeof createStudioWorld>['eventBus'];
  let metaEntity: Entity = 0;
  let leftPaddle: Entity = 0;
  let rightPaddle: Entity = 0;
  let pointerY: number | null = null;
  const keys = new Set<string>();
  const vfx = new VfxEngine(initialSeed ^ 0x3c6ef372);
  const vfxProfile = VFX_PROFILES.pong;
  const gameTheme = buildThemePackFromGameProfile('pong');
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

  function spawnBall(direction?: 'left' | 'right'): void {
    const rng = world.gameplayRandom;
    const dir = direction ?? (rng.nextFloat() > 0.5 ? 'right' : 'left');
    const offset = (rng.nextFloat() - 0.5) * 0.7;
    const vel = computePaddleBounce(config.ballSpeed, offset, dir, Math.PI / 5);
    const e = world.createEntity();
    world.addComponent(e, createTransform(META.worldWidth / 2, META.worldHeight / 2));
    world.addComponent(e, createVelocity(vel.vx, vel.vy));
    world.addComponent(e, { type: 'Role', label: 'bola', color: '#F0F3F7' });
    world.addComponent(e, { type: 'CircleGeom', radius: 8 });
    world.addComponent(e, { type: 'BallData', stuck: false, trail: [] });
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
    world.setResource('ScreenConfig', { width: META.worldWidth, height: META.worldHeight });
    world.setResource('GameConfig', { ...config });

    metaEntity = world.createEntity();
    world.addComponent(metaEntity, {
      type: 'MetaState',
      score: 0,
      lives: WIN_SCORE,
      maxLives: WIN_SCORE,
      wave: 1,
      tick: 0,
      outcome: 'none',
      combo: 0,
      secondaryValue: 0, // IA score
      enemyDir: 1,
      enemyFireTimer: 0,
      respawnTimer: 0,
      invulnTimer: 0,
      fireCooldown: 0,
      bonusTimer: 0,
      hitstop: 0,
      shake: 0,
      elapsed: 0,
      aiTargetY: META.worldHeight / 2,
    });

    leftPaddle = world.createEntity();
    world.addComponent(leftPaddle, createTransform(40, META.worldHeight / 2));
    world.addComponent(leftPaddle, createVelocity(0, 0));
    world.addComponent(leftPaddle, { type: 'Role', label: 'paleta_jugador', color: '#10B981' });
    world.addComponent(leftPaddle, { type: 'BoxGeom', width: 14, height: config.paddleHeight });
    world.addComponent(leftPaddle, { type: 'PaddleData', side: 'left', lastVy: 0 });

    rightPaddle = world.createEntity();
    world.addComponent(rightPaddle, createTransform(META.worldWidth - 40, META.worldHeight / 2));
    world.addComponent(rightPaddle, createVelocity(0, 0));
    world.addComponent(rightPaddle, { type: 'Role', label: 'paleta_ia', color: '#F59E0B' });
    world.addComponent(rightPaddle, { type: 'BoxGeom', width: 14, height: config.paddleHeight });
    world.addComponent(rightPaddle, { type: 'PaddleData', side: 'right', lastVy: 0 });

    spawnBall();
    pointerY = null;
    keys.clear();
  }

  function getMeta(): MetaStateComponent {
    return world.getMutableComponent(metaEntity, 'MetaState')!;
  }

  function resolveHandles(): void {
    const metas = world.query('MetaState');
    if (metas.length > 0) metaEntity = metas[0];
    const paddles = world.query('PaddleData');
    for (const p of paddles) {
      const pd = world.getMutableComponent(p, 'PaddleData');
      if (pd?.side === 'left') leftPaddle = p;
      if (pd?.side === 'right') rightPaddle = p;
    }
  }

  function syncPaddleSizes(): void {
    for (const p of world.query('PaddleData', 'BoxGeom')) {
      const bg = world.getMutableComponent(p, 'BoxGeom');
      if (bg) bg.height = config.paddleHeight;
    }
  }

  function stepSimulation(rawDt: number): void {
    const dt = Math.min(rawDt, 0.05) * config.timeScale;
    const meta = getMeta();
    if (!meta) return;
    meta.tick += 1;
    meta.elapsed += dt;
    vfx.update(Math.min(rawDt, 0.05));
    meta.shake = Math.max(0, meta.shake - rawDt * 3.2);
    syncPaddleSizes();

    const halfH = config.paddleHeight / 2;
    const lt = world.getMutableComponent(leftPaddle, 'Transform');
    const lv = world.getMutableComponent(leftPaddle, 'Velocity');
    const rt = world.getMutableComponent(rightPaddle, 'Transform');
    const rv = world.getMutableComponent(rightPaddle, 'Velocity');
    const attract = state === 'title';

    // Choose nearest ball for AI
    const balls = [...world.query('BallData', 'Transform', 'Velocity', 'CircleGeom')];
    const targetBall = balls[0];
    const targetBallT = targetBall ? world.getMutableComponent(targetBall, 'Transform') : undefined;

    const twoPlayer = (config.twoPlayer ?? 0) >= 1 && !attract;

    if (lt && lv) {
      const prevY = lt.y;
      if (attract && targetBallT) {
        const diff = targetBallT.y - lt.y;
        lt.y = clamp(lt.y + clamp(diff, -config.paddleSpeed * 0.75 * dt, config.paddleSpeed * 0.75 * dt), halfH + 14, META.worldHeight - halfH - 14);
      } else if (keys.has('KeyW') || (!twoPlayer && keys.has('ArrowUp'))) {
        pointerY = null;
        lt.y = clamp(lt.y - config.paddleSpeed * dt, halfH + 14, META.worldHeight - halfH - 14);
      } else if (keys.has('KeyS') || (!twoPlayer && keys.has('ArrowDown'))) {
        pointerY = null;
        lt.y = clamp(lt.y + config.paddleSpeed * dt, halfH + 14, META.worldHeight - halfH - 14);
      } else if (!twoPlayer && pointerY !== null) {
        const diff = pointerY - lt.y;
        lt.y = clamp(lt.y + diff * Math.min(1, dt * 16), halfH + 14, META.worldHeight - halfH - 14);
      }
      lv.vy = (lt.y - prevY) / Math.max(0.001, dt);
    }

    if (rt && rv) {
      const prevY = rt.y;
      if (twoPlayer) {
        if (keys.has('ArrowUp')) {
          rt.y = clamp(rt.y - config.paddleSpeed * dt, halfH + 14, META.worldHeight - halfH - 14);
        } else if (keys.has('ArrowDown')) {
          rt.y = clamp(rt.y + config.paddleSpeed * dt, halfH + 14, META.worldHeight - halfH - 14);
        }
      } else if (targetBallT) {
        const aiMaxSpeed = config.paddleSpeed * (0.45 + config.aiSkill * 0.6);
        const diff = targetBallT.y - rt.y;
        rt.y = clamp(rt.y + clamp(diff, -aiMaxSpeed * dt, aiMaxSpeed * dt), halfH + 14, META.worldHeight - halfH - 14);
      }
      rv.vy = (rt.y - prevY) / Math.max(0.001, dt);
    }

    for (const b of balls) {
      const bt = world.getMutableComponent(b, 'Transform');
      const bv = world.getMutableComponent(b, 'Velocity');
      const bg = world.getMutableComponent(b, 'CircleGeom');
      const bd = world.getMutableComponent(b, 'BallData');
      if (!bt || !bv || !bg || !bd) continue;

      bd.trail.push({ x: bt.x, y: bt.y });
      if (bd.trail.length > 9) bd.trail.shift();

      bt.x += bv.vx * dt;
      bt.y += bv.vy * dt;

      // Wall bounce
      if (bt.y - bg.radius < 10) {
        bt.y = 10 + bg.radius;
        bv.vy = Math.abs(bv.vy);
        eventBus.emit('PlaySFX', { name: 'bounce' });
      } else if (bt.y + bg.radius > META.worldHeight - 10) {
        bt.y = META.worldHeight - 10 - bg.radius;
        bv.vy = -Math.abs(bv.vy);
        eventBus.emit('PlaySFX', { name: 'bounce' });
      }

      // Paddle collisions
      if (lt && lv && bv.vx < 0) {
        const withinY = Math.abs(bt.y - lt.y) <= halfH + bg.radius;
        if (withinY && bt.x - bg.radius <= lt.x + 7 && bt.x > lt.x - 12) {
          const offset = (bt.y - lt.y) / halfH;
          const speed = Math.min(640, Math.hypot(bv.vx, bv.vy) * 1.04);
          const next = computePaddleBounce(speed, offset, 'right', Math.PI / 3.2);
          bv.vx = next.vx;
          bv.vy = next.vy + lv.vy * 0.12;
          bt.x = lt.x + 7 + bg.radius;
          emitJuice('impact', bt.x, bt.y, { entityId: leftPaddle, colorOverride: '#10B981' });
          eventBus.emit('PlaySFX', { name: 'hit' });
        }
      }

      if (rt && rv && bv.vx > 0) {
        const withinY = Math.abs(bt.y - rt.y) <= halfH + bg.radius;
        if (withinY && bt.x + bg.radius >= rt.x - 7 && bt.x < rt.x + 12) {
          const offset = (bt.y - rt.y) / halfH;
          const speed = Math.min(640, Math.hypot(bv.vx, bv.vy) * 1.04);
          const next = computePaddleBounce(speed, offset, 'left', Math.PI / 3.2);
          bv.vx = next.vx;
          bv.vy = next.vy + rv.vy * 0.12;
          bt.x = rt.x - 7 - bg.radius;
          emitJuice('impact', bt.x, bt.y, { entityId: rightPaddle, colorOverride: '#F59E0B' });
          eventBus.emit('PlaySFX', { name: 'hit' });
        }
      }

      // Scoring
      if (bt.x < -20 || bt.x > META.worldWidth + 20) {
        const playerScored = bt.x > META.worldWidth + 20;
        world.removeEntity(b);
        if (!attract) {
          if (playerScored) {
            meta.score += 1;
            saveBestScore(meta.score);
            emitJuice('combo_up', META.worldWidth - 40, bt.y, { entityId: b, colorOverride: '#10B981', label: '+1' });
            eventBus.emit('PlaySFX', { name: 'score' });
          } else {
            meta.secondaryValue += 1;
            emitJuice('player_hit', 40, bt.y, { entityId: b, colorOverride: '#F43F5E' });
            eventBus.emit('PlaySFX', { name: 'hurt' });
          }
          if (meta.score >= WIN_SCORE || meta.secondaryValue >= WIN_SCORE) {
            meta.outcome = meta.score >= WIN_SCORE ? 'victory' : 'defeat';
            state = 'gameover';
            if (meta.outcome === 'victory') {
              emitJuice('level_clear', META.worldWidth * 0.5, META.worldHeight * 0.45, { label: 'VICTORIA', scale: 1.25 });
            }
            eventBus.emit('PlaySFX', { name: meta.outcome === 'victory' ? 'victory' : 'gameover' });
            continue;
          }
        }
        if (world.query('BallData').length === 0) {
          spawnBall(playerScored ? 'left' : 'right');
        }
      }
    }

    updateParticles(world, dt);
  }

  initWorld(initialSeed);

  return {
    gameId: 'pong',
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
      config = { ...config, ...patch };
      world.setResource('GameConfig', { ...config });
      syncPaddleSizes();
    },
    getConfig() { return { ...config }; },
    spawnExtra() {
      spawnBall();
      eventBus.emit('PlaySFX', { name: 'powerup' });
    },
    captureSnapshot(label?: string): SnapshotRecord {
      return makeSnapshotRecord(world, 'pong', getMeta()?.tick ?? 0, label);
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
        lives: WIN_SCORE - (meta?.secondaryValue ?? 0),
        maxLives: WIN_SCORE,
        wave: 1,
        tick: meta?.tick ?? 0,
        entityCount: world.getAllEntities().length,
        outcome: meta?.outcome ?? 'none',
        secondaryLabel: 'IA',
        secondaryValue: String(meta?.secondaryValue ?? 0),
        entities: includeEntities ? collectEntitySummaries(world) : [],
      };
    },
    renderFrame(ctx: CanvasRenderingContext2D) {
      if (state === 'playing' || state === 'title') stepSimulation(1 / 60);
      else vfx.update(1 / 60);
      const meta = getMeta();
      const shake = vfx.getShakeOffset();

      ctx.save();
      if (shake.x !== 0 || shake.y !== 0) {
        ctx.translate(shake.x, shake.y);
      }

      drawSubtleArenaGrid(ctx, META.worldWidth, META.worldHeight, META.accent);

      // Center court line
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 10]);
      ctx.beginPath();
      ctx.moveTo(META.worldWidth / 2, 16);
      ctx.lineTo(META.worldWidth / 2, META.worldHeight - 16);
      ctx.stroke();
      ctx.setLineDash([]);

      // Big subtle score numbers in court
      ctx.fillStyle = 'rgba(240, 243, 247, 0.12)';
      ctx.font = '700 72px "Bricolage Grotesque", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(meta?.score ?? 0), META.worldWidth * 0.32, 98);
      ctx.fillText(String(meta?.secondaryValue ?? 0), META.worldWidth * 0.68, 98);

      // Paddles
      for (const p of world.query('PaddleData', 'Transform', 'BoxGeom', 'Role')) {
        const pt = world.getMutableComponent(p, 'Transform');
        const pb = world.getMutableComponent(p, 'BoxGeom');
        const pr = world.getMutableComponent(p, 'Role');
        if (!pt || !pb || !pr) continue;
        ctx.fillStyle = pr.color;
        ctx.beginPath();
        ctx.roundRect(pt.x - pb.width / 2, pt.y - pb.height / 2, pb.width, pb.height, 4);
        ctx.fill();
      }

      // Balls & trails
      for (const b of world.query('BallData', 'Transform', 'CircleGeom')) {
        const bd = world.getMutableComponent(b, 'BallData');
        const bt = world.getMutableComponent(b, 'Transform');
        const bg = world.getMutableComponent(b, 'CircleGeom');
        if (!bd || !bt || !bg) continue;
        for (let i = 0; i < bd.trail.length; i++) {
          const p = bd.trail[i];
          const alpha = ((i + 1) / bd.trail.length) * 0.25;
          ctx.fillStyle = `rgba(240, 243, 247, ${alpha})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, bg.radius * (0.45 + (i / bd.trail.length) * 0.45), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#F8FAFC';
        ctx.beginPath();
        ctx.arc(bt.x, bt.y, bg.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      drawParticles(world, ctx);
      vfx.renderAmbient(ctx, META.worldWidth, META.worldHeight, vfxProfile);
      vfx.renderWorldEffects(ctx);
      ctx.restore();
      vfx.renderScreenPostFx(ctx, META.worldWidth, META.worldHeight, vfxProfile);
    },
    handleKeyDown(code: string) { keys.add(code); },
    handleKeyUp(code: string) { keys.delete(code); },
    handlePointerMove(_wx: number, wy: number) { pointerY = wy; },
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
