import {
  SnapshotSerializer,
  hashWorldSnapshot,
  type TouchInputState,
} from '@tiny-aster/core';
import { AsteroidsGame, asteroidsGameDescriptor } from '../index';
import rawConfig from '../config/asteroids.json';
import { AsteroidsConfigSchema } from '../types/config';
import {
  computeCurrentForce,
  computeGravityForce,
  computeLeadAngle,
  computeMagnetForce,
  computeScenarioStars,
  isPointShelteredFromSolar,
  reflectVelocity,
} from '../scenarioMath';
import { spawnBullet } from '../EntityFactory';

async function runDeterministicSession(
  seed: number,
  ticks: number,
  initialScenario = 1,
): Promise<{ hash: string; score: number; tick: number; asteroidsDestroyed: number }> {
  const game = new AsteroidsGame({
    headless: true,
    manualLoop: true,
    seed,
    initialScenario,
    playMode: 'campaign',
  });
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

describe('scenarioMath (pure deterministic helpers)', () => {
  it('computes softened gravity, magnet polarity, and ring currents accurately', () => {
    const g = computeGravityForce(100, 0, 200, 240);
    expect(g.x).toBeGreaterThan(0);
    expect(g.y).toBe(0);
    expect(computeGravityForce(250, 0, 200, 240)).toEqual({ x: 0, y: 0 });

    const attract = computeMagnetForce(80, 0, 160, 200, 1);
    const repel = computeMagnetForce(80, 0, 160, 200, -1);
    expect(attract.x).toBeGreaterThan(0);
    expect(repel.x).toBeLessThan(0);
    expect(repel.x).toBeCloseTo(-attract.x, 6);

    const cur = computeCurrentForce(50, 150, 1, 0, 180);
    expect(cur.x).toBeGreaterThan(0);
    expect(cur.y).toBe(0);
  });

  it('reflects velocities elastically and leads moving targets', () => {
    const reflected = reflectVelocity(10, -5, 1, 0);
    expect(reflected.x).toBeCloseTo(-10, 6);
    expect(reflected.y).toBeCloseTo(-5, 6);

    const direct = computeLeadAngle(0, 0, 200, 0, 0, 0, 300);
    const led = computeLeadAngle(0, 0, 200, 0, 0, 120, 300);
    expect(direct).toBeCloseTo(0, 6);
    expect(led).toBeGreaterThan(0);
  });

  it('checks solar storm shelter and computes 1..3 star ratings', () => {
    const structures = [
      {
        x: 400,
        y: 270,
        comp: {
          type: 'AsteroidsStructure' as const,
          kind: 'wall' as const,
          radius: 30,
          hp: 10,
          maxHp: 10,
          destructible: false,
          shapeSeed: 1,
          dynamicSlot: 0,
        },
      },
    ];
    expect(isPointShelteredFromSolar(400, 270, 400, 92, structures)).toBe(true);
    expect(isPointShelteredFromSolar(400, 80, 400, 92, structures)).toBe(false);
    expect(isPointShelteredFromSolar(100, 80, 400, 92, structures)).toBe(true);

    expect(computeScenarioStars(0, 5)).toBe(3);
    expect(computeScenarioStars(1, 2)).toBe(2);
    expect(computeScenarioStars(2, 6)).toBe(1);
  });
});

describe('AsteroidsGame (20-scenario combinatorial Tiny Aster ECS)', () => {
  it('exposes a self-contained portable descriptor ready for single-line ArcadeGames registration', () => {
    expect(asteroidsGameDescriptor.id).toBe('asteroids');
    expect(asteroidsGameDescriptor.arena).toEqual({ width: 800, height: 540 });
    expect(asteroidsGameDescriptor.scenarios).toHaveLength(20);
    expect(() => asteroidsGameDescriptor.configSchema.parse(rawConfig)).not.toThrow();

    const instance = asteroidsGameDescriptor.createGame({ headless: true, manualLoop: true, seed: 11 });
    expect(instance).toBeInstanceOf(AsteroidsGame);
    instance.destroy();
  });

  it('validates asteroids.json with zod schema and defines 20 scenarios across 4 families', () => {
    const parsed = AsteroidsConfigSchema.parse(rawConfig);
    expect(parsed.waves.maxLevels).toBe(20);
    expect(parsed.waves.levels).toHaveLength(20);

    const families = new Set(parsed.waves.levels.map((l) => l.family));
    expect(families.has('space')).toBe(true);
    expect(families.has('enemies')).toBe(true);
    expect(families.has('structures')).toBe(true);
    expect(families.has('physics')).toBe(true);
  });

  it('produces identical snapshot hash over 600 ticks across multiple scenario families', async () => {
    for (const scenario of [1, 5, 14, 16, 19]) {
      const a = await runDeterministicSession(7, 600, scenario);
      const b = await runDeterministicSession(7, 600, scenario);
      expect(a.tick).toBe(600);
      expect(a.hash).toBe(b.hash);
      expect(a.score).toBe(b.score);
    }
  });

  it('diverges cleanly when initialized with different seeds', async () => {
    const a = await runDeterministicSession(7, 120, 5);
    const b = await runDeterministicSession(42, 120, 5);
    expect(a.hash).not.toBe(b.hash);
  });

  it('supports snapshot capture and restore without hash drift', async () => {
    const game = new AsteroidsGame({ headless: true, manualLoop: true, seed: 1337, initialScenario: 5 });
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

    for (let tick = 90; tick < 180; tick++) {
      game.step({ t: tick, b: 0 });
    }
    expect(hashWorldSnapshot(SnapshotSerializer.snapshot(game.getWorld()))).not.toBe(snapHash);

    game.restore(snap);
    expect(hashWorldSnapshot(SnapshotSerializer.snapshot(game.getWorld()))).toBe(snapHash);
    game.destroy();
  });

  it('advances from scenario 1 to 2 in campaign mode and pauses on wave_clear in free mode', async () => {
    const game = new AsteroidsGame({
      headless: true,
      manualLoop: true,
      seed: 7,
      initialScenario: 1,
      playMode: 'campaign',
    });
    await game.init();
    game.start();

    const world = game.getWorld();
    for (const rock of world.query('AsteroidsAsteroid')) {
      world.getCommandBuffer().removeEntity(rock);
    }
    world.flush();

    game.step({ t: 0, b: 0 });
    expect(game.getGameState().phase).toBe('wave_clear');

    for (let t = 1; t < 150; t++) {
      game.step({ t, b: 0 });
    }
    expect(game.getGameState().phase).toBe('playing');
    expect(game.getGameState().level).toBe(2);
    game.destroy();

    const freeGame = new AsteroidsGame({
      headless: true,
      manualLoop: true,
      seed: 7,
      initialScenario: 1,
      playMode: 'free',
    });
    await freeGame.init();
    freeGame.start();
    const fw = freeGame.getWorld();
    for (const rock of fw.query('AsteroidsAsteroid')) {
      fw.getCommandBuffer().removeEntity(rock);
    }
    fw.flush();
    freeGame.step({ t: 0, b: 0 });
    for (let t = 1; t < 150; t++) {
      freeGame.step({ t, b: 0 });
    }
    expect(freeGame.getGameState().phase).toBe('wave_clear');
    expect(freeGame.getGameState().level).toBe(1);
    freeGame.destroy();
  });

  it('triggers chain explosions when a mine is shot in scenario 14', async () => {
    const game = new AsteroidsGame({
      headless: true,
      manualLoop: true,
      seed: 7,
      initialScenario: 14,
      playMode: 'free',
    });
    await game.init();
    game.start();

    const world = game.getWorld();
    const mines = world.query('AsteroidsInteractable', 'Transform');
    expect(mines.length).toBeGreaterThanOrEqual(2);
    const mineT = world.getComponent(mines[0], 'Transform')!;

    let chainFired = false;
    world.getEventBus()?.on('asteroids:chain_explosion', () => {
      chainFired = true;
    });

    spawnBullet(world, game.gameConfig, 'player', mineT.x, mineT.y, 0, 0, 0, 1);
    world.flush();
    for (let t = 0; t < 5; t++) {
      game.step({ t, b: 0 });
    }
    expect(chainFired).toBe(true);
    game.destroy();
  });

  it('drops core shield only after all generators are destroyed in sabotage fortress', async () => {
    const fortress = rawConfig.waves.levels.find((l) =>
      l.interactables?.some((i) => i.kind === 'core'),
    );
    expect(fortress).toBeDefined();

    const game = new AsteroidsGame({
      headless: true,
      manualLoop: true,
      seed: 7,
      initialScenario: fortress!.level,
      playMode: 'free',
    });
    await game.init();
    game.start();

    const world = game.getWorld();
    const findCore = () =>
      world
        .query('AsteroidsInteractable')
        .map((e) => world.getComponent(e, 'AsteroidsInteractable'))
        .find((c) => c?.kind === 'core');

    game.step({ t: 0, b: 0 });
    expect(findCore()?.shielded).toBe(true);

    for (const e of world.query('AsteroidsInteractable')) {
      if (world.getComponent(e, 'AsteroidsInteractable')?.kind === 'generator') {
        world.getCommandBuffer().removeEntity(e);
      }
    }
    world.flush();
    game.step({ t: 1, b: 0 });
    expect(findCore()?.shielded).toBe(false);
    game.destroy();
  });

  it('clears Leviathan boss scenario once all 4 organ parts are destroyed', async () => {
    const game = new AsteroidsGame({
      headless: true,
      manualLoop: true,
      seed: 7,
      initialScenario: 10,
      playMode: 'free',
    });
    await game.init();
    game.start();

    const world = game.getWorld();
    const parts = world
      .query('AsteroidsEnemy')
      .filter((e) => world.getComponent(e, 'AsteroidsEnemy')?.kind === 'leviathan_part');
    expect(parts).toHaveLength(4);

    for (const part of parts) {
      world.getCommandBuffer().removeEntity(part);
    }
    world.flush();
    game.step({ t: 0, b: 0 });
    expect(game.getGameState().phase).toBe('wave_clear');
    expect(game.getGameState().lastStars).toBeGreaterThanOrEqual(1);
    game.destroy();
  });

  it('prevents portal teleport loops via anti-loop cooldown in scenario 19', async () => {
    const game = new AsteroidsGame({
      headless: true,
      manualLoop: true,
      seed: 7,
      initialScenario: 19,
      playMode: 'free',
    });
    await game.init();
    game.start();

    const world = game.getWorld();
    const player = world.query('AsteroidsPlayer', 'Transform')[0];
    const portal = world.query('AsteroidsPortal', 'Transform')[0];
    const pt = world.getMutableComponent(player, 'Transform')!;
    const pNodeT = world.getComponent(portal, 'Transform')!;
    pt.x = pNodeT.x;
    pt.y = pNodeT.y;
    pt.dirty = true;

    let warps = 0;
    world.getEventBus()?.on('asteroids:portal_warp', () => {
      warps++;
    });

    for (let t = 0; t < 10; t++) {
      game.step({ t, b: 0 });
    }
    expect(warps).toBe(1);
    game.destroy();
  });

  it('survives restart() and syncs HierarchySystem world coordinates', async () => {
    const game = new AsteroidsGame({ headless: true, manualLoop: true, seed: 7, initialScenario: 5 });
    await game.init();
    game.start();

    const world = game.getWorld();
    const player = world.query('AsteroidsPlayer')[0];
    const pBefore = { ...world.getComponent(player, 'Transform')! };

    game.getTouchInput().setButton('right', true);
    game.getTouchInput().setButton('thrust', true);
    for (let t = 0; t < 45; t++) {
      game.step({ t, b: 0 });
    }

    const pAfter = world.getComponent(player, 'Transform')!;
    expect(pAfter.worldX).not.toBe(pBefore.worldX);
    expect(pAfter.worldY).not.toBe(pBefore.worldY);
    expect(pAfter.worldRotation).not.toBe(pBefore.worldRotation);

    await game.restart(99);
    expect(game.getGameState().tick).toBe(0);
    expect(game.getSeed()).toBe(99);
    expect(game.getWorld().getResource<TouchInputState>('TouchInputState')).toBeDefined();
    game.destroy();
  });
});
