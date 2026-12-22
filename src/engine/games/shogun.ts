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
  makeSnapshotRecord,
  restoreWorldFromSnapshot,
  type MetaStateComponent,
  type RoadObstacleComponent,
  type ShogunStateComponent,
  type StudioWorld,
} from './shared';
import {
  SHOGUN_BIOMES,
  SHOGUN_SEG_LENGTH,
  SHOGUN_TOTAL_SEGMENTS,
  SHOGUN_VIEW_HEIGHT,
  SHOGUN_VIEW_WIDTH,
  buildShogunTrack,
  checkRoadObstacleCollision,
  computeCentrifugalPush,
  computeHorseAccel,
  formatShogunTimer,
  getBiomeForSegment,
  type ShogunSegment,
} from '../shogunRules';
import { renderShogunWorld } from './shogunRenderer';
import { VfxEngine, VFX_PROFILES } from '../vfxEngine';
import type { JuiceEventId } from '../sharedVisuals';
import {
  JUICE_EVENT_NAME,
  bindJuiceEventBus,
  buildThemePackFromGameProfile,
  type JuiceEventPayload,
} from '../juiceChannel';

const META = GAME_TEMPLATES.shogun;
const BEST_KEY = 'tiny-aster-best-shogun';
const FINISH_Z = (SHOGUN_TOTAL_SEGMENTS - 25) * SHOGUN_SEG_LENGTH;
const INITIAL_TIME = 78;
const CHECKPOINT_BONUS_SEC = 18;
const BASE_TRAFFIC_COUNT = 20;

