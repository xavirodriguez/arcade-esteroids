# Engine Feedback — Tiny Aster (`ArcadeGames`)

Registro técnico de hallazgos reales al construir y portar el juego **`src/games/asteroids/`** (motor combinatorio de 20 escenarios) sobre la copia de solo lectura en `vendor/tiny-aster/`.

> Nota: `vendor/tiny-aster/ENGINE_VERSION` no existe en este repositorio; todas las referencias apuntan a archivos y líneas exactas presentes en `vendor/tiny-aster/`.

---

## 1. Hallazgos y fricciones detectadas

### 1.1 `MovementSystem` marcado como `@deprecated`
- **Juego / fecha:** `asteroids` / 2026-12-23
- **Qué necesitaba:** sistema estándar de integración de velocidad en fase `Simulation`.
- **Dónde busqué:** `vendor/tiny-aster/core/src/physics/systems/MovementSystem.ts`, `vendor/tiny-aster/core/src/physics/dynamics/PhysicsIntegrateSystem.ts`
- **Categoría:** documentación contradice código
- **Qué hice:** usé `PhysicsIntegrateSystem` en `src/games/asteroids/AsteroidsGame.ts`.
- **Propuesta para el motor:** actualizar guías y plantillas para recomendar `PhysicsIntegrateSystem` directamente.

### 1.2 `BaseGame.init()` llama a `start()` automáticamente
- **Juego / fecha:** `asteroids` / 2026-12-23
- **Qué necesitaba:** inicializar el juego (`await game.init()`) y luego arrancarlo explícitamente (`game.start()`).
- **Dónde busqué:** `vendor/tiny-aster/core/src/runtime/BaseGame.ts` (líneas 588–590 y 606–617)
- **Categoría:** API confusa
- **Qué hice:** dejé `init()` + `start()` en el host y tests; la segunda llamada es no-op cuando `lifecycleState` ya es `RUNNING`.
- **Propuesta para el motor:** documentar explícitamente en el JSDoc de `BaseGame.init()` que arranca el bucle, o añadir `autoStart?: boolean`.

### 1.3 `gameplayRandom` está bloqueado durante `onInitializeEntities()`
- **Juego / fecha:** `asteroids` / 2026-12-23
- **Qué necesitaba:** distribuir la oleada/escenario inicial con aleatoriedad determinista antes del primer tick para que el canvas de título ya esté vivo.
- **Dónde busqué:** `vendor/tiny-aster/core/src/runtime/BaseGame.ts` (líneas 388–392, 576–578) y `vendor/tiny-aster/core/src/random/SeededRandom.ts`
- **Categoría:** API confusa
- **Qué hice:** añadí helpers puros `mixSeed` / `unitFromSeed` en `src/games/asteroids/EntityFactory.ts` derivados de `this.getSeed()`. Durante la simulación activa todo usa `world.gameplayRandom`.
- **Propuesta para el motor:** desbloquear temporalmente `gameplayRandom` alrededor de `onInitializeEntities()` (igual que en `runDeterministicStep()`) para reutilizar el PRNG oficial del mundo.

### 1.4 `BaseGame.restart()` reconstruye `World` sin conservar recursos del juego
- **Juego / fecha:** `asteroids` / 2026-12-23
- **Qué necesitaba:** mantener `TouchInputState`, `AsteroidsConfig` y `ScreenConfig` al cambiar de escenario o reiniciar.
- **Dónde busqué:** `vendor/tiny-aster/core/src/runtime/BaseGame.ts` (líneas 1019–1031)
- **Categoría:** API confusa
- **Qué hice:** re-registré todos los recursos tanto en el constructor como en `onRegisterSystems()` en `src/games/asteroids/AsteroidsGame.ts`.
- **Propuesta para el motor:** introducir un hook `onConfigureWorld()` llamado en el constructor y tras cada `restart()`.

