# Hoja de ruta para mejorar el motor `ArcadeGames` (Tiny Aster) desde esta aplicación

Esta guía documenta **cómo usar `arcade-esteroids` como laboratorio vivo** para evolucionar el motor real de `ArcadeGames` (`@tiny-aster/core`, `@tiny-aster/gameplay-kit`, `@tiny-aster/renderer-canvas`) sin romper la portabilidad ni editar `vendor/tiny-aster/` directamente.

---

## 1. Principio de trabajo

```
1. Experimentar y validar en src/games/asteroids/ + src/hosts/AsteroidsHost.tsx
2. Medir con tests Jest deterministas (600 ticks) + verificación real en Chromium
3. Registrar fricciones y APIs faltantes en ENGINE_FEEDBACK.md
4. Promover únicamente piezas puras, tipadas y reutilizables a ArcadeGames
5. Sincronizar de vuelta vendor/tiny-aster/ y borrar la versión local duplicada
```

Reglas invariantes que garantizan que el código sea trasladable sin reescritura:
- Todo en `src/games/asteroids/` importa **solo** de `@tiny-aster/core`, `@tiny-aster/gameplay-kit` y `@tiny-aster/renderer-canvas` (nunca `vendor/`, `core/internal` ni `src/engine/`).
- Cero `Math.random()`, `Date.now()`, `localStorage`, DOM, React o `AudioContext` dentro de `src/games/asteroids/`.
- 100% de colores concentrados en `rendering/AsteroidsVisualTokens.ts`.
- La lógica de shell (selector de escenarios, progreso, estrellas, audio WebAudio, teclado/táctil, snapshots) vive fuera, en `src/hosts/AsteroidsHost.tsx`.

---

## 2. Qué ya tenemos listo para promover a `ArcadeGames`

| Origen en este repo | Destino sugerido en `ArcadeGames` | Qué aporta a *todos* los juegos del catálogo |
| --- | --- | --- |
| `src/games/asteroids/scenarioMath.ts` | `@tiny-aster/gameplay-kit/src/physics/fieldMath.ts` | Fuerzas suaves de gravedad, imanes `+/-`, corrientes direccionales, reflexión elástica (`reflectVelocity`), puntería predictiva (`computeLeadAngle`), escala temporal local (`computeDtScaleAt`), sombra/cobertura (`isPointShelteredFromSolar`) y puntuación de estrellas. |
| Lógica de campos en `AsteroidsEnvironmentSystem.ts` | `@tiny-aster/gameplay-kit/src/environment/ForceFieldSystem.ts` | Campos gravitatorios, magnéticos con inversión periódica, corrientes tipo anillos de Saturno y zonas de arrastre reutilizables en Shmup, Geometry Wars, Pong o Racing. |
| Lógica de portales en `AsteroidsEnvironmentSystem.ts` | `@tiny-aster/gameplay-kit/src/environment/PortalSystem.ts` | Pares de portales con `pairId`, `targetX/Y` y cooldown antiloop (aplicable a Asteroids, Pong, Platformer o Pac-Man/Frogger). |
| Compensación `dtScale` en `AsteroidsEnvironmentSystem.ts` | `@tiny-aster/core/src/physics/dynamics/PhysicsIntegrateSystem.ts` | Soporte nativo opcional de `LocalTimeScale` para que cualquier juego tenga zonas lentas/rápidas sin hackear el `deltaTime` global. |
| Cola BFS en `AsteroidsCollisionSystem.ts` | `@tiny-aster/gameplay-kit/src/combat/chainExplosion.ts` | Helper puro y seguro (con set anti-doble-destrucción) para minas, barriles, reactores y nebulosas inflamables. |
| Patrón de `AsteroidsRulesSystem.ts` | `@tiny-aster/gameplay-kit/src/objectives/ScenarioObjectiveSystem.ts` | Evaluador genérico de objetivos (`destroy_all`, `sabotage`, `survival`, `boss_parts`) + modos `campaign` / `free`. |
| Patrón de selector en `src/hosts/AsteroidsHost.tsx` | `ArcadeGames` shell compartido (`src/hosts/shared/`) | Selector de escenarios con filtros por familia, estrellas persistidas por el host y overlay de fin de sector. |

---

## 3. Hoja de ruta priorizada (P0 → P2)

