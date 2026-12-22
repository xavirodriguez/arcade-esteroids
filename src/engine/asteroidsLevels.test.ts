import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ASTEROIDS_LEVELS,
  ASTEROIDS_SHAPES,
  computeAsteroidsComboMultiplier,
  computeAsteroidsStars,
  getAsteroidsLevelSpec,
  pickAsteroidVariant,
  recordAsteroidsLevelClear,
} from './asteroidsLevels';
import {
  JUICE_CATALOG,
  VISUAL_THEME_ORDER,
  VISUAL_THEME_PACKS,
  auditDrawerParity,
  computeCRTScanlineAlpha,
  computeShieldBubbleParams,
  computeWarpLineState,
  createClipAnimator,
  getThemePackByIndex,
  updateClipAnimator,
} from './sharedVisuals';

test('defines 10 unique escalating Asteroids sectors with bosses on 5 and 10', () => {
  assert.equal(ASTEROIDS_LEVELS.length, 10);
  const names = new Set(ASTEROIDS_LEVELS.map((l) => l.name));
  assert.equal(names.size, 10);
  assert.ok(getAsteroidsLevelSpec(5).bossName);
  assert.ok(getAsteroidsLevelSpec(10).bossName);
  assert.equal(getAsteroidsLevelSpec(99).id, 10);
  assert.equal(getAsteroidsLevelSpec(-4).id, 1);
});

test('variant selection, combo multiplier, star rating, and progress tracking behave accurately', () => {
  assert.equal(pickAsteroidVariant({ rock: 0.4, crystal: 0.6 }, 0.1), 'rock');
  assert.equal(pickAsteroidVariant({ rock: 0.4, crystal: 0.6 }, 0.9), 'crystal');
  assert.equal(computeAsteroidsComboMultiplier(1), 1);
  assert.equal(computeAsteroidsComboMultiplier(3), 2);
  assert.equal(computeAsteroidsComboMultiplier(6), 3);
  assert.equal(computeAsteroidsComboMultiplier(12), 5);
  assert.equal(computeAsteroidsStars(0, 6), 3);
  assert.equal(computeAsteroidsStars(2, 1), 1);

  const next = recordAsteroidsLevelClear(
    { highestUnlocked: 1, starsByLevel: { 1: 3 }, bestScore: 200 },
    1,
    1,
    500,
  );
  assert.equal(next.starsByLevel[1], 3);
  assert.equal(next.highestUnlocked, 2);
  assert.equal(next.bestScore, 500);
});

test('all 5 visual theme packs and juice presets are well-formed', () => {
  assert.equal(VISUAL_THEME_ORDER.length, 5);
  for (const id of VISUAL_THEME_ORDER) {
    assert.ok(VISUAL_THEME_PACKS[id].label.length > 0);
  }
  assert.equal(getThemePackByIndex(1).id, 'sumi-e');
  assert.equal(getThemePackByIndex(4).id, 'iceberg');
  assert.ok(Object.keys(JUICE_CATALOG).length >= 10);
});

test('shared VFX math, clip animator events, and Canvas/Skia parity audit work cleanly', () => {
  const crt = computeCRTScanlineAlpha(1, 20);
  assert.ok(crt >= 0.09 && crt <= 0.21);

  const warp = computeWarpLineState({ angle: 0, radius: 50, speed: 100 }, 0.5, 400);
  assert.ok(warp.x > 0 && warp.alpha > 0 && warp.alpha <= 1);

  const shield = computeShieldBubbleParams(0.5);
  assert.ok(shield.pulseFactor > 0.9 && shield.pulseAlpha > 0);

  const clips = {
    burn: {
      id: 'burn',
      frameCount: 3,
      fps: 10,
      loop: true,
      events: [{ frame: 1, kind: 'vfx' as const, name: 'puff' }],
    },
  };
  const anim = createClipAnimator('burn');
  const events = updateClipAnimator(anim, clips, 0.12);
  assert.equal(events.length, 1);
  assert.equal(events[0].name, 'puff');

  const okAudit = auditDrawerParity(ASTEROIDS_SHAPES, new Set(ASTEROIDS_SHAPES), new Set(ASTEROIDS_SHAPES));
  assert.equal(okAudit.ok, true);
  const badAudit = auditDrawerParity(ASTEROIDS_SHAPES, new Set(ASTEROIDS_SHAPES), new Set(['ship']));
  assert.equal(badAudit.ok, false);
  assert.ok(badAudit.missingInSkia.includes('boss'));
});