### 1.5 `TouchInputState` usa `Date.now()` en eventos discretos
- **Juego / fecha:** `asteroids` / 2026-12-23
- **Qué necesitaba:** entrada 100% determinista sin fugas de reloj real.
- **Dónde busqué:** `vendor/tiny-aster/core/src/input/TouchInputState.ts` (líneas 91–122)
- **Categoría:** existe pero no es reutilizable en modo estricto
- **Qué hice:** usé solo `moveX`, `moveY`, `setButton`/`getButton` en `AsteroidsInputSystem` y evité `pushTap`/`pushFling`/`pushLaneShift`.
- **Propuesta para el motor:** exigir o inyectar `tick`/`timestamp` opcional en modo determinista.

### 1.6 `BoundaryComponent` no incluye modo `'clamp'`
- **Juego / fecha:** `asteroids` / 2026-12-23
- **Qué necesitaba:** mantener acotadas dentro del área de combate las partes del jefe multiparte (`leviathan_body` / `leviathan_part`) sin rebote elástico ni teletransporte wrap.
- **Dónde busqué:** `vendor/tiny-aster/core/src/ecs/CoreComponents.ts` (línea 136) y `vendor/tiny-aster/core/src/physics/systems/BoundarySystem.ts` (líneas 17–49).
- **Categoría:** falta en el motor
- **Qué hice:** usé `mode: 'bounce'` en `EntityFactory.ts` y patrullaje horizontal explícito en `AsteroidsEnemySystem.ts`.
- **Propuesta para el motor:** añadir `'clamp'` a `mode: "wrap" | "bounce" | "destroy" | "clamp"` en `BoundaryComponent` y `BoundarySystem`.

### 1.7 `CollisionSystem2D` solo registra colisiones en entidades con `CollisionEvents`
- **Juego / fecha:** `asteroids` / 2026-12-23
- **Qué necesitaba:** detectar impactos de proyectiles contra minas, torretas, reactores, cristales, enemigos y asteroides.
- **Dónde busqué:** `vendor/tiny-aster/core/src/physics/collision/CollisionSystems.ts` (líneas 216, 331, 589–601).
- **Categoría:** API confusa / fallo silencioso
- **Qué hice:** añadí explícitamente el componente `CollisionEvents` dentro de `spawnBullet` en `EntityFactory.ts` (bug detectado gracias al test Jest de explosiones en cadena del escenario 14).
- **Propuesta para el motor:** documentar de forma destacada en `Collider` y `CollisionSystem2D` este requisito, y/o emitir una advertencia en desarrollo cuando una entidad con `Collider` no tenga `CollisionEvents` ni sea consultada por otra entidad que lo posea.

### 1.8 `HierarchySystem` es obligatorio para sincronizar `worldX/worldY/worldRotation`
- **Juego / fecha:** `asteroids` / 2026-12-23
- **Qué necesitaba:** que `CanvasRenderer` y `CollisionSystem2D` reflejen la posición/rotación actualizada por `PhysicsIntegrateSystem`.
- **Dónde busqué:** `vendor/tiny-aster/core/src/systems/HierarchySystem.ts` y `vendor/tiny-aster/core/src/physics/collision/CollisionSystems.ts`.
- **Categoría:** API poco obvia
- **Qué hice:** registré `HierarchySystem` en `SystemPhase.Transform` (con test de regresión en `AsteroidsGame.test.ts`).
- **Propuesta para el motor:** añadir un test/check de diagnóstico en `BaseGame` en desarrollo que avise si un juego usa `Transform` + `CollisionSystem2D` o `CanvasRenderer` sin registrar `HierarchySystem`.

