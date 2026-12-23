import {
  BaseGame,
  BoundarySystem,
  CollisionSystem2D,
  ComboSystem,
  HierarchySystem,
  JuiceSystem,
  PhysicsIntegrateSystem,
  ScreenShakeSystem,
  SystemPhase,
  TTLSystem,
  TouchInputState,
  type BaseGameConfig,
  type CompactInputFrame,
} from '@tiny-aster/core';
import rawConfig from './config/asteroids.json';
import {
  AsteroidsConfigSchema,
  type AsteroidsConfig,
} from './types/config';
import type { AsteroidsComponentRegistry } from './types/components';
import type { AsteroidsEvents } from './types/events';
import type { AsteroidsInputMap, AsteroidsStateSnapshot } from './types/state';
import {
  createCameraEntity,
  createGameStateEntity,
  createPlayerEntity,
  spawnInitialWave,
} from './EntityFactory';
import { AsteroidsInputSystem } from './systems/AsteroidsInputSystem';
import { AsteroidsShipSystem } from './systems/AsteroidsShipSystem';
import { AsteroidsSaucerSystem } from './systems/AsteroidsSaucerSystem';
import { AsteroidsCollisionSystem } from './systems/AsteroidsCollisionSystem';
import { AsteroidsRulesSystem } from './systems/AsteroidsRulesSystem';

export interface AsteroidsGameOptions
  extends BaseGameConfig<AsteroidsComponentRegistry, AsteroidsEvents, AsteroidsInputMap> {
  configOverride?: Partial<AsteroidsConfig>;
}

const INPUT_BITS = {
  LEFT: 1 << 0,
  RIGHT: 1 << 1,
  THRUST: 1 << 2,
  BRAKE: 1 << 3,
  FIRE: 1 << 4,
  SHIELD: 1 << 5,
  HYPERSPACE: 1 << 6,
} as const;

export class AsteroidsGame extends BaseGame<
  AsteroidsStateSnapshot,
  AsteroidsInputMap,
  AsteroidsComponentRegistry,
  AsteroidsEvents
