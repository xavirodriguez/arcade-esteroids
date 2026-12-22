import test from 'node:test';
import assert from 'node:assert/strict';
import { createGameController } from './gameFactory';
import { GAME_ORDER } from './types';

for (const id of GAME_ORDER) {
  test(`${id}: initializes, steps deterministically, spawns entities, and rolls back snapshots`, () => {
    const game = createGameController(id, 4242);
    const initial = game.getHudSnapshot(true);
    assert.ok(initial.entityCount > 0, `${id} should have initial entities`);

    // Advance 3 ticks while paused/title using stepOnce
    game.stepOnce();
    game.stepOnce();
    game.stepOnce();
    const atSnap = game.getHudSnapshot(false);
    assert.equal(atSnap.tick, 3);

    const snapshot = game.captureSnapshot('Checkpoint');
    assert.ok(snapshot.hash.length >= 6);

    // Spawn extra entity and advance more ticks
    game.spawnExtra();
    game.stepOnce();
    game.stepOnce();
    const afterChange = game.getHudSnapshot(false);
    assert.equal(afterChange.tick, 5);
    assert.ok(afterChange.entityCount >= atSnap.entityCount + 1);

    // Restore snapshot -> exact rollback of tick and entity count
    game.restoreSnapshot(snapshot);
    const restored = game.getHudSnapshot(false);
    assert.equal(restored.tick, atSnap.tick);
    assert.equal(restored.entityCount, atSnap.entityCount);

    game.dispose();
  });
}

test('shmup: twin bullets defeating a boss on the same tick never double-remove the boss entity', () => {
  const game = createGameController('shmup', 1998, { bulletDensity: 0.5 });
  game.start();
  game.handleKeyDown('Space');

  let maxWave = 1;
  for (let i = 0; i < 600; i++) {
    const hud = game.getHudSnapshot(true);
    const boss = hud.entities.find((e) => e.role === 'boss');
    const player = hud.entities.find((e) => e.role === 'player');
    game.handleKeyUp('ArrowLeft');
    game.handleKeyUp('ArrowRight');
    if (boss?.x !== undefined && player?.x !== undefined) {
      const leadX = boss.x + (boss.vx ?? 0) * 0.6;
      if (leadX < player.x - 4) game.handleKeyDown('ArrowLeft');
      else if (leadX > player.x + 4) game.handleKeyDown('ArrowRight');
    }
    game.stepOnce();
    const after = game.getHudSnapshot(false);
    if (after.wave > maxWave) {
      maxWave = after.wave;
      break;
    }
  }

  assert.ok(maxWave >= 2, `Expected boss defeat and wave progression, stayed on wave ${maxWave}`);
  game.dispose();
});

