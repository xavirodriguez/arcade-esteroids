import type { Entity } from '@tiny-aster/core';
import {
  GAME_TEMPLATES,
  type GameRunState,
  type HudSnapshot,
  type SnapshotRecord,
  type StudioGameController,
} from '../types';
import {
  collectEntitySummaries,
  createStudioWorld,
  createTransform,
  createVelocity,
  makeSnapshotRecord,
  restoreWorldFromSnapshot,
  type MetaStateComponent,
  type StudioWorld,
} from './shared';
import {
  asteroidPoints,
  asteroidSplitCount,
  circlesOverlap,
  wrapCoord,
} from '../rules';
import {
  ASTEROIDS_LEVELS,
  computeAsteroidsComboMultiplier,
  computeAsteroidsStars,
  getAsteroidsLevelSpec,
  loadAsteroidsProgress,
  pickAsteroidVariant,
  recordAsteroidsLevelClear,
  saveAsteroidsProgress,
  type AsteroidVariant,
  type AsteroidsProgress,
} from '../asteroidsLevels';
import {
  VISUAL_THEME_PACKS,
  createClipAnimator,
  getThemePackByIndex,
  updateClipAnimator,
  type JuiceEventId,
  type SpriteClipDef,
  type VisualThemePack,
} from '../sharedVisuals';
import {
  JUICE_EVENT_NAME,
  bindJuiceEventBus,
  type JuiceEventPayload,
} from '../juiceChannel';
import { VfxEngine } from '../vfxEngine';
import {
  AsteroidsFxBuffers,
  computeBossTelegraph,
  computeDynamicCamera,
  computeGhostHp,
  variantDecalKind,
} from './asteroidsFx';
import { renderAsteroidsScene, type AsteroidsRenderActor } from './asteroidsRenderer';

const META = GAME_TEMPLATES.asteroids;
const BEST_KEY = 'tiny-aster-best-asteroids';

const SHIP_CLIPS: Record<string, SpriteClipDef> = {
  idle: { id: 'idle', frameCount: 3, fps: 8, loop: true },
  burn: {
    id: 'burn',
    frameCount: 3,
    fps: 18,
    loop: true,
    events: [{ frame: 0, kind: 'vfx', name: 'thruster_puff' }],
  },
};

interface AsteroidMetaExt {
  variant: AsteroidVariant;
  hp: number;
  maxHp: number;
}

interface LiveUfo {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  fireTimer: number;
}

interface LiveMine {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  phase: number;
}

interface LivePowerup {
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: 'shield' | 'triple' | 'nova';
  age: number;
}

interface LiveBoss {
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  fireTimer: number;
  phase: number;
}

function readUrlParamInt(key: string, min: number, max: number): number | undefined {
  if (typeof window === 'undefined') return undefined;
  const raw = new URLSearchParams(window.location.search).get(key);
  if (raw === null) return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? Math.max(min, Math.min(max, Math.round(parsed))) : undefined;
}

