/**
 * Pure, deterministic 2.5D belt-scrolling beat 'em up rules
 * for Furia Urbana (Streets of Rage 2 inspired).
 */

export const STREET_WORLD_WIDTH = 2280;
export const STREET_VIEW_WIDTH = 800;
export const STREET_VIEW_HEIGHT = 540;
export const LANE_MIN_Z = 286;
export const LANE_MAX_Z = 502;
export const GRAVITY = 1040;

export type AttackKind = 'jab' | 'cross' | 'uppercut' | 'jump_kick' | 'special';

export interface Hitbox3D {
  x: number;
  z: number;
  y: number;
  reachX: number;
  depthZ: number;
  heightY: number;
  facing: 1 | -1;
}

export interface TargetHurtbox3D {
  x: number;
  z: number;
  y: number;
  radiusX: number;
  heightY: number;
}

export function clampLaneZ(z: number): number {
  if (z < LANE_MIN_Z) return LANE_MIN_Z;
  if (z > LANE_MAX_Z) return LANE_MAX_Z;
  return z;
}

/**
 * Checks if a 2.5D melee strike hits a target standing near the same depth lane.
 */
export function checkBeatEmUpHit(hitbox: Hitbox3D, target: TargetHurtbox3D, symmetric = false): boolean {
  const dz = Math.abs(hitbox.z - target.z);
  if (dz > hitbox.depthZ) return false;

  // Vertical overlap check
  const strikeMinY = hitbox.y - 20;
  const strikeMaxY = hitbox.y + hitbox.heightY;
  const targetMinY = target.y;
  const targetMaxY = target.y + target.heightY;
  if (strikeMaxY < targetMinY || strikeMinY > targetMaxY) return false;

  const dx = target.x - hitbox.x;
  if (symmetric) {
    return Math.abs(dx) <= hitbox.reachX + target.radiusX;
  }

  if (hitbox.facing === 1) {
    return dx >= -16 && dx <= hitbox.reachX + target.radiusX;
  }
  return dx <= 16 && dx >= -(hitbox.reachX + target.radiusX);
}

/**
 * Maps sequential attack step (1 -> 2 -> 3) to combo move parameters.
 */
export function getComboAttackSpec(
  kind: AttackKind,
  damageMult = 1,
  hasWeapon = false,
): {
  damage: number;
  reachX: number;
  depthZ: number;
  knockbackX: number;
  launchY: number;
  hitstop: number;
  shake: number;
  activeTime: number;
  duration: number;
} {
  const weaponBonus = hasWeapon ? 1.45 : 1;
  const reachBonus = hasWeapon ? 26 : 0;

  switch (kind) {
    case 'jab':
      return {
        damage: Math.round(12 * damageMult * weaponBonus),
        reachX: 54 + reachBonus,
        depthZ: 28,
        knockbackX: 70,
        launchY: 0,
        hitstop: 0.025,
        shake: 0.12,
        activeTime: 0.09,
        duration: 0.21,
      };
    case 'cross':
      return {
        damage: Math.round(16 * damageMult * weaponBonus),
        reachX: 60 + reachBonus,
        depthZ: 30,
        knockbackX: 110,
        launchY: 0,
        hitstop: 0.035,
        shake: 0.2,
        activeTime: 0.11,
        duration: 0.24,
      };
    case 'uppercut':
      return {
        damage: Math.round(28 * damageMult * weaponBonus),
        reachX: 68 + reachBonus,
        depthZ: 36,
        knockbackX: 280,
        launchY: 290,
        hitstop: 0.06,
        shake: 0.45,
        activeTime: 0.15,
        duration: 0.36,
      };
    case 'jump_kick':
      return {
        damage: Math.round(22 * damageMult * weaponBonus),
        reachX: 64 + reachBonus * 0.5,
        depthZ: 34,
        knockbackX: 220,
        launchY: 210,
        hitstop: 0.045,
        shake: 0.32,
        activeTime: 0.22,
        duration: 0.32,
      };
    case 'special':
      return {
        damage: Math.round(32 * damageMult),
        reachX: 88,
        depthZ: 56,
        knockbackX: 330,
        launchY: 320,
        hitstop: 0.065,
        shake: 0.55,
        activeTime: 0.24,
        duration: 0.46,
      };
  }
}

export function nextComboStep(currentStep: number, comboWindowOpen: boolean): 1 | 2 | 3 {
  if (!comboWindowOpen) return 1;
  if (currentStep === 1) return 2;
  if (currentStep === 2) return 3;
  return 1;
}

export function computeCameraTarget(
  playerX: number,
  currentCamX: number,
  lockedMinX: number,
  lockedMaxX: number,
  viewWidth = STREET_VIEW_WIDTH,
  worldWidth = STREET_WORLD_WIDTH,
): number {
  const desired = playerX - viewWidth * 0.38;
  const maxWorld = Math.max(0, worldWidth - viewWidth);
  const clamped = Math.max(
    lockedMinX,
    Math.min(lockedMaxX, Math.max(0, Math.min(maxWorld, desired))),
  );
  // Smooth lerp toward desired position
  return currentCamX + (clamped - currentCamX) * 0.14;
}

export function computeSpecialHpCost(currentHp: number): number {
  if (currentHp <= 16) return 0;
  return 8;
}

export function sortEntitiesByDepth<T extends { z: number; id: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => (a.z !== b.z ? a.z - b.z : a.id - b.id));
}
