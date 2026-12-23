import test from 'node:test';
import assert from 'node:assert/strict';
import { getAsteroidsLevelSpec } from '../asteroidsLevels';
import { VISUAL_THEME_ORDER, VISUAL_THEME_PACKS } from '../sharedVisuals';
import {
  AsteroidsFxBuffers,
  MAX_DECALS,
  buildThemeAtmosphere,
  computeAsteroidCraterSeeds,
  computeBossTelegraph,
  computeDynamicCamera,
  computeGhostHp,
  computeShipVisualState,
  computeTransitionSweep,
  variantDecalKind,
} from './asteroidsFx';

test('computeAsteroidCraterSeeds is deterministic and scales with tier', () => {
  const large = computeAsteroidCraterSeeds(42, 3);
  const largeAgain = computeAsteroidCraterSeeds(42, 3);
  const small = computeAsteroidCraterSeeds(42, 1);
  assert.deepEqual(large, largeAgain);
  assert.ok(large.length > small.length);
  for (const c of large) {
    assert.ok(c.r > 0 && c.r < 0.5);
  }
});

test('buildThemeAtmosphere produces distinct atmosphere configs for all 5 themes', () => {
  const level = getAsteroidsLevelSpec(1);
  const motes = new Set<string>();
  for (const id of VISUAL_THEME_ORDER) {
    const atm = buildThemeAtmosphere(VISUAL_THEME_PACKS[id], level);
    assert.ok(atm.moteCount > 0);
    assert.ok(atm.sunRadius > 0);
    motes.add(atm.moteKind);
  }
  assert.equal(motes.size, 5);
});

test('ship visual state, dynamic camera, telegraph, ghost HP, and sweep math stay bounded', () => {
  const idle = computeShipVisualState({ thrusting: false, dashTimer: 0, speedRatio: 0, turnDir: 0, recoil: 0 });
  const dash = computeShipVisualState({ thrusting: true, dashTimer: 0.2, speedRatio: 1, turnDir: 1, recoil: 0.5 });
  assert.equal(idle.scaleX, 1);
  assert.ok(dash.scaleX > idle.scaleX);
  assert.ok(dash.bankTilt > 0);
  assert.ok(dash.recoilPx > 0);

  const cam = computeDynamicCamera({ offsetX: 0, offsetY: 0, zoom: 1, lookX: 0, lookY: 0 }, 300, -180, 0.8, true, false, 0.1);
  assert.ok(cam.zoom < 1 && cam.zoom >= 0.94);
  assert.ok(cam.lookX > 0 && cam.lookY < 0);

  assert.equal(computeBossTelegraph(1.5, 0.65), 0);
  assert.ok(computeBossTelegraph(0.1, 0.65) > 0.8);
  assert.equal(computeGhostHp(10, 14, 18, 0.1), 14);
  assert.ok(computeGhostHp(18, 10, 18, 0.1) < 18 && computeGhostHp(18, 10, 18, 0.1) >= 10);

  const sweepStart = computeTransitionSweep(0.72, 0.72);
  const sweepEnd = computeTransitionSweep(0, 0.72);
  assert.ok(sweepStart.alpha > 0.9);
  assert.equal(sweepEnd.alpha, 0);
});

test('AsteroidsFxBuffers wraps ring buffers cleanly and decays entries', () => {
  const fx = new AsteroidsFxBuffers();
  for (let i = 0; i < MAX_DECALS + 8; i++) {
    fx.pushDecal(i, i, 20, '#F59E0B', variantDecalKind('crystal', false), i);
  }
  assert.equal(fx.decals.length, MAX_DECALS);
  assert.equal(fx.decals.filter((d) => d.active).length, MAX_DECALS);

  fx.pushTrailPoint(10, 10, 0, '#38BDF8', 5, 0.2);
  fx.pushDashGhost(12, 12, 0.5, '#38BDF8');
  fx.pushBulletTrail(20, 20, '#FDE047', 'player');
  fx.muzzleFlash = 1;
  fx.shipRecoil = 1;
  fx.update(0.5);
  assert.equal(fx.muzzleFlash, 0);
  assert.equal(fx.shipRecoil, 0);
  assert.equal(fx.shipTrail.filter((t) => t.active).length, 0);
  assert.equal(fx.dashGhosts.filter((g) => g.active).length, 0);
  assert.equal(variantDecalKind('rock', true), 'ink');
});