> {
  public readonly gameConfig: AsteroidsConfig;
  public readonly touchInput: TouchInputState;

  constructor(options: AsteroidsGameOptions = {}) {
    super({
      ...options,
      gameId: options.gameId ?? 'asteroids',
    });

    const parsed = AsteroidsConfigSchema.parse({
      ...rawConfig,
      ...(options.configOverride ?? {}),
    });
    this.gameConfig = parsed;
    this.touchInput = new TouchInputState();

    this.world.setResource('AsteroidsConfig', this.gameConfig);
    this.world.setResource('TouchInputState', this.touchInput);
    this.world.setResource('ScreenConfig', {
      width: this.gameConfig.arena.width,
      height: this.gameConfig.arena.height,
      pixelRatio: 1,
    });
  }

  protected override async onRegisterSystems(): Promise<void> {
    this.world.setResource('AsteroidsConfig', this.gameConfig);
    this.world.setResource('TouchInputState', this.touchInput);
    this.world.setResource('ScreenConfig', {
      width: this.gameConfig.arena.width,
      height: this.gameConfig.arena.height,
      pixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
    });

    // Input phase
    this.world.addSystem(new AsteroidsInputSystem(), {
      phase: SystemPhase.Input,
      priority: 10,
    });

    // Simulation phase (uses core PhysicsIntegrateSystem, replacing deprecated MovementSystem)
    this.world.addSystem(new AsteroidsShipSystem(), {
      phase: SystemPhase.Simulation,
      priority: 10,
    });
    this.world.addSystem(new AsteroidsSaucerSystem(), {
      phase: SystemPhase.Simulation,
      priority: 8,
    });
    this.world.addSystem(new PhysicsIntegrateSystem(), {
      phase: SystemPhase.Simulation,
      priority: 0,
    });
    this.world.addSystem(new BoundarySystem(), {
      phase: SystemPhase.Simulation,
      priority: -10,
    });
    this.world.addSystem(new TTLSystem(), {
      phase: SystemPhase.Simulation,
      priority: -20,
    });
    this.world.addSystem(new ComboSystem(), {
      phase: SystemPhase.Simulation,
      priority: -30,
    });
    this.world.addSystem(new JuiceSystem(), {
      phase: SystemPhase.Simulation,
      priority: -40,
    });

    // Transform phase (syncs worldX/worldY/worldRotation for rendering and CollisionSystem2D)
    this.world.addSystem(new HierarchySystem(), {
      phase: SystemPhase.Transform,
      priority: 0,
    });

    // Collision phase
    this.world.addSystem(new CollisionSystem2D(), {
      phase: SystemPhase.Collision,
      priority: 10,
    });

    // Game rules phase
    this.world.addSystem(new AsteroidsCollisionSystem(), {
      phase: SystemPhase.GameRules,
      priority: 10,
    });
    this.world.addSystem(new AsteroidsRulesSystem(), {
      phase: SystemPhase.GameRules,
      priority: 0,
    });

    // Presentation phase
    this.world.addSystem(new ScreenShakeSystem(), {
      phase: SystemPhase.Presentation,
      priority: 0,
    });
  }

  protected override async onInitializeEntities(): Promise<void> {
    createCameraEntity(this.world, this.gameConfig);
    createGameStateEntity(this.world, this.gameConfig);
    createPlayerEntity(this.world, this.gameConfig);
    spawnInitialWave(this.world, this.gameConfig, this.getSeed());
  }

  protected override onApplyInputFrame(input: CompactInputFrame): void {
    const bits = input.b ?? 0;
    if (bits === 0) return;
    this.touchInput.setButton('left', (bits & INPUT_BITS.LEFT) !== 0);
    this.touchInput.setButton('right', (bits & INPUT_BITS.RIGHT) !== 0);
    this.touchInput.setButton('thrust', (bits & INPUT_BITS.THRUST) !== 0);
    this.touchInput.setButton('brake', (bits & INPUT_BITS.BRAKE) !== 0);
    this.touchInput.setButton('fire', (bits & INPUT_BITS.FIRE) !== 0);
    this.touchInput.setButton('shield', (bits & INPUT_BITS.SHIELD) !== 0);
    this.touchInput.setButton('hyperspace', (bits & INPUT_BITS.HYPERSPACE) !== 0);
  }

  public override update(dt: number): void {
    const clampedDt = Math.min(Math.max(dt, 0), 0.05);
    this.runDeterministicStep(clampedDt);
  }

  protected override onTeardown(): void {
    this.touchInput.reset();
  }

  public override getGameState(): AsteroidsStateSnapshot {
    const states = this.world.query('AsteroidsGameState');
    const gs = states.length > 0 ? this.world.getComponent(states[0], 'AsteroidsGameState') : undefined;
    const combo = states.length > 0 ? this.world.getComponent(states[0], 'Combo') : undefined;
    const players = this.world.query('AsteroidsPlayer');
    const player = players.length > 0 ? this.world.getComponent(players[0], 'AsteroidsPlayer') : undefined;
    const asteroidsRemaining = this.world.query('AsteroidsAsteroid').length;

    const phase = gs?.phase ?? 'playing';
    return {
      phase,
      score: gs?.score ?? 0,
      bestScore: gs?.bestScore ?? 0,
      lives: gs?.lives ?? 0,
      maxLives: gs?.maxLives ?? this.gameConfig.player.startingLives,
      level: gs?.level ?? 1,
      maxLevels: gs?.maxLevels ?? this.gameConfig.waves.maxLevels,
      levelName: gs?.levelName ?? '',
      biome: gs?.biome ?? 'deep-indigo',
      combo: combo?.combo ?? 0,
      multiplier: combo?.multiplier ?? 1,
      shieldEnergy: player?.shieldEnergy ?? 0,
      shieldMax: player?.shieldMax ?? this.gameConfig.player.shieldMax,
      shieldActive: player?.shieldActive ?? false,
      hyperspaceCooldown: player?.hyperspaceCooldown ?? 0,
      asteroidsRemaining,
      asteroidsDestroyed: gs?.asteroidsDestroyed ?? 0,
      saucersDestroyed: gs?.saucersDestroyed ?? 0,
      shardsCollected: gs?.shardsCollected ?? 0,
      elapsedTime: gs?.elapsedTime ?? 0,
      tick: this.world.tick,
      entityCount: this.world.entities.length,
      isVictory: phase === 'victory',
      isGameOver: phase === 'gameover',
    };
  }

  public override isGameOver(): boolean {
    const state = this.getGameState();
    return state.isGameOver || state.isVictory;
  }

  public getTouchInput(): TouchInputState {
    return this.touchInput;
  }
}

export { INPUT_BITS as ASTEROIDS_INPUT_BITS };
