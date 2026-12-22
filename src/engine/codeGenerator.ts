import { GAME_TEMPLATES, type GameId } from './types';

const CLASS_NAMES: Record<GameId, string> = {
  shogun: 'SendaSamuraiGame',
  streets: 'FuriaUrbanaGame',
  breakout: 'ArkanoidGame',
  asteroids: 'AsteroidsGame',
  centipede: 'CentipedeGame',
  echorunner: 'EchoRunnerGame',
  flappybird: 'FlappyBirdGame',
  frogger: 'FroggerGame',
  galaxian: 'GalaxianGame',
  geometrywars: 'GeometryWarsGame',
  hitandrun: 'HitAndRunGame',
  outrun: 'OutrunGame',
  platformer: 'PlatformerGame',
  pong: 'PongGame',
  racing: 'RacingGame',
  invaders: 'SpaceInvadersGame',
  towerdefense: 'TowerDefenseGame',
  shmup: 'VerticalShmupGame',
};

export function generateGameBlueprint(gameId: GameId, config: Record<string, number>, seed: number): string {
  const meta = GAME_TEMPLATES[gameId];
  const className = CLASS_NAMES[gameId];
  const configJson = JSON.stringify(config, null, 2)
    .split('\n')
    .map((line, i) => (i === 0 ? line : `  ${line}`))
    .join('\n');

  if (gameId === 'shogun') {
    return `import {
  World,
  EventBus,
  SnapshotSerializer,
  SnapshotRestore,
  hashWorldSnapshot,
} from "@tiny-aster/core";

export const DEFAULT_CONFIG = ${configJson};

/**
 * ${meta.name} — basado en ${meta.repoFolder}
 * Carrera de persecución pseudo-3D estilo OutRun en Japón medieval.
 */
export class ${className} {
  public readonly gameId = "shogun";
  public readonly world = new World();
  public readonly eventBus = new EventBus();

  constructor(seed = ${seed}) {
    this.world.gameplayRandom.setSeed(seed);
    this.world.gameplayRandom.unlock();
    this.world.setResource("ScreenConfig", {
      width: ${meta.worldWidth},
      height: ${meta.worldHeight},
    });
    this.world.setResource("GameConfig", { ...DEFAULT_CONFIG });

    this.eventBus.on("PlaySFX", (payload: { name: string }) => {
      console.debug("[Senda del Samurái SFX]", payload.name);
    });

    this.spawnObstacle("fugitive", 0.12, 16500, DEFAULT_CONFIG.fugitiveSpeed);
    this.spawnObstacle("cart", -0.35, 3600, 1100);
    this.spawnObstacle("walker", 0.62, 5400, 420);
  }

  public spawnObstacle(
    kind: "cart" | "walker" | "merchant" | "fugitive",
    laneX: number,
    z: number,
    speed: number,
  ) {
    const e = this.world.createEntity();
    this.world.addComponent(e, {
      type: "RoadObstacle",
      kind,
      laneX,
      z,
      speed,
      halfWidth: kind === "cart" ? 0.25 : 0.15,
      variant: 0,
      passed: false,
      walkDir: 0,
    } as never);
    return e;
  }

  public saveSnapshot() {
    const snapshot = SnapshotSerializer.snapshot(this.world);
    return { snapshot, hash: hashWorldSnapshot(snapshot) };
  }

  public restoreSnapshot(snapshot: ReturnType<typeof SnapshotSerializer.snapshot>) {
    this.world.clear();
    SnapshotRestore.restore(this.world, snapshot);
    this.world.gameplayRandom.unlock();
  }
}
`;
  }

  if (gameId === 'streets' || gameId === 'hitandrun') {
    return `import {
  World,
  EventBus,
  SnapshotSerializer,
  SnapshotRestore,
  hashWorldSnapshot,
  type TransformComponent,
} from "@tiny-aster/core";

export const DEFAULT_CONFIG = ${configJson};

/**
 * ${meta.name} — carpeta ArcadeGames: ${meta.repoFolder}
 * Beat 'em up 2.5D belt-scroll con combos, armas, 10 pantallas y jefes.
 */
export class ${className} {
  public readonly gameId = "${gameId}";
  public readonly world = new World();
  public readonly eventBus = new EventBus();

  constructor(seed = ${seed}) {
    this.world.gameplayRandom.setSeed(seed);
    this.world.gameplayRandom.unlock();
    this.world.setResource("ScreenConfig", {
      width: ${meta.worldWidth},
      height: ${meta.worldHeight},
    });
    this.world.setResource("GameConfig", { ...DEFAULT_CONFIG });

    this.eventBus.on("PlaySFX", (payload: { name: string }) => {
      console.debug("[${meta.name} SFX]", payload.name);
    });

    this.spawnFighter("player", "hero", 160, 396, 100);
    this.spawnFighter("enemy", "galsia", 540, 365, 58);
    this.spawnFighter("enemy", "signal", 680, 425, 50);
  }

  public spawnFighter(
    team: "player" | "enemy",
    archetype: "hero" | "galsia" | "signal" | "donovan" | "boss",
    x: number,
    z: number,
    maxHp: number,
  ) {
    const e = this.world.createEntity();
    this.world.addComponent(e, {
      type: "Transform",
      x,
      y: z,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      worldX: x,
      worldY: z,
      worldRotation: 0,
      worldScaleX: 1,
      worldScaleY: 1,
      dirty: false,
    } as TransformComponent);
    this.world.addComponent(e, {
      type: "Fighter",
      team,
      archetype,
      z,
      y: 0,
      vy: 0,
      hp: maxHp,
      maxHp,
      facing: team === "player" ? 1 : -1,
    } as never);
    return e;
  }

  public saveSnapshot() {
    const snapshot = SnapshotSerializer.snapshot(this.world);
    return { snapshot, hash: hashWorldSnapshot(snapshot) };
  }

  public restoreSnapshot(snapshot: ReturnType<typeof SnapshotSerializer.snapshot>) {
    this.world.clear();
    SnapshotRestore.restore(this.world, snapshot);
    this.world.gameplayRandom.unlock();
  }
}
`;
  }

  if (gameId === 'asteroids') {
    return `import {
  World,
  EventBus,
  SnapshotSerializer,
  SnapshotRestore,
  hashWorldSnapshot,
  type TransformComponent,
  type VelocityComponent,
} from "@tiny-aster/core";
import { CanvasRenderer } from "@tiny-aster/renderer-canvas";

export const DEFAULT_CONFIG = ${configJson};

/**
 * ${meta.name} — carpeta ArcadeGames: ${meta.repoFolder}
 */
export class ${className} {
  public readonly world = new World();
  public readonly eventBus = new EventBus();
  public readonly renderer = new CanvasRenderer();

  constructor(seed = ${seed}) {
    this.world.gameplayRandom.setSeed(seed);
    this.world.setResource("ScreenConfig", {
      width: ${meta.worldWidth},
      height: ${meta.worldHeight},
    });
    this.world.setResource("GameConfig", { ...DEFAULT_CONFIG });
    this.spawnShip();
    this.spawnWave(1);
  }

  private spawnShip(): void {
    const ship = this.world.createEntity();
    this.world.addComponent(ship, {
      type: "Transform",
      x: ${meta.worldWidth / 2},
      y: ${meta.worldHeight / 2},
      rotation: -Math.PI / 2,
      scaleX: 1,
      scaleY: 1,
      worldX: ${meta.worldWidth / 2},
      worldY: ${meta.worldHeight / 2},
      worldRotation: -Math.PI / 2,
      worldScaleX: 1,
      worldScaleY: 1,
      dirty: false,
    } as TransformComponent);
    this.world.addComponent(ship, {
      type: "Velocity",
      vx: 0,
      vy: 0,
      angularVelocity: 0,
    } as VelocityComponent);
  }

  private spawnWave(wave: number): void {
    const count = 4 + wave;
    for (let i = 0; i < count; i++) {
      const rock = this.world.createEntity();
      const angle = this.world.gameplayRandom.nextFloat() * Math.PI * 2;
      const speed = DEFAULT_CONFIG.asteroidSpeed;
      this.world.addComponent(rock, {
        type: "Transform",
        x: this.world.gameplayRandom.nextFloat() * ${meta.worldWidth},
        y: -28,
        rotation: angle,
        scaleX: 1,
        scaleY: 1,
        worldX: 0,
        worldY: 0,
        worldRotation: angle,
        worldScaleX: 1,
        worldScaleY: 1,
        dirty: false,
      } as TransformComponent);
      this.world.addComponent(rock, {
        type: "Velocity",
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        angularVelocity: 0.4,
      } as VelocityComponent);
    }
  }

  public saveSnapshot() {
    const snapshot = SnapshotSerializer.snapshot(this.world);
    return { snapshot, hash: hashWorldSnapshot(snapshot) };
  }

  public restoreSnapshot(snapshot: ReturnType<typeof SnapshotSerializer.snapshot>) {
    this.world.clear();
    SnapshotRestore.restore(this.world, snapshot);
  }

  public render(ctx: CanvasRenderingContext2D): void {
    this.renderer.render(this.world, ctx);
  }
}
`;
  }

  return `import {
  World,
  EventBus,
  SnapshotSerializer,
  SnapshotRestore,
  hashWorldSnapshot,
} from "@tiny-aster/core";

export const DEFAULT_CONFIG = ${configJson};

/**
 * ${meta.name} — carpeta ArcadeGames: ${meta.repoFolder}
 * ${meta.shortDesc}
 * Controles: ${meta.controls}
 */
export class ${className} {
  public readonly gameId = "${gameId}";
  public readonly repoFolder = "${meta.repoFolder}";
  public readonly world = new World();
  public readonly eventBus = new EventBus();

  constructor(seed = ${seed}) {
    this.world.gameplayRandom.setSeed(seed);
    this.world.gameplayRandom.unlock();
    this.world.setResource("ScreenConfig", {
      width: ${meta.worldWidth},
      height: ${meta.worldHeight},
    });
    this.world.setResource("GameConfig", { ...DEFAULT_CONFIG });

    this.eventBus.on("PlaySFX", (payload: { name: string }) => {
      console.debug("[${meta.name} SFX]", payload.name);
    });

    const stateEntity = this.world.createEntity();
    this.world.addComponent(stateEntity, {
      type: "CatalogState",
      gameId: "${gameId}",
      score: 0,
      lives: 3,
      maxLives: 3,
      wave: 1,
      tick: 0,
      outcome: "none",
      secondaryLabel: "",
      secondaryValue: "",
      stageIndex: 1,
      stageName: "${meta.name}",
      totalStages: 1,
      elapsed: 0,
      cooldown: 0,
      timer: 0,
      shake: 0,
      data: {},
    } as never);
  }

  public spawnActor(kind: string, x: number, y: number, vx = 0, vy = 0) {
    const entity = this.world.createEntity();
    this.world.addComponent(entity, {
      type: "CatalogActor",
      kind,
      x,
      y,
      vx,
      vy,
      w: 24,
      h: 24,
      r: 12,
      hp: 1,
      maxHp: 1,
      angle: 0,
      color: "${meta.accent}",
      tag: "",
      a: 0,
      b: 0,
      c: 0,
      d: 0,
    } as never);
    return entity;
  }

  public saveSnapshot() {
    const snapshot = SnapshotSerializer.snapshot(this.world);
    return { snapshot, hash: hashWorldSnapshot(snapshot) };
  }

  public restoreSnapshot(snapshot: ReturnType<typeof SnapshotSerializer.snapshot>) {
    this.world.clear();
    SnapshotRestore.restore(this.world, snapshot);
    this.world.gameplayRandom.unlock();
  }
}
`;
}
