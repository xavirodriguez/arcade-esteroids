/**
 * Pure, deterministic OutRun-style pseudo-3D road projection,
 * medieval Japanese sumi-e biome definitions, and pursuit physics
 * for Senda del Samurái.
 */

export const SHOGUN_VIEW_WIDTH = 800;
export const SHOGUN_VIEW_HEIGHT = 540;
export const SHOGUN_SEG_LENGTH = 200;
export const SHOGUN_ROAD_HALF_WIDTH = 1050;
export const SHOGUN_CAMERA_HEIGHT = 1040;
export const SHOGUN_CAMERA_DEPTH = 0.84;
export const SHOGUN_DRAW_DISTANCE = 135;
export const SHOGUN_TOTAL_SEGMENTS = 960; // ~192,000 world units (~3.8 km chase)

export type ShogunBiomeId = 'forest' | 'river' | 'cliff' | 'mountain';
export type ShogunMood = 'shrine' | 'bay' | 'storm' | 'night';

export type RoadsidePropKind =
  | 'pine'
  | 'bonsai_pine'
  | 'cedar'
  | 'banner_blue'
  | 'banner_gold'
  | 'banner_red'
  | 'banner_green'
  | 'lantern'
  | 'hanging_lantern'
  | 'lantern_string'
  | 'stele'
  | 'house'
  | 'machiya'
  | 'temple_pavilion'
  | 'pagoda'
  | 'sailboat'
  | 'bamboo'
  | 'rock'
  | 'torii'
  | 'hinoki_torii';

export interface ShogunBiomeSpec {
  id: ShogunBiomeId;
  mood: ShogunMood;
  index: number;
  name: string;
  kanji: string;
  subtitle: string;
  startSeg: number;
  endSeg: number;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  mountainFar: string;
  mountainMid: string;
  mountainNear: string;
  grassLight: string;
  grassDark: string;
  roadLight: string;
  roadDark: string;
  rumbleLight: string;
  rumbleDark: string;
  accent: string;
  fogColor: string;
  fogAlpha: number;
  rainIntensity: number; // 0..1
  isNight: boolean;
  sunColor: string;
  rimLight: string;
  inkColor: string;
}

export const SHOGUN_BIOMES: ShogunBiomeSpec[] = [
  {
    id: 'forest',
    mood: 'shrine',
    index: 0,
    name: 'Bosque de Cedros',
    kanji: '杉林',
    subtitle: 'Santuario ancestral bajo lluvia',
    startSeg: 0,
    endSeg: 239,
    // Inspired by giant ancient cedars & weathered natural hinoki cypress torii
    skyTop: '#3E484A',
    skyMid: '#7C8684',
    skyHorizon: '#CFD4CB',
    mountainFar: '#9AA49F',
    mountainMid: '#68736C',
    mountainNear: '#404A42',
    grassLight: '#586752',
    grassDark: '#4B5946',
    roadLight: '#9A9B90',
    roadDark: '#828479',
    rumbleLight: '#5C5B53',
    rumbleDark: '#B3B0A0',
    accent: '#A8261E',
    fogColor: '#C9CEC4',
    fogAlpha: 0.42,
    rainIntensity: 0.48,
    isNight: false,
    sunColor: 'rgba(235, 230, 212, 0.2)',
    rimLight: 'rgba(218, 228, 224, 0.35)',
    inkColor: '#1E1C18',
  },
  {
    id: 'river',
    mood: 'bay',
    index: 1,
    name: 'Bahía del Templo',
    kanji: '海寺',
    subtitle: 'Castillo costero y estanque',
    startSeg: 240,
    endSeg: 479,
    // Inspired by coastal castle bay (vermilion sun, sailboats) & stormy temple pond
    skyTop: '#E5DCC8',
    skyMid: '#D8CDB5',
    skyHorizon: '#C5CECB',
    mountainFar: '#8D9CA1',
    mountainMid: '#61747B',
    mountainNear: '#3D5056',
    grassLight: '#52737D',
    grassDark: '#44636D',
    roadLight: '#D3C9B3',
    roadDark: '#BCB29A',
    rumbleLight: '#52463A',
    rumbleDark: '#89745B',
    accent: '#B5382A',
    fogColor: '#C7CECA',
    fogAlpha: 0.38,
    rainIntensity: 0.32,
    isNight: false,
    sunColor: 'rgba(181, 62, 46, 0.72)',
    rimLight: 'rgba(238, 216, 184, 0.38)',
    inkColor: '#211E19',
  },
  {
    id: 'cliff',
    mood: 'storm',
    index: 2,
    name: 'Paso de la Tormenta',
    kanji: '嵐嶺',
    subtitle: 'Granito, lluvia y arrozales',
    startSeg: 480,
    endSeg: 719,
    // Inspired by brooding storm clouds, jagged vertical granite peaks & flooded terraces
    skyTop: '#23272B',
    skyMid: '#4A5156',
    skyHorizon: '#9FA6A2',
    mountainFar: '#7E8686',
    mountainMid: '#515859',
    mountainNear: '#303638',
    grassLight: '#6F8284',
    grassDark: '#596C6E',
    roadLight: '#A8A292',
    roadDark: '#8E8878',
    rumbleLight: '#3B3731',
    rumbleDark: '#9A9380',
    accent: '#C43228',
    fogColor: '#8E9694',
    fogAlpha: 0.45,
    rainIntensity: 0.92,
    isNight: false,
    sunColor: 'rgba(206, 214, 212, 0.14)',
    rimLight: 'rgba(196, 210, 214, 0.32)',
    inkColor: '#191A1B',
  },
  {
    id: 'mountain',
    mood: 'night',
    index: 3,
    name: 'Barrio de los Faroles',
    kanji: '灯街',
    subtitle: 'Persecución nocturna al castillo',
    startSeg: 720,
    endSeg: SHOGUN_TOTAL_SEGMENTS - 1,
    // Inspired by deep indigo-slate night machiya alley, saffron noren & glowing lanterns
    skyTop: '#141D26',
    skyMid: '#21303B',
    skyHorizon: '#3B4952',
    mountainFar: '#27343E',
    mountainMid: '#1D2730',
    mountainNear: '#151B20',
    grassLight: '#282B2E',
    grassDark: '#1E2124',
    roadLight: '#565F67',
    roadDark: '#414951',
    rumbleLight: '#2A2521',
    rumbleDark: '#6A5B4B',
    accent: '#D99438',
    fogColor: '#2B3842',
    fogAlpha: 0.34,
    rainIntensity: 0.18,
    isNight: true,
    sunColor: 'rgba(235, 224, 194, 0.24)',
    rimLight: 'rgba(244, 186, 98, 0.42)',
    inkColor: '#111214',
  },
];

