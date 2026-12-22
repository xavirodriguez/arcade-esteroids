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
import { circleIntersectsRect, clamp } from '../rules';
import { VfxEngine, VFX_PROFILES } from '../vfxEngine';
import type { JuiceEventId } from '../sharedVisuals';
import {
  JUICE_EVENT_NAME,
  bindJuiceEventBus,
  buildThemePackFromGameProfile,
  type JuiceEventPayload,
} from '../juiceChannel';

const META = GAME_TEMPLATES.invaders;
const BEST_KEY = 'tiny-aster-best-invaders';

export function createInvadersGame(initialSeed = 8080, initialConfig?: Record<string, number>): StudioGameController {
  let seed = initialSeed;
  let config: Record<string, number> = { ...META.defaultConfig, ...(initialConfig ?? {}) };
  let state: GameRunState = 'title';
  let bestScore = readBestScore();
  let world!: StudioWorld;
  let eventBus!: ReturnType<typeof createStudioWorld>['eventBus'];
  let metaEntity: Entity = 0;
  let playerEntity: Entity = 0;
  const keys = new Set<string>();
  const vfx = new VfxEngine(initialSeed ^ 0x2c1b3c6d);
  const vfxProfile = VFX_PROFILES.invaders;
  const gameTheme = buildThemePackFromGameProfile('invaders');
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

  function spawnWave(waveNum: number): void {
    const rows = Math.min(4, 3 + (waveNum > 2 ? 1 : 0));
    const cols = 9;
    const gapX = 64;
    const gapY = 48;
    const startX = (META.worldWidth - (cols - 1) * gapX) / 2;
    const startY = 82;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const kind = r === 0 ? 'heavy' : r === 1 ? 'striker' : 'scout';
        const color = kind === 'heavy' ? '#F43F5E' : kind === 'striker' ? '#F59E0B' : '#38BDF8';
        const e = world.createEntity();
        world.addComponent(e, createTransform(startX + c * gapX, startY + r * gapY));
        world.addComponent(e, createVelocity(0, 0));
        world.addComponent(e, { type: 'Role', label: `invasor_${kind}`, color });
        world.addComponent(e, { type: 'BoxGeom', width: 32, height: 22 });
        world.addComponent(e, { type: 'InvaderData', row: r, col: c, kind, telegraph: 0 });
        world.addComponent(e, { type: 'Life', hp: kind === 'heavy' && waveNum > 1 ? 2 : 1, maxHp: kind === 'heavy' && waveNum > 1 ? 2 : 1, flashTimer: 0 });
      }
    }
  }

  function spawnExtraInvader(): void {
    const rng = world.gameplayRandom;
    const x = 100 + rng.nextFloat() * (META.worldWidth - 200);
    const e = world.createEntity();
    world.addComponent(e, createTransform(x, 66));
    world.addComponent(e, createVelocity(0, 0));
    world.addComponent(e, { type: 'Role', label: 'invasor_heavy', color: '#F43F5E' });
    world.addComponent(e, { type: 'BoxGeom', width: 32, height: 22 });
    world.addComponent(e, { type: 'InvaderData', row: 0, col: 0, kind: 'heavy', telegraph: 0 });
    world.addComponent(e, { type: 'Life', hp: 2, maxHp: 2, flashTimer: 0 });
  }

  function buildShields(): void {
    const count = 4;
    const spacing = META.worldWidth / (count + 1);
    for (let i = 0; i < count; i++) {
      const e = world.createEntity();
      world.addComponent(e, createTransform(spacing * (i + 1), META.worldHeight - 108));
      world.addComponent(e, { type: 'Role', label: 'escudo', color: '#10B981' });
      world.addComponent(e, { type: 'BoxGeom', width: 64, height: 18 });
      world.addComponent(e, { type: 'Life', hp: 6, maxHp: 6, flashTimer: 0 });
    }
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
      lives: 3,
      maxLives: 3,
      wave: 1,
      tick: 0,
      outcome: 'none',
      combo: 0,
      secondaryValue: 0,
      enemyDir: 1,
      enemyFireTimer: config.fireInterval,
      respawnTimer: 0,
      invulnTimer: 0,
      fireCooldown: 0,
      bonusTimer: 0,
      hitstop: 0,
      shake: 0,
      elapsed: 0,
      aiTargetY: 0,
    });

    playerEntity = world.createEntity();
    world.addComponent(playerEntity, createTransform(META.worldWidth / 2, META.worldHeight - 42));
    world.addComponent(playerEntity, createVelocity(0, 0));
    world.addComponent(playerEntity, { type: 'Role', label: 'nave_jugador', color: '#F0F3F7' });
    world.addComponent(playerEntity, { type: 'BoxGeom', width: 34, height: 18 });

    buildShields();
    spawnWave(1);
    keys.clear();
  }

  function getMeta(): MetaStateComponent {
    return world.getMutableComponent(metaEntity, 'MetaState')!;
  }

  function resolveHandles(): void {
    const metas = world.query('MetaState');
    if (metas.length > 0) metaEntity = metas[0];
    const players = world.query('Role').filter((e) => world.getMutableComponent(e, 'Role')?.label === 'nave_jugador');
    playerEntity = players[0] ?? 0;
  }

  function firePlayer(meta: MetaStateComponent): void {
    if (!playerEntity || meta.fireCooldown > 0) return;
    const pt = world.getMutableComponent(playerEntity, 'Transform');
    if (!pt) return;
    meta.fireCooldown = 0.24;
    const e = world.createEntity();
    world.addComponent(e, createTransform(pt.x, pt.y - 16));
    world.addComponent(e, createVelocity(0, -config.bulletSpeed));
    world.addComponent(e, { type: 'Role', label: 'laser_jugador', color: '#FDE68A' });
    world.addComponent(e, { type: 'CircleGeom', radius: 3.5 });
    world.addComponent(e, { type: 'BulletData', owner: 'player', age: 0, maxAge: 2 });
    eventBus.emit('PlaySFX', { name: 'laser' });
  }

  function stepSimulation(rawDt: number): void {
    const dt = Math.min(rawDt, 0.05) * config.timeScale;
    const meta = getMeta();
    if (!meta) return;
    meta.tick += 1;
    meta.elapsed += dt;
    vfx.update(Math.min(rawDt, 0.05));
    meta.shake = Math.max(0, meta.shake - rawDt * 3);
    if (vfx.getHitstop() > 0 && state === 'playing') {
      updateParticles(world, rawDt * 0.35);
      return;
    }
    if (meta.hitstop > 0) {
      meta.hitstop = Math.max(0, meta.hitstop - rawDt);
      updateParticles(world, rawDt * 0.35);
      return;
    }

    if (meta.fireCooldown > 0) meta.fireCooldown -= dt;
    if (meta.invulnTimer > 0) meta.invulnTimer -= dt;
    const attract = state === 'title';

    const pt = playerEntity ? world.getMutableComponent(playerEntity, 'Transform') : undefined;
    if (pt) {
      if (attract) {
        pt.x = META.worldWidth / 2 + Math.sin(meta.elapsed * 0.9) * 180;
      } else {
        if (keys.has('ArrowLeft') || keys.has('KeyA')) pt.x -= config.playerSpeed * dt;
        if (keys.has('ArrowRight') || keys.has('KeyD')) pt.x += config.playerSpeed * dt;
        pt.x = clamp(pt.x, 34, META.worldWidth - 34);
        if (keys.has('Space')) firePlayer(meta);
      }
    }

    // Move invaders as formation
    const invaders = [...world.query('InvaderData', 'Transform', 'BoxGeom')];
    const speedBoost = 1 + (meta.wave - 1) * 0.14 + Math.max(0, (36 - invaders.length) * 0.028);
    let hitEdge = false;
    for (const inv of invaders) {
      const it = world.getMutableComponent(inv, 'Transform');
      if (!it) continue;
      it.x += meta.enemyDir * config.enemySpeed * speedBoost * dt;
      if (it.x < 36 || it.x > META.worldWidth - 36) hitEdge = true;
    }
    if (hitEdge) {
      meta.enemyDir *= -1;
      for (const inv of invaders) {
        const it = world.getMutableComponent(inv, 'Transform');
        if (!it) continue;
        it.x = clamp(it.x, 38, META.worldWidth - 38);
        if (!attract) it.y += 16;
        if (!attract && it.y > META.worldHeight - 126) {
          meta.outcome = 'defeat';
          state = 'gameover';
          eventBus.emit('PlaySFX', { name: 'gameover' });
        }
      }
    }

    // Enemy telegraphed fire
    if (!attract && invaders.length > 0) {
      meta.enemyFireTimer -= dt;
      if (meta.enemyFireTimer <= 0) {
        meta.enemyFireTimer = Math.max(0.35, config.fireInterval - (meta.wave - 1) * 0.08);
        const shooter = invaders[world.gameplayRandom.nextInt(0, invaders.length)];
        const d = world.getMutableComponent(shooter, 'InvaderData');
        if (d) d.telegraph = 0.42;
      }

      for (const inv of invaders) {
        const d = world.getMutableComponent(inv, 'InvaderData');
        const it = world.getMutableComponent(inv, 'Transform');
        if (!d || !it || d.telegraph <= 0) continue;
        d.telegraph -= dt;
        if (d.telegraph <= 0) {
          const b = world.createEntity();
          world.addComponent(b, createTransform(it.x, it.y + 14));
          world.addComponent(b, createVelocity(0, 260 + meta.wave * 18));
          world.addComponent(b, { type: 'Role', label: 'plasma_enemigo', color: '#F43F5E' });
          world.addComponent(b, { type: 'CircleGeom', radius: 4.5 });
          world.addComponent(b, { type: 'BulletData', owner: 'enemy', age: 0, maxAge: 3 });
        }
      }
    }

    // Update bullets
    const bullets = [...world.query('BulletData', 'Transform', 'Velocity', 'CircleGeom')];
    for (const b of bullets) {
      const bd = world.getMutableComponent(b, 'BulletData');
      const bt = world.getMutableComponent(b, 'Transform');
      const bv = world.getMutableComponent(b, 'Velocity');
      const bg = world.getMutableComponent(b, 'CircleGeom');
      if (!bd || !bt || !bv || !bg) continue;
      bt.y += bv.vy * dt;
      bd.age += dt;
      if (bt.y < -12 || bt.y > META.worldHeight + 12 || bd.age > bd.maxAge) {
        world.removeEntity(b);
        continue;
      }

      // Hit shields
      const shields = [...world.query('Role', 'Transform', 'BoxGeom', 'Life')].filter(
        (e) => world.getMutableComponent(e, 'Role')?.label === 'escudo',
      );
      let consumed = false;
      for (const sh of shields) {
        const st = world.getMutableComponent(sh, 'Transform');
        const sb = world.getMutableComponent(sh, 'BoxGeom');
        const sl = world.getMutableComponent(sh, 'Life');
        if (!st || !sb || !sl) continue;
        if (circleIntersectsRect(bt.x, bt.y, bg.radius, st.x - sb.width / 2, st.y - sb.height / 2, sb.width, sb.height).hit) {
          world.removeEntity(b);
          consumed = true;
          sl.hp -= 1;
          emitJuice('shield_pulse', bt.x, bt.y, { entityId: sh, colorOverride: '#10B981' });
          if (sl.hp <= 0) world.removeEntity(sh);
          eventBus.emit('PlaySFX', { name: 'bounce' });
          break;
        }
      }
      if (consumed) continue;

      if (bd.owner === 'player') {
        for (const inv of [...world.query('InvaderData', 'Transform', 'BoxGeom', 'Life', 'Role')]) {
          const it = world.getMutableComponent(inv, 'Transform');
          const ib = world.getMutableComponent(inv, 'BoxGeom');
          const il = world.getMutableComponent(inv, 'Life');
          const ir = world.getMutableComponent(inv, 'Role');
          const idata = world.getMutableComponent(inv, 'InvaderData');
          if (!it || !ib || !il || !ir || !idata) continue;
          if (circleIntersectsRect(bt.x, bt.y, bg.radius, it.x - ib.width / 2, it.y - ib.height / 2, ib.width, ib.height).hit) {
            world.removeEntity(b);
            il.hp -= 1;
            il.flashTimer = 0.08;
            if (il.hp <= 0) {
              world.removeEntity(inv);
              meta.score += idata.kind === 'heavy' ? 150 : idata.kind === 'striker' ? 100 : 50;
              saveBestScore(meta.score);
              eventBus.emit('PlaySFX', { name: 'explosion' });
              emitJuice(idata.kind === 'heavy' ? 'explosion_large' : 'explosion_small', it.x, it.y, {
                entityId: inv,
                colorOverride: ir.color,
              });
            } else {
              emitJuice('impact', it.x, it.y, { entityId: inv, colorOverride: ir.color });
              eventBus.emit('PlaySFX', { name: 'hit' });
            }
            break;
          }
        }
      } else if (!attract && pt && meta.invulnTimer <= 0) {
        if (circleIntersectsRect(bt.x, bt.y, bg.radius, pt.x - 16, pt.y - 9, 32, 18).hit) {
          world.removeEntity(b);
          meta.lives -= 1;
          meta.invulnTimer = 1.6;
          emitJuice('player_hit', pt.x, pt.y, { entityId: playerEntity, colorOverride: '#F43F5E' });
          eventBus.emit('PlaySFX', { name: 'hurt' });
          if (meta.lives <= 0) {
            meta.outcome = 'defeat';
            state = 'gameover';
            eventBus.emit('PlaySFX', { name: 'gameover' });
          }
        }
      }
    }

    // Flash decay
    for (const e of world.query('Life')) {
      const l = world.getMutableComponent(e, 'Life');
      if (l && l.flashTimer > 0) l.flashTimer = Math.max(0, l.flashTimer - dt);
    }

    // Wave cleared
    if (!attract && state === 'playing' && world.query('InvaderData').length === 0) {
      meta.wave += 1;
      meta.score += 300;
      saveBestScore(meta.score);
      spawnWave(meta.wave);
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
    gameId: 'invaders',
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
    },
    getConfig() { return { ...config }; },
    spawnExtra() {
      spawnExtraInvader();
      eventBus.emit('PlaySFX', { name: 'powerup' });
    },
    captureSnapshot(label?: string): SnapshotRecord {
      return makeSnapshotRecord(world, 'invaders', getMeta()?.tick ?? 0, label);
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
        secondaryLabel: 'Invasores',
        secondaryValue: String(world.query('InvaderData').length),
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

      // Shields
      for (const sh of world.query('Role', 'Transform', 'BoxGeom', 'Life')) {
        const r = world.getMutableComponent(sh, 'Role');
        if (r?.label !== 'escudo') continue;
        const t = world.getMutableComponent(sh, 'Transform');
        const b = world.getMutableComponent(sh, 'BoxGeom');
        const l = world.getMutableComponent(sh, 'Life');
        if (!t || !b || !l) continue;
        ctx.globalAlpha = 0.3 + (l.hp / l.maxHp) * 0.7;
        ctx.fillStyle = '#10B981';
        ctx.beginPath();
        ctx.roundRect(t.x - b.width / 2, t.y - b.height / 2, b.width, b.height, 4);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      // Invaders
      for (const inv of world.query('InvaderData', 'Transform', 'BoxGeom', 'Life', 'Role')) {
        const t = world.getMutableComponent(inv, 'Transform');
        const b = world.getMutableComponent(inv, 'BoxGeom');
        const r = world.getMutableComponent(inv, 'Role');
        const l = world.getMutableComponent(inv, 'Life');
        const d = world.getMutableComponent(inv, 'InvaderData');
        if (!t || !b || !r || !l || !d) continue;

        ctx.fillStyle = l.flashTimer > 0 ? '#FFFFFF' : d.telegraph > 0 ? '#FDE68A' : r.color;
        const x = t.x - b.width / 2;
        const y = t.y - b.height / 2;
        ctx.beginPath();
        ctx.roundRect(x, y, b.width, b.height - 4, 4);
        ctx.fill();
        // Silhouette notches
        ctx.fillRect(x + 4, y + b.height - 5, 6, 5);
        ctx.fillRect(x + b.width - 10, y + b.height - 5, 6, 5);
        // Eyes
        ctx.fillStyle = '#090C11';
        ctx.fillRect(x + 7, y + 6, 5, 5);
        ctx.fillRect(x + b.width - 12, y + 6, 5, 5);
        // Telegraph ring
        if (d.telegraph > 0) {
          ctx.strokeStyle = '#FDE68A';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(t.x, t.y + 14, 5 + (0.42 - d.telegraph) * 14, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Player ship
      const pt = playerEntity ? world.getComponent(playerEntity, 'Transform') : undefined;
      const blink = meta && meta.invulnTimer > 0 && Math.floor(meta.invulnTimer * 12) % 2 === 0;
      if (pt && !blink) {
        ctx.fillStyle = '#F0F3F7';
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y - 12);
        ctx.lineTo(pt.x + 17, pt.y + 8);
        ctx.lineTo(pt.x - 17, pt.y + 8);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#F43F5E';
        ctx.fillRect(pt.x - 3, pt.y - 12, 6, 6);
      }

      // Bullets
      for (const b of world.query('BulletData', 'Transform', 'Role')) {
        const bt = world.getComponent(b, 'Transform');
        const bd = world.getComponent(b, 'BulletData');
        const br = world.getComponent(b, 'Role');
        if (!bt || !bd || !br) continue;
        ctx.fillStyle = br.color;
        if (bd.owner === 'player') {
          ctx.fillRect(bt.x - 2, bt.y - 8, 4, 14);
        } else {
          ctx.beginPath();
          ctx.arc(bt.x, bt.y, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      drawParticles(world, ctx);
      vfx.renderAmbient(ctx, META.worldWidth, META.worldHeight, vfxProfile);
      vfx.renderWorldEffects(ctx);
      ctx.restore();
      vfx.renderScreenPostFx(ctx, META.worldWidth, META.worldHeight, vfxProfile);
    },
    handleKeyDown(code: string) { keys.add(code); },
    handleKeyUp(code: string) { keys.delete(code); },
    handlePointerMove() {},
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
