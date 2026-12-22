/**
 * Shared leaf types for procedural and catalog-driven VFX primitives.
 *
 * Kept free of runtime orchestrator or renderer dependencies so `VFXEffectIR`,
 * `PixelFxProceduralVFX`, `VFXVisualLabModel`, and `JuiceOrchestrator` can share
 * primitive identities without circular imports.
 */

export type SharedVFXPrimitiveName =
  | "shockwave"
  | "shield_bubble"
  | "thruster_flame"
  | "laser_beam"
  | "singularity"
  | "comet_trail"
  | "hologram_glitch"
  | "floating_text"
  | "screen_border_glow"
  | "warp_lines"
  | "pixelfx_impact"
  | "pixelfx_hitstun"
  | "pixelfx_stagger"
  | "pixelfx_slash"
  | "pixelfx_explosion"
  | "pixelfx_dust"
  | "pixelfx_pickup"
  | "pixelfx_muzzle"
  | "pixelfx_shield_crack"
  | "pixelfx_ink_burst"
  | "pixelfx_paddle_impact"
  | "pixelfx_brick_shatter"
  | "pixelfx_flap_gust"
  | "pixelfx_hop"
  | "pixelfx_phase_dash"
  | "pixelfx_ricochet"
  | "pixelfx_charge"
  | "pixelfx_shield_pulse"
  | "pixelfx_parry"
  | "pixelfx_perfect_block"
  | "pixelfx_critical_hit"
  | "pixelfx_projectile_deflection"
  | "pixelfx_guard_break"
  | "pixelfx_armor_break"
  | "pixelfx_combo_finisher"
  | "pixelfx_target_warning"
  | "pixelfx_teleport"
  | "pixelfx_surface_skid"
  | "pixelfx_mechanical_motion"
  | "pixelfx_heal"
  | "pixelfx_poison"
  | "pixelfx_burn"
  | "pixelfx_frost"
  | "pixelfx_electric"
  | "pixelfx_bleed"
  | "pixelfx_buff"
  | "pixelfx_debuff"
  | "pixelfx_spawn"
  | "pixelfx_death"
  | "pixelfx_nova"
  | "pixelfx_vortex"
  | "pixelfx_meteor"
  | "pixelfx_rift"
  | "pixelfx_arc_chain"
  | "pixelfx_gravity_well"
  | "pixelfx_blade_dance"
  | "pixelfx_seismic_wave"
  | "pixelfx_soul_reap"
  | "pixelfx_time_warp"
  | "pixelfx_prism_burst"
  | "pixelfx_sonic_boom"
  | "pixelfx_magnetic_surge"
  | "pixelfx_plasma_orbit"
  | "pixelfx_solar_flare"
  | "pixelfx_crystal_bloom"
  | "pixelfx_pulse_lance"
  | "pixelfx_echo_shatter"
  | "pixelfx_tidal_wave"
  | "pixelfx_phase_collapse"
  | "pixelfx_ember_cascade"
  | "pixelfx_frost_lattice"
  | "pixelfx_thorn_eruption"
  | "pixelfx_thunderclap"
  | "pixelfx_rune_ward"
  | "pixelfx_verdant_growth"
  | "pixelfx_venom_miasma"
  | "pixelfx_sand_devour"
  | "pixelfx_hydro_surge"
  | "pixelfx_wind_shear"
  | "pixelfx_eclipse_veil"
  | "pixelfx_starfall"
  | "pixelfx_comet_shower"
  | "pixelfx_dimensional_gate"
  | "pixelfx_afterimage_dash"
  | "pixelfx_beam_lattice"
  | "pixelfx_chain_reaction"
  | "pixelfx_shrapnel_fan"
  | "pixelfx_magma_fissure"
  | "pixelfx_aurora_ribbon";

/** Semantic color roles reserved for layered PixelFX compositions. */
export type PixelFxPaletteRole = "core" | "highlight" | "body" | "accent";

export interface PixelFxPalette {
  readonly core: string;
  readonly highlight: string;
  readonly body: string;
  readonly accent: string;
}

export interface MutablePixelFxPalette {
  core: string;
  highlight: string;
  body: string;
  accent: string;
}

/** Declarative layer metadata; progress is sampled from the owning effect's TTL. */
export interface PixelFxLayer {
  readonly role: PixelFxPaletteRole;
  readonly delay: number;
  readonly duration: number;
  readonly opacity: number;
}