export interface RoadsideProp {
  kind: RoadsidePropKind;
  offsetX: number; // normalized in road half-widths (<-1 left, >1 right, 0 span road)
  scale: number;
  variant?: number;
}

export interface ShogunSegment {
  index: number;
  z: number;
  y: number;
  curve: number;
  biome: ShogunBiomeId;
  checkpoint: boolean;
  finish: boolean;
  props: RoadsideProp[];
}

export interface ProjectedPoint {
  sx: number;
  sy: number;
  scale: number;
  sw: number;
}

export function getBiomeForSegment(index: number): ShogunBiomeSpec {
  const clamped = Math.max(0, Math.min(SHOGUN_TOTAL_SEGMENTS - 1, Math.floor(index)));
  for (const b of SHOGUN_BIOMES) {
    if (clamped >= b.startSeg && clamped <= b.endSeg) return b;
  }
  return SHOGUN_BIOMES[0];
}

export function buildShogunTrack(): ShogunSegment[] {
  const segs: ShogunSegment[] = [];
  let y = 0;

  for (let i = 0; i < SHOGUN_TOTAL_SEGMENTS; i++) {
    const biome = getBiomeForSegment(i);

    // Deterministic sweeping OutRun curves
    let curve = 0;
    if (i >= 28 && i < 94) curve = Math.sin(((i - 28) / 66) * Math.PI) * 2.1;
    else if (i >= 122 && i < 192) curve = -Math.sin(((i - 122) / 70) * Math.PI) * 2.5;
    else if (i >= 260 && i < 340) curve = Math.sin(((i - 260) / 80) * Math.PI) * 1.9;
    else if (i >= 365 && i < 445) curve = -Math.sin(((i - 365) / 80) * Math.PI) * 2.2;
    else if (i >= 500 && i < 590) curve = Math.sin(((i - 500) / 90) * Math.PI) * 2.9;
    else if (i >= 615 && i < 695) curve = -Math.sin(((i - 615) / 80) * Math.PI) * 2.7;
    else if (i >= 742 && i < 828) curve = Math.sin(((i - 742) / 86) * Math.PI) * 2.2;
    else if (i >= 852 && i < 928) curve = -Math.sin(((i - 852) / 76) * Math.PI) * 1.8;

    // Gentle rolling elevation
    const hillDelta =
      biome.id === 'mountain'
        ? Math.sin(i * 0.065) * 9
        : biome.id === 'cliff'
          ? Math.sin(i * 0.06) * 17
          : biome.id === 'river'
            ? Math.sin(i * 0.085) * 7
            : Math.sin(i * 0.055) * 12;
    y += hillDelta;

    const props: RoadsideProp[] = [];
    const checkpoint = i === 240 || i === 480 || i === 720;
    const finish = i === SHOGUN_TOTAL_SEGMENTS - 25;

    if (checkpoint || finish) {
      props.push({
        kind: i === 240 || finish ? 'torii' : 'hinoki_torii',
        offsetX: 0,
        scale: 1.12,
        variant: i % 3,
      });
    } else if (biome.id === 'forest') {
      // Iconic opening frame: natural weathered hinoki torii flanked by colossal cedar trunks & stele!
      if (i === 18) {
        props.push({ kind: 'hinoki_torii', offsetX: 0, scale: 1.12, variant: 1 });
        props.push({ kind: 'cedar', offsetX: -1.62, scale: 1.55 });
        props.push({ kind: 'cedar', offsetX: 1.62, scale: 1.52 });
      } else if (i === 11) {
        props.push({ kind: 'stele', offsetX: -1.28, scale: 0.96 });
        props.push({ kind: 'lantern', offsetX: 1.26, scale: 0.92 });
      } else if (i === 76 || i === 152) {
        props.push({ kind: 'hinoki_torii', offsetX: 0, scale: 1.08, variant: i === 76 ? 0 : 1 });
      } else {
        if (i % 7 === 0) props.push({ kind: 'cedar', offsetX: -1.64 - ((i * 3) % 4) * 0.16, scale: 1.26 + (i % 3) * 0.14 });
        if (i % 8 === 2) props.push({ kind: 'cedar', offsetX: 1.66 + ((i * 5) % 4) * 0.16, scale: 1.22 + (i % 2) * 0.18 });
        if (i % 13 === 4) props.push({ kind: 'bonsai_pine', offsetX: -1.92, scale: 1.02 });
        if (i % 15 === 8) props.push({ kind: 'bonsai_pine', offsetX: 1.9, scale: 1.04 });
        if (i % 18 === 5) props.push({ kind: 'stele', offsetX: -1.28, scale: 0.9 });
        if (i % 14 === 9) props.push({ kind: 'hanging_lantern', offsetX: 1.26, scale: 0.94, variant: i % 2 });
        if (i % 11 === 3) props.push({ kind: 'lantern', offsetX: -1.22, scale: 0.88 });
        if (i % 11 === 8) props.push({ kind: 'lantern', offsetX: 1.22, scale: 0.88 });
        if (i % 27 === 15) props.push({ kind: 'house', offsetX: -2.18, scale: 1.02 });
      }
    } else if (biome.id === 'river') {
      // Misty temple pond & coastal castle bay with wooden sailboats & sculpted pines
      if (i % 8 === 0) {
        props.push({ kind: 'lantern', offsetX: -1.16, scale: 0.88 });
        props.push({ kind: 'lantern', offsetX: 1.16, scale: 0.88 });
      }
      if (i % 14 === 4) props.push({ kind: 'bonsai_pine', offsetX: -1.62, scale: 1.12 });
      if (i % 16 === 9) props.push({ kind: 'bonsai_pine', offsetX: 1.66, scale: 1.1 });
      if (i % 22 === 6) props.push({ kind: 'temple_pavilion', offsetX: 2.08, scale: 1.24 });
      if (i % 28 === 14) props.push({ kind: 'pagoda', offsetX: -2.2, scale: 1.25 });
      if (i % 15 === 2) props.push({ kind: 'sailboat', offsetX: 2.65 + (i % 3) * 0.55, scale: 0.9 + (i % 2) * 0.25 });
      if (i % 19 === 11) props.push({ kind: 'sailboat', offsetX: -2.7 - (i % 2) * 0.5, scale: 0.85 });
      if (i % 12 === 5) props.push({ kind: 'hanging_lantern', offsetX: -1.22, scale: 0.92, variant: 0 });
      if (i % 17 === 7) props.push({ kind: 'banner_blue', offsetX: 1.32, scale: 0.92 });
    } else if (biome.id === 'cliff') {
      // Stormy mountain gorge: flooded terraces flanked by wide craggy rocks, village houses & red lantern strings
      if (i % 30 === 10) {
        props.push({ kind: 'lantern_string', offsetX: 0, scale: 1.0, variant: 0 });
      }
      if (i % 9 === 0) props.push({ kind: 'rock', offsetX: -2.05 - (i % 3) * 0.22, scale: 1.08 + (i % 2) * 0.24, variant: i % 3 });
      if (i % 11 === 4) props.push({ kind: 'rock', offsetX: 2.1 + (i % 2) * 0.25, scale: 1.02 + (i % 2) * 0.2, variant: (i + 1) % 3 });
      if (i % 13 === 5) props.push({ kind: 'house', offsetX: -1.78, scale: 1.04, variant: i % 2 });
      if (i % 15 === 9) props.push({ kind: 'house', offsetX: 1.82, scale: 1.02, variant: (i + 1) % 2 });
      if (i % 21 === 11) props.push({ kind: 'bonsai_pine', offsetX: -2.28, scale: 1.0 });
      if (i % 12 === 2) props.push({ kind: 'hanging_lantern', offsetX: -1.22, scale: 0.95, variant: 0 });
      if (i % 12 === 8) props.push({ kind: 'hanging_lantern', offsetX: 1.22, scale: 0.95, variant: 0 });
      if (i % 21 === 4) props.push({ kind: 'banner_red', offsetX: 1.28, scale: 0.95 });
    } else {
      // Night lantern alley: dense machiya timber facades, noren curtains, glowing colored lanterns
      if (i % 24 === 10) {
        props.push({ kind: 'lantern_string', offsetX: 0, scale: 1.0, variant: 1 });
      }
      if (i % 7 === 0) props.push({ kind: 'machiya', offsetX: -1.5, scale: 1.18, variant: i % 3 });
      if (i % 7 === 3) props.push({ kind: 'machiya', offsetX: 1.5, scale: 1.18, variant: (i + 1) % 3 });
      if (i % 9 === 2) props.push({ kind: 'hanging_lantern', offsetX: -1.14, scale: 1.02, variant: i % 3 });
      if (i % 9 === 6) props.push({ kind: 'hanging_lantern', offsetX: 1.14, scale: 1.02, variant: (i + 2) % 3 });
      if (i % 16 === 5) props.push({ kind: 'banner_gold', offsetX: 1.22, scale: 0.92 });
      if (i % 18 === 12) props.push({ kind: 'banner_red', offsetX: -1.22, scale: 0.92 });
      if (i % 28 === 14) props.push({ kind: 'bamboo', offsetX: -1.26, scale: 0.6 });
      if (i % 28 === 22) props.push({ kind: 'bamboo', offsetX: 1.26, scale: 0.6 });
    }

    segs.push({ index: i, z: i * SHOGUN_SEG_LENGTH, y, curve, biome: biome.id, checkpoint, finish, props });
  }

  return segs;
}

