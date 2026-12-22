import {
  World,
  EventBus,
  SnapshotSerializer,
  SnapshotRestore,
  hashWorldSnapshot,
  type Component,
  type CoreComponentRegistry,
  type TransformComponent,
  type VelocityComponent,
} from '@tiny-aster/core';
import type { EntitySummary, GameId, SnapshotRecord } from '../types';
import { arcadeSynth, type SfxName } from '../soundSynth';
import { hashToShortHex } from '../rules';

export interface RoleComponent extends Component {
  type: 'Role';
  label: string;
  color: string;
}

export interface CircleGeomComponent extends Component {
  type: 'CircleGeom';
  radius: number;
}

export interface BoxGeomComponent extends Component {
  type: 'BoxGeom';
  width: number;
  height: number;
}

export interface ParticleComponent extends Component {
  type: 'Particle';
  age: number;
  maxAge: number;
  size: number;
}

export interface LifeComponent extends Component {
  type: 'Life';
  hp: number;
  maxHp: number;
  flashTimer: number;
}

export interface AsteroidDataComponent extends Component {
  type: 'AsteroidData';
  tier: number; // 3 large, 2 medium, 1 small
  vertices: number[];
  rotSpeed: number;
}

export interface BulletDataComponent extends Component {
  type: 'BulletData';
  owner: 'player' | 'enemy';
  age: number;
  maxAge: number;
}

export interface PaddleDataComponent extends Component {
  type: 'PaddleData';
  side: 'left' | 'right' | 'bottom';
  lastVy: number;
}

export interface BallDataComponent extends Component {
  type: 'BallData';
  stuck: boolean;
  trail: Array<{ x: number; y: number }>;
}

export interface BrickDataComponent extends Component {
  type: 'BrickData';
  row: number;
  col: number;
  totalRows: number;
}

export interface PowerUpDataComponent extends Component {
  type: 'PowerUpData';
  kind: 'wide' | 'multiball' | 'life';
}

export interface InvaderDataComponent extends Component {
  type: 'InvaderData';
  row: number;
  col: number;
  kind: 'scout' | 'striker' | 'heavy';
  telegraph: number;
}

export interface FighterComponent extends Component {
  type: 'Fighter';
  team: 'player' | 'enemy';
  archetype: 'hero' | 'galsia' | 'signal' | 'donovan' | 'boss';
  name: string;
  z: number;
  y: number; // height above ground >= 0
  vy: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  ghostHp: number;
  action: 'idle' | 'walk' | 'jump' | 'attack' | 'hurt' | 'knockdown' | 'ko' | 'charge';
  attackKind: 'none' | 'jab' | 'cross' | 'uppercut' | 'jump_kick' | 'special' | 'enemy_punch' | 'enemy_kick' | 'boss_cleave';
  actionTimer: number;
  actionDuration: number;
  hitApplied: boolean;
  comboStep: number;
  comboWindow: number;
  weaponHits: number; // >0 means carrying steel pipe
  walkPhase: number;
  hitFlash: number;
  invuln: number;
  aiCooldown: number;
  telegraph: number;
  flankSide: 1 | -1;
  squashX: number;
  squashY: number;
}

export interface StreetPropComponent extends Component {
  type: 'StreetProp';
  kind: 'crate' | 'barrel';
  z: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  drop: 'chicken' | 'pipe' | 'cash' | 'none';
}

export interface StreetPickupComponent extends Component {
  type: 'StreetPickup';
  kind: 'chicken' | 'pipe' | 'cash';
  z: number;
  y: number;
  vy: number;
  bobPhase: number;
}

export interface FloatTextComponent extends Component {
  type: 'FloatText';
  text: string;
  color: string;
  z: number;
  age: number;
  maxAge: number;
}

