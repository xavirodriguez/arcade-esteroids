import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BREAKOUT_BIOMES,
  BreakoutFxBuffers,
  MAX_SHARDS,
  computeBallComboColor,
  computeDangerLineIntensity,
  computeWaveRevealScale,
  getBreakoutBiome,
  pickBrickMaterial,
} from './breakoutFx';

test('biomes cycle cleanly across waves and assign distinct brick materials', () => {
  assert.ok(BREAKOUT_BIOMES.length >= 4);
  assert.notEqual(getBreakoutBiome(1).id, getBreakoutBiome(2).id);
  assert.equal(getBreakoutBiome(5).id, getBreakoutBiome(1).id);
  assert.equal(pickBrickMaterial(0, 2), 'steel');
  assert.equal(pickBrickMaterial(0, 1), 'energy');
  assert.equal(pickBrickMaterial(1, 1), 'glass');
  assert.equal(pickBrickMaterial(2, 1), 'ceramic');
});

test('combo colors, danger line, and wave reveal cascade stay bounded', () => {
  assert.equal(computeBallComboColor(1), '#38BDF8');
  assert.equal(computeBallComboColor(4), '#FDE047');
  assert.equal(computeBallComboColor(6), '#F59E0B');
  assert.equal(computeBallComboColor(9), '#F43F5E');

  assert.equal(computeDangerLineIntensity(100, 540), 0);
  assert.ok(computeDangerLineIntensity(500, 540) > 0.5);
  assert.equal(computeDangerLineIntensity(580, 540), 1);

  const early = computeWaveRevealScale(0.84, 5, 8);
  const done = computeWaveRevealScale(0, 5, 8);
  assert.equal(early.alpha, 0);
  assert.equal(done.scale, 1);
  assert.equal(done.alpha, 1);
});

test('BreakoutFxBuffers wraps shards ring buffer and decays state cleanly', () => {
  const fx = new BreakoutFxBuffers();
  for (let i = 0; i < 20; i++) {
    fx.spawnBrickShards(100, 100, 60, 20, '#F59E0B', i);
  }
  assert.equal(fx.shards.length, MAX_SHARDS);
  assert.equal(fx.shards.filter((s) => s.active).length, MAX_SHARDS);

  fx.pushRipple(120, 120, '#38BDF8');
  fx.pushDecal(120, 120, '#F43F5E');
  fx.pushBounceRing(120, 120, 0.5, '#FFF');
  fx.paddleSquash = 1;
  fx.squashBall(7, 1.2);
  fx.update(1.5);
  assert.equal(fx.paddleSquash, 0);
  assert.equal(fx.shards.filter((s) => s.active).length, 0);
  assert.equal(fx.ripples.filter((r) => r.active).length, 0);
  assert.equal(fx.bounceRings.filter((b) => b.active).length, 0);
  assert.equal(fx.ballSquash.size, 0);
});
