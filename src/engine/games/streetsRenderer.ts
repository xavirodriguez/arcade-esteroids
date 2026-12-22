import type { Entity } from '@tiny-aster/core';
import {
  LANE_MIN_Z,
  STREET_VIEW_HEIGHT,
  STREET_VIEW_WIDTH,
  sortEntitiesByDepth,
} from '../streetsRules';
import type { StreetStageSpec } from '../streetsStages';
import type {
  FighterComponent,
  MetaStateComponent,
  StreetPickupComponent,
  StreetPropComponent,
  StreetStateComponent,
  StudioWorld,
} from './shared';

interface SkylineBuilding {
  x: number;
  w: number;
  h: number;
  color: string;
  litColor: string;
  seed: number;
}

const SKYLINE: SkylineBuilding[] = [
  { x: 0, w: 96, h: 120, color: '#141926', litColor: '#FDE68A', seed: 1 },
  { x: 90, w: 72, h: 162, color: '#101520', litColor: '#FDBA74', seed: 2 },
  { x: 156, w: 112, h: 98, color: '#171C2B', litColor: '#FCA5A5', seed: 3 },
  { x: 262, w: 86, h: 185, color: '#0F131E', litColor: '#FDE68A', seed: 4 },
  { x: 342, w: 108, h: 132, color: '#151B28', litColor: '#BAE6FD', seed: 5 },
  { x: 444, w: 94, h: 152, color: '#111622', litColor: '#FDBA74', seed: 6 },
  { x: 530, w: 124, h: 110, color: '#161B2A', litColor: '#FDE68A', seed: 7 },
  { x: 646, w: 88, h: 174, color: '#10141F', litColor: '#FCA5A5', seed: 8 },
  { x: 726, w: 110, h: 126, color: '#141A27', litColor: '#FDE68A', seed: 9 },
  { x: 828, w: 94, h: 158, color: '#0F131D', litColor: '#93C5FD', seed: 10 },
];

const ARCHETYPE_PALETTES = {
  hero: { skin: '#F1C27D', hair: '#3B2818', jacket: '#F8FAFC', shirt: '#1E293B', pants: '#2563EB', shoes: '#F59E0B', accent: '#EF4444' },
  galsia: { skin: '#E6B17E', hair: '#2B1A14', jacket: '#B91C1C', shirt: '#FCA5A5', pants: '#1F2937', shoes: '#111827', accent: '#EF4444' },
  signal: { skin: '#D49A6A', hair: '#0F172A', jacket: '#0891B2', shirt: '#E0F2FE', pants: '#1E293B', shoes: '#F8FAFC', accent: '#22D3EE' },
  donovan: { skin: '#C68642', hair: '#111827', jacket: '#D97706', shirt: '#FEF3C7', pants: '#374151', shoes: '#111827', accent: '#F59E0B' },
  boss: { skin: '#D6A478', hair: '#1F2937', jacket: '#7F1D1D', shirt: '#111827', pants: '#0F172A', shoes: '#B45309', accent: '#F43F5E' },
};

