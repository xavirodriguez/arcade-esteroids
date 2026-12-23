# Arquitectura de juegos portables para `ArcadeGames` (Tiny Aster ECS)

Esta guía define el estándar técnico para diseñar **sistemas, componentes, eventos, renderizado y pruebas** dentro de `src/games/<juego>/` de forma que cualquier juego creado aquí pueda moverse al repositorio principal `ArcadeGames/src/games/<juego>/` **cambiando únicamente rutas de archivo y registro**, sin reescribir lógica.

Todas las firmas y rutas del motor están verificadas contra la copia de solo lectura en `vendor/tiny-aster/`.

---

## 1. Frontera arquitectónica (qué va dónde)

```text
┌─────────────────────────────────────────────────────────────────┐
│ HOST EXTERNO (src/hosts/<Juego>Host.tsx, React / DOM / WebAudio)│
│  • Monta <canvas> y ejecuta CanvasRenderer.render(world, ctx)   │
│  • Traduce teclado/táctil -> TouchInputState                    │
│  • Persistencia (localStorage / nube), menús, estrellas, audio  │
│  • Snapshot / Restaurar / Replays                               │
└───────────────────────────────┬─────────────────────────────────┘
                                │ Solo APIs públicas de BaseGame,
                                │ TouchInputState y EventBus
┌───────────────────────────────▼─────────────────────────────────┐
│ JUEGO PORTÁTIL (src/games/<juego>/)                             │
│  • Imports PERMITIDOS:                                          │
│      @tiny-aster/core                                           │
│      @tiny-aster/gameplay-kit                                   │
│      @tiny-aster/renderer-canvas                                │
│      zod (validación de config/<juego>.json)                    │
│  • Imports PROHIBIDOS:                                          │
│      vendor/, @tiny-aster/core/internal, src/engine/            │
│      react, react-dom, src/components/, src/hosts/              │
│  • APIs PROHIBIDAS en simulación:                               │
│      Math.random(), Date.now(), localStorage, window, document, │
│      requestAnimationFrame, AudioContext                        │
└─────────────────────────────────────────────────────────────────┘
```

### Estructura estándar de carpeta

```text
src/games/<juego>/                # nombre en minúsculas, sin guiones
├── <Juego>Game.ts                # extends BaseGame<TState, TInput, TComponents, TEvents, TBlueprints>
├── EntityFactory.ts              # creación de entidades, capas de colisión y spawn determinista
├── <logicaPura>.ts               # helpers matemáticos puros sin ECS (ej. scenarioMath.ts)
├── config/
│   └── <juego>.json              # balance y presets de escenarios/niveles
├── types/
│   ├── components.ts             # interfaces Component + <Juego>ComponentRegistry
│   ├── config.ts                 # schemas zod + tipo inferido + getLevelConfig()
│   ├── events.ts                 # <Juego>Events extends EventRegistry
│   └── state.ts                  # <Juego>StateSnapshot + <Juego>InputMap
├── systems/                      # un sistema por archivo (sin estado mutable interno)
│   ├── <Juego>InputSystem.ts
│   ├── <Juego>EnvironmentSystem.ts
│   ├── <Juego>CollisionSystem.ts
│   └── <Juego>RulesSystem.ts
├── rendering/
│   ├── <Juego>VisualTokens.ts    # 100% de los colores (hex, rgba, paletas de biomas)
│   └── <Juego>CanvasVisuals.ts   # ShapeDrawer / EffectDrawer de solo lectura
├── __tests__/
│   └── <Juego>Game.test.ts       # Jest: schema zod, reglas, determinismo 600 ticks, snapshots
└── README.md                     # resumen local del juego (se mueve junto a la carpeta)
```

---

## 2. Contrato de `BaseGame`

La firma real en `vendor/tiny-aster/core/src/runtime/BaseGame.ts` (líneas 161–167) es:

