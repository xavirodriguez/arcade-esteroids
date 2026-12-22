import { IAudioPlayer } from "./IAudioPlayer";
import { SoundBank } from "./SoundBank";
import type { AudioAssetDefinition, AudioPlayOptions } from "./AudioTypes";

export type {
  AudioAssetDefinition,
  AudioAssetSource,
  AudioPlayOptions,
  LoopPlayOptions,
} from "./AudioTypes";

/**
 * Default audio presets applying game feel parameters (cooldowns, pitch variation, default volume) by event key.
 * @public
 */
export const DEFAULT_AUDIO_PRESETS: Record<string, AudioPlayOptions> = {
  // High-frequency combat actions -\> pitch variation & cooldowns
  shoot: { pitchRange: 0.05, cooldownMs: 60, volume: 0.8 },
  shoot_enemy: { pitchRange: 0.05, cooldownMs: 80, volume: 0.7 },
  hit: { pitchRange: 0.06, cooldownMs: 40, volume: 0.8 },
  hit_critical: { pitchRange: 0.04, volume: 1.0 },
  explosion_small: { pitchRange: 0.06, cooldownMs: 50, volume: 0.85 },
  explosion_large: { pitchRange: 0.03, volume: 1.0 },
  explosion: { pitchRange: 0.06, cooldownMs: 50, volume: 0.85 },
  explosion2: { pitchRange: 0.03, volume: 1.0 },
  shield_hit: { pitchRange: 0.04, volume: 0.7 },
  shield_break: { pitchRange: 0.02, volume: 0.9 },
  parry: { pitchRange: 0.03, volume: 0.95 },
  reload: { volume: 0.7 },
  cooldown_ready: { volume: 0.8 },

  // Movement
  thrust_loop: { volume: 0.5 },
  dash: { pitchRange: 0.05, volume: 0.8 },
  jump: { pitchRange: 0.04, volume: 0.75 },
  land: { pitchRange: 0.04, volume: 0.7 },
  land_heavy: { pitchRange: 0.03, volume: 0.9 },
  flap: { pitchRange: 0.06, cooldownMs: 70, volume: 0.75 },
  bounce: { pitchRange: 0.05, cooldownMs: 30, volume: 0.8 },
  stomp: { pitchRange: 0.05, cooldownMs: 40, volume: 0.85 },
  wrap: { pitchRange: 0.04, volume: 0.8 },
  spin_charge: { volume: 0.8 },
  wall_slide: { volume: 0.6 },
  glide_loop: { volume: 0.5 },

  // Racing
  engine_idle: { volume: 0.4, playbackRate: 1.0 },
  engine_rev: { pitchRange: 0.08, volume: 0.7, cooldownMs: 200 },
  skid_loop: { volume: 0.5 },
  nitro_boost: { pitchRange: 0.05, volume: 0.85 },
  gear_shift: { pitchRange: 0.04, volume: 0.8, cooldownMs: 150 },

  // Progression
  score: { pitchRange: 0.03, cooldownMs: 50, volume: 0.75 },
  collectible_pickup: { pitchRange: 0.04, volume: 0.85 },
  powerup_pickup: { pitchRange: 0.02, volume: 0.9 },
  powerup_expire: { volume: 0.7 },
  pickup_generic: { cooldownMs: 120, volume: 0.8 },
  combo_up: { pitchRange: 0.03, volume: 0.85 },
  combo_break: { volume: 0.8 },
  achievement_unlock: { volume: 0.95 },

  // Onboarding
  onboarding_pop: { cooldownMs: 100, volume: 0.45 },
  onboarding_success: { pitchRange: 0.02, cooldownMs: 500, volume: 0.75 },
  onboarding_fanfare: { volume: 0.95, cooldownMs: 3000 },

  // UI / Stingers
  menu_select: { cooldownMs: 30, volume: 0.6 },
  menu_confirm: { volume: 0.7 },
  wave_start: { volume: 0.85 },
  boss_incoming: { volume: 0.9 },
  game_over: { volume: 0.9 },

  // Racing
  car_crash: { pitchRange: 0.06, volume: 1.0, cooldownMs: 300 },
  car_scrape: { pitchRange: 0.05, volume: 0.7, cooldownMs: 100 },
  car_explosion: { pitchRange: 0.03, volume: 1.0, cooldownMs: 500 },
  race_countdown: { volume: 0.9 },
  race_go: { volume: 1.0 },
  checkpoint: { pitchRange: 0.03, volume: 0.85 },

  // Vertical Shmup cues (ST-101A) — kit SFX only, no FM/soundtrack
  shmup_shot: { pitchRange: 0.05, cooldownMs: 70, volume: 0.75 },
  shmup_death: { pitchRange: 0.03, volume: 1.0, cooldownMs: 1000 },
  shmup_graze: { pitchRange: 0.12, cooldownMs: 50, volume: 0.55 },
  shmup_bomb: { pitchRange: 0.03, volume: 1.0, cooldownMs: 500 },
  shmup_deathbomb: { pitchRange: 0.04, volume: 0.95, cooldownMs: 200 },
  shmup_extend: { pitchRange: 0.03, volume: 0.95, cooldownMs: 1000 },
  shmup_warning: { volume: 0.9, cooldownMs: 2000 },
  shmup_stage_clear: { volume: 0.95, cooldownMs: 2000 },
  // Extra audio pack
  launch: { pitchRange: 0.03, cooldownMs: 80, volume: 0.8 },
  level_up: { pitchRange: 0.02, cooldownMs: 500, volume: 0.9 },
  pulse: { pitchRange: 0.05, cooldownMs: 100, volume: 0.75 },
  drown: { pitchRange: 0.04, cooldownMs: 300, volume: 0.9 },
  goal: { pitchRange: 0.03, cooldownMs: 200, volume: 0.9 },
  item_pickup: { pitchRange: 0.04, cooldownMs: 60, volume: 0.85 },
  wave_clear: { pitchRange: 0.03, cooldownMs: 300, volume: 0.9 },
  emp_blast: { pitchRange: 0.03, cooldownMs: 500, volume: 1.0 },
  level_complete: { pitchRange: 0.02, cooldownMs: 1000, volume: 0.95 },
  ai_overtake: { pitchRange: 0.06, cooldownMs: 200, volume: 0.75 },
  ai_crash: { pitchRange: 0.05, cooldownMs: 300, volume: 0.8 },
  // Racing extra pack
  car_hit_car: { pitchRange: 0.05, cooldownMs: 80, volume: 0.85 },
  car_hit_wall: { pitchRange: 0.05, cooldownMs: 80, volume: 0.9 },
  car_scrape_wall: { volume: 0.5 },
  off_track_grass: { volume: 0.4 },
  surface_change: { pitchRange: 0.04, cooldownMs: 200, volume: 0.7 },
  lap_complete: { pitchRange: 0.03, cooldownMs: 500, volume: 0.9 },
  best_lap: { pitchRange: 0.02, cooldownMs: 1000, volume: 0.95 },
  final_lap: { pitchRange: 0.03, cooldownMs: 500, volume: 0.9 },
  race_finished: { volume: 0.95, cooldownMs: 2000 },
  position_up: { pitchRange: 0.04, cooldownMs: 100, volume: 0.7 },
  position_down: { pitchRange: 0.04, cooldownMs: 100, volume: 0.7 },
  countdown_beep: { volume: 0.8, cooldownMs: 200 },
  engine_start: { volume: 0.8 },
  engine_stop: { volume: 0.7 },
  turbo_activate: { pitchRange: 0.05, cooldownMs: 300, volume: 0.9 },
};

