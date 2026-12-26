# `src/games/asteroids` — Motor combinatorio de 20 escenarios (Tiny Aster ECS)

Implementación **100% portátil** de Asteroids sobre `@tiny-aster/core`, `@tiny-aster/gameplay-kit` y `@tiny-aster/renderer-canvas`. Puede moverse a `ArcadeGames/src/games/asteroids/` cambiando únicamente rutas de registro.

## Estructura

```text
src/games/asteroids/
├── index.ts                       # Descriptor único de registro (asteroidsGameDescriptor)
├── AsteroidsGame.ts               # BaseGame: registro de fases/sistemas, API de escenarios y snapshots
├── EntityFactory.ts               # Fábrica de entidades, bitmask de colisiones y seed inicial puro
├── scenarioMath.ts                # Matemática física pura (candidata a @tiny-aster/gameplay-kit)
├── config/
│   └── asteroids.json             # Balance global + 20 presets combinatorios validados con zod
├── types/
│   ├── components.ts              # Componentes ECS serializables (sin funciones ni refs DOM)
│   ├── config.ts                  # Esquemas zod (AsteroidsConfigSchema, AsteroidsLevelConfigSchema)
│   ├── events.ts                  # Eventos tipados en EventBus
│   └── state.ts                   # Snapshot de HUD y mapa de entrada
├── systems/
│   ├── AsteroidsInputSystem.ts        # Lee TouchInputState ("TouchInputState")
│   ├── AsteroidsEnvironmentSystem.ts  # Gravedad, imanes, corrientes, zonas temporales, portales, tormenta solar
│   ├── AsteroidsShipSystem.ts         # Propulsión, giro, freno, escudo, disparo e hipersalto
│   ├── AsteroidsEnemySystem.ts        # Kamikaze, sniper, interceptor, divisor, cloaked, mirror, Leviatán
│   ├── AsteroidsSaucerSystem.ts       # Spawn y comportamiento de OVNIs
│   ├── AsteroidsInteractableSystem.ts # Torretas, generadores de escudo y armado de minas
│   ├── AsteroidsCollisionSystem.ts    # Colisiones, reflejos, BFS de explosiones en cadena, nebulosa volátil
│   └── AsteroidsRulesSystem.ts        # Objetivos, estrellas, campaña 1→20 y modo libre
├── rendering/
│   ├── AsteroidsVisualTokens.ts       # 100% de colores y paletas de los 6 biomas
│   └── AsteroidsCanvasVisuals.ts      # Dibujantes puros de solo lectura para CanvasRenderer
└── __tests__/
    └── AsteroidsGame.test.ts          # Pruebas unitarias + determinismo de 600 ticks (Jest)
```

## Orden de ejecución ECS (fases y prioridades)

| Fase | Prioridad | Sistema | Responsabilidad |
| --- | ---: | --- | --- |
| `Input` | `10` | `AsteroidsInputSystem` | Convierte `TouchInputState` en `AsteroidsInput`. |
| `Simulation` | `14` | `AsteroidsEnvironmentSystem` | Campos físicos, `dtScale` local, portales, tormenta solar y espacio fracturado. |
| `Simulation` | `10` | `AsteroidsShipSystem` | Física/controles de la nave y recarga de escudo/salto. |
| `Simulation` | `9` | `AsteroidsEnemySystem` | IA táctica y sincronización del jefe `leviathan_body` + 4 `leviathan_part`. |
| `Simulation` | `8` | `AsteroidsSaucerSystem` | Aparición y disparo de OVNIs. |
| `Simulation` | `7` | `AsteroidsInteractableSystem` | Torretas con telégrafo, generadores que blindan `core`, armado de minas. |
| `Simulation` | `0` | `PhysicsIntegrateSystem` | Integración base de posición/velocidad (reemplaza `MovementSystem`). |
| `Simulation` | `-10` | `BoundarySystem` | Wrap/rebote/destrucción en bordes del arena (`800×540`). |
| `Simulation` | `-20` | `TTLSystem` | Expiración de proyectiles, cristales y VFX. |
| `Simulation` | `-30` | `ComboSystem` | Decaimiento de combo y multiplicador. |
| `Simulation` | `-40` | `JuiceSystem` | Animaciones procedurales de escala/impacto. |
| `Transform` | `0` | `HierarchySystem` | Sincroniza `worldX`, `worldY`, `worldRotation` (obligatorio para colisiones y render). |
| `Collision` | `10` | `CollisionSystem2D` | Detección de solapes y llenado de `CollisionEvents`. |
| `GameRules` | `10` | `AsteroidsCollisionSystem` | Daño, divisiones, reflejos, BFS de explosiones en cadena, nebulosas inflamables. |
| `GameRules` | `0` | `AsteroidsRulesSystem` | Evaluación de `destroy_all`/`sabotage`/`survival`/`boss_parts`, estrellas y transición. |
| `Presentation` | `0` | `ScreenShakeSystem` | Sacudida de cámara (excluida del hash de snapshot por `SnapshotExclusionPolicy`). |

