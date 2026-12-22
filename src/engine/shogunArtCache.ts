/**
 * Offscreen procedural sumi-e & aged washi paper texture cache for
 * Senda del Samurái. Pre-rendering multi-layer ink washes, jagged
 * peaks, castle silhouettes, bay sailboats, storm clouds, and fibrous
 * parchment grain once per biome delivers rich woodblock illustration
 * quality at 60 FPS even on software Canvas renderers.
 */

import {
  SHOGUN_VIEW_HEIGHT,
  SHOGUN_VIEW_WIDTH,
  type ShogunBiomeSpec,
  type ShogunMood,
} from './shogunRules';

export const BACKDROP_WIDTH = 1280;
export const BACKDROP_HEIGHT = 276;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function drawInkSplatter(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  count: number,
  color: string,
  rng: () => number,
): void {
  ctx.save();
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const ang = rng() * Math.PI * 2;
    const dist = rng() * radius;
    const r = 0.7 + rng() * 2.2;
    ctx.globalAlpha = 0.14 + rng() * 0.36;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist * 0.65, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCloudBank(
  ctx: CanvasRenderingContext2D,
  w: number,
  yTop: number,
  yMax: number,
  color: string,
  alpha: number,
  seed: number,
): void {
  const rng = mulberry32(seed);
  const stampPuff = (cx: number, cy: number, rx: number, ry: number, localAlpha: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / Math.max(1, rx));
    const g = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
    g.addColorStop(0, color);
    g.addColorStop(0.55, color);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.globalAlpha = localAlpha;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  for (let i = 0; i < 28; i++) {
    const cx = rng() * w;
    const cy = yTop + rng() * (yMax - yTop);
    const rx = 85 + rng() * 165;
    const ry = 26 + rng() * 52;
    const a = alpha * (0.28 + rng() * 0.42);
    stampPuff(cx, cy, rx, ry, a);
    if (cx - rx < 0) stampPuff(cx + w, cy, rx, ry, a);
    if (cx + rx > w) stampPuff(cx - w, cy, rx, ry, a);
  }
}

/**
 * Generates jagged sumi-e granite / volcanic mountain ridges with
 * vertical brush-wash striations, crisp black contours, and subtle
 * mist separation along the lower slopes.
 */
function drawSumiMountainRange(
  ctx: CanvasRenderingContext2D,
  w: number,
  baseY: number,
  peaks: Array<{ x: number; h: number; width: number; skew?: number }>,
  fillTop: string,
  fillBottom: string,
  strokeColor: string,
  hatchAlpha: number,
  splatter: boolean,
  seed: number,
): void {
  const rng = mulberry32(seed);
  const grad = ctx.createLinearGradient(0, baseY - 190, 0, baseY + 12);
  grad.addColorStop(0, fillTop);
  grad.addColorStop(1, fillBottom);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, baseY + 20);

  const pts: Array<{ x: number; y: number }> = [];
  for (let x = 0; x <= w; x += 10) {
    let minY = baseY - 12;
    for (const p of peaks) {
      // Seamless wrap distance across BACKDROP_WIDTH
      let dx = x - p.x;
      if (dx > w * 0.5) dx -= w;
      if (dx < -w * 0.5) dx += w;
      const skew = p.skew ?? 0;
      const adj = dx < 0 ? dx * (1 - skew) : dx * (1 + skew);
      const norm = Math.abs(adj) / p.width;
      if (norm < 1) {
        // Sharp dramatic granite profile rather than rounded sine lumps
        const profile = Math.pow(1 - norm, 1.38);
        const crag =
          Math.sin(x * 0.08 + seed) * 5.5 +
          Math.cos(x * 0.21 + seed * 1.7) * 3.0;
        const py = baseY - p.h * profile + crag * (1 - norm * 0.4);
        if (py < minY) minY = py;
      }
    }
    pts.push({ x, y: minY });
    ctx.lineTo(x, minY);
  }
  ctx.lineTo(w, baseY + 20);
  ctx.closePath();

  ctx.fillStyle = grad;
  ctx.fill();

  // Clip vertical ink-wash striations & dry-brush crevices inside silhouette
  ctx.save();
  ctx.clip();
  for (const p of peaks) {
    const numStrokes = Math.round(p.width / 11);
    for (let i = 0; i < numStrokes; i++) {
      const sx = p.x + (rng() - 0.5) * p.width * 1.5;
      const syTop = baseY - p.h * (0.28 + rng() * 0.7);
      const syBot = baseY + 12;
      const shadeSide = sx > p.x ? 1 : -1;
      ctx.strokeStyle =
        shadeSide > 0
          ? `rgba(20, 22, 24, ${hatchAlpha * (0.45 + rng() * 0.55)})`
          : `rgba(235, 232, 220, ${hatchAlpha * 0.22})`;
      ctx.lineWidth = 1 + rng() * 2.6;
      ctx.beginPath();
      ctx.moveTo(sx, syTop);
      ctx.quadraticCurveTo(
        sx + shadeSide * (6 + rng() * 14),
        (syTop + syBot) * 0.5,
        sx + shadeSide * (14 + rng() * 26),
        syBot,
      );
      ctx.stroke();
    }
    if (splatter) {
      drawInkSplatter(ctx, p.x + p.width * 0.28, baseY - p.h * 0.55, 26, 8, strokeColor, rng);
    }
  }
  ctx.restore();

  // Bold tapered sumi-e ridge contour line
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 2.1;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  pts.forEach((pt, idx) => {
    if (idx === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  });
  ctx.stroke();
  ctx.restore();
}

function drawBackdropCastleKeep(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  scale: number,
  litWindows: boolean,
): void {
  ctx.save();
  ctx.translate(x, baseY);
  ctx.scale(scale, scale);

  // Craggy granite foundation wall (ishigaki)
  ctx.fillStyle = '#4B4E4F';
  ctx.strokeStyle = '#1B1D1D';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-48, 44);
  ctx.lineTo(-34, 8);
  ctx.lineTo(34, 8);
  ctx.lineTo(50, 44);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Subtle stone masonry lines
  ctx.strokeStyle = 'rgba(26, 28, 28, 0.35)';
  ctx.lineWidth = 0.8;
  for (let row = 14; row < 40; row += 7) {
    ctx.beginPath();
    ctx.moveTo(-36 - (row - 8) * 0.22, row);
    ctx.lineTo(36 + (row - 8) * 0.22, row);
    ctx.stroke();
  }

  // Three white plastered tiered keeps with sweeping dark slate roofs
  const tiers = [
    { w: 58, h: 17, y: -9 },
    { w: 42, h: 15, y: -26 },
    { w: 26, h: 13, y: -41 },
  ];
  for (const t of tiers) {
    ctx.fillStyle = litWindows ? '#2C3035' : '#DED7C4';
    ctx.strokeStyle = '#1B1C1B';
    ctx.lineWidth = 1.2;
    ctx.fillRect(-t.w / 2, t.y, t.w, t.h);
    ctx.strokeRect(-t.w / 2, t.y, t.w, t.h);

    if (litWindows) {
      ctx.fillStyle = 'rgba(242, 186, 84, 0.85)';
      const cols = Math.max(2, Math.floor(t.w / 14));
      for (let c = 0; c < cols; c++) {
        const wx = -t.w / 2 + 6 + c * ((t.w - 14) / Math.max(1, cols - 1));
        ctx.fillRect(wx, t.y + 4, 4, 6);
      }
    } else {
      ctx.fillStyle = 'rgba(30, 30, 28, 0.52)';
      ctx.fillRect(-t.w / 4, t.y + 4, t.w / 2, 3);
    }

    // Sweeping concave tiled roof
    ctx.fillStyle = litWindows ? '#161B21' : '#262C30';
    ctx.beginPath();
    ctx.moveTo(-t.w / 2 - 14, t.y + 2);
    ctx.quadraticCurveTo(-t.w / 4, t.y - 2, 0, t.y - 10);
    ctx.quadraticCurveTo(t.w / 4, t.y - 2, t.w / 2 + 14, t.y + 2);
    ctx.lineTo(t.w / 2 + 7, t.y - 7);
    ctx.lineTo(0, t.y - 13);
    ctx.lineTo(-t.w / 2 - 7, t.y - 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  // Golden shachihoko finials
  ctx.fillStyle = '#C99E4E';
  ctx.fillRect(-10, -56, 3, 6);
  ctx.fillRect(7, -56, 3, 6);
  ctx.restore();
}

function drawDistantHarborTownAndBoats(
  ctx: CanvasRenderingContext2D,
  w: number,
  horizonY: number,
  rng: () => number,
): void {
  // Calm blue-teal bay water band at base of coastal mountains
  const waterGrad = ctx.createLinearGradient(0, horizonY - 40, 0, horizonY + 12);
  waterGrad.addColorStop(0, '#96ADB0');
  waterGrad.addColorStop(0.55, '#688891');
  waterGrad.addColorStop(1, '#4C6E79');
  ctx.fillStyle = waterGrad;
  ctx.fillRect(0, horizonY - 38, w, 50);

  // Delicate ink water wash lines
  ctx.strokeStyle = 'rgba(240, 236, 224, 0.35)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 42; i++) {
    const rx = rng() * w;
    const ry = horizonY - 34 + rng() * 38;
    const len = 18 + rng() * 52;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx + len, ry);
    ctx.stroke();
  }

  // Harbor town gabled roofs on left cluster
  const clusters = [170, 810];
  for (const cx of clusters) {
    for (let i = 0; i < 7; i++) {
      const bx = cx + i * 26;
      const bh = 12 + (i % 3) * 5;
      const bw = 22 + (i % 2) * 8;
      const by = horizonY - 12 - (i % 2) * 4;
      ctx.fillStyle = '#3B3F3E';
      ctx.fillRect(bx, by - bh, bw, bh);
      ctx.fillStyle = '#23282B';
      ctx.beginPath();
      ctx.moveTo(bx - 5, by - bh + 2);
      ctx.lineTo(bx + bw / 2, by - bh - 9);
      ctx.lineTo(bx + bw + 5, by - bh + 2);
      ctx.closePath();
      ctx.fill();
      if (i % 2 === 0) {
        ctx.fillStyle = '#C93C2F';
        ctx.beginPath();
        ctx.arc(bx + bw * 0.5, by - bh * 0.45, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Traditional Japanese wooden sailboats across the bay
  const boats = [
    { x: 420, y: horizonY - 8, s: 0.9 },
    { x: 560, y: horizonY - 22, s: 0.62 },
    { x: 640, y: horizonY - 6, s: 1.05 },
    { x: 1090, y: horizonY - 14, s: 0.78 },
    { x: 1180, y: horizonY - 25, s: 0.52 },
  ];
  for (const b of boats) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.scale(b.s, b.s);
    // Hull
    ctx.fillStyle = '#4B3726';
    ctx.strokeStyle = '#1E1B18';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-22, 0);
    ctx.quadraticCurveTo(-4, 7, 24, -1);
    ctx.lineTo(18, -5);
    ctx.lineTo(-17, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Square billowing washi canvas sail
    ctx.fillStyle = '#EFE6D2';
    ctx.beginPath();
    ctx.moveTo(-2, -32);
    ctx.quadraticCurveTo(10, -18, 6, -5);
    ctx.lineTo(-10, -6);
    ctx.quadraticCurveTo(-8, -20, -2, -32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawGiantBackdropCedars(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number): void {
  const rng = mulberry32(seed);
  // Soft pale mist behind giant silhouettes
  const mistGrad = ctx.createLinearGradient(0, h - 130, 0, h);
  mistGrad.addColorStop(0, 'rgba(209, 216, 206, 0)');
  mistGrad.addColorStop(0.65, 'rgba(209, 216, 206, 0.58)');
  mistGrad.addColorStop(1, 'rgba(209, 216, 206, 0.85)');
  ctx.fillStyle = mistGrad;
  ctx.fillRect(0, h - 130, w, 130);

  // Towering misty cedar trunk shafts rising into upper canopy
  for (let i = 0; i < 16; i++) {
    const x = (i / 16) * w + (rng() - 0.5) * 44;
    const tw = 16 + rng() * 34;
    const lean = (rng() - 0.5) * 14;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(54, 62, 54, 0.42)' : 'rgba(38, 44, 38, 0.55)';
    ctx.beginPath();
    ctx.moveTo(x - tw * 0.6, h);
    ctx.lineTo(x - tw * 0.38 + lean, 0);
    ctx.lineTo(x + tw * 0.38 + lean, 0);
    ctx.lineTo(x + tw * 0.6, h);
    ctx.closePath();
    ctx.fill();

    // Subtle bark striations
    ctx.strokeStyle = 'rgba(20, 24, 20, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + lean * 0.2, h);
    ctx.lineTo(x + lean * 0.8, 0);
    ctx.stroke();
  }

  // Ink-splatter canopy fringe across top
  drawCloudBank(ctx, w, -18, 48, '#263027', 0.44, seed + 17);
  for (let i = 0; i < 24; i++) {
    drawInkSplatter(ctx, rng() * w, 14 + rng() * 58, 36, 10, '#1D251E', rng);
  }
}

function drawNightAlleyRooftops(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Distant moonlit indigo cloud washes
  drawCloudBank(ctx, w, 18, 120, '#324452', 0.32, 991);
  // Soft pale crescent-glow moon haze
  const moonGrad = ctx.createRadialGradient(w * 0.72, 68, 8, w * 0.72, 68, 92);
  moonGrad.addColorStop(0, 'rgba(235, 226, 198, 0.42)');
  moonGrad.addColorStop(0.32, 'rgba(218, 210, 186, 0.16)');
  moonGrad.addColorStop(1, 'rgba(218, 210, 186, 0)');
  ctx.fillStyle = moonGrad;
  ctx.fillRect(w * 0.72 - 100, -10, 200, 180);
  ctx.fillStyle = 'rgba(240, 232, 208, 0.76)';
  ctx.beginPath();
  ctx.arc(w * 0.72, 68, 20, 0, Math.PI * 2);
  ctx.fill();

  // Warm ambient city lantern haze along horizon
  const glow = ctx.createLinearGradient(0, h - 90, 0, h);
  glow.addColorStop(0, 'rgba(222, 152, 62, 0)');
  glow.addColorStop(0.65, 'rgba(186, 118, 48, 0.16)');
  glow.addColorStop(1, 'rgba(218, 142, 54, 0.28)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, h - 90, w, 90);

  // Silhouette castle keep glowing warm in the distance
  drawBackdropCastleKeep(ctx, 640, h - 42, 1.0, true);

  // Stepped dark timber machiya rooftops framing horizon
  const rng = mulberry32(411);
  for (let x = -20; x < w + 40; x += 48) {
    const rw = 50 + rng() * 28;
    const rh = 34 + rng() * 28;
    ctx.fillStyle = '#12171D';
    ctx.fillRect(x, h - rh, rw, rh);
    ctx.fillStyle = '#0D1116';
    ctx.beginPath();
    ctx.moveTo(x - 8, h - rh + 2);
    ctx.lineTo(x + rw * 0.5, h - rh - 14);
    ctx.lineTo(x + rw + 8, h - rh + 2);
    ctx.closePath();
    ctx.fill();
    // Occasional tiny warm amber glowing window
    if (rng() > 0.45) {
      ctx.fillStyle = 'rgba(236, 178, 78, 0.65)';
      ctx.fillRect(x + 12, h - rh + 10, 10, 10);
    }
    if (rng() > 0.65) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(220, 68, 52, 0.85)' : 'rgba(84, 214, 134, 0.8)';
      ctx.beginPath();
      ctx.arc(x + rw * 0.72, h - rh + 20, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function buildBackdropForBiome(biome: ShogunBiomeSpec): HTMLCanvasElement {
  const c = makeCanvas(BACKDROP_WIDTH, BACKDROP_HEIGHT);
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const w = BACKDROP_WIDTH;
  const h = BACKDROP_HEIGHT;
  const rng = mulberry32(biome.index * 1337 + 77);

  // Rich vertical ink-wash sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, biome.skyTop);
  sky.addColorStop(0.55, biome.skyMid);
  sky.addColorStop(1, biome.skyHorizon);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal woodblock wash grain in sky
  ctx.fillStyle = biome.isNight ? 'rgba(255, 255, 255, 0.015)' : 'rgba(104, 88, 64, 0.032)';
  for (let y = 8; y < h; y += 9) {
    ctx.fillRect(0, y, w, 1 + (y % 2));
  }

  if (biome.mood === 'shrine') {
    // Brooding storm-silver mist sky over ancient cedar mountain shrine
    drawCloudBank(ctx, w, 0, 118, '#283033', 0.45, 101);
    drawCloudBank(ctx, w, 40, 150, '#E0E5DC', 0.24, 102);
    drawSumiMountainRange(
      ctx,
      w,
      h - 14,
      [
        { x: 180, h: 150, width: 220, skew: 0.1 },
        { x: 520, h: 168, width: 240, skew: -0.14 },
        { x: 930, h: 145, width: 230, skew: 0.08 },
      ],
      biome.mountainFar,
      '#B5BEB7',
      'rgba(40,46,42,0.35)',
      0.16,
      false,
      201,
    );
    drawGiantBackdropCedars(ctx, w, h, 303);
  } else if (biome.mood === 'bay') {
    // Iconic coastal castle bay: aged washi sky, huge vermilion sun, sailboats & castle keep!
    const sunX = 760;
    const sunY = 92;
    const sunHalo = ctx.createRadialGradient(sunX, sunY, 18, sunX, sunY, 92);
    sunHalo.addColorStop(0, 'rgba(196, 72, 52, 0.34)');
    sunHalo.addColorStop(0.55, 'rgba(196, 72, 52, 0.12)');
    sunHalo.addColorStop(1, 'rgba(196, 72, 52, 0)');
    ctx.fillStyle = sunHalo;
    ctx.fillRect(sunX - 100, sunY - 100, 200, 200);
    // Textured muted vermilion disc
    ctx.fillStyle = biome.sunColor;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 44, 0, Math.PI * 2);
    ctx.fill();
    // Subtle ink-wash cloud band drifting across lower sun
    drawCloudBank(ctx, w, 72, 136, '#EFE8D8', 0.42, 402);

    // Distant blue-slate coastal mountains
    drawSumiMountainRange(
      ctx,
      w,
      h - 28,
      [
        { x: 140, h: 120, width: 210, skew: 0.12 },
        { x: 460, h: 138, width: 220, skew: -0.08 },
        { x: 840, h: 134, width: 250, skew: 0.15 },
        { x: 1120, h: 108, width: 190, skew: -0.1 },
      ],
      '#6E8189',
      '#B4C1BF',
      'rgba(32, 40, 42, 0.45)',
      0.24,
      false,
      405,
    );
    // Cliffside white castle keep overlooking the bay
    drawBackdropCastleKeep(ctx, 290, h - 76, 1.05, false);
    drawBackdropCastleKeep(ctx, 975, h - 62, 0.72, false);
    // Coastal harbor roofs, teal water & sailboats
    drawDistantHarborTownAndBoats(ctx, w, h, rng);
  } else if (biome.mood === 'storm') {
    // Brooding dark charcoal storm clouds & jagged vertical granite peaks!
    drawCloudBank(ctx, w, -12, 92, '#14171A', 0.65, 601);
    drawCloudBank(ctx, w, 36, 132, '#2B3136', 0.48, 602);
    drawSumiMountainRange(
      ctx,
      w,
      h - 8,
      [
        { x: 110, h: 218, width: 165, skew: -0.2 },
        { x: 350, h: 176, width: 155, skew: 0.18 },
        { x: 560, h: 232, width: 185, skew: -0.08 },
        { x: 820, h: 195, width: 170, skew: 0.14 },
        { x: 1080, h: 224, width: 180, skew: -0.16 },
      ],
      '#4B5254',
      '#8F9796',
      'rgba(18, 20, 22, 0.72)',
      0.38,
      true,
      610,
    );
    drawSumiMountainRange(
      ctx,
      w,
      h + 6,
      [
        { x: 220, h: 128, width: 145, skew: 0.16 },
        { x: 690, h: 142, width: 155, skew: -0.14 },
        { x: 960, h: 122, width: 150, skew: 0.1 },
      ],
      '#2B3133',
      '#5C6464',
      'rgba(14, 15, 16, 0.85)',
      0.42,
      true,
      611,
    );
    // Bright misty valley cleft glow at base
    const cleft = ctx.createLinearGradient(0, h - 68, 0, h);
    cleft.addColorStop(0, 'rgba(186, 194, 190, 0)');
    cleft.addColorStop(1, 'rgba(186, 194, 190, 0.42)');
    ctx.fillStyle = cleft;
    ctx.fillRect(0, h - 68, w, 68);
  } else {
    drawNightAlleyRooftops(ctx, w, h);
  }

  return c;
}

function buildWashiOverlay(): HTMLCanvasElement {
  const w = SHOGUN_VIEW_WIDTH;
  const h = SHOGUN_VIEW_HEIGHT;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const rng = mulberry32(2026);

  // Subtle vertical aged parchment fold crease down the center (seen in ukiyo-e prints)
  const crease = ctx.createLinearGradient(w * 0.5 - 10, 0, w * 0.5 + 10, 0);
  crease.addColorStop(0, 'rgba(72, 58, 40, 0)');
  crease.addColorStop(0.5, 'rgba(72, 58, 40, 0.08)');
  crease.addColorStop(1, 'rgba(72, 58, 40, 0)');
  ctx.fillStyle = crease;
  ctx.fillRect(w * 0.5 - 10, 0, 20, h);

  // Fine organic mulberry paper fibers
  for (let i = 0; i < 420; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const len = 6 + rng() * 24;
    const ang = rng() * Math.PI;
    ctx.strokeStyle =
      rng() > 0.45 ? 'rgba(92, 74, 48, 0.055)' : 'rgba(248, 240, 218, 0.065)';
    ctx.lineWidth = 0.6 + rng() * 0.7;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Aged foxing speckles mostly near margins
  for (let i = 0; i < 160; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const edgeFactor = Math.max(
      Math.abs(x / w - 0.5) * 2,
      Math.abs(y / h - 0.5) * 2,
    );
    if (edgeFactor < 0.35 && rng() < 0.75) continue;
    ctx.fillStyle = 'rgba(112, 82, 48, 0.07)';
    ctx.beginPath();
    ctx.arc(x, y, 0.9 + rng() * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Warm woodblock edge vignette
  const vig = ctx.createRadialGradient(
    w * 0.5,
    h * 0.5,
    w * 0.32,
    w * 0.5,
    h * 0.5,
    w * 0.74,
  );
  vig.addColorStop(0, 'rgba(38, 30, 20, 0)');
  vig.addColorStop(0.75, 'rgba(38, 30, 20, 0.06)');
  vig.addColorStop(1, 'rgba(32, 24, 16, 0.28)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  return c;
}

const backdropCache = new Map<ShogunMood, HTMLCanvasElement>();
let washiCache: HTMLCanvasElement | null = null;

export function getBiomeBackdropCanvas(biome: ShogunBiomeSpec): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const cached = backdropCache.get(biome.mood);
  if (cached) return cached;
  const built = buildBackdropForBiome(biome);
  backdropCache.set(biome.mood, built);
  return built;
}

export function getWashiOverlayCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (!washiCache) {
    washiCache = buildWashiOverlay();
  }
  return washiCache;
}
