import { ComponentRegistry, ComponentType, DeepReadonly } from "./Component";
import type { CoreComponentRegistry } from "./CoreComponents";
import { Entity, packEntity, unpackEntityIndex, unpackEntityGeneration } from "./Entity";
import { EventRegistry, EventBus } from "../events/EventBus";
import { Query } from "./Query";
import type { System, SystemConfig } from "./System";
import { Schedule } from "./Schedule";
import { SeededRandom } from "../random/SeededRandom";
import { isRecord } from "../utils/guards";
import type { WorldSnapshot } from "../snapshots/WorldSnapshot";
import { SnapshotSerializer } from "../snapshots/SnapshotSerializer";
import { SnapshotRestore } from "../snapshots/SnapshotRestore";
import { SnapshotSerializerSoA } from "../snapshots/SnapshotSerializerSoA";
import { SnapshotRestoreSoA } from "../snapshots/SnapshotRestoreSoA";
import { WorldCommandBuffer } from "./WorldCommandBuffer";
import type { BlueprintDefinition } from "./BlueprintRegistry";
import { ComponentCloner } from "./ComponentCloner";
import { ComponentStorage, MapStorage, SparseSetStorage } from "./storage";
import type { InternalWorldAccess } from "../snapshots/SnapshotInternalAccess";
import { registerEntityComponent, restoreComponentStorage } from "../snapshots/SnapshotInternalAccess";
import type { TrailComponent } from "./CoreComponents";

declare const __DEV__: boolean;

if (typeof __DEV__ === "undefined") {
  (globalThis as unknown as { __DEV__: boolean }).__DEV__ = process.env.NODE_ENV !== "production";
}

const isDev = typeof __DEV__ !== "undefined"
  ? __DEV__
  : (process.env.NODE_ENV !== "production");

/**
 * Map type for blueprint definitions.
 * @public
 */
export type BlueprintRegistryMap<
  TComponents extends ComponentRegistry,
  TEvents extends EventRegistry = EventRegistry
> = Record<string, BlueprintDefinition<TComponents, TEvents, unknown>>;

/**
 * The World acts as the central container for an ECS (Entity Component System) simulation.
 * It manages entities, components, systems, and resources.
 *
 * @remarks
 * This implementation is designed to support reproducible simulations when provided with consistent
 * initial states and stable inputs. It aims to minimize non-deterministic factors in the core
 * simulation logic; however, reproducibility is conditional and depends on several factors:
 * - Floating-point precision: Behavior may vary across different JS engines, WASM runtimes, or hardware platforms.
 * - User-defined logic: Non-deterministic behavior in systems, hooks, or callbacks will propagate.
 * - Side effects: External state mutations or asynchronous side effects during the update loop can break consistency.
 * - State coverage: Features like rollback and snapshots rely on all relevant state being stored in serializable components.
 *
 * @typeParam TComponents - The registry of components allowed in this world.
 * @typeParam TEvents - The registry of events handled by the world's event bus.
 * @typeParam TBlueprints - The registry of blueprints available for spawning entities.
 * @public
 */
export class World<
  TComponents extends ComponentRegistry = CoreComponentRegistry,
  TEvents extends EventRegistry = EventRegistry,
  TBlueprints extends BlueprintRegistryMap<TComponents> = BlueprintRegistryMap<TComponents>
