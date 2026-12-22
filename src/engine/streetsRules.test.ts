import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LANE_MIN_Z,
  LANE_MAX_Z,
  clampLaneZ,
  checkBeatEmUpHit,
  getComboAttackSpec,
  nextComboStep,
  computeCameraTarget,
  computeSpecialHpCost,
  sortEntitiesByDepth,
} from './streetsRules';
import {
  STREET_STAGES,
  clampStageIndex,
  getStreetStage,
  getTotalStreetStages,
} from './streetsStages';
import { createStreetsGame } from './games/streets';

test('clampLaneZ keeps fighters inside the playable street lane', () => {
  assert.equal(clampLaneZ(100), LANE_MIN_Z);
  assert.equal(clampLaneZ(999), LANE_MAX_Z);
  assert.equal(clampLaneZ(380), 380);
});

test('checkBeatEmUpHit validates 2.5D facing, depth lane, and jump height', () => {
  const target = { x: 245, z: 360, y: 0, radiusX: 20, heightY: 74 };

  // Clean hit facing right
  assert.equal(
    checkBeatEmUpHit({ x: 200, z: 350, y: 0, reachX: 54, depthZ: 28, heightY: 60, facing: 1 }, target),
    true,
  );
  // Miss when facing left
  assert.equal(
    checkBeatEmUpHit({ x: 200, z: 350, y: 0, reachX: 54, depthZ: 28, heightY: 60, facing: -1 }, target),
    false,
  );
  // Miss when too far in Z depth lane
  assert.equal(
    checkBeatEmUpHit({ x: 200, z: 420, y: 0, reachX: 54, depthZ: 28, heightY: 60, facing: 1 }, target),
    false,
  );
  // Symmetric special hits behind the player
  assert.equal(
    checkBeatEmUpHit({ x: 290, z: 360, y: 0, reachX: 88, depthZ: 56, heightY: 70, facing: 1 }, target, true),
    true,
  );
});

test('combo progression and weapon bonus scale correctly', () => {
  assert.equal(nextComboStep(0, false), 1);
  assert.equal(nextComboStep(1, true), 2);
  assert.equal(nextComboStep(2, true), 3);
  assert.equal(nextComboStep(3, true), 1);
  assert.equal(nextComboStep(2, false), 1);

  const bare = getComboAttackSpec('uppercut', 1, false);
  const pipe = getComboAttackSpec('uppercut', 1, true);
  assert.ok(pipe.damage > bare.damage);
  assert.ok(pipe.reachX > bare.reachX);
});

test('camera locks within zone bounds and special cost respects low HP floor', () => {
  const locked = computeCameraTarget(900, 400, 400, 400);
  assert.equal(locked, 400);
  const scrolled = computeCameraTarget(900, 200, 0, 1480);
  assert.ok(scrolled > 200);

  assert.equal(computeSpecialHpCost(100), 8);
  assert.equal(computeSpecialHpCost(12), 0);
});

test('sortEntitiesByDepth orders back-to-front by Z lane', () => {
  const sorted = sortEntitiesByDepth([
    { id: 1, z: 440 },
    { id: 2, z: 310 },
    { id: 3, z: 380 },
  ]);
  assert.deepEqual(
    sorted.map((s) => s.id),
    [2, 3, 1],
  );
});

test('all 10 Furia Urbana stages are complete, unique, and valid within street bounds', () => {
  assert.equal(getTotalStreetStages(), 10);
  assert.equal(STREET_STAGES.length, 10);

  const names = new Set<string>();
  const bosses = new Set<string>();
  const backdrops = new Set<string>();

  for (let i = 0; i < STREET_STAGES.length; i++) {
    const stage = getStreetStage(i);
    assert.equal(stage.id, i + 1);
    assert.ok(stage.name.length > 0);
    assert.ok(stage.bossName.length > 0);
    assert.equal(stage.zones.length, 3, `Stage ${stage.id} must have 3 combat zones`);
    assert.ok(stage.zones[2].enemies.some((e) => e.archetype === 'boss'), `Stage ${stage.id} zone 3 must include a boss`);
    assert.ok(stage.props.length >= 4, `Stage ${stage.id} should include breakable props`);

    for (const p of stage.props) {
      assert.ok(p.z >= LANE_MIN_Z && p.z <= LANE_MAX_Z, `Stage ${stage.id} prop Z out of lane bounds`);
    }
    for (const z of stage.zones) {
      for (const e of z.enemies) {
        assert.ok(e.z >= LANE_MIN_Z && e.z <= LANE_MAX_Z, `Stage ${stage.id} enemy Z out of lane bounds`);
      }
    }

    names.add(stage.name);
    bosses.add(stage.bossName);
    backdrops.add(stage.backdrop);
  }

  assert.equal(names.size, 10);
  assert.equal(bosses.size, 10);
  assert.equal(backdrops.size, 10);
  assert.ok(STREET_STAGES[9].bossHp > STREET_STAGES[0].bossHp, 'Final boss should be stronger than Stage 1 boss');
  assert.equal(clampStageIndex(-5), 0);
  assert.equal(clampStageIndex(99), 9);
});

test('streets controller switches across all 10 stages and keeps stage state in snapshots', () => {
  const game = createStreetsGame(1992);
  game.start();

  for (let s = 1; s <= 10; s++) {
    game.setConfig({ startStage: s, forceStage: 1 });
    const hud = game.getHudSnapshot(false);
    assert.equal(hud.stageIndex, s);
    assert.equal(hud.totalStages, 10);
    assert.equal(hud.stageName, STREET_STAGES[s - 1].name);
  }

  game.setConfig({ startStage: 7, forceStage: 1 });
  const snap = game.captureSnapshot('Stage 7 test');
  game.setConfig({ startStage: 2, forceStage: 1 });
  assert.equal(game.getHudSnapshot(false).stageIndex, 2);

  game.restoreSnapshot(snap);
  assert.equal(game.getHudSnapshot(false).stageIndex, 7);
  game.dispose();
});
