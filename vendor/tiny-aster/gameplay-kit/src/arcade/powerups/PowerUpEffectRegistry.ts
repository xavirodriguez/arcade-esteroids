import { World, Component, CoreComponentRegistry, VelocityComponent, InvulnerableComponent, PlatformerJumperComponent } from "@tiny-aster/core";

/** Dash unlock granted by `dash_unlock` (mirrors the platformer Dash component shape). */
export interface DashUnlockedComponent extends Component {
  type: "DashUnlocked";
  unlocked: boolean;
  dashSpeed: number;
  cooldown: number;
  cooldownMax: number;
  dashTimeRemaining: number;
}

/** Wall-jump unlock granted by `wall_jump_unlock` (mirrors the platformer WallJump component shape). */
export interface WallJumpUnlockedComponent extends Component {
  type: "WallJumpUnlocked";
  unlocked: boolean;
}

/**
 * GameState carries score/lives only in some games' registries; core's
 * GameState is `{ mode?: unknown }`. Read/write numeric fields defensively
 * instead of casting the state to a guessed shape.
 */
function numericField(state: unknown, key: string): number | undefined {
  if (typeof state !== "object" || state === null) return undefined;
  const value = (state as Record<string, unknown>)[key];
  return typeof value === "number" ? value : undefined;
}

function setNumericField(state: unknown, key: string, value: number): void {
  if (typeof state !== "object" || state === null) return;
  (state as Record<string, unknown>)[key] = value;
}

/**
 * Interface representing a power-up effect.
 * @public
 */
export interface IPowerUpEffect {
  apply(world: World<CoreComponentRegistry>, playerEntity: number): void;
}

/**
 * Common power-up effects reusable across arcade games.
 * @public
 */
export const COMMON_POWERUP_EFFECTS: Record<string, IPowerUpEffect> = {
  speed_boost: {
    apply(w: World<CoreComponentRegistry>, player: number) {
      if (w.hasComponent(player, "Velocity")) {
        w.mutateComponent(player, "Velocity", (v: VelocityComponent) => {
          v.vx *= 1.5;
          v.vy *= 1.5;
        });
      }
    }
  },
  shield: {
    apply(w: World<CoreComponentRegistry>, player: number) {
      if (!w.hasComponent(player, "Invulnerable")) {
        w.getCommandBuffer().addComponent(player, {
          type: "Invulnerable",
          remaining: 5.0
        } as InvulnerableComponent);
      } else {
        w.mutateComponent(player, "Invulnerable", (inv: InvulnerableComponent) => {
          inv.remaining = Math.max(inv.remaining, 5.0);
        });
      }
    }
  },
  extra_life: {
    apply(w: World<CoreComponentRegistry>, _player: number) {
      if (w.getSingleton("GameState")) {
        w.mutateSingleton("GameState", (state) => {
          const lives = numericField(state, "lives");
          if (lives !== undefined) {
            setNumericField(state, "lives", Math.min(5, lives + 1));
          }
        });
      }
    }
  },
  score_multiplier: {
    apply(w: World<CoreComponentRegistry>, _player: number) {
      if (w.getSingleton("GameState")) {
        w.mutateSingleton("GameState", (state) => {
          const score = numericField(state, "score");
          if (score !== undefined) {
            setNumericField(state, "score", score + 500);
          }
        });
      }
    }
  },
  double_jump: {
    apply(world: World<CoreComponentRegistry>, player: number) {
      if (world.hasComponent(player, "PlatformerJumper")) {
        world.mutateComponent(player, "PlatformerJumper", (j: PlatformerJumperComponent) => {
          j.maxJumps = 2;
          j.jumpsRemaining = 2;
        });
      }
    }
  },
  dash_unlock: {
    apply(world: World<CoreComponentRegistry>, _player: number) {
      const comp: DashUnlockedComponent = {
        type: "DashUnlocked",
        unlocked: true,
        dashSpeed: 500,
        cooldown: 0,
        cooldownMax: 0.8,
        dashTimeRemaining: 0
      };
      world.getCommandBuffer().addComponent(_player, comp);
    }
  },
  wall_jump_unlock: {
    apply(world: World<CoreComponentRegistry>, player: number) {
      const comp: WallJumpUnlockedComponent = {
        type: "WallJumpUnlocked",
        unlocked: true
      };
      world.getCommandBuffer().addComponent(player, comp);
    }
  }
};

/**
 * Registry class for managing power-up effects in a game instance.
 * @public
 */
export class PowerUpEffectRegistry {
  private effects = new Map<string, IPowerUpEffect>();

  constructor(includeDefaults = true) {
    if (includeDefaults) {
      for (const [type, effect] of Object.entries(COMMON_POWERUP_EFFECTS)) {
        this.register(type, effect);
      }
    }
  }

  public register(type: string, effect: IPowerUpEffect): this {
    this.effects.set(type, effect);
    return this;
  }

  public get(type: string): IPowerUpEffect | undefined {
    return this.effects.get(type);
  }

  public has(type: string): boolean {
    return this.effects.has(type);
  }

  public toRecord(): Record<string, IPowerUpEffect> {
    const record: Record<string, IPowerUpEffect> = {};
    for (const [type, effect] of this.effects.entries()) {
      record[type] = effect;
    }
    return record;
  }

  /**
   * Helper to attach this registry (both as class and legacy Record object resource) into World resources.
   */
  public attachToWorld(world: World<CoreComponentRegistry>): void {
    world.setResource("PowerUpEffectRegistry", this);
    world.setResource("PowerUpEffects", this.toRecord());
  }
}