```ts
export abstract class BaseGame<
  TState = unknown,
  TInput extends object = Record<string, unknown>,
  TComponents extends ComponentRegistry = ComponentRegistry,
  TEvents extends EventRegistry = EventRegistry,
  TBlueprints extends BlueprintRegistryMap<TComponents> = BlueprintRegistryMap<TComponents>
> implements IGame<TState, TInput, TComponents, TEvents, TBlueprints>, Simulation
```

### Reglas clave de implementación

1. **Orden exacto de genéricos:** `<TState, TInput, TComponents, TEvents, TBlueprints>`.
2. **`TComponents` debe extender `CoreComponentRegistry`:** sin él, sistemas del motor como `PhysicsIntegrateSystem`, `BoundarySystem`, `HierarchySystem` o `CollisionSystem2D` no compilan.
3. **Re-registro de recursos en `onRegisterSystems()`:** `BaseGame.restart()` crea un `World` nuevo y no conserva recursos añadidos por el juego. Registra `TouchInputState`, `<Juego>Config` y `ScreenConfig` **tanto** en el constructor (para hosts/tests que leen antes de `init()`) **como** al inicio de `onRegisterSystems()`.
4. **Espacio lógico fijo en `ScreenConfig`:** define `{ width, height, pixelRatio }` desde la configuración (`config.arena`). No delegues la resolución lógica al tamaño CSS del contenedor; deja que el host escale visualmente con `aspect-[W/H]`.
5. **Bucle y `step()`:**
   - En pruebas y simulación determinista, `BaseGame.step(input)` aplica `onApplyInputFrame(input)` y avanza exactamente `1/60` s (`runDeterministicStep(1 / 60)`).
   - En ejecución en vivo, `update(dt)` debe acotar `dt` (ej. `Math.min(Math.max(dt, 0), 0.05)`) antes de llamar a `runDeterministicStep(clampedDt)`.
6. **Entrada unificada:** el host escribe en `TouchInputState` registrado bajo la clave `"TouchInputState"` (solo `moveX`, `moveY`, `setButton`/`getButton`; evita `pushTap`/`pushFling` sin timestamp porque usan `Date.now()`). El sistema de entrada lee ese recurso en `SystemPhase.Input`.

```ts
// Patrón mínimo recomendado (ver src/games/asteroids/AsteroidsGame.ts)
export class MiJuegoGame extends BaseGame<
  MiJuegoStateSnapshot,
  MiJuegoInputMap,
  MiJuegoComponentRegistry,
  MiJuegoEvents
> {
  public readonly gameConfig: MiJuegoConfig;
  public readonly touchInput = new TouchInputState();

  constructor(options: MiJuegoGameOptions = {}) {
    super({ ...options, gameId: options.gameId ?? 'mijuego' });
    this.gameConfig = MiJuegoConfigSchema.parse({ ...rawConfig, ...options.configOverride });
    this.registerResources(1);
  }

  private registerResources(pixelRatio: number): void {
    this.world.setResource('MiJuegoConfig', this.gameConfig);
    this.world.setResource('TouchInputState', this.touchInput);
    this.world.setResource('ScreenConfig', {
      width: this.gameConfig.arena.width,
      height: this.gameConfig.arena.height,
      pixelRatio,
    });
  }

  protected override async onRegisterSystems(): Promise<void> {
    this.registerResources(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    // ... world.addSystem(...) por fase y prioridad
  }
}
```

---

## 3. Cómo diseñar **Componentes** 100% portables y serializables

### 3.1 Principios obligatorios

1. **Datos planos serializables (JSON / msgpackr):** cada componente solo puede contener `number`, `string`, `boolean`, `undefined`, arrays planos u objetos literales sin prototipo.
   - **Prohibido:** funciones/callbacks, instancias de clase, `Map`, `Set`, referencias DOM, imágenes o closures.
2. **Un propósito por componente (composición, no "actor gigante"):**
   - Posición y rotación van en **`Transform`**.
   - Velocidad lineal y angular van en **`Velocity`**.
   - Límites de pantalla van en **`Boundary`**.
   - Colisión va en **`Collider`** (+ **`CollisionEvents`** en toda entidad que consulte colisiones).
   - Vida útil va en **`TTL`**.
   - Componentes propios del juego solo guardan estado específico del dominio (`AsteroidsPlayer`, `AsteroidsField`, `AsteroidsPortal`, `AsteroidsInteractable`, `AsteroidsEnemy`).
