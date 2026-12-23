# Engine Feedback

### MovementSystem marcado como @deprecated
- Juego / fecha / commit del motor: `asteroids` / 2026-12-23 / sin `ENGINE_VERSION` en `vendor/tiny-aster/`
- Qué necesitaba: sistema estándar de integración de velocidad en fase `Simulation`.
- Dónde busqué (archivos): `vendor/tiny-aster/core/src/physics/systems/MovementSystem.ts`, `vendor/tiny-aster/core/src/physics/dynamics/PhysicsIntegrateSystem.ts`
- Categoría: documentación contradice código
- Qué hice (archivo): usé `PhysicsIntegrateSystem` en `src/games/asteroids/AsteroidsGame.ts`.
- Propuesta para el motor: actualizar las guías de agentes para recomendar `PhysicsIntegrateSystem` directamente en lugar de `MovementSystem` (que ahora solo hereda de `PhysicsIntegrateSystem`).

### BaseGame.init() llama a start() automáticamente
- Juego / fecha / commit del motor: `asteroids` / 2026-12-23 / sin `ENGINE_VERSION` en `vendor/tiny-aster/`
- Qué necesitaba: inicializar el juego (`await game.init()`) y luego arrancarlo explícitamente (`game.start()`), como en el contrato de tests y hosts.
- Dónde busqué (archivos): `vendor/tiny-aster/core/src/runtime/BaseGame.ts` (líneas 588–590 y 606–617)
- Categoría: API confusa
- Qué hice (archivo): dejé la llamada estándar `init()` + `start()` en `src/hosts/AsteroidsHost.tsx` y `src/games/asteroids/__tests__/AsteroidsGame.test.ts`; la segunda llamada a `start()` es no-op porque `lifecycleState` ya es `RUNNING`.
- Propuesta para el motor: documentar explícitamente en el JSDoc de `BaseGame.init()` que arranca el bucle automáticamente, u ofrecer una opción `autoStart?: boolean` (por defecto `true` por compatibilidad).

### gameplayRandom está bloqueado durante onInitializeEntities()
- Juego / fecha / commit del motor: `asteroids` / 2026-12-23 / sin `ENGINE_VERSION` en `vendor/tiny-aster/`
- Qué necesitaba: colocar la oleada inicial de asteroides con distribución determinista en `onInitializeEntities()` para que el lienzo de la pantalla de título ya muestre la escena viva.
- Dónde busqué (archivos): `vendor/tiny-aster/core/src/runtime/BaseGame.ts` (líneas 388–392, 576–578) y `vendor/tiny-aster/core/src/random/SeededRandom.ts`
- Categoría: API confusa
- Qué hice (archivo): implementé un hash determinista puro (`mixSeed`/`unitFromSeed`) basado en `this.getSeed()` en `src/games/asteroids/EntityFactory.ts` para `spawnInitialWave`, sin llamar a `gameplayRandom.unlock()` ni a `Math.random()`. El resto de oleadas, divisiones y eventos usan `world.gameplayRandom` dentro de `Schedule.update()`.
- Propuesta para el motor: desbloquear temporalmente `gameplayRandom` alrededor de `onInitializeEntities()` (igual que en `runDeterministicStep()`) para que la generación inicial del nivel pueda reutilizar el PRNG del mundo sin helpers duplicados.

### BaseGame.restart() reconstruye el World sin re-registrar recursos añadidos por el juego
- Juego / fecha / commit del motor: `asteroids` / 2026-12-23 / sin `ENGINE_VERSION` en `vendor/tiny-aster/`
- Qué necesitaba: conservar `TouchInputState` y `AsteroidsConfig` tras invocar `game.restart()`.
- Dónde busqué (archivos): `vendor/tiny-aster/core/src/runtime/BaseGame.ts` (líneas 1019–1031)
- Categoría: API confusa
- Qué hice (archivo): registré `TouchInputState` y `AsteroidsConfig` tanto en el constructor (para hosts/tests que lean el recurso antes de `init()`) como dentro de `onRegisterSystems()` en `src/games/asteroids/AsteroidsGame.ts`.
- Propuesta para el motor: ofrecer un hook `onConfigureWorld()` que se invoque tanto en el constructor como en `restart()`, o documentar en `BaseGame` que cualquier recurso del juego debe re-registrarse en `onRegisterSystems()`.

### TouchInputState usa Date.now() por defecto en eventos discretos
- Juego / fecha / commit del motor: `asteroids` / 2026-12-23 / sin `ENGINE_VERSION` en `vendor/tiny-aster/`
- Qué necesitaba: entrada 100% determinista sin fugas de reloj real.
- Dónde busqué (archivos): `vendor/tiny-aster/core/src/input/TouchInputState.ts` (líneas 91–122)
- Categoría: existe pero no es reutilizable
- Qué hice (archivo): usé solo `moveX`, `moveY` y `setButton`/`getButton` en `AsteroidsInputSystem` y evité `pushTap`/`pushFling`/`pushLaneShift` sin `timestamp` explícito.
- Propuesta para el motor: aceptar un proveedor opcional de `tick`/timestamp o exigir `timestamp` explícito cuando el mundo corra en modo determinista.

### BoundaryComponent no incluye modo 'clamp'
- Juego / fecha / commit del motor: `asteroids` / 2026-12-23 / sin `ENGINE_VERSION` en `vendor/tiny-aster/`
- Qué necesitaba: acotar los extremos del jefe multiparte `leviathan_body`/`leviathan_part` sin envolverlos por el borde opuesto.
- Dónde busqué (archivos): tipos de `Boundary` en `@tiny-aster/core`.
- Categoría: falta en el motor
- Qué hice (archivo): usé `mode: 'bounce'` en `src/games/asteroids/EntityFactory.ts` y mantuve el patrullaje horizontal explícito en `src/games/asteroids/systems/AsteroidsEnemySystem.ts`.
- Propuesta para el motor: considerar añadir `mode: 'clamp'` a `BoundarySystem` para jefes y plataformas contenidas.

### CollisionSystem2D solo registra colisiones en entidades con CollisionEvents
- Juego / fecha / commit del motor: `asteroids` / 2026-12-23 / sin `ENGINE_VERSION` en `vendor/tiny-aster/`
- Qué necesitaba: detectar impactos de proyectiles contra minas, torretas, reactores, cristales y asteroides.
- Dónde busqué (archivos): `vendor/tiny-aster/core/src/physics/collision/CollisionSystems.ts` (líneas 216, 331, 589–601).
- Categoría: API confusa
- Qué hice (archivo): adjunté `CollisionEvents` en `spawnBullet` en `src/games/asteroids/EntityFactory.ts` (descubierto al ejecutar el test de explosiones en cadena en el escenario 14).
- Propuesta para el motor: documentar en el JSDoc de `Collider` / `CollisionSystem2D` que la entidad consultante debe incluir `CollisionEvents` explícitamente.