export function projectSegmentPoint(
  worldX: number,
  worldY: number,
  worldZ: number,
  camX: number,
  camY: number,
  camZ: number,
  width = SHOGUN_VIEW_WIDTH,
  height = SHOGUN_VIEW_HEIGHT,
  depth = SHOGUN_CAMERA_DEPTH,
): ProjectedPoint {
  const dz = Math.max(1, worldZ - camZ);
  const scale = depth / dz;
  const sx = Math.round(width / 2 + scale * (worldX - camX) * (width / 2));
  const sy = Math.round(height / 2 - scale * (worldY - camY) * (height / 2));
  const sw = Math.round(scale * SHOGUN_ROAD_HALF_WIDTH * (width / 2));
  return { sx, sy, scale, sw };
}

export function computeCentrifugalPush(speedRatio: number, curve: number, dt: number): number {
  const push = -speedRatio * speedRatio * curve * 0.42 * dt;
  return push === 0 ? 0 : push;
}

export function computeHorseAccel(
  currentSpeed: number,
  maxSpeed: number,
  throttle: boolean,
  brake: boolean,
  boostActive: boolean,
  offRoad: boolean,
  dt: number,
): number {
  const top = boostActive ? maxSpeed * 1.28 : offRoad ? maxSpeed * 0.54 : maxSpeed;
  let next = currentSpeed;

  if (brake) {
    next -= maxSpeed * 1.45 * dt;
  } else if (boostActive) {
    next += maxSpeed * 1.15 * dt;
  } else if (throttle) {
    next += maxSpeed * 0.52 * dt;
  } else {
    // Gentle coasting deceleration
    next -= maxSpeed * 0.24 * dt;
  }

  if (offRoad && next > top) {
    next -= maxSpeed * 0.9 * dt;
  }
  return Math.max(0, Math.min(top, next));
}

export function checkRoadObstacleCollision(
  playerX: number,
  playerZ: number,
  obsX: number,
  obsZ: number,
  halfWidthPlayer: number,
  halfWidthObs: number,
  depthThreshold = 230,
): boolean {
  if (Math.abs(playerZ - obsZ) > depthThreshold) return false;
  return Math.abs(playerX - obsX) < halfWidthPlayer + halfWidthObs;
}

export function formatShogunTimer(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const cs = Math.floor((clamped - Math.floor(clamped)) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}:${String(cs).padStart(2, '0')}`;
}
