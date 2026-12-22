import type { GameId, SnapshotRecord, StudioGameController } from './types';
import { createShogunGame } from './games/shogun';
import { createStreetsGame } from './games/streets';
import { createAsteroidsGame } from './games/asteroids';
import { createPongGame } from './games/pong';
import { createBreakoutGame } from './games/breakout';
import { createInvadersGame } from './games/invaders';
import { createCentipedeGame } from './games/centipede';
import { createEchoRunnerGame } from './games/echorunner';
import { createFlappyBirdGame } from './games/flappybird';
import { createFroggerGame } from './games/frogger';
import { createGalaxianGame } from './games/galaxian';
import { createGeometryWarsGame } from './games/geometrywars';
import { createOutrunGame } from './games/outrun';
import { createPlatformerGame } from './games/platformer';
import { createRacingGame } from './games/racing';
import { createTowerDefenseGame } from './games/towerdefense';
import { createShmupGame } from './games/shmup';

function createHitAndRunGame(seed: number, config?: Record<string, number>): StudioGameController {
  const base = createStreetsGame(seed, { startStage: 1, ...(config ?? {}) });
  return {
    ...base,
    get gameId(): GameId {
      return 'hitandrun';
    },
    get seed(): number {
      return base.seed;
    },
    captureSnapshot(label?: string): SnapshotRecord {
      return { ...base.captureSnapshot(label), gameId: 'hitandrun' };
    },
    triggerJuice(eventId) {
      base.triggerJuice?.(eventId);
    },
  };
}

export function createGameController(
  gameId: GameId,
  seed?: number,
  config?: Record<string, number>,
): StudioGameController {
  switch (gameId) {
    case 'shogun':
      return createShogunGame(seed ?? 1600, config);
    case 'streets':
      return createStreetsGame(seed ?? 1992, config);
    case 'breakout':
      return createBreakoutGame(seed ?? 2026, config);
    case 'asteroids':
      return createAsteroidsGame(seed ?? 4201, config);
    case 'centipede':
      return createCentipedeGame(seed ?? 1981, config);
    case 'echorunner':
      return createEchoRunnerGame(seed ?? 3042, config);
    case 'flappybird':
      return createFlappyBirdGame(seed ?? 2013, config);
    case 'frogger':
      return createFroggerGame(seed ?? 1980, config);
    case 'galaxian':
      return createGalaxianGame(seed ?? 1979, config);
    case 'geometrywars':
      return createGeometryWarsGame(seed ?? 2003, config);
    case 'hitandrun':
      return createHitAndRunGame(seed ?? 1995, config);
    case 'outrun':
      return createOutrunGame(seed ?? 1986, config);
    case 'platformer':
      return createPlatformerGame(seed ?? 2018, config);
    case 'pong':
      return createPongGame(seed ?? 1337, config);
    case 'racing':
      return createRacingGame(seed ?? 1991, config);
    case 'invaders':
      return createInvadersGame(seed ?? 8080, config);
    case 'towerdefense':
      return createTowerDefenseGame(seed ?? 2009, config);
    case 'shmup':
      return createShmupGame(seed ?? 1998, config);
  }
}
