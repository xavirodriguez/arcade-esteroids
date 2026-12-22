import type { WorldSnapshot } from '@tiny-aster/core';

export type GameId =
  | 'shogun'
  | 'streets'
  | 'breakout'
  | 'asteroids'
  | 'centipede'
  | 'echorunner'
  | 'flappybird'
  | 'frogger'
  | 'galaxian'
  | 'geometrywars'
  | 'hitandrun'
  | 'outrun'
  | 'platformer'
  | 'pong'
  | 'racing'
  | 'invaders'
  | 'towerdefense'
  | 'shmup';

export type GameCategory = 'studio' | 'catalog';

export type StudioView = 'studio' | 'code' | 'audio' | 'architecture';

export type GameRunState = 'title' | 'playing' | 'paused' | 'gameover';

export type InspectorTab = 'config' | 'entities' | 'snapshots';

export interface GameConfigParam {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  unit?: string;
}

export interface GameTemplateMeta {
  id: GameId;
  name: string;
  repoFolder: string;
  category: GameCategory;
  shortDesc: string;
  controls: string;
  worldWidth: number;
  worldHeight: number;
  accent: string;
  defaultConfig: Record<string, number>;
  params: GameConfigParam[];
  spawnLabel: string;
}

export interface EntitySummary {
  id: number;
  role: string;
  components: string[];
  x?: number;
  y?: number;
  vx?: number;
  vy?: number;
  extra?: string;
}

export interface SnapshotRecord {
  id: string;
  label: string;
  tick: number;
  entityCount: number;
  hash: string;
  createdAt: number;
  gameId: GameId;
  snapshot: WorldSnapshot;
}

export interface HudSnapshot {
  state: GameRunState;
  score: number;
  bestScore: number;
  lives: number;
  maxLives: number;
  wave: number;
  tick: number;
  entityCount: number;
  outcome: 'none' | 'victory' | 'defeat';
  secondaryLabel?: string;
  secondaryValue?: string;
  stageIndex?: number;
  stageName?: string;
  totalStages?: number;
  entities: EntitySummary[];
}

export interface ConfigPreset {
  id: string;
  name: string;
  gameId: GameId;
  config: Record<string, number>;
  createdAt: number;
}

export interface StudioGameController {
  readonly gameId: GameId;
  readonly seed: number;
  readonly worldWidth: number;
  readonly worldHeight: number;
  start: () => void;
  pause: () => void;
  resume: () => void;
  restart: (newSeed?: number) => void;
  stepOnce: () => void;
  setConfig: (patch: Record<string, number>) => void;
  getConfig: () => Record<string, number>;
  spawnExtra: () => void;
  captureSnapshot: (label?: string) => SnapshotRecord;
  restoreSnapshot: (record: SnapshotRecord) => void;
  getHudSnapshot: (includeEntities?: boolean) => HudSnapshot;
  renderFrame: (ctx: CanvasRenderingContext2D) => void;
  handleKeyDown: (code: string) => void;
  handleKeyUp: (code: string) => void;
  handlePointerMove: (worldX: number, worldY: number) => void;
  handlePointerDown?: (worldX: number, worldY: number) => void;
  clearInputs: () => void;
  triggerJuice?: (eventId: 'impact' | 'explosion_large' | 'shield_pulse' | 'powerup') => void;
  dispose: () => void;
}

