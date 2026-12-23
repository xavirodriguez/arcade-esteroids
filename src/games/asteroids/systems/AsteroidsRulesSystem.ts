import { System } from '@tiny-aster/core';
import type { AsteroidsComponentRegistry } from '../types/components';
import type { AsteroidsConfig } from '../types/config';
import { getLevelConfig } from '../types/config';
import type { AsteroidsEvents } from '../types/events';
import { computeScenarioStars } from '../scenarioMath';
import {
  computeObjectiveTarget,
  spawnWaveUsingGameplayRng,
  type AsteroidsWorld,
} from '../EntityFactory';

/**
 * Evaluates combinatorial scenario objectives (destroy_all, sabotage, survival, boss_parts),
 * updates banners/timers, computes star ratings, and drives campaign (1->20) vs free mode flow.
 *
 * Promotion candidate for `ArcadeGames` (`@tiny-aster/gameplay-kit/src/objectives/`):
 * - In `campaign` mode, clears auto-advance after `waveClearDelay` up to `victory`.
 * - In `free` mode, clears hold on `wave_clear` so the external host chooses replay/next/menu.
 */
export class AsteroidsRulesSystem extends System<AsteroidsComponentRegistry, AsteroidsEvents> {
  public update(world: AsteroidsWorld, deltaTime: number): void {
    if (world.getResource('IsPaused') === true) return;
    const config = world.getResource<AsteroidsConfig>('AsteroidsConfig');
    if (!config) return;

    const states = world.query('AsteroidsGameState');
    if (states.length === 0) return;
    const gameState = world.getMutableComponent(states[0], 'AsteroidsGameState');
    if (!gameState || gameState.phase === 'gameover' || gameState.phase === 'victory') return;

    gameState.elapsedTime += deltaTime;
    if (gameState.bannerTimer > 0) {
      gameState.bannerTimer = Math.max(0, gameState.bannerTimer - deltaTime);
    }

    const levelCfg = getLevelConfig(config, gameState.level);
    const bus = world.getEventBus();

    const asteroidCount = world.query('AsteroidsAsteroid').length;
    const saucerCount = world.query('AsteroidsSaucer').length;
    const enemyEntities = world.query('AsteroidsEnemy');
    let activeEnemies = 0;
    let leviathanParts = 0;
    let leviathanBody: number | null = null;
    for (let i = 0; i < enemyEntities.length; i++) {
      const ee = enemyEntities[i];
      const e = world.getComponent(ee, 'AsteroidsEnemy');
      if (!e) continue;
      if (e.kind === 'leviathan_body') {
        leviathanBody = ee;
      } else if (e.kind === 'leviathan_part') {
        leviathanParts++;
        activeEnemies++;
      } else {
        activeEnemies++;
      }
    }

    const interactables = world.query('AsteroidsInteractable');
    let coresLeft = 0;
    let turretsOrGensLeft = 0;
    for (let i = 0; i < interactables.length; i++) {
      const item = world.getComponent(interactables[i], 'AsteroidsInteractable');
      if (!item) continue;
      if (item.kind === 'core') coresLeft++;
      if (item.kind === 'turret' || item.kind === 'generator') turretsOrGensLeft++;
    }

    if (gameState.phase === 'playing') {
      let cleared = false;

      if (gameState.objectiveKind === 'survival') {
        gameState.survivalRemaining = Math.max(0, gameState.survivalRemaining - deltaTime);
        const target = Math.max(1, gameState.objectiveTarget);
        gameState.objectiveProgress = Math.min(target, Math.floor(target - gameState.survivalRemaining));
        cleared = gameState.survivalRemaining <= 0;
      } else if (gameState.objectiveKind === 'boss_parts') {
        gameState.objectiveProgress = Math.max(0, 4 - leviathanParts);
        if (leviathanParts === 0) {
          if (leviathanBody !== null) {
            world.getCommandBuffer().removeEntity(leviathanBody);
          }
          cleared = true;
        }
      } else if (gameState.objectiveKind === 'sabotage') {
        const hasCoreInCfg = levelCfg.interactables.some((i) => i.kind === 'core');
        const remaining = hasCoreInCfg ? coresLeft : turretsOrGensLeft;
        gameState.objectiveProgress = Math.max(0, gameState.objectiveTarget - remaining);
        cleared = remaining === 0;
      } else {
        // destroy_all
        gameState.objectiveProgress = Math.max(
          0,
          gameState.asteroidsDestroyed + gameState.enemiesDestroyed,
        );
        cleared = asteroidCount === 0 && saucerCount === 0 && activeEnemies === 0;
      }

      if (cleared) {
        const stars = computeScenarioStars(gameState.hitsTaken, gameState.maxCombo);
        gameState.lastStars = stars;

        bus?.emitDeferred('asteroids:scenario_cleared', {
          level: gameState.level,
          stars,
          score: gameState.score,
          mode: gameState.mode,
        });

        if (gameState.mode === 'campaign' && gameState.level >= gameState.maxLevels) {
          gameState.phase = 'victory';
          bus?.emitDeferred('asteroids:victory', {
            score: gameState.score,
            elapsedTime: gameState.elapsedTime,
          });
          bus?.emitDeferred('PlaySFX', { name: 'victory', volume: 0.85 });
          return;
        }

        gameState.phase = 'wave_clear';
        gameState.waveTimer = config.waves.waveClearDelay;
        bus?.emitDeferred('asteroids:wave_clear', { level: gameState.level });
        bus?.emitDeferred('PlaySFX', { name: 'wave_clear', volume: 0.7 });
      }
      return;
    }

    // In free mode, stay on wave_clear overlay so the host can let player replay/next/pick
    if (gameState.mode === 'free') {
      return;
    }

    // Campaign mode auto-advances from 1 -> 20
    if (gameState.phase === 'wave_clear') {
      gameState.waveTimer -= deltaTime;
      if (gameState.waveTimer <= 0) {
        const nextLevel = gameState.level + 1;
        const nextCfg = getLevelConfig(config, nextLevel);

        // Clear transient scenery from previous scenario
        const toClear = [
          ...world.query('AsteroidsField'),
          ...world.query('AsteroidsPortal'),
          ...world.query('AsteroidsStructure'),
          ...world.query('AsteroidsInteractable'),
          ...world.query('AsteroidsEnemy'),
          ...world.query('AsteroidsBullet'),
        ];
        const cmd = world.getCommandBuffer();
        for (let i = 0; i < toClear.length; i++) {
          cmd.removeEntity(toClear[i]);
        }

        gameState.level = nextLevel;
        gameState.levelName = nextCfg.name;
        gameState.levelSubtitle = nextCfg.subtitle;
        gameState.family = nextCfg.family;
        gameState.biome = nextCfg.biome;
        gameState.objectiveKind = nextCfg.objective.kind;
        gameState.objectiveLabel = nextCfg.objective.label;
        gameState.objectiveProgress = 0;
        gameState.objectiveTarget = computeObjectiveTarget(nextCfg);
        gameState.survivalRemaining = nextCfg.objective.targetSeconds ?? 0;
        gameState.saucerTimer = nextCfg.saucerInterval > 0 ? Math.max(4, nextCfg.saucerInterval * 0.65) : 0;
        gameState.hitsTaken = 0;
        gameState.maxCombo = 0;
        gameState.lastStars = 0;
        gameState.bannerTimer = 2.6;
        gameState.solarTimer = nextCfg.rules.solarStormInterval ?? 0;
        gameState.solarPhase = 'calm';
        gameState.fractureTimer = nextCfg.rules.fractureInterval ?? 0;
        gameState.fractureStep = 0;
        gameState.phase = 'playing';

        const players = world.query('AsteroidsPlayer', 'Transform');
        const pTransform = players.length > 0 ? world.getComponent(players[0], 'Transform') : undefined;
        const avoidX = pTransform?.x ?? config.arena.width / 2;
        const avoidY = pTransform?.y ?? config.arena.height / 2;

        spawnWaveUsingGameplayRng(world, config, nextLevel, avoidX, avoidY);
        bus?.emitDeferred('asteroids:wave_start', {
          level: nextLevel,
          name: nextCfg.name,
          biome: nextCfg.biome,
        });
      }
    }
  }
}
