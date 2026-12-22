import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SnapshotSerializer,
  hashWorldSnapshot,
} from '@tiny-aster/core';
import {
  JUICE_CATALOG,
  scaleJuicePreset,
  VISUAL_THEME_PACKS,
} from './sharedVisuals';
import {
  JUICE_EVENT_NAME,
  bindJuiceEventBus,
  buildThemePackFromGameProfile,
  deriveJuiceVisualSeed,
  getJuiceIntensity,
  mapSfxToJuiceEvent,
  setJuiceIntensity,
  type JuiceEventPayload,
} from './juiceChannel';
import { VfxEngine } from './vfxEngine';
import { createStudioWorld, createTransform } from './games/shared';
import { GAME_ORDER } from './types';
import { createGameController } from './gameFactory';

test('deriveJuiceVisualSeed is deterministic and sensitive to worldSeed, entityId, tick, and eventId', () => {
  const s1 = deriveJuiceVisualSeed(4201, 17, 120, 'explosion_large');
  const s2 = deriveJuiceVisualSeed(4201, 17, 120, 'explosion_large');
  const sDiffEntity = deriveJuiceVisualSeed(4201, 18, 120, 'explosion_large');
  const sDiffTick = deriveJuiceVisualSeed(4201, 17, 121, 'explosion_large');
  const sDiffEvent = deriveJuiceVisualSeed(4201, 17, 120, 'shield_pulse');
  const sDiffWorld = deriveJuiceVisualSeed(4202, 17, 120, 'explosion_large');

  assert.equal(s1, s2);
  assert.ok(s1 > 0);
  assert.notEqual(s1, sDiffEntity);
  assert.notEqual(s1, sDiffTick);
  assert.notEqual(s1, sDiffEvent);
  assert.notEqual(s1, sDiffWorld);
});

test('scaleJuicePreset scales monotonically across subtle < balanced < intense and suppresses flash when organic', () => {
  const preset = JUICE_CATALOG.explosion_large;
  const subtle = scaleJuicePreset(preset, 'subtle', false);
  const balanced = scaleJuicePreset(preset, 'balanced', false);
  const intense = scaleJuicePreset(preset, 'intense', false);
  const organicIntense = scaleJuicePreset(preset, 'intense', true);

  assert.ok(subtle.count < balanced.count && balanced.count < intense.count);
  assert.ok(subtle.trauma < balanced.trauma && balanced.trauma < intense.trauma);
  assert.ok(subtle.hitstop < balanced.hitstop && balanced.hitstop < intense.hitstop);
  assert.ok(subtle.flashAlpha < balanced.flashAlpha && balanced.flashAlpha < intense.flashAlpha);
  assert.equal(organicIntense.flashAlpha, 0);
  assert.ok(intense.count <= 64);
  assert.ok(intense.hitstop <= 0.11);
  assert.ok(intense.trauma <= 1);
});

test('mapSfxToJuiceEvent maps core gameplay SFX cleanly', () => {
  assert.equal(mapSfxToJuiceEvent('explosion'), 'explosion_large');
  assert.equal(mapSfxToJuiceEvent('ko'), 'explosion_large');
  assert.equal(mapSfxToJuiceEvent('crash'), 'player_hit');
  assert.equal(mapSfxToJuiceEvent('hurt'), 'player_hit');
  assert.equal(mapSfxToJuiceEvent('heavy'), 'boss_hit');
  assert.equal(mapSfxToJuiceEvent('hit'), 'impact');
  assert.equal(mapSfxToJuiceEvent('powerup'), 'powerup');
  assert.equal(mapSfxToJuiceEvent('victory'), 'level_clear');
  assert.equal(mapSfxToJuiceEvent('unknown_sfx'), null);
});

test('organic games preserve organic flag in buildThemePackFromGameProfile', () => {
  assert.equal(buildThemePackFromGameProfile('shogun').organic, true);
  assert.equal(buildThemePackFromGameProfile('flappybird').organic, true);
  assert.equal(buildThemePackFromGameProfile('asteroids').organic, false);
});

test('emitting JuiceEvent through EventBus never mutates gameplayRandom or ECS snapshot hash', () => {
  setJuiceIntensity('balanced');
  const { world, eventBus } = createStudioWorld(1337);
  const e = world.createEntity();
  world.addComponent(e, createTransform(200, 150, 0));

  const vfx = new VfxEngine(999);
  const unbind = bindJuiceEventBus(eventBus, vfx, () => ({
    worldSeed: 1337,
    tick: 42,
    theme: VISUAL_THEME_PACKS['neon-classic'],
  }));

  const hashBefore = hashWorldSnapshot(SnapshotSerializer.snapshot(world));
  const rngBefore = Array.from(world.gameplayRandom.getState());

  const payload: JuiceEventPayload = {
    eventId: 'explosion_large',
    x: 200,
    y: 150,
    entityId: e,
    label: 'BOOM',
  };
  eventBus.emit(JUICE_EVENT_NAME, payload);
  eventBus.emit(JUICE_EVENT_NAME, { eventId: 'shield_pulse', x: 100, y: 120, entityId: e });
  eventBus.emit(JUICE_EVENT_NAME, { eventId: 'powerup', x: 300, y: 200 });

  assert.ok(vfx.getActiveCount() > 0);
  assert.ok(vfx.getHitstop() > 0);
  assert.deepEqual(Array.from(world.gameplayRandom.getState()), rngBefore);
  assert.equal(hashWorldSnapshot(SnapshotSerializer.snapshot(world)), hashBefore);

  unbind();
});

test('all 18 studio games expose triggerJuice without throwing', () => {
  setJuiceIntensity('intense');
  assert.equal(getJuiceIntensity(), 'intense');
  for (const gameId of GAME_ORDER) {
    const ctrl = createGameController(gameId, 1234);
    assert.equal(typeof ctrl.triggerJuice, 'function', `${gameId} must expose triggerJuice`);
    assert.doesNotThrow(() => ctrl.triggerJuice!('impact'));
    assert.doesNotThrow(() => ctrl.triggerJuice!('explosion_large'));
    assert.doesNotThrow(() => ctrl.triggerJuice!('shield_pulse'));
    assert.doesNotThrow(() => ctrl.triggerJuice!('powerup'));
    ctrl.dispose();
  }
  setJuiceIntensity('balanced');
});
