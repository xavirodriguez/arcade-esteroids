import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceWaypointIndex,
  bfsGridPath,
  computeCentipedeStepX,
  computeFlappyPipeGap,
  computeGrazeGain,
  computeRacingCircuitWaypoints,
  normalizeAngle,
  rectOverlap,
} from './catalogRules';

test('bfsGridPath finds shortest path around blocked tower cells and detects sealed maps', () => {
  const blocked = new Set(['2,0', '2,1', '2,2']);
  const path = bfsGridPath(6, 4, { c: 0, r: 1 }, { c: 5, r: 1 }, blocked);
  assert.ok(path && path.length > 0);
  assert.deepEqual(path[0], { c: 0, r: 1 });
  assert.deepEqual(path[path.length - 1], { c: 5, r: 1 });
  for (const step of path) {
    assert.ok(!blocked.has(`${step.c},${step.r}`));
  }

  const wall = new Set(['2,0', '2,1', '2,2', '2,3']);
  assert.equal(bfsGridPath(6, 4, { c: 0, r: 1 }, { c: 5, r: 1 }, wall), null);
});

test('computeGrazeGain triggers strictly between hitRadius and grazeRadius', () => {
  assert.equal(computeGrazeGain(100, 100, 102, 100, 6, 26), false); // hit
  assert.equal(computeGrazeGain(100, 100, 118, 100, 6, 26), true); // graze
  assert.equal(computeGrazeGain(100, 100, 140, 100, 6, 26), false); // too far
});

test('racing waypoints advance cyclically and normalize angles into [-PI, PI]', () => {
  const wps = computeRacingCircuitWaypoints();
  assert.ok(wps.length >= 8);
  assert.equal(advanceWaypointIndex(wps[0].x, wps[0].y, wps, 0, 20), 1);
  assert.equal(advanceWaypointIndex(wps[wps.length - 1].x, wps[wps.length - 1].y, wps, wps.length - 1, 20), 0);
  const a = normalizeAngle(Math.PI * 2.5);
  assert.ok(Math.abs(a - Math.PI * 0.5) < 1e-6);
});

test('flappy gap, centipede edge turning, and AABB overlap behave accurately', () => {
  assert.equal(computeFlappyPipeGap(160, 0), 160);
  assert.equal(computeFlappyPipeGap(160, 40), 112);

  const turned = computeCentipedeStepX(770, 1, 120, 0.2, 20, 780);
  assert.equal(turned.turned, true);
  assert.equal(turned.dir, -1);
  assert.equal(turned.x, 780);

  assert.equal(rectOverlap(10, 10, 20, 20, 25, 25, 10, 10), true);
  assert.equal(rectOverlap(10, 10, 20, 20, 40, 40, 10, 10), false);
});
