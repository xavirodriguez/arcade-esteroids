import type { FlappyLevelSpec, FlappySkillId } from '../flappyRules';
import {
  DASH_ENERGY_COST,
  SHIELD_ENERGY_COST,
} from '../flappyRules';
import { drawFastGlow } from '../vfxEngine';
import type { CatalogActorComponent } from './shared';

export interface FlappyRenderState {
  level: FlappyLevelSpec;
  pipesCleared: number;
  scrollX: number;
  elapsed: number;
  energy: number; // 0..100
  dashTimer: number;
  slowMoActive: boolean;
  shieldActive: boolean;
  glideActive: boolean;
  meteorActive: boolean;
  barrelRollAngle: number;
  comboCount: number;
  comboMult: number;
  comboTimer: number;
  feathersCollected: number;
  tricksCount: number;
  bannerText: string;
  bannerSub: string;
  bannerTimer: number;
  windPulse: number;
  lightningAlpha: number;
  squashX: number;
  squashY: number;
  unlocked: Set<FlappySkillId>;
  bird: CatalogActorComponent | undefined;
  pipes: Array<{ id: number; actor: CatalogActorComponent }>;
  rings: Array<{ id: number; actor: CatalogActorComponent }>;
  feathers: Array<{ id: number; actor: CatalogActorComponent }>;
  crystals: Array<{ id: number; actor: CatalogActorComponent }>;
  isPlaying: boolean;
  isTitle: boolean;
  finalPortalX: number | null;
}

const W = 800;
const H = 540;
export const FLAPPY_GROUND_Y = 478;