3. **Discriminador `type` exacto:** debe coincidir literalmente con la clave en `<Juego>ComponentRegistry`.
4. **Referencias entre entidades:** usa siempre `Entity` (ID numérico entero), nunca referencias directas a objetos de otra entidad (ejemplo: `hostEntity?: Entity` en `leviathan_part`).

### 3.2 Exclusión de snapshots (`SnapshotExclusionPolicy`)

El motor excluye automáticamente de hashes y snapshots deterministas los siguientes componentes transitorios de presentación (`vendor/tiny-aster/core/src/snapshots/SnapshotExclusionPolicy.ts`):

- `"HapticRequest"`
- `"ScreenShake"`
- `"Trail"`
- `"VisualOffset"`

**Implicación:** nunca guardes estado de juego autoritativo dentro de esos cuatro componentes. Los componentes de entrada (`<Juego>Input`) **no** están excluidos intencionadamente porque afectan la predicción y sincronización.

### 3.3 Contrato de `Collider` + `CollisionEvents`

Hallazgo verificado en `vendor/tiny-aster/core/src/physics/collision/CollisionSystems.ts`: **`CollisionSystem2D` solo inserta colisiones en entidades que tienen el componente `CollisionEvents`**.

- Adjunta `CollisionEvents` a toda entidad cuya lógica inspeccione impactos (por ejemplo: **jugador** y **proyectiles**).
- Define todas las capas con un objeto `const` de bitmasks partiendo de `CollisionLayers` de `@tiny-aster/gameplay-kit`:

```ts
export const MI_JUEGO_LAYERS = {
  PLAYER: CollisionLayers.PLAYER,
  ENEMY: CollisionLayers.ENEMY,
  PLAYER_BULLET: CollisionLayers.PROJECTILE,
  ENEMY_BULLET: 0x0020,
  PICKUP: 0x0040,
  STRUCTURE: 0x0080,
  INTERACTABLE: 0x0100,
} as const;
```

- Usa `isTrigger` únicamente cuando no necesites respuesta física sólida. En colisiones personalizadas resueltas en `GameRules`, mantén un `Set<Entity>` local por tick (`destroyed`) y aplica borrados con `world.getCommandBuffer().removeEntity(e)`.

### 3.4 Límites de pantalla (`Boundary`)

Tipos reales soportados en `vendor/tiny-aster/core/src/ecs/CoreComponents.ts` (línea 136):

```ts
mode: "wrap" | "bounce" | "destroy"
```

> Nota: `'clamp'` **no existe** todavía en `BoundarySystem`. Para jefes o entidades contenidas sin rebote ni wrap, usa `mode: 'bounce'` y acota explícitamente su rango dentro del sistema de IA/movimiento (ver `ENGINE_FEEDBACK.md` §1.6).

---

## 4. Cómo diseñar **Sistemas** deterministas y sin estado

### 4.1 Fases de ejecución oficiales (`SystemPhase`)

Definidas en `vendor/tiny-aster/core/src/ecs/System.ts` (líneas 16–29). Dentro de cada fase, **las prioridades numéricas mayores se ejecutan primero**.

```text
1. Input         ──> Leer TouchInputState -> componente <Juego>Input
2. Simulation    ──> Lógica de juego, IA, campos físicos, Física base, Boundary, TTL, Combo, Juice
3. Transform     ──> HierarchySystem (OBLIGATORIO para sincronizar worldX/worldY/worldRotation)
4. Collision     ──> CollisionSystem2D (rellena CollisionEvents)
5. GameRules     ──> Resolución de colisiones, puntuación, objetivos, transiciones de fase/nivel
6. Presentation  ──> ScreenShakeSystem, preparación visual/feedback (sin mutar reglas)
```