export interface StreetStateComponent extends Component {
  type: 'StreetState';
  stageIndex: number; // 0..9 (Pantallas 1..10)
  stageIntroTimer: number;
  stageTransitionTimer: number;
  cameraX: number;
  zoneIndex: number; // 0, 1, 2
  zoneSpawned: boolean[];
  zoneCleared: boolean[];
  goArrowTimer: number;
  comboCount: number;
  comboTimer: number;
  lastHitEnemyId: number;
  lastHitTimer: number;
}

export interface ShogunStateComponent extends Component {
  type: 'ShogunState';
  playerZ: number;
  playerX: number; // -1.35..1.35 normalized road width
  speed: number;
  maxSpeed: number;
  stamina: number; // 0..100 (馬力 horse power)
  boostTimer: number;
  steer: number; // -1..1
  lean: number; // smoothed visual tilt
  gallopPhase: number;
  hoofAccum: number;
  timeLeft: number;
  fugitiveZ: number;
  fugitiveX: number;
  fugitiveSpeed: number;
  biomeIndex: number;
  lastCheckpoint: number;
  bannerText: string;
  bannerTimer: number;
  hitCooldown: number;
  dustAccum: number;
  caught: boolean;
  dodgedCount: number;
}

export interface RoadObstacleComponent extends Component {
  type: 'RoadObstacle';
  kind: 'cart' | 'walker' | 'merchant' | 'fugitive';
  laneX: number;
  z: number;
  speed: number;
  halfWidth: number;
  variant: number;
  passed: boolean;
  walkDir: number;
}

export interface MetaStateComponent extends Component {
  type: 'MetaState';
  score: number;
  lives: number;
  maxLives: number;
  wave: number;
  tick: number;
  outcome: 'none' | 'victory' | 'defeat';
  combo: number;
  secondaryValue: number;
  enemyDir: number;
  enemyFireTimer: number;
  respawnTimer: number;
  invulnTimer: number;
  fireCooldown: number;
  bonusTimer: number;
  hitstop: number;
  shake: number;
  elapsed: number;
  aiTargetY: number;
}

export interface CatalogStateComponent extends Component {
  type: 'CatalogState';
  gameId: string;
  level: number;
  gold: number;
  graze: number;
  laps: number;
  maxLaps: number;
  dashTimer: number;
  dashCooldown: number;
  pulseTimer: number;
  scrollX: number;
  spawnTimer: number;
  bossActive: boolean;
  bossHp: number;
  bossMaxHp: number;
  extraA: number;
  extraB: number;
  extraC: number;
  extraD: number;
  gridData: string;
}

export interface CatalogActorComponent extends Component {
  type: 'CatalogActor';
  kind: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  timer: number;
  phase: number;
  angle: number;
  color: string;
  flag: number;
  extra: number;
}

export interface StudioComponentRegistry extends CoreComponentRegistry {
  Role: RoleComponent;
  CircleGeom: CircleGeomComponent;
  BoxGeom: BoxGeomComponent;
  Particle: ParticleComponent;
  Life: LifeComponent;
  AsteroidData: AsteroidDataComponent;
  BulletData: BulletDataComponent;
  PaddleData: PaddleDataComponent;
  BallData: BallDataComponent;
  BrickData: BrickDataComponent;
  PowerUpData: PowerUpDataComponent;
  InvaderData: InvaderDataComponent;
  Fighter: FighterComponent;
  StreetProp: StreetPropComponent;
  StreetPickup: StreetPickupComponent;
  FloatText: FloatTextComponent;
  StreetState: StreetStateComponent;
  ShogunState: ShogunStateComponent;
  RoadObstacle: RoadObstacleComponent;
  CatalogState: CatalogStateComponent;
  CatalogActor: CatalogActorComponent;
  MetaState: MetaStateComponent;
}

export type StudioWorld = World<StudioComponentRegistry>;

export function createTransform(x: number, y: number, rotation = 0): TransformComponent {
  return {
    type: 'Transform',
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
    dirty: false,
  };
}

export function createVelocity(vx = 0, vy = 0, angularVelocity = 0): VelocityComponent {
  return {
    type: 'Velocity',
    vx,
    vy,
    angularVelocity,
  };
}

