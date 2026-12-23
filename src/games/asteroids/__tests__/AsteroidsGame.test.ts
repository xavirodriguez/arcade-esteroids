import {
  SnapshotSerializer,
  hashWorldSnapshot,
  type TouchInputState,
} from '@tiny-aster/core';
import { AsteroidsGame } from '../AsteroidsGame';
import rawConfig from '../config/asteroids.json';
import { AsteroidsConfigSchema } from '../types/config';

async function runDeterministicSession(seed: number, ticks: number): Promise<{ hash: string; score: number; tick: number; asteroidsDestroyed: number }> {
  const game = new AsteroidsGame({ headless: true, manualLoop: true, seed });
  await game.init();
  game.start();

  for (let tick = 0; tick < ticks; tick++) {
    const touch = game.getWorld().getResource<TouchInputState>('TouchInputState');
    if (touch) {
      touch.setButton('left', tick % 120 < 35);
      touch.setButton('right', tick % 120 >= 60 && tick % 120 < 92);
      touch.setButton('thrust', tick % 45 < 18);
      touch.setButton('brake', tick % 90 >= 75);
      touch.setButton('fire', tick % 12 === 0);
      touch.setButton('shield', tick % 180 >= 150 && tick % 180 < 170);
      touch.setButton('hyperspace', tick === 240);
    }
    game.step({ t: tick, b: 0 });
  }

  const hash = hashWorldSnapshot(SnapshotSerializer.snapshot(game.getWorld()));
  const state = game.getGameState();
  game.destroy();
  return { hash, score: state.score, tick: state.tick, asteroidsDestroyed: state.asteroidsDestroyed };
}

describe('AsteroidsGame (portable Tiny Aster ECS)', () => {
  it('validates asteroids.json with zod schema and defines 10 escalating levels', () => {
    const parsed = AsteroidsConfigSchema.parse(rawConfig);
    expect(parsed.waves.maxLevels).toBe(10);
    expect(parsed.waves.levels).toHaveLength(10);
    expect(parsed.waves.levels[9].speedScale).toBeGreaterThan(parsed.waves.levels[0].speedScale);
  });

  it('produces identical snapshot hash across two instances over 600 ticks with identical seed and inputs', async () => {
    const a = await runDeterministicSession(7, 600);
    const b = await runDeterministicSession(7, 600);

    expect(a.tick).toBe(600);
    expect(b.tick).toBe(600);
    expect(a.hash).toBe(b.hash);
    expect(a.score).toBe(b.score);
  });

  it('diverges cleanly when initialized with different seeds', async () => {
    const a = await runDeterministicSession(7, 120);
    const b = await runDeterministicSession(42, 120);
    expect(a.hash).not.toBe(b.hash);
  });

  it('supports snapshot capture and restore without hash drift', async () => {
    const game = new AsteroidsGame({ headless: true, manualLoop: true, seed: 1337 });
    await game.init();
    game.start();

    for (let tick = 0; tick < 90; tick++) {
      const touch = game.getWorld().getResource<TouchInputState>('TouchInputState');
      touch?.setButton('thrust', tick < 30);
      touch?.setButton('right', tick >= 15 && tick < 50);
      touch?.setButton('fire', tick % 10 === 0);
      game.step({ t: tick, b: 0 });
    }

    const snap = SnapshotSerializer.snapshot(game.getWorld());
    const snapHash = hashWorldSnapshot(snap);

    // Advance further
    for (let tick = 90; tick < 180; tick++) {
      game.step({ t: tick, b: 0 });
    }
    const laterHash = hashWorldSnapshot(SnapshotSerializer.snapshot(game.getWorld()));
    expect(laterHash).not.toBe(snapHash);

    // Restore and compare
    game.restore(snap);
    const restoredHash = hashWorldSnapshot(SnapshotSerializer.snapshot(game.getWorld()));
    expect(restoredHash).toBe(snapHash);

    game.destroy();
  });

  it('transitions to wave_clear and advances to level 2 when all asteroids are cleared', async () => {
    const game = new AsteroidsGame({ headless: true, manualLoop: true, seed: 7 });
    await game.init();
    game.start();

    const world = game.getWorld();
    const rocks = world.query('AsteroidsAsteroid');
    expect(rocks.length).toBeGreaterThan(0);

    for (const rock of rocks) {
      world.getCommandBuffer().removeEntity(rock);
    }
    world.flush();

    game.step({ t: 0, b: 0 });
    expect(game.getGameState().phase).toBe('wave_clear');

    // Wait out waveClearDelay (1.6s = ~96 ticks + margin)
    for (let t = 1; t < 120; t++) {
      game.step({ t, b: 0 });
    }
    const after = game.getGameState();
    expect(after.phase).toBe('playing');
    expect(after.level).toBe(2);
    expect(after.asteroidsRemaining).toBe(5);
    game.destroy();
  });

  it('survives restart() cleanly and preserves TouchInputState resource', async () => {
    const game = new AsteroidsGame({ headless: true, manualLoop: true, seed: 7 });
    await game.init();
    game.start();

    for (let t = 0; t < 30; t++) {
      game.step({ t, b: 0 });
    }
    expect(game.getGameState().tick).toBe(30);

    await game.restart(99);
    expect(game.getGameState().tick).toBe(0);
    expect(game.getSeed()).toBe(99);
    expect(game.getWorld().getResource<TouchInputState>('TouchInputState')).toBeDefined();
    game.destroy();
  });

  it('syncs worldX, worldY, and worldRotation via HierarchySystem so rendering and collisions track live movement', async () => {
    const game = new AsteroidsGame({ headless: true, manualLoop: true, seed: 7 });
    await game.init();
    game.start();

    const world = game.getWorld();
    const player = world.query('AsteroidsPlayer')[0];
    const asteroid = world.query('AsteroidsAsteroid')[0];
    const pBefore = { ...world.getComponent(player, 'Transform')! };
    const aBefore = { ...world.getComponent(asteroid, 'Transform')! };

    game.getTouchInput().setButton('right', true);
    game.getTouchInput().setButton('thrust', true);
    game.getTouchInput().setButton('fire', true);
    for (let t = 0; t < 45; t++) {
      game.step({ t, b: 0 });
    }

    const pAfter = world.getComponent(player, 'Transform')!;
    const aAfter = world.getComponent(asteroid, 'Transform')!;
    expect(pAfter.worldX).not.toBe(pBefore.worldX);
    expect(pAfter.worldY).not.toBe(pBefore.worldY);
    expect(pAfter.worldRotation).not.toBe(pBefore.worldRotation);
    expect(pAfter.worldX).toBeCloseTo(pAfter.x, 6);
    expect(pAfter.worldY).toBeCloseTo(pAfter.y, 6);
    expect(aAfter.worldX).not.toBe(aBefore.worldX);
    expect(aAfter.worldY).not.toBe(aBefore.worldY);
    game.destroy();
  });
});