### 4.2 Orden de prioridades probado (referencia `src/games/asteroids/`)

| Fase | Prioridad | Sistema | Tipo |
| --- | ---: | --- | --- |
| `Input` | `10` | `AsteroidsInputSystem` | Propio |
| `Simulation` | `14` | `AsteroidsEnvironmentSystem` | Propio (campos, portales, `dtScale`) |
| `Simulation` | `10` | `AsteroidsShipSystem` | Propio |
| `Simulation` | `9` | `AsteroidsEnemySystem` | Propio |
| `Simulation` | `8` | `AsteroidsSaucerSystem` | Propio |
| `Simulation` | `7` | `AsteroidsInteractableSystem` | Propio |
| `Simulation` | `0` | `PhysicsIntegrateSystem` | Motor (`@tiny-aster/core`) |
| `Simulation` | `-10` | `BoundarySystem` | Motor (`@tiny-aster/core`) |
| `Simulation` | `-20` | `TTLSystem` | Motor (`@tiny-aster/core`) |
| `Simulation` | `-30` | `ComboSystem` | Motor (`@tiny-aster/core`) |
| `Simulation` | `-40` | `JuiceSystem` | Motor (`@tiny-aster/core`) |
| `Transform` | `0` | `HierarchySystem` | Motor (`@tiny-aster/core`) |
| `Collision` | `10` | `CollisionSystem2D` | Motor (`@tiny-aster/core`) |
| `GameRules` | `10` | `AsteroidsCollisionSystem` | Propio |
| `GameRules` | `0` | `AsteroidsRulesSystem` | Propio |
| `Presentation` | `0` | `ScreenShakeSystem` | Motor (`@tiny-aster/core`) |

### 4.3 Reglas de oro para sistemas (Statelessness Invariant)

1. **Cero estado mutable en propiedades de la clase `System`:** todo estado que afecte a la partida (timers, fases, `solarPhase`, `fractureStep`, contadores, cooldowns) debe vivir en componentes del `World`. Si lo guardas en `this.timer`, rompes `SnapshotSerializer`, `restore()` y rollback.
2. **Respetar pausa:** primera línea de `update(world, deltaTime)` salvo sistemas de presentación/UI:
   ```ts
   if (world.getResource('IsPaused') === true) return;
   ```
3. **Respetar `getComponent` vs `getMutableComponent`:** lee con `world.getComponent(...)` y pide `world.getMutableComponent(...)` solo cuando vayas a escribir un valor que realmente cambió.
4. **Creación y destrucción diferidas dentro de `update()`:**
   - Para crear entidades durante un tick, usa `world.reserveEntityId()` + `world.getCommandBuffer().createEntity(id)` + `cmd.addComponent(id, comp)`.
   - Para eliminar entidades, usa `world.getCommandBuffer().removeEntity(entity)` acompañado de un `destroyed = new Set<Entity>()` local del tick para evitar doble puntuación o doble borrado en colisiones simultáneas o explosiones en cadena (BFS).
5. **Aleatoriedad determinista:**
   - Durante `update()`: usa **siempre** `world.gameplayRandom` (`next()`, `range()`, `nextUint32()`, `nextBoolean()`).
   - Durante `onInitializeEntities()`: `BaseGame` mantiene `gameplayRandom` bloqueado; usa una función hash pura derivada de `this.getSeed()` (patrón `mixSeed`/`unitFromSeed` en `EntityFactory.ts`).
6. **Escala de tiempo local sin mutar `deltaTime` global:** si una zona ralentiza o acelera entidades (como las zonas temporales `0.4×`/`1.65×`), guarda `scale` en un componente (`AsteroidsTimeScale`), multiplica los cooldowns por `deltaTime * scale` y compensa el desplazamiento con `t.x += v.vx * (scale - 1) * deltaTime` antes de `PhysicsIntegrateSystem`.
7. **Reutiliza antes de reinventar:**
   - `core`: `PhysicsIntegrateSystem` (reemplaza al obsoleto `MovementSystem`), `BoundarySystem`, `CollisionSystem2D`, `TTLSystem`, `HierarchySystem`, `ComboSystem`, `JuiceSystem`, `ScreenShakeSystem`, `TrailSystem`.
   - `gameplay-kit`: `CollisionLayers`, `CombatSystem`, `LootSystem`, `PowerUpSystem`, `SpawnDirectorSystem`.
   - Extrae cálculos puros (vectores, gravedad, reflexión, lead aiming, puntuación) a módulos sin dependencias del `World` para probarlos en milisegundos con Jest.