### Prioridad P0 — Calidad de vida y prevención de bugs silenciosos en el motor
1. **Añadir `mode: 'clamp'` a `BoundaryComponent` / `BoundarySystem`** (`core/src/ecs/CoreComponents.ts`, `core/src/physics/systems/BoundarySystem.ts`).
2. **Advertencia de desarrollo en `CollisionSystem2D`** cuando una entidad tiene `Collider` con `mask` activa pero carece de `CollisionEvents` (evita el bug silencioso que encontramos con las balas en el escenario 14).
3. **Advertencia de desarrollo en `BaseGame`** si se registra `CollisionSystem2D` o `CanvasRenderer` sin `HierarchySystem` en fase `Transform`.
4. **Hook `onConfigureWorld()` en `BaseGame`** invocado en constructor y tras `restart()`, evitando re-registrar recursos manualmente en `onRegisterSystems()`.
5. **Desbloquear `gameplayRandom` en `onInitializeEntities()`** (o pasar un RNG inicial determinista) para eliminar helpers `mixSeed`/`unitFromSeed` duplicados por juego.

### Prioridad P1 — Módulos reutilizables extraídos de los 20 escenarios
1. **Registrar y aprovechar `TrailSystem`** (ya existe en `vendor/tiny-aster/core/src/systems/TrailSystem.ts`, con ring buffer sin asignaciones y corte por discontinuidad `maxDiscontinuitySq` para portales y wraps).
   - *Siguiente paso inmediato en esta app:* registrar `TrailSystem` en `AsteroidsGame.ts` y dibujar estelas en la nave, misiles e interceptores desde `AsteroidsCanvasVisuals.ts`.
2. **Arquetipos de IA top-down / espaciales** en `EnemyBehaviorRegistry`:
   - Hoy `EnemyBehaviorRegistry.ts` solo cubre plataformeros (`GroundDetector`, `Patrol`).
   - Añadir comportamientos `seek`, `orbit_strafe`, `lead_predict`, `sniper_telegraph`, `stealth_reveal` y `mirror_player`.
3. **Pool estándar de partículas compatible con `ParticleSystem`**:
   - Proveer un `BasicParticlePool implements IPrefabPool<ParticleParams>` en `@tiny-aster/gameplay-kit/src/pooling/` para sustituir el spawn/remove por `TTLSystem` en explosiones masivas.
4. **Soporte nativo de reflejos y rebote en `CollisionSystem2D` / `gameplay-kit`**:
   - Estandarizar `BounceSurface` / `Reflector` usando la normal del manifold de colisión (`reflectVelocity`).

### Prioridad P2 — Herramientas de estudio desde `arcade-esteroids`
1. **Grabador / reproductor de replays deterministas en el host:**
   - Capturar `{ seed, initialScenario, frames: CompactInputFrame[] }` en `AsteroidsHost.tsx` para reproducir cualquier bug físico (gravedad, portales, explosiones en cadena) tick a tick.
2. **Modo de inspección visual en el host (overlay opcional):**
   - Dibujar sobre el canvas (solo desde el host o una capa debug del renderer) radios de colisión, vectores de fuerza de gravedad/imanes, cooldown de portales y líneas de puntería de torretas.
3. **Editor / importador JSON de escenarios en vivo:**
   - Como los 20 escenarios están validados con `zod` (`AsteroidsConfigSchema`), se puede añadir un panel en el estudio para editar un JSON de escenario, validarlo al vuelo y probarlo instantáneamente en el canvas.
4. **Benchmark de rendimiento ECS:**
   - Medir `tickTimeMs` y `entityCount` en escenarios densos (Campo de minas + División de enjambre) para detectar cuellos de botella antes de escalar a más juegos.
5. **Batería de tests de migración automática:**
   - Mantener el grep de portabilidad como script en `package.json` (ej. `npm run check:portable`) para verificar cero imports prohibidos y cero colores inline fuera de `*VisualTokens.ts`.

---

## 4. Checklist exacto para mover `src/games/asteroids/` a `ArcadeGames`

Cuando decidas integrar este juego en el repo principal `ArcadeGames`:

1. Copiar `src/games/asteroids/` → `ArcadeGames/src/games/asteroids/`.
2. Verificar que los aliases `@tiny-aster/core`, `@tiny-aster/gameplay-kit` y `@tiny-aster/renderer-canvas` resuelven al motor del repo principal.
3. Registrar `AsteroidsGame` + `registerAsteroidsVisuals` en el registro de juegos de `ArcadeGames`.
4. Conectar el host principal (reutilizando o adaptando `src/hosts/AsteroidsHost.tsx`) con la persistencia de estrellas/campaña de `ArcadeGames` y su adaptador WebAudio (`IAudioPlayer`).
5. Ejecutar la suite Jest (`src/games/asteroids/__tests__/AsteroidsGame.test.ts`), `tsc --noEmit` y build.
6. Confirmar en el navegador que los escenarios **#5** (gravedad), **#10** (Leviatán multiparte), **#14** (minas en cadena), **#16** (distorsión temporal) y **#19** (portales) corren idéntico.
