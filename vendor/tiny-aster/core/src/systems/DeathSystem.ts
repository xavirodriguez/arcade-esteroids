import { System } from "../ecs/System";
import { World } from "../ecs/World";
import { CoreComponentRegistry } from "../ecs/CoreComponents";
import { getGameplaySystemContextAndEntities } from "./systemHelpers";

/**
 * System that monitors player health and position to detect death.
 * It marks the player as Dead, updates the RunState, and dispatches the "PlayerDied" event.
 * @public
 */
export class DeathSystem extends System<CoreComponentRegistry> {
  /** Executes health and death-plane checks across active player entities. */
  public update(world: World<CoreComponentRegistry>, _deltaTime: number): void {
    const ctx = getGameplaySystemContextAndEntities(world, "PlatformerInput", "Transform");
    if (!ctx) return;
    const { runState, eventBus, entities: players } = ctx;
    const deathPlaneY = world.getResource<number>("DeathPlaneY") ?? 1000;

    for (let i = 0; i < players.length; i++) {
      const playerEntity = players[i];

      // If already marked as Dead component, skip
      if (world.hasComponent(playerEntity, "Dead")) {
        continue;
      }

      let isDead = false;

      // 1. Check health
      if (world.hasComponent(playerEntity, "Health")) {
        const health = world.getComponent(playerEntity, "Health")!;
        if (health.current <= 0) {
          isDead = true;
        }
      }

      // 2. Check death plane
      if (!isDead) {
        const trans = world.getComponent(playerEntity, "Transform")!;
        if (trans.y >= deathPlaneY) {
          isDead = true;
        }
      }

      if (isDead) {
        // Mark as dead (add Dead component)
        world.commands.addComponent(playerEntity, {
          type: "Dead"
        });

        // Update RunState (skip life/death penalties during infinite-lives onboarding)
        const isOnboardingInfiniteLives =
          world.getResource("OnboardingMode") === true &&
          world.getResource("OnboardingInfiniteLives") !== false;
        if (runState && !isOnboardingInfiniteLives) {
          runState.deaths++;
          runState.lives--;
          runState.attempt++;
        }

        // Emit PlayerDied event
        if (eventBus) {
          eventBus.emitDeferred("PlayerDied", {
            playerEntity
          });
        }
      }
    }
  }
}
