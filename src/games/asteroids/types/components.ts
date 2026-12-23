import type { Component, CoreComponentRegistry, Entity } from '@tiny-aster/core';
import type {
  AsteroidsBiomeId,
  ObjectiveKind,
  ScenarioFamily,
} from './config';

export type AsteroidsPhase = 'playing' | 'wave_clear' | 'victory' | 'gameover';

export type AsteroidsPlayMode = 'campaign' | 'free';

export type AsteroidSize = 'large' | 'medium' | 'small';

export type FieldKind = 'gravity' | 'current' | 'magnet' | 'time_zone' | 'nebula';

export type NebulaKind = 'drag' | 'blind' | 'volatile';

export type StructureKind = 'wall' | 'reflector' | 'crystal_pillar' | 'wreck' | 'planet_chunk';

export type InteractableKind = 'mine' | 'turret' | 'reactor' | 'generator' | 'core';

export type EnemyKind =
  | 'kamikaze'
  | 'sniper'
  | 'interceptor'
  | 'divisor'
  | 'cloaked'
  | 'mirror'
  | 'leviathan_body'
  | 'leviathan_part';

export type SolarPhase = 'calm' | 'warn' | 'flare';

export interface AsteroidsGameStateComponent extends Component {
  type: 'AsteroidsGameState';
  phase: AsteroidsPhase;
  mode: AsteroidsPlayMode;
  score: number;
  bestScore: number;
  lives: number;
  maxLives: number;
  level: number;
  maxLevels: number;
  levelName: string;
  levelSubtitle: string;
  family: ScenarioFamily;
  biome: AsteroidsBiomeId;
  objectiveKind: ObjectiveKind;
  objectiveLabel: string;
  objectiveProgress: number;
  objectiveTarget: number;
  survivalRemaining: number;
  waveTimer: number;
  saucerTimer: number;
  elapsedTime: number;
  asteroidsDestroyed: number;
  saucersDestroyed: number;
  enemiesDestroyed: number;
  shardsCollected: number;
  hitsTaken: number;
  maxCombo: number;
  lastStars: number;
  bannerTimer: number;
  solarTimer: number;
  solarPhase: SolarPhase;
  solarX: number;
  solarDir: -1 | 1;
  fractureTimer: number;
  fractureStep: number;
}

export interface AsteroidsPlayerComponent extends Component {
  type: 'AsteroidsPlayer';
  fireCooldown: number;
  hyperspaceCooldown: number;
  shieldEnergy: number;
  shieldMax: number;
  shieldActive: boolean;
  thrusting: boolean;
  braking: boolean;
  respawnTimer: number;
  invulnerableTimer: number;
  portalCooldown: number;
}

export interface AsteroidsInputComponent extends Component {
  type: 'AsteroidsInput';
  rotateAxis: number;
  thrust: boolean;
  brake: boolean;
  fireHeld: boolean;
  firePressed: boolean;
  shieldHeld: boolean;
  hyperspacePressed: boolean;
  prevFireHeld: boolean;
  prevHyperspaceHeld: boolean;
}

export interface AsteroidsAsteroidComponent extends Component {
  type: 'AsteroidsAsteroid';
  size: AsteroidSize;
  radius: number;
  shapeSeed: number;
  pointsValue: number;
  variant: 'rock' | 'iron' | 'crystal';
  portalCooldown: number;
}

export interface AsteroidsBulletComponent extends Component {
  type: 'AsteroidsBullet';
  owner: 'player' | 'saucer' | 'turret' | 'enemy';
  damage: number;
  bouncesLeft: number;
  portalCooldown: number;
}

export interface AsteroidsSaucerComponent extends Component {
  type: 'AsteroidsSaucer';
  fireCooldown: number;
  steerTimer: number;
  direction: -1 | 1;
  pointsValue: number;
}

export interface AsteroidsShardComponent extends Component {
  type: 'AsteroidsShard';
  pointsValue: number;
  shieldGain: number;
  pulsePhase: number;
}

export interface AsteroidsFieldComponent extends Component {
  type: 'AsteroidsField';
  kind: FieldKind;
  radius: number;
  strength: number;
  dirX: number;
  dirY: number;
  polarity: 1 | -1;
  invertTimer: number;
  invertInterval: number;
  dtScale: number;
  nebulaKind: NebulaKind;
  ignited: boolean;
  pulsePhase: number;
}

export interface AsteroidsPortalComponent extends Component {
  type: 'AsteroidsPortal';
  pairId: number;
  targetX: number;
  targetY: number;
  radius: number;
  pulsePhase: number;
}

export interface AsteroidsStructureComponent extends Component {
  type: 'AsteroidsStructure';
  kind: StructureKind;
  radius: number;
  hp: number;
  maxHp: number;
  destructible: boolean;
  shapeSeed: number;
  dynamicSlot: number;
}

export interface AsteroidsInteractableComponent extends Component {
  type: 'AsteroidsInteractable';
  kind: InteractableKind;
  radius: number;
  hp: number;
  maxHp: number;
  blastRadius: number;
  fireCooldown: number;
  fireInterval: number;
  aimAngle: number;
  telegraph: number;
  shielded: boolean;
  pointsValue: number;
  armed: boolean;
}

export interface AsteroidsEnemyComponent extends Component {
  type: 'AsteroidsEnemy';
  kind: EnemyKind;
  radius: number;
  hp: number;
  maxHp: number;
  fireCooldown: number;
  telegraph: number;
  aimAngle: number;
  cloakAlpha: number;
  revealedTimer: number;
  splitTier: number;
  pointsValue: number;
  orbitDir: 1 | -1;
  portalCooldown: number;
  partIndex: number;
  hostEntity?: Entity;
  phase: number;
}

export interface AsteroidsTimeScaleComponent extends Component {
  type: 'AsteroidsTimeScale';
  scale: number;
}

export interface AsteroidsVfxComponent extends Component {
  type: 'AsteroidsVfx';
  kind: 'ring' | 'spark' | 'warp' | 'flare' | 'beam';
  maxDuration: number;
  startRadius: number;
  endRadius: number;
  hueKey: 'cyan' | 'amber' | 'crimson' | 'emerald' | 'violet' | 'white';
}

export interface AsteroidsComponentRegistry extends CoreComponentRegistry {
  AsteroidsGameState: AsteroidsGameStateComponent;
  AsteroidsPlayer: AsteroidsPlayerComponent;
  AsteroidsInput: AsteroidsInputComponent;
  AsteroidsAsteroid: AsteroidsAsteroidComponent;
  AsteroidsBullet: AsteroidsBulletComponent;
  AsteroidsSaucer: AsteroidsSaucerComponent;
  AsteroidsShard: AsteroidsShardComponent;
  AsteroidsField: AsteroidsFieldComponent;
  AsteroidsPortal: AsteroidsPortalComponent;
  AsteroidsStructure: AsteroidsStructureComponent;
  AsteroidsInteractable: AsteroidsInteractableComponent;
  AsteroidsEnemy: AsteroidsEnemyComponent;
  AsteroidsTimeScale: AsteroidsTimeScaleComponent;
  AsteroidsVfx: AsteroidsVfxComponent;
}
