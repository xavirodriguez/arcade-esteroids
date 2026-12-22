import {
  SHOGUN_CAMERA_HEIGHT,
  SHOGUN_DRAW_DISTANCE,
  SHOGUN_ROAD_HALF_WIDTH,
  SHOGUN_SEG_LENGTH,
  SHOGUN_VIEW_HEIGHT,
  SHOGUN_VIEW_WIDTH,
  formatShogunTimer,
  getBiomeForSegment,
  projectSegmentPoint,
  type RoadsidePropKind,
  type ShogunBiomeSpec,
  type ShogunSegment,
} from '../shogunRules';
import {
  BACKDROP_HEIGHT,
  BACKDROP_WIDTH,
  getBiomeBackdropCanvas,
  getWashiOverlayCanvas,
} from '../shogunArtCache';
import type {
  MetaStateComponent,
  RoadObstacleComponent,
  ShogunStateComponent,
  StudioWorld,
} from './shared';

// Pre-allocated zero-GC rain/ember seed offsets so weather runs smoothly on CPU Canvas
const RAIN_COUNT = 86;
const RAIN_SEEDS = Array.from({ length: RAIN_COUNT }, (_, i) => ({
  x: ((i * 197 + 41) % 1000) / 1000,
  y: ((i * 353 + 19) % 1000) / 1000,
  spd: 0.78 + ((i * 71) % 100) / 220,
  len: 18 + ((i * 29) % 26),
}));

const EMBER_COUNT = 28;
const EMBER_SEEDS = Array.from({ length: EMBER_COUNT }, (_, i) => ({
  x: ((i * 281 + 17) % 1000) / 1000,
  y: ((i * 419 + 53) % 1000) / 1000,
  phase: i * 1.37,
  color: i % 3 === 0 ? '#F7C96B' : i % 3 === 1 ? '#64E396' : '#F2745E',
}));

const RIPPLE_COUNT = 18;
const RIPPLE_SEEDS = Array.from({ length: RIPPLE_COUNT }, (_, i) => ({
  side: i % 2 === 0 ? -1 : 1,
  u: 0.14 + ((i * 97) % 100) / 128,
  v: 0.08 + ((i * 163) % 100) / 118,
  phase: i * 0.71,
}));

function drawSumiBackdrop(
  ctx: CanvasRenderingContext2D,
  horizonY: number,
  bgOffset: number,
  biome: ShogunBiomeSpec,
  elapsed: number,
): void {
  const w = SHOGUN_VIEW_WIDTH;
  const cached = getBiomeBackdropCanvas(biome);

  if (cached) {
    // Seamless wrap scrolling across cached 1280x276 sumi-e panorama
    const rawShift = ((bgOffset * 165) % BACKDROP_WIDTH + BACKDROP_WIDTH) % BACKDROP_WIDTH;
    const drawY = Math.round(horizonY - BACKDROP_HEIGHT + 30);
    // Fill top strip above cached panorama if horizon shifts lower
    if (drawY > 0) {
      ctx.fillStyle = biome.skyTop;
      ctx.fillRect(0, 0, w, drawY + 2);
    }
    ctx.drawImage(cached, rawShift, 0, BACKDROP_WIDTH - rawShift, BACKDROP_HEIGHT, 0, drawY, BACKDROP_WIDTH - rawShift, BACKDROP_HEIGHT);
    if (BACKDROP_WIDTH - rawShift < w) {
      const rem = w - (BACKDROP_WIDTH - rawShift);
      ctx.drawImage(cached, 0, 0, rem, BACKDROP_HEIGHT, BACKDROP_WIDTH - rawShift, drawY, rem, BACKDROP_HEIGHT);
    }
  } else {
    const sky = ctx.createLinearGradient(0, 0, 0, horizonY + 12);
    sky.addColorStop(0, biome.skyTop);
    sky.addColorStop(0.58, biome.skyMid);
    sky.addColorStop(1, biome.skyHorizon);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, horizonY + 28);
  }

  // Subtle live drifting feathered mist wisps for atmospheric life
  for (let i = 0; i < 3; i++) {
    const cx = (((i * 330 - bgOffset * 42 - elapsed * 6.5) % (w + 360)) + (w + 360)) % (w + 360) - 180;
    const cy = 54 + (i % 2) * 38;
    const rx = 135;
    const ry = 26;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const cg = ctx.createRadialGradient(0, 0, 12, 0, 0, rx);
    cg.addColorStop(0, biome.isNight ? 'rgba(66, 86, 102, 0.22)' : 'rgba(244, 238, 224, 0.28)');
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Seamless horizon ink mist veil blending panorama into road horizon
  const mist = ctx.createLinearGradient(0, horizonY - 26, 0, horizonY + 24);
  mist.addColorStop(0, 'rgba(0,0,0,0)');
  mist.addColorStop(0.5, biome.fogColor);
  mist.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha = biome.isNight ? 0.26 : 0.42;
  ctx.fillStyle = mist;
  ctx.fillRect(0, horizonY - 26, w, 50);
  ctx.restore();
}

function drawRoadQuad(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  w1: number,
  x2: number,
  y2: number,
  w2: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1 - w1, y1);
  ctx.lineTo(x2 - w2, y2);
  ctx.lineTo(x2 + w2, y2);
  ctx.lineTo(x1 + w1, y1);
  ctx.closePath();
  ctx.fill();
}