### 1.9 `setupCommonArcadeResources(canvas)` sobrescribe `ScreenConfig` fijo
- **Juego / fecha:** `asteroids` / 2026-12-23
- **Qué necesitaba:** mantener un espacio lógico fijo `800×540` independiente del tamaño CSS del contenedor.
- **Dónde busqué:** comportamiento observado en Chromium al usar el helper de recursos comunes.
- **Categoría:** acoplamiento host/simulación
- **Qué hice:** dejé `ScreenConfig` fijado explícitamente desde `gameConfig.arena` en `AsteroidsGame.ts` y dejé el escalado visual al CSS del host (`aspect-[800/540]`).
- **Propuesta para el motor:** añadir opción `{ fixedLogicalSize?: { width: number; height: number } }` a `setupCommonArcadeResources`.

---

## 2. Sistemas del motor existentes pero infrautilizados o acoplados a otros géneros

| Módulo en `vendor/tiny-aster/` | Estado actual | Por qué no se reutilizó aún en Asteroids | Cómo mejorarlo para `ArcadeGames` |
| --- | --- | --- | --- |
| `core/src/systems/TrailSystem.ts` | Listo (ring buffer sin asignaciones, soporta `maxDiscontinuitySq` para wraps/portales). | `AsteroidsGame.ts` adjunta `Trail` al jugador pero no registra `TrailSystem` ni dibuja el ribbon en `AsteroidsCanvasVisuals.ts`. | Registrarlo en `Presentation` y añadir un helper de renderizado en `renderer-canvas`. |
| `core/src/systems/ParticleSystem.ts` | Listo, pero exige un `IPrefabPool<ParticleParams>`. | Asteroids usa `spawnVfx` con `TTLSystem` por simplicidad. | Proveer una implementación estándar de `IPrefabPool` reutilizable en `gameplay-kit/src/pooling/`. |
| `core/src/systems/EnemyBehaviorRegistry.ts` | Orientado a **plataformeros 2D** (`Patrol`, `GroundDetector`, `zeroVelocityXOnEnter`). | No aplica a movimiento top-down / espacial 360° con inercia. | Crear un registro de comportamientos **top-down/orbitales** (`seek`, `strafe`, `lead_shoot`, `sniper_telegraph`, `orbit`, `cloak`). |
| `gameplay-kit/src/combat/` & `spawn/` | Útiles para oleadas y daño genérico. | Las explosiones en cadena BFS, escudos por generadores y jefes multiparte requieren reglas ad-hoc. | Extraer helpers puros de `chainExplosion`, `shieldLink` y `multiPartBoss`. |
| `core/src/replay/` & `diagnostics/` | Presentes en el motor. | El host aún solo expone Snapshot/Restaurar manual. | Exponer grabación/reproducción de `CompactInputFrame[]` en `AsteroidsHost.tsx` para depurar bugs en cualquier escenario. |

---

## 3. Candidatos de promoción desde `src/games/asteroids/` hacia `ArcadeGames`

1. **Matemática pura (`src/games/asteroids/scenarioMath.ts`) → `@tiny-aster/gameplay-kit/src/physics/`:**
   - `computeGravityForce`, `computeMagnetForce`, `computeCurrentForce`, `reflectVelocity`, `computeLeadAngle`, `computeDtScaleAt`, `isPointShelteredFromSolar`, `computeScenarioStars`.
2. **Sistemas de entorno reutilizables (`AsteroidsEnvironmentSystem.ts`) → `@tiny-aster/core` o `@tiny-aster/gameplay-kit`:**
   - `ForceFieldSystem` (gravedad, imanes alternables, corrientes direccionales, zonas de fricción).
   - `PortalSystem` (pares enlazados con cooldown antiloop y evento `portal:warp`).
   - `TimeZoneSystem` (escala de tiempo local por zona sin mutar `deltaTime` global).
3. **Objetivo combinatorio (`AsteroidsRulesSystem.ts`) → `@tiny-aster/gameplay-kit/src/objectives/`:**
   - Evaluador genérico para `destroy_all`, `sabotage`, `survival` y `boss_parts`, con cálculo de estrellas y soporte `campaign` / `free`.
