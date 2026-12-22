import type { Entity } from '@tiny-aster/core';
import {
  GAME_TEMPLATES,
  type GameId,
  type GameRunState,
  type HudSnapshot,
  type SnapshotRecord,
  type StudioGameController,
} from './types';
import {
  collectEntitySummaries,
  createStudioWorld,
  makeSnapshotRecord,
  restoreWorldFromSnapshot,
  type CatalogActorComponent,
  type CatalogStateComponent,
  type MetaStateComponent,
  type StudioWorld,
} from './games/shared';
import { VfxEngine, VFX_PROFILES } from './vfxEngine';
import type { JuiceEventId } from './sharedVisuals';
import {
  JUICE_EVENT_NAME,
  bindJuiceEventBus,
  buildThemePackFromGameProfile,
  mapSfxToJuiceEvent,
  type JuiceEventPayload,
} from './juiceChannel';

export interface ArcadeGameContext {
  readonly world: StudioWorld;
  readonly meta: MetaStateComponent;
  readonly data: CatalogStateComponent;
  readonly config: Record<string, number>;
  readonly keys: Set<string>;
  readonly justPressed: Set<string>;
  readonly state: GameRunState;
  readonly pointerX: number;
  readonly pointerY: number;
  readonly vfx: VfxEngine;
  emitSfx: (name: string) => void;
  emitJuice: (
    eventId: JuiceEventId,
    x?: number,
    y?: number,
    opts?: Omit<JuiceEventPayload, 'eventId' | 'x' | 'y'>,
  ) => void;
  spawnActor: (
    kind: string,
    x: number,
    y: number,
    extra?: Partial<Omit<CatalogActorComponent, 'type' | 'kind' | 'x' | 'y'>>,
  ) => Entity;
  getActors: (kind?: string) => Array<{ id: Entity; actor: CatalogActorComponent }>;
  removeActor: (id: Entity) => void;
  finish: (outcome: 'victory' | 'defeat') => void;
  setSecondary: (label: string, value: string) => void;
  setStage: (index: number, name: string, total: number) => void;
}

export interface ArcadeGameDefinition {
  gameId: GameId;
  defaultSeed: number;
  initialLives: number;
  onInit: (ctx: ArcadeGameContext) => void;
  onStep: (ctx: ArcadeGameContext, dt: number) => void;
  onRender: (ctx: ArcadeGameContext, canvas: CanvasRenderingContext2D) => void;
  onSpawnExtra: (ctx: ArcadeGameContext) => void;
  onPointerDown?: (ctx: ArcadeGameContext, wx: number, wy: number) => void;
  onConfigChange?: (ctx: ArcadeGameContext, patch: Record<string, number>) => void;
  onRestart?: (ctx: ArcadeGameContext) => void;
  onHud?: (ctx: ArcadeGameContext) => Partial<HudSnapshot>;
}

