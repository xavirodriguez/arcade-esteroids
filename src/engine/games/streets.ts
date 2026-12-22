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
  spawnParticles,
  updateParticles,
  type FighterComponent,
  type MetaStateComponent,
  type StreetStateComponent,
  type StudioWorld,
} from './shared';
import {
  GRAVITY,
  LANE_MAX_Z,
  LANE_MIN_Z,
  STREET_VIEW_HEIGHT,
  STREET_VIEW_WIDTH,
  STREET_WORLD_WIDTH,
  checkBeatEmUpHit,
  clampLaneZ,
  computeCameraTarget,
  computeSpecialHpCost,
  getComboAttackSpec,
  nextComboStep,
  type AttackKind,
} from '../streetsRules';
import {
  STREET_STAGES,
  clampStageIndex,
  getStreetStage,
  type EnemyArchetype,
  type StreetStageSpec,
} from '../streetsStages';
import { renderStreetWorld } from './streetsRenderer';
import { VfxEngine, VFX_PROFILES } from '../vfxEngine';
import type { JuiceEventId } from '../sharedVisuals';
import {
  JUICE_EVENT_NAME,
  bindJuiceEventBus,
  buildThemePackFromGameProfile,
  type JuiceEventPayload,
} from '../juiceChannel';

const META = GAME_TEMPLATES.streets;
const BEST_KEY = 'tiny-aster-best-streets';

const BASE_ARCHETYPE_META: Record<EnemyArchetype, { name: string; hp: number; speedMult: number; dmg: number }> = {
  galsia: { name: 'Galsia', hp: 58, speedMult: 1, dmg: 9 },
  signal: { name: 'Signal', hp: 50, speedMult: 1.28, dmg: 10 },
  donovan: { name: 'Donovan', hp: 96, speedMult: 0.78, dmg: 14 },
  boss: { name: 'El Carnicero', hp: 210, speedMult: 0.94, dmg: 15 },
};