function drawWeather(g: CanvasRenderingContext2D, s: FlappyRenderState): void {
  const t = s.elapsed;
  const w = s.level.weather;
  g.save();
  if (w === 'storm') {
    g.strokeStyle = 'rgba(200, 224, 255, 0.34)';
    g.lineWidth = 1.4;
    g.beginPath();
    for (let i = 0; i < 42; i++) {
      const rx = ((i * 97 - s.scrollX * 1.15 - t * 240) % (W + 120) + (W + 120)) % (W + 120) - 60;
      const ry = ((i * 73 + t * 620) % (FLAPPY_GROUND_Y + 40)) - 20;
      g.moveTo(rx, ry);
      g.lineTo(rx - 10, ry + 26);
    }
    g.stroke();
  } else if (w === 'snow') {
    g.fillStyle = 'rgba(235, 248, 255, 0.8)';
    for (let i = 0; i < 36; i++) {
      const sx = ((i * 71 - s.scrollX * 0.55 - t * 65 + Math.sin(t * 2 + i) * 18) % W + W) % W;
      const sy = ((i * 49 + t * (62 + (i % 4) * 18)) % FLAPPY_GROUND_Y);
      const r = 1.6 + (i % 3) * 0.9;
      g.beginPath();
      g.arc(sx, sy, r, 0, Math.PI * 2);
      g.fill();
    }
  } else if (w === 'embers') {
    for (let i = 0; i < 28; i++) {
      const ex = ((i * 83 - s.scrollX * 0.4 + Math.sin(t * 3 + i) * 20) % W + W) % W;
      const ey = ((FLAPPY_GROUND_Y - ((i * 41 + t * (55 + (i % 4) * 20)) % FLAPPY_GROUND_Y)));
      g.globalAlpha = 0.45 + 0.5 * Math.sin(t * 6 + i);
      g.fillStyle = i % 2 === 0 ? '#FDE047' : '#FB923C';
      g.fillRect(ex, ey, 2.8, 2.8);
    }
  } else if (w === 'fireflies') {
    for (let i = 0; i < 24; i++) {
      const fx = ((i * 91 - s.scrollX * 0.35 + Math.sin(t * 1.8 + i) * 28) % W + W) % W;
      const fy = 60 + ((i * 57 + Math.cos(t * 1.4 + i) * 24) % (FLAPPY_GROUND_Y - 100));
      const pulse = 0.35 + 0.65 * Math.max(0, Math.sin(t * 3.5 + i * 1.7));
      g.globalAlpha = pulse * 0.7;
      g.fillStyle = '#BEF264';
      g.beginPath();
      g.arc(fx, fy, 2.5 + pulse * 1.5, 0, Math.PI * 2);
      g.fill();
    }
  } else if (w === 'wind_gusts' || w === 'breeze') {
    g.strokeStyle = w === 'wind_gusts' ? 'rgba(255, 224, 178, 0.35)' : 'rgba(255, 255, 255, 0.22)';
    g.lineWidth = w === 'wind_gusts' ? 2 : 1.2;
    g.beginPath();
    for (let i = 0; i < (w === 'wind_gusts' ? 14 : 7); i++) {
      const y = 40 + ((i * 67 + Math.sin(t * 2 + i) * 16) % (FLAPPY_GROUND_Y - 80));
      const x = ((W + 200) - ((i * 190 + t * (w === 'wind_gusts' ? 520 : 240)) % (W + 300)));
      g.moveTo(x, y);
      g.lineTo(x + 56 + (i % 3) * 22, y + Math.sin(t * 4 + i) * 3);
    }
    g.stroke();
  } else if (w === 'mist') {
    g.fillStyle = 'rgba(130, 220, 200, 0.1)';
    for (let i = 0; i < 6; i++) {
      const mx = ((i * 210 - s.scrollX * 0.28) % (W + 260) + (W + 260)) % (W + 260) - 130;
      g.beginPath();
      g.ellipse(mx, FLAPPY_GROUND_Y - 26 - (i % 2) * 30, 120, 32, 0, 0, Math.PI * 2);
      g.fill();
    }
  } else if (w === 'aurora_sun') {
    g.globalCompositeOperation = 'lighter';
    for (let band = 0; band < 3; band++) {
      const grad = g.createLinearGradient(0, 40 + band * 42, W, 130 + band * 35);
      grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
      grad.addColorStop(0.5, band === 1 ? 'rgba(253, 224, 71, 0.14)' : 'rgba(244, 114, 182, 0.14)');
      grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(0, 95 + band * 26);
      for (let x = 0; x <= W; x += 80) {
        g.lineTo(x, 78 + band * 28 + Math.sin(t * 1.4 + x * 0.012 + band) * 20);
      }
      g.lineTo(W, 145 + band * 32);
      g.lineTo(0, 145 + band * 32);
      g.closePath();
      g.fill();
    }
  }
  g.restore();
}

