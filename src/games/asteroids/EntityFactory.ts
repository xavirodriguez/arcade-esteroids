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
  AsteroidsPlayMode,
  AsteroidsVfxComponent,
  EnemyKind,
  InteractableKind,
  StructureKind,
} from './types/components';
import type {
  AsteroidsConfig,
  AsteroidsLevelConfig,
  FieldSpec,
  InteractableSpec,
  PortalSpec,
  StructureSpec,
} from './types/config';
import { getLevelConfig } from './types/config';
import type { AsteroidsEvents } from './types/events';

export type AsteroidsWorld = World<AsteroidsComponentRegistry, AsteroidsEvents>;

/**
 * Collision bitmasks shared across player, asteroids, bullets, structures, and interactables.
 *
 * Important Tiny Aster engine note (see `/ENGINE_FEEDBACK.md` §1.7):
 * `CollisionSystem2D` only populates collision events on entities that carry a `CollisionEvents`
 * component. Both `createPlayerEntity` and `spawnBullet` attach `CollisionEvents` explicitly.
 */
export const ASTEROIDS_LAYERS = {
  PLAYER: CollisionLayers.PLAYER,
  ENEMY: CollisionLayers.ENEMY,
  PLAYER_BULLET: CollisionLayers.PROJECTILE,
  SAUCER_BULLET: 0x0020,
  SHARD: 0x0040,
  STRUCTURE: 0x0080,
  INTERACTABLE: 0x0100,
} as const;

/**
 * Pure deterministic hash used during `onInitializeEntities()` while `world.gameplayRandom`
 * is locked by `BaseGame` (see `/ENGINE_FEEDBACK.md` §1.3).
 */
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