---

## 5. Cómo diseñar **Eventos** desacoplados (`EventBus`)

### 5.1 Tipado estricto y convención de nombres

Extiende `EventRegistry` en `src/games/<juego>/types/events.ts`:

```ts
import type { Entity, EventRegistry } from '@tiny-aster/core';

export interface MiJuegoEvents extends EventRegistry {
  '<juego>:score': { points: number; totalScore: number; combo: number; multiplier: number };
  '<juego>:entity_destroyed': { entity: Entity; x: number; y: number; points: number };
  '<juego>:chain_explosion': { x: number; y: number; radius: number; count: number };
  '<juego>:scenario_cleared': { level: number; stars: number; score: number; mode: 'campaign' | 'free' };
}
```

Convenciones:
- Usa el prefijo `<juego>:` en eventos propios para evitar colisiones con `CoreEvents` (`engine:*`, `boundary:*`, `hitbox:*`, `spawn:*`, `kinetic:*`, `hierarchy:*`).
- Reutiliza eventos estándar de `CoreEvents` cuando corresponda:
  - `"PlaySFX"`: `{ name, volume?, pitchRange?, cooldownMs?, detune?, playbackRate? }` (el host lo traduce a WebAudio).
  - `"game:over"`: `{ state?, score?, level? }`.
- Todos los payloads deben ser **planos y serializables** (números, strings, booleanos, `Entity`).

### 5.2 Reglas de emisión y consumo

1. **Emite siempre con `emitDeferred()` dentro de sistemas:**
   ```ts
   world.getEventBus()?.emitDeferred('asteroids:chain_explosion', {
     x: originX,
     y: originY,
     radius: initialRadius,
     count: chainCount,
   });
   ```
   Evita efectos secundarios inmediatos en mitad de un bucle de iteración de entidades y garantiza que el despacho ocurra en un punto consistente del ciclo.
2. **Los eventos son la frontera hacia el host (no al revés):**
   - El juego **emite** `PlaySFX`, `<juego>:scenario_cleared`, `<juego>:player_hit`.
   - El **host** se suscribe mediante `game.getWorld().getEventBus()?.on(...)` para reproducir sonido, guardar estrellas en `localStorage`, mostrar notificaciones o registrar analíticas.
   - Guarda y ejecuta la función `unsubscribe()` al desmontar el host React (`useEffect` cleanup).
3. **Nunca mutes la simulación desde un listener del host:** si el host necesita ejecutar una acción sobre el juego (reiniciar, elegir escenario, pausar), debe llamar a métodos públicos de `<Juego>Game` o escribir en `TouchInputState`.

---

## 6. Renderizado portátil (`CanvasRenderer`)

1. **Aislamiento total de colores en `<Juego>VisualTokens.ts`:** ningún archivo fuera de `*VisualTokens.ts` debe contener literales `#hex` o `rgb()/rgba()`. Facilita temas/biomas dinámicos y auditoría automática.
2. **Dibujantes puros de solo lectura en `<Juego>CanvasVisuals.ts`:**
   - Registran formas con `renderer.registerShape(shapeId, drawer)` y capas con `renderer.registerBackgroundEffect(...)` / `renderer.registerForegroundEffect(...)`.
   - Prohibido modificar componentes, avanzar contadores o llamar a `Math.random()`. Toda animación visual se deriva de `world.tick` y campos de estado (`pulsePhase`, `telegraph`, `cloakAlpha`, `solarPhase`).
   - Cuando uses `ctx.clip()` + `ctx.restore()`, **reconstruye el path del polígono** antes de llamar a `ctx.stroke()`.