/**
 * Resolves playback options for an audio event by merging default presets with custom payload options.
 *
 * @param eventName - Identifier of the sound effect event.
 * @param payloadOptions - Optional explicit playback options provided with event payload.
 * @returns Combined AudioPlayOptions.
 * @public
 */
export function resolveAudioOptions(
  eventName: string,
  payloadOptions?: Record<string, unknown>
): AudioPlayOptions {
  const preset = DEFAULT_AUDIO_PRESETS[eventName] || {};
  return {
    ...preset,
    ...(payloadOptions as AudioPlayOptions)
  };
}

/**
 * Shared audio asset manifest mapping standard arcade audio events to high-quality WAV audio assets.
 * @public
 */
export const SHARED_AUDIO_MANIFEST: AudioAssetDefinition[] = [
  // Combat
  { id: "shoot", path: "/assets/audio/combat/shoot.wav" },
  { id: "shoot_enemy", path: "/assets/audio/combat/shoot_enemy.wav" },
  { id: "hit", path: "/assets/audio/combat/hit.wav" },
  { id: "hit_critical", path: "/assets/audio/combat/hit_critical.wav" },
  { id: "explosion_small", path: "/assets/audio/combat/explosion_small.wav" },
  { id: "explosion_large", path: "/assets/audio/combat/explosion_large.wav" },
  { id: "explosion", path: "/assets/audio/combat/explosion_small.wav" },
  { id: "explosion2", path: "/assets/audio/combat/explosion_large.wav" },
  { id: "shield_hit", path: "/assets/audio/combat/shield_hit.wav" },
  { id: "shield_break", path: "/assets/audio/combat/shield_break.wav" },
  { id: "parry", path: "/assets/audio/combat/parry.wav" },
  { id: "reload", path: "/assets/audio/combat/reload.wav" },
  { id: "cooldown_ready", path: "/assets/audio/combat/cooldown_ready.wav" },

  // Racing
  { id: "car_crash", path: "/assets/audio/combat/car_crash.wav" },
  { id: "car_scrape", path: "/assets/audio/combat/car_scrape.wav" },
  { id: "car_explosion", path: "/assets/audio/combat/car_explosion.wav" },

  // Movement
  { id: "thrust_loop", path: "/assets/audio/movement/thrust_loop.wav" },
  { id: "dash", path: "/assets/audio/movement/dash.wav" },
  { id: "jump", path: "/assets/audio/movement/jump.wav" },
  { id: "land", path: "/assets/audio/movement/land.wav" },
  { id: "land_heavy", path: "/assets/audio/movement/land_heavy.wav" },
  { id: "flap", path: "/assets/audio/movement/flap.wav" },
  { id: "bounce", path: "/assets/audio/movement/bounce.wav" },
  { id: "stomp", path: "/assets/audio/movement/bounce.wav" },
  { id: "wrap", path: "/assets/audio/movement/wrap.wav" },
  { id: "spin_charge", path: "/assets/audio/movement/spin_charge.wav" },
  { id: "wall_slide", path: "/assets/audio/movement/wall_slide.wav" },
  { id: "glide_loop", path: "/assets/audio/movement/glide_loop.wav" },

  // Racing
  { id: "engine_idle", path: "/assets/audio/movement/engine_idle.wav" },
  { id: "engine_rev", path: "/assets/audio/movement/engine_rev.wav" },
  { id: "skid_loop", path: "/assets/audio/movement/skid_loop.wav" },
  { id: "nitro_boost", path: "/assets/audio/movement/nitro_boost.wav" },
  { id: "gear_shift", path: "/assets/audio/movement/gear_shift.wav" },

  // Progression
  { id: "score", path: "/assets/audio/progression/score.wav" },
  { id: "collectible_pickup", path: "/assets/audio/progression/collectible_pickup.wav" },
  { id: "powerup_pickup", path: "/assets/audio/progression/powerup_pickup.wav" },
  { id: "powerup_expire", path: "/assets/audio/progression/powerup_expire.wav" },
  { id: "pickup_generic", path: "/assets/audio/progression/pickup_generic.wav" },
  { id: "combo_up", path: "/assets/audio/progression/combo_up.wav" },
  { id: "combo_break", path: "/assets/audio/progression/combo_break.wav" },
  { id: "achievement_unlock", path: "/assets/audio/progression/achievement_unlock.wav" },

  // Onboarding
  { id: "onboarding_pop", path: "/assets/audio/onboarding/pop.wav" },
  { id: "onboarding_success", path: "/assets/audio/onboarding/success.wav" },
  { id: "onboarding_fanfare", path: "/assets/audio/onboarding/fanfare.wav" },

  // UI
  { id: "menu_select", path: "/assets/audio/ui/menu_select.wav" },
  { id: "menu_confirm", path: "/assets/audio/ui/menu_confirm.wav" },
  { id: "wave_start", path: "/assets/audio/ui/wave_start.wav" },
  { id: "boss_incoming", path: "/assets/audio/ui/boss_incoming.wav" },
  { id: "game_over", path: "/assets/audio/ui/game_over.wav" },

  // Racing
  { id: "race_countdown", path: "/assets/audio/ui/race_countdown.wav" },
  { id: "race_go", path: "/assets/audio/ui/race_go.wav" },
  { id: "checkpoint", path: "/assets/audio/ui/checkpoint.wav" },

  // Vertical Shmup cues (ST-101A) — kit SFX only, no FM/soundtrack
  { id: "shmup_shot", path: "/assets/audio/shmup/combat/shmup_shot.wav" },
  { id: "shmup_death", path: "/assets/audio/shmup/combat/shmup_death.wav" },
  { id: "shmup_graze", path: "/assets/audio/shmup/progression/shmup_graze.wav" },
  { id: "shmup_bomb", path: "/assets/audio/shmup/combat/shmup_bomb.wav" },
  { id: "shmup_deathbomb", path: "/assets/audio/shmup/combat/shmup_deathbomb.wav" },
  { id: "shmup_extend", path: "/assets/audio/shmup/progression/shmup_extend.wav" },
  { id: "shmup_warning", path: "/assets/audio/shmup/ui/shmup_warning.wav" },
  { id: "shmup_stage_clear", path: "/assets/audio/shmup/ui/shmup_stage_clear.wav" },

  // Extra audio pack
  { id: "launch", path: "/assets/audio/movement/launch.wav" },
  { id: "pulse", path: "/assets/audio/movement/pulse.wav" },
  { id: "drown", path: "/assets/audio/movement/drown.wav" },
  { id: "level_up", path: "/assets/audio/progression/level_up.wav" },
  { id: "goal", path: "/assets/audio/progression/goal.wav" },
  { id: "item_pickup", path: "/assets/audio/progression/item_pickup.wav" },
  { id: "emp_blast", path: "/assets/audio/combat/emp_blast.wav" },
  { id: "wave_clear", path: "/assets/audio/ui/wave_clear.wav" },
  { id: "level_complete", path: "/assets/audio/ui/level_complete.wav" },

  { id: "ai_overtake", path: "/assets/audio/movement/ai_overtake.wav" },
  { id: "ai_crash", path: "/assets/audio/combat/ai_crash.wav" },
  // Racing extra pack
  { id: "car_hit_car", path: "/assets/audio/combat/car_hit_car.wav" },
  { id: "car_hit_wall", path: "/assets/audio/combat/car_hit_wall.wav" },
  { id: "car_scrape_wall", path: "/assets/audio/combat/car_scrape_wall.wav" },
  { id: "off_track_grass", path: "/assets/audio/movement/off_track_grass.wav" },
  { id: "surface_change", path: "/assets/audio/movement/surface_change.wav" },
  { id: "engine_start", path: "/assets/audio/movement/engine_start.wav" },
  { id: "engine_stop", path: "/assets/audio/movement/engine_stop.wav" },
  { id: "turbo_activate", path: "/assets/audio/movement/turbo_activate.wav" },
  { id: "lap_complete", path: "/assets/audio/progression/lap_complete.wav" },
  { id: "best_lap", path: "/assets/audio/progression/best_lap.wav" },
  { id: "position_up", path: "/assets/audio/ui/position_up.wav" },
  { id: "position_down", path: "/assets/audio/ui/position_down.wav" },
  { id: "countdown_beep", path: "/assets/audio/ui/countdown_beep.wav" },
  { id: "final_lap", path: "/assets/audio/ui/final_lap.wav" },
  { id: "race_finished", path: "/assets/audio/ui/race_finished.wav" },

  // Atmosphere / BGM
  { id: "dark_atmosphere", path: "/assets/audio/dark-atmosphere.wav" },
  { id: "ambient_loop", path: "/assets/audio/ambient_loop.wav" },
  { id: "pad_chords", path: "/assets/audio/pad-chords.wav" }
];

/**
 * Preloads all shared audio manifest assets into the provided audio player.
 *
 * @param audio - Target audio player instance implementing `IAudioPlayer`.
 * @returns A promise that resolves when all shared sound effects are preloaded.
 * @public
 */
let sharedSoundBankInstance: SoundBank | null = null;

export function getSharedSoundBank(): SoundBank {
  if (!sharedSoundBankInstance) {
    sharedSoundBankInstance = new SoundBank({
      maxGlobalVoices: 16,
      maxCueVoices: 4,
    });
  }
  return sharedSoundBankInstance;
}

export async function preloadSharedAudioManifest(audio: IAudioPlayer): Promise<void> {
  if (!audio) return;
  const timeoutMs = 2500;
  const timeoutPromise = new Promise<void>((resolve) => setTimeout(resolve, timeoutMs));
  const loadPromise = Promise.all(
    SHARED_AUDIO_MANIFEST.map((asset) =>
      audio.loadSFX(asset.id, asset.path).catch((err) => {
        console.warn(`[Audio] Failed to preload asset "${asset.id}":`, err);
      })
    )
  );
  await Promise.race([loadPromise, timeoutPromise]);
}
