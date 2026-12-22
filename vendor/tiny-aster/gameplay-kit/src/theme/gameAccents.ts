import { colors, semanticColors } from './colors';
import type { Theme, GameVisualProfile, ThemeEffects } from '@tiny-aster/core';
import { createVisualTheme, VisualTheme } from './VisualTheme';

/** hex (#RRGGBB) + alpha -> rgba() string. Pure helper (sin deps de rendering). */
function hexToRgba(hex: string, alpha: number): string {
  const cleanHex = hex.replace('#', '');
  const r = parseInt(cleanHex.substring(0, 2), 16);
  const g = parseInt(cleanHex.substring(2, 4), 16);
  const b = parseInt(cleanHex.substring(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(2)})`;
}

/**
 * Paleta Echo Runner ("The Archive"). Datos puros duplicados desde las
 * utilidades de rendering compartidas de la app para no arrastrar
 * utilidades de rendering (Skia/Canvas) a gameplay-kit. Mantener en sync si cambia.
 */
const DEFAULT_ECHO_PALETTE = {
  restorationCyan: colors.cyan, restorationCyanGlow: hexToRgba(colors.cyan, 0.4),
  restorationCyanFade: hexToRgba(colors.cyan, 0.08), restorationGold: colors.gold,
  restorationGoldGlow: hexToRgba(colors.gold, 0.5), restorationWhite: colors.white,
  corruptionCrimson: colors.pink, corruptionCrimsonGlow: hexToRgba(colors.pink, 0.4),
  corruptionAmber: colors.orange, corruptionPurple: colors.purple,
  corruptionPurpleGlow: hexToRgba(colors.purple, 0.4), archiveVoidDark: '#060913',
  archiveSlate: colors.slate, archiveBorderDark: colors.borderDark,
  archiveBorderLight: colors.borderLight, archiveGridLine: hexToRgba(colors.cyan, 0.05),
  archiveGridLineSecondary: hexToRgba(colors.purple, 0.03), archiveDataStream: hexToRgba(colors.pink, 0.06),
  archiveNodeActive: colors.green, archiveNodeInactive: colors.red,
  watcher: colors.blue, shadowColor: hexToRgba(colors.surface, 0.4),
} as const;

/**
 * Mapeo de paletas de juego a tokens de color existentes.
 *
 * IMPORTANTE: Todas las claves deben existir en colors.ts
 */
export const GAME_ACCENTS = {
  asteroids: {
    primary: 'orange' as const,
    secondary: 'white' as const,
    accent: 'red' as const,
  },
  'space-invaders': {
    primary: 'green' as const,
    secondary: 'yellow' as const,
    accent: 'magentaHot' as const,
  },
  'flappy-bird': {
    primary: 'pink' as const,
    secondary: 'cyan' as const,
    accent: 'gold' as const,
  },
  pong: {
    primary: 'white' as const,
    secondary: 'green' as const,
    accent: 'magentaHot' as const,
  },
  platformer: {
    primary: 'cyan' as const,
    secondary: 'gold' as const,
    accent: 'pink' as const,
  },
  echorunner: {
    primary: 'cyan' as const,
    secondary: 'gold' as const,
    accent: 'pink' as const,
  },
  hitandrun: {
    primary: 'cyan' as const,
    secondary: 'gold' as const,
    accent: 'pink' as const,
  },
  geometrywars: {
    primary: 'cyan' as const,
    secondary: 'gold' as const,
    accent: 'pink' as const,
  },
  arkanoid: {
    primary: 'cyan' as const,
    secondary: 'yellow' as const,
    accent: 'pink' as const,
  },
  frogger: {
    primary: 'green' as const,
    secondary: 'cyan' as const,
    accent: 'pink' as const,
  },
  racing: {
    primary: 'cyan' as const,
    secondary: 'gold' as const,
    accent: 'pink' as const,
  },
  outrun: {
    primary: 'cyan' as const,
    secondary: 'magentaHot' as const,
    accent: 'pink' as const,
  },
  'vertical-shmup': {
    primary: 'cyan' as const,
    secondary: 'purple' as const,
    accent: 'pink' as const,
  },
  campaign: {
    primary: 'cyan' as const,
    secondary: 'gold' as const,
    accent: 'green' as const,
  },
  'tower-defense': {
    primary: 'cyan' as const,
    secondary: 'gold' as const,
    accent: 'orange' as const,
  },
  galaxian: {
    primary: 'cyan' as const,
    secondary: 'gold' as const,
    accent: 'pink' as const,
  },
  centipede: {
    primary: 'green' as const,
    secondary: 'amber' as const,
    accent: 'red' as const,
  },
} as const;

export type GameKey = keyof typeof GAME_ACCENTS;

export function getGameAccentColors(game: GameKey) {
  const accentKeys = GAME_ACCENTS[game] ?? GAME_ACCENTS.campaign;
  return {
    primary: colors[accentKeys.primary],
    secondary: colors[accentKeys.secondary],
    accent: colors[accentKeys.accent],
  };
}

export function createThemeFromGameAccents(game: GameKey, customTheme?: Partial<Theme>): Theme {
  const accentColors = getGameAccentColors(game);

  const defaultVfxProfiles: Partial<Record<GameKey, GameVisualProfile>> = {
    pong: {
      starDensity: 0.2,
      starSpeed: 0.0,
      ambientGlow: 0.2,
      particleShape: "circle",
      backgroundLayers: ["starfield"],
    },
    asteroids: {
      starDensity: 1.0,
      starSpeed: 1.0,
      ambientGlow: 0.4,
      particleShape: "shard",
      backgroundLayers: ["starfield", "distant_asteroid_belt"],
    },
    'space-invaders': {
      starDensity: 0.8,
      starSpeed: 0.2,
      ambientGlow: 0.3,
      particleShape: "polygon",
      backgroundLayers: ["starfield", "distant_space_station"],
    },
    geometrywars: {
      starDensity: 0.1,
      starSpeed: 0.1,
      ambientGlow: 0.1,
      particleShape: "polygon",
      backgroundLayers: ["diffuse_milky_way"],
    },
    'flappy-bird': {
      starDensity: 0.8,
      starSpeed: 1.5,
      ambientGlow: 0.5,
      planetProfile: "purple",
      particleShape: "circle",
      backgroundLayers: ["starfield", "drifting_nebula", "ringing_planet"],
    },
    platformer: {
      starDensity: 0.8,
      starSpeed: 0.4,
      ambientGlow: 0.4,
      particleShape: "circle",
      backgroundLayers: ["starfield", "distant_space_station"],
    },
    echorunner: {
      starDensity: 0.8,
      starSpeed: 0.4,
      ambientGlow: 0.4,
      particleShape: "shard",
      backgroundLayers: ["echo_bg", "grid", "data_pillars"],
    },
    hitandrun: {
      starDensity: 0.8,
      starSpeed: 0.4,
      ambientGlow: 0.4,
      particleShape: "shard",
      backgroundLayers: ["hit_run_procedural_backdrop"],
    },
    arkanoid: {
      starDensity: 0.5,
      starSpeed: 0.2,
      ambientGlow: 0.3,
      particleShape: "circle",
      backgroundLayers: ["starfield"],
    },
    frogger: {
      starDensity: 0.3,
      starSpeed: 0.1,
      ambientGlow: 0.2,
      particleShape: "circle",
      backgroundLayers: ["starfield"],
    },
    racing: {
      starDensity: 0.1,
      starSpeed: 0.0,
      ambientGlow: 0.3,
      particleShape: "circle",
      backgroundLayers: [],
    },
    outrun: {
      starDensity: 0.1,
      starSpeed: 0.0,
      ambientGlow: 0.3,
      particleShape: "circle",
      backgroundLayers: [],
    },
    campaign: {
      starDensity: 0.8,
      starSpeed: 0.8,
      ambientGlow: 0.5,
      particleShape: "circle",
      backgroundLayers: ["starfield", "drifting_nebula"],
    },
  };

  const defaultVfx = defaultVfxProfiles[game];

  const defaultEffects: ThemeEffects = {
    scanlineColor: "rgba(0, 0, 0, 0.15)",
    scanlineSpacing: 2,
    vignetteInnerColor: "rgba(0, 0, 0, 0)",
    vignetteOuterColor: "rgba(0, 0, 0, 0.75)",
    ambientGlow: defaultVfx?.ambientGlow ?? 0.3,
  };

  const defaultColorMap: Record<string, string> = {
    // System & HUD
    system: semanticColors.system,
    warning: semanticColors.warning,
    success: semanticColors.success,
    danger: semanticColors.danger,

    // Entities
    primary: accentColors.primary,
    secondary: accentColors.secondary,
    accent: accentColors.accent,
    player: accentColors.primary,
    "player-ship": accentColors.primary,
    bullet: accentColors.secondary,
    "player-bullet": accentColors.secondary,
    enemy: accentColors.accent,
    asteroid: accentColors.accent,
    "small-asteroid": accentColors.accent,
    "medium-asteroid": accentColors.accent,
    "large-asteroid": accentColors.accent,
    boss: accentColors.accent,
    shield: accentColors.primary,

    // Asteroids role tokens
    thrustFlame: colors.orangeDark,
    spark: colors.gold,
    hitFlash: colors.white,
    bulletTrail: colors.green,
    bulletCore: colors.white,
    overlay: colors.overlay,
    border: colors.border,
    ufo: colors.cyan,
    ball: accentColors.primary,
    paddle: accentColors.primary,
    left: accentColors.primary,
    right: accentColors.primary,
    bird: accentColors.primary,
    pipe: accentColors.accent,
    ground: accentColors.secondary,
    invader_commander: accentColors.accent,
    invader_scout: accentColors.secondary,
    commander: accentColors.accent,
    scout: accentColors.secondary,
    brick: accentColors.accent,
    frogger: accentColors.primary,
    car: accentColors.secondary,
    truck: accentColors.accent,
    log: accentColors.secondary,
    turtle: accentColors.secondary,
    "track-wall": accentColors.accent,

    // Environment & Post-FX
    road: "#121218",
    sky_top: "#000005",
    sky_bottom: "#0a0e27",
    terrain: "#0f172a",
    horizon: "#00f0ff",
    grid: "rgba(0, 240, 255, 0.15)",
    vignette: "rgba(0, 0, 0, 0.75)",
    scanline: "rgba(0, 0, 0, 0.15)",
    glow: "rgba(0, 240, 255, 0.25)",
    ambient: "rgba(10, 14, 39, 0.5)",

    // Frogger role tokens
    home_slot: "#00AA44",
    home_slot_occupied: "#39FF14",
    water: "#051C33",
    water_grid: "rgba(0, 243, 255, 0.15)",
    frogger_grass: "#0B2B16",
    frogger_road: "#121218",

    // Tower Defense role tokens
    tower_basic: "#4fc3f7",
    tower_basic_accent: "#81d4fa",
    tower_sniper: "#ab47bc",
    tower_sniper_accent: "#ce93d8",
    tower_rapid: "#66bb6a",
    tower_rapid_accent: "#a5d6a7",
    tower_frost: "#4dd0e1",
    tower_frost_accent: "#b2ebf2",
    tower_base_bg: "#1a2332",
    creep_grunt: "#ff7043",
    creep_grunt_stroke: "#ffab91",
    creep_fast: "#29b6f6",
    creep_fast_stroke: "#81d4fa",
    creep_tank: "#8d6e63",
    creep_tank_stroke: "#bcaaa4",
    creep_boss: "#c62828",
    creep_boss_stroke: "#ef9a9a",
    creep_slowed: "#80deea",
    creep_slowed_stroke: "#e0f7fa",
    tower_projectile: "#ffee58",
    tower_projectile_frost: "#4dd0e1",

    // Platformer role tokens
    goal: "#fbbf24",
    tile_slate: "#1e293b",
    tile_border: "#334155",
    tile_cyan: "#00f0ff",
    tile_gold: "#fbbf24",
    tile_danger: "#ef4444",

    // Outrun role tokens
    outrun_car: "#e63946",
    outrun_hud_bg: "rgba(15, 23, 42, 0.85)",
    outrun_hud_accent: "#00f0ff",
    outrun_grass_light: "#10b981",
    outrun_grass_dark: "#047857",
    outrun_rumble_white: "#f8fafc",
    outrun_rumble_red: "#ef4444",
    outrun_lane: "#f8fafc",
    outrun_road_dark: "#334155",
    outrun_road_light: "#475569",

    // Hit & Run role tokens
    hitrun_pavement: "#1e293b",
    hitrun_lane: "#334155",
    hitrun_shoulder: "#0f172a",
    hitrun_building_a: "#0f172a",
    hitrun_building_b: "#1e293b",
    hitrun_window_glow: "#00f0ff",

    // Racing role tokens
    racing_asphalt: "#1e293b",
    racing_grass: "#065f46",
    racing_kerb_red: "#ef4444",
    racing_kerb_white: "#f8fafc",
    racing_line: "#f8fafc",

    // Centipede role tokens
    soil: "#0A0F1C",
    playerZone: "#0F182B",
    hairline: "#1F2D47",
    mushroomA: "#2DD4BF",
    mushroomB: "#8B7CF6",
    stem: "#1E2A3C",
    lobeOff: "#15283A",
    centipedeHead: "#FF4D5E",
    centipedeBody: "#FF8A5B",
    centipedeShine: "rgba(255, 201, 168, 0.6)",
    centipedeLegs: "#FFB38A",
    amber: "#FFC24B",
    toxin: "#FF5FA2",
    centipedePlayer: "#E6FBFF",
    playerAccent: "#7CF3FF",
    hudText: "#E8F1F2",
    hudMuted: "#6F819E",

    // Echo Runner "The Archive" role tokens
    ...DEFAULT_ECHO_PALETTE,
    sentinel: "#a855f7",
    hopper: "#10b981",
    watcher: "#3b82f6",
    charger: "#ff0055",
    fragment: "#00f0ff",
    core: "#fbbf24",
    node: "#10b981",

    // Vertical Shmup ("Fantasía aérea anime") role tokens
    shmup_sky_deep: "#14294F",
    shmup_sky_mid: "#3477B8",
    shmup_sky_light: "#8FD6F5",
    shmup_cloud_shadow: "#777FBE",
    shmup_cloud_light: "#FFF4E6",
    shmup_foliage_deep: "#235A58",
    shmup_foliage_mid: "#4BAA91",
    shmup_foliage_light: "#A4E5B6",
    shmup_blossom: "#F5A6D2",
    shmup_architecture: "#394A70",
    shmup_gold_sunlight: "#FFD18A",
    shmup_player_primary: "#55E8FF",
    shmup_player_core: "#F3FCFF",
    shmup_player_secondary: "#3F8DFF",
    shmup_enemy_primary: "#302B72",
    shmup_enemy_accent: "#F25DBB",
    shmup_bullet_warm: "#FF6B65",
    shmup_bullet_hot: "#FFAA45",
    shmup_bullet_special: "#FF4FBF",
    shmup_warning: "#FFD166",
    shmup_pickup: "#76F7C5",
  };

  const visualTheme: VisualTheme = createVisualTheme(
    accentColors.primary,
    accentColors.secondary,
    accentColors.accent,
    { particleShape: defaultVfx?.particleShape }
  );

  return {
    conceptPack: customTheme?.conceptPack,
    spriteMap: { ...customTheme?.spriteMap },
    colorMap: { ...defaultColorMap, ...customTheme?.colorMap },
    effects: { ...defaultEffects, ...customTheme?.effects },
    lore: { ...customTheme?.lore },
    vfxProfile: customTheme?.vfxProfile
      ? { ...defaultVfx, ...customTheme.vfxProfile }
      : defaultVfx,
    visualTheme: customTheme?.visualTheme ?? visualTheme,
  };
}