3. **Separación de HUD:** las barras de puntuación, selectores de escenario, estrellas y modales de pausa/victoria viven en React dentro del host, **no** pintados sobre el `<canvas>` (salvo efectos diegéticos en coordenadas de mundo como líneas de mira láser o haces de tormenta solar).

---

## 7. Pruebas obligatorias antes de migrar a `ArcadeGames`

Configuradas con `jest.config.cjs` y ubicadas en `src/games/<juego>/__tests__/<Juego>Game.test.ts`:

1. **Validación de configuración con `zod`:** parsear `config/<juego>.json` y comprobar rangos e invariantes (ej. 20 escenarios, 4 familias).
2. **Pruebas unitarias de helpers puros** (`scenarioMath.ts`): gravedad, imán, corrientes, reflexión, puntería predictiva, cobertura y estrellas.
3. **Determinismo de 600 ticks:** instanciar dos juegos con la misma semilla e inputs, ejecutar `600` pasos y exigir que `hashWorldSnapshot(SnapshotSerializer.snapshot(world))` sea idéntico. Repetir con varios escenarios representativos.
4. **Divergencia de semillas:** dos semillas distintas producen hashes distintos.
5. **Snapshot & Restore sin deriva:** capturar en tick `N`, avanzar, restaurar y verificar que el hash coincide exactamente con el capturado.
6. **Reinicio limpio (`restart()`):** verificar que `tick` vuelve a `0`, se actualiza la semilla y `TouchInputState` sigue registrado.
7. **Regresión de `HierarchySystem`:** verificar que tras varios ticks `Transform.worldX/worldY/worldRotation` coinciden con `x/y/rotation`.
8. **Reglas críticas del dominio:** en Asteroids se prueban explosiones en cadena, caída de escudo del núcleo al destruir generadores, jefe Leviatán de 4 órganos y cooldown antiloop de portales.

---

## 8. Auditoría rápida de portabilidad

Ejecuta estos comandos antes de copiar `src/games/<juego>/` a `ArcadeGames/src/games/<juego>/`:

```bash
# 1. Cero imports prohibidos, cero reloj/RNG real, cero DOM/storage, cero `any`/supresiones
grep -rnIE 'vendor/|core/internal|src/engine/|Math\.random|Date\.now|localStorage|requestAnimationFrame|document\.|AudioContext|\bany\b|as unknown as|@ts-ignore|@ts-expect-error' src/games/<juego>

# 2. Cero colores literales fuera de *VisualTokens.ts
grep -rnE '#[0-9a-fA-F]{3,8}|rgba?\(' src/games/<juego>/rendering --exclude='*VisualTokens.ts'

# 3. Tipado estricto, tests y build de producción
npm run lint && npm test && npm run build
```

---

## 9. Checklist de traslado a `ArcadeGames`

1. Copiar `src/games/<juego>/` → `ArcadeGames/src/games/<juego>/`.
2. Comprobar que los aliases `@tiny-aster/core`, `@tiny-aster/gameplay-kit` y `@tiny-aster/renderer-canvas` resuelven al motor del repositorio principal.
3. Registrar `<Juego>Game` y `register<Juego>Visuals` en el registro de juegos de `ArcadeGames`.
4. Adaptar el host del repositorio principal para conectar `TouchInputState`, `IAudioPlayer` (evento `"PlaySFX"`), persistencia de progreso (evento `<juego>:scenario_cleared`) y `CanvasRenderer`.
5. Revisar `/ENGINE_FEEDBACK.md` y `/ARCADEGAMES_ROADMAP.md` para evaluar si alguno de los módulos puros (`scenarioMath.ts`, `ForceFieldSystem`, `PortalSystem`, `chainExplosion`, `ScenarioObjectiveSystem`) conviene promover directamente a `@tiny-aster/gameplay-kit` o `@tiny-aster/core`.
6. Ejecutar la suite Jest + `tsc --noEmit` + build y verificar visualmente en navegador.