export function createStudioWorld(seed: number): { world: StudioWorld; eventBus: EventBus } {
  const world = new World<StudioComponentRegistry>();
  world.gameplayRandom.setSeed(seed);
  world.gameplayRandom.unlock();
  const eventBus = new EventBus();
  eventBus.on('PlaySFX', (payload: { name: string }) => {
    if (payload?.name) {
      arcadeSynth.play(payload.name as SfxName);
    }
  });
  return { world, eventBus };
}

export function spawnParticles(
  world: StudioWorld,
  x: number,
  y: number,
  color: string,
  count: number,
  speedMin = 40,
  speedMax = 190,
  maxAge = 0.55,
): void {
  const rng = world.gameplayRandom;
  for (let i = 0; i < count; i++) {
    const angle = rng.nextFloat() * Math.PI * 2;
    const spd = speedMin + rng.nextFloat() * (speedMax - speedMin);
    const e = world.createEntity();
    world.addComponent(e, createTransform(x, y, angle));
    world.addComponent(e, createVelocity(Math.cos(angle) * spd, Math.sin(angle) * spd));
    world.addComponent(e, { type: 'Role', label: 'particula', color });
    world.addComponent(e, {
      type: 'Particle',
      age: 0,
      maxAge: maxAge * (0.6 + rng.nextFloat() * 0.6),
      size: 2 + rng.nextFloat() * 2.5,
    });
  }
}

export function updateParticles(world: StudioWorld, dt: number): void {
  const list = [...world.query('Particle', 'Transform', 'Velocity')];
  for (const e of list) {
    const p = world.getMutableComponent(e, 'Particle');
    const t = world.getMutableComponent(e, 'Transform');
    const v = world.getMutableComponent(e, 'Velocity');
    if (!p || !t || !v) continue;
    p.age += dt;
    if (p.age >= p.maxAge) {
      world.removeEntity(e);
      continue;
    }
    t.x += v.vx * dt;
    t.y += v.vy * dt;
    v.vx *= 0.96;
    v.vy *= 0.96;
  }
}

export function drawParticles(world: StudioWorld, ctx: CanvasRenderingContext2D): void {
  const list = world.query('Particle', 'Transform', 'Role');
  for (const e of list) {
    const p = world.getMutableComponent(e, 'Particle');
    const t = world.getMutableComponent(e, 'Transform');
    const r = world.getMutableComponent(e, 'Role');
    if (!p || !t || !r) continue;
    const alpha = Math.max(0, 1 - p.age / p.maxAge);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.arc(t.x, t.y, p.size * (0.4 + alpha * 0.6), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawSubtleArenaGrid(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  accent: string,
): void {
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  bg.addColorStop(0, '#141A24');
  bg.addColorStop(1, '#090C11');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.05)';
  ctx.lineWidth = 1;
  const step = 40;
  ctx.beginPath();
  for (let x = step; x < w; x += step) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, h);
  }
  for (let y = step; y < h; y += step) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(w, y + 0.5);
  }
  ctx.stroke();

  // Quiet corner frame ticks
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.28;
  ctx.lineWidth = 2;
  const c = 14;
  ctx.beginPath();
  ctx.moveTo(8, 8 + c); ctx.lineTo(8, 8); ctx.lineTo(8 + c, 8);
  ctx.moveTo(w - 8 - c, 8); ctx.lineTo(w - 8, 8); ctx.lineTo(w - 8, 8 + c);
  ctx.moveTo(8, h - 8 - c); ctx.lineTo(8, h - 8); ctx.lineTo(8 + c, h - 8);
  ctx.moveTo(w - 8 - c, h - 8); ctx.lineTo(w - 8, h - 8); ctx.lineTo(w - 8, h - 8 - c);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