export function createStreetsGame(initialSeed = 1992, initialConfig?: Record<string, number>): StudioGameController {
  let seed = initialSeed;
  let config: Record<string, number> = { ...META.defaultConfig, ...(initialConfig ?? {}) };
  let state: GameRunState = 'title';
  let bestScore = readBestScore();
  let world!: StudioWorld;
  let eventBus!: ReturnType<typeof createStudioWorld>['eventBus'];
  let metaEntity: Entity = 0;
  let streetEntity: Entity = 0;
  let playerEntity: Entity = 0;
  const keys = new Set<string>();
  const justPressed = new Set<string>();
  const vfx = new VfxEngine(initialSeed ^ 0x9b05688c);
  const vfxProfile = VFX_PROFILES.streets;
  const gameTheme = buildThemePackFromGameProfile('streets');
  let unbindJuice: (() => void) | null = null;
  let juiceTestSeq = 1;

  function emitJuice(eventId: JuiceEventId, x: number, y: number, opts?: Omit<JuiceEventPayload, 'eventId' | 'x' | 'y'>): void {
    eventBus.emit(JUICE_EVENT_NAME, { eventId, x, y, ...opts } satisfies JuiceEventPayload);
  }

  function readBestScore(): number {
    try { return Number(localStorage.getItem(BEST_KEY) ?? '0') || 0; } catch { return 0; }
  }

  function saveBestScore(score: number): void {
    if (score > bestScore) {
      bestScore = score;
      try { localStorage.setItem(BEST_KEY, String(bestScore)); } catch { /* ignore */ }
    }
  }

  function spawnFloatText(x: number, z: number, y: number, text: string, color: string): void {
    const e = world.createEntity();
    world.addComponent(e, createTransform(x, z - y - 78));
    world.addComponent(e, { type: 'FloatText', text, color, z, age: 0, maxAge: 0.75 });
  }

  function spawnPickup(x: number, z: number, kind: 'chicken' | 'pipe' | 'cash'): void {
    const e = world.createEntity();
    world.addComponent(e, createTransform(x, z));
    world.addComponent(e, createVelocity(0, 0));
    world.addComponent(e, {
      type: 'StreetPickup',
      kind,
      z: clampLaneZ(z),
      y: 24,
      vy: 190,
      bobPhase: world.gameplayRandom.nextFloat() * 6,
    });
    world.addComponent(e, { type: 'Role', label: `botin_${kind}`, color: '#F59E0B' });
  }

  function spawnProp(x: number, z: number, kind: 'crate' | 'barrel', drop: 'chicken' | 'pipe' | 'cash' | 'none'): void {
    const e = world.createEntity();
    world.addComponent(e, createTransform(x, z));
    world.addComponent(e, {
      type: 'StreetProp',
      kind,
      z: clampLaneZ(z),
      hp: 20,
      maxHp: 20,
      hitFlash: 0,
      drop,
    });
    world.addComponent(e, { type: 'Role', label: kind === 'crate' ? 'caja' : 'bidon', color: '#B45309' });
  }

  let selectedStageIndex = clampStageIndex((initialConfig?.startStage ?? 1) - 1);

  function getActiveStage(): StreetStageSpec {
    const ss = streetEntity ? world.getMutableComponent(streetEntity, 'StreetState') : undefined;
    return getStreetStage(ss ? ss.stageIndex : selectedStageIndex);
  }

  function getEnemySpec(stage: StreetStageSpec, archetype: FighterComponent['archetype']) {
    if (archetype === 'boss') {
      return {
        name: stage.bossName,
        hp: stage.bossHp,
        speedMult: stage.bossSpeedMult,
        dmg: stage.bossDmg,
      };
    }
    const base = BASE_ARCHETYPE_META[(archetype === 'hero' ? 'galsia' : archetype) as EnemyArchetype];
    return {
      name: base.name,
      hp: Math.round(base.hp * stage.enemyHpScale),
      speedMult: base.speedMult,
      dmg: Math.max(5, Math.round(base.dmg * stage.enemyDmgScale)),
    };
  }

  function spawnFighter(
    team: 'player' | 'enemy',
    archetype: FighterComponent['archetype'],
    x: number,
    z: number,
    stage: StreetStageSpec,
  ): Entity {
    const e = world.createEntity();
    const isPlayer = team === 'player';
    const eSpec = isPlayer ? null : getEnemySpec(stage, archetype);
    const baseHp = isPlayer ? 100 : Math.round((eSpec?.hp ?? 58) * config.enemyHpMult);
    const name = isPlayer ? 'Axel' : (eSpec?.name ?? 'Galsia');

    world.addComponent(e, createTransform(x, z));
    world.addComponent(e, createVelocity(0, 0));
    world.addComponent(e, {
      type: 'Role',
      label: isPlayer ? 'axel' : archetype,
      color: isPlayer ? '#F59E0B' : archetype === 'boss' ? stage.palette.bossAccent : '#EF4444',
    });
    world.addComponent(e, {
      type: 'Fighter',
      team,
      archetype,
      name,
      z: clampLaneZ(z),
      y: 0,
      vy: 0,
      facing: isPlayer ? 1 : -1,
      hp: baseHp,
      maxHp: baseHp,
      ghostHp: baseHp,
      action: 'idle',
      attackKind: 'none',
      actionTimer: 0,
      actionDuration: 0,
      hitApplied: false,
      comboStep: 0,
      comboWindow: 0,
      weaponHits: 0,
      walkPhase: 0,
      hitFlash: 0,
      invuln: isPlayer ? 1.2 : 0,
      aiCooldown: 0.4 + world.gameplayRandom.nextFloat() * 0.8,
      telegraph: 0,
      flankSide: world.gameplayRandom.nextFloat() > 0.5 ? 1 : -1,
      squashX: 1,
      squashY: 1,
    });
    return e;
  }

  function clearStageEntities(): void {
    for (const e of [...world.query('StreetProp')]) world.removeEntity(e);
    for (const e of [...world.query('StreetPickup')]) world.removeEntity(e);
    for (const e of [...world.query('FloatText')]) world.removeEntity(e);
    for (const e of [...world.query('Particle')]) world.removeEntity(e);
    for (const e of [...world.query('Fighter')]) {
      const f = world.getMutableComponent(e, 'Fighter');
      if (f && f.team === 'enemy') world.removeEntity(e);
    }
  }

  function populateStage(stage: StreetStageSpec, carryOverPlayer: boolean): void {
    const ss = getStreet();
    const meta = getMeta();
    if (!ss || !meta) return;

    ss.stageIndex = stage.id - 1;
    ss.stageIntroTimer = state === 'title' ? 0 : 2.1;
    ss.stageTransitionTimer = 0;
    ss.cameraX = 0;
    ss.zoneIndex = 0;
    ss.zoneSpawned = [true, false, false];
    ss.zoneCleared = [false, false, false];
    ss.goArrowTimer = 0;
    ss.lastHitEnemyId = 0;
    ss.lastHitTimer = 0;
    meta.wave = stage.id;

    if (carryOverPlayer && playerEntity) {
      const heroT = world.getMutableComponent(playerEntity, 'Transform');
      const heroV = world.getMutableComponent(playerEntity, 'Velocity');
      const hero = world.getMutableComponent(playerEntity, 'Fighter');
      if (heroT) heroT.x = 160;
      if (heroV) { heroV.vx = 0; heroV.vy = 0; }
      if (hero) {
        hero.z = 396;
        hero.y = 0;
        hero.vy = 0;
        hero.facing = 1;
        hero.action = 'idle';
        hero.attackKind = 'none';
        hero.hp = Math.min(hero.maxHp, hero.hp + 40);
        hero.ghostHp = hero.hp;
        hero.invuln = 1.6;
      }
    } else {
      playerEntity = spawnFighter('player', 'hero', 160, 396, stage);
    }

    for (const p of stage.props) {
      spawnProp(p.x, p.z, p.kind, p.drop);
    }

    for (const spec of stage.zones[0].enemies) {
      spawnFighter('enemy', spec.archetype, stage.zones[0].lockX + spec.offsetX, spec.z, stage);
    }
  }

  function initWorld(newSeed: number, stageIdx = selectedStageIndex): void {
    seed = newSeed;
    selectedStageIndex = clampStageIndex(stageIdx);
    unbindJuice?.();
    const created = createStudioWorld(seed);
    world = created.world;
    eventBus = created.eventBus;
    unbindJuice = bindJuiceEventBus(eventBus, vfx, () => ({
      worldSeed: seed,
      tick: world.getMutableComponent(metaEntity, 'MetaState')?.tick ?? 0,
      theme: gameTheme,
    }));
    vfx.reset();
    world.setResource('ScreenConfig', { width: STREET_VIEW_WIDTH, height: STREET_VIEW_HEIGHT });
    world.setResource('GameConfig', { ...config });

    metaEntity = world.createEntity();
    world.addComponent(metaEntity, {
      type: 'MetaState',
      score: 0,
      lives: 3,
      maxLives: 3,
      wave: selectedStageIndex + 1,
      tick: 0,
      outcome: 'none',
      combo: 0,
      secondaryValue: 0,
      enemyDir: 1,
      enemyFireTimer: 0,
      respawnTimer: 0,
      invulnTimer: 0,
      fireCooldown: 0,
      bonusTimer: 0,
      hitstop: 0,
      shake: 0,
      elapsed: 0,
      aiTargetY: 0,
    });

    streetEntity = world.createEntity();
    world.addComponent(streetEntity, {
      type: 'StreetState',
      stageIndex: selectedStageIndex,
      stageIntroTimer: 0,
      stageTransitionTimer: 0,
      cameraX: 0,
      zoneIndex: 0,
      zoneSpawned: [true, false, false],
      zoneCleared: [false, false, false],
      goArrowTimer: 0,
      comboCount: 0,
      comboTimer: 0,
      lastHitEnemyId: 0,
      lastHitTimer: 0,
    });

    populateStage(getStreetStage(selectedStageIndex), false);

    keys.clear();
    justPressed.clear();
  }

  function getMeta(): MetaStateComponent {
    return world.getMutableComponent(metaEntity, 'MetaState')!;
  }

  function getStreet(): StreetStateComponent {
    return world.getMutableComponent(streetEntity, 'StreetState')!;
  }

  function resolveHandles(): void {
    const metas = world.query('MetaState');
    if (metas.length > 0) metaEntity = metas[0];
    const streets = world.query('StreetState');
    if (streets.length > 0) streetEntity = streets[0];
    const fighters = world.query('Fighter');
    playerEntity = fighters.find((e) => world.getMutableComponent(e, 'Fighter')?.team === 'player') ?? 0;
  }

  function startPlayerAttack(hero: FighterComponent, kind: AttackKind): void {
    const spec = getComboAttackSpec(kind, config.damageMult, hero.weaponHits > 0 && kind !== 'special');
    hero.action = 'attack';
    hero.attackKind = kind;
    hero.actionTimer = 0;
    hero.actionDuration = spec.duration;
    hero.hitApplied = false;
    hero.squashX = kind === 'uppercut' ? 0.9 : 1.1;
    hero.squashY = kind === 'uppercut' ? 1.15 : 0.92;
    if (kind === 'special') {
      const cost = computeSpecialHpCost(hero.hp);
      hero.hp = Math.max(1, hero.hp - cost);
      hero.invuln = 0.55;
      eventBus.emit('PlaySFX', { name: 'kick' });
    } else if (kind === 'jump_kick') {
      eventBus.emit('PlaySFX', { name: 'kick' });
    } else if (kind === 'uppercut') {
      eventBus.emit('PlaySFX', { name: 'heavy' });
    } else {
      eventBus.emit('PlaySFX', { name: 'punch' });
    }
  }

  function livingEnemies(): Entity[] {
    return world.query('Fighter').filter((e) => {
      const f = world.getMutableComponent(e, 'Fighter');
      return f && f.team === 'enemy' && f.action !== 'ko';
    });
  }

  function stepSimulation(rawDt: number): void {
    const dt = Math.min(rawDt, 0.05) * config.timeScale;
    const meta = getMeta();
    const ss = getStreet();
    if (!meta || !ss) return;

    meta.tick += 1;
    meta.elapsed += dt;
    vfx.update(Math.min(rawDt, 0.05));
    meta.shake = Math.max(0, meta.shake - rawDt * 2.8);

    // Update float texts & particles even during hitstop for crisp juice
    for (const e of [...world.query('FloatText', 'Transform')]) {
      const ft = world.getMutableComponent(e, 'FloatText');
      const t = world.getMutableComponent(e, 'Transform');
      if (!ft || !t) continue;
      ft.age += rawDt;
      t.y -= 36 * rawDt;
      if (ft.age >= ft.maxAge) world.removeEntity(e);
    }
    updateParticles(world, rawDt * (meta.hitstop > 0 || vfx.getHitstop() > 0 ? 0.35 : 1));

    if (vfx.getHitstop() > 0 && state === 'playing') {
      justPressed.clear();
      return;
    }
    if (meta.hitstop > 0) {
      meta.hitstop = Math.max(0, meta.hitstop - rawDt);
      justPressed.clear();
      return;
    }

    if (ss.stageIntroTimer > 0) ss.stageIntroTimer = Math.max(0, ss.stageIntroTimer - rawDt);
    if (ss.comboTimer > 0) {
      ss.comboTimer -= dt;
      if (ss.comboTimer <= 0) ss.comboCount = 0;
    }
    if (ss.lastHitTimer > 0) ss.lastHitTimer -= dt;
    if (ss.goArrowTimer > 0) ss.goArrowTimer -= dt;

    const stage = getStreetStage(ss.stageIndex);
    const heroT = playerEntity ? world.getMutableComponent(playerEntity, 'Transform') : undefined;
    const heroV = playerEntity ? world.getMutableComponent(playerEntity, 'Velocity') : undefined;
    const hero = playerEntity ? world.getMutableComponent(playerEntity, 'Fighter') : undefined;

    const attract = state === 'title';

    // Handle stage transition countdown between Pantallas 1..9 -> 2..10
    if (!attract && ss.stageTransitionTimer > 0) {
      ss.stageTransitionTimer -= rawDt;
      if (ss.stageTransitionTimer <= 0) {
        const nextStageIdx = ss.stageIndex + 1;
        if (nextStageIdx < STREET_STAGES.length) {
          selectedStageIndex = nextStageIdx;
          clearStageEntities();
          populateStage(getStreetStage(nextStageIdx), true);
        }
      }
      justPressed.clear();
      return;
    }

    // Handle zone & stage progression / spawning
    if (!attract && heroT) {
      const zIdx = ss.zoneIndex;
      const alive = livingEnemies().length;

      if (ss.zoneSpawned[zIdx] && !ss.zoneCleared[zIdx] && alive === 0) {
        ss.zoneCleared[zIdx] = true;
        if (zIdx === stage.zones.length - 1) {
          if (ss.stageIndex >= STREET_STAGES.length - 1) {
            // Beat Sr. X on Pantalla 10 -> Final Victory!
            meta.score += 3000;
            saveBestScore(meta.score);
            meta.outcome = 'victory';
            state = 'gameover';
            eventBus.emit('PlaySFX', { name: 'victory' });
          } else {
            // Advance to next Pantalla!
            meta.score += 1000;
            saveBestScore(meta.score);
            ss.stageTransitionTimer = 1.6;
            ss.goArrowTimer = 0;
            spawnFloatText(heroT.x, hero?.z ?? 360, 48, `¡PANTALLA ${stage.id} SUPERADA!`, '#F59E0B');
            eventBus.emit('PlaySFX', { name: 'victory' });
          }
        } else {
          ss.goArrowTimer = 9;
          eventBus.emit('PlaySFX', { name: 'go' });
        }
      }

      // Advance to next zone when player walks past trigger
      const nextIdx = zIdx + 1;
      if (ss.zoneCleared[zIdx] && nextIdx < stage.zones.length && !ss.zoneSpawned[nextIdx]) {
        if (heroT.x >= stage.zones[nextIdx].triggerX) {
          ss.zoneIndex = nextIdx;
          ss.zoneSpawned[nextIdx] = true;
          ss.goArrowTimer = 0;
          for (const spec of stage.zones[nextIdx].enemies) {
            spawnFighter('enemy', spec.archetype, stage.zones[nextIdx].lockX + spec.offsetX, spec.z, stage);
          }
          spawnFloatText(heroT.x, hero?.z ?? 360, 40, `ZONA ${nextIdx + 1}`, '#F59E0B');
        }
      }
    }

    // Update Hero
    if (hero && heroT && heroV) {
      hero.hitFlash = Math.max(0, hero.hitFlash - rawDt);
      hero.invuln = Math.max(0, hero.invuln - dt);
      hero.comboWindow = Math.max(0, hero.comboWindow - dt);
      hero.ghostHp += (hero.hp - hero.ghostHp) * Math.min(1, rawDt * 4.5);
      hero.squashX += (1 - hero.squashX) * Math.min(1, rawDt * 12);
      hero.squashY += (1 - hero.squashY) * Math.min(1, rawDt * 12);

      if (attract) {
        // Gentle idle shadowboxing pose on title screen
        hero.action = 'idle';
        hero.facing = 1;
      } else {
        const moveLeft = keys.has('ArrowLeft') || keys.has('KeyA');
        const moveRight = keys.has('ArrowRight') || keys.has('KeyD');
        const moveUp = keys.has('ArrowUp') || keys.has('KeyW');
        const moveDown = keys.has('ArrowDown') || keys.has('KeyS');
        const attackEdge = justPressed.has('KeyJ') || justPressed.has('KeyZ') || justPressed.has('Space');
        const jumpEdge = justPressed.has('KeyK') || justPressed.has('KeyX');
        const specialEdge = justPressed.has('KeyL') || justPressed.has('KeyC');

        // Vertical jump physics
        if (hero.y > 0 || hero.vy !== 0) {
          hero.y += hero.vy * dt;
          hero.vy -= GRAVITY * dt;
          if (hero.y <= 0) {
            hero.y = 0;
            hero.vy = 0;
            hero.squashX = 1.18;
            hero.squashY = 0.84;
            if (hero.action === 'jump' || (hero.action === 'attack' && hero.attackKind === 'jump_kick')) {
              hero.action = 'idle';
              hero.attackKind = 'none';
            }
          }
        }

        if (hero.action === 'hurt' || hero.action === 'knockdown') {
          hero.actionTimer += dt;
          heroT.x += heroV.vx * dt;
          heroV.vx *= 0.88;
          if (hero.actionTimer >= hero.actionDuration) {
            hero.action = 'idle';
            heroV.vx = 0;
            hero.invuln = Math.max(hero.invuln, 0.45);
          }
        } else if (hero.action === 'attack') {
          hero.actionTimer += dt;
          const spec = getComboAttackSpec(
            hero.attackKind === 'none' ? 'jab' : (hero.attackKind as AttackKind),
            config.damageMult,
            hero.weaponHits > 0 && hero.attackKind !== 'special',
          );

          // Air control during jump kick
          if (hero.attackKind === 'jump_kick') {
            heroT.x += heroV.vx * dt;
          }

          // Active strike check
          if (!hero.hitApplied && hero.actionTimer >= 0.04 && hero.actionTimer <= spec.activeTime + 0.08) {
            const symmetric = hero.attackKind === 'special';
            let struckSomething = false;

            for (const eid of livingEnemies()) {
              const et = world.getMutableComponent(eid, 'Transform');
              const ev = world.getMutableComponent(eid, 'Velocity');
              const ef = world.getMutableComponent(eid, 'Fighter');
              if (!et || !ev || !ef) continue;

              const hit = checkBeatEmUpHit(
                { x: heroT.x, z: hero.z, y: hero.y, reachX: spec.reachX, depthZ: spec.depthZ, heightY: 74, facing: hero.facing },
                { x: et.x, z: ef.z, y: ef.y, radiusX: ef.archetype === 'boss' ? 28 : 20, heightY: 82 },
                symmetric,
              );

              if (hit) {
                struckSomething = true;
                ef.hp -= spec.damage;
                ef.hitFlash = 0.08;
                ef.telegraph = 0;
                ef.squashX = 0.86;
                ef.squashY = 1.14;
                const pushDir = symmetric ? (et.x >= heroT.x ? 1 : -1) : hero.facing;
                ev.vx = pushDir * spec.knockbackX * (ef.archetype === 'boss' ? 0.45 : 1);
                ef.actionTimer = 0;

                ss.comboCount += 1;
                ss.comboTimer = 2.6;
                ss.lastHitEnemyId = eid;
                ss.lastHitTimer = 4.2;
                meta.score += spec.damage * 4;
                saveBestScore(meta.score);

                spawnParticles(world, et.x, ef.z - ef.y - 44, '#FDE68A', 8, 60, 220, 0.32);
                spawnFloatText(et.x, ef.z, ef.y, `${spec.damage}`, hero.attackKind === 'uppercut' ? '#F59E0B' : '#F8FAFC');

                if (ef.hp <= 0) {
                  ef.hp = 0;
                  ef.action = 'ko';
                  ef.actionDuration = 0.9;
                  ef.vy = 260;
                  ev.vx = pushDir * 240;
                  meta.score += ef.archetype === 'boss' ? 1000 : ef.archetype === 'donovan' ? 300 : 150;
                  saveBestScore(meta.score);
                  eventBus.emit('PlaySFX', { name: 'ko' });
                  emitJuice(ef.archetype === 'boss' ? 'boss_defeat' : 'explosion_large', et.x - ss.cameraX, ef.z - ef.y - 44, {
                    entityId: eid,
                    label: ef.archetype === 'boss' ? 'JEFE K.O.' : 'K.O.',
                    scale: ef.archetype === 'boss' ? 1.25 : 1.0,
                  });
                } else if (spec.launchY > 0 && ef.archetype !== 'boss') {
                  ef.action = 'knockdown';
                  ef.actionDuration = 0.72;
                  ef.vy = spec.launchY;
                  emitJuice('boss_hit', et.x - ss.cameraX, ef.z - ef.y - 44, { entityId: eid, colorOverride: '#F59E0B' });
                  eventBus.emit('PlaySFX', { name: 'heavy' });
                } else {
                  ef.action = 'hurt';
                  ef.actionDuration = 0.24;
                  emitJuice('impact', et.x - ss.cameraX, ef.z - ef.y - 44, { entityId: eid, colorOverride: '#FDE68A' });
                  eventBus.emit('PlaySFX', { name: 'hit' });
                }
              }
            }

            // Hit breakable street props
            for (const pid of [...world.query('StreetProp', 'Transform')]) {
              const pt = world.getMutableComponent(pid, 'Transform');
              const prop = world.getMutableComponent(pid, 'StreetProp');
              if (!pt || !prop) continue;
              const hit = checkBeatEmUpHit(
                { x: heroT.x, z: hero.z, y: hero.y, reachX: spec.reachX, depthZ: spec.depthZ + 8, heightY: 60, facing: hero.facing },
                { x: pt.x, z: prop.z, y: 0, radiusX: 22, heightY: 50 },
                symmetric,
              );
              if (hit) {
                struckSomething = true;
                prop.hp -= spec.damage;
                prop.hitFlash = 0.09;
                emitJuice(prop.hp <= 0 ? 'explosion_small' : 'impact', pt.x - ss.cameraX, prop.z - 22, {
                  entityId: pid,
                  colorOverride: prop.kind === 'crate' ? '#D97706' : '#94A3B8',
                });
                eventBus.emit('PlaySFX', { name: 'hit' });
                if (prop.hp <= 0) {
                  if (prop.drop !== 'none') spawnPickup(pt.x, prop.z, prop.drop);
                  world.removeEntity(pid);
                  meta.score += 100;
                  saveBestScore(meta.score);
                }
              }
            }

            if (struckSomething) {
              hero.hitApplied = true;
              if (hero.weaponHits > 0 && hero.attackKind !== 'special') {
                hero.weaponHits = Math.max(0, hero.weaponHits - 1);
              }
            }
          }

          if (hero.actionTimer >= hero.actionDuration) {
            hero.action = hero.y > 0 ? 'jump' : 'idle';
            hero.attackKind = 'none';
            if (hero.comboStep > 0 && hero.comboStep < 3) {
              hero.comboWindow = 0.48;
            }
          }
        } else {
          // Free movement / Jump / Start Attack
          if (specialEdge) {
            startPlayerAttack(hero, 'special');
          } else if (attackEdge && hero.y > 0) {
            startPlayerAttack(hero, 'jump_kick');
          } else if (attackEdge) {
            hero.comboStep = nextComboStep(hero.comboStep, hero.comboWindow > 0);
            const kind: AttackKind = hero.comboStep === 1 ? 'jab' : hero.comboStep === 2 ? 'cross' : 'uppercut';
            startPlayerAttack(hero, kind);
          } else if (jumpEdge && hero.y <= 0) {
            hero.vy = 470;
            hero.y = 1;
            hero.action = 'jump';
            hero.squashX = 0.85;
            hero.squashY = 1.18;
            eventBus.emit('PlaySFX', { name: 'kick' });
          } else {
            const dx = (moveRight ? 1 : 0) - (moveLeft ? 1 : 0);
            const dz = (moveDown ? 1 : 0) - (moveUp ? 1 : 0);
            const len = dx !== 0 && dz !== 0 ? Math.SQRT1_2 : 1;
            const speed = config.playerSpeed;
            heroV.vx = dx * len * speed;
            heroV.vy = dz * len * speed * 0.72;
            heroT.x += heroV.vx * dt;
            hero.z = clampLaneZ(hero.z + heroV.vy * dt);
            if (dx !== 0) hero.facing = dx > 0 ? 1 : -1;
            if (hero.y <= 0) {
              if (dx !== 0 || dz !== 0) {
                hero.action = 'walk';
                hero.walkPhase += dt * 11;
              } else {
                hero.action = 'idle';
              }
            }
          }
        }

        // Clamp hero X within active camera bounds
        const zInfo = stage.zones[ss.zoneIndex];
        const minX = ss.zoneCleared[ss.zoneIndex] ? ss.cameraX + 24 : zInfo.lockX + 24;
        const maxX = ss.zoneCleared[ss.zoneIndex]
          ? STREET_WORLD_WIDTH - 28
          : zInfo.lockX + STREET_VIEW_WIDTH - 28;
        heroT.x = Math.max(minX, Math.min(maxX, heroT.x));

        // Update camera smoothly
        const lockMin = zInfo.lockX;
        const lockMax = ss.zoneCleared[ss.zoneIndex]
          ? STREET_WORLD_WIDTH - STREET_VIEW_WIDTH
          : zInfo.lockX;
        ss.cameraX = computeCameraTarget(heroT.x, ss.cameraX, lockMin, lockMax);
      }
    }

    // Update Pickups & player collection
    for (const pid of [...world.query('StreetPickup', 'Transform')]) {
      const pt = world.getMutableComponent(pid, 'Transform');
      const pk = world.getMutableComponent(pid, 'StreetPickup');
      if (!pt || !pk) continue;
      pk.bobPhase += dt;
      if (pk.y > 0 || pk.vy !== 0) {
        pk.y += pk.vy * dt;
        pk.vy -= GRAVITY * 0.85 * dt;
        if (pk.y <= 0) { pk.y = 0; pk.vy = 0; }
      }
      if (!attract && hero && heroT) {
        if (Math.abs(pt.x - heroT.x) < 34 && Math.abs(pk.z - hero.z) < 28 && hero.y < 30) {
          if (pk.kind === 'chicken') {
            hero.hp = Math.min(hero.maxHp, hero.hp + 45);
            spawnFloatText(pt.x, pk.z, 20, '+45 HP', '#10B981');
          } else if (pk.kind === 'pipe') {
            hero.weaponHits = 14;
            spawnFloatText(pt.x, pk.z, 20, 'TUBERÍA', '#CBD5E1');
          } else {
            meta.score += 500;
            saveBestScore(meta.score);
            spawnFloatText(pt.x, pk.z, 20, '+500', '#FDE68A');
          }
          emitJuice('powerup', pt.x - ss.cameraX, pk.z - 20, { entityId: pid });
          eventBus.emit('PlaySFX', { name: 'pickup' });
          world.removeEntity(pid);
        }
      }
    }

    // Update Props hit flash
    for (const pid of world.query('StreetProp')) {
      const prop = world.getMutableComponent(pid, 'StreetProp');
      if (prop && prop.hitFlash > 0) prop.hitFlash = Math.max(0, prop.hitFlash - rawDt);
    }

    // Update Enemy AI with fair attack token pool (max 2 attacking/telegraphing at once)
    const enemies = world.query('Fighter').filter((e) => world.getMutableComponent(e, 'Fighter')?.team === 'enemy');
    let activeTokens = 0;
    for (const eid of enemies) {
      const f = world.getMutableComponent(eid, 'Fighter');
      if (f && (f.telegraph > 0 || f.action === 'attack')) activeTokens += 1;
    }

    for (const eid of [...enemies]) {
      const et = world.getMutableComponent(eid, 'Transform');
      const ev = world.getMutableComponent(eid, 'Velocity');
      const ef = world.getMutableComponent(eid, 'Fighter');
      if (!et || !ev || !ef) continue;

      ef.hitFlash = Math.max(0, ef.hitFlash - rawDt);
      ef.ghostHp += (ef.hp - ef.ghostHp) * Math.min(1, rawDt * 4);
      ef.squashX += (1 - ef.squashX) * Math.min(1, rawDt * 12);
      ef.squashY += (1 - ef.squashY) * Math.min(1, rawDt * 12);

      // Gravity for launched/KO enemies
      if (ef.y > 0 || ef.vy !== 0) {
        ef.y += ef.vy * dt;
        ef.vy -= GRAVITY * dt;
        if (ef.y <= 0) {
          ef.y = 0;
          ef.vy = 0;
          spawnParticles(world, et.x, ef.z, '#94A3B8', 4, 25, 90, 0.25);
        }
      }

      if (ef.action === 'ko') {
        ef.actionTimer += dt;
        et.x += ev.vx * dt;
        ev.vx *= 0.9;
        if (ef.actionTimer >= ef.actionDuration) world.removeEntity(eid);
        continue;
      }

      if (ef.action === 'hurt' || ef.action === 'knockdown') {
        ef.actionTimer += dt;
        et.x += ev.vx * dt;
        ev.vx *= 0.88;
        if (ef.actionTimer >= ef.actionDuration && ef.y <= 0) {
          ef.action = 'idle';
          ev.vx = 0;
        }
        continue;
      }

      if (attract || !hero || !heroT) {
        ef.action = 'idle';
        continue;
      }

      ef.aiCooldown = Math.max(0, ef.aiCooldown - dt);
      const specMeta = getEnemySpec(stage, ef.archetype);
      const dx = heroT.x - et.x;
      const dz = hero.z - ef.z;
      ef.facing = dx >= 0 ? 1 : -1;

      if (ef.telegraph > 0) {
        ef.telegraph -= dt;
        ef.action = 'idle';
        if (ef.telegraph <= 0) {
          ef.action = 'attack';
          ef.attackKind = ef.archetype === 'boss' ? 'boss_cleave' : ef.archetype === 'signal' ? 'enemy_kick' : 'enemy_punch';
          ef.actionTimer = 0;
          ef.actionDuration = ef.archetype === 'boss' ? 0.42 : 0.34;
          ef.hitApplied = false;
        }
        continue;
      }

      if (ef.action === 'attack') {
        ef.actionTimer += dt;
        if (!ef.hitApplied && ef.actionTimer >= 0.08 && ef.actionTimer <= 0.22) {
          const reach = ef.archetype === 'boss' ? 76 : ef.archetype === 'signal' ? 62 : 52;
          const hit = checkBeatEmUpHit(
            { x: et.x, z: ef.z, y: ef.y, reachX: reach, depthZ: 28, heightY: 70, facing: ef.facing },
            { x: heroT.x, z: hero.z, y: hero.y, radiusX: 18, heightY: 74 },
          );
          if (hit && hero.invuln <= 0) {
            ef.hitApplied = true;
            hero.hp -= specMeta.dmg;
            hero.hitFlash = 0.1;
            hero.action = 'hurt';
            hero.actionTimer = 0;
            hero.actionDuration = 0.22;
            hero.comboStep = 0;
            if (heroV) heroV.vx = ef.facing * 120;
            ss.comboCount = 0;
            emitJuice('player_hit', heroT.x - ss.cameraX, hero.z - 42, { entityId: playerEntity, colorOverride: '#F43F5E' });
            spawnFloatText(heroT.x, hero.z, hero.y, `-${specMeta.dmg}`, '#F43F5E');
            eventBus.emit('PlaySFX', { name: 'hurt' });

            if (hero.hp <= 0) {
              meta.lives -= 1;
              if (meta.lives <= 0) {
                hero.hp = 0;
                meta.outcome = 'defeat';
                state = 'gameover';
                eventBus.emit('PlaySFX', { name: 'gameover' });
              } else {
                hero.hp = hero.maxHp;
                hero.ghostHp = hero.maxHp;
                hero.invuln = 2.2;
                spawnFloatText(heroT.x, hero.z, 30, '¡OTRA VIDA!', '#F59E0B');
              }
            }
          }
        }
        if (ef.actionTimer >= ef.actionDuration) {
          ef.action = 'idle';
          ef.attackKind = 'none';
          ef.aiCooldown = ef.archetype === 'boss' ? 0.65 : 0.9 + world.gameplayRandom.nextFloat() * 0.6;
        }
        continue;
      }

      // Flanking approach target + soft enemy separation so thugs do not stack
      const desiredOffset = ef.archetype === 'boss' ? 62 : ef.archetype === 'signal' ? 56 : 50;
      const sideSign = ef.flankSide >= 0 ? 1 : -1;
      const targetX = heroT.x + sideSign * desiredOffset;
      const targetZ = clampLaneZ(hero.z + (ef.archetype === 'signal' ? sideSign * 10 : 0));
      let steerX = targetX - et.x;
      let steerZ = targetZ - ef.z;
      for (const otherId of enemies) {
        if (otherId === eid) continue;
        const ot = world.getMutableComponent(otherId, 'Transform');
        const of = world.getMutableComponent(otherId, 'Fighter');
        if (!ot || !of || of.action === 'ko') continue;
        const ox = et.x - ot.x;
        const oz = ef.z - of.z;
        const od = Math.hypot(ox, oz);
        if (od > 0.01 && od < 52) {
          const push = (52 - od) * 1.4;
          steerX += (ox / od) * push;
          steerZ += (oz / od) * push;
        }
      }
      const distX = Math.abs(dx);
      const distZ = Math.abs(dz);

      if (distX <= desiredOffset + 22 && distZ <= 24 && ef.aiCooldown <= 0 && activeTokens < 2) {
        ef.telegraph = ef.archetype === 'boss' ? 0.48 : 0.42;
        activeTokens += 1;
        ef.action = 'idle';
      } else {
        const spd = config.enemySpeed * specMeta.speedMult;
        const mag = Math.hypot(steerX, steerZ) || 1;
        et.x += (steerX / mag) * spd * dt;
        ef.z = clampLaneZ(ef.z + (steerZ / mag) * spd * 0.72 * dt);
        ef.action = 'walk';
        ef.walkPhase += dt * (ef.archetype === 'signal' ? 12 : 9);
      }
    }

    justPressed.clear();
  }

  initWorld(initialSeed, selectedStageIndex);

  return {
    gameId: 'streets',
    get seed() { return seed; },
    worldWidth: STREET_VIEW_WIDTH,
    worldHeight: STREET_VIEW_HEIGHT,
    start() {
      state = 'playing';
      initWorld(seed, selectedStageIndex);
      eventBus.emit('PlaySFX', { name: 'start' });
    },
    pause() {
      if (state === 'playing') {
        state = 'paused';
        keys.clear();
        justPressed.clear();
        eventBus.emit('PlaySFX', { name: 'pause' });
      }
    },
    resume() {
      if (state === 'paused') state = 'playing';
    },
    restart(newSeed?: number) {
      state = 'playing';
      initWorld(newSeed ?? seed, selectedStageIndex);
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
      const prevStage = selectedStageIndex;
      config = { ...config, ...patch };
      world.setResource('GameConfig', { ...config });
      if (typeof patch.startStage === 'number') {
        const nextIdx = clampStageIndex(patch.startStage - 1);
        if (nextIdx !== prevStage || patch.forceStage === 1) {
          selectedStageIndex = nextIdx;
          initWorld(seed, nextIdx);
          if (state === 'gameover') state = 'playing';
          eventBus.emit('PlaySFX', { name: 'go' });
        }
      }
    },
    getConfig() { return { ...config, startStage: selectedStageIndex + 1 }; },
    spawnExtra() {
      const ss = getStreet();
      const stage = getActiveStage();
      const rng = world.gameplayRandom;
      const arch = rng.nextFloat() < 0.25 ? 'donovan' : rng.nextFloat() < 0.6 ? 'signal' : 'galsia';
      const sx = (ss?.cameraX ?? 0) + STREET_VIEW_WIDTH - 90;
      const sz = LANE_MIN_Z + 24 + rng.nextFloat() * (LANE_MAX_Z - LANE_MIN_Z - 48);
      spawnFighter('enemy', arch, sx, sz, stage);
      eventBus.emit('PlaySFX', { name: 'go' });
    },
    captureSnapshot(label?: string): SnapshotRecord {
      return makeSnapshotRecord(world, 'streets', getMeta()?.tick ?? 0, label);
    },
    restoreSnapshot(record: SnapshotRecord) {
      restoreWorldFromSnapshot(world, record);
      resolveHandles();
      const ss = getStreet();
      if (ss) selectedStageIndex = clampStageIndex(ss.stageIndex);
      if (getMeta()?.outcome === 'none' && state === 'gameover') state = 'paused';
      eventBus.emit('PlaySFX', { name: 'powerup' });
    },
    getHudSnapshot(includeEntities = false): HudSnapshot {
      const meta = getMeta();
      const ss = getStreet();
      const stage = getStreetStage(ss?.stageIndex ?? selectedStageIndex);
      return {
        state,
        score: meta?.score ?? 0,
        bestScore,
        lives: meta?.lives ?? 0,
        maxLives: meta?.maxLives ?? 3,
        wave: (ss?.zoneIndex ?? 0) + 1,
        tick: meta?.tick ?? 0,
        entityCount: world.getAllEntities().length,
        outcome: meta?.outcome ?? 'none',
        secondaryLabel: 'Enemigos',
        secondaryValue: String(livingEnemies().length),
        stageIndex: stage.id,
        stageName: stage.name,
        totalStages: STREET_STAGES.length,
        entities: includeEntities ? collectEntitySummaries(world) : [],
      };
    },
    renderFrame(ctx: CanvasRenderingContext2D) {
      if (state === 'playing' || state === 'title') {
        stepSimulation(1 / 60);
      } else {
        vfx.update(1 / 60);
      }
      const meta = getMeta();
      const ss = getStreet();
      if (!meta || !ss) return;
      const shake = vfx.getShakeOffset();
      ctx.save();
      if (shake.x !== 0 || shake.y !== 0) {
        ctx.translate(shake.x, shake.y);
      }
      renderStreetWorld(
        ctx,
        world,
        meta,
        ss,
        playerEntity,
        state === 'playing' || state === 'paused',
        getStreetStage(ss.stageIndex),
      );
      vfx.renderAmbient(ctx, STREET_VIEW_WIDTH, STREET_VIEW_HEIGHT, vfxProfile);
      vfx.renderWorldEffects(ctx);
      ctx.restore();
      vfx.renderScreenPostFx(ctx, STREET_VIEW_WIDTH, STREET_VIEW_HEIGHT, vfxProfile);
    },
    handleKeyDown(code: string) {
      if (!keys.has(code)) justPressed.add(code);
      keys.add(code);
    },
    handleKeyUp(code: string) {
      keys.delete(code);
    },
    handlePointerMove() {},
    clearInputs() {
      keys.clear();
      justPressed.clear();
    },
    triggerJuice(eventId) {
      emitJuice(eventId, STREET_VIEW_WIDTH * 0.5, STREET_VIEW_HEIGHT * 0.5, {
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