## Capas de colisión (`ASTEROIDS_LAYERS`)

| Capa | Bitmask | Uso |
| --- | --- | --- |
| `PLAYER` | `CollisionLayers.PLAYER` | Nave del jugador. |
| `ENEMY` | `CollisionLayers.ENEMY` | Asteroides, OVNIs, enemigos tácticos y órganos del Leviatán. |
| `PLAYER_BULLET` | `CollisionLayers.PROJECTILE` | Proyectiles del jugador (incluye `CollisionEvents`). |
| `SAUCER_BULLET` | `0x0020` | Proyectiles enemigos (OVNI, torretas, sniper, interceptor, Leviatán). |
| `SHARD` | `0x0040` | Fragmentos recogibles que dan puntos y recargan escudo. |
| `STRUCTURE` | `0x0080` | Muros, reflectores, pilares de cristal, chatarra y placas planetarias. |
| `INTERACTABLE` | `0x0100` | Minas, torretas, reactores, generadores y núcleos de fortaleza. |

## Garantías de determinismo

1. **Inicialización (`onInitializeEntities`):** usa `mixSeed`/`unitFromSeed` derivados de `this.getSeed()` porque `BaseGame` bloquea `world.gameplayRandom` hasta el primer tick.
2. **Simulación:** toda aleatoriedad usa `world.gameplayRandom`; el tiempo local (`dtScale`) compensa el desplazamiento en `AsteroidsEnvironmentSystem` sin mutar `deltaTime` global.
3. **Colisiones:** `AsteroidsCollisionSystem` mantiene un `Set<Entity>` (`destroyed`) por tick y encola eliminaciones en `world.getCommandBuffer()` para evitar doble puntuación o doble borrado.
4. **Persistencia y audio:** prohibidos aquí; el host (`src/hosts/AsteroidsHost.tsx`) se suscribe a `asteroids:scenario_cleared` y `PlaySFX`.

## Cómo añadir un escenario nuevo (sin tocar TypeScript)

Añade una entrada en `config/asteroids.json` dentro de `waves.levels` (respetando `AsteroidsLevelConfigSchema` en `types/config.ts`) combinando:
- `family`: `'space' | 'enemies' | 'structures' | 'physics'`
- `biome`: `'deep-indigo' | 'cobalt-nebula' | 'solar-ember' | 'emerald-rift' | 'amber-dust' | 'void-violet'`
- `objective`: `{ kind: 'destroy_all' | 'sabotage' | 'survival' | 'boss_parts', label, targetSeconds? }`
- `fields[]`, `portals[]`, `structures[]`, `interactables[]`, `enemies[]`, `rules`

Si agregas más de 20 niveles, actualiza `maxLevels` y el límite `.max(20)` de `AsteroidsLevelConfigSchema` en `types/config.ts`.