export function collectEntitySummaries(world: StudioWorld, limit = 40): EntitySummary[] {
  const entities = world.getAllEntities();
  const out: EntitySummary[] = [];
  const candidates = [
    'MetaState',
    'StreetState',
    'ShogunState',
    'RoadObstacle',
    'CatalogState',
    'CatalogActor',
    'Role',
    'Transform',
    'Velocity',
    'Fighter',
    'StreetProp',
    'StreetPickup',
    'CircleGeom',
    'BoxGeom',
    'Life',
    'AsteroidData',
    'BulletData',
    'PaddleData',
    'BallData',
    'BrickData',
    'PowerUpData',
    'InvaderData',
    'Particle',
  ] as const;

  for (let i = 0; i < entities.length && out.length < limit; i++) {
    const id = entities[i];
    const roleComp = world.getMutableComponent(id, 'Role');
    if (roleComp?.label === 'particula') continue;
    const comps: string[] = [];
    for (const key of candidates) {
      if (world.hasComponent(id, key)) comps.push(key);
    }
    const t = world.getMutableComponent(id, 'Transform');
    const v = world.getMutableComponent(id, 'Velocity');
    const life = world.getMutableComponent(id, 'Life');
    const fighter = world.getMutableComponent(id, 'Fighter');
    const roadObs = world.getMutableComponent(id, 'RoadObstacle');
    const shogun = world.getMutableComponent(id, 'ShogunState');
    const catActor = world.getMutableComponent(id, 'CatalogActor');
    const catState = world.getMutableComponent(id, 'CatalogState');
    const ast = world.getMutableComponent(id, 'AsteroidData');
    let extra: string | undefined;
    if (shogun) extra = `${Math.round(shogun.speed / 100)} km/h`;
    else if (roadObs) extra = `z ${Math.round(roadObs.z / 200)}`;
    else if (catActor && catActor.maxHp > 1) extra = `HP ${Math.max(0, Math.round(catActor.hp))}/${catActor.maxHp}`;
    else if (catState) extra = `Nv ${catState.level}`;
    else if (fighter) extra = `HP ${Math.max(0, Math.round(fighter.hp))}/${fighter.maxHp}`;
    else if (life && life.maxHp > 1) extra = `HP ${life.hp}/${life.maxHp}`;
    else if (ast) extra = `Nivel ${ast.tier}`;
    out.push({
      id,
      role:
        roleComp?.label ??
        fighter?.name ??
        catActor?.kind ??
        (catState ? 'motor' : roadObs ? roadObs.kind : shogun ? 'samurai' : world.hasComponent(id, 'StreetState') ? 'zona' : world.hasComponent(id, 'MetaState') ? 'estado' : 'entidad'),
      components: comps,
      x: t ? Math.round(t.x) : catActor ? Math.round(catActor.x) : roadObs ? Math.round(roadObs.laneX * 100) : undefined,
      y: fighter ? Math.round(fighter.z) : t ? Math.round(t.y) : catActor ? Math.round(catActor.y) : roadObs ? Math.round(roadObs.z / 200) : undefined,
      vx: v ? Math.round(v.vx) : catActor ? Math.round(catActor.vx) : undefined,
      vy: v ? Math.round(v.vy) : catActor ? Math.round(catActor.vy) : undefined,
      extra,
    });
  }
  return out;
}

export function makeSnapshotRecord(
  world: StudioWorld,
  gameId: GameId,
  tick: number,
  label?: string,
): SnapshotRecord {
  const snapshot = SnapshotSerializer.snapshot(world);
  const fullHash = hashWorldSnapshot(snapshot);
  const entityCount = world.getAllEntities().length;
  return {
    id: `${gameId}-${tick}-${Date.now()}`,
    label: label ?? `Snapshot #${tick}`,
    tick,
    entityCount,
    hash: hashToShortHex(fullHash),
    createdAt: Date.now(),
    gameId,
    snapshot,
  };
}

export function restoreWorldFromSnapshot(world: StudioWorld, record: SnapshotRecord): void {
  world.clear();
  SnapshotRestore.restore(world, record.snapshot);
  world.gameplayRandom.unlock();
}
