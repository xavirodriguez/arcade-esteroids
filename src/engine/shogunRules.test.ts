import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SHOGUN_BIOMES,
  SHOGUN_SEG_LENGTH,
  SHOGUN_TOTAL_SEGMENTS,
  buildShogunTrack,
  checkRoadObstacleCollision,
  computeCentrifugalPush,
  computeHorseAccel,
  formatShogunTimer,
  getBiomeForSegment,
  projectSegmentPoint,
} from './shogunRules';

test('projectSegmentPoint shrinks scale monotonically with distance', () => {
  const near = projectSegmentPoint(0, 0, 400, 0, 1000, 0);
  const far = projectSegmentPoint(0, 0, 4000, 0, 1000, 0);
  assert.ok(near.scale > far.scale);
  assert.ok(near.sw > far.sw);
});

test('computeCentrifugalPush pulls rider outward opposite road curve', () => {
  const rightCurvePush = computeCentrifugalPush(1, 2.5, 0.1);
  const leftCurvePush = computeCentrifugalPush(1, -2.5, 0.1);
  assert.ok(rightCurvePush < 0);
  assert.ok(leftCurvePush > 0);
  assert.equal(computeCentrifugalPush(0, 3, 0.1), 0);
});

test('computeHorseAccel accelerates, boosts past cap, brakes, and slows off-road', () => {
  const accel = computeHorseAccel(1000, 8000, true, false, false, false, 0.5);
  assert.ok(accel > 1000);

  const boosted = computeHorseAccel(8000, 8000, true, false, true, false, 0.5);
  assert.ok(boosted > 8000);

  const braked = computeHorseAccel(5000, 8000, false, true, false, false, 0.3);
  assert.ok(braked < 5000);

  const offRoad = computeHorseAccel(7500, 8000, true, false, false, true, 1.0);
  assert.ok(offRoad < 7500);
});

test('checkRoadObstacleCollision detects lane overlap within depth threshold', () => {
  assert.equal(checkRoadObstacleCollision(0, 1000, 0.08, 1100, 0.16, 0.2), true);
  assert.equal(checkRoadObstacleCollision(-0.6, 1000, 0.4, 1050, 0.16, 0.2), false);
  assert.equal(checkRoadObstacleCollision(0, 1000, 0, 1800, 0.16, 0.2), false);
});

test('formatShogunTimer formats classic arcade MM:SS:CC readout', () => {
  assert.equal(formatShogunTimer(102.17), '01:42:17');
  assert.equal(formatShogunTimer(-5), '00:00:00');
});

test('buildShogunTrack generates all 4 medieval biomes with torii checkpoints and finish', () => {
  const track = buildShogunTrack();
  assert.equal(track.length, SHOGUN_TOTAL_SEGMENTS);
  assert.equal(SHOGUN_BIOMES.length, 4);
  assert.equal(getBiomeForSegment(0).id, 'forest');
  assert.equal(getBiomeForSegment(260).id, 'river');
  assert.equal(getBiomeForSegment(520).id, 'cliff');
  assert.equal(getBiomeForSegment(800).id, 'mountain');
  assert.ok(track.some((s) => s.checkpoint));
  assert.ok(track.some((s) => s.finish));
  assert.equal(track[10].z, 10 * SHOGUN_SEG_LENGTH);
});