export function createArcadeController(
  def: ArcadeGameDefinition,
  initialSeed?: number,
  initialConfig?: Record<string, number>,
): StudioGameController {
  const metaInfo = GAME_TEMPLATES[def.gameId];
  const bestKey = `tiny-aster-best-${def.gameId}`;
  let seed = initialSeed ?? def.defaultSeed;
  let config: Record<string, number> = { ...metaInfo.defaultConfig, ...(initialConfig ?? {}) };
  let state: GameRunState = 'title';
  let bestScore = readBestScore();
  let world!: StudioWorld;
  let eventBus!: ReturnType<typeof createStudioWorld>['eventBus'];
  let metaEntity: Entity = 0;
  let dataEntity: Entity = 0;
  const keys = new Set<string>();
  const justPressed = new Set<string>();
  let pointerX = metaInfo.worldWidth / 2;
  let pointerY = metaInfo.worldHeight / 2;
  let secondaryLabel = '';
  let secondaryValue = '';
  let stageIndex: number | undefined;
  let stageName: string | undefined;
  let totalStages: number | undefined;
  const vfx = new VfxEngine((initialSeed ?? def.defaultSeed) ^ 0x45d9f3b);
  const vfxProfile = VFX_PROFILES[def.gameId];
  const gameTheme = buildThemePackFromGameProfile(def.gameId);
  let unbindJuice: (() => void) | null = null;
  let juiceTestSeq = 1;
  let prevScore = 0;
  let prevLives = def.initialLives;
  let prevWave = 1;

  function readBestScore(): number {
    try {
      return Number(localStorage.getItem(bestKey) ?? '0') || 0;
    } catch {
      return 0;
    }
  }

  function saveBestScore(score: number): void {
    if (score > bestScore) {
      bestScore = score;
      try {
        localStorage.setItem(bestKey, String(bestScore));
      } catch {
        // ignore storage restrictions
      }
    }
  }

  function findCoreEntities(): void {
    const metas = world.query('MetaState');
    if (metas.length > 0) metaEntity = metas[0];
    const datas = world.query('CatalogState');
    if (datas.length > 0) dataEntity = datas[0];
  }

  function buildCtx(): ArcadeGameContext {
    const meta = world.getMutableComponent(metaEntity, 'MetaState')!;
    const data = world.getMutableComponent(dataEntity, 'CatalogState')!;
    return {
      world,
      meta,
      data,
      config,
      keys,
      justPressed,
      state,
      pointerX,
      pointerY,
      vfx,
      emitJuice(eventId, x, y, opts) {
        eventBus.emit(JUICE_EVENT_NAME, {
          eventId,
          x: x ?? metaInfo.worldWidth * 0.5,
          y: y ?? metaInfo.worldHeight * 0.5,
          entityId: opts?.entityId,
          tick: opts?.tick,
          colorOverride: opts?.colorOverride,
          label: opts?.label,
          scale: opts?.scale,
          theme: opts?.theme,
        } satisfies JuiceEventPayload);
      },
      emitSfx(name: string) {
        eventBus.emit('PlaySFX', { name });
        const mapped = mapSfxToJuiceEvent(name);
        if (mapped) {
          eventBus.emit(JUICE_EVENT_NAME, {
            eventId: mapped,
            x: metaInfo.worldWidth * 0.5,
            y: name === 'powerup' || name === 'victory' ? metaInfo.worldHeight * 0.35 : metaInfo.worldHeight * 0.5,
            entityId: metaEntity,
          } satisfies JuiceEventPayload);
        }
      },
      spawnActor(kind, x, y, extra) {
        const e = world.createEntity();
        world.addComponent(e, {
          type: 'CatalogActor',
          kind,
          x,
          y,
          vx: extra?.vx ?? 0,
          vy: extra?.vy ?? 0,
          w: extra?.w ?? 16,
          h: extra?.h ?? 16,
          hp: extra?.hp ?? 1,
          maxHp: extra?.maxHp ?? 1,
          timer: extra?.timer ?? 0,
          phase: extra?.phase ?? 0,
          angle: extra?.angle ?? 0,
          color: extra?.color ?? '#F59E0B',
          flag: extra?.flag ?? 0,
          extra: extra?.extra ?? 0,
        });
        return e;
      },
      getActors(kind) {
        const out: Array<{ id: Entity; actor: CatalogActorComponent }> = [];
        for (const id of world.query('CatalogActor')) {
          const actor = world.getMutableComponent(id, 'CatalogActor');
          if (!actor) continue;
          if (!kind || actor.kind === kind) {
            out.push({ id, actor });
          }
        }
        return out;
      },
      removeActor(id) {
        if (world.isAlive(id)) {
          world.removeEntity(id);
        }
      },
      finish(outcome) {
        meta.outcome = outcome;
        saveBestScore(meta.score);
        state = 'gameover';
        eventBus.emit('PlaySFX', { name: outcome === 'victory' ? 'victory' : 'gameover' });
      },
      setSecondary(label, value) {
        secondaryLabel = label;
        secondaryValue = value;
      },
      setStage(idx, name, total) {
        stageIndex = idx;
        stageName = name;
        totalStages = total;
      },
    };
  }

  function setupWorld(nextSeed: number): void {
    seed = nextSeed;
    unbindJuice?.();
    const created = createStudioWorld(seed);
    world = created.world;
    eventBus = created.eventBus;
    unbindJuice = bindJuiceEventBus(eventBus, vfx, () => ({
      worldSeed: seed,
      tick: world.getMutableComponent(metaEntity, 'MetaState')?.tick ?? 0,
      theme: gameTheme,
    }));
    secondaryLabel = '';
    secondaryValue = '';
    stageIndex = undefined;
    stageName = undefined;
    totalStages = undefined;
    vfx.reset();
    prevScore = 0;
    prevLives = def.initialLives;
    prevWave = 1;

    metaEntity = world.createEntity();
    world.addComponent(metaEntity, {
      type: 'MetaState',
      score: 0,
      lives: def.initialLives,
      maxLives: def.initialLives,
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

    dataEntity = world.createEntity();
    world.addComponent(dataEntity, {
      type: 'CatalogState',
      gameId: def.gameId,
      level: 1,
      gold: 0,
      graze: 0,
      laps: 0,
      maxLaps: 3,
      dashTimer: 0,
      dashCooldown: 0,
      pulseTimer: 0,
      scrollX: 0,
      spawnTimer: 0,
      bossActive: false,
      bossHp: 0,
      bossMaxHp: 0,
      extraA: 0,
      extraB: 0,
      extraC: 0,
      extraD: 0,
      gridData: '',
    });

    def.onInit(buildCtx());
  }

  function stepSimulation(rawDt: number): void {
    const ctx = buildCtx();
    if (!ctx.meta || !ctx.data) return;

    const rawClamped = Math.min(rawDt, 0.05);
    vfx.update(rawClamped);

    const timeScale = Math.max(0.25, Math.min(2, config.timeScale ?? 1));
    const dt = rawClamped * timeScale;

    if (vfx.getHitstop() > 0 && state === 'playing') {
      justPressed.clear();
      return;
    }

    ctx.meta.tick += 1;
    ctx.meta.elapsed += dt;
    if (ctx.meta.shake > 0) {
      vfx.addTrauma(ctx.meta.shake * 0.55);
      ctx.meta.shake = Math.max(0, ctx.meta.shake - dt * 2.5);
    }
    if (ctx.meta.invulnTimer > 0) ctx.meta.invulnTimer = Math.max(0, ctx.meta.invulnTimer - dt);
    if (ctx.meta.fireCooldown > 0) ctx.meta.fireCooldown = Math.max(0, ctx.meta.fireCooldown - dt);

    if (ctx.meta.hitstop > 0) {
      ctx.meta.hitstop = Math.max(0, ctx.meta.hitstop - dt);
      justPressed.clear();
      return;
    }

    def.onStep(ctx, dt);

    // Automatic reactive VFX on score, wave, and life deltas across all catalog games
    if (state === 'playing') {
      if (ctx.meta.score > prevScore) {
        const diff = ctx.meta.score - prevScore;
        vfx.triggerPulseGlow(Math.min(0.75, 0.25 + diff / 400));
        if (def.gameId !== 'flappybird' && diff >= 25) {
          vfx.floatText(
            metaInfo.worldWidth * 0.5,
            92,
            `+${diff}`,
            vfxProfile.accent,
            diff >= 150 ? 1.25 : 0.95,
            0.7,
          );
        }
      }
      if (ctx.meta.lives < prevLives) {
        eventBus.emit(JUICE_EVENT_NAME, {
          eventId: 'player_hit',
          x: metaInfo.worldWidth * 0.5,
          y: metaInfo.worldHeight * 0.5,
          entityId: metaEntity,
          colorOverride: vfxProfile.organicStyle ? vfxProfile.accent : '#F43F5E',
        } satisfies JuiceEventPayload);
      }
      if (ctx.meta.wave > prevWave && def.gameId !== 'flappybird') {
        eventBus.emit(JUICE_EVENT_NAME, {
          eventId: 'level_clear',
          x: metaInfo.worldWidth * 0.5,
          y: metaInfo.worldHeight * 0.34,
          entityId: dataEntity,
          label: `OLEADA ${ctx.meta.wave}`,
          scale: 1.25,
        } satisfies JuiceEventPayload);
      }
    }
    prevScore = ctx.meta.score;
    prevLives = ctx.meta.lives;
    prevWave = ctx.meta.wave;

    justPressed.clear();
  }

  setupWorld(seed);

  let lastTs = 0;
  let rafId = 0;
  const fixedDt = 1 / 60;
  let acc = 0;

  function loop(ts: number): void {
    if (lastTs === 0) lastTs = ts;
    const elapsed = Math.min(0.1, (ts - lastTs) / 1000);
    lastTs = ts;

    if (state === 'playing' || state === 'title') {
      acc += elapsed;
      while (acc >= fixedDt) {
        stepSimulation(fixedDt);
        acc -= fixedDt;
      }
    } else {
      vfx.update(elapsed);
    }
    rafId = window.requestAnimationFrame(loop);
  }

  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    rafId = window.requestAnimationFrame(loop);
  }

  return {
    gameId: def.gameId,
    get seed() {
      return seed;
    },
    worldWidth: metaInfo.worldWidth,
    worldHeight: metaInfo.worldHeight,

    start() {
      if (state === 'gameover') setupWorld(seed);
      state = 'playing';
      lastTs = 0;
      acc = 0;
      def.onRestart?.(buildCtx());
    },

    pause() {
      if (state === 'playing') state = 'paused';
    },

    resume() {
      if (state === 'paused') {
        state = 'playing';
        lastTs = 0;
        acc = 0;
      }
    },

    restart(newSeed?: number) {
      setupWorld(newSeed ?? seed);
      keys.clear();
      justPressed.clear();
      state = 'playing';
      lastTs = 0;
      acc = 0;
    },

    stepOnce() {
      if (state === 'title') state = 'paused';
      stepSimulation(fixedDt);
    },

    setConfig(patch: Record<string, number>) {
      config = { ...config, ...patch };
      def.onConfigChange?.(buildCtx(), patch);
    },

    getConfig() {
      return { ...config };
    },

    spawnExtra() {
      def.onSpawnExtra(buildCtx());
    },

    captureSnapshot(label?: string): SnapshotRecord {
      const meta = world.getMutableComponent(metaEntity, 'MetaState');
      return makeSnapshotRecord(world, def.gameId, meta?.tick ?? 0, label);
    },

    restoreSnapshot(record: SnapshotRecord) {
      restoreWorldFromSnapshot(world, record);
      findCoreEntities();
      const meta = world.getMutableComponent(metaEntity, 'MetaState');
      if (meta && meta.outcome !== 'none') state = 'gameover';
      else if (state === 'title') state = 'paused';
    },

    getHudSnapshot(includeEntities = false): HudSnapshot {
      const ctx = buildCtx();
      const custom = def.onHud?.(ctx) ?? {};
      return {
        state,
        score: ctx.meta?.score ?? 0,
        bestScore: Math.max(bestScore, ctx.meta?.score ?? 0),
        lives: ctx.meta?.lives ?? def.initialLives,
        maxLives: ctx.meta?.maxLives ?? def.initialLives,
        wave: ctx.meta?.wave ?? 1,
        tick: ctx.meta?.tick ?? 0,
        entityCount: world.getAllEntities().length,
        outcome: ctx.meta?.outcome ?? 'none',
        secondaryLabel: secondaryLabel || custom.secondaryLabel,
        secondaryValue: secondaryValue || custom.secondaryValue,
        stageIndex: stageIndex ?? custom.stageIndex,
        stageName: stageName ?? custom.stageName,
        totalStages: totalStages ?? custom.totalStages,
        entities: includeEntities ? collectEntitySummaries(world) : [],
      };
    },

    renderFrame(canvas: CanvasRenderingContext2D) {
      const w = metaInfo.worldWidth;
      const h = metaInfo.worldHeight;
      const shake = vfx.getShakeOffset();
      canvas.save();
      if (shake.x !== 0 || shake.y !== 0) {
        canvas.translate(shake.x, shake.y);
      }
      def.onRender(buildCtx(), canvas);
      vfx.renderAmbient(canvas, w, h, vfxProfile);
      vfx.renderWorldEffects(canvas);
      canvas.restore();
      vfx.renderScreenPostFx(canvas, w, h, vfxProfile);
    },

    handleKeyDown(code: string) {
      if (!keys.has(code)) justPressed.add(code);
      keys.add(code);
    },

    handleKeyUp(code: string) {
      keys.delete(code);
    },

    handlePointerMove(wx: number, wy: number) {
      pointerX = wx;
      pointerY = wy;
    },

    handlePointerDown(wx: number, wy: number) {
      pointerX = wx;
      pointerY = wy;
      def.onPointerDown?.(buildCtx(), wx, wy);
    },

    clearInputs() {
      keys.clear();
      justPressed.clear();
    },

    triggerJuice(eventId) {
      eventBus.emit(JUICE_EVENT_NAME, {
        eventId,
        x: metaInfo.worldWidth * 0.5,
        y: metaInfo.worldHeight * 0.5,
        entityId: 900000 + juiceTestSeq++,
        label: eventId === 'impact' ? 'IMPACTO' : eventId === 'explosion_large' ? 'EXPLOSIÓN' : eventId === 'shield_pulse' ? 'ESCUDO' : 'POWER-UP',
        scale: 0.95,
      } satisfies JuiceEventPayload);
    },

    dispose() {
      unbindJuice?.();
      unbindJuice = null;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      keys.clear();
      justPressed.clear();
    },
  };
}
