import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FLAPPY_LEVELS,
  getFlappyLevelSpec,
  getUnlockedSkillsForLevel,
  isSkillUnlocked,
  computeComboMultiplier,
  evaluatePipePassTrick,
  computeLevelStars,
  createEmptyProgression,
  recordLevelCompletion,
} from './flappyRules';

test('defines exactly 10 unique escalating Flappy Bird levels', () => {
  assert.equal(FLAPPY_LEVELS.length, 10);
  const ids = FLAPPY_LEVELS.map((l) => l.id);
  assert.deepEqual(ids, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.ok(FLAPPY_LEVELS[9].pipeSpeed > FLAPPY_LEVELS[0].pipeSpeed);
  assert.ok(FLAPPY_LEVELS[9].pipeGap < FLAPPY_LEVELS[0].pipeGap);
  assert.ok(FLAPPY_LEVELS[9].targetPipes > FLAPPY_LEVELS[0].targetPipes);
});

test('clamps level lookup safely to 1..10', () => {
  assert.equal(getFlappyLevelSpec(0).id, 1);
  assert.equal(getFlappyLevelSpec(-5).id, 1);
  assert.equal(getFlappyLevelSpec(5).id, 5);
  assert.equal(getFlappyLevelSpec(99).id, 10);
});

test('unlocks skills progressively across levels', () => {
  assert.equal(isSkillUnlocked(1, 'double_flap'), true);
  assert.equal(isSkillUnlocked(1, 'dash'), false);
  assert.equal(isSkillUnlocked(2, 'dash'), true);
  assert.equal(isSkillUnlocked(4, 'shield'), true);
  assert.equal(isSkillUnlocked(5, 'slowmo'), true);
  assert.equal(getUnlockedSkillsForLevel(10).size, 10);
});

test('evaluates pipe pass tricks accurately', () => {
  // Gap from 100 to 260 (height 160, center 180)
  assert.equal(evaluatePipePassTrick(180, 100, 160), 'perfect_center');
  assert.equal(evaluatePipePassTrick(112, 100, 160), 'near_miss');
  assert.equal(evaluatePipePassTrick(248, 100, 160), 'near_miss');
  assert.equal(evaluatePipePassTrick(140, 100, 160), null);
});

test('computes combo multiplier respecting super chain cap', () => {
  assert.equal(computeComboMultiplier(0, false), 1);
  assert.equal(computeComboMultiplier(2, false), 2);
  assert.equal(computeComboMultiplier(12, false), 4);
  assert.equal(computeComboMultiplier(12, true), 5);
});

test('records progression and preserves best stars per level', () => {
  const base = createEmptyProgression();
  const after1 = recordLevelCompletion(base, 1, computeLevelStars(6, 5, false), 850, 5, 6);
  assert.equal(after1.highestLevel, 2);
  assert.equal(after1.starsByLevel[1], 3);
  assert.equal(after1.bestScore, 850);

  const after1Replay = recordLevelCompletion(after1, 1, 1, 400, 2, 1);
  assert.equal(after1Replay.starsByLevel[1], 3);
  assert.equal(after1Replay.bestScore, 850);
  assert.equal(after1Replay.totalFeathers, 7);
});