export function createShogunGame(
  initialSeed = 1600,
  initialConfig?: Record<string, number>,
): StudioGameController {
  let seed = initialSeed;
  const urlBiome = (() => {
    if (typeof window === 'undefined') return undefined;
    const raw = new URLSearchParams(window.location.search).get('biome');
    if (raw === null) return undefined;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? Math.max(0, Math.min(SHOGUN_BIOMES.length - 1, Math.round(parsed))) : undefined;
  })();
  let config: Record<string, number> = {
    ...META.defaultConfig,
    ...(initialConfig ?? {}),
    ...(urlBiome !== undefined ? { startBiome: urlBiome } : {}),
  };
  let state: GameRunState = 'title';
  let bestScore = readBestScore();
  let world!: StudioWorld;
  let eventBus!: ReturnType<typeof createStudioWorld>['eventBus'];
  let metaEntity: Entity = 0;
  let shogunEntity: Entity = 0;
  let fugitiveEntity: Entity = 0;
  const track: ShogunSegment[] = buildShogunTrack();
  const keys = new Set<string>();
  const justPressed = new Set<string>();
  const vfx = new VfxEngine(initialSeed ^ 0x510e527f);
  const vfxProfile = VFX_PROFILES.shogun;
  const gameTheme = buildThemePackFromGameProfile('shogun');
  let unbindJuice: (() => void) | null = null;
  let juiceTestSeq = 1;

  function emitJuice(eventId: JuiceEventId, x: number, y: number, opts?: Omit<JuiceEventPayload, 'eventId' | 'x' | 'y'>): void {
    eventBus.emit(JUICE_EVENT_NAME, { eventId, x, y, ...opts } satisfies JuiceEventPayload);
  }

  function readBestScore(): number {
    try {
      return Number(localStorage.getItem(BEST_KEY) ?? '0') || 0;
    } catch {
      return 0;
    }
  }

  function saveBestScore(score: number): void {
    if (score > bestScore) {
      bestScore = score;
      try {
        localStorage.setItem(BEST_KEY, String(bestScore));
      } catch {
        // ignore storage restrictions
      }
    }
  }

  function emitSfx(name: string): void {
    eventBus.emit('PlaySFX', { name });
  }

  function pickObstacleSpec(): {
    kind: 'cart' | 'walker' | 'merchant';
    laneX: number;
    speed: number;
    halfWidth: number;
    variant: number;
    walkDir: number;
  } {
    const rng = world.gameplayRandom;
    const roll = rng.nextFloat();
    if (roll < 0.5) {
      // Peasant wooden cart loaded with rice sacks or sake barrels
      const laneChoices = [-0.62, -0.22, 0.22, 0.62];
      const laneX = laneChoices[Math.floor(rng.nextFloat() * laneChoices.length)];
      return {
        kind: 'cart',
        laneX,
        speed: 950 + rng.nextFloat() * 750,
        halfWidth: 0.25,
        variant: Math.floor(rng.nextFloat() * 4),
        walkDir: 0,
      };
    }
    const kind: 'walker' | 'merchant' = roll < 0.78 ? 'walker' : 'merchant';
    const side = rng.nextFloat() < 0.5 ? -1 : 1;
    const laneX = side * (0.48 + rng.nextFloat() * 0.42);
    return {
      kind,
      laneX,
      speed: 260 + rng.nextFloat() * 380,
      halfWidth: 0.14,
      variant: Math.floor(rng.nextFloat() * 4),
      walkDir: -side * (0.35 + rng.nextFloat() * 0.4),
    };
  }

  function spawnObstacleEntity(z: number, forceCart = false): Entity {
    const rng = world.gameplayRandom;
    const spec = pickObstacleSpec();
    if (forceCart) {
      spec.kind = 'cart';
      spec.halfWidth = 0.25;
      spec.speed = 900 + rng.nextFloat() * 650;
      spec.laneX = (rng.nextFloat() - 0.5) * 1.15;
    }
    const e = world.createEntity();
    world.addComponent(e, {
      type: 'RoadObstacle',
      kind: spec.kind,
      laneX: spec.laneX,
      z,
      speed: spec.speed,
      halfWidth: spec.halfWidth,
      variant: spec.variant,
      passed: false,
      walkDir: spec.walkDir,
    });
    return e;
  }

  function desiredTrafficCount(): number {
    const density = Math.max(0.4, Math.min(2.0, config.trafficDensity ?? 1));
    return Math.round(BASE_TRAFFIC_COUNT * density);
  }

  function syncTrafficDensity(): void {
    const obstacles = [...world.query('RoadObstacle')].filter((id) => {
      const obs = world.getMutableComponent(id, 'RoadObstacle');
      return obs && obs.kind !== 'fugitive';
    });
    const target = desiredTrafficCount();
    const shogun = shogunEntity ? world.getMutableComponent(shogunEntity, 'ShogunState') : undefined;
    const baseZ = shogun?.playerZ ?? 0;

    if (obstacles.length < target) {
      for (let i = obstacles.length; i < target; i++) {
        const ahead = baseZ + 2800 + world.gameplayRandom.nextFloat() * 24000;
        if (ahead < FINISH_Z - 600) {
          spawnObstacleEntity(ahead);
        }
      }
    } else if (obstacles.length > target) {
      const excess = obstacles.length - target;
      for (let i = 0; i < excess; i++) {
        world.removeEntity(obstacles[i]);
      }
    }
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
    vfx.reset();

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

    const startBiomeIdx = Math.max(0, Math.min(SHOGUN_BIOMES.length - 1, Math.round(config.startBiome ?? 0)));
    const startBiomeSpec = SHOGUN_BIOMES[startBiomeIdx];
    const startZ = startBiomeSpec.startSeg * SHOGUN_SEG_LENGTH;
    const initialFugitiveZ = Math.min(FINISH_Z - 400, startZ + 16500);
    shogunEntity = world.createEntity();
    world.addComponent(shogunEntity, {
      type: 'ShogunState',
      playerZ: startZ,
      playerX: 0,
      speed: 2800,
      maxSpeed: config.maxSpeed ?? 8800,
      stamina: 100,
      boostTimer: 0,
      steer: 0,
      lean: 0,
      gallopPhase: 0,
      hoofAccum: 0,
      timeLeft: INITIAL_TIME,
      fugitiveZ: initialFugitiveZ,
      fugitiveX: 0.12,
      fugitiveSpeed: config.fugitiveSpeed ?? 6400,
      biomeIndex: startBiomeSpec.index,
      lastCheckpoint: startBiomeSpec.index,
      bannerText: startBiomeSpec.name,
      bannerTimer: 2.0,
      hitCooldown: 0,
      dustAccum: 0,
      caught: false,
      dodgedCount: 0,
    });

    fugitiveEntity = world.createEntity();
    world.addComponent(fugitiveEntity, {
      type: 'RoadObstacle',
      kind: 'fugitive',
      laneX: 0.12,
      z: initialFugitiveZ,
      speed: config.fugitiveSpeed ?? 6400,
      halfWidth: 0.22,
      variant: 0,
      passed: false,
      walkDir: 0,
    });

    // Populate initial deterministic road traffic with readable weaving lanes
    const count = desiredTrafficCount();
    const spacing = 1750;
    for (let i = 0; i < count; i++) {
      const z = startZ + 4200 + i * spacing + world.gameplayRandom.nextFloat() * 720;
      if (z < FINISH_Z - 600) {
        spawnObstacleEntity(z);
      }
    }
  }

  function findEntities(): void {
    const metas = world.query('MetaState');
    if (metas.length > 0) metaEntity = metas[0];
    const shoguns = world.query('ShogunState');
    if (shoguns.length > 0) shogunEntity = shoguns[0];
    const obsList = world.query('RoadObstacle');
    for (const id of obsList) {
      const obs = world.getMutableComponent(id, 'RoadObstacle');
      if (obs && obs.kind === 'fugitive') {
        fugitiveEntity = id;
        break;
      }
    }
  }

  function getMeta(): MetaStateComponent | undefined {
    return world.getMutableComponent(metaEntity, 'MetaState');
  }

  function getShogun(): ShogunStateComponent | undefined {
    return world.getMutableComponent(shogunEntity, 'ShogunState');
  }

  function stepSimulation(rawDt: number): void {
    const meta = getMeta();
    const shogun = getShogun();
    if (!meta || !shogun) return;

    const timeScale = Math.max(0.25, Math.min(2, config.timeScale ?? 1));
    const dt = Math.min(rawDt, 0.05) * timeScale;

    meta.tick += 1;
    meta.elapsed += dt;
    vfx.update(Math.min(rawDt, 0.05));
    if (meta.shake > 0) meta.shake = Math.max(0, meta.shake - dt * 2.2);

    if (vfx.getHitstop() > 0 && state === 'playing') {
      return;
    }
    if (meta.hitstop > 0) {
      meta.hitstop = Math.max(0, meta.hitstop - dt);
      return;
    }

    const attractMode = state === 'title';

    shogun.maxSpeed = config.maxSpeed ?? 8800;
    shogun.fugitiveSpeed = config.fugitiveSpeed ?? 6400;
    const curveFactor = config.curveFactor ?? 1;

    if (shogun.hitCooldown > 0) shogun.hitCooldown = Math.max(0, shogun.hitCooldown - dt);
    if (shogun.bannerTimer > 0) shogun.bannerTimer = Math.max(0, shogun.bannerTimer - dt);

    const segIdx = Math.floor(shogun.playerZ / SHOGUN_SEG_LENGTH) % track.length;
    const curSeg = track[segIdx] ?? track[0];
    const scaledCurve = curSeg.curve * curveFactor;

    let throttle = false;
    let brake = false;
    let steerInput = 0;
    let wantBoost = false;

    if (attractMode) {
      // Exhilarating auto-gallop preview through the medieval forest on title screen
      throttle = true;
      steerInput = Math.sin(meta.elapsed * 0.7) * 0.28 + scaledCurve * 0.14;
      steerInput = Math.max(-0.8, Math.min(0.8, steerInput));
      shogun.speed = Math.min(shogun.maxSpeed * 0.56, Math.max(shogun.speed, 3800));
    } else if (state === 'playing') {
      const left = keys.has('ArrowLeft') || keys.has('KeyA');
      const right = keys.has('ArrowRight') || keys.has('KeyD');
      throttle = keys.has('ArrowUp') || keys.has('KeyW');
      brake = keys.has('ArrowDown') || keys.has('KeyS');
      wantBoost =
        (keys.has('Space') || keys.has('KeyJ') || justPressed.has('Space')) &&
        !brake &&
        shogun.stamina >= 14;

      if (left && !right) steerInput = -1;
      else if (right && !left) steerInput = 1;

      if (wantBoost && shogun.boostTimer <= 0.05) {
        shogun.boostTimer = 0.55;
        shogun.stamina = Math.max(0, shogun.stamina - 22);
        emitSfx('whinny');
      }
    }

    justPressed.clear();

    if (shogun.boostTimer > 0) {
      shogun.boostTimer = Math.max(0, shogun.boostTimer - dt);
    } else {
      shogun.stamina = Math.min(100, shogun.stamina + dt * (attractMode ? 10 : 14));
    }

    const boostActive = shogun.boostTimer > 0;
    const offRoad = Math.abs(shogun.playerX) > 1.04;

    if (!attractMode && state === 'playing') {
      shogun.speed = computeHorseAccel(
        shogun.speed,
        shogun.maxSpeed,
        throttle,
        brake,
        boostActive,
        offRoad,
        dt,
      );
    }

    const speedRatio = shogun.speed / Math.max(1, shogun.maxSpeed);

    // Steering response + OutRun centrifugal curve drift
    shogun.steer = steerInput;
    const steerStrength = (1.65 + speedRatio * 0.75) * (0.28 + speedRatio * 0.72);
    shogun.playerX += steerInput * steerStrength * dt;
    if (!attractMode) {
      shogun.playerX += computeCentrifugalPush(speedRatio, scaledCurve, dt);
    }
    shogun.playerX = Math.max(-1.38, Math.min(1.38, shogun.playerX));

    // Smooth visual horse/rider lean
    const targetLean = steerInput * 0.85 - scaledCurve * speedRatio * 0.08;
    shogun.lean += (targetLean - shogun.lean) * Math.min(1, dt * 10);

    // Advance along road
    const prevZ = shogun.playerZ;
    shogun.playerZ += shogun.speed * dt;
    if (attractMode) {
      const activeSpec = SHOGUN_BIOMES[Math.max(0, Math.min(SHOGUN_BIOMES.length - 1, Math.round(config.startBiome ?? 0)))];
      const loopStart = activeSpec.startSeg * SHOGUN_SEG_LENGTH;
      const loopEnd = Math.min(activeSpec.endSeg - 16, activeSpec.startSeg + 200) * SHOGUN_SEG_LENGTH;
      if (shogun.playerZ >= loopEnd || shogun.playerZ < loopStart) {
        shogun.playerZ = loopStart;
      }
    }

    // Gallop cadence & hoofbeat SFX
    shogun.gallopPhase += dt * (4.5 + speedRatio * 14);
    if (!attractMode && state === 'playing' && shogun.speed > 900) {
      shogun.hoofAccum += dt * (1.8 + speedRatio * 4.2);
      if (shogun.hoofAccum >= 1) {
        shogun.hoofAccum -= 1;
        emitSfx('hoof');
      }
    }

    // Move fugitive ahead along road with subtle rubber-banding to keep pursuit dramatic
    if (attractMode) {
      shogun.fugitiveZ = shogun.playerZ + 9200;
      shogun.fugitiveX = Math.sin(meta.elapsed * 0.9) * 0.36;
    } else if (state === 'playing') {
      const gap = shogun.fugitiveZ - shogun.playerZ;
      const rubberBand = gap > 24000 ? 0.8 : gap < 4500 ? 1.08 : 1.0;
      shogun.fugitiveZ = Math.min(
        FINISH_Z,
        shogun.fugitiveZ + shogun.fugitiveSpeed * rubberBand * dt,
      );
      shogun.fugitiveX = Math.sin(meta.elapsed * 0.82) * 0.42;

      // Update score from distance galloped
      const distPoints = Math.floor((shogun.playerZ - prevZ) * 0.08);
      if (distPoints > 0) meta.score += distPoints;

      // Countdown chase timer
      shogun.timeLeft = Math.max(0, shogun.timeLeft - dt);

      // Biome checkpoint transition & time bonus
      const nextSegIdx = Math.floor(shogun.playerZ / SHOGUN_SEG_LENGTH);
      const biome = getBiomeForSegment(nextSegIdx);
      if (biome.index !== shogun.biomeIndex) {
        shogun.biomeIndex = biome.index;
        meta.wave = biome.index + 1;
        shogun.bannerText = `${biome.name}  +${CHECKPOINT_BONUS_SEC}s`;
        shogun.bannerTimer = 2.6;
        if (biome.index > shogun.lastCheckpoint) {
          shogun.lastCheckpoint = biome.index;
          shogun.timeLeft += CHECKPOINT_BONUS_SEC;
          meta.score += 500;
          emitSfx('gong');
        }
      }
    }

    // Sync fugitive ECS obstacle entity
    if (fugitiveEntity) {
      const fObs = world.getMutableComponent(fugitiveEntity, 'RoadObstacle');
      if (fObs) {
        fObs.z = shogun.fugitiveZ;
        fObs.laneX = shogun.fugitiveX;
        fObs.speed = shogun.fugitiveSpeed;
      }
    }

    // Update road traffic (carts & walking villagers) + recycle ahead
    const obsEntities = [...world.query('RoadObstacle')];
    for (const eid of obsEntities) {
      const obs = world.getMutableComponent(eid, 'RoadObstacle');
      if (!obs || obs.kind === 'fugitive') continue;

      obs.z += obs.speed * dt;
      if (obs.kind !== 'cart') {
        obs.laneX += obs.walkDir * dt * 0.16;
        if (Math.abs(obs.laneX) > 0.92) obs.walkDir *= -1;
      }

      if (attractMode) {
        if (obs.z < shogun.playerZ - 1200) {
          obs.z = shogun.playerZ + 12000 + world.gameplayRandom.nextFloat() * 14000;
        }
        continue;
      }

      if (state === 'playing') {
        // Collision check against peasant carts & walkers
        if (
          shogun.hitCooldown <= 0 &&
          checkRoadObstacleCollision(
            shogun.playerX,
            shogun.playerZ,
            obs.laneX,
            obs.z,
            0.18,
            obs.halfWidth,
            235,
          )
        ) {
          shogun.hitCooldown = 0.85;
          shogun.speed = Math.max(950, shogun.speed * 0.42);
          shogun.stamina = Math.max(0, shogun.stamina - 18);
          shogun.boostTimer = 0;
          const pushDir = shogun.playerX >= obs.laneX ? 1 : -1;
          shogun.playerX = Math.max(-1.25, Math.min(1.25, shogun.playerX + pushDir * 0.28));
          meta.combo = 0;
          meta.lives = Math.max(1, meta.lives); // arcade crash bounce, timer is main pressure
          emitJuice('player_hit', SHOGUN_VIEW_WIDTH * 0.5, SHOGUN_VIEW_HEIGHT * 0.72, {
            entityId: shogunEntity,
            colorOverride: '#C23B2B',
          });
          emitSfx('crash');
        }

        // Clean dodge bonus when passing obstacle
        if (!obs.passed && obs.z < shogun.playerZ - 260) {
          obs.passed = true;
          shogun.dodgedCount += 1;
          meta.combo += 1;
          meta.score += obs.kind === 'cart' ? 100 : 60;
        }

        // Recycle obstacle ahead of player
        if (obs.z < shogun.playerZ - 1400) {
          const spec = pickObstacleSpec();
          const ahead = shogun.playerZ + 15000 + world.gameplayRandom.nextFloat() * 18000;
          if (ahead < FINISH_Z - 400) {
            obs.kind = spec.kind;
            obs.laneX = spec.laneX;
            obs.speed = spec.speed;
            obs.halfWidth = spec.halfWidth;
            obs.variant = spec.variant;
            obs.walkDir = spec.walkDir;
            obs.passed = false;
            obs.z = ahead;
          }
        }
      }
    }

    // Check victory / defeat conditions
    if (!attractMode && state === 'playing') {
      meta.secondaryValue = Math.max(0, Math.round((shogun.fugitiveZ - shogun.playerZ) / 100));

      const caughtFugitive = shogun.playerZ >= shogun.fugitiveZ - 160;
      const reachedCastleFirst = shogun.playerZ >= FINISH_Z && shogun.playerZ >= shogun.fugitiveZ - 500;

      if (caughtFugitive || reachedCastleFirst) {
        shogun.caught = true;
        meta.score += Math.round(shogun.timeLeft * 80) + 1500;
        meta.outcome = 'victory';
        saveBestScore(meta.score);
        state = 'gameover';
        emitJuice('level_clear', SHOGUN_VIEW_WIDTH * 0.5, SHOGUN_VIEW_HEIGHT * 0.45, {
          entityId: fugitiveEntity,
          colorOverride: '#E6CFA2',
          label: '¡CAPTURADO!',
          scale: 1.2,
        });
        emitSfx('victory');
        return;
      }

      if (shogun.timeLeft <= 0 || (shogun.playerZ >= FINISH_Z && !caughtFugitive)) {
        meta.outcome = 'defeat';
        saveBestScore(meta.score);
        state = 'gameover';
        emitSfx('gameover');
      }
    }
  }

  // Initialize world right away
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
    gameId: 'shogun',
    get seed() {
      return seed;
    },
    worldWidth: SHOGUN_VIEW_WIDTH,
    worldHeight: SHOGUN_VIEW_HEIGHT,

    start() {
      if (state === 'gameover') {
        setupWorld(seed);
      }
      state = 'playing';
      lastTs = 0;
      acc = 0;
      const shogun = getShogun();
      if (shogun && shogun.speed < 2800) shogun.speed = 3200;
      emitSfx('gong');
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
      emitSfx('gong');
    },

    stepOnce() {
      if (state === 'title') {
        state = 'paused';
      }
      stepSimulation(fixedDt);
    },

    setConfig(patch: Record<string, number>) {
      const prevBiome = Math.round(config.startBiome ?? 0);
      config = { ...config, ...patch };
      if ('startBiome' in patch && Math.round(patch.startBiome) !== prevBiome) {
        setupWorld(seed);
      } else if ('trafficDensity' in patch) {
        syncTrafficDensity();
      }
    },

    getConfig() {
      return { ...config };
    },

    spawnExtra() {
      const shogun = getShogun();
      if (!shogun) return;
      const z = Math.min(FINISH_Z - 600, shogun.playerZ + 4800 + world.gameplayRandom.nextFloat() * 3200);
      spawnObstacleEntity(z, true);
    },

    captureSnapshot(label?: string): SnapshotRecord {
      const meta = getMeta();
      return makeSnapshotRecord(world, 'shogun', meta?.tick ?? 0, label);
    },

    restoreSnapshot(record: SnapshotRecord) {
      restoreWorldFromSnapshot(world, record);
      findEntities();
      const meta = getMeta();
      if (meta && meta.outcome !== 'none') state = 'gameover';
      else if (state === 'title') state = 'paused';
    },

    getHudSnapshot(includeEntities = false): HudSnapshot {
      const meta = getMeta();
      const shogun = getShogun();
      const biome = getBiomeForSegment(Math.floor((shogun?.playerZ ?? 0) / SHOGUN_SEG_LENGTH));
      const gapMeters = shogun ? Math.max(0, Math.round((shogun.fugitiveZ - shogun.playerZ) / 100)) : 0;
      return {
        state,
        score: meta?.score ?? 0,
        bestScore: Math.max(bestScore, meta?.score ?? 0),
        lives: meta?.lives ?? 3,
        maxLives: meta?.maxLives ?? 3,
        wave: biome.index + 1,
        tick: meta?.tick ?? 0,
        entityCount: world.getAllEntities().length,
        outcome: meta?.outcome ?? 'none',
        secondaryLabel: 'Fugitivo',
        secondaryValue: shogun?.caught ? '¡Capturado!' : `${gapMeters}m · ${formatShogunTimer(shogun?.timeLeft ?? INITIAL_TIME)}`,
        stageIndex: biome.index + 1,
        stageName: biome.name,
        totalStages: SHOGUN_BIOMES.length,
        entities: includeEntities ? collectEntitySummaries(world) : [],
      };
    },

    renderFrame(ctx: CanvasRenderingContext2D) {
      const meta = getMeta();
      const shogun = getShogun();
      if (!meta || !shogun) return;
      const shake = vfx.getShakeOffset();
      ctx.save();
      if (shake.x !== 0 || shake.y !== 0) {
        ctx.translate(shake.x, shake.y);
      }
      renderShogunWorld(
        ctx,
        world,
        meta,
        shogun,
        track,
        state === 'playing' || state === 'paused',
        config.curveFactor ?? 1,
      );
      vfx.renderWorldEffects(ctx);
      ctx.restore();
      vfx.renderScreenPostFx(ctx, SHOGUN_VIEW_WIDTH, SHOGUN_VIEW_HEIGHT, vfxProfile);
    },

    handleKeyDown(code: string) {
      if (!keys.has(code)) justPressed.add(code);
      keys.add(code);
    },

    handleKeyUp(code: string) {
      keys.delete(code);
    },

    handlePointerMove() {
      // Steering uses keyboard / touch buttons
    },

    clearInputs() {
      keys.clear();
      justPressed.clear();
    },

    triggerJuice(eventId) {
      emitJuice(eventId, SHOGUN_VIEW_WIDTH * 0.5, SHOGUN_VIEW_HEIGHT * 0.52, {
        entityId: 900000 + juiceTestSeq++,
        label: eventId === 'impact' ? 'IMPACTO' : eventId === 'explosion_large' ? 'EXPLOSIÓN' : eventId === 'shield_pulse' ? 'ESCUDO' : 'POWER-UP',
        scale: 0.95,
      });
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