export function createAsteroidsGame(initialSeed = 4201, initialConfig?: Record<string, number>): StudioGameController {
  let seed = initialSeed;
  const urlLevel = readUrlParamInt('level', 1, 10);
  const urlTheme = readUrlParamInt('theme', -1, 4);
  let config: Record<string, number> = {
    ...META.defaultConfig,
    ...(initialConfig ?? {}),
    ...(urlLevel !== undefined ? { startLevel: urlLevel } : {}),
    ...(urlTheme !== undefined ? { themePack: urlTheme } : {}),
  };

  let state: GameRunState = 'title';
  let bestScore = readBestScore();
  let progress: AsteroidsProgress = loadAsteroidsProgress();
  let world!: StudioWorld;
  let eventBus!: ReturnType<typeof createStudioWorld>['eventBus'];
  let metaEntity: Entity = 0;
  let shipEntity: Entity = 0;
  const keys = new Set<string>();
  const justPressed = new Set<string>();

  // Pooled deterministic VFX bound to typed EventBus JuiceEvent channel (rollback safe)
  const vfx = new VfxEngine(initialSeed ^ 0x6a09e667);
  const fx = new AsteroidsFxBuffers();
  let unbindJuice: (() => void) | null = null;
  let shipClip = createClipAnimator('idle');
  let juiceTestSeq = 1;
  let ghostTimer = 0;

  // Level & tactical state
  let levelId = Math.max(1, Math.min(10, Math.round(config.startLevel ?? 1)));
  let asteroidExtras = new Map<Entity, AsteroidMetaExt>();
  let ufos: LiveUfo[] = [];
  let mines: LiveMine[] = [];
  let powerups: LivePowerup[] = [];
  let boss: LiveBoss | null = null;
  let ufoSpawnTimer = 10;
  let energy = 65;
  let heat = 0;
  let overheated = false;
  let dashTimer = 0;
  let dashCooldown = 0;
  let shieldTimer = 0;
  let tripleTimer = 0;
  let comboCount = 0;
  let comboTimer = 0;
  let maxCombo = 0;
  let hitsTaken = 0;
  let bannerText = '';
  let bannerSub = '';
  let bannerTimer = 0;
  let solarPulseTimer = 9;
  let solarPulseAlpha = 0;
  let trailTimer = 0;
  let lastStartLevelCfg = levelId;

  function activeTheme(): VisualThemePack {
    const override = Math.round(config.themePack ?? -1);
    if (override >= 0 && override <= 4) {
      return getThemePackByIndex(override);
    }
    const lvl = getAsteroidsLevelSpec(levelId);
    return VISUAL_THEME_PACKS[lvl.themeId];
  }

  function readBestScore(): number {
    try {
      return Number(localStorage.getItem(BEST_KEY) ?? '0') || 0;
    } catch {
      return 0;
    }
  }

  function saveBestScore(score: number): void {
    if (score > bestScore) {
      bestScore = score;
      try {
        localStorage.setItem(BEST_KEY, String(bestScore));
      } catch {
        // ignore storage errors
      }
    }
  }

  function getMeta(): MetaStateComponent {
    return world.getMutableComponent(metaEntity, 'MetaState')!;
  }

  function resolveHandles(): void {
    const metas = world.query('MetaState');
    if (metas.length > 0) metaEntity = metas[0];
    const ships = world
      .query('Role', 'Transform')
      .filter((e) => world.getMutableComponent(e, 'Role')?.label === 'nave');
    shipEntity = ships[0] ?? 0;
  }

  function spawnAsteroid(tier: number, variantOverride?: AsteroidVariant, x?: number, y?: number): void {
    const rng = world.gameplayRandom;
    const lvl = getAsteroidsLevelSpec(levelId);
    const variant = variantOverride ?? pickAsteroidVariant(lvl.variantWeights, rng.nextFloat());
    const radius =
      variant === 'swarm' ? (tier >= 3 ? 20 : 12) : tier >= 3 ? 34 : tier === 2 ? 21 : 12;

    let ax = x;
    let ay = y;
    if (ax === undefined || ay === undefined) {
      // Spawn inside outer perimeter ring so sectors look alive immediately while keeping center safe
      const cx = META.worldWidth * 0.5;
      const cy = META.worldHeight * 0.5;
      const edge = rng.nextInt(0, 4);
      if (edge === 0) { ax = 60 + rng.nextFloat() * (META.worldWidth - 120); ay = 52 + rng.nextFloat() * 58; }
      else if (edge === 1) { ax = META.worldWidth - 52 - rng.nextFloat() * 68; ay = 70 + rng.nextFloat() * (META.worldHeight - 140); }
      else if (edge === 2) { ax = 60 + rng.nextFloat() * (META.worldWidth - 120); ay = META.worldHeight - 62 - rng.nextFloat() * 52; }
      else { ax = 52 + rng.nextFloat() * 68; ay = 70 + rng.nextFloat() * (META.worldHeight - 140); }
      if (Math.hypot(ax - cx, ay - cy) < 165) {
        ax = ax < cx ? Math.max(46, ax - 90) : Math.min(META.worldWidth - 46, ax + 90);
      }
    }

    const angle = rng.nextFloat() * Math.PI * 2;
    const variantSpeed = variant === 'swarm' ? 1.42 : variant === 'metal' ? 0.82 : 1.0;
    const speedBase =
      (config.asteroidSpeed ?? 95) *
      lvl.asteroidSpeedMult *
      variantSpeed *
      (tier >= 3 ? 0.72 : tier === 2 ? 1.08 : 1.48);
    const speed = speedBase * (0.76 + rng.nextFloat() * 0.5);
    const sides = variant === 'crystal' ? 6 : 8 + rng.nextInt(0, 4);
    const vertices: number[] = [];
    for (let i = 0; i < sides; i++) {
      vertices.push(variant === 'crystal' ? (i % 2 === 0 ? 1.08 : 0.72) : 0.76 + rng.nextFloat() * 0.34);
    }

    const e = world.createEntity();
    world.addComponent(e, createTransform(ax, ay, rng.nextFloat() * Math.PI * 2));
    world.addComponent(e, createVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed));
    world.addComponent(e, { type: 'Role', label: variant === 'rock' ? 'asteroide' : `ast_${variant}`, color: '#94A3B8' });
    world.addComponent(e, { type: 'CircleGeom', radius });
    world.addComponent(e, {
      type: 'AsteroidData',
      tier,
      vertices,
      rotSpeed: (rng.nextFloat() - 0.5) * (variant === 'swarm' ? 2.4 : 1.4),
    });

    const maxHp = variant === 'metal' && tier >= 2 ? 2 : 1;
    asteroidExtras.set(e, { variant, hp: maxHp, maxHp });
  }

  function spawnSectorEntities(targetLevel: number): void {
    levelId = Math.max(1, Math.min(10, Math.round(targetLevel)));
    const lvl = getAsteroidsLevelSpec(levelId);
    const rng = world.gameplayRandom;

    // Clear previous live asteroids & transient hazards
    for (const a of [...world.query('AsteroidData')]) {
      if (world.isAlive(a)) world.removeEntity(a);
    }
    asteroidExtras.clear();
    ufos = [];
    mines = [];
    powerups = [];
    boss = null;
    ufoSpawnTimer = lvl.ufoInterval;
    solarPulseTimer = 8.5;
    solarPulseAlpha = 0;

    for (let i = 0; i < lvl.asteroidCount; i++) {
      spawnAsteroid(3);
    }
    for (let i = 0; i < lvl.mineCount; i++) {
      const mx = rng.nextFloat() < 0.5 ? 90 + rng.nextFloat() * 160 : META.worldWidth - 90 - rng.nextFloat() * 160;
      const my = rng.nextFloat() < 0.5 ? 90 + rng.nextFloat() * 120 : META.worldHeight - 100 - rng.nextFloat() * 120;
      mines.push({
        x: mx,
        y: my,
        vx: (rng.nextFloat() - 0.5) * 32,
        vy: (rng.nextFloat() - 0.5) * 32,
        radius: 13,
        phase: rng.nextFloat() * Math.PI * 2,
      });
    }

    if (lvl.bossName && lvl.bossHp) {
      boss = {
        name: lvl.bossName,
        x: META.worldWidth * 0.5,
        y: 162,
        vx: 78,
        vy: 0,
        radius: levelId === 10 ? 44 : 36,
        hp: lvl.bossHp,
        maxHp: lvl.bossHp,
        fireTimer: 1.8,
        phase: 0,
      };
    }

    bannerText = `SECTOR ${lvl.id} · ${lvl.name.toUpperCase()}`;
    bannerSub = `${lvl.unlockLabel} — ${lvl.unlockHint}`;
    bannerTimer = 3.2;
    fx.bossGhostHp = lvl.bossHp ?? 0;
    fx.triggerSectorSweep();

    const meta = getMeta();
    if (meta) {
      meta.wave = lvl.id;
      meta.invulnTimer = Math.max(meta.invulnTimer, 1.8);
    }
  }

  function createShip(): Entity {
    const e = world.createEntity();
    world.addComponent(e, createTransform(META.worldWidth / 2, META.worldHeight / 2, -Math.PI / 2));
    world.addComponent(e, createVelocity(0, 0));
    world.addComponent(e, { type: 'Role', label: 'nave', color: '#F59E0B' });
    world.addComponent(e, { type: 'CircleGeom', radius: 13 });
    return e;
  }

  function emitJuice(
    eventId: JuiceEventId,
    x: number,
    y: number,
    opts?: Omit<JuiceEventPayload, 'eventId' | 'x' | 'y'>,
  ): void {
    eventBus.emit(JUICE_EVENT_NAME, {
      eventId,
      x,
      y,
      entityId: opts?.entityId,
      tick: opts?.tick,
      colorOverride: opts?.colorOverride,
      label: opts?.label,
      scale: opts?.scale,
      theme: opts?.theme,
    } satisfies JuiceEventPayload);
  }

  function initWorld(newSeed: number): void {
    seed = newSeed;
    unbindJuice?.();
    const created = createStudioWorld(seed);
    world = created.world;
    eventBus = created.eventBus;
    unbindJuice = bindJuiceEventBus(eventBus, vfx, () => ({
      worldSeed: seed,
      tick: getMeta()?.tick ?? 0,
      theme: activeTheme(),
    }));
    world.setResource('ScreenConfig', { width: META.worldWidth, height: META.worldHeight });
    world.setResource('GameConfig', { ...config });
    vfx.reset();
    fx.reset();
    ghostTimer = 0;

    levelId = Math.max(1, Math.min(10, Math.round(config.startLevel ?? 1)));
    lastStartLevelCfg = levelId;
    energy = 65;
    heat = 0;
    overheated = false;
    dashTimer = 0;
    dashCooldown = 0;
    shieldTimer = 0;
    tripleTimer = 0;
    comboCount = 0;
    comboTimer = 0;
    maxCombo = 0;
    hitsTaken = 0;
    trailTimer = 0;

    metaEntity = world.createEntity();
    world.addComponent(metaEntity, {
      type: 'MetaState',
      score: 0,
      lives: 3,
      maxLives: 3,
      wave: levelId,
      tick: 0,
      outcome: 'none',
      combo: 0,
      secondaryValue: 0,
      enemyDir: 1,
      enemyFireTimer: 0,
      respawnTimer: 0,
      invulnTimer: 2.2,
      fireCooldown: 0,
      bonusTimer: 0,
      hitstop: 0,
      shake: 0,
      elapsed: 0,
      aiTargetY: 0,
    });

    shipEntity = createShip();
    spawnSectorEntities(levelId);
    keys.clear();
    justPressed.clear();
  }

  function firePlayerLaser(meta: MetaStateComponent): void {
    if (!shipEntity || meta.fireCooldown > 0 || overheated) return;
    const t = world.getMutableComponent(shipEntity, 'Transform');
    const v = world.getMutableComponent(shipEntity, 'Velocity');
    if (!t || !v) return;

    meta.fireCooldown = tripleTimer > 0 ? 0.14 : 0.15;
    fx.muzzleFlash = 1;
    fx.shipRecoil = 1;
    heat = Math.min(100, heat + (tripleTimer > 0 ? 11 : 7.5));
    if (heat >= 100) {
      overheated = true;
      emitJuice('overheat', t.x, t.y, { entityId: shipEntity, label: 'SOBRECALENTADO', scale: 0.9 });
    }

    const speed = config.bulletSpeed ?? 540;
    const spread = tripleTimer > 0 ? [-0.18, 0, 0.18] : [0];
    for (const off of spread) {
      const ang = t.rotation + off;
      const bx = t.x + Math.cos(ang) * 18;
      const by = t.y + Math.sin(ang) * 18;
      const e = world.createEntity();
      world.addComponent(e, createTransform(bx, by, ang));
      world.addComponent(
        e,
        createVelocity(Math.cos(ang) * speed + v.vx * 0.25, Math.sin(ang) * speed + v.vy * 0.25),
      );
      world.addComponent(e, { type: 'Role', label: 'laser', color: '#FDE68A' });
      world.addComponent(e, { type: 'CircleGeom', radius: 3 });
      world.addComponent(e, { type: 'BulletData', owner: 'player', age: 0, maxAge: 1.15 });
    }
    eventBus.emit('PlaySFX', { name: 'laser' });
  }

  function fireEnemyBullet(x: number, y: number, ang: number, spd = 250): void {
    const e = world.createEntity();
    world.addComponent(e, createTransform(x, y, ang));
    world.addComponent(e, createVelocity(Math.cos(ang) * spd, Math.sin(ang) * spd));
    world.addComponent(e, { type: 'Role', label: 'plasma', color: '#F43F5E' });
    world.addComponent(e, { type: 'CircleGeom', radius: 4.5 });
    world.addComponent(e, { type: 'BulletData', owner: 'enemy', age: 0, maxAge: 2.2 });
  }

  function registerKill(meta: MetaStateComponent, basePts: number, x: number, y: number, energyGain = 8): void {
    comboCount += 1;
    comboTimer = 3.2;
    maxCombo = Math.max(maxCombo, comboCount);
    meta.combo = comboCount;
    const mult = computeAsteroidsComboMultiplier(comboCount);
    const pts = basePts * mult;
    meta.score += pts;
    energy = Math.min(100, energy + energyGain);
    saveBestScore(meta.score);
    if (mult >= 2 && comboCount % 3 === 0) {
      emitJuice('combo_up', x, y, { label: `x${mult} +${pts}`, scale: 1.05 });
    } else if (pts >= 80) {
      vfx.floatText(x, y - 10, `+${pts}`, activeTheme().accent, 0.92, 0.65);
    }
  }

  function destroyAsteroid(a: Entity, meta: MetaStateComponent): void {
    if (!world.isAlive(a)) return;
    const at = world.getMutableComponent(a, 'Transform');
    const ad = world.getMutableComponent(a, 'AsteroidData');
    if (!at || !ad) return;
    const ext = asteroidExtras.get(a) ?? { variant: 'rock', hp: 1, maxHp: 1 };
    const x = at.x;
    const y = at.y;
    const tier = ad.tier;

    ext.hp -= 1;
    if (ext.hp > 0) {
      emitJuice('impact', x, y, { entityId: a, label: 'BLINDAJE', scale: 0.78 });
      eventBus.emit('PlaySFX', { name: 'hit' });
      return;
    }

    world.removeEntity(a);
    asteroidExtras.delete(a);

    const theme = activeTheme();
    const decalColor =
      ext.variant === 'crystal'
        ? theme.crystalColor
        : ext.variant === 'volatile'
          ? theme.volatileColor
          : theme.organic
            ? theme.secondary
            : theme.accent;
    fx.pushDecal(
      x,
      y,
      tier >= 3 ? 34 : tier === 2 ? 22 : 14,
      decalColor,
      variantDecalKind(ext.variant, theme.organic),
      a + meta.tick,
    );
    const energyBonus = ext.variant === 'crystal' ? 22 : ext.variant === 'metal' ? 14 : 7;
    registerKill(meta, asteroidPoints(tier) + (ext.variant === 'rock' ? 0 : 30), x, y, energyBonus);

    if (ext.variant === 'crystal') {
      emitJuice('crystal_shatter', x, y, { entityId: a });
    } else if (ext.variant === 'volatile') {
      emitJuice('explosion_large', x, y, { entityId: a, colorOverride: theme.volatileColor });
      // Chain explosion harms nearby asteroids
      for (const other of [...world.query('AsteroidData', 'Transform')]) {
        if (other === a || !world.isAlive(other)) continue;
        const ot = world.getMutableComponent(other, 'Transform');
        if (ot && Math.hypot(ot.x - x, ot.y - y) < 92) {
          destroyAsteroid(other, meta);
        }
      }
    } else {
      emitJuice(tier >= 3 ? 'explosion_large' : 'explosion_small', x, y, { entityId: a });
    }
    eventBus.emit('PlaySFX', { name: 'explosion' });

    // Power-up drop chance on crystal / large rocks
    if ((ext.variant === 'crystal' || tier >= 3) && world.gameplayRandom.nextFloat() < 0.22) {
      const r = world.gameplayRandom.nextFloat();
      const kind: LivePowerup['kind'] = r < 0.36 ? 'shield' : r < 0.72 ? 'triple' : 'nova';
      powerups.push({ x, y, vx: (world.gameplayRandom.nextFloat() - 0.5) * 30, vy: (world.gameplayRandom.nextFloat() - 0.5) * 30, kind, age: 0 });
    }

    const split = asteroidSplitCount(tier);
    for (let s = 0; s < split; s++) {
      spawnAsteroid(tier - 1, ext.variant === 'volatile' ? 'rock' : ext.variant, x, y);
    }
  }

  function triggerNovaBlast(meta: MetaStateComponent): void {
    if (!shipEntity || energy < 80) return;
    const st = world.getMutableComponent(shipEntity, 'Transform');
    if (!st) return;
    energy -= 80;
    emitJuice('nova_blast', st.x, st.y, { entityId: shipEntity, label: 'ONDA NOVA', scale: 1.3 });
    eventBus.emit('PlaySFX', { name: 'victory' });

    for (const a of [...world.query('AsteroidData', 'Transform')]) {
      const at = world.getMutableComponent(a, 'Transform');
      if (at && Math.hypot(at.x - st.x, at.y - st.y) < 280) {
        destroyAsteroid(a, meta);
      }
    }
    for (const b of [...world.query('BulletData', 'Transform')]) {
      const bd = world.getMutableComponent(b, 'BulletData');
      if (bd?.owner === 'enemy' && world.isAlive(b)) world.removeEntity(b);
    }
    if (boss && Math.hypot(boss.x - st.x, boss.y - st.y) < 300) {
      boss.hp -= 6;
      emitJuice('boss_hit', boss.x, boss.y, { label: '-6', scale: 1.2 });
    }
    ufos = ufos.filter((u) => {
      if (Math.hypot(u.x - st.x, u.y - st.y) < 300) {
        registerKill(meta, 200, u.x, u.y, 10);
        emitJuice('explosion_large', u.x, u.y);
        return false;
      }
      return true;
    });
  }

  function damagePlayer(meta: MetaStateComponent, x: number, y: number): void {
    if (meta.invulnTimer > 0 || dashTimer > 0) return;
    if (shieldTimer > 0) {
      shieldTimer = 0;
      meta.invulnTimer = 0.85;
      emitJuice('shield_pulse', x, y, { entityId: shipEntity, label: 'BLOQUEADO', scale: 1.0 });
      eventBus.emit('PlaySFX', { name: 'bounce' });
      return;
    }

    hitsTaken += 1;
    meta.lives -= 1;
    comboCount = 0;
    comboTimer = 0;
    emitJuice('player_hit', x, y, { entityId: shipEntity });
    eventBus.emit('PlaySFX', { name: 'hurt' });

    if (meta.lives <= 0) {
      meta.outcome = 'defeat';
      state = 'gameover';
      if (shipEntity && world.isAlive(shipEntity)) {
        world.removeEntity(shipEntity);
        shipEntity = 0;
      }
      eventBus.emit('PlaySFX', { name: 'gameover' });
    } else {
      const st = shipEntity ? world.getMutableComponent(shipEntity, 'Transform') : undefined;
      const sv = shipEntity ? world.getMutableComponent(shipEntity, 'Velocity') : undefined;
      if (st) {
        st.x = META.worldWidth * 0.5;
        st.y = META.worldHeight * 0.5;
      }
      if (sv) { sv.vx = 0; sv.vy = 0; }
      meta.invulnTimer = 2.4;
    }
  }

  function stepSimulation(rawDt: number): void {
    const rawClamped = Math.min(rawDt, 0.05);
    vfx.update(rawClamped);
    fx.update(rawClamped);

    const dt = rawClamped * (config.timeScale ?? 1);
    const meta = getMeta();
    if (!meta) return;

    if (bannerTimer > 0) bannerTimer = Math.max(0, bannerTimer - rawClamped);
    if (solarPulseAlpha > 0) solarPulseAlpha = Math.max(0, solarPulseAlpha - rawClamped * 1.4);

    if (vfx.getHitstop() > 0 && state === 'playing') {
      justPressed.clear();
      return;
    }

    meta.tick += 1;
    meta.elapsed += dt;
    if (meta.fireCooldown > 0) meta.fireCooldown -= dt;
    if (meta.invulnTimer > 0) meta.invulnTimer -= dt;
    if (dashTimer > 0) dashTimer = Math.max(0, dashTimer - dt);
    if (dashCooldown > 0) dashCooldown = Math.max(0, dashCooldown - dt);
    if (shieldTimer > 0) shieldTimer = Math.max(0, shieldTimer - dt);
    if (tripleTimer > 0) tripleTimer = Math.max(0, tripleTimer - dt);

    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) {
        comboCount = 0;
        meta.combo = 0;
      }
    }

    // Laser cooling
    heat = Math.max(0, heat - (overheated ? 40 : 28) * dt);
    if (overheated && heat <= 18) overheated = false;

    const attract = state === 'title';
    const lvl = getAsteroidsLevelSpec(levelId);
    const theme = activeTheme();

    // Solar pulse on Level 9
    if (!attract && lvl.solarPulse) {
      solarPulseTimer -= dt;
      if (solarPulseTimer <= 0) {
        solarPulseAlpha = 0.85;
        solarPulseTimer = 7.5 + world.gameplayRandom.nextFloat() * 3.5;
        vfx.addTrauma(0.28);
      }
    }

    // Passive energy drip
    if (!attract) {
      energy = Math.min(100, energy + 3.2 * dt);
    }

    // Update ship
    const shipT = shipEntity ? world.getMutableComponent(shipEntity, 'Transform') : undefined;
    const shipV = shipEntity ? world.getMutableComponent(shipEntity, 'Velocity') : undefined;
    let thrusting = false;
    if (shipT && shipV) {
      if (attract) {
        shipT.rotation += dt * 0.65;
        shipT.x = META.worldWidth / 2 + Math.cos(meta.elapsed * 0.55) * 32;
        shipT.y = META.worldHeight / 2 + Math.sin(meta.elapsed * 0.75) * 18;
      } else {
        const turnLeft = keys.has('ArrowLeft') || keys.has('KeyA');
        const turnRight = keys.has('ArrowRight') || keys.has('KeyD');
        thrusting = keys.has('ArrowUp') || keys.has('KeyW');
        const shoot = keys.has('Space');

        if (turnLeft) shipT.rotation -= 4.2 * dt;
        if (turnRight) shipT.rotation += 4.2 * dt;
        if (thrusting) {
          shipV.vx += Math.cos(shipT.rotation) * (config.shipThrust ?? 340) * dt;
          shipV.vy += Math.sin(shipT.rotation) * (config.shipThrust ?? 340) * dt;
        }
        if (shoot) firePlayerLaser(meta);

        // Active skills
        if ((justPressed.has('ShiftLeft') || justPressed.has('ShiftRight') || justPressed.has('KeyJ')) && dashCooldown <= 0 && energy >= 20) {
          energy -= 20;
          dashTimer = 0.3;
          dashCooldown = 0.55;
          shipV.vx = Math.cos(shipT.rotation) * 520;
          shipV.vy = Math.sin(shipT.rotation) * 520;
          emitJuice('warp_dash', shipT.x, shipT.y, { entityId: shipEntity });
          eventBus.emit('PlaySFX', { name: 'powerup' });
        }
        if ((justPressed.has('KeyE') || justPressed.has('KeyK')) && shieldTimer <= 0 && energy >= 25) {
          energy -= 25;
          shieldTimer = 4.2;
          emitJuice('shield_pulse', shipT.x, shipT.y, { entityId: shipEntity, label: 'ESCUDO', scale: 0.9 });
          eventBus.emit('PlaySFX', { name: 'powerup' });
        }
        if (justPressed.has('KeyX') || justPressed.has('KeyL')) {
          triggerNovaBlast(meta);
        }

        const drag = Math.pow(config.shipDrag ?? 0.984, dt * 60);
        shipV.vx *= drag;
        shipV.vy *= drag;
        const maxSpd = dashTimer > 0 ? 540 : 380;
        const speedSq = shipV.vx * shipV.vx + shipV.vy * shipV.vy;
        if (speedSq > maxSpd * maxSpd) {
          const scale = maxSpd / Math.sqrt(speedSq);
          shipV.vx *= scale;
          shipV.vy *= scale;
        }
        shipT.x = wrapCoord(shipT.x + shipV.vx * dt, META.worldWidth, 16);
        shipT.y = wrapCoord(shipT.y + shipV.vy * dt, META.worldHeight, 16);

        // #6 Clip animator with frame events
        const desiredClip = thrusting || dashTimer > 0 ? 'burn' : 'idle';
        if (shipClip.clipId !== desiredClip) shipClip = createClipAnimator(desiredClip);
        const events = updateClipAnimator(shipClip, SHIP_CLIPS, dt);
        for (const ev of events) {
          if (ev.kind === 'vfx' && ev.name === 'thruster_puff') {
            vfx.burst(
              shipT.x - Math.cos(shipT.rotation) * 14,
              shipT.y - Math.sin(shipT.rotation) * 14,
              theme.thrusterColor,
              2,
              { kind: 'spark', speedMin: 35, speedMax: 105, maxAge: 0.24 },
            );
          }
        }

        trailTimer -= rawClamped;
        if ((thrusting || dashTimer > 0) && trailTimer <= 0) {
          trailTimer = dashTimer > 0 ? 0.018 : 0.028;
          const tailX = shipT.x - Math.cos(shipT.rotation) * 14;
          const tailY = shipT.y - Math.sin(shipT.rotation) * 14;
          fx.pushTrailPoint(
            tailX,
            tailY,
            shipT.rotation,
            dashTimer > 0 ? theme.secondary : theme.thrusterColor,
            dashTimer > 0 ? 7.5 : 4.8,
            dashTimer > 0 ? 0.42 : 0.28,
          );
          if (dashTimer > 0) {
            vfx.trail(shipT.x, shipT.y, theme.secondary, 13, 0.24, shipT.rotation);
          }
        }
        ghostTimer -= rawClamped;
        if (dashTimer > 0 && ghostTimer <= 0) {
          ghostTimer = 0.042;
          fx.pushDashGhost(shipT.x, shipT.y, shipT.rotation, theme.secondary);
        }
        // Diegetic hull smoke wisps on critical low lives (#17)
        if (meta.lives <= 1 && meta.tick % 9 === 0) {
          vfx.burst(shipT.x, shipT.y, theme.organic ? theme.secondary : '#94A3B8', 1, {
            kind: 'smoke',
            speedMin: 10,
            speedMax: 34,
            maxAge: 0.65,
          });
        }
        const liveSpeedRatio = Math.min(1, Math.hypot(shipV.vx, shipV.vy) / 380);
        fx.camera = computeDynamicCamera(fx.camera, shipV.vx, shipV.vy, liveSpeedRatio, dashTimer > 0, Boolean(boss), rawClamped);
      }
    }

    // Update bullets
    for (const b of [...world.query('BulletData', 'Transform', 'Velocity')]) {
      const bd = world.getMutableComponent(b, 'BulletData');
      const bt = world.getMutableComponent(b, 'Transform');
      const bv = world.getMutableComponent(b, 'Velocity');
      if (!bd || !bt || !bv) continue;
      bd.age += dt;
      if (bd.age >= bd.maxAge) {
        if (world.isAlive(b)) world.removeEntity(b);
        continue;
      }
      bt.x = wrapCoord(bt.x + bv.vx * dt, META.worldWidth, 8);
      bt.y = wrapCoord(bt.y + bv.vy * dt, META.worldHeight, 8);
      fx.pushBulletTrail(
        bt.x,
        bt.y,
        bd.owner === 'enemy' ? theme.enemyColor : theme.laserColor,
        bd.owner,
      );
    }

    // Update asteroids
    for (const a of [...world.query('AsteroidData', 'Transform', 'Velocity', 'CircleGeom')]) {
      const ad = world.getMutableComponent(a, 'AsteroidData');
      const at = world.getMutableComponent(a, 'Transform');
      const av = world.getMutableComponent(a, 'Velocity');
      const ag = world.getMutableComponent(a, 'CircleGeom');
      if (!ad || !at || !av || !ag) continue;
      at.x = wrapCoord(at.x + av.vx * dt, META.worldWidth, ag.radius + 8);
      at.y = wrapCoord(at.y + av.vy * dt, META.worldHeight, ag.radius + 8);
      at.rotation += ad.rotSpeed * dt;
    }

    // Update mines
    for (const m of mines) {
      m.x = wrapCoord(m.x + m.vx * dt, META.worldWidth, 16);
      m.y = wrapCoord(m.y + m.vy * dt, META.worldHeight, 16);
      m.phase += dt;
    }

    // Update powerups
    powerups = powerups.filter((p) => {
      p.age += dt;
      p.x = wrapCoord(p.x + p.vx * dt, META.worldWidth, 14);
      p.y = wrapCoord(p.y + p.vy * dt, META.worldHeight, 14);
      if (shipT && Math.hypot(p.x - shipT.x, p.y - shipT.y) < 26) {
        if (p.kind === 'shield') shieldTimer = 5.5;
        else if (p.kind === 'triple') tripleTimer = 7.5;
        else energy = 100;
        emitJuice('powerup', p.x, p.y, {
          entityId: shipEntity,
          label: p.kind === 'shield' ? '+ESCUDO' : p.kind === 'triple' ? 'LÁSER TRIPLE' : 'NOVA LISTA',
          scale: 1.0,
        });
        eventBus.emit('PlaySFX', { name: 'powerup' });
        return false;
      }
      return p.age < 11;
    });

    if (!attract) {
      // Periodic UFO spawn
      if (lvl.ufoChance > 0 && ufos.length < 2) {
        ufoSpawnTimer -= dt;
        if (ufoSpawnTimer <= 0) {
          ufoSpawnTimer = lvl.ufoInterval;
          if (world.gameplayRandom.nextFloat() < lvl.ufoChance) {
            const fromLeft = world.gameplayRandom.nextFloat() < 0.5;
            ufos.push({
              x: fromLeft ? -20 : META.worldWidth + 20,
              y: 80 + world.gameplayRandom.nextFloat() * (META.worldHeight - 180),
              vx: fromLeft ? 105 : -105,
              vy: (world.gameplayRandom.nextFloat() - 0.5) * 45,
              radius: 17,
              hp: levelId >= 6 ? 2 : 1,
              fireTimer: 1.8,
            });
          }
        }
      }

      // Update UFOs
      ufos = ufos.filter((u) => {
        u.x += u.vx * dt;
        u.y = wrapCoord(u.y + Math.sin(meta.elapsed * 2.2) * 32 * dt + u.vy * dt, META.worldHeight, 30);
        u.fireTimer -= dt;
        if (u.fireTimer <= 0 && shipT) {
          u.fireTimer = Math.max(1.4, 2.8 - levelId * 0.12);
          const ang = Math.atan2(shipT.y - u.y, shipT.x - u.x);
          fireEnemyBullet(u.x, u.y, ang, 230 + levelId * 12);
        }
        return u.x > -60 && u.x < META.worldWidth + 60;
      });

      // Update Boss (Level 5 & Level 10)
      if (boss) {
        boss.phase += dt;
        boss.x += boss.vx * dt;
        if (boss.x < 100 || boss.x > META.worldWidth - 100) boss.vx = -boss.vx;
        boss.y = 158 + Math.sin(boss.phase * 1.4) * 20;
        boss.fireTimer -= dt;
        fx.bossGhostHp = computeGhostHp(fx.bossGhostHp, boss.hp, boss.maxHp, rawClamped);
        if (boss.fireTimer <= 0 && shipT) {
          boss.fireTimer = levelId === 10 ? 1.55 : 2.1;
          const aim = Math.atan2(shipT.y - boss.y, shipT.x - boss.x);
          const fan = levelId === 10 ? [-0.36, -0.18, 0, 0.18, 0.36] : [-0.24, 0, 0.24];
          for (const off of fan) fireEnemyBullet(boss.x, boss.y + 18, aim + off, 235);
          eventBus.emit('PlaySFX', { name: 'laser' });
        }
      }

      // Bullet collisions
      for (const b of [...world.query('BulletData', 'Transform', 'CircleGeom')]) {
        if (!world.isAlive(b)) continue;
        const bd = world.getMutableComponent(b, 'BulletData');
        const bt = world.getMutableComponent(b, 'Transform');
        const bg = world.getMutableComponent(b, 'CircleGeom');
        if (!bd || !bt || !bg) continue;

        if (bd.owner === 'enemy') {
          if (shipT && circlesOverlap(bt.x, bt.y, bg.radius, shipT.x, shipT.y, 12)) {
            world.removeEntity(b);
            damagePlayer(meta, shipT.x, shipT.y);
          }
          continue;
        }

        // Player bullet vs Asteroids
        let hit = false;
        for (const a of [...world.query('AsteroidData', 'Transform', 'CircleGeom')]) {
          if (!world.isAlive(a)) continue;
          const at = world.getMutableComponent(a, 'Transform');
          const ag = world.getMutableComponent(a, 'CircleGeom');
          if (!at || !ag) continue;
          if (circlesOverlap(bt.x, bt.y, bg.radius, at.x, at.y, ag.radius)) {
            world.removeEntity(b);
            destroyAsteroid(a, meta);
            hit = true;
            break;
          }
        }
        if (hit) continue;

        // Player bullet vs UFOs
        for (let i = ufos.length - 1; i >= 0; i--) {
          const u = ufos[i];
          if (circlesOverlap(bt.x, bt.y, bg.radius, u.x, u.y, u.radius)) {
            world.removeEntity(b);
            u.hp -= 1;
            if (u.hp <= 0) {
              ufos.splice(i, 1);
              fx.pushDecal(u.x, u.y, 28, theme.enemyColor, theme.organic ? 'ink' : 'scorch', meta.tick + i);
              registerKill(meta, 220, u.x, u.y, 18);
              emitJuice('explosion_large', u.x, u.y, { label: 'OVNI +220', scale: 0.95 });
              eventBus.emit('PlaySFX', { name: 'explosion' });
            } else {
              emitJuice('impact', u.x, u.y);
            }
            hit = true;
            break;
          }
        }
        if (hit) continue;

        // Player bullet vs Boss
        if (boss && circlesOverlap(bt.x, bt.y, bg.radius, boss.x, boss.y, boss.radius * 0.92)) {
          world.removeEntity(b);
          boss.hp -= 1;
          emitJuice('boss_hit', bt.x, bt.y, { entityId: b });
          eventBus.emit('PlaySFX', { name: 'hit' });
          if (boss.hp <= 0) {
            const bx = boss.x;
            const by = boss.y;
            const bname = boss.name;
            boss = null;
            fx.pushDecal(bx, by, 72, theme.enemyColor, theme.organic ? 'ink' : 'boss', meta.tick + 77);
            registerKill(meta, levelId === 10 ? 1500 : 800, bx, by, 60);
            emitJuice('boss_defeat', bx, by, { label: `${bname.toUpperCase()} DESTRUIDO`, scale: 1.25 });
            eventBus.emit('PlaySFX', { name: 'victory' });
          }
        }
      }

      // Ship collisions
      if (shipT && meta.invulnTimer <= 0 && dashTimer <= 0) {
        for (const a of [...world.query('AsteroidData', 'Transform', 'CircleGeom')]) {
          const at = world.getMutableComponent(a, 'Transform');
          const ag = world.getMutableComponent(a, 'CircleGeom');
          if (!at || !ag) continue;
          if (circlesOverlap(shipT.x, shipT.y, 11, at.x, at.y, ag.radius * 0.85)) {
            damagePlayer(meta, shipT.x, shipT.y);
            break;
          }
        }
        for (const m of mines) {
          if (circlesOverlap(shipT.x, shipT.y, 11, m.x, m.y, m.radius * 1.15)) {
            damagePlayer(meta, m.x, m.y);
            break;
          }
        }
        if (boss && circlesOverlap(shipT.x, shipT.y, 12, boss.x, boss.y, boss.radius * 0.82)) {
          damagePlayer(meta, shipT.x, shipT.y);
        }
      }

      // Sector cleared check!
      if (state === 'playing' && world.query('AsteroidData').length === 0 && !boss) {
        const stars = computeAsteroidsStars(hitsTaken, maxCombo);
        progress = recordAsteroidsLevelClear(progress, levelId, stars, meta.score);
        saveAsteroidsProgress(progress);
        meta.score += 250 + levelId * 50;
        saveBestScore(meta.score);
        emitJuice('level_clear', META.worldWidth * 0.5, META.worldHeight * 0.45, {
          label: `SECTOR ${levelId} DESPEJADO · ${'★'.repeat(stars)}`,
          scale: 1.2,
        });
        eventBus.emit('PlaySFX', { name: 'victory' });

        if (levelId >= ASTEROIDS_LEVELS.length) {
          meta.outcome = 'victory';
          state = 'gameover';
        } else {
          hitsTaken = 0;
          spawnSectorEntities(levelId + 1);
        }
      }
    }

    justPressed.clear();
  }

  initWorld(initialSeed);

  return {
    gameId: 'asteroids',
    get seed() { return seed; },
    worldWidth: META.worldWidth,
    worldHeight: META.worldHeight,
    start() {
      initWorld(seed);
      state = 'playing';
      eventBus.emit('PlaySFX', { name: 'start' });
    },
    pause() {
      if (state === 'playing') {
        state = 'paused';
        keys.clear();
        eventBus.emit('PlaySFX', { name: 'pause' });
      }
    },
    resume() {
      if (state === 'paused') state = 'playing';
    },
    restart(newSeed?: number) {
      initWorld(newSeed ?? seed);
      state = 'playing';
      eventBus.emit('PlaySFX', { name: 'start' });
    },
    stepOnce() {
      if (state === 'paused' || state === 'title') {
        const prev = state;
        state = 'playing';
        stepSimulation(1 / 60);
        state = prev;
      }
    },
    setConfig(patch: Record<string, number>) {
      config = { ...config, ...patch };
      world.setResource('GameConfig', { ...config });
      if (patch.startLevel !== undefined) {
        const req = Math.max(1, Math.min(10, Math.round(patch.startLevel)));
        if (req !== lastStartLevelCfg) {
          lastStartLevelCfg = req;
          spawnSectorEntities(req);
        }
      }
    },
    getConfig() {
      return { ...config };
    },
    spawnExtra() {
      spawnAsteroid(3);
      eventBus.emit('PlaySFX', { name: 'powerup' });
    },
    captureSnapshot(label?: string): SnapshotRecord {
      const meta = getMeta();
      return makeSnapshotRecord(world, 'asteroids', meta?.tick ?? 0, label);
    },
    restoreSnapshot(record: SnapshotRecord) {
      restoreWorldFromSnapshot(world, record);
      resolveHandles();
      asteroidExtras.clear();
      const meta = getMeta();
      if (meta && meta.outcome === 'none' && state === 'gameover') {
        state = 'paused';
      }
      eventBus.emit('PlaySFX', { name: 'powerup' });
    },
    getHudSnapshot(includeEntities = false): HudSnapshot {
      const meta = getMeta();
      const lvl = getAsteroidsLevelSpec(levelId);
      const mult = computeAsteroidsComboMultiplier(comboCount);
      return {
        state,
        score: meta?.score ?? 0,
        bestScore,
        lives: meta?.lives ?? 0,
        maxLives: meta?.maxLives ?? 3,
        wave: levelId,
        stageIndex: levelId,
        stageName: lvl.name,
        totalStages: ASTEROIDS_LEVELS.length,
        tick: meta?.tick ?? 0,
        entityCount: world.getAllEntities().length,
        outcome: meta?.outcome ?? 'none',
        secondaryLabel: comboCount >= 2 ? 'Combo' : 'Rocas',
        secondaryValue: comboCount >= 2 ? `x${mult}` : String(world.query('AsteroidData').length),
        entities: includeEntities ? collectEntitySummaries(world) : [],
      };
    },
    renderFrame(ctx: CanvasRenderingContext2D) {
      if (state === 'playing' || state === 'title') {
        stepSimulation(1 / 60);
      } else {
        vfx.update(1 / 60);
        fx.update(1 / 60);
      }

      const meta = getMeta();
      const lvl = getAsteroidsLevelSpec(levelId);
      const theme = activeTheme();
      const shake = vfx.getShakeOffset();

      ctx.save();
      if (shake.x !== 0 || shake.y !== 0) {
        ctx.translate(shake.x, shake.y);
      }

      const shipT = shipEntity ? world.getComponent(shipEntity, 'Transform') : undefined;
      const shipV = shipEntity ? world.getComponent(shipEntity, 'Velocity') : undefined;
      const speedRatio = shipV ? Math.min(1, Math.hypot(shipV.vx, shipV.vy) / 380) : 0;
      const isInvuln = Boolean(meta && meta.invulnTimer > 0 && state === 'playing');

      const asteroids: AsteroidsRenderActor[] = [];
      for (const a of world.query('AsteroidData', 'Transform', 'CircleGeom')) {
        const ad = world.getMutableComponent(a, 'AsteroidData');
        const at = world.getMutableComponent(a, 'Transform');
        const ag = world.getMutableComponent(a, 'CircleGeom');
        if (!ad || !at || !ag) continue;
        const ext = asteroidExtras.get(a);
        asteroids.push({
          id: a,
          x: at.x,
          y: at.y,
          rotation: at.rotation,
          radius: ag.radius,
          vertices: ad.vertices,
          tier: ad.tier,
          variant: ext?.variant ?? 'rock',
          hp: ext?.hp ?? 1,
          maxHp: ext?.maxHp ?? 1,
        });
      }

      const bullets: AsteroidsRenderActor[] = [];
      for (const b of world.query('BulletData', 'Transform')) {
        const bd = world.getComponent(b, 'BulletData');
        const bt = world.getComponent(b, 'Transform');
        if (!bd || !bt) continue;
        bullets.push({ x: bt.x, y: bt.y, rotation: bt.rotation, radius: 3.5, owner: bd.owner });
      }

      const turnDir =
        (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) -
        (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
      const bossAimAngle = boss && shipT ? Math.atan2(shipT.y - boss.y, shipT.x - boss.x) : Math.PI * 0.5;

      renderAsteroidsScene(ctx, {
        width: META.worldWidth,
        height: META.worldHeight,
        tick: meta?.tick ?? 0,
        elapsed: meta?.elapsed ?? 0,
        level: lvl,
        theme,
        camX: shipT ? shipT.x - META.worldWidth * 0.5 : 0,
        camY: shipT ? shipT.y - META.worldHeight * 0.5 : 0,
        isTitle: state === 'title',
        isPlaying: state === 'playing',
        ship: shipT ? { x: shipT.x, y: shipT.y, rotation: shipT.rotation, radius: 13 } : null,
        shipVisible: Boolean(shipT),
        shipAlpha: isInvuln ? 0.55 + 0.45 * Math.sin((meta?.elapsed ?? 0) * 14) : 1,
        shipThrusting: keys.has('ArrowUp') || keys.has('KeyW'),
        shipDashTimer: dashTimer,
        shipShieldTimer: shieldTimer,
        shipSpeedRatio: speedRatio,
        shipTurnDir: turnDir,
        shipRecoil: fx.shipRecoil,
        muzzleFlash: fx.muzzleFlash,
        heat,
        overheated,
        energy,
        comboCount,
        comboMult: computeAsteroidsComboMultiplier(comboCount),
        lives: meta?.lives ?? 0,
        maxLives: meta?.maxLives ?? 3,
        bannerText,
        bannerSub,
        bannerTimer,
        solarPulseAlpha,
        asteroids,
        bullets,
        ufos: ufos.map((u) => ({
          x: u.x,
          y: u.y,
          rotation: 0,
          radius: u.radius,
          hp: u.hp,
          fireTelegraph: computeBossTelegraph(u.fireTimer, 0.55),
        })),
        mines: mines.map((m) => ({ x: m.x, y: m.y, rotation: m.phase, radius: m.radius })),
        powerups: powerups.map((p) => ({ x: p.x, y: p.y, rotation: 0, radius: 10, kind: p.kind })),
        boss: boss
          ? {
              name: boss.name,
              x: boss.x,
              y: boss.y,
              rotation: 0,
              radius: boss.radius,
              hp: boss.hp,
              maxHp: boss.maxHp,
              ghostHp: fx.bossGhostHp,
              telegraph: computeBossTelegraph(boss.fireTimer, 0.65),
              aimAngle: bossAimAngle,
            }
          : null,
        shipClipFrame: shipClip.frame,
        decals: fx.decals,
        shipTrail: fx.shipTrail,
        dashGhosts: fx.dashGhosts,
        bulletTrails: fx.bulletTrails,
        camera: fx.camera,
        transitionTimer: fx.transitionTimer,
        transitionDuration: fx.transitionDuration,
      });

      vfx.renderWorldEffects(ctx);
      ctx.restore();

      vfx.renderScreenPostFx(ctx, META.worldWidth, META.worldHeight, {
        accent: theme.accent,
        secondary: theme.secondary,
        glowStrength: theme.organic ? 0.14 : 0.58,
        vignetteStrength: theme.vignetteStrength,
        vignetteColor: theme.vignetteColor,
        scanlineAlpha: theme.scanlineAlpha,
        ambient: 'none',
        ambientCount: 0,
        ambientColor: theme.starColor,
        chromaticOnHit: !theme.organic,
      });
    },
    handleKeyDown(code: string) {
      if (!keys.has(code)) justPressed.add(code);
      keys.add(code);
    },
    handleKeyUp(code: string) { keys.delete(code); },
    handlePointerMove() {},
    clearInputs() {
      keys.clear();
      justPressed.clear();
    },
    triggerJuice(eventId) {
      const shipT = shipEntity ? world.getComponent(shipEntity, 'Transform') : undefined;
      const x = shipT?.x ?? META.worldWidth * 0.5;
      const y = shipT?.y ?? META.worldHeight * 0.5;
      emitJuice(eventId, x, y, {
        entityId: 900000 + juiceTestSeq++,
        label: eventId === 'impact' ? 'IMPACTO' : eventId === 'explosion_large' ? 'EXPLOSIÓN' : eventId === 'shield_pulse' ? 'ESCUDO' : 'POWER-UP',
        scale: 0.95,
      });
    },
    dispose() {
      unbindJuice?.();
      unbindJuice = null;
      keys.clear();
      justPressed.clear();
      world.clear();
    },
  };
}
