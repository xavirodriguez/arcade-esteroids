import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clamp,
  wrapCoord,
  circlesOverlap,
  circleIntersectsRect,
  computePaddleBounce,
  asteroidSplitCount,
  asteroidPoints,
  computeBrickScore,
  formatScore,
} from './rules';

test('clamp restricts numbers to inclusive bounds', () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-3, 0, 10), 0);
  assert.equal(clamp(14, 0, 10), 10);
});

test('wrapCoord wraps entities seamlessly across playfield margins', () => {
  assert.equal(wrapCoord(-25, 800, 20), 815);
  assert.equal(wrapCoord(830, 800, 20), -10);
  assert.equal(wrapCoord(400, 800, 20), 400);
});

test('circlesOverlap accurately detects collisions and misses', () => {
  assert.equal(circlesOverlap(0, 0, 10, 18, 0, 10), true);
  assert.equal(circlesOverlap(0, 0, 10, 25, 0, 10), false);
  assert.equal(circlesOverlap(10, 10, 5, 10, 10, 5), true);
});

test('circleIntersectsRect returns collision normal and penetration depth', () => {
  const hit = circleIntersectsRect(50, 95, 10, 20, 100, 80, 20);
  assert.equal(hit.hit, true);
  assert.equal(hit.ny, -1);
  assert.equal(hit.overlap, 5);

  const miss = circleIntersectsRect(50, 70, 10, 20, 100, 80, 20);
  assert.equal(miss.hit, false);
});

test('computePaddleBounce preserves speed magnitude and tilts angle', () => {
  const center = computePaddleBounce(400, 0, 'right');
  assert.ok(Math.abs(center.vx - 400) < 0.01);
  assert.ok(Math.abs(center.vy) < 0.01);

  const angled = computePaddleBounce(400, 0.75, 'up');
  const mag = Math.hypot(angled.vx, angled.vy);
  assert.ok(Math.abs(mag - 400) < 0.01);
  assert.ok(angled.vx > 0 && angled.vy < 0);
});

test('asteroid rules split large and medium rocks and scale points', () => {
  assert.equal(asteroidSplitCount(3), 2);
  assert.equal(asteroidSplitCount(2), 2);
  assert.equal(asteroidSplitCount(1), 0);
  assert.equal(asteroidPoints(3), 50);
  assert.equal(asteroidPoints(1), 200);
});

test('computeBrickScore scales with row height and combo multiplier', () => {
  assert.equal(computeBrickScore(4, 5, 0), 25);
  assert.equal(computeBrickScore(0, 5, 0), 125);
  assert.equal(computeBrickScore(0, 5, 9), 500);
  assert.equal(formatScore(120), '00120');
});