> {
  private activeEntities = new Set<Entity>();
  private cachedEntities: ReadonlyArray<Entity> | null = null;
  private _cachedEntitiesArray: Entity[] = [];

  /**
   * Internal slot generations tracker.
   * @internal
   */
  public generations: number[] = [];

  /**
   * Indicates if the world is currently executing its update loop.
   */
  public isUpdating = false;

  /**
   * Indicates if the world is in a re-simulation phase (e.g., during network rollback).
   */
  public isReSimulating = false;

  /**
   * Internal component storage.
   * @internal
   */
  private componentMaps = new Map<string, ComponentStorage<unknown>>();

  private getStorage(type: string): ComponentStorage<unknown> | undefined {
    const storage = this.componentMaps.get(type);
    if (!storage) return undefined;
    const useSparse = this.getResource("UseSparseSetStorage") === true;
    if (useSparse && !(storage instanceof SparseSetStorage)) {
      const newStorage = new SparseSetStorage<unknown>();
      storage.forEach((val, ent) => newStorage.set(ent, val));
      this.componentMaps.set(type, newStorage);
      return newStorage;
    } else if (!useSparse && !(storage instanceof MapStorage)) {
      const newStorage = new MapStorage<unknown>();
      storage.forEach((val, ent) => newStorage.set(ent, val));
      this.componentMaps.set(type, newStorage);
      return newStorage;
    }
    return storage;
  }

  private getOrCreateStorage(type: string): ComponentStorage<unknown> {
    let storage = this.getStorage(type);
    if (!storage) {
      const useSparse = this.getResource("UseSparseSetStorage") === true;
      storage = useSparse ? new SparseSetStorage<unknown>() : new MapStorage<unknown>();
      this.componentMaps.set(type, storage);
    }
    return storage;
  }

  /**
   * Internal entity index by component type.
   * @internal
   */
  private componentIndex = new Map<string, Set<Entity>>();

  /**
   * Internal set of components for each entity.
   * @internal
   */
  private entityComponentSets = new Map<Entity, Set<string>>();

  /**
   * Internal query cache.
   * @internal
   */
  private queries = new Map<string, Query<TComponents>>();

  /**
   * Internal query index by component type.
   * @internal
   */
  private queriesByComponent = new Map<string, Set<Query<TComponents>>>();

  /**
   * Default schedule for handling ECS systems.
   */
  private defaultSchedule: Schedule<TComponents, TEvents, TBlueprints>;

  /** @internal */
  private componentRegistry = new Map<string, { allowMutationDuringUpdate?: boolean }>();

  /**
   * Registers component options/metadata.
   */
  public registerComponentMetadata(type: string, options: { allowMutationDuringUpdate?: boolean }): void {
    this.componentRegistry.set(type, options);
  }

  constructor(schedule?: Schedule<TComponents, TEvents, TBlueprints>) {
    this.defaultSchedule = schedule ?? new Schedule<TComponents, TEvents, TBlueprints>();
    this._gameplayRandom.lock();
    this.registerComponentMetadata("Juice", { allowMutationDuringUpdate: true });
    this.registerComponentMetadata("VisualOffset", { allowMutationDuringUpdate: true });
    this.registerSnapshotResource("GameplayFreeze");
    this.registerSnapshotResource("TimeScale");
  }

  /** @internal */
  private nextEntityId = 1;
  /** @internal */
  private freeEntities: number[] = [];
  /** @internal */
  private resources = new Map<string, unknown>();
  /** Resource keys explicitly included in deterministic snapshots. */
  private snapshotResourceNames = new Set<string>();
  /** @internal */
  private _tick = 0;
  /** Presentation-only update counter; deliberately excluded from snapshots. */
  private _presentationTick = 0;
  /** @internal */
  private commandBuffer = new WorldCommandBuffer<TComponents, TEvents, TBlueprints>();

  /**
   * RNG service for visual-only effects.
   * @internal
   */
  public renderRandom = new SeededRandom();

  /** @internal */
  private _structureVersion = 0;

  /**
   * Tracks entities reclaimed during the current tick so `reclaimEntity` is
   * idempotent across systems (CombatSystem, BoundarySystem, TTL, ...) within
   * a single `update()`.
   *
   * Contract (temporal state, NOT part of the serialized snapshot):
   *  - Cleared deterministically at the start of every `update()`.
   *  - Cleared on `restore()` so a rollback/resimulation starts with a clean
   *    per-tick reclaim set (the resimulated tick repopulates it).
   *  - Must never be consulted across tick boundaries or after a restore.
   */
  private reclaimedThisTick = new Set<number>();
  /** @internal */
  private _stateVersion = 0;

  /**
   * Internal component version tracking for delta snapshots.
   * @internal
   */
  public componentVersions = new Map<string, Map<Entity, number>>();

  /**
   * Internal accessor providing a structured serialization view of World internals for snapshot systems.
   *
   * @remarks
   * Internal snapshot/rollback plumbing only. `InternalWorldAccess` is intentionally
   * not exported from the public barrel; consumers inside `core` use relative imports.
   * @internal
   */
  public getSerializationView(): InternalWorldAccess<TComponents> {
    return this as unknown as InternalWorldAccess<TComponents>;
  }

  /** @internal */
  private _gameplayRandom = new SeededRandom();

  /**
   * Internal debug flag.
   * @internal
   */
  public debugMode = false;

  /**
   * Authoritative simulation tick. Advances only when the scheduler executes an
   * unfrozen, unpaused simulation tick and is restored by snapshots/rollback.
   */
  public get tick(): number { return this._tick; }
  /**
   * Presentation update counter. Advances on every World.update, including while
   * paused, frozen or TimeScale=0. Never serialized or restored by rollback.
   */
  public get presentationTick(): number { return this._presentationTick; }
  /** Incremented on structural changes (entity create/remove, component add/remove). */
  public get structureVersion(): number { return this._structureVersion; }
  /** Incremented on any state change (structural change or component mutation). */
  public get stateVersion(): number { return this._stateVersion; }
  /** Seeded RNG service intended for gameplay logic to support reproducibility. */
  public get gameplayRandom(): SeededRandom { return this._gameplayRandom; }
  /** Retrieves the central EventBus instance registered as a world resource. */
  public getEventBus(): EventBus<TEvents> { return this.getResource<EventBus<TEvents>>("EventBus")!; }
  /** Returns the structural command buffer instance. */
  public getCommandBuffer(): WorldCommandBuffer<TComponents, TEvents, TBlueprints> { return this.commandBuffer; }

  /**
   * Access the structural CommandBuffer for deferred entity and component mutations.
   */
  public get commands(): WorldCommandBuffer<TComponents, TEvents, TBlueprints> {
    return this.commandBuffer;
  }

  /** Returns the world schedule instance. */
  public get schedule(): Schedule<TComponents, TEvents, TBlueprints> {
    return this.defaultSchedule;
  }

  /**
   * Devuelve una lista ordenada de todas las entidades activas en el World.
   *
   * @remarks
   * Diseñado para mitigar allocations en caliente mediante una caché interna (`cachedEntities`)
   * que se invalida únicamente ante cambios estructurales reales. El ordenamiento estable
   * ayuda a mantener la reproducibilidad de la simulación.
   *
   * @precondition Ninguna.
   * @postcondition Retorna un array de solo lectura con las entidades activas ordenadas de menor a mayor.
   * @invariant El array resultante tiene una correspondencia de 1 a 1 con las entidades activas en el World.
   * @throws Ninguno.
   * @sideEffect Puede regenerar y ordenar la caché si esta se encontraba invalidada.
   * @conceptualRisk [GC_PRESSURE] Aunque se implementó caché, la invalidación frecuente (por creación/remoción constante) forzará nuevas asignaciones y ordenamientos O(N log N) en el loop.
   *
   * @returns Lista de entidades de solo lectura.
   */
  public get entities(): ReadonlyArray<Entity> {
    if (!this.cachedEntities) {
      if (isDev) {
        this.cachedEntities = Array.from(this.activeEntities).sort((a, b) => a - b);
        Object.freeze(this.cachedEntities);
      } else {
        const arr: Entity[] = this._cachedEntitiesArray;
        arr.length = 0;
        for (const entity of this.activeEntities) {
          arr.push(entity);
        }
        arr.sort((a, b) => a - b);
        this.cachedEntities = arr;
      }
    }
    return this.cachedEntities!;
  }

  /**
   * Alias de conveniencia para obtener la lista ordenada de entidades activas.
   *
   * @remarks
   * Delegación directa al getter `World.entities`.
   */
  public getAllEntities(): ReadonlyArray<Entity> {
    return this.entities;
  }

  /** Retrieves array of component type keys attached to an entity. */
  public getEntityComponentTypes(entity: Entity): string[] {
    const set = this.entityComponentSets.get(entity);
    return set ? Array.from(set) : [];
  }

  /**
   * Creates a new entity or recycles a previously removed ID.
   * Increments the structure version of the world.
   *
   * @warning
   * **Structural Change**: Direct entity creation during world update may disrupt
   * active iterations in systems that are not using stable queries. To help maintain
   * simulation stability and avoid inconsistent state during a frame, it is recommended
   * to use `WorldCommandBuffer` to defer creation until the end of the update.
   */
  private checkUpdatingMutation(opName: string, type?: string): void {
    if (isDev && this.isUpdating) {
      if (type && this.componentRegistry.get(type)?.allowMutationDuringUpdate) {
        return;
      }
      const stack = new Error().stack ?? "";
      throw new Error(
        `Direct structural mutation (${opName}${type ? " of " + type : ""}) during World update is forbidden. Use world.commands instead.\n${stack}`
      );
    }
  }

  private markStateChanged(): void {
    this._stateVersion++;
  }

  private markStructureChanged(): void {
    this._structureVersion++;
    this._stateVersion++;
  }

  /**
   * Checks if the entity is currently alive/active.
   */
  public isAlive(entity: Entity): boolean {
    return this.activeEntities.has(entity);
  }

  /**
   * Crea una nueva entidad o recicla un identificador previamente liberado.
   *
   * @remarks
   * Diseñado para minimizar allocations reutilizando IDs de entidades eliminadas.
   *
   * @precondition Ninguna.
   * @postcondition Devuelve un ID de entidad único y activo. `_structureVersion` se incrementa.
   * @invariant Los IDs de entidad activos son siempre enteros positivos únicos en el World.
   * @throws Error - Si se intenta invocar directamente durante la ejecución del update de sistemas (en desarrollo).
   * @sideEffect Invalida `cachedEntities` e incrementa `_structureVersion`.
   * @conceptualRisk [MEMORY] Si las entidades se crean de forma descontrolada sin liberar, el array de entidades libres o activas puede crecer ilimitadamente.
   *
   * @returns El identificador de la entidad creada o reciclada.
   */
  createEntity(): Entity {
    this.checkUpdatingMutation("createEntity");
    if (this.isUpdating) {
      const id = this.reserveEntityId();
      this.getCommandBuffer().createEntity(id);
      return id;
    }
    const id = this.freeEntities.length > 0 ? this.freeEntities.pop()! : this.nextEntityId++;
    if (this.generations[id] === undefined) {
      this.generations[id] = 1;
    }
    const entity = packEntity(id, this.generations[id]);
    this.activeEntities.add(entity);
    this.cachedEntities = null;
    this.markStructureChanged();
    return entity;
  }

  /**
   * Reserves an entity ID without activating it.
   */
  reserveEntityId(): Entity {
    const id = this.freeEntities.length > 0 ? this.freeEntities.pop()! : this.nextEntityId++;
    if (this.generations[id] === undefined) {
      this.generations[id] = 1;
    }
    return packEntity(id, this.generations[id]);
  }

  /**
   * Activates a pre-reserved entity ID.
   */
  public activateEntity(entity: Entity): void {
    this.checkUpdatingMutation("activateEntity");
    this.activeEntities.add(entity);
    this.cachedEntities = null;
    this.markStructureChanged();
  }

  /**
   * Elimina una entidad y remueve de forma automática todos sus componentes asociados del World.
   *
   * @remarks
   * El ID de la entidad se guarda en la cola de entidades libres para su posterior reciclaje, ayudando a controlar la fragmentación de memoria.
   *
   * @precondition La entidad `entity` debe estar actualmente activa en el World.
   * @postcondition Todos los componentes asociados son destruidos y removidos de los índices. `_structureVersion` se incrementa.
   * @invariant Una entidad destruida no puede contener ningún componente ni figurar en consultas activas.
   * @throws Error - Si se intenta invocar directamente durante la actualización del World (en desarrollo).
   * @sideEffect Invalida `cachedEntities`, incrementa `_structureVersion`, limpia colecciones de la entidad y notifica a consultas.
   * @conceptualRisk [LIFECYCLE] Destruir una entidad directamente en mitad del frame puede causar excepciones en sistemas que aún no se han ejecutado si tenían referencias guardadas.
   *
   * @param entity - El identificador de la entidad a remover.
   */
  /**
   * Reclaims an entity by invoking its `Reclaimable` callback or releasing it back to its pool,
   * then scheduling entity removal on the command buffer.
   *
   * @param entity - The entity ID to reclaim.
   */
  public reclaimEntity(entity: Entity): void {
    if (this.reclaimedThisTick.has(entity)) return;
    this.reclaimedThisTick.add(entity);

    const reclaimable = this.getComponent(entity, "Reclaimable" as Extract<keyof TComponents, string>) as {
      onReclaim?: (ctx: { world: World<TComponents, TEvents, TBlueprints>; entity: Entity }) => void;
      poolId?: string;
    } | undefined;

    if (reclaimable) {
      if (typeof reclaimable.onReclaim === "function") {
        reclaimable.onReclaim({ world: this, entity });
      } else if (reclaimable.poolId) {
        const pool = this.getResource<{ release?: (ctx: { world: World<TComponents, TEvents, TBlueprints>; entity: Entity }) => void }>(reclaimable.poolId);
        if (pool && typeof pool.release === "function") {
          pool.release({ world: this, entity });
        }
      }
    }
    this.commandBuffer.removeEntity(entity);
  }

  /** Removes an entity and purges all attached components from world storage. */
  removeEntity(entity: Entity): void {
    this.checkUpdatingMutation("removeEntity");
    if (this.isUpdating) {
      this.getCommandBuffer().removeEntity(entity);
      return;
    }
    if (!this.isAlive(entity)) {
      if (isDev) {
        throw new Error(`Cannot remove entity ${entity}: entity is not alive.`);
      }
      return;
    }
    if (this.activeEntities.delete(entity)) {
      const index = unpackEntityIndex(entity);
      const generation = unpackEntityGeneration(entity);
      const nextGen = (generation % 4095) + 1;
      this.generations[index] = nextGen;
      this.freeEntities.push(index);

      this.entityComponentSets.delete(entity);
      this.componentMaps.forEach(map => map.delete(entity));
      this.componentIndex.forEach(set => set.delete(entity));
      this.componentVersions.forEach(map => map.delete(entity));
      this.queries.forEach(query => query.remove(entity));
      this.cachedEntities = null;
      this.markStructureChanged();
    }
  }

  /** Checks if an entity is active and alive in the world. */
  public hasEntity(entity: Entity): boolean {
    return this.isAlive(entity);
  }

  /** Clears all entities, components, resources, and resets simulation tick. */
  public clear(): void {
    this.activeEntities.forEach(e => this.removeEntity(e));
    this.freeEntities = [];
    this.nextEntityId = 1;
    this.generations = [];
    this.resources.clear();
    this.snapshotResourceNames.clear();
    this.registerSnapshotResource("GameplayFreeze");
    this.registerSnapshotResource("TimeScale");
    this._tick = 0;
    this._presentationTick = 0;
    this._stateVersion = 0;
    this._structureVersion = 0;
    this.cachedEntities = null;
  }

  /** Unregisters all systems from default schedule. */
  public clearSystems(): void {
    this.defaultSchedule.clearSystems();
  }

  /**
   * Adjunta un componente a una entidad activa.
   *
   * @remarks
   * Registra el componente internamente, actualiza los índices de consultas e invalida las cachés
   * estructurales y de estado para reflejar el cambio en los sistemas correspondientes.
   *
   * @precondition La entidad `entity` debe estar activa en el World.
   * @postcondition El componente queda registrado para la entidad. `_structureVersion` y `_stateVersion` se incrementan.
   * @invariant Cada entidad solo puede poseer una instancia de componente por cada tipo.
   * @throws Error - Si se intenta realizar una mutación estructural directa durante la actualización del World (en desarrollo).
   * @sideEffect Incrementa `_structureVersion`, `_stateVersion`, actualiza cachés de consultas y asigna versión del componente.
   * @conceptualRisk [LIFECYCLE] Adjuntar componentes directamente en el update loop puede invalidar iteradores activos si no se usa el Command Buffer.
   *
   * @param entity - ID de la entidad a la que se adjunta el componente.
   * @param component - Instancia del componente, incluyendo su campo `type`.
   */
  addComponent<K extends ComponentType<TComponents>>(entity: Entity, component: TComponents[K] & { type: K }): void {
    this.checkUpdatingMutation("addComponent", component.type as string);
    if (this.isUpdating) {
      this.getCommandBuffer().addComponent(entity, component);
      return;
    }
    if (!this.isAlive(entity)) {
      if (isDev) {
        throw new Error(`Cannot add component ${component.type} to entity ${entity}: entity is not alive.`);
      }
      return;
    }
    const type = component.type as string;
    const storage = this.getOrCreateStorage(type);
    if (!this.componentIndex.has(type)) {
      this.componentIndex.set(type, new Set());
    }

    storage.set(entity, component);
    this.componentIndex.get(type)!.add(entity);

    const componentSet = this.getOrCreateEntityComponentSet(entity);
    const isNew = !componentSet.has(type);
    componentSet.add(type);

    if (isNew) {
      this.notifyQueries(entity, componentSet, type);
      this.markStructureChanged();
    } else {
      this.markStateChanged();
    }

    this.updateComponentVersion(entity, type);
  }

  /** Checks if a component of specified type is attached to an entity. */
  public hasComponent<K extends ComponentType<TComponents>>(entity: Entity, type: K): boolean {
    if (!this.isAlive(entity)) return false;
    return this.componentIndex.get(type as string)?.has(entity) ?? false;
  }

  /**
   * Devuelve el componente del tipo especificado asociado a una entidad.
   *
   * @remarks
   * Diseñado para minimizar allocations en producción. En modo desarrollo (`__DEV__` es true),
   * se aplica `Object.freeze` de forma superficial para prevenir mutaciones silenciosas accidentales.
   *
   * @precondition La entidad `entity` debe ser válida y estar activa en el World.
   * @postcondition Devuelve el componente correspondiente o `undefined` si no existe. El componente devuelto en desarrollo es de solo lectura superficial.
   * @invariant El componente devuelto nunca debe ser mutado de forma directa sin usar `mutateComponent`.
   * @throws Ninguno.
   * @sideEffect Ninguno.
   * @conceptualRisk [MEMORY] Devolver la referencia directa en producción permite mutación silenciosa externa sin actualizar `stateVersion`.
   * @conceptualRisk [GC_PRESSURE] El congelamiento en desarrollo se hace de forma superficial para no penalizar el rendimiento con deep freezing.
   *
   * @param entity - El ID de la entidad de la que se obtendrá el componente.
   * @param type - El tipo o clave identificadora del componente.
   * @returns La referencia del componente (congelada superficialmente en desarrollo) o `undefined`.
   */
  getComponent<K extends ComponentType<TComponents>>(
    entity: Entity,
    type: K
  ): TComponents[K] | undefined {
    if (!this.isAlive(entity)) return undefined;
    const storage = this.getStorage(type as string);
    const component = storage?.get(entity) as TComponents[K] | undefined;

    if (isDev && component !== undefined) {
      return Object.freeze(component) as TComponents[K];
    }
    return component;
  }

  /**
   * Lee un componente de forma estrictamente de solo lectura.
   *
   * @remarks
   * Es un alias de solo lectura para `World.getComponent`. En modo desarrollo, retorna un componente
   * congelado superficialmente para prevenir mutaciones en tiempo de ejecución.
   *
   * @param entity - La entidad para la que se lee el componente.
   * @param type - El tipo del componente.
   * @returns El componente de solo lectura o `undefined`.
   */
  private getOrCreateEntityComponentSet(entity: Entity): Set<string> {
    let set = this.entityComponentSets.get(entity);
    if (!set) {
      set = new Set();
      this.entityComponentSets.set(entity, set);
    }
    return set;
  }

  public readComponent<K extends ComponentType<TComponents>>(
    entity: Entity,
    type: K
  ): DeepReadonly<TComponents[K]> | undefined {
    const component = this.getComponent(entity, type);
    if (isDev && component !== undefined) {
      return Object.freeze(component) as unknown as DeepReadonly<TComponents[K]>;
    }
    return component as unknown as DeepReadonly<TComponents[K]> | undefined;
  }

  /**
   * Obtiene una referencia mutable de un componente, clonándolo si está congelado en desarrollo.
   *
   * @remarks
   * Incrementa automáticamente `_stateVersion` si se encuentra el componente.
   *
   * @precondition La entidad `entity` debe existir en el World y poseer el componente `type`.
   * @postcondition Si el componente estaba congelado, se clona usando `ComponentCloner`. `_stateVersion` se incrementa.
   * @invariant El componente devuelto es seguro para mutación directa.
   * @throws Ninguno.
   * @sideEffect Incrementa `_stateVersion` y actualiza la versión de componente para la entidad.
   * @conceptualRisk [GC_PRESSURE] Clonar componentes congelados en desarrollo añade allocations en el hot path.
   *
   * @param entity - La entidad destino.
   * @param type - El tipo del componente.
   * @returns La referencia mutable del componente o `undefined`.
   */
  getMutableComponent<K extends ComponentType<TComponents>>(entity: Entity, type: K): TComponents[K] | undefined {
    if (!this.isAlive(entity)) return undefined;
    const storage = this.getStorage(type as string);
    let component = storage?.get(entity) as TComponents[K] | undefined;
    if (component) {
      if (Object.isFrozen(component)) {
        component = ComponentCloner.cloneComponent(component);
        storage!.set(entity, component);
      }
      this.markStateChanged();
      this.updateComponentVersion(entity, type as string);
    }
    return component;
  }

  /**
   * Elimina un componente de una entidad activa.
   *
   * @remarks
   * Remueve el componente de las colecciones internas del World y notifica a las consultas activas.
   *
   * @precondition La entidad `entity` debe estar activa y poseer el componente del tipo especificado.
   * @postcondition El componente es eliminado, liberando sus recursos internos. `_structureVersion` se incrementa.
   * @invariant La entidad deja de coincidir con cualquier consulta que exija dicho componente.
   * @throws Error - Si se intenta realizar una mutación estructural directa durante la actualización del World (en desarrollo).
   * @sideEffect Incrementa `_structureVersion` y actualiza índices de consultas.
   * @conceptualRisk [LIFECYCLE] La remoción directa durante la ejecución de sistemas puede causar fallos de puntero nulo o alterar iteradores en caliente.
   *
   * @param entity - ID de la entidad destino.
   * @param type - El tipo del componente a eliminar.
   */
  removeComponent<K extends ComponentType<TComponents>>(entity: Entity, type: K): void {
    this.checkUpdatingMutation("removeComponent", type as string);
    if (this.isUpdating) {
      this.getCommandBuffer().removeComponent(entity, type);
      return;
    }
    if (!this.isAlive(entity)) {
      if (isDev) {
        throw new Error(`Cannot remove component ${String(type)} from entity ${entity}: entity is not alive.`);
      }
      return;
    }
    const storage = this.getStorage(type as string);
    if (storage && storage.delete(entity)) {
      this.componentIndex.get(type as string)?.delete(entity);
      this.componentVersions.get(type as string)?.delete(entity);
      const set = this.entityComponentSets.get(entity);
      if (set) {
        set.delete(type as string);
        this.notifyQueries(entity, set, type as string);
      }
      this.markStructureChanged();
    }
  }

  /**
   * Muta de manera segura un componente aplicando una función actualizadora.
   *
   * @remarks
   * Asegura que el estado interno del componente sea clonado si estaba congelado y
   * actualiza la versión de estado del World (`_stateVersion`) para invalidar cachés de red o serialización.
   *
   * @precondition El componente debe existir para la entidad especificada.
   * @postcondition El componente es modificado según la función `updater`, `_stateVersion` se incrementa en 1, y la versión del componente se actualiza.
   * @invariant La estructura del componente mutado se mantiene coherente con su tipo.
   * @throws TypeError - Si la función `updater` intenta modificar una propiedad de solo lectura y el componente no fue clonado correctamente.
   * @sideEffect Incrementa `_stateVersion` e invalida cachés de sincronización de red/snapshots.
   * @conceptualRisk [OWNERSHIP] Múltiples mutaciones en el mismo frame desde sistemas distintos pueden provocar inconsistencia temporal si no se sigue un orden estricto.
   *
   * @param entity - El ID de la entidad dueña del componente.
   * @param type - El tipo del componente a mutar.
   * @param updater - Callback síncrono encargado de aplicar los cambios en el componente mutable.
   * @returns `true` si la mutación fue exitosa; `false` si el componente no existe.
   */
  mutateComponent<K extends ComponentType<TComponents>>(
    entity: Entity,
    type: K,
    updater: (component: TComponents[K]) => void
  ): boolean {
    if (!this.isAlive(entity)) {
      return false;
    }
    const component = this.getMutableComponent(entity, type);
    if (!component) return false;
    updater(component);
    return true;
  }

  private getQueryKey<K extends ComponentType<TComponents>>(componentTypes: K[]): string {
    const len = componentTypes.length;
    if (len === 1) return componentTypes[0] as string;
    if (len === 2) {
      const a = componentTypes[0] as string;
      const b = componentTypes[1] as string;
      return a < b ? `${a},${b}` : `${b},${a}`;
    }
    return [...componentTypes].sort().join(",");
  }

  /** Retrieves or creates a cached Query instance matching entities with componentTypes. */
  getQuery<K extends ComponentType<TComponents>>(...componentTypes: K[]): Query<TComponents> {
    const key = this.getQueryKey(componentTypes);
    let query = this.queries.get(key);
    if (!query) {
      query = new Query<TComponents>(componentTypes as string[]);
      this.queries.set(key, query);
      for (const type of componentTypes) {
        if (!this.queriesByComponent.has(type as string)) this.queriesByComponent.set(type as string, new Set());
        this.queriesByComponent.get(type as string)!.add(query);
      }
      this.activeEntities.forEach(entity => {
        const set = this.entityComponentSets.get(entity);
        if (set && query!.matches(set)) query!.add(entity);
      });
    }
    return query;
  }

  /** Evaluates matching active entities for given componentTypes. */
  query<K extends ComponentType<TComponents>>(...componentTypes: K[]): ReadonlyArray<Entity> {
    return this.getQuery(...componentTypes).getEntities();
  }

  private notifyQueries(entity: Entity, componentSet: Set<string>, changedType: string): void {
    const affected = this.queriesByComponent.get(changedType);
    if (affected) {
      affected.forEach(query => {
        if (query.matches(componentSet)) query.add(entity);
        else query.remove(entity);
      });
    }
  }

  /**
   * Registers a system into the world schedule.
   *
   * A shared system may declare only its minimum component/event contract. The
   * receiving World must satisfy that contract; missing requirements are a
   * compile-time error rather than a caller-side cast.
   */
  addSystem<
    SComponents extends ComponentRegistry = TComponents,
    SEvents extends EventRegistry = TEvents
  >(
    system: System<SComponents, SEvents> & (
      [TComponents] extends [SComponents]
        ? [TEvents] extends [SEvents]
          ? unknown
          : { __eventMismatch: "World events do not satisfy system event requirements" }
        : { __componentMismatch: "World components do not satisfy system component requirements" }
    ),
    config: SystemConfig = {}
  ): void {
    this.defaultSchedule.addSystem(system as unknown as System<TComponents, TEvents>, config, this);
  }

  /**
   * Updates the world by executing all registered systems in their designated phases.
   *
   * @param deltaTime - Time elapsed since the last update in seconds.
   *
   * @remarks
   * Systems are executed following the order of `SystemPhase` and their priority
   * within each phase. After all phases, the `WorldCommandBuffer` is flushed.
   *
   * This method is synchronous. The core update loop is designed for synchronous execution;
   * asynchronous side effects (like `await`) within systems should be avoided in core logic
   * to help prevent race conditions, inconsistent state, and non-deterministic behavior.
   *
   * @warning
   * **Structural changes during iteration**: Direct structural changes (like adding/removing
   * components or entities) during this call may disrupt active iterations in systems
   * that do not use stable queries. It is recommended to use `WorldCommandBuffer`
   * to defer these changes until the end of the update to help preserve simulation stability.
   */
  update(deltaTime: number): void {
    this.reclaimedThisTick.clear();
    this._presentationTick++;
    this.defaultSchedule.update(this, deltaTime, () => {
      this._tick++;
    });
  }

  /** Returns true if the entity was already reclaimed this tick. */
  public isReclaimedThisTick(entity: Entity): boolean {
    return this.reclaimedThisTick.has(entity);
  }

  /** Flushes deferred structural commands from WorldCommandBuffer onto the world. */
  public flush(): void {
    const random = this.gameplayRandom;
    const wasLocked = random ? random.isLocked() : false;
    if (random && wasLocked) {
      random.unlock();
    }
    try {
      this.commandBuffer.flush(this);
    } finally {
      if (random && wasLocked) {
        random.lock();
      }
    }
  }

  /**
   * Manually advances the world's simulation tick.
   *
   * @remarks
   * This is typically called automatically by `World.update`, but can be used
   * manually in custom simulation loops or for re-simulation/rollback.
   */
  public advanceTick(): void {
    this._tick++;
  }

  /** Reads singleton component instance of type K from matching entity. */
  getSingleton<K extends ComponentType<TComponents>>(type: K): TComponents[K] | undefined {
    const entities = this.query(type);
    if (entities.length === 0) return undefined;
    return this.getComponent(entities[0], type);
  }

  /** Mutates singleton component of type K on the first matching entity. */
  mutateSingleton<K extends ComponentType<TComponents>>(
    type: K,
    mutator: (component: TComponents[K]) => void
  ): void {
    const entities = this.query(type);
    if (entities.length > 0) {
      this.mutateComponent(entities[0], type, mutator);
    }
  }

  /**
   * Opts a plain-data World resource into deterministic snapshots and rollback.
   * Register only authoritative simulation state; service objects, native handles,
   * EventBus instances and presentation caches must stay unregistered.
   */
  public registerSnapshotResource(name: string): void {
    if (typeof name !== "string" || name.trim().length === 0) {
      throw new Error("[World] Snapshot resource name must be a non-empty string.");
    }
    this.snapshotResourceNames.add(name);
  }

  /** Removes a resource from future snapshots without deleting its live value. */
  public unregisterSnapshotResource(name: string): void {
    if (name === "GameplayFreeze" || name === "TimeScale") {
      throw new Error(`[World] "${name}" is a core rollback resource and cannot be unregistered.`);
    }
    this.snapshotResourceNames.delete(name);
  }

  /** Returns whether a resource participates in deterministic snapshots. */
  public isSnapshotResourceRegistered(name: string): boolean {
    return this.snapshotResourceNames.has(name);
  }

  /** Sets a global resource object by name key. */
  setResource<T>(name: string, resource: T): void {
    if (isDev) {
      assertResourceShape(name, resource);
    }
    this.resources.set(name, resource);
  }

  /** Retrieves a global resource object by name key. */
  getResource<T>(name: string): T | undefined {
    const value = this.resources.get(name);
    if (isDev) {
      assertResourceShape(name, value);
    }
    return value as T;
  }

  /** Removes a global resource by name key. */
  deleteResource(name: string): void {
    this.resources.delete(name);
  }

  private updateComponentVersion(entity: Entity, type: string): void {
    let typeMap = this.componentVersions.get(type);
    if (!typeMap) {
      typeMap = new Map();
      this.componentVersions.set(type, typeMap);
    }
    typeMap.set(entity, this._stateVersion);
  }

  /**
   * Captura el estado actual serializable del World.
   *
   * @remarks
   * Diseñado para dar soporte a simulaciones reproducibles y mecánicas de rollback en red.
   * Captura componentes, entidades activas e internos de servicios RNG.
   *
   * @precondition Ninguna.
   * @postcondition Retorna una instancia de `WorldSnapshot` con el estado lógico serializado.
   * @invariant El estado capturado no muta el World activo durante la clonación.
   * @throws Ninguno.
   * @sideEffect Llama a `SnapshotSerializer` o `SnapshotSerializerSoA` delegando la clonación.
   * @conceptualRisk [GC_PRESSURE] El snapshot de tipo AoS (Array of Structures) tradicional realiza deep cloning extensivo, generando alta presión de GC si se usa a cada frame. Se recomienda usar snapshots SoA (Structure of Arrays) en su lugar.
   * @conceptualRisk [MEMORY] No se serializan funciones, instancias complejas de clases sin clonadores, ni referencias circulares.
   *
   * @param target - Snapshot opcional a reutilizar para reducir allocations.
   * @returns Estructura con la captura del estado.
   */
  public snapshot(target?: WorldSnapshot): WorldSnapshot {
    if (this.getResource("UseSoASnapshots") === true) {
      return SnapshotSerializerSoA.snapshot(this);
    }
    const aosTarget = target && !target.isSoA ? target : undefined;
    return SnapshotSerializer.snapshot(this, aosTarget);
  }

  /**
   * Restaura por completo el estado del World a partir de un Snapshot guardado.
   *
   * @remarks
   * Reconstruye índices, entidades activas, componentes y el RNG. Es un método central
   * para la sincronización y la reconciliación por rollback.
   *
   * @precondition El `state` proporcionado debe ser un `WorldSnapshot` válido de la misma familia de simulación.
   * @postcondition El estado del World se reemplaza por el del snapshot. `_structureVersion` y `_stateVersion` se incrementan.
   * @invariant Todas las queries del World se actualizan automáticamente para coincidir con la nueva composición de entidades.
   * @throws Error - Si el formato del snapshot es incompatible o corrupto.
   * @sideEffect Elimina entidades y componentes existentes, recrea la jerarquía de simulación.
   * @conceptualRisk [LIFECYCLE] Los recursos no serializables como texturas, buffers de audio o listeners externos no se restauran y deben ser gestionados de forma manual.
   *
   * @param state - Snapshot origen del cual se obtendrán los datos.
   */
  public restore(state: WorldSnapshot): void {
    const preservedTrails = this.extractClearedTrailsForRestore(state);
    // A restore represents a jump to a previous instant: any per-tick reclaim
    // bookkeeping from the current (discarded) tick must not leak into the
    // restored timeline.
    this.reclaimedThisTick.clear();
    if (state.isSoA) {
      SnapshotRestoreSoA.restore(this, state);
    } else {
      SnapshotRestore.restore(this, state);
    }
    this.restoreClearedTrails(preservedTrails);
    this.notifyResourcesWorldRestored();
  }

  private extractClearedTrailsForRestore(state: WorldSnapshot): Array<{ entity: Entity; trail: TrailComponent }> {
    const trailStorage = this.componentMaps.get("Trail");
    if (!trailStorage || trailStorage.size === 0) return [];

    const restoredEntities = new Set<number>();
    for (let i = 0; i < state.entities.length; i++) {
      restoredEntities.add(state.entities[i]);
    }

    const preserved: Array<{ entity: Entity; trail: TrailComponent }> = [];
    trailStorage.forEach((value, entity) => {
      if (!restoredEntities.has(entity)) return;
      if (state.generations) {
        const idx = unpackEntityIndex(entity);
        if (state.generations[idx] !== this.generations[idx]) return;
      }
      const raw = value as TrailComponent;
      const trail: TrailComponent = Object.isFrozen(raw)
        ? {
            ...raw,
            points: raw.points.map(pt => ({ x: pt.x, y: pt.y })),
            currentIndex: -1,
            count: 0
          }
        : raw;
      trail.currentIndex = -1;
      trail.count = 0;
      preserved.push({ entity, trail });
    });

    return preserved;
  }

  private restoreClearedTrails(preserved: Array<{ entity: Entity; trail: TrailComponent }>): void {
    if (preserved.length === 0) return;
    const internal = this.getSerializationView();
    const { storage, index, versions } = restoreComponentStorage(internal, "Trail");
    for (let i = 0; i < preserved.length; i++) {
      const { entity, trail } = preserved[i];
      storage.set(entity, trail);
      index.add(entity);
      versions.set(entity, internal._stateVersion);
      registerEntityComponent(internal, entity, "Trail");
      const componentSet = this.entityComponentSets.get(entity);
      if (componentSet) {
        this.notifyQueries(entity, componentSet, "Trail");
      }
    }
  }

  /**
   * Invalidates transient per-timeline bookkeeping held by registered resources.
   *
   * @remarks
   * Pools track leased/released entities in un-serialized memory. Without this
   * notification, an entity released before a rollback would be treated as still
   * released after restoring a snapshot where it is alive again, skipping its
   * component reset and diverging from the normal simulation. Resources opt in by
   * implementing the optional `onWorldRestore` hook declared on `IEntityPool`.
   */
  private notifyResourcesWorldRestored(): void {
    for (const resource of this.resources.values()) {
      const hook = (resource as { onWorldRestore?: unknown }).onWorldRestore;
      if (typeof hook === "function") {
        hook.call(resource);
      }
    }
  }

  /**
   * Captures the changes in component data since a specific version.
   *
   * @param sinceVersion - The state version to compare against.
   * @returns A partial snapshot containing only the changed components.
   */
  public deltaSnapshot(sinceVersion: number): Partial<WorldSnapshot> {
    return SnapshotSerializer.deltaSnapshot(this, sinceVersion);
  }
}

