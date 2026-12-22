import test from 'node:test';
import assert from 'node:assert/strict';
import { VfxEngine, VFX_PROFILES } from './vfxEngine';
import { GAME_ORDER } from './types';

test('every game in GAME_ORDER has a VFX theme profile', () => {
  for (const id of GAME_ORDER) {
    const profile = VFX_PROFILES[id];
    assert.ok(profile, `Missing VFX profile for ${id}`);
    assert.ok(profile.accent.startsWith('#'));
    assert.ok(profile.glowStrength >= 0 && profile.glowStrength <= 1);
  }
});

test('VfxEngine uses bounded ring buffers and decays cleanly', () => {
  const vfx = new VfxEngine(42);
  vfx.burst(100, 100, '#FACC15', 500, { maxAge: 0.25 });
  assert.ok(vfx.getActiveCount() <= 320);

  vfx.ring(100, 100, '#38BDF8', 48, 0.2);
  vfx.floatText(100, 80, '+100', '#FDE047', 1, 0.2);
  vfx.trail(90, 100, '#38BDF8', 10, 0.15);
  vfx.addTrauma(0.8);
  vfx.triggerHitstop(0.06);

  assert.ok(vfx.getActiveCount() > 0);
  vfx.update(0.03);
  assert.ok(vfx.getShakeOffset().trauma > 0);
  assert.ok(vfx.getHitstop() > 0);

  for (let i = 0; i < 15; i++) vfx.update(0.05);
  assert.equal(vfx.getActiveCount(), 0);
  assert.equal(vfx.getShakeOffset().trauma, 0);
  assert.equal(vfx.getHitstop(), 0);
});
