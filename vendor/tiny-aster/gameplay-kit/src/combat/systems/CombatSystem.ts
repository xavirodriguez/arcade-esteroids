import { System, World, Entity, CoreComponentRegistry, EventRegistry, WorldUtils, EventBus, CollisionEventsComponent, HealthComponent, VelocityComponent, WorldCommandBuffer } from "@tiny-aster/core";
import { DamageComponent, FactionComponent } from "../components/CombatComponents";
import type { CombatEvents } from "./CombatEventUtils";

/**
 * CombatSystem processes physical collision contacts and resolves damage and faction rules.
 * Runs deterministically as part of the simulation lifecycle.
 * @public
 */
/**
 * Minimal component registry contract required by {@link CombatSystem}.
 *
 * `Damage` and `Faction` are optional so that games which do not use damageable
 * entities (e.g. Arkanoid) can still register the system without declaring
 * components they never attach. The system treats their absence as "no damage".
 *
 * @public
 */
export interface CombatComponentRegistry extends CoreComponentRegistry {
  Damage: DamageComponent;
  Faction: FactionComponent;
}

export class CombatSystem<
  TComponents extends CombatComponentRegistry = CombatComponentRegistry,
  TEvents extends EventRegistry = EventRegistry
> extends System<TComponents, TEvents> {
  // Safe for determinism/rollback. Reusable Set avoids per-tick heap allocations during combat resolution.
  private destroyedEntities = new Set<number>();

  // Tracks entities already reclaimed this tick so reclaimEntity is never called twice
  // on the same entity (which would double-release its ComponentSetPool slot).
  private reclaimedEntities = new Set<number>();

  constructor() {
    super();
  }

  public update(world: World<TComponents, TEvents>, _deltaTime: number): void {
    if (world.getResource("IsPaused") === true) return;
    const entitiesWithEvents = world.query("CollisionEvents" as Extract<keyof TComponents, string>);
    this.destroyedEntities.clear();
    this.reclaimedEntities.clear();

    // Step 1: Iterate over collision pairs (both physical collisions and trigger entry overlaps)
    const len = entitiesWithEvents.length;
    // Safe for determinism/rollback. Sequential indexed loop eliminates per-tick iterator allocations.
    for (let i = 0; i < len; i++) {
      const entityA = entitiesWithEvents[i];
      const colComp = world.getComponent(entityA, "CollisionEvents" as Extract<keyof TComponents, string>) as CollisionEventsComponent | undefined;
      if (!colComp) continue;

      // Process physical collisions
      if (colComp.collisions) {
        const cLen = colComp.collisions.length;
        for (let j = 0; j < cLen; j++) {
          const collision = colComp.collisions[j];
          const entityB = collision.otherEntity;
          this.processCollisionPair(world, entityA, entityB);
        }
      }

      // Process trigger entry overlaps (e.g. for trigger-based projectiles or bullet/enemy overlaps)
      if (colComp.triggersEntered) {
        const tLen = colComp.triggersEntered.length;
        for (let j = 0; j < tLen; j++) {
          const entityB = colComp.triggersEntered[j];
          this.processCollisionPair(world, entityA, entityB);
        }
      }
    }
  }

  /**
   * Evaluates and applies damage if attacker has Damage component and target has Health component.
   */
  private resolveDamageDirection(
    world: World<TComponents, TEvents>,
    attacker: Entity,
    target: Entity,
    destroyedEntities: Set<number>
  ): void {
    if (destroyedEntities.has(attacker) || destroyedEntities.has(target)) return;

    const damageKey = "Damage" as Extract<keyof TComponents, string>;
    const healthKey = "Health" as Extract<keyof TComponents, string>;
    const factionKey = "Faction" as Extract<keyof TComponents, string>;
    const deadKey = "Dead" as Extract<keyof TComponents, string>;

    const damageComp = world.getComponent(attacker, damageKey) as DamageComponent | undefined;
    const healthComp = world.getComponent(target, healthKey) as HealthComponent | undefined;

    if (!damageComp || !healthComp) return;

    // 1. Faction Check (Friendly Fire prevention)
    const factionA = world.getComponent(attacker, factionKey) as FactionComponent | undefined;
    const factionB = world.getComponent(target, factionKey) as FactionComponent | undefined;

    if (factionA && factionB && factionA.faction === factionB.faction) {
      // Friendly fire: deny damage unless friendlyFire is explicitly true
      if (!damageComp.friendlyFire) {
        return;
      }
    }

    // 2. Invulnerability check
    if (healthComp.invulnerableRemaining !== undefined && healthComp.invulnerableRemaining > 0) {
      return;
    }

    // 3. Skip if target is already marked dead
    if (world.hasComponent(target, deadKey)) {
      return;
    }

    // 4. Calculate and apply damage
    const prevHealth = healthComp.current;
    if (prevHealth <= 0) return; // Already dead

    const dmgAmount = damageComp.amount;
    const nextHealth = Math.max(0, prevHealth - dmgAmount);

    // Safe for determinism/rollback. Fetching getMutableComponent directly avoids per-hit callback closure allocations.
    const mutableHealth = world.getMutableComponent(target, healthKey) as HealthComponent | undefined;
    if (mutableHealth) {
      mutableHealth.current = nextHealth;
    }

    // This system emits combat events by construction, so it views the bus
    // through CombatEvents regardless of the game's declared TEvents. The
    // payloads below are checked against CombatHitEvent/CombatDeathEvent.
    const eventBus = world.getEventBus() as EventBus<CombatEvents>;

    // Emit combat:hit deferred event
    if (eventBus) {
      // Sample attacker velocity before the consumption policy reclaims/resets it.
      // Deferred listeners run after the tick's systems, by which point the pooled
      // component set may already be reset (e.g. destroy-entity bullets).
      const attackerVelocity = world.getComponent(attacker, "Velocity" as Extract<keyof TComponents, string>) as VelocityComponent | undefined;

      eventBus.emitDeferred("combat:hit", {
        targetEntity: target,
        sourceEntity: attacker,
        amount: dmgAmount,
        remainingHealth: nextHealth,
        category: damageComp.category,
        ...(attackerVelocity
          ? { sourceVelocity: { vx: attackerVelocity.vx, vy: attackerVelocity.vy } }
          : {})
      });
    }

    // Emit combat:death if target died
    if (nextHealth <= 0) {
      // Generic indexed access cannot prove {type:"Dead"} satisfies
      // TComponents["Dead"] for an unresolved TComponents (same pattern as
      // ComboSystem's concrete casts); DeadComponent is a fieldless tag.
      world.getCommandBuffer().addComponent(target, { type: "Dead" } as Parameters<WorldCommandBuffer<TComponents>["addComponent"]>[1]);

      if (eventBus) {
        eventBus.emitDeferred("combat:death", {
          entity: target,
          sourceEntity: attacker,
          category: damageComp.category
        });
      }
    }

    // 5. Apply Damage Component Consumption Policy
    const policy = damageComp.consumption || "none";
    if (policy === "destroy-entity") {
      this.reclaimAndDestroy(world, attacker);
      destroyedEntities.add(attacker);
    } else if (policy === "remove-component") {
      world.getCommandBuffer().removeComponent(attacker, "Damage" as Extract<keyof TComponents, string>);
    }
  }

  /**
   * Safe reclamation and removal of an entity.
   */
  private reclaimAndDestroy(world: World<TComponents, TEvents>, entity: Entity): void {
    if (this.reclaimedEntities.has(entity)) return;
    if (!WorldUtils.isEntityActive(world, entity)) return;
    this.reclaimedEntities.add(entity);
    world.reclaimEntity(entity);
  }

  /**
   * Helper to verify if an entity exists in the world.
   */
  private entityExists(world: World<TComponents, TEvents>, entity: Entity): boolean {
    return WorldUtils.isEntityActive(world, entity);
  }

  /**
   * Process a collision pair with double-security checks and bidirectional damage resolution.
   * Extracted to avoid duplication between physical collisions and trigger overlaps.
   */
  private processCollisionPair(
    world: World<TComponents, TEvents>,
    entityA: Entity,
    entityB: Entity
  ): void {
    // Double Security A: Process each pair exactly once
    if (entityA >= entityB) return;

    // Double Security B: Ensure both entities still exist and aren't already queued for destruction
    if (!WorldUtils.isEntityActive(world, entityA) || !WorldUtils.isEntityActive(world, entityB)) return;
    if (this.destroyedEntities.has(entityA) || this.destroyedEntities.has(entityB)) return;

    // Resolve damage in both directions (A damages B, and B damages A)
    this.resolveDamageDirection(world, entityA, entityB, this.destroyedEntities);
    this.resolveDamageDirection(world, entityB, entityA, this.destroyedEntities);
  }
}