function assertResourceShape(name: string, value: unknown): void {
  if (value === undefined || value === null) return;

  switch (name) {
    case "Theme": {
      if (!isRecord(value)) {
        throw new Error(`[World] Resource "Theme" must be an object.`);
      }
      if (value.spriteMap !== undefined && !isRecord(value.spriteMap)) {
        throw new Error(`[World] Resource "Theme" spriteMap must be an object.`);
      }
      if (value.colorMap !== undefined && !isRecord(value.colorMap)) {
        throw new Error(`[World] Resource "Theme" colorMap must be an object.`);
      }
      if (value.vfxProfile !== undefined && !isRecord(value.vfxProfile)) {
        throw new Error(`[World] Resource "Theme" vfxProfile must be an object.`);
      }
      break;
    }
    case "GameplayFreeze":
      if (
        !isRecord(value) ||
        (value.remaining !== undefined && typeof value.remaining !== "number") ||
        (value.source !== undefined && typeof value.source !== "string")
      ) {
        throw new Error(`[World] Resource "GameplayFreeze" does not match the expected shape { remaining?: number, source?: string }.`);
      }
      break;
    case "TimeScale":
      if (
        !isRecord(value) ||
        typeof value.scale !== "number" ||
        !Number.isFinite(value.scale) ||
        (value.remainingDuration !== undefined &&
          (typeof value.remainingDuration !== "number" || !Number.isFinite(value.remainingDuration)))
      ) {
        throw new Error(`[World] Resource "TimeScale" does not match the expected shape { scale: number, remainingDuration?: number }.`);
      }
      break;
    case "JuiceHitStopPolicy":
      if (
        !isRecord(value) ||
        typeof value.priority !== "number" ||
        !Number.isFinite(value.priority) ||
        typeof value.cooldownRemaining !== "number" ||
        !Number.isFinite(value.cooldownRemaining) ||
        value.cooldownRemaining < 0 ||
        typeof value.active !== "boolean"
      ) {
        throw new Error(`[World] Resource "JuiceHitStopPolicy" does not match the expected hit-stop policy shape.`);
      }
      break;
    case "EventBus":
      if (!isRecord(value) || typeof value.emit !== "function" || typeof value.on !== "function") {
        throw new Error(`[World] Resource "EventBus" does not match the expected EventBus interface (must have emit and on methods).`);
      }
      break;
    case "ScreenConfig":
      if (!isRecord(value) || typeof value.width !== "number" || typeof value.height !== "number") {
        throw new Error(`[World] Resource "ScreenConfig" does not match the expected shape { width: number, height: number }.`);
      }
      break;
    case "SpatialCullingMargin":
      if (typeof value !== "number") {
        throw new Error(`[World] Resource "SpatialCullingMargin" must be a number.`);
      }
      break;
    case "SpatialCullingEnabled":
      if (typeof value !== "boolean") {
        throw new Error(`[World] Resource "SpatialCullingEnabled" must be a boolean.`);
      }
      break;
    case "UseSoASnapshots":
      if (typeof value !== "boolean") {
        throw new Error(`[World] Resource "UseSoASnapshots" must be a boolean.`);
      }
      break;
    case "UseSparseSetStorage":
      if (typeof value !== "boolean") {
        throw new Error(`[World] Resource "UseSparseSetStorage" must be a boolean.`);
      }
      break;
    case "ScreenShake":
      if (!isRecord(value) || typeof value.intensity !== "number" || typeof value.duration !== "number" || typeof value.remaining !== "number") {
        throw new Error(`[World] Resource "ScreenShake" does not match the expected shape { intensity: number, duration: number, remaining: number }.`);
      }
      break;
    case "SpatialCullingCandidates":
      if (!Array.isArray(value)) {
        throw new Error(`[World] Resource "SpatialCullingCandidates" must be an array of entities.`);
      }
      break;
    case "DetailedInterestMap":
      if (!(value instanceof Map)) {
        throw new Error(`[World] Resource "DetailedInterestMap" must be a Map.`);
      }
      for (const [key, list] of value.entries()) {
        if (typeof key !== "string" || !Array.isArray(list)) {
          throw new Error(`[World] Resource "DetailedInterestMap" must map strings to arrays of interest items.`);
        }
        for (const item of list) {
          if (!isRecord(item) || typeof item.entityId !== "string" || (item.distance !== undefined && typeof item.distance !== "number")) {
            throw new Error(`[World] Resource "DetailedInterestMap" items must have entityId: string and optional distance: number.`);
          }
        }
      }
      break;
  }
}

export type { ComponentRegistry, ComponentType };
