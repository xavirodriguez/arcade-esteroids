import {
  ShapeType,
  getForwardVector,
  type Entity,
  type World,
} from '@tiny-aster/core';
import { CollisionLayers } from '@tiny-aster/gameplay-kit';
import type {
  AsteroidSize,
  AsteroidsComponentRegistry,
  AsteroidsVfxComponent,
} from './types/components';
import type { AsteroidsConfig } from './types/config';
import { getLevelConfig } from './types/config';
import type { AsteroidsEvents } from './types/events';

export type AsteroidsWorld = World<AsteroidsComponentRegistry, AsteroidsEvents>;

export const ASTEROIDS_LAYERS = {
  PLAYER: CollisionLayers.PLAYER,
  ENEMY: CollisionLayers.ENEMY,
  PLAYER_BULLET: CollisionLayers.PROJECTILE,
  SAUCER_BULLET: 0x0020,
  SHARD: 0x0040,
} as const;

export function mixSeed(seed: number, salt: number): number {
  let h = (Math.trunc(seed) ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

export function unitFromSeed(seed: number, salt: number): number {
  return mixSeed(seed, salt) / 4294967296;
}

function makeTransform(x: number, y: number, rotation = 0) {
  return {
    type: 'Transform' as const,
    x,
    y,
    rotation,
    scaleX: 1,
    scaleY: 1,
    worldX: x,
    worldY: y,
    worldRotation: rotation,
    worldScaleX: 1,
    worldScaleY: 1,
    dirty: true,
  };
}

function makeRender(shape: string, size: number, order: number) {
  return {
    type: 'Render' as const,
    visible: true,
    opacity: 1,
    order,
    rotation: 0,
    angularVelocity: 0,
    hitFlashFrames: 0,
    shape,
    size,
  };
}

function makeDeferredAdder(world: AsteroidsWorld, entity: Entity) {
  const cmd = world.getCommandBuffer();
  cmd.createEntity(entity);
  return {
    add<K extends keyof AsteroidsComponentRegistry & string>(
      comp: AsteroidsComponentRegistry[K] & { type: K },
    ) {
      cmd.addComponent(entity, comp);
    },
  };
}

function makeImmediateAdder(world: AsteroidsWorld, entity: Entity) {
  return {
    add<K extends keyof AsteroidsComponentRegistry & string>(
      comp: AsteroidsComponentRegistry[K] & { type: K },
    ) {
      world.addComponent(entity, comp);
    },
  };
}

export function createCameraEntity(world: AsteroidsWorld, config: AsteroidsConfig): Entity {
  const entity = world.createEntity();
  world.addComponent(entity, {
    type: 'Camera2D',
    x: 0,
    y: 0,
    targetX: config.arena.width / 2,
    targetY: config.arena.height / 2,
    zoom: 1,
    isMain: true,
  });
  world.addComponent(entity, {
    type: 'VisualOffset',
    offsetX: 0,
    offsetY: 0,
  });
  return entity;
}

export function createGameStateEntity(world: AsteroidsWorld, config: AsteroidsConfig): Entity {
  const firstLevel = getLevelConfig(config, 1);
  const entity = world.createEntity();
  world.addComponent(entity, {
    type: 'AsteroidsGameState',
    phase: 'playing',
    score: 0,
    bestScore: 0,
    lives: config.player.startingLives,
    maxLives: config.player.startingLives,
    level: 1,
    maxLevels: config.waves.maxLevels,
    levelName: firstLevel.name,
    biome: firstLevel.biome,
    waveTimer: 0,
    saucerTimer: firstLevel.saucerInterval > 0 ? firstLevel.saucerInterval : 0,
    elapsedTime: 0,
    asteroidsDestroyed: 0,
    saucersDestroyed: 0,
    shardsCollected: 0,
  });
  world.addComponent(entity, {
    type: 'Combo',
    combo: 0,
    timerRemaining: 0,
    timerDuration: config.player.comboWindow,
    multiplier: 1,
  });
  return entity;
}

export function createPlayerEntity(world: AsteroidsWorld, config: AsteroidsConfig): Entity {
  const x = config.arena.width / 2;
  const y = config.arena.height / 2;
  const entity = world.createEntity();
  world.addComponent(entity, makeTransform(x, y, -Math.PI / 2));
  world.addComponent(entity, {
    type: 'Velocity',
    vx: 0,
    vy: 0,
    angularVelocity: 0,
  });
  world.addComponent(entity, {
    type: 'Boundary',
    width: config.arena.width,
    height: config.arena.height,
    minX: -config.arena.padding,
    maxX: config.arena.width + config.arena.padding,
    minY: -config.arena.padding,
    maxY: config.arena.height + config.arena.padding,
    mode: 'wrap',
  });
  world.addComponent(entity, {
    type: 'Collider',
    shape: { type: ShapeType.Circle, radius: config.player.radius },
    layer: ASTEROIDS_LAYERS.PLAYER,
    mask: ASTEROIDS_LAYERS.ENEMY | ASTEROIDS_LAYERS.SAUCER_BULLET | ASTEROIDS_LAYERS.SHARD,
    enabled: true,
    isTrigger: false,
  });
  world.addComponent(entity, {
    type: 'CollisionEvents',
    collisions: [],
    activeTriggers: [],
    triggersEntered: [],
    triggersExited: [],
  });
  world.addComponent(entity, {
    type: 'Trail',
    points: [],
    maxLength: 14,
    currentIndex: 0,
    count: 0,
    width: 3,
    hotBlend: true,
  });
  world.addComponent(entity, {
    type: 'VisualOffset',
    offsetX: 0,
    offsetY: 0,
    scaleX: 1,
    scaleY: 1,
  });
  world.addComponent(entity, {
    type: 'Juice',
    active: true,
    animations: [],
  });
  world.addComponent(entity, makeRender('asteroids_ship', config.player.radius * 2, 20));
  world.addComponent(entity, {
    type: 'AsteroidsPlayer',
    fireCooldown: 0,
    hyperspaceCooldown: 0,
    shieldEnergy: config.player.shieldMax,
    shieldMax: config.player.shieldMax,
    shieldActive: false,
    thrusting: false,
    braking: false,
    respawnTimer: 0,
    invulnerableTimer: config.player.invulnerableDuration,
  });
  world.addComponent(entity, {
    type: 'AsteroidsInput',
    rotateAxis: 0,
    thrust: false,
    brake: false,
    fireHeld: false,
    firePressed: false,
    shieldHeld: false,
    hyperspacePressed: false,
    prevFireHeld: false,
    prevHyperspaceHeld: false,
  });
  return entity;
}

export function asteroidParams(config: AsteroidsConfig, size: AsteroidSize) {
  if (size === 'large') {
    return {
      radius: config.asteroids.largeRadius,
      baseSpeed: config.asteroids.largeSpeed,
      score: config.asteroids.largeScore,
    };
  }
  if (size === 'medium') {
    return {
      radius: config.asteroids.mediumRadius,
      baseSpeed: config.asteroids.mediumSpeed,
      score: config.asteroids.mediumScore,
    };
  }
  return {
    radius: config.asteroids.smallRadius,
    baseSpeed: config.asteroids.smallSpeed,
    score: config.asteroids.smallScore,
  };
}

export interface SpawnAsteroidOptions {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angularVelocity: number;
  size: AsteroidSize;
  shapeSeed: number;
  variant: 'rock' | 'iron' | 'crystal';
  deferred: boolean;
}

export function spawnAsteroid(
  world: AsteroidsWorld,
  config: AsteroidsConfig,
  opts: SpawnAsteroidOptions,
): Entity {
  const params = asteroidParams(config, opts.size);
  const entity = opts.deferred ? world.reserveEntityId() : world.createEntity();
  const target = opts.deferred
    ? makeDeferredAdder(world, entity)
    : makeImmediateAdder(world, entity);

  target.add(makeTransform(opts.x, opts.y, (opts.shapeSeed % 628) / 100));
  target.add({
    type: 'Velocity',
    vx: opts.vx,
    vy: opts.vy,
    angularVelocity: opts.angularVelocity,
  });
  target.add({
    type: 'Boundary',
    width: config.arena.width,
    height: config.arena.height,
    minX: -params.radius - 10,
    maxX: config.arena.width + params.radius + 10,
    minY: -params.radius - 10,
    maxY: config.arena.height + params.radius + 10,
    mode: 'wrap',
  });
  target.add({
    type: 'Collider',
    shape: { type: ShapeType.Circle, radius: params.radius * 0.9 },
    layer: ASTEROIDS_LAYERS.ENEMY,
    mask: ASTEROIDS_LAYERS.PLAYER | ASTEROIDS_LAYERS.PLAYER_BULLET,
    enabled: true,
    isTrigger: false,
  });
  target.add({
    type: 'VisualOffset',
    offsetX: 0,
    offsetY: 0,
    scaleX: 1,
    scaleY: 1,
  });
  target.add({
    type: 'Juice',
    active: true,
    animations: [],
  });
  target.add(makeRender('asteroids_rock', params.radius * 2, 10));
  target.add({
    type: 'AsteroidsAsteroid',
    size: opts.size,
    radius: params.radius,
    shapeSeed: opts.shapeSeed,
    pointsValue: params.score,
    variant: opts.variant,
  });
  return entity;
}

export function spawnInitialWave(
  world: AsteroidsWorld,
  config: AsteroidsConfig,
  seed: number,
): void {
  const levelCfg = getLevelConfig(config, 1);
  const cx = config.arena.width / 2;
  const cy = config.arena.height / 2;
  const count = levelCfg.largeCount;

  for (let i = 0; i < count; i++) {
    const baseAngle = (i / count) * Math.PI * 2 + unitFromSeed(seed, i * 7 + 1) * 0.6;
    const dist = config.asteroids.safeSpawnDistance + unitFromSeed(seed, i * 7 + 2) * 115;
    const x = Math.max(30, Math.min(config.arena.width - 30, cx + Math.cos(baseAngle) * dist));
    const y = Math.max(30, Math.min(config.arena.height - 30, cy + Math.sin(baseAngle) * dist));
    const velAngle = unitFromSeed(seed, i * 7 + 3) * Math.PI * 2;
    const speed = config.asteroids.largeSpeed * levelCfg.speedScale * (0.8 + unitFromSeed(seed, i * 7 + 4) * 0.5);
    const spin = (unitFromSeed(seed, i * 7 + 5) - 0.5) * 1.4;
    const shapeSeed = mixSeed(seed, i * 13 + 99);
    const variantRoll = unitFromSeed(seed, i * 7 + 6);
    const variant = variantRoll > 0.78 ? 'crystal' : variantRoll > 0.48 ? 'iron' : 'rock';

    spawnAsteroid(world, config, {
      x,
      y,
      vx: Math.cos(velAngle) * speed,
      vy: Math.sin(velAngle) * speed,
      angularVelocity: spin,
      size: 'large',
      shapeSeed,
      variant,
      deferred: false,
    });
  }
}

export function spawnWaveUsingGameplayRng(
  world: AsteroidsWorld,
  config: AsteroidsConfig,
  level: number,
  avoidX: number,
  avoidY: number,
): void {
  const levelCfg = getLevelConfig(config, level);
  const rng = world.gameplayRandom;
  const minDist = config.asteroids.safeSpawnDistance;

  for (let i = 0; i < levelCfg.largeCount; i++) {
    let x = rng.range(24, config.arena.width - 24);
    let y = rng.range(24, config.arena.height - 24);
    for (let attempt = 0; attempt < 12; attempt++) {
      const dx = x - avoidX;
      const dy = y - avoidY;
      if (dx * dx + dy * dy >= minDist * minDist) break;
      x = rng.range(24, config.arena.width - 24);
      y = rng.range(24, config.arena.height - 24);
    }

    const angle = rng.range(0, Math.PI * 2);
    const speed = config.asteroids.largeSpeed * levelCfg.speedScale * rng.range(0.75, 1.35);
    const spin = rng.range(-1.1, 1.1);
    const shapeSeed = rng.nextUint32();
    const variantRoll = rng.next();
    const variant = variantRoll > 0.75 ? 'crystal' : variantRoll > 0.42 ? 'iron' : 'rock';

    spawnAsteroid(world, config, {
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      angularVelocity: spin,
      size: 'large',
      shapeSeed,
      variant,
      deferred: true,
    });
  }
}

export function spawnBullet(
  world: AsteroidsWorld,
  config: AsteroidsConfig,
  owner: 'player' | 'saucer',
  x: number,
  y: number,
  rotation: number,
  baseVx: number,
  baseVy: number,
): Entity {
  const forward = getForwardVector(rotation);
  const speed = owner === 'player' ? config.player.bulletSpeed : config.saucer.bulletSpeed;
  const radius = owner === 'player' ? config.player.bulletRadius : config.saucer.bulletRadius;
  const ttl = owner === 'player' ? config.player.bulletTtl : config.saucer.bulletTtl;
  const layer = owner === 'player' ? ASTEROIDS_LAYERS.PLAYER_BULLET : ASTEROIDS_LAYERS.SAUCER_BULLET;
  const mask = owner === 'player' ? ASTEROIDS_LAYERS.ENEMY : ASTEROIDS_LAYERS.PLAYER;

  const entity = world.reserveEntityId();
  const target = makeDeferredAdder(world, entity);

  // Per ForwardVector.ts: keep transform.rotation aligned with facing angle, never atan2(vy, vx).
  target.add(makeTransform(x, y, rotation));
  target.add({
    type: 'Velocity',
    vx: baseVx + forward.x * speed,
    vy: baseVy + forward.y * speed,
    angularVelocity: 0,
  });
  target.add({
    type: 'Boundary',
    width: config.arena.width,
    height: config.arena.height,
    minX: -12,
    maxX: config.arena.width + 12,
    minY: -12,
    maxY: config.arena.height + 12,
    mode: owner === 'player' ? 'wrap' : 'destroy',
  });
  target.add({
    type: 'Collider',
    shape: { type: ShapeType.Circle, radius },
    layer,
    mask,
    enabled: true,
    isTrigger: false,
  });
  target.add({
    type: 'TTL',
    remaining: ttl,
    timeLeft: ttl,
  });
  target.add(makeRender(owner === 'player' ? 'asteroids_bullet' : 'asteroids_enemy_bullet', radius * 2.5, 16));
  target.add({
    type: 'AsteroidsBullet',
    owner,
    damage: 1,
  });
  return entity;
}

export function spawnSaucer(
  world: AsteroidsWorld,
  config: AsteroidsConfig,
  level: number,
): Entity {
  const rng = world.gameplayRandom;
  const levelCfg = getLevelConfig(config, level);
  const direction: -1 | 1 = rng.nextBoolean(0.5) ? 1 : -1;
  const x = direction === 1 ? -10 : config.arena.width + 10;
  const y = rng.range(60, config.arena.height - 60);
  const speed = config.saucer.speed * Math.min(1.5, levelCfg.speedScale);

  const entity = world.reserveEntityId();
  const target = makeDeferredAdder(world, entity);
  target.add(makeTransform(x, y, 0));
  target.add({
    type: 'Velocity',
    vx: direction * speed,
    vy: 0,
    angularVelocity: 0,
  });
  target.add({
    type: 'Boundary',
    width: config.arena.width,
    height: config.arena.height,
    minX: -36,
    maxX: config.arena.width + 36,
    minY: 36,
    maxY: config.arena.height - 36,
    mode: 'wrap',
  });
  target.add({
    type: 'Collider',
    shape: { type: ShapeType.Circle, radius: config.saucer.radius },
    layer: ASTEROIDS_LAYERS.ENEMY,
    mask: ASTEROIDS_LAYERS.PLAYER | ASTEROIDS_LAYERS.PLAYER_BULLET,
    enabled: true,
    isTrigger: false,
  });
  target.add(makeRender('asteroids_saucer', config.saucer.radius * 2, 18));
  target.add({
    type: 'AsteroidsSaucer',
    fireCooldown: Math.max(0.75, levelCfg.saucerFireRate),
    steerTimer: rng.range(1.2, 2.5),
    direction,
    pointsValue: config.saucer.score,
  });
  return entity;
}

export function spawnShard(
  world: AsteroidsWorld,
  config: AsteroidsConfig,
  x: number,
  y: number,
): Entity {
  const rng = world.gameplayRandom;
  const angle = rng.range(0, Math.PI * 2);
  const speed = rng.range(24, 58);

  const entity = world.reserveEntityId();
  const target = makeDeferredAdder(world, entity);
  target.add(makeTransform(x, y, angle));
  target.add({
    type: 'Velocity',
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    angularVelocity: rng.range(-2.2, 2.2),
  });
  target.add({
    type: 'Boundary',
    width: config.arena.width,
    height: config.arena.height,
    minX: -12,
    maxX: config.arena.width + 12,
    minY: -12,
    maxY: config.arena.height + 12,
    mode: 'wrap',
  });
  target.add({
    type: 'Collider',
    shape: { type: ShapeType.Circle, radius: config.asteroids.shardRadius + 3 },
    layer: ASTEROIDS_LAYERS.SHARD,
    mask: ASTEROIDS_LAYERS.PLAYER,
    enabled: true,
    isTrigger: false,
  });
  target.add({
    type: 'TTL',
    remaining: config.asteroids.shardTtl,
    timeLeft: config.asteroids.shardTtl,
  });
  target.add(makeRender('asteroids_shard', config.asteroids.shardRadius * 2, 12));
  target.add({
    type: 'AsteroidsShard',
    pointsValue: config.asteroids.shardScore,
    shieldGain: config.asteroids.shardShieldGain,
    pulsePhase: rng.range(0, Math.PI * 2),
  });
  return entity;
}

export function spawnVfx(
  world: AsteroidsWorld,
  kind: AsteroidsVfxComponent['kind'],
  x: number,
  y: number,
  vx: number,
  vy: number,
  duration: number,
  startRadius: number,
  endRadius: number,
  hueKey: AsteroidsVfxComponent['hueKey'],
): Entity {
  const entity = world.reserveEntityId();
  const target = makeDeferredAdder(world, entity);
  target.add(makeTransform(x, y, 0));
  target.add({
    type: 'Velocity',
    vx,
    vy,
    angularVelocity: 0,
  });
  target.add({
    type: 'TTL',
    remaining: duration,
    timeLeft: duration,
  });
  target.add(makeRender('asteroids_vfx', endRadius * 2, 24));
  target.add({
    type: 'AsteroidsVfx',
    kind,
    maxDuration: duration,
    startRadius,
    endRadius,
    hueKey,
  });
  return entity;
}

export function spawnBurstVfx(
  world: AsteroidsWorld,
  x: number,
  y: number,
  hueKey: AsteroidsVfxComponent['hueKey'],
  sparkCount: number,
  ringEndRadius: number,
): void {
  const rng = world.gameplayRandom;
  spawnVfx(world, 'ring', x, y, 0, 0, 0.38, 6, ringEndRadius, hueKey);
  for (let i = 0; i < sparkCount; i++) {
    const angle = rng.range(0, Math.PI * 2);
    const speed = rng.range(60, 210);
    const life = rng.range(0.22, 0.56);
    spawnVfx(
      world,
      'spark',
      x,
      y,
      Math.cos(angle) * speed,
      Math.sin(angle) * speed,
      life,
      3.5,
      0.5,
      i % 3 === 0 ? 'white' : hueKey,
    );
  }
}

export function triggerScreenShake(world: AsteroidsWorld, intensity: number, duration: number): void {
  const cameras = world.query('Camera2D');
  if (cameras.length === 0) return;
  const camEntity = cameras[0];
  const existing = world.getMutableComponent(camEntity, 'ScreenShake');
  if (existing) {
    existing.intensity = Math.max(existing.intensity, intensity);
    existing.duration = Math.max(existing.duration, duration);
    existing.remaining = Math.max(existing.remaining, duration);
  } else {
    world.getCommandBuffer().addComponent(camEntity, {
      type: 'ScreenShake',
      intensity,
      duration,
      remaining: duration,
    });
  }
}