export const GAME_TEMPLATES: Record<GameId, GameTemplateMeta> = {
  // ===== Ediciones Especiales del Estudio =====
  shogun: {
    id: 'shogun',
    name: 'Senda del Samurái',
    repoFolder: 'outrun/ (variante)',
    category: 'studio',
    shortDesc: 'Persecución a caballo estilo OutRun en Japón medieval.',
    controls: '←/→ o A/D: Girar · ↑/W: Galopar · ↓/S: Frenar · Espacio: Espolear',
    worldWidth: 800,
    worldHeight: 540,
    accent: '#C23B2B',
    defaultConfig: { maxSpeed: 8800, trafficDensity: 1, fugitiveSpeed: 6400, curveFactor: 1, startBiome: 0, timeScale: 1 },
    params: [
      { key: 'maxSpeed', label: 'Velocidad corcel', min: 6400, max: 12000, step: 200, unit: 'u/s' },
      { key: 'trafficDensity', label: 'Carretas y viajeros', min: 0.5, max: 1.8, step: 0.1, unit: 'x' },
      { key: 'fugitiveSpeed', label: 'Velocidad fugitivo', min: 4800, max: 8200, step: 200, unit: 'u/s' },
      { key: 'curveFactor', label: 'Curvas del camino', min: 0.4, max: 1.6, step: 0.1, unit: 'x' },
      { key: 'startBiome', label: 'Escenario (0–3)', min: 0, max: 3, step: 1 },
      { key: 'timeScale', label: 'Escala de tiempo', min: 0.25, max: 2, step: 0.05, unit: 'x' },
    ],
    spawnLabel: 'Añadir carreta',
  },
  streets: {
    id: 'streets',
    name: 'Furia Urbana',
    repoFolder: 'hitandrun/ (10 pantallas)',
    category: 'studio',
    shortDesc: 'Beat \'em up 2.5D con 10 pantallas, combos, armas y jefes.',
    controls: 'WASD/Flechas: Mover · J/Espacio: Combo · K/X: Salto · L/C: Especial',
    worldWidth: 800,
    worldHeight: 540,
    accent: '#F59E0B',
    defaultConfig: { playerSpeed: 215, damageMult: 1, enemySpeed: 110, enemyHpMult: 1, timeScale: 1 },
    params: [
      { key: 'playerSpeed', label: 'Velocidad jugador', min: 140, max: 320, step: 5, unit: 'px/s' },
      { key: 'damageMult', label: 'Daño de combo', min: 0.6, max: 2.2, step: 0.1, unit: 'x' },
      { key: 'enemySpeed', label: 'Velocidad enemigos', min: 60, max: 180, step: 5, unit: 'px/s' },
      { key: 'enemyHpMult', label: 'Resistencia enemigos', min: 0.5, max: 2, step: 0.1, unit: 'x' },
      { key: 'timeScale', label: 'Escala de tiempo', min: 0.25, max: 2, step: 0.05, unit: 'x' },
    ],
    spawnLabel: 'Invocar pandillero',
  },

  // ===== Catálogo Base ArcadeGames (16) =====
  breakout: {
    id: 'breakout',
    name: 'Arkanoid',
    repoFolder: 'arkanoid/',
    category: 'catalog',
    shortDesc: 'Rompe-ladrillos con paddle, combos y power-ups.',
    controls: 'A/D o ←/→: Paleta · Ratón: Mover · Espacio: Lanzar',
    worldWidth: 800,
    worldHeight: 540,
    accent: '#38BDF8',
    defaultConfig: { paddleSpeed: 500, ballSpeed: 370, paddleWidth: 120, brickRows: 5, timeScale: 1 },
    params: [
      { key: 'paddleSpeed', label: 'Velocidad paleta', min: 280, max: 760, step: 10, unit: 'px/s' },
      { key: 'ballSpeed', label: 'Velocidad bola', min: 220, max: 600, step: 10, unit: 'px/s' },
      { key: 'paddleWidth', label: 'Ancho paleta', min: 72, max: 184, step: 4, unit: 'px' },
      { key: 'brickRows', label: 'Filas de bloques', min: 3, max: 7, step: 1 },
      { key: 'timeScale', label: 'Escala de tiempo', min: 0.25, max: 2, step: 0.05, unit: 'x' },
    ],
    spawnLabel: 'Añadir bola bonus',
  },
  asteroids: {
    id: 'asteroids',
    name: 'Asteroids',
    repoFolder: 'asteroids/ (10 sectores)',
    category: 'catalog',
    shortDesc: '10 sectores con OVNIs, jefes, 5 temas visuales, habilidades y combos.',
    controls: 'WASD/Flechas: Nave · Espacio: Láser · Shift/J: Dash · E: Escudo · X: Nova',
    worldWidth: 800,
    worldHeight: 540,
    accent: '#F59E0B',
    defaultConfig: { startLevel: 1, themePack: -1, shipThrust: 340, shipDrag: 0.984, bulletSpeed: 540, asteroidSpeed: 95, timeScale: 1 },
    params: [
      { key: 'startLevel', label: 'Sector inicial (1–10)', min: 1, max: 10, step: 1 },
      { key: 'themePack', label: 'Tema (-1 Auto · 0–4)', min: -1, max: 4, step: 1 },
      { key: 'shipThrust', label: 'Empuje de nave', min: 180, max: 560, step: 10, unit: 'px/s²' },
      { key: 'shipDrag', label: 'Inercia (fricción)', min: 0.94, max: 0.998, step: 0.002 },
      { key: 'bulletSpeed', label: 'Velocidad láser', min: 320, max: 820, step: 20, unit: 'px/s' },
      { key: 'asteroidSpeed', label: 'Velocidad rocas', min: 45, max: 200, step: 5, unit: 'px/s' },
      { key: 'timeScale', label: 'Escala de tiempo', min: 0.25, max: 2, step: 0.05, unit: 'x' },
    ],
    spawnLabel: 'Generar asteroide',
  },
  centipede: {
    id: 'centipede',
    name: 'Centipede',
    repoFolder: 'centipede/',
    category: 'catalog',
    shortDesc: 'Criaturas segmentadas en cadena entre hongos.',
    controls: 'WASD / Flechas: Mover · Espacio: Disparar',
    worldWidth: 800,
    worldHeight: 540,
    accent: '#84CC16',
    defaultConfig: { playerSpeed: 290, centipedeSpeed: 135, segmentCount: 12, mushroomCount: 28, timeScale: 1 },
    params: [
      { key: 'playerSpeed', label: 'Velocidad cañón', min: 180, max: 460, step: 10, unit: 'px/s' },
      { key: 'centipedeSpeed', label: 'Velocidad ciempiés', min: 70, max: 260, step: 5, unit: 'px/s' },
      { key: 'segmentCount', label: 'Segmentos iniciales', min: 6, max: 18, step: 1 },
      { key: 'mushroomCount', label: 'Hongos en arena', min: 10, max: 45, step: 1 },
      { key: 'timeScale', label: 'Escala de tiempo', min: 0.25, max: 2, step: 0.05, unit: 'x' },
    ],
    spawnLabel: 'Añadir ciempiés',
  },
  echorunner: {
    id: 'echorunner',
    name: 'EchoRunner',
    repoFolder: 'echorunner/',
    category: 'catalog',
    shortDesc: 'Ataques de pulso sónico y segmentos procedurales.',
    controls: '↑/W/Espacio: Saltar · J/X/E: Pulso de eco',
    worldWidth: 800,
    worldHeight: 540,
    accent: '#2DD4BF',
    defaultConfig: { scrollSpeed: 290, jumpForce: 540, pulseRadius: 155, obstacleDensity: 1, timeScale: 1 },
    params: [
      { key: 'scrollSpeed', label: 'Velocidad avance', min: 180, max: 460, step: 10, unit: 'px/s' },
      { key: 'jumpForce', label: 'Impulso de salto', min: 420, max: 700, step: 10, unit: 'px/s' },
      { key: 'pulseRadius', label: 'Radio de eco', min: 90, max: 240, step: 5, unit: 'px' },
      { key: 'obstacleDensity', label: 'Densidad segmentos', min: 0.6, max: 1.7, step: 0.1, unit: 'x' },
      { key: 'timeScale', label: 'Escala de tiempo', min: 0.25, max: 2, step: 0.05, unit: 'x' },
    ],
    spawnLabel: 'Añadir dron eco',
  },
  flappybird: {
    id: 'flappybird',
    name: 'Flappy Bird',
    repoFolder: 'flappybird/ (10 niveles)',
    category: 'catalog',
    shortDesc: 'Aventura aérea en 10 biomas con habilidades, anillos, cristales y trucos.',
    controls: 'Espacio/↑/W: Aletear · Shift/J: Dash · ↓/S: Planeo/Meteoro · E: Escudo · K: Foco',
    worldWidth: 800,
    worldHeight: 540,
    accent: '#FACC15',
    defaultConfig: { startLevel: 1, gravity: 980, flapForce: 345, pipeSpeed: 215, pipeGap: 156, timeScale: 1 },
    params: [
      { key: 'startLevel', label: 'Nivel inicial (1–10)', min: 1, max: 10, step: 1 },
      { key: 'gravity', label: 'Gravedad', min: 650, max: 1400, step: 20, unit: 'px/s²' },
      { key: 'flapForce', label: 'Fuerza aleteo', min: 240, max: 460, step: 10, unit: 'px/s' },
      { key: 'pipeSpeed', label: 'Velocidad scroll', min: 130, max: 360, step: 5, unit: 'px/s' },
      { key: 'pipeGap', label: 'Apertura tuberías', min: 112, max: 220, step: 4, unit: 'px' },
      { key: 'timeScale', label: 'Escala de tiempo', min: 0.25, max: 2, step: 0.05, unit: 'x' },
    ],
    spawnLabel: 'Añadir tubería',
  },
  frogger: {
    id: 'frogger',
    name: 'Frogger',
    repoFolder: 'frogger/',
    category: 'catalog',
    shortDesc: 'Saltos en cuadrícula, coches y troncos del río.',
    controls: 'WASD / Flechas: Saltar casilla',
    worldWidth: 800,
    worldHeight: 540,
    accent: '#22C55E',
    defaultConfig: { trafficSpeed: 120, logSpeed: 90, trafficMult: 1, hopCooldown: 0.12, timeScale: 1 },
    params: [
      { key: 'trafficSpeed', label: 'Velocidad tráfico', min: 60, max: 240, step: 10, unit: 'px/s' },
      { key: 'logSpeed', label: 'Velocidad troncos', min: 45, max: 180, step: 5, unit: 'px/s' },
      { key: 'trafficMult', label: 'Escalado nivel', min: 0.6, max: 1.8, step: 0.1, unit: 'x' },
      { key: 'hopCooldown', label: 'Cadencia salto', min: 0.06, max: 0.24, step: 0.02, unit: 's' },
      { key: 'timeScale', label: 'Escala de tiempo', min: 0.25, max: 2, step: 0.05, unit: 'x' },
    ],
    spawnLabel: 'Añadir vehículo',
  },
  galaxian: {
    id: 'galaxian',
    name: 'Galaxian',
    repoFolder: 'galaxian/',
    category: 'catalog',
    shortDesc: 'Dive bombing curvo y escalado de dificultad.',
    controls: 'A/D o ←/→: Mover · Espacio: Disparar',
    worldWidth: 800,
    worldHeight: 540,
    accent: '#A855F7',
    defaultConfig: { playerSpeed: 340, diveRate: 1, bulletSpeed: 540, fleetSpeed: 72, timeScale: 1 },
    params: [
      { key: 'playerSpeed', label: 'Velocidad nave', min: 200, max: 520, step: 10, unit: 'px/s' },
      { key: 'diveRate', label: 'Frecuencia picados', min: 0.5, max: 2.2, step: 0.1, unit: 'x' },
      { key: 'bulletSpeed', label: 'Velocidad láser', min: 340, max: 780, step: 20, unit: 'px/s' },
      { key: 'fleetSpeed', label: 'Velocidad flota', min: 36, max: 140, step: 4, unit: 'px/s' },
      { key: 'timeScale', label: 'Escala de tiempo', min: 0.25, max: 2, step: 0.05, unit: 'x' },
    ],
    spawnLabel: 'Lanzar atacante',
  },
  geometrywars: {
    id: 'geometrywars',
    name: 'Geometry Wars',
    repoFolder: 'geometrywars/',
    category: 'catalog',
    shortDesc: 'Twin-stick shooter vectorial con partículas.',
    controls: 'WASD/Flechas: Mover · Ratón/IJKL: Apuntar y disparar',
    worldWidth: 800,
    worldHeight: 540,
    accent: '#06B6D4',
    defaultConfig: { playerSpeed: 280, fireRate: 8, enemySpeed: 118, spawnRate: 1, timeScale: 1 },
    params: [
      { key: 'playerSpeed', label: 'Velocidad nave', min: 180, max: 440, step: 10, unit: 'px/s' },
      { key: 'fireRate', label: 'Cadencia disparo', min: 3, max: 16, step: 1, unit: '/s' },
      { key: 'enemySpeed', label: 'Velocidad enjambre', min: 65, max: 210, step: 5, unit: 'px/s' },
      { key: 'spawnRate', label: 'Intensidad oleada', min: 0.5, max: 2, step: 0.1, unit: 'x' },
      { key: 'timeScale', label: 'Escala de tiempo', min: 0.25, max: 2, step: 0.05, unit: 'x' },
    ],
    spawnLabel: 'Generar geometría',
  },
  hitandrun: {
    id: 'hitandrun',
    name: 'Hit & Run',
    repoFolder: 'hitandrun/',
    category: 'catalog',
    shortDesc: 'Beat\'em-up belt-scroll clásico con combos.',
    controls: 'WASD/Flechas: Mover · J/Espacio: Combo · K/X: Salto · L/C: Especial',
    worldWidth: 800,
    worldHeight: 540,
    accent: '#FB923C',
    defaultConfig: { playerSpeed: 215, damageMult: 1, enemySpeed: 110, enemyHpMult: 1, timeScale: 1 },
    params: [
      { key: 'playerSpeed', label: 'Velocidad luchador', min: 140, max: 320, step: 5, unit: 'px/s' },
      { key: 'damageMult', label: 'Multiplicador daño', min: 0.6, max: 2.2, step: 0.1, unit: 'x' },
      { key: 'enemySpeed', label: 'Velocidad enemigos', min: 60, max: 180, step: 5, unit: 'px/s' },
      { key: 'enemyHpMult', label: 'Resistencia enemigos', min: 0.5, max: 2, step: 0.1, unit: 'x' },
      { key: 'timeScale', label: 'Escala de tiempo', min: 0.25, max: 2, step: 0.05, unit: 'x' },
    ],
    spawnLabel: 'Invocar enemigo',
  },
  outrun: {
    id: 'outrun',
    name: 'Outrun',
    repoFolder: 'outrun/',
    category: 'catalog',
    shortDesc: 'Racer pseudo-3D costero con tráfico y parallax.',
    controls: '←/→ o A/D: Girar · ↑/W: Acelerar · ↓/S: Frenar · Espacio: Turbo',
    worldWidth: 800,
    worldHeight: 540,
    accent: '#EC4899',
    defaultConfig: { maxSpeed: 9600, trafficDensity: 1, curveFactor: 1, turboBoost: 1.28, timeScale: 1 },
    params: [
      { key: 'maxSpeed', label: 'Velocidad máxima', min: 6800, max: 13200, step: 200, unit: 'u/s' },
      { key: 'trafficDensity', label: 'Densidad tráfico', min: 0.4, max: 1.8, step: 0.1, unit: 'x' },
      { key: 'curveFactor', label: 'Curvas de costa', min: 0.4, max: 1.6, step: 0.1, unit: 'x' },
      { key: 'turboBoost', label: 'Impulso turbo', min: 1.1, max: 1.6, step: 0.05, unit: 'x' },
      { key: 'timeScale', label: 'Escala de tiempo', min: 0.25, max: 2, step: 0.05, unit: 'x' },
    ],
    spawnLabel: 'Añadir coche rival',
  },
  platformer: {
    id: 'platformer',
    name: 'Platformer',
    repoFolder: 'platformer/',
    category: 'catalog',
    shortDesc: 'Dash, wall jump y niveles de campaña.',
    controls: 'A/D o ←/→: Correr · W/↑/Espacio: Saltar · J/X/Shift: Dash',
    worldWidth: 800,
    worldHeight: 540,
    accent: '#F97316',
    defaultConfig: { moveSpeed: 265, jumpForce: 490, dashSpeed: 540, gravity: 1180, timeScale: 1 },
    params: [
      { key: 'moveSpeed', label: 'Velocidad carrera', min: 170, max: 390, step: 10, unit: 'px/s' },
      { key: 'jumpForce', label: 'Fuerza salto', min: 360, max: 640, step: 10, unit: 'px/s' },
      { key: 'dashSpeed', label: 'Velocidad dash', min: 360, max: 760, step: 20, unit: 'px/s' },
      { key: 'gravity', label: 'Gravedad', min: 760, max: 1650, step: 20, unit: 'px/s²' },
      { key: 'timeScale', label: 'Escala de tiempo', min: 0.25, max: 2, step: 0.05, unit: 'x' },
    ],
    spawnLabel: 'Añadir moneda',
  },
  pong: {
    id: 'pong',
    name: 'Pong',
    repoFolder: 'pong/',
    category: 'catalog',
    shortDesc: 'Física de palas con spin y modo 2 jugadores.',
    controls: 'W/S: Pala izq. · ↑/↓: Pala der. (2J) o Ratón (vs IA)',
    worldWidth: 800,
    worldHeight: 540,
    accent: '#10B981',
    defaultConfig: { paddleSpeed: 420, ballSpeed: 360, paddleHeight: 96, aiSkill: 0.82, twoPlayer: 0, timeScale: 1 },
    params: [
      { key: 'paddleSpeed', label: 'Velocidad paleta', min: 220, max: 700, step: 10, unit: 'px/s' },
      { key: 'ballSpeed', label: 'Velocidad bola', min: 200, max: 640, step: 10, unit: 'px/s' },
      { key: 'paddleHeight', label: 'Alto paleta', min: 56, max: 148, step: 4, unit: 'px' },
      { key: 'aiSkill', label: 'Precisión rival IA', min: 0.35, max: 1, step: 0.05 },
      { key: 'twoPlayer', label: 'Modo 2 jugadores (0/1)', min: 0, max: 1, step: 1 },
      { key: 'timeScale', label: 'Escala de tiempo', min: 0.25, max: 2, step: 0.05, unit: 'x' },
    ],
    spawnLabel: 'Lanzar bola extra',
  },
  racing: {
    id: 'racing',
    name: 'Racing',
    repoFolder: 'racing/',
    category: 'catalog',
    shortDesc: 'Carreras top-down con IA por waypoints.',
    controls: '↑/W: Acelerar · ↓/S: Frenar · ←/→ o A/D: Girar',
    worldWidth: 800,
    worldHeight: 540,
    accent: '#EF4444',
    defaultConfig: { maxSpeed: 290, turnRate: 3.1, aiSkill: 0.92, grip: 0.92, timeScale: 1 },
    params: [
      { key: 'maxSpeed', label: 'Velocidad bólido', min: 180, max: 420, step: 10, unit: 'px/s' },
      { key: 'turnRate', label: 'Agilidad giro', min: 1.8, max: 4.8, step: 0.1, unit: 'rad/s' },
      { key: 'aiSkill', label: 'Nivel IA rival', min: 0.5, max: 1.25, step: 0.05, unit: 'x' },
      { key: 'grip', label: 'Agarre en curva', min: 0.78, max: 0.98, step: 0.02 },
      { key: 'timeScale', label: 'Escala de tiempo', min: 0.25, max: 2, step: 0.05, unit: 'x' },
    ],
    spawnLabel: 'Añadir piloto IA',
  },
  invaders: {
    id: 'invaders',
    name: 'Space Invaders',
    repoFolder: 'space-invaders/',
    category: 'catalog',
    shortDesc: 'Formaciones enjambre, disparos y escudos.',
    controls: 'A/D o ←/→: Mover · Espacio: Disparar · P: Pausa',
    worldWidth: 800,
    worldHeight: 540,
    accent: '#F43F5E',
    defaultConfig: { playerSpeed: 330, bulletSpeed: 520, enemySpeed: 64, fireInterval: 1.35, timeScale: 1 },
    params: [
      { key: 'playerSpeed', label: 'Velocidad nave', min: 180, max: 540, step: 10, unit: 'px/s' },
      { key: 'bulletSpeed', label: 'Velocidad disparo', min: 320, max: 760, step: 20, unit: 'px/s' },
      { key: 'enemySpeed', label: 'Velocidad oleada', min: 28, max: 160, step: 4, unit: 'px/s' },
      { key: 'fireInterval', label: 'Intervalo enemigo', min: 0.45, max: 2.5, step: 0.05, unit: 's' },
      { key: 'timeScale', label: 'Escala de tiempo', min: 0.25, max: 2, step: 0.05, unit: 'x' },
    ],
    spawnLabel: 'Refuerzo invasor',
  },
  towerdefense: {
    id: 'towerdefense',
    name: 'Tower Defense',
    repoFolder: 'tower-defense/',
    category: 'catalog',
    shortDesc: 'Pathfinding BFS en grid y oleadas de creeps.',
    controls: 'Clic en casilla: Colocar/quitar torreta (50 oro)',
    worldWidth: 800,
    worldHeight: 540,
    accent: '#14B8A6',
    defaultConfig: { towerRange: 135, towerDamage: 18, creepSpeed: 74, startGold: 160, timeScale: 1 },
    params: [
      { key: 'towerRange', label: 'Alcance torreta', min: 85, max: 220, step: 5, unit: 'px' },
      { key: 'towerDamage', label: 'Daño disparo', min: 8, max: 45, step: 2 },
      { key: 'creepSpeed', label: 'Velocidad oleada', min: 40, max: 140, step: 4, unit: 'px/s' },
      { key: 'startGold', label: 'Oro inicial', min: 100, max: 350, step: 10 },
      { key: 'timeScale', label: 'Escala de tiempo', min: 0.25, max: 2, step: 0.05, unit: 'x' },
    ],
    spawnLabel: 'Lanzar oleada extra',
  },
  shmup: {
    id: 'shmup',
    name: 'Vertical Shmup',
    repoFolder: 'vertical-shmup/',
    category: 'catalog',
    shortDesc: 'Bullet-hell vertical con jefes y economía graze.',
    controls: 'WASD/Flechas: Mover · Shift: Enfoque · Espacio: Disparar',
    worldWidth: 800,
    worldHeight: 540,
    accent: '#E11D48',
    defaultConfig: { playerSpeed: 290, bulletDensity: 1, grazeRadius: 30, enemySpeed: 105, timeScale: 1 },
    params: [
      { key: 'playerSpeed', label: 'Velocidad caza', min: 170, max: 440, step: 10, unit: 'px/s' },
      { key: 'bulletDensity', label: 'Densidad cortinas', min: 0.5, max: 1.8, step: 0.1, unit: 'x' },
      { key: 'grazeRadius', label: 'Radio de graze', min: 18, max: 54, step: 2, unit: 'px' },
      { key: 'enemySpeed', label: 'Velocidad enemigos', min: 60, max: 190, step: 5, unit: 'px/s' },
      { key: 'timeScale', label: 'Escala de tiempo', min: 0.25, max: 2, step: 0.05, unit: 'x' },
    ],
    spawnLabel: 'Invocar jefe',
  },
};

export const GAME_ORDER: GameId[] = [
  'shogun',
  'streets',
  'breakout',
  'asteroids',
  'centipede',
  'echorunner',
  'flappybird',
  'frogger',
  'galaxian',
  'geometrywars',
  'hitandrun',
  'outrun',
  'platformer',
  'pong',
  'racing',
  'invaders',
  'towerdefense',
  'shmup',
];

export const STUDIO_GAME_IDS: GameId[] = ['shogun', 'streets'];
export const CATALOG_GAME_IDS: GameId[] = GAME_ORDER.filter(
  (id) => GAME_TEMPLATES[id].category === 'catalog',
);