function pickVariant(
  weights: AsteroidsLevelConfig['variantWeights'],
  roll: number,
): 'rock' | 'iron' | 'crystal' {
  const total = weights.rock + weights.iron + weights.crystal;
  if (total <= 0) return 'rock';
  const r = roll * total;
  if (r < weights.rock) return 'rock';
  if (r < weights.rock + weights.iron) return 'iron';
  return 'crystal';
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

export function computeObjectiveTarget(levelCfg: AsteroidsLevelConfig): number {
  if (levelCfg.objective.kind === 'survival') {
    return levelCfg.objective.targetSeconds ?? 25;
  }
  if (levelCfg.objective.kind === 'boss_parts') {
    return 4;
  }
  if (levelCfg.objective.kind === 'sabotage') {
    const coreCount = levelCfg.interactables.filter((i) => i.kind === 'core').length;
    if (coreCount > 0) return coreCount;
    return levelCfg.interactables.filter((i) => i.kind === 'turret' || i.kind === 'generator').length;
  }
  return Math.max(
    1,
    levelCfg.largeCount + levelCfg.enemies.reduce((acc, e) => acc + e.count, 0),
  );
}

export function createGameStateEntity(
  world: AsteroidsWorld,
  config: AsteroidsConfig,
  initialLevel = 1,
  mode: AsteroidsPlayMode = 'campaign',
): Entity {
  const levelCfg = getLevelConfig(config, initialLevel);
  const entity = world.createEntity();
  world.addComponent(entity, {
    type: 'AsteroidsGameState',
    phase: 'playing',
    mode,
    score: 0,
    bestScore: 0,
    lives: config.player.startingLives,
    maxLives: config.player.startingLives,
    level: levelCfg.level,
    maxLevels: config.waves.levels.length,
    levelName: levelCfg.name,
    levelSubtitle: levelCfg.subtitle,
    family: levelCfg.family,
    biome: levelCfg.biome,
    objectiveKind: levelCfg.objective.kind,
    objectiveLabel: levelCfg.objective.label,
    objectiveProgress: 0,
    objectiveTarget: computeObjectiveTarget(levelCfg),
    survivalRemaining: levelCfg.objective.targetSeconds ?? 0,
    waveTimer: 0,
    saucerTimer: levelCfg.saucerInterval > 0 ? Math.max(5, levelCfg.saucerInterval * 0.75) : 0,
    elapsedTime: 0,
    asteroidsDestroyed: 0,
    saucersDestroyed: 0,
    enemiesDestroyed: 0,
    shardsCollected: 0,
    hitsTaken: 0,
    maxCombo: 0,
    lastStars: 0,
    bannerTimer: 2.6,
    solarTimer: levelCfg.rules.solarStormInterval ?? 0,
    solarPhase: 'calm',
    solarX: 120,
    solarDir: 1,
    fractureTimer: levelCfg.rules.fractureInterval ?? 0,
    fractureStep: 0,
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
    mask:
      ASTEROIDS_LAYERS.ENEMY |
      ASTEROIDS_LAYERS.SAUCER_BULLET |
      ASTEROIDS_LAYERS.SHARD |
      ASTEROIDS_LAYERS.STRUCTURE |
      ASTEROIDS_LAYERS.INTERACTABLE,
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
  world.addComponent(entity, makeRender('asteroids_ship', config.player.radius * 2, 22));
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
    portalCooldown: 0,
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
  world.addComponent(entity, {
    type: 'AsteroidsTimeScale',
    scale: 1,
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
    portalCooldown: 0,
  });
  target.add({
    type: 'AsteroidsTimeScale',
    scale: 1,
  });
  return entity;
}

export function spawnField(
  world: AsteroidsWorld,
  spec: FieldSpec,
  phase: number,
  deferred: boolean,
): Entity {
  const entity = deferred ? world.reserveEntityId() : world.createEntity();
  const target = deferred
    ? makeDeferredAdder(world, entity)
    : makeImmediateAdder(world, entity);

  target.add(makeTransform(spec.x, spec.y, 0));
  target.add(makeRender('asteroids_field', spec.radius * 2, 2));
  target.add({
    type: 'AsteroidsField',
    kind: spec.kind,
    radius: spec.radius,
    strength: spec.strength,
    dirX: spec.dirX ?? 1,
    dirY: spec.dirY ?? 0,
    polarity: spec.polarity ?? 1,
    invertTimer: spec.invertInterval ?? 0,
    invertInterval: spec.invertInterval ?? 0,
    dtScale: spec.dtScale ?? 1,
    nebulaKind: spec.nebulaKind ?? 'drag',
    ignited: false,
    pulsePhase: phase,
  });
  return entity;
}

export function spawnPortalPair(
  world: AsteroidsWorld,
  spec: PortalSpec,
  deferred: boolean,
): void {
  const createNode = (x: number, y: number, tx: number, ty: number, phase: number) => {
    const entity = deferred ? world.reserveEntityId() : world.createEntity();
    const target = deferred
      ? makeDeferredAdder(world, entity)
      : makeImmediateAdder(world, entity);
    target.add(makeTransform(x, y, 0));
    target.add(makeRender('asteroids_portal', spec.radius * 2, 5));
    target.add({
      type: 'AsteroidsPortal',
      pairId: spec.pairId,
      targetX: tx,
      targetY: ty,
      radius: spec.radius,
      pulsePhase: phase,
    });
  };
  createNode(spec.ax, spec.ay, spec.bx, spec.by, spec.pairId * 0.7);
  createNode(spec.bx, spec.by, spec.ax, spec.ay, spec.pairId * 0.7 + Math.PI);
}

export function spawnStructure(
  world: AsteroidsWorld,
  config: AsteroidsConfig,
  spec: StructureSpec,
  shapeSeed: number,
  dynamicSlot: number,
  deferred: boolean,
): Entity {
  const entity = deferred ? world.reserveEntityId() : world.createEntity();
  const target = deferred
    ? makeDeferredAdder(world, entity)
    : makeImmediateAdder(world, entity);

  target.add(makeTransform(spec.x, spec.y, (shapeSeed % 628) / 100));
  if (spec.vx || spec.vy) {
    target.add({
      type: 'Velocity',
      vx: spec.vx ?? 0,
      vy: spec.vy ?? 0,
      angularVelocity: spec.kind === 'planet_chunk' ? 0.14 : 0,
    });
    target.add({
      type: 'Boundary',
      width: config.arena.width,
      height: config.arena.height,
      minX: -spec.radius - 12,
      maxX: config.arena.width + spec.radius + 12,
      minY: -spec.radius - 12,
      maxY: config.arena.height + spec.radius + 12,
      mode: 'wrap',
    });
  }
  target.add({
    type: 'Collider',
    shape: { type: ShapeType.Circle, radius: spec.radius },
    layer: ASTEROIDS_LAYERS.STRUCTURE,
    mask: ASTEROIDS_LAYERS.PLAYER | ASTEROIDS_LAYERS.PLAYER_BULLET | ASTEROIDS_LAYERS.SAUCER_BULLET,
    enabled: true,
    isTrigger: false,
  });
  target.add(makeRender('asteroids_structure', spec.radius * 2, 8));
  target.add({
    type: 'AsteroidsStructure',
    kind: spec.kind as StructureKind,
    radius: spec.radius,
    hp: spec.hp,
    maxHp: spec.hp,
    destructible: spec.destructible,
    shapeSeed,
    dynamicSlot,
  });
  return entity;
}

export function spawnInteractable(
  world: AsteroidsWorld,
  config: AsteroidsConfig,
  spec: InteractableSpec,
  driftVx: number,
  driftVy: number,
  deferred: boolean,
): Entity {
  const entity = deferred ? world.reserveEntityId() : world.createEntity();
  const target = deferred
    ? makeDeferredAdder(world, entity)
    : makeImmediateAdder(world, entity);

  const pointsMap: Record<InteractableKind, number> = {
    mine: 140,
    turret: 320,
    reactor: 280,
    generator: 450,
    core: 1200,
  };

  target.add(makeTransform(spec.x, spec.y, 0));
  if (spec.moving) {
    target.add({
      type: 'Velocity',
      vx: driftVx,
      vy: driftVy,
      angularVelocity: 0.4,
    });
    target.add({
      type: 'Boundary',
      width: config.arena.width,
      height: config.arena.height,
      minX: -spec.radius - 10,
      maxX: config.arena.width + spec.radius + 10,
      minY: -spec.radius - 10,
      maxY: config.arena.height + spec.radius + 10,
      mode: 'wrap',
    });
  }
  target.add({
    type: 'Collider',
    shape: { type: ShapeType.Circle, radius: spec.radius },
    layer: ASTEROIDS_LAYERS.INTERACTABLE,
    mask: ASTEROIDS_LAYERS.PLAYER | ASTEROIDS_LAYERS.PLAYER_BULLET,
    enabled: true,
    isTrigger: false,
  });
  target.add(makeRender('asteroids_interactable', spec.radius * 2, 13));
  target.add({
    type: 'AsteroidsInteractable',
    kind: spec.kind,
    radius: spec.radius,
    hp: spec.hp,
    maxHp: spec.hp,
    blastRadius: spec.blastRadius ?? (spec.kind === 'mine' ? 115 : spec.kind === 'reactor' ? 130 : 0),
    fireCooldown: spec.fireInterval ? spec.fireInterval * 0.75 : 0,
    fireInterval: spec.fireInterval ?? 0,
    aimAngle: 0,
    telegraph: 0,
    shielded: spec.kind === 'core',
    pointsValue: pointsMap[spec.kind],
    armed: false,
  });
  if (spec.moving) {
    target.add({ type: 'AsteroidsTimeScale', scale: 1 });
  }
  return entity;
}

export interface SpawnEnemyOptions {
  kind: EnemyKind;
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  hp?: number;
  radius?: number;
  splitTier?: number;
  orbitDir?: 1 | -1;
  partIndex?: number;
  hostEntity?: Entity;
  deferred: boolean;
}

export function spawnEnemy(
  world: AsteroidsWorld,
  config: AsteroidsConfig,
  opts: SpawnEnemyOptions,
): Entity {
  const defaults: Record<EnemyKind, { radius: number; hp: number; score: number }> = {
    kamikaze: { radius: 13, hp: 1, score: 260 },
    sniper: { radius: 15, hp: 2, score: 380 },
    interceptor: { radius: 14, hp: 2, score: 340 },
    divisor: { radius: opts.splitTier && opts.splitTier > 0 ? 11 : 19, hp: opts.splitTier && opts.splitTier > 0 ? 1 : 2, score: opts.splitTier && opts.splitTier > 0 ? 180 : 300 },
    cloaked: { radius: 15, hp: 2, score: 440 },
    mirror: { radius: 14, hp: 2, score: 400 },
    leviathan_body: { radius: 52, hp: 999, score: 1500 },
    leviathan_part: { radius: 17, hp: opts.hp ?? 5, score: 650 },
  };
  const base = defaults[opts.kind];
  const radius = opts.radius ?? base.radius;
  const hp = opts.hp ?? base.hp;

  const entity = opts.deferred ? world.reserveEntityId() : world.createEntity();
  const target = opts.deferred
    ? makeDeferredAdder(world, entity)
    : makeImmediateAdder(world, entity);

  target.add(makeTransform(opts.x, opts.y, 0));
  target.add({
    type: 'Velocity',
    vx: opts.vx ?? 0,
    vy: opts.vy ?? 0,
    angularVelocity: opts.kind === 'divisor' ? 1.4 : 0,
  });
  target.add({
    type: 'Boundary',
    width: config.arena.width,
    height: config.arena.height,
    minX: -radius - 16,
    maxX: config.arena.width + radius + 16,
    minY: -radius - 16,
    maxY: config.arena.height + radius + 16,
    mode: opts.kind === 'leviathan_body' || opts.kind === 'leviathan_part' ? 'bounce' : 'wrap',
  });
  if (opts.kind !== 'leviathan_body') {
    target.add({
      type: 'Collider',
      shape: { type: ShapeType.Circle, radius },
      layer: ASTEROIDS_LAYERS.ENEMY,
      mask: ASTEROIDS_LAYERS.PLAYER | ASTEROIDS_LAYERS.PLAYER_BULLET,
      enabled: true,
      isTrigger: false,
    });
  }
  target.add(makeRender('asteroids_enemy', radius * 2, opts.kind === 'leviathan_body' ? 14 : 17));
  target.add({
    type: 'AsteroidsEnemy',
    kind: opts.kind,
    radius,
    hp,
    maxHp: hp,
    fireCooldown: opts.kind === 'sniper' ? 2.4 : opts.kind === 'interceptor' ? 1.8 : 2.1,
    telegraph: 0,
    aimAngle: 0,
    cloakAlpha: opts.kind === 'cloaked' ? 0.16 : 1,
    revealedTimer: opts.kind === 'cloaked' ? 0.8 : 0,
    splitTier: opts.splitTier ?? 0,
    pointsValue: base.score,
    orbitDir: opts.orbitDir ?? 1,
    portalCooldown: 0,
    partIndex: opts.partIndex ?? 0,
    hostEntity: opts.hostEntity,
    phase: (opts.partIndex ?? 0) * 1.4,
  });
  target.add({
    type: 'AsteroidsTimeScale',
    scale: 1,
  });
  return entity;
}

export function spawnLeviathan(
  world: AsteroidsWorld,
  config: AsteroidsConfig,
  partHp: number,
  deferred: boolean,
): void {
  const cx = config.arena.width / 2;
  const cy = 128;
  const body = spawnEnemy(world, config, {
    kind: 'leviathan_body',
    x: cx,
    y: cy,
    vx: 62,
    vy: 0,
    hp: 999,
    radius: 52,
    deferred,
  });

  const offsets = [
    { dx: -56, dy: -8 },
    { dx: -22, dy: 28 },
    { dx: 22, dy: 28 },
    { dx: 56, dy: -8 },
  ];
  for (let i = 0; i < offsets.length; i++) {
    spawnEnemy(world, config, {
      kind: 'leviathan_part',
      x: cx + offsets[i].dx,
      y: cy + offsets[i].dy,
      hp: partHp,
      radius: 17,
      partIndex: i,
      hostEntity: body,
      deferred,
    });
  }
}

export function spawnScenarioEntitiesWithUnit(
  world: AsteroidsWorld,
  config: AsteroidsConfig,
  level: number,
  unitFn: (salt: number) => number,
  uintFn: (salt: number) => number,
  avoidX: number,
  avoidY: number,
  deferred: boolean,
): void {
  const levelCfg = getLevelConfig(config, level);
  const cx = config.arena.width / 2;
  const cy = config.arena.height / 2;

  // Fields
  for (let i = 0; i < levelCfg.fields.length; i++) {
    spawnField(world, levelCfg.fields[i], i * 1.37, deferred);
  }

  // Portals
  for (let i = 0; i < levelCfg.portals.length; i++) {
    spawnPortalPair(world, levelCfg.portals[i], deferred);
  }

  // Structures
  for (let i = 0; i < levelCfg.structures.length; i++) {
    spawnStructure(world, config, levelCfg.structures[i], uintFn(100 + i * 17), i, deferred);
  }

  // Interactables
  for (let i = 0; i < levelCfg.interactables.length; i++) {
    const spec = levelCfg.interactables[i];
    const ang = unitFn(200 + i * 13) * Math.PI * 2;
    const spd = 28 + unitFn(201 + i * 13) * 26;
    spawnInteractable(world, config, spec, Math.cos(ang) * spd, Math.sin(ang) * spd, deferred);
  }

  // Asteroids
  const count = levelCfg.largeCount;
  const minDist = config.asteroids.safeSpawnDistance;
  for (let i = 0; i < count; i++) {
    let x = cx;
    let y = cy;
    for (let attempt = 0; attempt < 10; attempt++) {
      const baseAngle = (i / Math.max(1, count)) * Math.PI * 2 + unitFn(300 + i * 19 + attempt * 3) * 0.85;
      const dist = minDist + unitFn(301 + i * 19 + attempt * 3) * 115;
      x = Math.max(36, Math.min(config.arena.width - 36, avoidX + Math.cos(baseAngle) * dist));
      y = Math.max(36, Math.min(config.arena.height - 36, avoidY + Math.sin(baseAngle) * dist));
      if (Math.hypot(x - avoidX, y - avoidY) >= minDist * 0.88) break;
    }
    const velAngle = unitFn(320 + i * 19) * Math.PI * 2;
    const speed =
      config.asteroids.largeSpeed *
      levelCfg.speedScale *
      (0.78 + unitFn(321 + i * 19) * 0.5);
    const spin = (unitFn(322 + i * 19) - 0.5) * 1.4;
    const variant = pickVariant(levelCfg.variantWeights, unitFn(323 + i * 19));

    spawnAsteroid(world, config, {
      x,
      y,
      vx: Math.cos(velAngle) * speed,
      vy: Math.sin(velAngle) * speed,
      angularVelocity: spin,
      size: 'large',
      shapeSeed: uintFn(340 + i * 29),
      variant,
      deferred,
    });
  }

  // Tactical enemies
  let enemyIdx = 0;
  for (let g = 0; g < levelCfg.enemies.length; g++) {
    const group = levelCfg.enemies[g];
    for (let c = 0; c < group.count; c++) {
      const ang = (enemyIdx / Math.max(1, 5)) * Math.PI * 2 + 0.4 + unitFn(500 + enemyIdx * 11) * 0.4;
      const dist = 175 + unitFn(501 + enemyIdx * 11) * 90;
      const ex = Math.max(46, Math.min(config.arena.width - 46, cx + Math.cos(ang) * dist));
      const ey = Math.max(46, Math.min(config.arena.height - 46, cy + Math.sin(ang) * dist));
      spawnEnemy(world, config, {
        kind: group.kind,
        x: ex,
        y: ey,
        vx: (unitFn(502 + enemyIdx * 11) - 0.5) * 60,
        vy: (unitFn(503 + enemyIdx * 11) - 0.5) * 60,
        orbitDir: enemyIdx % 2 === 0 ? 1 : -1,
        deferred,
      });
      enemyIdx++;
    }
  }

  // Leviathan boss
  if (levelCfg.rules.hasLeviathan) {
    spawnLeviathan(world, config, levelCfg.rules.leviathanPartHp ?? 5, deferred);
  }
}

export function spawnInitialScenario(
  world: AsteroidsWorld,
  config: AsteroidsConfig,
  seed: number,
  level: number,
): void {
  const cx = config.arena.width / 2;
  const cy = config.arena.height / 2;
  spawnScenarioEntitiesWithUnit(
    world,
    config,
    level,
    (salt) => unitFromSeed(seed + level * 97, salt),
    (salt) => mixSeed(seed + level * 97, salt),
    cx,
    cy,
    false,
  );
}

export function spawnWaveUsingGameplayRng(
  world: AsteroidsWorld,
  config: AsteroidsConfig,
  level: number,
  avoidX: number,
  avoidY: number,
): void {
  const rng = world.gameplayRandom;
  spawnScenarioEntitiesWithUnit(
    world,
    config,
    level,
    () => rng.next(),
    () => rng.nextUint32(),
    avoidX,
    avoidY,
    true,
  );
}

export function spawnBullet(
  world: AsteroidsWorld,
  config: AsteroidsConfig,
  owner: 'player' | 'saucer' | 'turret' | 'enemy',
  x: number,
  y: number,
  rotation: number,
  baseVx: number,
  baseVy: number,
  speedOverride?: number,
): Entity {
  const forward = getForwardVector(rotation);
  const speed =
    speedOverride ??
    (owner === 'player'
      ? config.player.bulletSpeed
      : owner === 'turret'
        ? 290
        : owner === 'enemy'
          ? 275
          : config.saucer.bulletSpeed);
  const radius = owner === 'player' ? config.player.bulletRadius : config.saucer.bulletRadius;
  const ttl = owner === 'player' ? config.player.bulletTtl : config.saucer.bulletTtl;
  const layer = owner === 'player' ? ASTEROIDS_LAYERS.PLAYER_BULLET : ASTEROIDS_LAYERS.SAUCER_BULLET;
  const mask =
    owner === 'player'
      ? ASTEROIDS_LAYERS.ENEMY | ASTEROIDS_LAYERS.STRUCTURE | ASTEROIDS_LAYERS.INTERACTABLE
      : ASTEROIDS_LAYERS.PLAYER | ASTEROIDS_LAYERS.STRUCTURE;

  const entity = world.reserveEntityId();
  const target = makeDeferredAdder(world, entity);

  // Per ForwardVector.ts: keep transform.rotation aligned with facing angle.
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
    type: 'CollisionEvents',
    collisions: [],
    activeTriggers: [],
    triggersEntered: [],
    triggersExited: [],
  });
  target.add({
    type: 'TTL',
    remaining: ttl,
    timeLeft: ttl,
  });
  target.add(
    makeRender(owner === 'player' ? 'asteroids_bullet' : 'asteroids_enemy_bullet', radius * 2.5, 16),
  );
  target.add({
    type: 'AsteroidsBullet',
    owner,
    damage: 1,
    bouncesLeft: owner === 'player' ? 2 : 1,
    portalCooldown: 0,
  });
  target.add({
    type: 'AsteroidsTimeScale',
    scale: 1,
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
  target.add({
    type: 'AsteroidsTimeScale',
    scale: 1,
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
  target.add(makeRender('asteroids_vfx', Math.max(8, endRadius * 2), 26));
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
    const speed = rng.range(60, 215);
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