function drawSkyAndParallax(g: CanvasRenderingContext2D, s: FlappyRenderState): void {
  const { level, scrollX, elapsed } = s;

  const sky = g.createLinearGradient(0, 0, 0, FLAPPY_GROUND_Y);
  sky.addColorStop(0, level.skyTop);
  sky.addColorStop(0.58, level.skyMid);
  sky.addColorStop(1, level.skyBot);
  g.fillStyle = sky;
  g.fillRect(0, 0, W, FLAPPY_GROUND_Y);

  // Celestial body (sun / moon / portal corona)
  const sunX = 635 - (level.id % 4) * 38;
  const sunY = level.id >= 7 ? 88 : 112;
  drawFastGlow(g, sunX, sunY, level.id === 10 ? 150 : 98, level.accent, level.id === 10 ? 0.55 : 0.34);
  g.save();
  g.fillStyle = level.id === 7 || level.id === 9 ? '#E0F2FE' : level.id === 8 ? '#FB923C' : '#FEF3C7';
  g.beginPath();
  g.arc(sunX, sunY, level.id === 10 ? 44 : 28, 0, Math.PI * 2);
  g.fill();
  g.restore();

  // Soft parallax cloud silhouettes
  if (level.id !== 7 && level.id !== 8) {
    g.save();
    g.fillStyle = level.id === 6 ? 'rgba(255, 240, 245, 0.32)' : 'rgba(255, 255, 255, 0.17)';
    for (let i = 0; i < 6; i++) {
      const cx = (((i * 195 - scrollX * 0.16) % (W + 220)) + (W + 220)) % (W + 220) - 110;
      const cy = 72 + (i % 3) * 48;
      g.beginPath();
      g.ellipse(cx, cy, 52, 16, 0, 0, Math.PI * 2);
      g.ellipse(cx - 24, cy + 5, 28, 12, 0, 0, Math.PI * 2);
      g.ellipse(cx + 26, cy + 6, 30, 11, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  // Far mountain / silhouette layer
  g.save();
  g.fillStyle = level.hillFar;
  g.beginPath();
  g.moveTo(0, FLAPPY_GROUND_Y);
  for (let x = 0; x <= W + 40; x += 40) {
    const wx = x + scrollX * 0.14;
    const h = 88 + Math.sin(wx * 0.008) * 38 + Math.cos(wx * 0.021) * 20;
    g.lineTo(x, FLAPPY_GROUND_Y - h);
  }
  g.lineTo(W, FLAPPY_GROUND_Y);
  g.closePath();
  g.fill();

  // Near ridge / trees / ruins silhouette
  g.fillStyle = level.hillNear;
  g.beginPath();
  g.moveTo(0, FLAPPY_GROUND_Y);
  for (let x = 0; x <= W + 30; x += 30) {
    const wx = x + scrollX * 0.3;
    const ridge = level.id === 2 ? Math.abs(Math.sin(wx * 0.012)) * 52 : Math.sin(wx * 0.015) * 24 + Math.cos(wx * 0.036) * 12;
    g.lineTo(x, FLAPPY_GROUND_Y - (42 + ridge));
  }
  g.lineTo(W, FLAPPY_GROUND_Y);
  g.closePath();
  g.fill();

  // Biome landmark accents (windmills in level 2, spires in level 6/10)
  if (level.id === 2) {
    for (let i = 0; i < 3; i++) {
      const mx = (((i * 340 - scrollX * 0.3) % (W + 260)) + (W + 260)) % (W + 260) - 80;
      const my = FLAPPY_GROUND_Y - 62;
      g.fillStyle = '#25523B';
      g.fillRect(mx - 8, my - 38, 16, 44);
      g.save();
      g.translate(mx, my - 32);
      g.rotate(elapsed * 1.4 + i);
      g.strokeStyle = '#E2F5E9';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(-26, 0); g.lineTo(26, 0);
      g.moveTo(0, -26); g.lineTo(0, 26);
      g.stroke();
      g.restore();
    }
  }
  g.restore();
}

function drawPipePair(g: CanvasRenderingContext2D, actor: CatalogActorComponent, level: FlappyLevelSpec): void {
  const x = actor.x;
  const w = actor.w;
  const topH = Math.max(24, actor.y);
  const botY = topH + actor.h;
  const botH = Math.max(0, FLAPPY_GROUND_Y - botY);

  // Horizontal cylinder gradient
  const grad = g.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, level.pipeDark);
  grad.addColorStop(0.28, level.pipeRim);
  grad.addColorStop(0.55, level.pipeBody);
  grad.addColorStop(1, level.pipeDark);

  g.save();
  g.strokeStyle = '#091118';
  g.lineWidth = 2.5;

  // Top shaft + cap
  g.fillStyle = grad;
  g.fillRect(x, -2, w, topH + 2);
  g.strokeRect(x, -2, w, topH + 2);
  g.fillRect(x - 6, topH - 22, w + 12, 22);
  g.strokeRect(x - 6, topH - 22, w + 12, 22);

  // Bottom shaft + cap
  g.fillRect(x, botY, w, botH + 2);
  g.strokeRect(x, botY, w, botH + 2);
  g.fillRect(x - 6, botY, w + 12, 22);
  g.strokeRect(x - 6, botY, w + 12, 22);

  // Specular highlight strip
  g.fillStyle = 'rgba(255, 255, 255, 0.24)';
  g.fillRect(x + 9, 0, 8, Math.max(0, topH - 22));
  g.fillRect(x + 9, botY + 22, 8, Math.max(0, botH - 22));

  // Timed gate laser shimmer (Levels 8-10)
  if (actor.extra === 2) {
    g.strokeStyle = level.accent;
    g.lineWidth = 1.5;
    g.setLineDash([5, 5]);
    g.beginPath();
    g.moveTo(x + w * 0.5, topH);
    g.lineTo(x + w * 0.5, botY);
    g.stroke();
    g.setLineDash([]);
  }
  g.restore();
}

function drawBird(g: CanvasRenderingContext2D, s: FlappyRenderState): void {
  const b = s.bird;
  if (!b) return;

  // Soft light halo in dark biomes or during dash/shield
  if (s.level.nightLight || s.dashTimer > 0 || s.shieldActive) {
    drawFastGlow(
      g,
      b.x,
      b.y,
      s.level.nightLight ? 110 : 54,
      s.dashTimer > 0 ? '#38BDF8' : s.shieldActive ? '#5EEAD4' : s.level.accent,
      s.level.nightLight ? 0.45 : 0.35,
    );
  }

  g.save();
  g.translate(b.x, b.y);
  g.rotate(b.angle + s.barrelRollAngle);
  g.scale(s.squashX, s.squashY);

  // Shield bubble
  if (s.shieldActive) {
    g.save();
    g.strokeStyle = '#5EEAD4';
    g.lineWidth = 2.6;
    g.fillStyle = 'rgba(94, 234, 212, 0.16)';
    g.beginPath();
    g.arc(0, 0, 26 + Math.sin(s.elapsed * 9) * 1.5, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.restore();
  }

  // Tail feathers
  g.fillStyle = s.level.accent;
  g.strokeStyle = '#0F172A';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(-14, -2);
  g.lineTo(-24, -8);
  g.lineTo(-20, 1);
  g.lineTo(-24, 7);
  g.lineTo(-14, 4);
  g.closePath();
  g.fill();
  g.stroke();

  // Body with shaded gradient
  const bodyGrad = g.createRadialGradient(-3, -6, 3, 0, 2, 18);
  bodyGrad.addColorStop(0, '#FFFBEB');
  bodyGrad.addColorStop(0.32, s.dashTimer > 0 ? '#38BDF8' : s.level.birdTint);
  bodyGrad.addColorStop(1, s.meteorActive ? '#DC2626' : '#D97706');
  g.fillStyle = bodyGrad;
  g.strokeStyle = '#0F172A';
  g.lineWidth = 2.4;
  g.beginPath();
  g.ellipse(0, 0, 17, 13, 0, 0, Math.PI * 2);
  g.fill();
  g.stroke();

  // Subtle belly patch
  g.fillStyle = 'rgba(255, 255, 255, 0.45)';
  g.beginPath();
  g.ellipse(2, 5, 9, 5, 0, 0, Math.PI * 2);
  g.fill();

  // Head scarf / crest ribbon
  g.fillStyle = '#E11D48';
  g.beginPath();
  g.moveTo(-3, -10);
  g.quadraticCurveTo(-18, -14 + Math.sin(s.elapsed * 20) * 4, -28, -6 + Math.cos(s.elapsed * 18) * 5);
  g.lineTo(-24, -1 + Math.cos(s.elapsed * 18) * 4);
  g.quadraticCurveTo(-14, -8, -2, -5);
  g.closePath();
  g.fill();

  // Wing with smooth flap / glide spread
  const flapY = s.glideActive ? -3 : Math.sin(s.elapsed * (s.dashTimer > 0 ? 34 : 18)) * 6;
  g.fillStyle = s.dashTimer > 0 ? '#BAE6FD' : '#FEF08A';
  g.beginPath();
  g.ellipse(-4, flapY, s.glideActive ? 13 : 10, s.glideActive ? 5 : 5.5, s.glideActive ? -0.35 : -0.18, 0, Math.PI * 2);
  g.fill();
  g.stroke();

  // Eye
  g.fillStyle = '#FFFFFF';
  g.beginPath();
  g.arc(7, -4, 5, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.fillStyle = '#0F172A';
  g.beginPath();
  g.arc(8.5, -4, 2.2, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#FFFFFF';
  g.beginPath();
  g.arc(9.2, -5, 0.9, 0, Math.PI * 2);
  g.fill();

  // Beak
  g.fillStyle = '#F97316';
  g.beginPath();
  g.moveTo(14, -1);
  g.lineTo(25, 3);
  g.lineTo(14, 7);
  g.closePath();
  g.fill();
  g.stroke();

  g.restore();
}

function drawInWorldHud(g: CanvasRenderingContext2D, s: FlappyRenderState): void {
  if (s.isTitle) return;

  // Top-left compact level & progress bar
  g.save();
  g.fillStyle = 'rgba(9, 13, 22, 0.72)';
  g.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  g.lineWidth = 1;
  g.beginPath();
  g.roundRect(14, 14, 212, 50, 8);
  g.fill();
  g.stroke();

  g.fillStyle = s.level.accent;
  g.font = '700 10px system-ui, sans-serif';
  g.fillText(`NV ${s.level.id}/10 · ${s.level.name.toUpperCase()}`, 24, 30);

  const pct = Math.max(0, Math.min(1, s.pipesCleared / Math.max(1, s.level.targetPipes)));
  g.fillStyle = 'rgba(255, 255, 255, 0.14)';
  g.fillRect(24, 40, 146, 8);
  g.fillStyle = s.level.accent;
  g.fillRect(24, 40, Math.round(146 * pct), 8);

  g.fillStyle = '#F8FAFC';
  g.font = '700 11px monospace';
  g.fillText(`${s.pipesCleared}/${s.level.targetPipes}`, 178, 48);

  // Top-right combo & feathers badge
  if (s.comboCount > 0 || s.feathersCollected > 0) {
    g.fillStyle = 'rgba(9, 13, 22, 0.72)';
    g.beginPath();
    g.roundRect(W - 160, 14, 146, 44, 8);
    g.fill();
    g.stroke();

    g.fillStyle = s.comboMult >= 3 ? '#F472B6' : '#FACC15';
    g.font = '800 16px system-ui, sans-serif';
    g.textAlign = 'right';
    g.fillText(s.comboCount > 0 ? `COMBO x${s.comboMult}` : `PLUMAS ${s.feathersCollected}`, W - 26, 35);
    g.fillStyle = '#CBD5E1';
    g.font = '600 10px monospace';
    g.fillText(
      s.comboCount > 0 ? `${s.feathersCollected} plumas · ${s.tricksCount} trucos` : `${s.tricksCount} trucos`,
      W - 26,
      49,
    );
    g.textAlign = 'left';
  }

  // Bottom-left compact Energy bar + active skill slots
  const barX = 14;
  const barY = FLAPPY_GROUND_Y + 12;
  g.fillStyle = 'rgba(9, 13, 22, 0.8)';
  g.beginPath();
  g.roundRect(barX, barY, 178, 38, 7);
  g.fill();
  g.stroke();

  g.fillStyle = '#94A3B8';
  g.font = '700 9px system-ui, sans-serif';
  g.fillText('ENERGÍA', barX + 10, barY + 14);
  g.fillStyle = '#F8FAFC';
  g.font = '700 10px monospace';
  g.textAlign = 'right';
  g.fillText(`${Math.round(s.energy)}%`, barX + 168, barY + 14);
  g.textAlign = 'left';

  g.fillStyle = 'rgba(255,255,255,0.12)';
  g.fillRect(barX + 10, barY + 21, 158, 9);
  const enColor = s.energy >= 50 ? '#38BDF8' : s.energy >= 35 ? '#FACC15' : '#64748B';
  g.fillStyle = enColor;
  g.fillRect(barX + 10, barY + 21, Math.round(158 * (s.energy / 100)), 9);

  // Skill slots right next to energy bar
  const slots: Array<{ key: string; label: string; unlocked: boolean; ready: boolean; active: boolean; color: string }> = [
    { key: 'J', label: 'Dash', unlocked: s.unlocked.has('dash'), ready: s.energy >= DASH_ENERGY_COST, active: s.dashTimer > 0, color: '#38BDF8' },
    { key: '↓', label: 'Planeo', unlocked: s.unlocked.has('glide'), ready: true, active: s.glideActive, color: '#FDBA74' },
    { key: 'E', label: 'Escudo', unlocked: s.unlocked.has('shield'), ready: s.energy >= SHIELD_ENERGY_COST || s.shieldActive, active: s.shieldActive, color: '#5EEAD4' },
    { key: 'K', label: 'Foco', unlocked: s.unlocked.has('slowmo'), ready: s.energy > 8, active: s.slowMoActive, color: '#A5B4FC' },
  ];

  slots.forEach((sl, idx) => {
    const sx = 204 + idx * 84;
    g.globalAlpha = sl.unlocked ? 1 : 0.4;
    g.fillStyle = sl.active ? sl.color : 'rgba(9, 13, 22, 0.78)';
    g.strokeStyle = sl.active ? '#FFFFFF' : sl.ready && sl.unlocked ? sl.color : 'rgba(148, 163, 184, 0.25)';
    g.lineWidth = sl.active ? 2 : 1;
    g.beginPath();
    g.roundRect(sx, barY, 76, 38, 7);
    g.fill();
    g.stroke();

    g.fillStyle = sl.active ? '#0F172A' : '#E2E8F0';
    g.font = '800 10px monospace';
    g.fillText(`[${sl.key}]`, sx + 8, barY + 15);
    g.font = '700 10px system-ui, sans-serif';
    g.fillText(sl.unlocked ? sl.label : 'Bloq.', sx + 8, barY + 30);
    g.globalAlpha = 1;
  });

  // Level-up / unlock ribbon near top center (non-blocking)
  if (s.bannerTimer > 0) {
    const alpha = Math.min(1, s.bannerTimer * 1.4);
    g.globalAlpha = alpha;
    g.fillStyle = 'rgba(9, 13, 22, 0.86)';
    g.strokeStyle = s.level.accent;
    g.lineWidth = 1.6;
    g.beginPath();
    g.roundRect(W * 0.5 - 250, 74, 500, 48, 10);
    g.fill();
    g.stroke();

    g.fillStyle = s.level.accent;
    g.font = '800 15px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText(s.bannerText, W * 0.5, 95, 472);
    g.fillStyle = '#E2E8F0';
    g.font = '500 11px system-ui, sans-serif';
    g.fillText(s.bannerSub, W * 0.5, 112, 472);
    g.textAlign = 'left';
  }

  g.restore();
}

export function renderFlappyScene(g: CanvasRenderingContext2D, s: FlappyRenderState): void {
  drawSkyAndParallax(g, s);
  drawWeather(g, s);

  // Subtle slow-mo tint
  if (s.slowMoActive) {
    g.save();
    g.fillStyle = 'rgba(99, 102, 241, 0.14)';
    g.fillRect(0, 0, W, FLAPPY_GROUND_Y);
    g.restore();
  }

  // Lightning flash in storm level
  if (s.lightningAlpha > 0.01) {
    g.save();
    g.fillStyle = `rgba(224, 242, 254, ${s.lightningAlpha})`;
    g.fillRect(0, 0, W, FLAPPY_GROUND_Y);
    g.restore();
  }

  // Pipes
  for (const { actor } of s.pipes) {
    drawPipePair(g, actor, s.level);
  }

  // Breakable crystal barriers
  for (const { actor } of s.crystals) {
    g.save();
    const grad = g.createLinearGradient(actor.x, actor.y, actor.x + actor.w, actor.y + actor.h);
    grad.addColorStop(0, 'rgba(125, 211, 252, 0.78)');
    grad.addColorStop(0.5, 'rgba(224, 242, 254, 0.92)');
    grad.addColorStop(1, 'rgba(56, 189, 248, 0.72)');
    g.fillStyle = grad;
    g.strokeStyle = '#0284C7';
    g.lineWidth = 2;
    g.fillRect(actor.x, actor.y, actor.w, actor.h);
    g.strokeRect(actor.x, actor.y, actor.w, actor.h);
    // Crack crosslines hinting it's breakable with Dash/Meteor
    g.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(actor.x + 2, actor.y + 10);
    g.lineTo(actor.x + actor.w - 3, actor.y + actor.h * 0.45);
    g.lineTo(actor.x + 4, actor.y + actor.h - 14);
    g.stroke();
    g.restore();
  }

  // Golden turbo / trick rings
  for (const { actor } of s.rings) {
    drawFastGlow(g, actor.x, actor.y, 44, '#FACC15', 0.34);
    g.save();
    g.strokeStyle = '#FACC15';
    g.lineWidth = 5;
    g.beginPath();
    g.ellipse(actor.x, actor.y, 13, actor.h * 0.5, 0, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = '#FEF9C3';
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(actor.x, actor.y, 13, actor.h * 0.5, 0, 0, Math.PI * 2);
    g.stroke();
    g.restore();
  }

  // Collectible golden feathers
  for (const { actor } of s.feathers) {
    const bob = Math.sin(s.elapsed * 5 + actor.phase) * 5;
    drawFastGlow(g, actor.x, actor.y + bob, 22, '#FDE047', 0.38);
    g.save();
    g.translate(actor.x, actor.y + bob);
    g.rotate(-0.45 + Math.sin(s.elapsed * 4 + actor.phase) * 0.2);
    g.fillStyle = '#FDE047';
    g.strokeStyle = '#92400E';
    g.lineWidth = 1.5;
    g.beginPath();
    g.ellipse(0, 0, 10, 4.5, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(-10, 0);
    g.lineTo(10, 0);
    g.stroke();
    g.restore();
  }

  // Level 10 Final Solar Portal
  if (s.finalPortalX !== null && s.finalPortalX < W + 160) {
    const px = s.finalPortalX;
    const py = FLAPPY_GROUND_Y * 0.5;
    drawFastGlow(g, px, py, 160, '#FDE047', 0.65);
    g.save();
    g.strokeStyle = '#FEF08A';
    g.lineWidth = 9;
    g.beginPath();
    g.ellipse(px, py, 28, 128, 0, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = '#F472B6';
    g.lineWidth = 3;
    g.beginPath();
    g.ellipse(px, py, 18, 114, 0, 0, Math.PI * 2);
    g.stroke();
    g.restore();
  }

  // Ground strip
  g.fillStyle = s.level.groundTop;
  g.fillRect(0, FLAPPY_GROUND_Y, W, 14);
  g.fillStyle = s.level.groundBody;
  g.fillRect(0, FLAPPY_GROUND_Y + 14, W, H - FLAPPY_GROUND_Y - 14);
  const stripeOffset = Math.floor(s.scrollX) % 44;
  g.fillStyle = 'rgba(255, 255, 255, 0.14)';
  for (let x = -stripeOffset; x < W + 44; x += 44) {
    g.fillRect(x, FLAPPY_GROUND_Y, 22, 14);
  }

  // Bird protagonist
  drawBird(g, s);

  // Night forest spotlight overlay
  if (s.level.nightLight && s.bird) {
    g.save();
    const mask = g.createRadialGradient(s.bird.x + 28, s.bird.y, 46, s.bird.x + 28, s.bird.y, 260);
    mask.addColorStop(0, 'rgba(4, 8, 22, 0)');
    mask.addColorStop(1, 'rgba(4, 8, 22, 0.62)');
    g.fillStyle = mask;
    g.fillRect(0, 0, W, FLAPPY_GROUND_Y);
    g.restore();
  }

  drawInWorldHud(g, s);
}
