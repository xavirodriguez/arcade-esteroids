import { World, PhysicsUtils, CoreComponentRegistry, ComponentRegistry, EventRegistry, BlueprintRegistryMap, RunState, IAudioPlayer } from "@tiny-aster/core";

export interface ContactDamageConfig {
  contactDistance?: number;
  invulnerabilityDuration?: number;
  damageAmount?: number;
  hitFlashFrames?: number;
  screenShakeIntensity?: number;
  screenShakeDuration?: number;
  sfxName?: string;
}

/** Default configuration for contact damage and invulnerability. */
export const DEFAULT_CONTACT_DAMAGE_CONFIG: ContactDamageConfig = {
  contactDistance: 20,
  invulnerabilityDuration: 1.0,
  damageAmount: 1,
  hitFlashFrames: 8,
  screenShakeIntensity: 12,
  screenShakeDuration: 0.25,
  sfxName: "hit"
};

/**
 * Helper to update run elapsed time and evaluate level completion.
 * Returns true if the run is complete.
 */
export function updateRunProgress<
  TComponents extends ComponentRegistry = CoreComponentRegistry,
  TEvents extends EventRegistry = EventRegistry,
  TBlueprints extends BlueprintRegistryMap<TComponents> = BlueprintRegistryMap<TComponents>
>(
  world: World<TComponents, TEvents, TBlueprints>,
  dt: number,
  completionCondition?: (runState: RunState) => boolean
): boolean {
  const runState = world.getResource<RunState>("RunState");
  if (!runState) return false;

  runState.elapsedTime += dt;
  if (completionCondition) {
    return completionCondition(runState);
  }
  return false;
}

/**
 * Updates player invulnerability timers and checks for contact damage with enemy entities.
 *
 * @param world - ECS world instance.
 * @param deltaTime - Frame delta time in seconds.
 * @param config - Optional configuration for contact damage, timers, and effects.
 * @public
 */
export function updatePlayerInvulnerabilityAndContactDamage(
  world: World<CoreComponentRegistry>,
  deltaTime: number,
  config: ContactDamageConfig = DEFAULT_CONTACT_DAMAGE_CONFIG
): void {
  const contactDist = config.contactDistance ?? 20;
  const contactDistSq = contactDist * contactDist;
  const invDuration = config.invulnerabilityDuration ?? 1.0;
  const damageAmount = config.damageAmount ?? 1;
  const hitFlash = config.hitFlashFrames ?? 8;

  const players = world.query("PlatformerInput", "Health", "Transform");
  const enemies = world.query("Enemy", "Transform");

  for (let p = 0; p < players.length; p++) {
    const player = players[p];
    const pHealth = world.getComponent(player, "Health")!;
    const pTrans = world.getComponent(player, "Transform")!;

    // Handle invulnerability blink timers
    let invRemaining = pHealth.invulnerableRemaining ?? 0;
    if (invRemaining > 0) {
      invRemaining = PhysicsUtils.tickTimer(invRemaining, deltaTime);
      const mutableHealth = world.getMutableComponent(player, "Health");
      if (mutableHealth) {
        mutableHealth.invulnerableRemaining = invRemaining;
      }
    }

    if (invRemaining > 0) continue;

    // Contact check with all active enemies
    let hit = false;
    for (let e = 0; e < enemies.length; e++) {
      const enemy = enemies[e];
      if (world.hasComponent(enemy, "Dead")) continue;
      const eHealth = world.getComponent(enemy, "Health");
      if (eHealth && eHealth.current <= 0) continue;
      const eCollider = world.getComponent(enemy, "Collider2D");
      if (eCollider && eCollider.enabled === false) continue;
      const eStateMachine = world.getComponent(enemy, "StateMachine");
      if (eStateMachine && eStateMachine.currentState === "Stunned") continue;

      const eTrans = world.getComponent(enemy, "Transform")!;

      const dx = pTrans.x - eTrans.x;
      const dy = pTrans.y - eTrans.y;

      if (dx * dx + dy * dy < contactDistSq) {
        hit = true;
        break;
      }
    }

    if (hit) {
      const mutableHealth = world.getMutableComponent(player, "Health");
      if (mutableHealth) {
        mutableHealth.current -= damageAmount;
        mutableHealth.invulnerableRemaining = invDuration;
      }

      if (hitFlash > 0) {
        const mutableRender = world.getMutableComponent(player, "Render");
        if (mutableRender) {
          mutableRender.hitFlashFrames = hitFlash;
        }
      }

      if (config.screenShakeIntensity) {
        const cameras = world.query("Camera2D");
        for (let c = 0; c < cameras.length; c++) {
          world.commands.addComponent(cameras[c], {
            type: "ScreenShake",
            intensity: config.screenShakeIntensity,
            duration: config.screenShakeDuration ?? 0.25,
            remaining: config.screenShakeDuration ?? 0.25
          });
        }
      }

      if (!world.isReSimulating) {
        const audio = world.getResource<IAudioPlayer>("AudioPlayer") || world.getResource<IAudioPlayer>("Audio");
        if (audio) {
          audio.playSFX(config.sfxName ?? "hit");
        } else {
          const eventBus = world.getEventBus();
          if (eventBus) {
            eventBus.emit("PlaySFX", { name: config.sfxName ?? "hit" });
          }
        }
      }
    }
  }
}