export function drawStreetBackground(
  ctx: CanvasRenderingContext2D,
  cameraX: number,
  elapsed: number,
  stage: StreetStageSpec,
): void {
  const w = STREET_VIEW_WIDTH;
  const h = STREET_VIEW_HEIGHT;
  const pal = stage.palette;

  // Stage-specific sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, 220);
  sky.addColorStop(0, pal.skyTop);
  sky.addColorStop(0.55, pal.skyMid);
  sky.addColorStop(1, pal.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, 220);

  // Horizon atmospheric glow
  const horizonGlow = ctx.createRadialGradient(w * 0.55, 198, 20, w * 0.55, 198, 420);
  horizonGlow.addColorStop(0, pal.horizonGlow);
  horizonGlow.addColorStop(0.6, pal.horizonSecondary);
  horizonGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = horizonGlow;
  ctx.fillRect(0, 40, w, 190);

  // Parallax skyline
  const speedParallax = stage.backdrop === 'elevator' ? 0.55 : 0.22;
  const skyParallax = -(cameraX * speedParallax) % 920;
  for (let pass = 0; pass < 2; pass++) {
    const ox = skyParallax + pass * 920;
    for (const b of SKYLINE) {
      const bx = ox + b.x;
      const by = 212 - b.h;
      ctx.fillStyle = pal.skylineTint;
      ctx.fillRect(bx, by, b.w, b.h);
      // Subtle crane silhouettes on docks
      if (stage.backdrop === 'dock' && b.seed % 3 === 0) {
        ctx.fillStyle = '#1E2D2F';
        ctx.fillRect(bx + 12, by - 46, 5, 48);
        ctx.fillRect(bx + 12, by - 46, 54, 4);
      }
      // Lit windows grid
      ctx.fillStyle = stage.backdrop === 'penthouse' ? '#FDE68A' : b.litColor;
      for (let wy = by + 12; wy < 198; wy += 16) {
        for (let wx = bx + 10; wx < bx + b.w - 14; wx += 14) {
          const hash = (wx * 7 + wy * 13 + b.seed * 31) % 11;
          if (hash < 4) {
            ctx.globalAlpha = hash === 0 ? 0.55 : 0.25;
            ctx.fillRect(wx, wy, 7, 8);
          }
        }
      }
      ctx.globalAlpha = 1;
    }
  }

  // Harbor shimmering water band for bridge / dock stages
  if (stage.backdrop === 'bridge' || stage.backdrop === 'dock') {
    ctx.fillStyle = stage.backdrop === 'bridge' ? '#0B2336' : '#0B2424';
    ctx.fillRect(0, 152, w, 34);
    ctx.fillStyle = stage.backdrop === 'bridge' ? 'rgba(56,189,248,0.25)' : 'rgba(52,211,153,0.22)';
    for (let i = 0; i < 18; i++) {
      const wx = ((i * 58 - cameraX * 0.35 + Math.sin(elapsed * 2 + i) * 14) % (w + 60) + (w + 60)) % (w + 60) - 30;
      ctx.fillRect(wx, 160 + (i % 3) * 8, 28, 2);
    }
  }

  // Back wall / architectural backdrop (1:1 scrolling with stage)
  const wallTop = stage.backdrop === 'elevator' ? 148 : 166;
  const wallBottom = LANE_MIN_Z - 14;
  ctx.fillStyle = pal.wallBg;
  if (stage.backdrop !== 'elevator') {
    ctx.fillRect(0, wallTop, w, wallBottom - wallTop);
  } else {
    // Open glass elevator panoramic frame
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.fillRect(0, wallTop, w, wallBottom - wallTop);
  }

  // Repeating bays tailored to each stage's backdropStyle
  const startBay = Math.floor(cameraX / 160) * 160;
  for (let sx = startBay - 160; sx < cameraX + w + 160; sx += 160) {
    const screenX = sx - cameraX;
    const idx = Math.abs(Math.floor(sx / 160)) % 3;

    if (stage.backdrop === 'bridge') {
      // Steel truss girders
      ctx.strokeStyle = '#3B526B';
      ctx.lineWidth = 4;
      ctx.strokeRect(screenX + 2, wallTop + 2, 156, wallBottom - wallTop - 4);
      ctx.beginPath();
      ctx.moveTo(screenX + 4, wallBottom);
      ctx.lineTo(screenX + 80, wallTop + 8);
      ctx.lineTo(screenX + 156, wallBottom);
      ctx.stroke();
    } else if (stage.backdrop === 'dock') {
      // Corrugated shipping containers
      const cColor = idx === 0 ? '#1F4B43' : idx === 1 ? '#7C2D12' : '#1E3A5F';
      ctx.fillStyle = cColor;
      ctx.fillRect(screenX + 4, wallTop + 8, 150, wallBottom - wallTop - 8);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      for (let rx = 14; rx < 148; rx += 12) {
        ctx.fillRect(screenX + rx, wallTop + 12, 3, wallBottom - wallTop - 16);
      }
    } else if (stage.backdrop === 'factory') {
      // Industrial wall + glowing furnace grates
      ctx.fillStyle = idx === 1 ? pal.wallAlt : pal.wallBg;
      ctx.fillRect(screenX, wallTop, 152, wallBottom - wallTop);
      ctx.fillStyle = '#3F2B24';
      ctx.fillRect(screenX + 2, wallTop, 12, wallBottom - wallTop);
      if (idx !== 2) {
        const pulse = 0.55 + Math.sin(elapsed * 4 + sx * 0.02) * 0.2;
        ctx.fillStyle = `rgba(249, 115, 22, ${pulse})`;
        ctx.fillRect(screenX + 34, wallTop + 34, 88, 52);
        ctx.fillStyle = '#1F1412';
        for (let gy = wallTop + 42; gy < wallTop + 86; gy += 10) {
          ctx.fillRect(screenX + 34, gy, 88, 4);
        }
      }
    } else if (stage.backdrop === 'dojo') {
      // Sliding shoji paper panels with lacquer framing
      ctx.fillStyle = '#7F1D1D';
      ctx.fillRect(screenX, wallTop, 156, wallBottom - wallTop);
      ctx.fillStyle = idx === 1 ? '#FDE68A' : '#FEF3C7';
      ctx.globalAlpha = 0.16;
      ctx.fillRect(screenX + 14, wallTop + 16, 128, wallBottom - wallTop - 22);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#451A03';
      ctx.lineWidth = 2;
      for (let gx = 14; gx <= 142; gx += 32) {
        ctx.beginPath();
        ctx.moveTo(screenX + gx, wallTop + 16);
        ctx.lineTo(screenX + gx, wallBottom - 6);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(screenX + 14, wallTop + 48);
      ctx.lineTo(screenX + 142, wallTop + 48);
      ctx.stroke();
    } else if (stage.backdrop === 'arcade') {
      // Retro glowing arcade cabinets row
      ctx.fillStyle = pal.wallBg;
      ctx.fillRect(screenX, wallTop, 156, wallBottom - wallTop);
      for (let c = 0; c < 3; c++) {
        const cx = screenX + 16 + c * 46;
        ctx.fillStyle = '#1E2544';
        ctx.fillRect(cx, wallTop + 26, 36, wallBottom - wallTop - 26);
        ctx.fillStyle = c === 0 ? '#22D3EE' : c === 1 ? '#E879F9' : '#FDE047';
        ctx.globalAlpha = 0.72 + Math.sin(elapsed * 5 + c + sx * 0.01) * 0.18;
        ctx.fillRect(cx + 5, wallTop + 34, 26, 18);
        ctx.globalAlpha = 1;
      }
    } else if (stage.backdrop === 'bar') {
      // Velvet draped nightclub panels + soft spotlight beams
      ctx.fillStyle = idx === 1 ? pal.wallAlt : pal.wallBg;
      ctx.fillRect(screenX, wallTop, 154, wallBottom - wallTop);
      ctx.fillStyle = 'rgba(236, 72, 153, 0.25)';
      ctx.fillRect(screenX + 14, wallTop + 12, 6, wallBottom - wallTop - 12);
      ctx.fillRect(screenX + 132, wallTop + 12, 6, wallBottom - wallTop - 12);
      ctx.fillStyle = 'rgba(251, 113, 133, 0.08)';
      ctx.beginPath();
      ctx.moveTo(screenX + 76, wallTop);
      ctx.lineTo(screenX + 26, wallBottom + 110);
      ctx.lineTo(screenX + 126, wallBottom + 110);
      ctx.closePath();
      ctx.fill();
    } else if (stage.backdrop === 'elevator') {
      // Moving steel mullions + high-altitude glass rail
      ctx.strokeStyle = '#64748B';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(screenX + 4, wallTop);
      ctx.lineTo(screenX + 4, wallBottom);
      ctx.stroke();
      ctx.fillStyle = '#334155';
      ctx.fillRect(screenX, wallBottom - 16, 160, 5);
      // Fast vertical floor line shimmer suggesting ascent
      const beamY = ((elapsed * 180 + sx * 0.3) % 120) + wallTop;
      ctx.fillStyle = 'rgba(147, 197, 253, 0.22)';
      ctx.fillRect(screenX + 8, beamY, 148, 3);
    } else if (stage.backdrop === 'penthouse') {
      // Gold-trimmed marble columns + crimson drapes
      ctx.fillStyle = pal.wallBg;
      ctx.fillRect(screenX, wallTop, 156, wallBottom - wallTop);
      ctx.fillStyle = '#7F1D1D';
      ctx.fillRect(screenX + 20, wallTop + 14, 116, wallBottom - wallTop - 14);
      ctx.fillStyle = '#B45309';
      ctx.fillRect(screenX + 4, wallTop, 14, wallBottom - wallTop);
      ctx.fillRect(screenX + 138, wallTop, 14, wallBottom - wallTop);
      // Warm chandelier glow overhead
      ctx.fillStyle = 'rgba(251, 191, 36, 0.12)';
      ctx.beginPath();
      ctx.arc(screenX + 78, wallTop + 26, 44, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // City & Alley brick storefronts
      ctx.fillStyle = idx === 1 ? pal.wallAlt : idx === 2 ? pal.wallAccent : pal.wallBg;
      ctx.fillRect(screenX, wallTop, 152, wallBottom - wallTop);
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      for (let by = wallTop + 14; by < wallBottom; by += 14) {
        ctx.fillRect(screenX, by, 152, 1);
      }
      if (idx === 0) {
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(screenX + 22, wallTop + 26, 74, 54);
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2;
        ctx.strokeRect(screenX + 22, wallTop + 26, 74, 54);
        ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
        ctx.fillRect(screenX + 24, wallTop + 28, 70, 50);
        ctx.fillStyle = '#161B24';
        ctx.fillRect(screenX + 108, wallTop + 24, 32, wallBottom - (wallTop + 24));
        ctx.strokeStyle = '#475569';
        ctx.strokeRect(screenX + 108, wallTop + 24, 32, wallBottom - (wallTop + 24));
      } else if (idx === 1) {
        ctx.fillStyle = '#2A313E';
        ctx.fillRect(screenX + 18, wallTop + 26, 116, wallBottom - (wallTop + 26));
        ctx.fillStyle = '#171C24';
        for (let ry = wallTop + 34; ry < wallBottom; ry += 10) {
          ctx.fillRect(screenX + 18, ry, 116, 2);
        }
      } else {
        ctx.fillStyle = '#0C1017';
        ctx.fillRect(screenX + 20, wallTop + 22, 112, wallBottom - (wallTop + 22));
        ctx.strokeStyle = 'rgba(148,163,184,0.22)';
        ctx.lineWidth = 1;
        for (let fx = 28; fx < 130; fx += 14) {
          ctx.beginPath();
          ctx.moveTo(screenX + fx, wallTop + 22);
          ctx.lineTo(screenX + fx + 12, wallBottom);
          ctx.stroke();
        }
      }
      // Fire escape rails in Alley stage
      if (stage.backdrop === 'alley' && idx === 1) {
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 2;
        ctx.strokeRect(screenX + 18, wallTop + 12, 116, 24);
        ctx.beginPath();
        ctx.moveTo(screenX + 34, wallTop + 36);
        ctx.lineTo(screenX + 110, wallBottom - 6);
        ctx.stroke();
      }
    }

    // Top cornice
    ctx.fillStyle = pal.cornice;
    ctx.fillRect(screenX, wallTop, 160, 8);
  }

  // Stage-specific glowing signs
  for (const sign of stage.signs) {
    const sx = sign.x - cameraX;
    if (sx + sign.w < -40 || sx > w + 40) continue;
    const flicker = 0.92 + Math.sin(elapsed * 6 + sign.x) * 0.08;
    ctx.fillStyle = sign.glow;
    ctx.globalAlpha = flicker;
    ctx.fillRect(sx - 12, wallTop - 16, sign.w + 24, sign.h + 24);
    ctx.globalAlpha = 1;
    ctx.fillStyle = sign.bg;
    ctx.fillRect(sx, wallTop - 6, sign.w, sign.h);
    ctx.strokeStyle = sign.fg;
    ctx.lineWidth = 2;
    ctx.strokeRect(sx, wallTop - 6, sign.w, sign.h);
    ctx.fillStyle = sign.fg;
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sign.text, sx + sign.w / 2, wallTop - 6 + sign.h / 2 + 1);
  }

  // Sidewalk / deck slab
  ctx.fillStyle = pal.sidewalk;
  ctx.fillRect(0, wallBottom, w, 34);
  ctx.fillStyle = pal.curbTop;
  ctx.fillRect(0, wallBottom + 30, w, 5);
  ctx.fillStyle = pal.curbSide;
  ctx.fillRect(0, wallBottom + 35, w, 6);

  // Expansion joints / wood deck planks
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.lineWidth = 2;
  const startJoint = Math.floor(cameraX / 76) * 76;
  for (let jx = startJoint; jx < cameraX + w + 80; jx += 76) {
    const sx = jx - cameraX;
    ctx.beginPath();
    ctx.moveTo(sx, wallBottom);
    ctx.lineTo(sx - 14, wallBottom + 30);
    ctx.stroke();
  }

  // Road / floor surface
  const roadTop = wallBottom + 41;
  const roadGrad = ctx.createLinearGradient(0, roadTop, 0, h);
  roadGrad.addColorStop(0, pal.roadTop);
  roadGrad.addColorStop(0.55, pal.roadMid);
  roadGrad.addColorStop(1, pal.roadBottom);
  ctx.fillStyle = roadGrad;
  ctx.fillRect(0, roadTop, w, h - roadTop);

  // Penthouse red carpet runner with gold trim!
  if (stage.backdrop === 'penthouse') {
    ctx.fillStyle = '#5C111B';
    ctx.fillRect(0, 368, w, 86);
    ctx.fillStyle = '#D97706';
    ctx.fillRect(0, 366, w, 4);
    ctx.fillRect(0, 452, w, 4);
  } else {
    ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.fillRect(0, roadTop + 2, w, 2);
    ctx.fillStyle = pal.laneStripe;
    const dashStart = Math.floor(cameraX / 110) * 110;
    for (let dx = dashStart; dx < cameraX + w + 120; dx += 110) {
      ctx.fillRect(dx - cameraX, 412, 58, 6);
    }
  }

  // Foreground bottom curb edge
  ctx.fillStyle = pal.bottomCurb;
  ctx.fillRect(0, h - 22, w, 4);
  ctx.fillStyle = pal.bottomBg;
  ctx.fillRect(0, h - 18, w, 18);

  // Streetlamps / hanging dojo lanterns with warm light pools
  const lampStart = Math.floor(cameraX / 360) * 360;
  for (let lx = lampStart; lx < cameraX + w + 360; lx += 360) {
    const sx = lx - cameraX + 80;
    if (sx < -140 || sx > w + 140) continue;
    ctx.fillStyle = pal.lampPole;
    ctx.fillRect(sx - 3, 126, 6, wallBottom - 120);
    ctx.fillRect(sx - 3, 124, 24, 5);
    if (stage.backdrop === 'dojo') {
      // Red swaying paper lantern
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.ellipse(sx + 20, 144 + Math.sin(elapsed * 2 + lx) * 1.5, 9, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FEF08A';
      ctx.fillRect(sx + 16, 131, 8, 3);
    } else {
      ctx.fillStyle = pal.lampBulb;
      ctx.fillRect(sx + 14, 128, 12, 5);
    }
    const pool = ctx.createRadialGradient(sx + 20, 326, 8, sx + 20, 326, 120);
    pool.addColorStop(0, pal.lampPool);
    pool.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.ellipse(sx + 20, 326, 130, 48, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Diagonal rain overlay for Callejón de la Lluvia
  if (stage.backdrop === 'alley') {
    ctx.strokeStyle = 'rgba(165, 180, 252, 0.24)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < 42; i++) {
      const rx = ((i * 37 - elapsed * 240) % (w + 120) + (w + 120)) % (w + 120) - 60;
      const ry = ((i * 73 + elapsed * 680) % h);
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 8, ry + 22);
    }
    ctx.stroke();
  }
}

export function drawStreetProp(
  ctx: CanvasRenderingContext2D,
  x: number,
  prop: StreetPropComponent,
  cameraX: number,
): void {
  const sx = x - cameraX;
  const sy = prop.z;
  if (sx < -80 || sx > STREET_VIEW_WIDTH + 80) return;

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(sx, sy + 2, 24, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  const flash = prop.hitFlash > 0;
  if (prop.kind === 'crate') {
    ctx.fillStyle = flash ? '#FFFFFF' : '#92400E';
    ctx.fillRect(sx - 20, sy - 40, 40, 40);
    ctx.fillStyle = flash ? '#FFFFFF' : '#B45309';
    ctx.fillRect(sx - 16, sy - 36, 32, 32);
    if (!flash) {
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 3;
      ctx.strokeRect(sx - 20, sy - 40, 40, 40);
      ctx.beginPath();
      ctx.moveTo(sx - 18, sy - 38);
      ctx.lineTo(sx + 18, sy - 2);
      ctx.moveTo(sx + 18, sy - 38);
      ctx.lineTo(sx - 18, sy - 2);
      ctx.stroke();
    }
  } else {
    // Oil drum barrel
    ctx.fillStyle = flash ? '#FFFFFF' : '#334155';
    ctx.beginPath();
    ctx.roundRect(sx - 18, sy - 46, 36, 46, 6);
    ctx.fill();
    if (!flash) {
      ctx.fillStyle = '#B91C1C';
      ctx.fillRect(sx - 18, sy - 30, 36, 14);
      ctx.fillStyle = '#64748B';
      ctx.beginPath();
      ctx.ellipse(sx, sy - 44, 18, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#475569';
      ctx.fillRect(sx - 18, sy - 10, 36, 3);
    }
  }
}

export function drawStreetPickup(
  ctx: CanvasRenderingContext2D,
  x: number,
  pickup: StreetPickupComponent,
  cameraX: number,
): void {
  const sx = x - cameraX;
  const bob = Math.sin(pickup.bobPhase * 5) * 3;
  const sy = pickup.z - pickup.y + bob;
  if (sx < -40 || sx > STREET_VIEW_WIDTH + 40) return;

  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(sx, pickup.z + 2, 16, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle beacon ring
  ctx.strokeStyle =
    pickup.kind === 'chicken' ? 'rgba(251,191,36,0.5)' : pickup.kind === 'pipe' ? 'rgba(148,163,184,0.6)' : 'rgba(16,185,129,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(sx, pickup.z + 2, 18 + bob * 0.5, 7, 0, 0, Math.PI * 2);
  ctx.stroke();

  if (pickup.kind === 'chicken') {
    // Classic roast chicken plate!
    ctx.fillStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.ellipse(sx, sy - 4, 18, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#B45309';
    ctx.beginPath();
    ctx.ellipse(sx - 2, sy - 12, 12, 8, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.ellipse(sx - 4, sy - 14, 8, 4, -0.1, 0, Math.PI * 2);
    ctx.fill();
    // Bone
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(sx + 8, sy - 13, 9, 4);
    ctx.beginPath();
    ctx.arc(sx + 17, sy - 13, 3, 0, Math.PI * 2);
    ctx.arc(sx + 17, sy - 9, 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (pickup.kind === 'pipe') {
    ctx.save();
    ctx.translate(sx, sy - 12);
    ctx.rotate(-0.22);
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(-20, -4, 40, 7);
    ctx.fillStyle = '#475569';
    ctx.fillRect(-20, -4, 11, 7);
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(-9, -3, 28, 2);
    ctx.restore();
  } else {
    // Cash stack
    ctx.fillStyle = '#10B981';
    ctx.fillRect(sx - 12, sy - 16, 24, 14);
    ctx.fillStyle = '#047857';
    ctx.strokeStyle = '#6EE7B7';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(sx - 12, sy - 16, 24, 14);
    ctx.fillStyle = '#FDE68A';
    ctx.fillRect(sx - 3, sy - 16, 6, 14);
  }
}

export function drawFighter(
  ctx: CanvasRenderingContext2D,
  x: number,
  f: FighterComponent,
  cameraX: number,
  elapsed: number,
): void {
  const sx = x - cameraX;
  if (sx < -120 || sx > STREET_VIEW_WIDTH + 120) return;

  const isBoss = f.archetype === 'boss';
  const isHeavy = f.archetype === 'donovan';
  const scale = isBoss ? 1.32 : isHeavy ? 1.1 : 1;
  const pal = ARCHETYPE_PALETTES[f.archetype];

  // Blink while invulnerable
  if (f.invuln > 0 && f.action !== 'ko' && Math.floor(elapsed * 16) % 2 === 0) {
    return;
  }

  // Contact shadow stays on ground plane (z)
  const shadowScale = Math.max(0.45, 1 - f.y / 220);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.beginPath();
  ctx.ellipse(sx, f.z + 2, 24 * scale * shadowScale, 8.5 * scale * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Enemy attack telegraph ring on ground
  if (f.team === 'enemy' && f.telegraph > 0) {
    ctx.strokeStyle = isBoss ? '#F43F5E' : '#FDE68A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(sx + f.facing * 24, f.z + 2, 24 * scale, 10, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // KO / Knockdown tilt
  const fallen = f.action === 'knockdown' || f.action === 'ko';
  const sy = f.z - f.y;

  ctx.save();
  ctx.translate(sx, sy);
  if (f.action === 'ko') {
    ctx.globalAlpha = Math.max(0.15, 1 - Math.max(0, f.actionTimer - 0.35) * 1.4);
  }
  ctx.scale(f.facing * f.squashX * scale, f.squashY * scale);

  if (fallen) {
    ctx.rotate(-Math.PI * 0.44);
    ctx.translate(10, -8);
  }

  const walk = f.action === 'walk' ? Math.sin(f.walkPhase) : 0;
  const punchActive = f.action === 'attack';
  const flash = f.hitFlash > 0;
  const specialSpin = f.action === 'attack' && f.attackKind === 'special';

  if (specialSpin) {
    // Glowing golden blitz aura
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.78)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, -34, 58, 18, 0, elapsed * 18, elapsed * 18 + Math.PI * 1.6);
    ctx.stroke();
  }

  // Slight bob during idle/walk
  const bobY = f.action === 'walk' ? Math.abs(Math.sin(f.walkPhase)) * -3.5 : Math.sin(elapsed * 4) * -1;
  ctx.translate(0, bobY);

  // Legs
  const leftLegX = -7 + walk * 9;
  const rightLegX = 3 - walk * 9;
  ctx.fillStyle = flash ? '#FFFFFF' : pal.pants;
  if (f.action === 'attack' && (f.attackKind === 'jump_kick' || f.attackKind === 'enemy_kick' || specialSpin)) {
    ctx.fillRect(-10, -28, 13, 24);
    ctx.fillRect(2, -32, 32, 11); // extended kick
    ctx.fillStyle = flash ? '#FFFFFF' : pal.shoes;
    ctx.fillRect(30, -34, 12, 13);
  } else {
    ctx.fillRect(leftLegX, -28, 11, 24);
    ctx.fillRect(rightLegX, -28, 11, 24);
    ctx.fillStyle = flash ? '#FFFFFF' : pal.shoes;
    ctx.fillRect(leftLegX - 1, -6, 15, 7);
    ctx.fillRect(rightLegX - 1, -6, 15, 7);
  }

  // Torso / Jacket
  ctx.fillStyle = flash ? '#FFFFFF' : pal.jacket;
  ctx.beginPath();
  ctx.roundRect(-14, -58, 28, 32, 4);
  ctx.fill();

  // Inner shirt / vest detail
  if (!flash) {
    ctx.fillStyle = pal.shirt;
    ctx.fillRect(-3, -56, 12, 26);
    // Belt
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(-14, -31, 28, 5);
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(2, -31, 6, 5);
  }

  // Head
  ctx.fillStyle = flash ? '#FFFFFF' : pal.skin;
  ctx.beginPath();
  ctx.roundRect(-9, -76, 19, 19, 4);
  ctx.fill();

  // Hair & headband
  if (!flash) {
    ctx.fillStyle = pal.hair;
    ctx.fillRect(-10, -79, 21, 8);
    if (f.archetype === 'hero' || f.archetype === 'boss') {
      ctx.fillStyle = pal.accent;
      ctx.fillRect(-10, -73, 21, 4);
      // Trailing headband ribbon
      ctx.fillRect(-18, -72 + Math.sin(elapsed * 12) * 2, 10, 3);
    }
    // Eyes / grimace
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(2, -67, 4, 3);
    if (f.telegraph > 0) {
      ctx.fillStyle = '#FDE68A';
      ctx.fillRect(1, -68, 6, 4);
    }
  }

  // Arm / Punch / Weapon
  const isUpper = punchActive && (f.attackKind === 'uppercut' || f.attackKind === 'boss_cleave');
  const isCross = punchActive && (f.attackKind === 'cross' || f.attackKind === 'enemy_punch');
  const isJab = punchActive && f.attackKind === 'jab';

  if (f.weaponHits > 0 && f.team === 'player') {
    // Steel pipe held in hand!
    ctx.save();
    ctx.translate(punchActive ? 22 : 10, punchActive ? -48 : -44);
    ctx.rotate(punchActive ? -0.1 : -0.9);
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(0, -3, 38, 6);
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, -3, 9, 6);
    ctx.restore();
  }

  if (isUpper) {
    ctx.fillStyle = flash ? '#FFFFFF' : pal.skin;
    ctx.fillRect(8, -82, 11, 34);
    ctx.fillStyle = '#FDE68A';
    ctx.beginPath();
    ctx.arc(14, -84, 9, 0, Math.PI * 2);
    ctx.fill();
  } else if (isCross || isJab) {
    const ext = isCross ? 34 : 26;
    ctx.fillStyle = flash ? '#FFFFFF' : pal.jacket;
    ctx.fillRect(4, -52, ext - 10, 10);
    ctx.fillStyle = flash ? '#FFFFFF' : pal.skin;
    ctx.beginPath();
    ctx.arc(ext, -47, isCross ? 8 : 6.5, 0, Math.PI * 2);
    ctx.fill();
    if (!flash && f.team === 'player') {
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(ext - 6, -52, 6, 10);
    }
  } else {
    // Guard arm
    ctx.fillStyle = flash ? '#FFFFFF' : pal.jacket;
    ctx.fillRect(4, -52, 13, 10);
    ctx.fillStyle = flash ? '#FFFFFF' : pal.skin;
    ctx.beginPath();
    ctx.arc(18, -48, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Boss cleaver silhouette when boss attacks or telegraphs
  if (isBoss && (f.telegraph > 0 || f.action === 'attack')) {
    ctx.save();
    ctx.translate(16, -48);
    ctx.rotate(f.telegraph > 0 ? -1.4 : 0.2);
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(0, -10, 30, 14);
    ctx.fillStyle = '#991B1B';
    ctx.fillRect(24, -10, 6, 14);
    ctx.restore();
  }

  ctx.restore();

  // Enemy small world HP bar when damaged
  if (f.team === 'enemy' && f.hp < f.maxHp && f.hp > 0 && !isBoss) {
    const bw = 38;
    const bx = sx - bw / 2;
    const by = sy - 92 * scale;
    ctx.fillStyle = 'rgba(9,12,17,0.8)';
    ctx.fillRect(bx - 1, by - 1, bw + 2, 6);
    ctx.fillStyle = '#F43F5E';
    ctx.fillRect(bx, by, (f.hp / f.maxHp) * bw, 4);
  }
}

export function drawStreetHud(
  ctx: CanvasRenderingContext2D,
  world: StudioWorld,
  meta: MetaStateComponent,
  ss: StreetStateComponent,
  playerEntity: Entity,
  elapsed: number,
  stage: StreetStageSpec,
): void {
  const hero = playerEntity ? world.getMutableComponent(playerEntity, 'Fighter') : undefined;
  if (!hero) return;

  // Player top-left classic SoR2 HUD
  ctx.fillStyle = 'rgba(9, 12, 17, 0.82)';
  ctx.beginPath();
  ctx.roundRect(14, 14, 248, 56, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.4)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Name & Lives
  ctx.fillStyle = '#F59E0B';
  ctx.font = '700 13px "Bricolage Grotesque", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('AXEL', 26, 22);

  ctx.fillStyle = '#E2E8F0';
  ctx.font = '600 11px "JetBrains Mono", monospace';
  ctx.fillText(`x${meta.lives}`, 70, 23);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 13px "JetBrains Mono", monospace';
  ctx.fillText(String(meta.score).padStart(6, '0'), 250, 22);

  // Health bar with trailing damage ghost
  const barX = 26;
  const barY = 43;
  const barW = 224;
  const barH = 14;
  ctx.fillStyle = '#1E2430';
  ctx.fillRect(barX, barY, barW, barH);
  ctx.fillStyle = '#EF4444';
  ctx.fillRect(barX, barY, Math.max(0, hero.ghostHp / hero.maxHp) * barW, barH);
  ctx.fillStyle = hero.hp > 30 ? '#F59E0B' : '#F43F5E';
  ctx.fillRect(barX, barY, Math.max(0, hero.hp / hero.maxHp) * barW, barH);
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1;
  ctx.strokeRect(barX, barY, barW, barH);

  // Compact top-center stage plaque
  ctx.fillStyle = 'rgba(9, 12, 17, 0.78)';
  ctx.beginPath();
  ctx.roundRect(STREET_VIEW_WIDTH / 2 - 118, 14, 236, 30, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = stage.palette.accent;
  ctx.font = '700 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`P${stage.id}/10 · ${stage.name.toUpperCase()}`, STREET_VIEW_WIDTH / 2, 29);

  // Pipe durability indicator when equipped
  if (hero.weaponHits > 0) {
    ctx.fillStyle = 'rgba(9,12,17,0.85)';
    ctx.beginPath();
    ctx.roundRect(14, 76, 132, 24, 4);
    ctx.fill();
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`TUBERÍA · ${hero.weaponHits} golpes`, 22, 83);
  }

  // Last hit enemy HP bar (top-right, classic beat 'em up!)
  if (ss.lastHitEnemyId && ss.lastHitTimer > 0) {
    const enemy = world.getMutableComponent(ss.lastHitEnemyId, 'Fighter');
    if (enemy && enemy.hp > 0) {
      ctx.fillStyle = 'rgba(9, 12, 17, 0.84)';
      ctx.beginPath();
      ctx.roundRect(STREET_VIEW_WIDTH - 242, 14, 228, 48, 6);
      ctx.fill();
      ctx.strokeStyle = enemy.archetype === 'boss' ? stage.palette.bossAccent : 'rgba(148,163,184,0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = enemy.archetype === 'boss' ? stage.palette.bossAccent : '#F8FAFC';
      ctx.font = '700 12px "Bricolage Grotesque", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(enemy.name.toUpperCase(), STREET_VIEW_WIDTH - 230, 22);

      const ex = STREET_VIEW_WIDTH - 230;
      const ey = 40;
      const ew = 204;
      ctx.fillStyle = '#1E2430';
      ctx.fillRect(ex, ey, ew, 11);
      ctx.fillStyle = '#991B1B';
      ctx.fillRect(ex, ey, Math.max(0, enemy.ghostHp / enemy.maxHp) * ew, 11);
      ctx.fillStyle = enemy.archetype === 'boss' ? stage.palette.bossAccent : '#FB923C';
      ctx.fillRect(ex, ey, Math.max(0, enemy.hp / enemy.maxHp) * ew, 11);
    }
  }

  // Combo badge on mid-right when >= 2 hits
  if (ss.comboCount >= 2 && ss.comboTimer > 0) {
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#FDE68A';
    ctx.font = '700 28px "Bricolage Grotesque", sans-serif';
    ctx.fillText(`${ss.comboCount} HIT`, STREET_VIEW_WIDTH - 22, 90);
    ctx.fillStyle = '#F59E0B';
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.fillText('COMBO', STREET_VIEW_WIDTH - 22, 120);
  }

  // Dramatic Stage Intro Banner (first ~2.1s of every stage)
  if (ss.stageIntroTimer > 0) {
    const fade = Math.min(1, ss.stageIntroTimer * 2.2);
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.fillStyle = 'rgba(9, 12, 17, 0.8)';
    ctx.fillRect(0, 148, STREET_VIEW_WIDTH, 76);
    ctx.fillStyle = stage.palette.accent;
    ctx.fillRect(0, 148, STREET_VIEW_WIDTH, 2);
    ctx.fillRect(0, 222, STREET_VIEW_WIDTH, 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.fillStyle = stage.palette.accent;
    ctx.fillText(`PANTALLA ${stage.id} DE 10`, STREET_VIEW_WIDTH / 2, 170);
    ctx.font = '700 28px "Bricolage Grotesque", sans-serif';
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(stage.name.toUpperCase(), STREET_VIEW_WIDTH / 2, 198);
    ctx.restore();
  }

  // Classic GO → prompt when a zone is cleared!
  if (ss.goArrowTimer > 0 && ss.stageTransitionTimer <= 0 && Math.floor(elapsed * 4) % 2 === 0) {
    ctx.save();
    ctx.fillStyle = '#F59E0B';
    ctx.font = '700 28px "Bricolage Grotesque", sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText('AVANZA →', STREET_VIEW_WIDTH - 26, 200);
    ctx.restore();
  }
}

export function renderStreetWorld(
  ctx: CanvasRenderingContext2D,
  world: StudioWorld,
  meta: MetaStateComponent,
  ss: StreetStateComponent,
  playerEntity: Entity,
  showHud: boolean,
  stage: StreetStageSpec,
): void {
  ctx.save();
  if (meta.shake > 0.01) {
    const mag = meta.shake * meta.shake * 11;
    ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
  }

  drawStreetBackground(ctx, ss.cameraX, meta.elapsed, stage);

  // Depth-sorted draw queue (props, pickups, fighters)
  type DrawItem = { id: number; z: number; kind: 'fighter' | 'prop' | 'pickup' };
  const items: DrawItem[] = [];

  for (const e of world.query('StreetProp', 'Transform')) {
    const p = world.getMutableComponent(e, 'StreetProp');
    if (p) items.push({ id: e, z: p.z, kind: 'prop' });
  }
  for (const e of world.query('StreetPickup', 'Transform')) {
    const p = world.getMutableComponent(e, 'StreetPickup');
    if (p) items.push({ id: e, z: p.z, kind: 'pickup' });
  }
  for (const e of world.query('Fighter', 'Transform')) {
    const f = world.getMutableComponent(e, 'Fighter');
    if (f) items.push({ id: e, z: f.z, kind: 'fighter' });
  }

  for (const item of sortEntitiesByDepth(items)) {
    const t = world.getMutableComponent(item.id, 'Transform');
    if (!t) continue;
    if (item.kind === 'prop') {
      const p = world.getMutableComponent(item.id, 'StreetProp');
      if (p) drawStreetProp(ctx, t.x, p, ss.cameraX);
    } else if (item.kind === 'pickup') {
      const p = world.getMutableComponent(item.id, 'StreetPickup');
      if (p) drawStreetPickup(ctx, t.x, p, ss.cameraX);
    } else {
      const f = world.getMutableComponent(item.id, 'Fighter');
      if (f) drawFighter(ctx, t.x, f, ss.cameraX, meta.elapsed);
    }
  }

  // World-space particles shifted by cameraX
  ctx.save();
  ctx.translate(-ss.cameraX, 0);
  for (const e of world.query('Particle', 'Transform', 'Role')) {
    const p = world.getMutableComponent(e, 'Particle');
    const t = world.getMutableComponent(e, 'Transform');
    const r = world.getMutableComponent(e, 'Role');
    if (!p || !t || !r) continue;
    const alpha = Math.max(0, 1 - p.age / p.maxAge);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.arc(t.x, t.y, p.size * (0.4 + alpha * 0.6), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // Floating damage & pickup numbers
  for (const e of world.query('FloatText', 'Transform')) {
    const ft = world.getMutableComponent(e, 'FloatText');
    const t = world.getMutableComponent(e, 'Transform');
    if (!ft || !t) continue;
    const alpha = Math.max(0, 1 - ft.age / ft.maxAge);
    ctx.globalAlpha = alpha;
    ctx.font = '700 15px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#090C11';
    ctx.fillText(ft.text, t.x - ss.cameraX + 1, t.y + 1);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, t.x - ss.cameraX, t.y);
  }
  ctx.globalAlpha = 1;

  ctx.restore();

  if (showHud) {
    drawStreetHud(ctx, world, meta, ss, playerEntity, meta.elapsed, stage);
  }
}
