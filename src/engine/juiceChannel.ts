import type { EventBus } from '@tiny-aster/core';
import type { GameId } from './types';
import {
  JuiceOrchestrator,
  JUICE_INTENSITY_PROFILES,
  VISUAL_THEME_PACKS,
  type JuiceEventId,
  type VisualThemePack,
} from './sharedVisuals';
import { VFX_PROFILES, type VfxEngine } from './vfxEngine';

export type JuiceIntensity = 'subtle' | 'balanced' | 'intense';

export const JUICE_EVENT_NAME = 'JuiceEvent' as const;
export const JUICE_INTENSITY_STORAGE_KEY = 'tiny-aster-juice-intensity-v1';
export const JUICE_INTENSITY_ORDER: JuiceIntensity[] = ['subtle', 'balanced', 'intense'];

export interface JuiceEventPayload {
  eventId: JuiceEventId;
  x: number;
  y: number;
  entityId?: number;
  tick?: number;
  colorOverride?: string;
  label?: string;
  scale?: number;
  theme?: VisualThemePack;
}

export interface JuiceBusContext {
  worldSeed: number;
  tick: number;
  theme: VisualThemePack;
}

const VALID_INTENSITIES = new Set<JuiceIntensity>(JUICE_INTENSITY_ORDER);

let memoryIntensity: JuiceIntensity | null = null;
const intensityListeners = new Set<(value: JuiceIntensity) => void>();

export function isJuiceIntensity(value: unknown): value is JuiceIntensity {
  return typeof value === 'string' && VALID_INTENSITIES.has(value as JuiceIntensity);
}

export function loadJuiceIntensity(): JuiceIntensity {
  if (memoryIntensity !== null) return memoryIntensity;
  try {
    if (typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem(JUICE_INTENSITY_STORAGE_KEY);
      if (isJuiceIntensity(stored)) {
        memoryIntensity = stored;
        return stored;
      }
    }
  } catch {
    // ignore storage errors
  }
  memoryIntensity = 'balanced';
  return memoryIntensity;
}

export function saveJuiceIntensity(value: JuiceIntensity): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(JUICE_INTENSITY_STORAGE_KEY, value);
    }
  } catch {
    // ignore storage errors
  }
}

export function getJuiceIntensity(): JuiceIntensity {
  return loadJuiceIntensity();
}

export function setJuiceIntensity(value: JuiceIntensity): void {
  memoryIntensity = value;
  saveJuiceIntensity(value);
  for (const listener of intensityListeners) {
    listener(value);
  }
}

export function subscribeJuiceIntensity(listener: (value: JuiceIntensity) => void): () => void {
  intensityListeners.add(listener);
  return () => {
    intensityListeners.delete(listener);
  };
}

export function getJuiceIntensityLabel(value: JuiceIntensity): string {
  return JUICE_INTENSITY_PROFILES[value].label;
}

/**
 * Pure deterministic 32-bit hash combining world seed, entity ID, tick, and
 * semantic event name. Keeps VFX completely reproducible without consuming
 * world.gameplayRandom or altering ECS snapshot hashes.
 */
export function deriveJuiceVisualSeed(
  worldSeed: number,
  entityId: number | undefined,
  tick: number | undefined,
  eventId: JuiceEventId,
): number {
  let h = (worldSeed ^ 0x811c9dc5) >>> 0;
  h = Math.imul(h ^ ((entityId ?? 0) >>> 0), 0x01000193) >>> 0;
  h = Math.imul(h ^ ((tick ?? 0) >>> 0), 0x01000193) >>> 0;
  for (let i = 0; i < eventId.length; i++) {
    h = Math.imul(h ^ eventId.charCodeAt(i), 0x01000193) >>> 0;
  }
  // Final avalanche mix (Murmur3 fmix32)
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return (h >>> 0) || 1;
}

/**
 * Builds a VisualThemePack matching any studio game's VFX_PROFILES entry.
 * Preserves organicStyle so painterly games (Shogun, Flappy Bird) stay clean.
 */
export function buildThemePackFromGameProfile(gameId: GameId): VisualThemePack {
  const p = VFX_PROFILES[gameId];
  const organic = Boolean(p.organicStyle);
  const base = organic ? VISUAL_THEME_PACKS['sumi-e'] : VISUAL_THEME_PACKS['neon-classic'];
  return {
    ...base,
    label: gameId,
    organic,
    accent: p.accent,
    secondary: p.secondary,
    shipStroke: p.secondary,
    crystalColor: p.secondary,
    volatileColor: p.accent,
    laserColor: p.accent,
    scanlineAlpha: p.scanlineAlpha,
  };
}

/**
 * Maps legacy SFX names emitted by catalog games to semantic JuiceEventIds.
 */
export function mapSfxToJuiceEvent(sfxName: string): JuiceEventId | null {
  switch (sfxName) {
    case 'explosion':
    case 'ko':
      return 'explosion_large';
    case 'crash':
    case 'hurt':
      return 'player_hit';
    case 'heavy':
      return 'boss_hit';
    case 'hit':
      return 'impact';
    case 'powerup':
    case 'pickup':
      return 'powerup';
    case 'victory':
      return 'level_clear';
    case 'score':
      return 'combo_up';
    default:
      return null;
  }
}

/**
 * Subscribes a typed EventBus listener that routes every 'JuiceEvent' message
 * through JuiceOrchestrator using the current global intensity profile and
 * deterministic per-entity visual seeds.
 */
export function bindJuiceEventBus(
  eventBus: EventBus,
  vfx: VfxEngine,
  getContext: () => JuiceBusContext,
): () => void {
  const orchestrator = new JuiceOrchestrator(vfx);
  const handler = (rawPayload: unknown) => {
    const payload = rawPayload as JuiceEventPayload | undefined;
    if (!payload || !payload.eventId) return;
    const ctx = getContext();
    const theme = payload.theme ?? ctx.theme;
    const visualSeed = deriveJuiceVisualSeed(
      ctx.worldSeed,
      payload.entityId,
      payload.tick ?? ctx.tick,
      payload.eventId,
    );
    orchestrator.dispatch(payload.eventId, payload.x, payload.y, theme, {
      colorOverride: payload.colorOverride,
      label: payload.label,
      scale: payload.scale,
      intensity: getJuiceIntensity(),
      visualSeed,
    });
  };
  const unsubscribe = eventBus.on(JUICE_EVENT_NAME, handler);
  return () => {
    if (typeof unsubscribe === 'function') {
      unsubscribe();
    } else if (typeof eventBus.off === 'function') {
      eventBus.off(JUICE_EVENT_NAME, handler);
    }
  };
}