function drawChochinLantern(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  variant: number,
  withTassel: boolean,
  withGlow: boolean,
): void {
  // 0: crimson, 1: emerald green, 2: white with red carp/seal (from night alley painting!)
  const bodyColor = variant === 1 ? '#5CE08B' : variant === 2 ? '#F6EFE0' : '#D93B2F';
  const glowColor =
    variant === 1
      ? 'rgba(84, 232, 140, 0.34)'
      : variant === 2
        ? 'rgba(248, 212, 134, 0.38)'
        : 'rgba(232, 76, 52, 0.38)';

  if (withGlow && r >= 2.5) {
    const g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 4.2);
    g.addColorStop(0, glowColor);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * 4.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = bodyColor;
  ctx.strokeStyle = '#1B1815';
  ctx.lineWidth = Math.max(0.8, r * 0.14);
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.88, r * 1.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Horizontal bamboo ribs
  if (r >= 4) {
    ctx.strokeStyle = 'rgba(28, 22, 18, 0.35)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(-r * 0.8, -r * 0.38);
    ctx.lineTo(r * 0.8, -r * 0.38);
    ctx.moveTo(-r * 0.8, r * 0.38);
    ctx.lineTo(r * 0.8, r * 0.38);
    ctx.stroke();
  }

  // White lantern red carp motif / dark caps
  if (variant === 2 && r >= 4) {
    ctx.fillStyle = '#C6362A';
    ctx.beginPath();
    ctx.ellipse(-r * 0.08, 0, r * 0.38, r * 0.22, -0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#201D1A';
  ctx.fillRect(-r * 0.45, -r * 1.24, r * 0.9, Math.max(1.2, r * 0.28));
  ctx.fillRect(-r * 0.42, r * 0.96, r * 0.84, Math.max(1.2, r * 0.24));

  if (withTassel && r >= 3) {
    ctx.strokeStyle = '#A8261E';
    ctx.lineWidth = Math.max(1, r * 0.2);
    ctx.beginPath();
    ctx.moveTo(0, r * 1.2);
    ctx.lineTo(0, r * 2.05);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBonsaiPineShape(
  ctx: CanvasRenderingContext2D,
  px: number,
  doStroke: boolean,
  ink: string,
  flip: number,
): void {
  const trunkH = px * 0.96;
  ctx.save();
  ctx.scale(flip, 1);
  ctx.strokeStyle = ink;

  // Sculpted gnarled bonsai trunk
  ctx.fillStyle = '#3B3026';
  ctx.beginPath();
  ctx.moveTo(-px * 0.14, 0);
  ctx.quadraticCurveTo(-px * 0.24, -trunkH * 0.36, -px * 0.04, -trunkH * 0.62);
  ctx.quadraticCurveTo(px * 0.18, -trunkH * 0.86, px * 0.08, -trunkH * 1.0);
  ctx.lineTo(px * 0.2, -trunkH * 0.98);
  ctx.quadraticCurveTo(px * 0.28, -trunkH * 0.78, px * 0.08, -trunkH * 0.56);
  ctx.quadraticCurveTo(-px * 0.08, -trunkH * 0.32, px * 0.08, 0);
  ctx.closePath();
  ctx.fill();
  if (doStroke) ctx.stroke();

  // Horizontal sculptural branches
  ctx.lineWidth = Math.max(1.4, px * 0.042);
  ctx.strokeStyle = '#332820';
  ctx.beginPath();
  ctx.moveTo(0, -trunkH * 0.58);
  ctx.quadraticCurveTo(-px * 0.28, -trunkH * 0.68, -px * 0.54, -trunkH * 0.6);
  ctx.moveTo(px * 0.08, -trunkH * 0.78);
  ctx.quadraticCurveTo(px * 0.36, -trunkH * 0.86, px * 0.52, -trunkH * 0.78);
  ctx.stroke();

  // Layered scalloped sumi-e pine needle clouds (organic irregular tufts + splatter)
  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(0.9, px * 0.013);
  const pads = [
    { cx: -px * 0.44, cy: -trunkH * 0.66, rx: px * 0.34, ry: px * 0.12 },
    { cx: -px * 0.16, cy: -trunkH * 0.83, rx: px * 0.29, ry: px * 0.1 },
    { cx: px * 0.42, cy: -trunkH * 0.84, rx: px * 0.31, ry: px * 0.11 },
    { cx: px * 0.05, cy: -trunkH * 1.02, rx: px * 0.39, ry: px * 0.13 },
  ];
  for (const pad of pads) {
    // Organic scalloped upper foliage silhouette
    ctx.fillStyle = '#223126';
    ctx.beginPath();
    ctx.moveTo(pad.cx - pad.rx, pad.cy + pad.ry * 0.25);
    ctx.quadraticCurveTo(pad.cx - pad.rx * 0.72, pad.cy - pad.ry * 0.9, pad.cx - pad.rx * 0.32, pad.cy - pad.ry * 0.55);
    ctx.quadraticCurveTo(pad.cx, pad.cy - pad.ry * 1.32, pad.cx + pad.rx * 0.35, pad.cy - pad.ry * 0.65);
    ctx.quadraticCurveTo(pad.cx + pad.rx * 0.78, pad.cy - pad.ry * 0.95, pad.cx + pad.rx, pad.cy + pad.ry * 0.22);
    ctx.quadraticCurveTo(pad.cx + pad.rx * 0.45, pad.cy + pad.ry * 0.55, pad.cx, pad.cy + pad.ry * 0.38);
    ctx.quadraticCurveTo(pad.cx - pad.rx * 0.5, pad.cy + pad.ry * 0.62, pad.cx - pad.rx, pad.cy + pad.ry * 0.25);
    ctx.closePath();
    ctx.fill();
    if (doStroke) ctx.stroke();

    // Soft jade-moss upper crown highlight wash
    ctx.fillStyle = '#4B634E';
    ctx.beginPath();
    ctx.ellipse(pad.cx - pad.rx * 0.08, pad.cy - pad.ry * 0.36, pad.rx * 0.54, pad.ry * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tiny sumi-e pine needle ink splatter specks
    if (doStroke) {
      ctx.fillStyle = '#19221B';
      for (let d = -2; d <= 2; d++) {
        ctx.beginPath();
        ctx.arc(pad.cx + d * pad.rx * 0.42, pad.cy - pad.ry * (0.72 + (Math.abs(d) % 2) * 0.48), Math.max(0.9, px * 0.012), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

function drawRoadsideProp(
  ctx: CanvasRenderingContext2D,
  kind: RoadsidePropKind,
  variant: number,
  sx: number,
  sy: number,
  propScale: number,
  roadW: number,
  elapsed: number,
  biome: ShogunBiomeSpec,
  fogMix: number,
): void {
  if (roadW < 5 || sx < -420 || sx > SHOGUN_VIEW_WIDTH + 420 || sy > SHOGUN_VIEW_HEIGHT + 160) return;

  const ink = biome.inkColor;
  const doStroke = roadW >= 14;
  ctx.save();
  ctx.translate(sx, sy);
  // Atmospheric distance mist softening (gentle alpha fade into horizon)
  if (fogMix > 0.18) {
    ctx.globalAlpha = Math.max(0.28, 1 - (fogMix - 0.18) * 0.62);
  }

  // Span-road props: torii gates & overhead lantern strings
  if (kind === 'torii' || kind === 'hinoki_torii') {
    const isHinoki = kind === 'hinoki_torii';
    const span = Math.max(30, roadW * 2.24);
    const h = span * 0.58;
    const pillarW = Math.max(3.2, span * 0.068);
    const mainWood = isHinoki ? '#C5B08B' : '#8F2920';
    const shadeWood = isHinoki ? '#9A8564' : '#6A1C16';
    const capColor = isHinoki ? '#52493C' : '#25211D';

    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(1, Math.min(2.6, span * 0.009));

    // Twin weathered pillars with slight inward slant
    for (const side of [-1, 1]) {
      const bx = side * (span * 0.5);
      const tx = side * (span * 0.47);
      ctx.fillStyle = mainWood;
      ctx.beginPath();
      ctx.moveTo(bx - pillarW * 0.55, 0);
      ctx.lineTo(tx - pillarW * 0.48, -h);
      ctx.lineTo(tx + pillarW * 0.48, -h);
      ctx.lineTo(bx + pillarW * 0.55, 0);
      ctx.closePath();
      ctx.fill();
      if (doStroke) ctx.stroke();

      // Wood shading edge
      ctx.fillStyle = shadeWood;
      ctx.fillRect(tx + pillarW * 0.12, -h, pillarW * 0.34, h);

      // Dark stone base cuff (nemaki)
      ctx.fillStyle = '#33322E';
      ctx.fillRect(bx - pillarW * 0.66, -h * 0.16, pillarW * 1.32, h * 0.16);
      if (doStroke) ctx.strokeRect(bx - pillarW * 0.66, -h * 0.16, pillarW * 1.32, h * 0.16);
    }

    // Lower tie beam (nuki)
    ctx.fillStyle = mainWood;
    ctx.fillRect(-span * 0.56, -h * 0.76, span * 1.12, Math.max(3, h * 0.082));
    if (doStroke) ctx.strokeRect(-span * 0.56, -h * 0.76, span * 1.12, Math.max(3, h * 0.082));

    // Double curved upper lintel (kasagi + shimaki)
    ctx.fillStyle = isHinoki ? '#B8A27C' : '#8F2920';
    ctx.fillRect(-span * 0.59, -h * 0.91, span * 1.18, Math.max(3, h * 0.082));
    if (doStroke) ctx.strokeRect(-span * 0.59, -h * 0.91, span * 1.18, Math.max(3, h * 0.082));

    ctx.fillStyle = capColor;
    ctx.beginPath();
    ctx.moveTo(-span * 0.66, -h * 1.04);
    ctx.quadraticCurveTo(0, -h * 0.9, span * 0.66, -h * 1.04);
    ctx.lineTo(span * 0.61, -h * 0.89);
    ctx.quadraticCurveTo(0, -h * 0.8, -span * 0.61, -h * 0.89);
    ctx.closePath();
    ctx.fill();
    if (doStroke) ctx.stroke();

    // Central carved calligraphy plaque (gakuzuka)
    ctx.fillStyle = isHinoki ? '#A38E6B' : '#211D19';
    ctx.fillRect(-pillarW * 1.15, -h * 0.9, pillarW * 2.3, h * 0.24);
    if (doStroke) ctx.strokeRect(-pillarW * 1.15, -h * 0.9, pillarW * 2.3, h * 0.24);
    ctx.fillStyle = isHinoki ? '#29241D' : '#D9B166';
    ctx.fillRect(-pillarW * 0.36, -h * 0.85, pillarW * 0.72, h * 0.14);

    // Subtle hanging crimson lantern under shrine hinoki torii
    if (isHinoki && variant % 2 === 1 && span > 95) {
      drawChochinLantern(ctx, span * 0.42, -h * 0.61 + Math.sin(elapsed * 3.4) * 2, Math.max(4, span * 0.025), 0, true, true);
    }

    ctx.restore();
    return;
  }

  if (kind === 'lantern_string') {
    const span = Math.max(36, roadW * 2.26);
    const h = span * 0.46;
    const poleW = Math.max(2.2, span * 0.024);

    // Bamboo side poles
    ctx.fillStyle = '#33291F';
    ctx.fillRect(-span * 0.5, -h, poleW, h);
    ctx.fillRect(span * 0.5 - poleW, -h, poleW, h);

    // Draped catenary rope swaying softly in storm wind
    const sway = Math.sin(elapsed * 2.8 + sy * 0.02) * Math.min(5, span * 0.015);
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(1, span * 0.006);
    ctx.beginPath();
    ctx.moveTo(-span * 0.5 + poleW * 0.5, -h * 0.94);
    ctx.quadraticCurveTo(sway, -h * 0.74, span * 0.5 - poleW * 0.5, -h * 0.94);
    ctx.stroke();

    // 5 glowing lanterns along the cord
    const lRad = Math.max(2.4, Math.min(11, span * 0.026));
    for (let i = 1; i <= 5; i++) {
      const t = i / 6;
      const lx = (1 - t) * (1 - t) * (-span * 0.5) + 2 * (1 - t) * t * sway + t * t * (span * 0.5);
      const ly = (1 - t) * (1 - t) * (-h * 0.94) + 2 * (1 - t) * t * (-h * 0.74) + t * t * (-h * 0.94);
      const lv = variant === 1 ? i % 3 : 0;
      drawChochinLantern(ctx, lx, ly + lRad * 1.1, lRad, lv, true, true);
    }

    ctx.restore();
    return;
  }

  const px = Math.max(10, Math.min(440, roadW * 0.96 * propScale));
  const lw = Math.max(1, Math.min(2.3, px * 0.012));
  ctx.strokeStyle = ink;
  ctx.lineWidth = lw;

  if (kind === 'cedar') {
    // Colossal ancient Japanese cedar trunk rising far out of top frame (Ref Image 4!)
    const tw = px * 0.42;
    const th = px * 2.25;
    const g = ctx.createLinearGradient(-tw * 0.5, 0, tw * 0.5, 0);
    g.addColorStop(0, '#2B241E');
    g.addColorStop(0.35, '#4A3F34');
    g.addColorStop(0.75, '#3A3229');
    g.addColorStop(1, '#1E1A16');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-tw * 0.72, 0);
    ctx.quadraticCurveTo(-tw * 0.46, -th * 0.16, -tw * 0.42, -th);
    ctx.lineTo(tw * 0.42, -th);
    ctx.quadraticCurveTo(tw * 0.46, -th * 0.16, tw * 0.72, 0);
    ctx.closePath();
    ctx.fill();
    if (doStroke) ctx.stroke();

    // Vertical furrowed bark brush strokes
    if (doStroke) {
      ctx.strokeStyle = 'rgba(18, 15, 12, 0.52)';
      ctx.lineWidth = Math.max(0.8, tw * 0.035);
      for (const frac of [-0.28, -0.08, 0.12, 0.28]) {
        ctx.beginPath();
        ctx.moveTo(frac * tw, 0);
        ctx.lineTo(frac * tw * 0.82, -th * 0.95);
        ctx.stroke();
      }
      // Subtle mossy root patch
      ctx.fillStyle = 'rgba(72, 92, 62, 0.45)';
      ctx.beginPath();
      ctx.ellipse(-tw * 0.15, -4, tw * 0.48, Math.max(4, px * 0.06), 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'bonsai_pine' || kind === 'pine') {
    drawBonsaiPineShape(ctx, px, doStroke, ink, sx < SHOGUN_VIEW_WIDTH * 0.5 ? 1 : -1);
  } else if (kind === 'stele') {
    // Carved upright granite shrine stele with brush inscription (Ref Image 4!)
    const sw = px * 0.28;
    const sh = px * 0.72;
    ctx.fillStyle = '#9C9A90';
    ctx.beginPath();
    ctx.moveTo(-sw * 0.6, 0);
    ctx.lineTo(-sw * 0.48, -sh);
    ctx.lineTo(sw * 0.42, -sh * 0.94);
    ctx.lineTo(sw * 0.56, 0);
    ctx.closePath();
    ctx.fill();
    if (doStroke) ctx.stroke();
    ctx.fillStyle = '#2A2723';
    for (let k = 0; k < 4; k++) {
      ctx.fillRect(-sw * 0.1, -sh * 0.8 + k * sh * 0.16, sw * 0.2, Math.max(1.5, sh * 0.07));
    }
  } else if (kind === 'hanging_lantern') {
    // Timber crook post supporting a glowing chōchin lantern with tassel
    const lh = px * 0.72;
    const side = sx < SHOGUN_VIEW_WIDTH * 0.5 ? 1 : -1;
    ctx.strokeStyle = '#2D241C';
    ctx.lineWidth = Math.max(2, px * 0.045);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -lh);
    ctx.lineTo(side * px * 0.24, -lh * 0.94);
    ctx.stroke();
    const sway = Math.sin(elapsed * 3.8 + sy * 0.05) * px * 0.025;
    drawChochinLantern(
      ctx,
      side * px * 0.24 + sway,
      -lh * 0.8,
      Math.max(3, px * 0.085),
      biome.isNight ? variant : 0,
      true,
      true,
    );
  } else if (kind === 'machiya') {
    // Authentic narrow timber machiya townhouse with glowing shoji, saffron noren & lanterns (Ref Image 5!)
    const mw = px * 0.98;
    const mh = px * 1.12;
    const faceSide = sx < SHOGUN_VIEW_WIDTH * 0.5 ? 1 : -1;

    // Dark cedar timber facade
    ctx.fillStyle = '#26201A';
    ctx.fillRect(-mw / 2, -mh, mw, mh);
    if (doStroke) ctx.strokeRect(-mw / 2, -mh, mw, mh);

    // Warm golden glowing upper shoji lattice window (vertical gradient + kōshi bars)
    const sg = ctx.createLinearGradient(0, -mh * 0.78, 0, -mh * 0.56);
    sg.addColorStop(0, '#F5C467');
    sg.addColorStop(1, '#CC8832');
    ctx.fillStyle = sg;
    ctx.fillRect(-mw * 0.34, -mh * 0.78, mw * 0.68, mh * 0.22);
    if (doStroke) {
      ctx.strokeStyle = '#26201A';
      ctx.lineWidth = Math.max(1, mw * 0.014);
      for (let g = 1; g <= 5; g++) {
        const gx = -mw * 0.34 + (mw * 0.68 * g) / 6;
        ctx.beginPath();
        ctx.moveTo(gx, -mh * 0.78);
        ctx.lineTo(gx, -mh * 0.56);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(-mw * 0.34, -mh * 0.67);
      ctx.lineTo(mw * 0.34, -mh * 0.67);
      ctx.stroke();
      ctx.strokeRect(-mw * 0.34, -mh * 0.78, mw * 0.68, mh * 0.22);
    }

    // Ground-floor warm doorway light + delicate wooden lattice
    const dg = ctx.createLinearGradient(0, -mh * 0.42, 0, -mh * 0.02);
    dg.addColorStop(0, '#E8A84C');
    dg.addColorStop(1, '#9E6628');
    ctx.fillStyle = dg;
    ctx.fillRect(-mw * 0.36, -mh * 0.42, mw * 0.72, mh * 0.4);
    if (doStroke) {
      ctx.strokeStyle = 'rgba(34, 24, 16, 0.45)';
      ctx.lineWidth = Math.max(0.8, mw * 0.01);
      for (let g = 1; g <= 4; g++) {
        const gx = -mw * 0.36 + (mw * 0.72 * g) / 5;
        ctx.beginPath();
        ctx.moveTo(gx, -mh * 0.22);
        ctx.lineTo(gx, -mh * 0.02);
        ctx.stroke();
      }
    }

    // Saffron / ochre cloth noren curtain with brush calligraphy
    const norenColor = variant === 0 ? '#D49A3E' : variant === 1 ? '#B8782B' : '#3C5461';
    ctx.fillStyle = norenColor;
    ctx.strokeStyle = '#181410';
    ctx.lineWidth = Math.max(0.8, mw * 0.012);
    const panels = 3;
    const pw = (mw * 0.68) / panels;
    for (let p = 0; p < panels; p++) {
      const nx = -mw * 0.34 + p * pw + 1;
      ctx.fillRect(nx, -mh * 0.42, pw - 2, mh * 0.24);
      ctx.strokeRect(nx, -mh * 0.42, pw - 2, mh * 0.24);
      // Bold ink crest stroke
      ctx.fillStyle = '#1E1A15';
      ctx.fillRect(nx + pw * 0.32, -mh * 0.34, pw * 0.3, mh * 0.09);
      ctx.fillStyle = norenColor;
    }

    // Weathered projecting wooden signboard overhead
    ctx.fillStyle = '#B89566';
    ctx.fillRect(-mw * 0.38, -mh * 0.94, mw * 0.76, mh * 0.13);
    ctx.strokeRect(-mw * 0.38, -mh * 0.94, mw * 0.76, mh * 0.13);

    // Overhanging tiled eave
    ctx.fillStyle = '#181D22';
    ctx.beginPath();
    ctx.moveTo(-mw * 0.6, -mh * 0.44);
    ctx.lineTo(-mw * 0.48, -mh * 0.56);
    ctx.lineTo(mw * 0.48, -mh * 0.56);
    ctx.lineTo(mw * 0.6, -mh * 0.44);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-mw * 0.58, -mh * 1.07, mw * 1.16, mh * 0.11);

    // Hanging glowing chōchin lantern outside eave casting warm light onto wet alley
    const lx = faceSide * mw * 0.48;
    const lRad = Math.max(3, px * 0.085);
    drawChochinLantern(ctx, lx, -mh * 0.5 + Math.sin(elapsed * 3.1 + sx) * 1.5, lRad, variant, false, true);
  } else if (kind === 'temple_pavilion') {
    // Grand temple pavilion with golden spire & warm glowing shoji (Ref Image 3!)
    const tw = px * 1.18;
    const th = px * 0.56;
    // Lower pavilion body
    ctx.fillStyle = '#D5CBB3';
    ctx.fillRect(-tw * 0.42, -th, tw * 0.84, th);
    if (doStroke) ctx.strokeRect(-tw * 0.42, -th, tw * 0.84, th);
    ctx.fillStyle = '#E8BE6E';
    ctx.fillRect(-tw * 0.16, -th * 0.72, tw * 0.32, th * 0.58);
    if (doStroke) ctx.strokeRect(-tw * 0.16, -th * 0.72, tw * 0.32, th * 0.58);

    // Sweeping wide lower slate roof
    ctx.fillStyle = '#252D31';
    ctx.beginPath();
    ctx.moveTo(-tw * 0.68, -th + 3);
    ctx.quadraticCurveTo(0, -th * 1.58, tw * 0.68, -th + 3);
    ctx.closePath();
    ctx.fill();
    if (doStroke) ctx.stroke();

    // Upper miniature belfry + gleaming golden spire
    ctx.fillStyle = '#C9BEAA';
    ctx.fillRect(-tw * 0.18, -th * 1.66, tw * 0.36, th * 0.34);
    ctx.fillStyle = '#252D31';
    ctx.beginPath();
    ctx.moveTo(-tw * 0.34, -th * 1.62);
    ctx.lineTo(0, -th * 2.02);
    ctx.lineTo(tw * 0.34, -th * 1.62);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#D4AC4B';
    ctx.fillRect(-Math.max(1.5, px * 0.02), -th * 2.48, Math.max(3, px * 0.04), th * 0.52);

    // Twin hanging red lanterns flanking pavilion
    if (px > 42) {
      drawChochinLantern(ctx, -tw * 0.38, -th * 0.74, Math.max(2.5, px * 0.045), 0, true, true);
      drawChochinLantern(ctx, tw * 0.38, -th * 0.74, Math.max(2.5, px * 0.045), 0, true, true);
    }
  } else if (kind === 'sailboat') {
    // Traditional wooden sailboat (wasen) with horizontal sail battens & water reflection
    const bw = px * 0.74;
    const bh = px * 0.96;
    const rock = Math.sin(elapsed * 2.2 + sy * 0.04) * 0.04;
    ctx.rotate(rock);

    // Subtle vertical inverted reflection in calm bay water
    ctx.fillStyle = 'rgba(220, 212, 192, 0.22)';
    ctx.fillRect(-bw * 0.2, 4, bw * 0.42, bh * 0.28);

    ctx.fillStyle = '#4A3624';
    ctx.beginPath();
    ctx.moveTo(-bw * 0.58, 0);
    ctx.quadraticCurveTo(0, bh * 0.14, bw * 0.62, -bh * 0.04);
    ctx.lineTo(bw * 0.44, -bh * 0.14);
    ctx.lineTo(-bw * 0.46, -bh * 0.12);
    ctx.closePath();
    ctx.fill();
    if (doStroke) ctx.stroke();

    // Tall timber mast & billowing pale washi sail with horizontal battens
    ctx.fillStyle = '#EFE6D2';
    ctx.beginPath();
    ctx.moveTo(-bw * 0.04, -bh * 0.96);
    ctx.quadraticCurveTo(bw * 0.36, -bh * 0.56, bw * 0.24, -bh * 0.16);
    ctx.lineTo(-bw * 0.24, -bh * 0.16);
    ctx.quadraticCurveTo(-bw * 0.26, -bh * 0.56, -bw * 0.04, -bh * 0.96);
    ctx.closePath();
    ctx.fill();
    if (doStroke) {
      ctx.stroke();
      ctx.strokeStyle = 'rgba(72, 58, 42, 0.45)';
      ctx.lineWidth = Math.max(0.7, bw * 0.012);
      for (const f of [0.34, 0.54, 0.74]) {
        ctx.beginPath();
        ctx.moveTo(-bw * 0.2 * (1.1 - f * 0.45), -bh * f);
        ctx.lineTo(bw * 0.28 * (1.1 - f * 0.4), -bh * f);
        ctx.stroke();
      }
      ctx.strokeStyle = ink;
    }
  } else if (kind === 'banner_blue' || kind === 'banner_gold' || kind === 'banner_red' || kind === 'banner_green') {
    const color =
      kind === 'banner_blue'
        ? '#2C5482'
        : kind === 'banner_gold'
          ? '#D49E34'
          : kind === 'banner_red'
            ? '#A62B25'
            : '#46663E';
    const bh = px * 0.96;
    const bw = px * 0.22;
    const wave = Math.sin(elapsed * 5 + sy * 0.04) * px * 0.04;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -bh);
    ctx.lineTo(bw + px * 0.04, -bh);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(1, -bh + 2);
    ctx.lineTo(bw, -bh + 2);
    ctx.lineTo(bw + wave, -bh * 0.2);
    ctx.lineTo(1 + wave * 0.4, -bh * 0.2);
    ctx.closePath();
    ctx.fill();
    if (doStroke) ctx.stroke();
    ctx.fillStyle = '#F2EAD7';
    ctx.beginPath();
    ctx.arc(bw * 0.5 + wave * 0.28, -bh * 0.72, Math.max(2, bw * 0.26), 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'lantern') {
    // Traditional moss-weathered stone tōrō lantern
    const lh = px * 0.5;
    ctx.fillStyle = '#7C7A70';
    ctx.fillRect(-px * 0.1, -lh * 0.2, px * 0.2, lh * 0.2);
    ctx.fillRect(-px * 0.05, -lh * 0.72, px * 0.1, lh * 0.52);
    ctx.fillStyle = '#F7C968';
    ctx.fillRect(-px * 0.075, -lh * 0.88, px * 0.15, lh * 0.18);
    if (doStroke) ctx.strokeRect(-px * 0.075, -lh * 0.88, px * 0.15, lh * 0.18);
    if (px >= 34) {
      const g = ctx.createRadialGradient(0, -lh * 0.79, 2, 0, -lh * 0.79, px * 0.26);
      g.addColorStop(0, 'rgba(248, 204, 102, 0.34)');
      g.addColorStop(1, 'rgba(248, 204, 102, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, -lh * 0.79, px * 0.26, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#5D5B53';
    ctx.beginPath();
    ctx.moveTo(-px * 0.17, -lh * 0.88);
    ctx.lineTo(0, -lh * 1.07);
    ctx.lineTo(px * 0.17, -lh * 0.88);
    ctx.closePath();
    ctx.fill();
    if (doStroke) ctx.stroke();
  } else if (kind === 'house') {
    // Weathered village house (alternates thatched straw vs slate tile roof)
    const hw = px * 1.08;
    const hh = px * 0.58;
    ctx.fillStyle = variant === 1 ? '#574736' : '#CFC5AF';
    ctx.fillRect(-hw / 2, -hh, hw, hh);
    if (doStroke) ctx.strokeRect(-hw / 2, -hh, hw, hh);
    ctx.fillStyle = '#3B2E22';
    ctx.fillRect(-hw / 2, -hh * 0.15, hw, hh * 0.15);
    ctx.fillStyle = '#5D4C39';
    ctx.fillRect(-hw * 0.18, -hh * 0.66, hw * 0.36, hh * 0.66);
    if (doStroke) ctx.strokeRect(-hw * 0.18, -hh * 0.66, hw * 0.36, hh * 0.66);
    ctx.fillStyle = '#EBB95E';
    ctx.fillRect(hw * 0.24, -hh * 0.62, hw * 0.16, hh * 0.24);
    ctx.fillStyle = variant === 1 ? '#927B4E' : '#2A3034';
    ctx.beginPath();
    ctx.moveTo(-hw * 0.7, -hh + 2);
    ctx.lineTo(-hw * 0.42, -hh * 1.54);
    ctx.lineTo(hw * 0.42, -hh * 1.54);
    ctx.lineTo(hw * 0.7, -hh + 2);
    ctx.closePath();
    ctx.fill();
    if (doStroke) ctx.stroke();
  } else if (kind === 'pagoda') {
    const bw = px * 0.94;
    for (let t = 0; t < 4; t++) {
      const w = bw * (1 - t * 0.16);
      const y = -t * px * 0.32;
      ctx.fillStyle = '#D5CCB6';
      ctx.fillRect(-w * 0.36, y - px * 0.22, w * 0.72, px * 0.22);
      if (doStroke) ctx.strokeRect(-w * 0.36, y - px * 0.22, w * 0.72, px * 0.22);
      ctx.fillStyle = '#252B2E';
      ctx.beginPath();
      ctx.moveTo(-w * 0.66, y - px * 0.21);
      ctx.lineTo(0, y - px * 0.36);
      ctx.lineTo(w * 0.66, y - px * 0.21);
      ctx.closePath();
      ctx.fill();
      if (doStroke) ctx.stroke();
    }
    ctx.fillStyle = '#D4AC4B';
    ctx.fillRect(-Math.max(1.2, px * 0.018), -px * 1.66, Math.max(2.4, px * 0.036), px * 0.36);
  } else if (kind === 'bamboo') {
    // Delicate potted bamboo / garden fronds with slender culms & pointed blades
    ctx.fillStyle = '#2D2824';
    ctx.fillRect(-px * 0.18, -px * 0.18, px * 0.36, px * 0.18);
    ctx.strokeStyle = '#3B5632';
    ctx.lineWidth = Math.max(1.6, px * 0.028);
    for (const b of [-1, 0, 1]) {
      const bx = b * px * 0.09;
      const tipX = b * px * 0.24;
      ctx.beginPath();
      ctx.moveTo(bx, -px * 0.16);
      ctx.quadraticCurveTo(bx * 1.4, -px * 0.56, tipX, -px * 0.92);
      ctx.stroke();
      // Pointed willow/bamboo leaf blades
      ctx.fillStyle = '#4B6B3E';
      for (const f of [0.55, 0.78, 0.94]) {
        const lx = bx + (tipX - bx) * f;
        const ly = -px * (0.16 + f * 0.76);
        for (const ls of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(lx, ly);
          ctx.quadraticCurveTo(lx + ls * px * 0.12, ly - px * 0.05, lx + ls * px * 0.2, ly + px * 0.03);
          ctx.quadraticCurveTo(lx + ls * px * 0.1, ly + px * 0.01, lx, ly);
          ctx.fill();
        }
      }
    }
  } else if (kind === 'rock') {
    // Craggy stratified granite outcrop with flat mossy ledge & ink fractures
    const hMod = variant === 1 ? 0.56 : variant === 2 ? 0.72 : 0.44;
    ctx.fillStyle = '#535857';
    ctx.beginPath();
    ctx.moveTo(-px * 0.62, 0);
    ctx.lineTo(-px * 0.54, -px * hMod * 0.78);
    ctx.lineTo(-px * 0.26, -px * hMod * 0.96);
    ctx.lineTo(-px * 0.02, -px * hMod * 0.88);
    ctx.lineTo(px * 0.24, -px * hMod * 1.05);
    ctx.lineTo(px * 0.48, -px * hMod * 0.66);
    ctx.lineTo(px * 0.64, 0);
    ctx.closePath();
    ctx.fill();
    if (doStroke) {
      ctx.stroke();
      // Shaded right facet + diagonal dry-brush fracture lines
      ctx.fillStyle = 'rgba(20, 22, 24, 0.34)';
      ctx.beginPath();
      ctx.moveTo(-px * 0.02, -px * hMod * 0.88);
      ctx.lineTo(px * 0.24, -px * hMod * 1.05);
      ctx.lineTo(px * 0.48, -px * hMod * 0.66);
      ctx.lineTo(px * 0.64, 0);
      ctx.lineTo(px * 0.06, 0);
      ctx.closePath();
      ctx.fill();
      // Subtle mossy shelf along upper ridge
      ctx.fillStyle = 'rgba(72, 92, 64, 0.52)';
      ctx.beginPath();
      ctx.ellipse(-px * 0.18, -px * hMod * 0.88, px * 0.2, Math.max(2.5, px * 0.04), -0.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawRoadObstacle(
  ctx: CanvasRenderingContext2D,
  obs: RoadObstacleComponent,
  sx: number,
  sy: number,
  roadW: number,
  elapsed: number,
  biome: ShogunBiomeSpec,
  fogMix: number,
): void {
  if (roadW < 6 || sx < -240 || sx > SHOGUN_VIEW_WIDTH + 240 || sy > SHOGUN_VIEW_HEIGHT + 90) return;
  const s = Math.max(12, Math.min(285, roadW * 0.72));
  const ink = biome.inkColor;

  ctx.save();
  ctx.translate(sx, sy);
  if (fogMix > 0.25 && obs.kind !== 'fugitive') {
    ctx.globalAlpha = Math.max(0.4, 1 - (fogMix - 0.25) * 0.55);
  }

  // Contact ink shadow (soft stretched reflection on wet road)
  ctx.fillStyle = biome.isNight ? 'rgba(10, 12, 16, 0.46)' : 'rgba(22, 20, 18, 0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 3, s * 0.42, Math.max(2, s * 0.1), 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(1, Math.min(2.6, s * 0.022));

  if (obs.kind === 'cart') {
    const cw = s * 0.78;
    const ch = s * 0.38;
    // Spoked wooden wheels with iron rims
    ctx.fillStyle = '#3F2F20';
    for (const wx of [-cw * 0.43, cw * 0.43]) {
      ctx.beginPath();
      ctx.ellipse(wx, -ch * 0.34, s * 0.095, ch * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#6E5A46';
      ctx.lineWidth = Math.max(0.8, s * 0.012);
      ctx.beginPath();
      ctx.moveTo(wx, -ch * 0.74);
      ctx.lineTo(wx, ch * 0.06);
      ctx.stroke();
      ctx.strokeStyle = ink;
    }
    // Slatted plank cargo bed
    ctx.fillStyle = '#7A5936';
    ctx.fillRect(-cw / 2, -ch * 1.18, cw, ch * 0.88);
    ctx.strokeRect(-cw / 2, -ch * 1.18, cw, ch * 0.88);
    ctx.beginPath();
    ctx.moveTo(-cw / 2, -ch * 0.74);
    ctx.lineTo(cw / 2, -ch * 0.74);
    ctx.stroke();

    // Merchandise cargo: rope-lashed straw rice bales or stamped sake barrels
    if (obs.variant % 2 === 0) {
      ctx.fillStyle = '#C9AE74';
      ctx.beginPath();
      ctx.ellipse(-cw * 0.18, -ch * 1.44, cw * 0.28, ch * 0.39, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#BCA065';
      ctx.beginPath();
      ctx.ellipse(cw * 0.18, -ch * 1.38, cw * 0.26, ch * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#2B4668';
      ctx.fillRect(-cw * 0.16, -ch * 1.68, cw * 0.32, ch * 0.46);
    } else {
      ctx.fillStyle = '#AE9264';
      ctx.fillRect(-cw * 0.36, -ch * 1.62, cw * 0.32, ch * 0.5);
      ctx.strokeRect(-cw * 0.36, -ch * 1.62, cw * 0.32, ch * 0.5);
      ctx.fillRect(cw * 0.04, -ch * 1.62, cw * 0.32, ch * 0.5);
      ctx.strokeRect(cw * 0.04, -ch * 1.62, cw * 0.32, ch * 0.5);
      ctx.fillStyle = '#A62B25';
      ctx.beginPath();
      ctx.arc(-cw * 0.2, -ch * 1.36, Math.max(1.8, s * 0.04), 0, Math.PI * 2);
      ctx.arc(cw * 0.2, -ch * 1.36, Math.max(1.8, s * 0.04), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (obs.kind === 'fugitive') {
    const bob = Math.sin(elapsed * 16) * s * 0.032;
    const flap = Math.sin(elapsed * 14) * s * 0.1;
    // Horse tail & hindquarters
    ctx.fillStyle = '#1E1813';
    ctx.beginPath();
    ctx.ellipse(0, -s * 0.32 + bob, s * 0.22, s * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Billowing crimson outlaw cloak
    ctx.fillStyle = '#BC2B22';
    ctx.beginPath();
    ctx.moveTo(-s * 0.16, -s * 0.7 + bob);
    ctx.lineTo(s * 0.16, -s * 0.7 + bob);
    ctx.lineTo(s * 0.3 + flap, -s * 0.26 + bob);
    ctx.lineTo(-s * 0.26 + flap, -s * 0.3 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Conical bamboo kasa
    ctx.fillStyle = '#C9A86A';
    ctx.beginPath();
    ctx.moveTo(-s * 0.27, -s * 0.74 + bob);
    ctx.lineTo(0, -s * 0.94 + bob);
    ctx.lineTo(s * 0.27, -s * 0.74 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Crisp crimson hanko diamond marker overhead so fugitive reads sharply in rain & night
    ctx.fillStyle = '#D93B2F';
    ctx.strokeStyle = '#F6EFE0';
    ctx.lineWidth = Math.max(1, s * 0.015);
    const dy = -s * 1.18 + bob + Math.sin(elapsed * 7) * 3;
    ctx.beginPath();
    ctx.moveTo(0, dy - s * 0.14);
    ctx.lineTo(s * 0.1, dy);
    ctx.lineTo(0, dy + s * 0.14);
    ctx.lineTo(-s * 0.1, dy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Walking peasant / merchant / monk (carrying oil-paper wagasa umbrella in rain!)
    const sway = Math.sin(elapsed * 7 + obs.variant) * s * 0.03;
    const robe =
      obs.kind === 'merchant'
        ? '#4B6042'
        : obs.variant % 2 === 0
          ? '#655442'
          : '#3F4B59';
    ctx.fillStyle = robe;
    ctx.beginPath();
    ctx.moveTo(-s * 0.14 + sway * 0.4, -s * 0.52);
    ctx.lineTo(s * 0.14 + sway * 0.4, -s * 0.52);
    ctx.lineTo(s * 0.19, -s * 0.03);
    ctx.lineTo(-s * 0.19, -s * 0.03);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (biome.rainIntensity > 0.3 && obs.variant % 2 === 1) {
      // Painted oil-paper wagasa umbrella!
      ctx.fillStyle = obs.kind === 'merchant' ? '#A83228' : '#C9BA94';
      ctx.beginPath();
      ctx.moveTo(-s * 0.34 + sway * 0.5, -s * 0.62);
      ctx.quadraticCurveTo(sway * 0.5, -s * 0.88, s * 0.34 + sway * 0.5, -s * 0.62);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(s * 0.18, 0);
      ctx.lineTo(s * 0.23, -s * 0.6);
      ctx.stroke();
      ctx.fillStyle = '#CDAF72';
      ctx.beginPath();
      ctx.moveTo(-s * 0.24, -s * 0.54);
      ctx.lineTo(sway, -s * 0.72);
      ctx.lineTo(s * 0.24, -s * 0.54);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawPlayerSamuraiRider(
  ctx: CanvasRenderingContext2D,
  shogun: ShogunStateComponent,
  elapsed: number,
  biome: ShogunBiomeSpec,
): void {
  const w = SHOGUN_VIEW_WIDTH;
  const h = SHOGUN_VIEW_HEIGHT;
  const speedRatio = Math.min(1.25, shogun.speed / Math.max(1, shogun.maxSpeed));
  const bob = Math.sin(shogun.gallopPhase) * (3 + speedRatio * 6);
  const tilt = shogun.lean * 0.15;
  const ink = biome.inkColor;

  // Dynamic hoof water splash / dust kickup behind horse
  if (speedRatio > 0.22) {
    ctx.save();
    for (let i = 0; i < 6; i++) {
      const cyc = (elapsed * (5 + speedRatio * 5) + i * 0.17) % 1;
      const sx = w * 0.5 + ((i % 2 === 0 ? -1 : 1) * (42 + cyc * 46)) - shogun.lean * 22;
      const sy = h - 4 - cyc * (18 + speedRatio * 20) + Math.sin(i * 2.1) * 4;
      ctx.fillStyle =
        biome.rainIntensity > 0.3
          ? `rgba(218, 228, 232, ${(1 - cyc) * 0.38})`
          : biome.isNight
            ? `rgba(216, 178, 122, ${(1 - cyc) * 0.22})`
            : `rgba(220, 204, 174, ${(1 - cyc) * 0.32})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 3.5 + cyc * 7.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.save();
  ctx.translate(w / 2, h - 6 + bob * 0.5);
  ctx.rotate(tilt);

  // Deep ink contact shadow beneath horse
  ctx.fillStyle = biome.isNight ? 'rgba(8, 10, 14, 0.54)' : 'rgba(20, 18, 15, 0.36)';
  ctx.beginPath();
  ctx.ellipse(0, 6, 118, 19, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = ink;
  ctx.lineWidth = 3.2;

  // Muscular warm-chestnut horse hindquarters with shaded flank
  const coatGrad = ctx.createLinearGradient(-84, -44, 84, 18);
  coatGrad.addColorStop(0, '#583E2B');
  coatGrad.addColorStop(0.5, '#7A5940');
  coatGrad.addColorStop(1, '#4A3424');
  ctx.fillStyle = coatGrad;
  ctx.beginPath();
  ctx.ellipse(0, -12, 94, 45, 0, Math.PI, Math.PI * 2);
  ctx.lineTo(94, 24);
  ctx.lineTo(-94, 24);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Saddle blanket with brass corner trim
  ctx.fillStyle = '#4A3D31';
  ctx.beginPath();
  ctx.roundRect(-62, -45, 124, 34, 12);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(216, 178, 96, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-55, -39, 110, 22, 9);
  ctx.stroke();

  // Horse neck/head & noble curved ears peeking forward
  const earBob = Math.sin(shogun.gallopPhase + 0.5) * 3.8;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3;
  ctx.fillStyle = '#5B3F2D';
  ctx.beginPath();
  ctx.moveTo(-25, -130 + earBob);
  ctx.quadraticCurveTo(0, -178 + earBob, 25, -130 + earBob);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * 22, -152 + earBob);
    ctx.quadraticCurveTo(s * 30, -176 + earBob, s * 24, -184 + earBob);
    ctx.quadraticCurveTo(s * 14, -176 + earBob, s * 9, -162 + earBob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  // Wild flowing dark mane
  ctx.fillStyle = '#1D1814';
  ctx.beginPath();
  ctx.ellipse(-2 + Math.sin(elapsed * 16) * 2.8, -152 + earBob, 14, 23, -0.08, 0, Math.PI * 2);
  ctx.fill();

  // Samurai dark indigo haori cloak billowing dynamically
  const cloakWave = Math.sin(elapsed * 15 + shogun.gallopPhase * 0.4) * (4.5 + speedRatio * 7);
  const haoriGrad = ctx.createLinearGradient(-70, -124, 70, -18);
  haoriGrad.addColorStop(0, '#1D252F');
  haoriGrad.addColorStop(0.55, '#2B3644');
  haoriGrad.addColorStop(1, '#1A2029');
  ctx.fillStyle = haoriGrad;
  ctx.beginPath();
  ctx.moveTo(-48, -116 + bob * 0.42);
  ctx.quadraticCurveTo(0, -130 + bob * 0.38, 52, -114 + bob * 0.42);
  ctx.lineTo(84 + cloakWave * 0.6, -22);
  ctx.quadraticCurveTo(8, -10, -82 + cloakWave * 0.45, -22);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Biome-matched painted rim highlight along cloak shoulders
  ctx.strokeStyle = biome.rimLight;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-44, -112 + bob * 0.42);
  ctx.quadraticCurveTo(0, -126 + bob * 0.38, 46, -110 + bob * 0.42);
  ctx.stroke();

  // Inked cloth drape folds
  ctx.strokeStyle = 'rgba(12, 14, 18, 0.58)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-26, -104 + bob * 0.42);
  ctx.quadraticCurveTo(-36, -62, -46 + cloakWave * 0.35, -24);
  ctx.moveTo(26, -102 + bob * 0.42);
  ctx.quadraticCurveTo(38, -62, 48 + cloakWave * 0.35, -24);
  ctx.stroke();

  // Crisp painted Clan Mon crest on back
  ctx.save();
  ctx.translate(2, -72 + bob * 0.32);
  ctx.strokeStyle = '#EAE2D0';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, 14.5, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 3; i++) {
    const ang = (i * Math.PI * 2) / 3 - Math.PI / 2;
    ctx.fillStyle = '#EAE2D0';
    ctx.beginPath();
    ctx.ellipse(Math.cos(ang) * 5.8, Math.sin(ang) * 5.8, 4.2, 6, ang, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Crimson obi sash & flowing ribbon tail
  ctx.fillStyle = '#A62B22';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-66, -38);
  ctx.quadraticCurveTo(0, -26, 66, -38);
  ctx.lineTo(68, -20);
  ctx.quadraticCurveTo(0, -8, -68, -20);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-58, -30);
  ctx.quadraticCurveTo(-98, -22 + cloakWave, -126 + cloakWave, -2 + cloakWave * 0.45);
  ctx.lineTo(-114 + cloakWave, 10 + cloakWave * 0.45);
  ctx.quadraticCurveTo(-84, -10 + cloakWave, -52, -18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Diagonal Katana scabbard & wrapped tsuka hilt across back
  ctx.save();
  ctx.translate(-8, -74 + bob * 0.32);
  ctx.rotate(-0.74);
  ctx.fillStyle = '#2A1D16';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.4;
  ctx.fillRect(-58, -4.5, 116, 9);
  ctx.strokeRect(-58, -4.5, 116, 9);
  ctx.fillStyle = '#D4AC4B';
  ctx.fillRect(32, -11, 5, 22);
  ctx.fillStyle = '#6E563F';
  ctx.fillRect(37, -4.5, 42, 9);
  ctx.strokeRect(37, -4.5, 42, 9);
  ctx.restore();

  // Leather rein curving toward rider's side
  ctx.strokeStyle = '#332418';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(44, -52 + bob * 0.28);
  ctx.quadraticCurveTo(72, -14, 86, 20);
  ctx.stroke();

  // Wide woven conical Kasa straw hat with bamboo rib lines & wet rim light
  ctx.fillStyle = '#24211D';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-64, -120 + bob * 0.5);
  ctx.quadraticCurveTo(0, -160 + bob * 0.5, 64, -120 + bob * 0.5);
  ctx.quadraticCurveTo(0, -106 + bob * 0.5, -64, -120 + bob * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = biome.rimLight;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-54, -124 + bob * 0.5);
  ctx.quadraticCurveTo(0, -154 + bob * 0.5, 54, -124 + bob * 0.5);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(218, 202, 168, 0.26)';
  ctx.lineWidth = 1.3;
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(0, -146 + bob * 0.5);
    ctx.lineTo(i * 18, -118 + bob * 0.5);
    ctx.stroke();
  }

  ctx.restore();
}

function drawWeatherAtmosphere(
  ctx: CanvasRenderingContext2D,
  biome: ShogunBiomeSpec,
  elapsed: number,
  speedRatio: number,
): void {
  const w = SHOGUN_VIEW_WIDTH;
  const h = SHOGUN_VIEW_HEIGHT;

  if (biome.rainIntensity > 0.1) {
    const active = Math.round(RAIN_COUNT * biome.rainIntensity);
    ctx.save();
    ctx.strokeStyle = biome.mood === 'storm' ? 'rgba(220, 228, 228, 0.34)' : 'rgba(232, 236, 230, 0.24)';
    ctx.lineWidth = biome.mood === 'storm' ? 1.4 : 1.0;
    const slantX = biome.mood === 'storm' ? -14 : -7;
    ctx.beginPath();
    for (let i = 0; i < active; i++) {
      const s = RAIN_SEEDS[i];
      const ry = ((s.y + elapsed * s.spd * (1.25 + speedRatio * 0.45)) % 1) * (h + 40) - 20;
      const rx = ((s.x + elapsed * (biome.mood === 'storm' ? -0.18 : -0.08)) % 1 + 1) % 1 * w;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + slantX, ry + s.len);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Concentric raindrop ripples in temple pond / bay & flooded rice terraces
  if (biome.mood === 'bay' || biome.mood === 'storm') {
    ctx.save();
    ctx.strokeStyle = biome.mood === 'bay' ? 'rgba(236, 240, 234, 0.28)' : 'rgba(214, 224, 224, 0.28)';
    ctx.lineWidth = 1.1;
    for (let i = 0; i < RIPPLE_COUNT; i++) {
      const rp = RIPPLE_SEEDS[i];
      const t = (elapsed * 0.85 + rp.phase) % 1;
      const y = h * 0.52 + rp.v * h * 0.44;
      const edgeW = 140 + rp.v * 200;
      const x = rp.side < 0 ? rp.u * (w * 0.5 - edgeW) : w - rp.u * (w * 0.5 - edgeW);
      if (x < 0 || x > w) continue;
      ctx.globalAlpha = (1 - t) * 0.45;
      ctx.beginPath();
      ctx.ellipse(x, y, 4 + t * 18, 1.5 + t * 5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Warm floating lantern motes / fireflies in night machiya alley
  if (biome.isNight) {
    ctx.save();
    for (let i = 0; i < EMBER_COUNT; i++) {
      const e = EMBER_SEEDS[i];
      const ex = e.x * w + Math.sin(elapsed * 0.9 + e.phase) * 26;
      const ey = e.y * h * 0.78 + Math.cos(elapsed * 1.1 + e.phase) * 14;
      const pulse = 0.28 + 0.52 * (0.5 + 0.5 * Math.sin(elapsed * 2.8 + e.phase));
      ctx.globalAlpha = pulse;
      ctx.fillStyle = e.color;
      ctx.beginPath();
      ctx.arc(ex, ey, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawComicFrameAndPaper(ctx: CanvasRenderingContext2D, biome: ShogunBiomeSpec): void {
  const w = SHOGUN_VIEW_WIDTH;
  const h = SHOGUN_VIEW_HEIGHT;

  // Composite cached aged washi paper fibers & vignette once per frame
  const washi = getWashiOverlayCanvas();
  if (washi) {
    ctx.save();
    ctx.globalAlpha = biome.isNight ? 0.52 : 0.85;
    ctx.drawImage(washi, 0, 0);
    ctx.restore();
  }

  // Brushed double woodblock frame
  ctx.save();
  ctx.strokeStyle = biome.isNight ? '#0C0E10' : '#26211B';
  ctx.lineWidth = 4;
  ctx.strokeRect(5, 5, w - 10, h - 10);
  ctx.strokeStyle = biome.isNight ? 'rgba(220, 198, 152, 0.28)' : 'rgba(38, 33, 27, 0.6)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(11, 11, w - 22, h - 22);

  // Subtle artist hanko seal stamp bottom-right inside frame border (Ref Images 1,2,3,4,5!)
  ctx.fillStyle = '#A82A22';
  ctx.fillRect(w - 28, h - 28, 13, 13);
  ctx.fillStyle = '#F2E8D4';
  ctx.font = '700 8px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('道', w - 21.5, h - 21.5);
  ctx.restore();
}

function drawHorseHeadIcon(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-6, 8);
  ctx.lineTo(-7, -2);
  ctx.lineTo(-4, -9);
  ctx.lineTo(-1, -5);
  ctx.lineTo(3, -8);
  ctx.lineTo(7, -1);
  ctx.lineTo(10, 4);
  ctx.lineTo(5, 7);
  ctx.lineTo(1, 5);
  ctx.lineTo(-1, 9);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawShogunHud(
  ctx: CanvasRenderingContext2D,
  shogun: ShogunStateComponent,
  biome: ShogunBiomeSpec,
  track: ShogunSegment[],
  elapsed: number,
): void {
  const w = SHOGUN_VIEW_WIDTH;
  const h = SHOGUN_VIEW_HEIGHT;
  const gapMeters = Math.max(0, Math.round((shogun.fugitiveZ - shogun.playerZ) / 100));
  const rankText = shogun.playerZ >= shogun.fugitiveZ ? '1/2' : '2/2';
  const paperBg = 'rgba(239, 231, 212, 0.93)';
  const ink = '#211D18';

  // TOP-LEFT: Woodblock hanko rank plaque (追位)
  ctx.save();
  ctx.fillStyle = paperBg;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.8;
  ctx.fillRect(20, 20, 152, 58);
  ctx.strokeRect(20, 20, 152, 58);
  ctx.fillStyle = '#9C2B22';
  ctx.fillRect(26, 26, 24, 46);
  ctx.fillStyle = '#F5EFE0';
  ctx.font = '700 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('追', 38, 40);
  ctx.fillText('位', 38, 58);
  ctx.fillStyle = ink;
  ctx.font = '700 30px "Bricolage Grotesque", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(rankText, 60, 44);
  ctx.fillStyle = '#732620';
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.fillText(gapMeters > 0 ? `Fug. ${gapMeters}m` : '¡CAPTURADO!', 62, 66);
  ctx.restore();

  // TOP-RIGHT: Brush-ink timer & biome scroll card (時間)
  ctx.save();
  ctx.fillStyle = paperBg;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.8;
  ctx.fillRect(w - 260, 20, 240, 56);
  ctx.strokeRect(w - 260, 20, 240, 56);
  ctx.fillStyle = '#4E4438';
  ctx.font = '700 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText(`${biome.kanji} · ${biome.name.toUpperCase()}`, w - 30, 27);
  ctx.fillStyle = shogun.timeLeft < 12 ? '#A62B22' : ink;
  ctx.font = '700 23px "JetBrains Mono", monospace';
  ctx.fillText(formatShogunTimer(shogun.timeLeft), w - 30, 44);
  ctx.restore();

  // BOTTOM-LEFT: Circular parchment minimap with torii goal & compass N
  const mapX = 76;
  const mapY = h - 78;
  const mapR = 52;
  ctx.save();
  ctx.beginPath();
  ctx.arc(mapX, mapY, mapR, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(58, 52, 44, 0.88)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#E5DCC6';
  ctx.stroke();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = ink;
  ctx.stroke();
  ctx.clip();

  const startSeg = Math.floor(shogun.playerZ / SHOGUN_SEG_LENGTH);
  ctx.strokeStyle = '#EDE4CE';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  let accX = 0;
  for (let i = 0; i <= 140; i += 4) {
    const seg = track[Math.min(track.length - 1, startSeg + i)];
    if (!seg) break;
    accX += seg.curve * 0.42;
    const mx = mapX + accX;
    const my = mapY + mapR - 14 - (i / 140) * (mapR * 1.56);
    if (i === 0) ctx.moveTo(mx, my);
    else ctx.lineTo(mx, my);
  }
  ctx.stroke();

  // Mini torii at horizon end
  ctx.fillStyle = '#D9B166';
  ctx.fillRect(mapX - 7, mapY - mapR + 10, 14, 3);
  ctx.fillRect(mapX - 5, mapY - mapR + 12, 2, 8);
  ctx.fillRect(mapX + 3, mapY - mapR + 12, 2, 8);

  const relFug = Math.max(0, Math.min(1, (shogun.fugitiveZ - shogun.playerZ) / (140 * SHOGUN_SEG_LENGTH)));
  const fugMapY = mapY + mapR - 14 - relFug * (mapR * 1.56);
  ctx.fillStyle = '#C9362B';
  ctx.beginPath();
  ctx.arc(mapX + shogun.fugitiveX * 14, fugMapY, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#F5EFE0';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = '#F5EFE0';
  ctx.beginPath();
  ctx.moveTo(mapX + shogun.playerX * 10, mapY + mapR - 20);
  ctx.lineTo(mapX + shogun.playerX * 10 - 5, mapY + mapR - 10);
  ctx.lineTo(mapX + shogun.playerX * 10 + 5, mapY + mapR - 10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // BOTTOM-RIGHT: Curved Horse Stamina Arc (馬力) + Horse Silhouette & Speed Readout
  const dialX = w - 78;
  const dialY = h - 78;
  const dialR = 44;
  const staminaRatio = Math.max(0, Math.min(1, shogun.stamina / 100));

  ctx.save();
  ctx.lineWidth = 11;
  ctx.strokeStyle = '#332C25';
  ctx.beginPath();
  ctx.arc(dialX, dialY, dialR + 9, Math.PI * 0.72, Math.PI * 1.62);
  ctx.stroke();

  ctx.lineWidth = 8;
  ctx.strokeStyle = shogun.boostTimer > 0 ? '#E3563D' : '#AD2D23';
  ctx.beginPath();
  ctx.arc(dialX, dialY, dialR + 9, Math.PI * 0.72, Math.PI * 0.72 + staminaRatio * (Math.PI * 0.9));
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(dialX, dialY, dialR - 2, 0, Math.PI * 2);
  ctx.fillStyle = paperBg;
  ctx.fill();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = ink;
  ctx.stroke();

  drawHorseHeadIcon(ctx, dialX, dialY - 19, 0.82, shogun.boostTimer > 0 ? '#B53024' : '#4A4035');
  ctx.fillStyle = ink;
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${Math.round(shogun.speed / 120)}`, dialX, dialY + 2);
  ctx.fillStyle = '#6E2722';
  ctx.font = '700 9px "JetBrains Mono", monospace';
  ctx.fillText('馬力 KM/H', dialX, dialY + 19);
  ctx.restore();

  // Sleek floating calligraphy biome ribbon (leaves sky, sun, castle & torii unobstructed!)
  if (shogun.bannerTimer > 0) {
    const alpha = Math.min(1, shogun.bannerTimer * 2);
    const label = `${biome.kanji} · ${shogun.bannerText}`;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '700 15px "Bricolage Grotesque", sans-serif';
    const textW = ctx.measureText(label).width;
    const bw = Math.max(210, textW + 46);
    const bx = w / 2 - bw / 2;
    const by = 24;
    ctx.fillStyle = 'rgba(26, 22, 18, 0.82)';
    ctx.fillRect(bx, by, bw, 34);
    ctx.fillStyle = '#B83226';
    ctx.fillRect(bx, by, bw, 2);
    ctx.fillRect(bx, by + 32, bw, 2);
    ctx.fillStyle = '#F2E9D5';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, w / 2, by + 17);
    ctx.restore();
  }

  // Dramatic boost ink-brush speed lines
  if (shogun.boostTimer > 0) {
    ctx.save();
    ctx.strokeStyle = biome.isNight ? 'rgba(244, 208, 128, 0.32)' : 'rgba(28, 24, 20, 0.34)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 14; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const sx = side === 1 ? 18 + ((i * 19) % 90) : w - 18 - ((i * 19) % 90);
      const sy = (i * 67 + elapsed * 940) % h;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + side * -14, sy + 46);
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function renderShogunWorld(
  ctx: CanvasRenderingContext2D,
  world: StudioWorld,
  meta: MetaStateComponent,
  shogun: ShogunStateComponent,
  track: ShogunSegment[],
  showHud: boolean,
  curveFactor = 1,
): void {
  const w = SHOGUN_VIEW_WIDTH;
  const h = SHOGUN_VIEW_HEIGHT;

  const baseIdx = Math.floor(shogun.playerZ / SHOGUN_SEG_LENGTH) % track.length;
  const baseSeg = track[baseIdx] ?? track[0];
  const basePct = (shogun.playerZ % SHOGUN_SEG_LENGTH) / SHOGUN_SEG_LENGTH;
  const biome = getBiomeForSegment(baseIdx);
  const speedRatio = Math.min(1.25, shogun.speed / Math.max(1, shogun.maxSpeed));

  ctx.save();
  if (meta.shake > 0.01) {
    const mag = meta.shake * meta.shake * 10;
    ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
  }

  const horizonBaseY = Math.round(h * 0.45);
  const bgOffset = shogun.playerX * 0.6 + baseSeg.curve * curveFactor * 0.25;
  drawSumiBackdrop(ctx, horizonBaseY, bgOffset, biome, meta.elapsed);

  // Fill base ground below horizon
  ctx.fillStyle = biome.grassDark;
  ctx.fillRect(0, horizonBaseY, w, h - horizonBaseY);

  // Project road segments forward from camera
  const camX = shogun.playerX * SHOGUN_ROAD_HALF_WIDTH;
  const camY = baseSeg.y + SHOGUN_CAMERA_HEIGHT;
  const camZ = shogun.playerZ;

  let xAccum = 0;
  let dxAccum = -baseSeg.curve * curveFactor * basePct;
  let maxY = h + 2;

  const rendered: Array<{
    seg: ShogunSegment;
    depthNorm: number;
    x1: number; y1: number; w1: number;
    x2: number; y2: number; w2: number;
  }> = [];

  for (let n = 0; n < SHOGUN_DRAW_DISTANCE; n++) {
    const idx = baseIdx + n;
    if (idx >= track.length) break;
    const seg = track[idx];
    const nextSeg = track[Math.min(track.length - 1, idx + 1)];

    const z1 = Math.max(camZ + 40, seg.z);
    const z2 = Math.max(camZ + 80, nextSeg.z);
    if (z2 <= z1) continue;

    const p1 = projectSegmentPoint(0, seg.y, z1, camX - xAccum, camY, camZ);
    const p2 = projectSegmentPoint(0, nextSeg.y, z2, camX - xAccum - dxAccum, camY, camZ);

    xAccum += dxAccum;
    dxAccum += seg.curve * curveFactor;

    if (p1.sy <= p2.sy || p2.sy >= maxY) continue;

    let x1 = p1.sx;
    let y1 = p1.sy;
    let w1 = p1.sw;
    if (y1 > h && p2.sy < h) {
      const t = (h - p2.sy) / Math.max(1, y1 - p2.sy);
      x1 = p2.sx + (x1 - p2.sx) * t;
      w1 = p2.sw + (w1 - p2.sw) * t;
      y1 = h;
    }

    rendered.push({
      seg,
      depthNorm: n / SHOGUN_DRAW_DISTANCE,
      x1, y1, w1,
      x2: p2.sx, y2: p2.sy, w2: p2.sw,
    });
    maxY = p2.sy;
  }

  // Fallback fill bottom margin if hill crest sits above bottom edge
  if (rendered.length > 0 && rendered[0].y1 < h) {
    const closest = rendered[0];
    const cBiome = getBiomeForSegment(closest.seg.index);
    drawRoadQuad(ctx, closest.x1, h, closest.w1 * 1.35, closest.x1, closest.y1, closest.w1 * 1.13, cBiome.rumbleLight);
    drawRoadQuad(ctx, closest.x1, h, closest.w1 * 1.2, closest.x1, closest.y1, closest.w1, cBiome.roadLight);
  }

  // Gather active obstacles keyed by segment index
  const obsBySeg = new Map<number, RoadObstacleComponent[]>();
  for (const eid of world.query('RoadObstacle')) {
    const obs = world.getMutableComponent(eid, 'RoadObstacle');
    if (!obs) continue;
    const segIdx = Math.floor(obs.z / SHOGUN_SEG_LENGTH);
    if (segIdx < baseIdx || segIdx >= baseIdx + SHOGUN_DRAW_DISTANCE) continue;
    const arr = obsBySeg.get(segIdx);
    if (arr) arr.push(obs);
    else obsBySeg.set(segIdx, [obs]);
  }

  // Draw road surface & evocative biome flanks from horizon toward camera
  for (let i = rendered.length - 1; i >= 0; i--) {
    const r = rendered[i];
    const segBiome = getBiomeForSegment(r.seg.index);
    const alt = Math.floor(r.seg.index / 3) % 2 === 0;
    const stripH = Math.max(0, r.y1 - r.y2 + 1);

    // Base flank ground / water / rice terrace
    ctx.fillStyle = alt ? segBiome.grassLight : segBiome.grassDark;
    ctx.fillRect(0, r.y2, w, stripH);

    // Biome 1 (bay): calm reflective water shimmer lines
    if (segBiome.mood === 'bay' && alt) {
      ctx.fillStyle = 'rgba(222, 236, 238, 0.2)';
      ctx.fillRect(0, r.y2, Math.max(0, r.x2 - r.w2 * 1.2), stripH);
      ctx.fillRect(r.x2 + r.w2 * 1.2, r.y2, w, stripH);
    }

    // Biome 2 (storm): flooded terraced rice paddies reflecting sky with crisp ink bund lines!
    if (segBiome.mood === 'storm' && r.seg.index % 6 === 0) {
      ctx.strokeStyle = 'rgba(28, 34, 34, 0.42)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, r.y1);
      ctx.lineTo(r.x1 - r.w1 * 1.18, r.y1);
      ctx.moveTo(r.x1 + r.w1 * 1.18, r.y1);
      ctx.lineTo(w, r.y1);
      ctx.stroke();
    }

    // Curb / weathered stone wall / bridge railing
    drawRoadQuad(ctx, r.x1, r.y1, r.w1 * 1.14, r.x2, r.y2, r.w2 * 1.14, alt ? segBiome.rumbleLight : segBiome.rumbleDark);
    // Flagstone road surface
    drawRoadQuad(ctx, r.x1, r.y1, r.w1, r.x2, r.y2, r.w2, alt ? segBiome.roadLight : segBiome.roadDark);

    // Night alley warm elliptical lantern light pools reflected on wet slate flagstones!
    if (segBiome.mood === 'night' && r.seg.index % 9 === 2 && r.w1 > 20) {
      const poolAlpha = Math.max(0.08, (1 - r.depthNorm) * 0.28);
      const poolCol = r.seg.index % 3 === 0 ? `rgba(242, 180, 74, ${poolAlpha})` : r.seg.index % 3 === 1 ? `rgba(88, 224, 138, ${poolAlpha * 0.85})` : `rgba(232, 78, 58, ${poolAlpha})`;
      ctx.fillStyle = poolCol;
      ctx.beginPath();
      ctx.ellipse(r.x1 - r.w1 * 0.56, r.y1, r.w1 * 0.34, Math.max(2, stripH * 1.8), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (segBiome.mood === 'night' && r.seg.index % 9 === 6 && r.w1 > 20) {
      const poolAlpha = Math.max(0.08, (1 - r.depthNorm) * 0.28);
      ctx.fillStyle = `rgba(244, 188, 86, ${poolAlpha})`;
      ctx.beginPath();
      ctx.ellipse(r.x1 + r.w1 * 0.56, r.y1, r.w1 * 0.34, Math.max(2, stripH * 1.8), 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Wet flagstone specular shimmer in rain
    if (segBiome.rainIntensity > 0.35 && alt && r.w1 > 26) {
      ctx.fillStyle = 'rgba(230, 236, 234, 0.09)';
      ctx.fillRect(r.x1 - r.w1 * 0.28, r.y2, r.w1 * 0.56, stripH);
    }

    // Inked stone slab edges
    ctx.strokeStyle = 'rgba(28, 25, 22, 0.48)';
    ctx.lineWidth = Math.max(1, Math.min(2.5, r.w1 * 0.008));
    ctx.beginPath();
    ctx.moveTo(r.x1 - r.w1, r.y1);
    ctx.lineTo(r.x2 - r.w2, r.y2);
    ctx.moveTo(r.x1 + r.w1, r.y1);
    ctx.lineTo(r.x2 + r.w2, r.y2);
    ctx.stroke();

    // Staggered flagstone mortar lines
    if (r.seg.index % 3 === 0) {
      ctx.strokeStyle = segBiome.isNight ? 'rgba(18, 22, 26, 0.5)' : 'rgba(32, 28, 24, 0.26)';
      ctx.beginPath();
      ctx.moveTo(r.x1 - r.w1, r.y1);
      ctx.lineTo(r.x1 + r.w1, r.y1);
      ctx.stroke();
    }
    if (r.w1 > 18) {
      ctx.strokeStyle = segBiome.isNight ? 'rgba(18, 22, 26, 0.38)' : 'rgba(32, 28, 24, 0.19)';
      const lanes = r.seg.index % 6 < 3 ? [-0.54, 0, 0.54] : [-0.72, -0.27, 0.27, 0.72];
      ctx.beginPath();
      for (const f of lanes) {
        ctx.moveTo(r.x1 + f * r.w1, r.y1);
        ctx.lineTo(r.x2 + f * r.w2, r.y2);
      }
      ctx.stroke();
    }

    // Gentle atmospheric distance fog band on far ground segments
    if (r.depthNorm > 0.38) {
      ctx.fillStyle = segBiome.fogColor;
      ctx.globalAlpha = Math.min(segBiome.fogAlpha, (r.depthNorm - 0.38) * segBiome.fogAlpha * 1.45);
      ctx.fillRect(0, r.y2, w, stripH);
      ctx.globalAlpha = 1;
    }
  }

  // Draw roadside props & road obstacles back-to-front with distance fog
  for (let i = rendered.length - 1; i >= 0; i--) {
    const r = rendered[i];
    const segBiome = getBiomeForSegment(r.seg.index);
    for (const p of r.seg.props) {
      drawRoadsideProp(
        ctx,
        p.kind,
        p.variant ?? 0,
        r.x1 + p.offsetX * r.w1,
        r.y1,
        p.scale,
        r.w1,
        meta.elapsed,
        segBiome,
        r.depthNorm,
      );
    }
    const obsList = obsBySeg.get(r.seg.index);
    if (obsList) {
      for (const obs of obsList) {
        drawRoadObstacle(ctx, obs, r.x1 + obs.laneX * r.w1, r.y1, r.w1, meta.elapsed, segBiome, r.depthNorm);
      }
    }
  }

  // Rain streaks, water ripples & night lantern motes
  drawWeatherAtmosphere(ctx, biome, meta.elapsed, speedRatio);

  // Foreground Samurai & Horse with biome-tuned rim light & hoof splashes
  drawPlayerSamuraiRider(ctx, shogun, meta.elapsed, biome);

  // Aged washi paper texture, vignette & brushed double frame with hanko corner seal
  drawComicFrameAndPaper(ctx, biome);

  ctx.restore();

  if (showHud) {
    drawShogunHud(ctx, shogun, biome, track, meta.elapsed);
  }
}
