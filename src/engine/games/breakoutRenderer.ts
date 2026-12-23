import { drawFastGlow } from '../vfxEngine';
import {
  computeBallComboColor,
  computeDangerLineIntensity,
  computeWaveRevealScale,
  getBreakoutBiome,
  pickBrickMaterial,
  type BreakoutFxBuffers,
  type BrickMaterial,
} from './breakoutFx';

export interface BreakoutRenderBrick {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  row: number;
  col: number;
  hp: number;
  maxHp: number;
  color: string;
  flashTimer: number;
}

export interface BreakoutRenderPowerUp {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: string;
  color: string;
}

export interface BreakoutRenderBall {
  id: number;
  x: number;
  y: number;
  radius: number;
  vx: number;
  vy: number;
  stuck: boolean;
  trail: Array<{ x: number; y: number }>;
}

export interface BreakoutRenderState {
  width: number;
  height: number;
  elapsed: number;
  wave: number;
  combo: number;
  bonusTimer: number;
  isTitle: boolean;
  isPlaying: boolean;
  paddle: { x: number; y: number; w: number; h: number } | null;
  bricks: BreakoutRenderBrick[];
  powerUps: BreakoutRenderPowerUp[];
  balls: BreakoutRenderBall[];
  fx: BreakoutFxBuffers;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function shadeHex(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `rgb(${r},${g},${b})`;
}

function drawArenaBackdrop(ctx: CanvasRenderingContext2D, s: BreakoutRenderState): void {
  const { width: W, height: H, elapsed, combo } = s;
  const biome = getBreakoutBiome(s.wave);

  // #11 Layered biome gradient
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, biome.bgTop);
  bg.addColorStop(0.55, biome.bgMid);
  bg.addColorStop(1, biome.bgBot);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle drifting ambient nebula pools
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const nx1 = W * 0.28 + Math.sin(elapsed * 0.25) * 34;
  const ny1 = H * 0.24 + Math.cos(elapsed * 0.2) * 18;
  const g1 = ctx.createRadialGradient(nx1, ny1, 10, nx1, ny1, 240);
  g1.addColorStop(0, biome.glowA);
  g1.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, W, H);

  const nx2 = W * 0.72 - Math.cos(elapsed * 0.22) * 36;
  const ny2 = H * 0.65 + Math.sin(elapsed * 0.18) * 20;
  const g2 = ctx.createRadialGradient(nx2, ny2, 10, nx2, ny2, 230);
  g2.addColorStop(0, biome.glowB);
  g2.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  // Perspective floor circuit grid (#11, #14)
  ctx.save();
  ctx.strokeStyle = biome.gridColor;
  ctx.lineWidth = 1;
  const gridAlpha = 0.06 + Math.min(0.08, combo * 0.01);
  ctx.globalAlpha = gridAlpha;
  const step = 40;
  for (let x = 10; x < W; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 10);
    ctx.lineTo(x, H - 10);
    ctx.stroke();
  }
  for (let y = 10; y < H; y += step) {
    ctx.beginPath();
    ctx.moveTo(10, y);
    ctx.lineTo(W - 10, y);
    ctx.stroke();
  }

  // Slight horizon depth grid in bottom floor zone
  ctx.globalAlpha = 0.09;
  const horizonY = H - 115;
  ctx.beginPath();
  for (let i = -5; i <= 5; i++) {
    ctx.moveTo(W * 0.5 + i * 52, horizonY);
    ctx.lineTo(W * 0.5 + i * 110, H - 10);
  }
  ctx.stroke();
  ctx.restore();

  // Subtle floating dust specks in arena background
  ctx.save();
  ctx.fillStyle = biome.frameColor;
  for (let i = 0; i < 24; i++) {
    const sx = ((i * 113.7 + elapsed * (4 + (i % 3) * 3)) % (W - 24)) + 12;
    const sy = ((i * 67.3 + elapsed * 2.5) % (H - 40)) + 20;
    ctx.globalAlpha = 0.1 + 0.12 * Math.sin(elapsed * 2 + i);
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.restore();

  // #14 Reactive grid ripples expanding where bricks broke
  ctx.save();
  for (const r of s.fx.ripples) {
    if (!r.active) continue;
    const t = r.age / r.maxAge;
    const rad = 16 + r.maxRadius * (1 - (1 - t) * (1 - t));
    ctx.strokeStyle = r.color;
    ctx.globalAlpha = (1 - t) * 0.32;
    ctx.lineWidth = 2.2 * (1 - t) + 0.6;
    ctx.beginPath();
    ctx.arc(r.x, r.y, rad, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // #19 Soft lingering background scorch/energy decals
  ctx.save();
  for (const d of s.fx.decals) {
    if (!d.active) continue;
    const t = d.age / d.maxAge;
    const alpha = (1 - t) * (1 - t) * 0.24;
    if (alpha <= 0.008) continue;
    const g = ctx.createRadialGradient(d.x, d.y, 2, d.x, d.y, d.radius);
    g.addColorStop(0, d.color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // #12 Dynamic radial light pools from active balls onto backdrop
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const comboCol = computeBallComboColor(combo, biome.frameColor);
  for (const ball of s.balls) {
    drawFastGlow(ctx, ball.x, ball.y, 92 + Math.min(48, combo * 6), comboCol, 0.24 + Math.min(0.18, combo * 0.02));
  }
  ctx.restore();

  // #13 Soft mirrored floor reflection strip along bottom
  if (s.paddle) {
    ctx.save();
    const reflGrad = ctx.createLinearGradient(0, H - 56, 0, H - 10);
    reflGrad.addColorStop(0, 'rgba(0,0,0,0)');
    reflGrad.addColorStop(1, biome.floorTint);
    ctx.fillStyle = reflGrad;
    ctx.fillRect(10, H - 56, W - 20, 46);

    // Paddle reflection glow
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = s.bonusTimer > 0 ? '#F59E0B' : '#38BDF8';
    drawRoundedRectPath(ctx, s.paddle.x - s.paddle.w * 0.5, H - 22, s.paddle.w, 8, 4);
    ctx.fill();
    for (const ball of s.balls) {
      if (ball.y > H - 190) {
        const proximity = Math.max(0, 1 - (H - ball.y) / 190);
        ctx.globalAlpha = proximity * 0.22;
        ctx.fillStyle = comboCol;
        ctx.beginPath();
        ctx.ellipse(ball.x, H - 15, ball.radius * 1.4, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // #4 Recessed architectural frame + inner ambient occlusion shadow + #18 combo glow
  ctx.save();
  const comboGlow = combo >= 3 ? Math.min(0.85, 0.35 + combo * 0.05) : 0.3;
  // Inner AO vignette along walls
  const topAo = ctx.createLinearGradient(0, 10, 0, 42);
  topAo.addColorStop(0, 'rgba(0,0,0,0.48)');
  topAo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = topAo;
  ctx.fillRect(10, 10, W - 20, 32);

  const leftAo = ctx.createLinearGradient(10, 0, 38, 0);
  leftAo.addColorStop(0, 'rgba(0,0,0,0.44)');
  leftAo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = leftAo;
  ctx.fillRect(10, 10, 28, H - 20);

  const rightAo = ctx.createLinearGradient(W - 10, 0, W - 38, 0);
  rightAo.addColorStop(0, 'rgba(0,0,0,0.44)');
  rightAo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rightAo;
  ctx.fillRect(W - 38, 10, 28, H - 20);

  // Outer glowing wall frame
  ctx.strokeStyle = combo >= 5 ? biome.accent : biome.frameColor;
  ctx.globalAlpha = comboGlow;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(10, H - 10);
  ctx.lineTo(10, 10);
  ctx.lineTo(W - 10, 10);
  ctx.lineTo(W - 10, H - 10);
  ctx.stroke();

  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#E2E8F0';
  ctx.stroke();

  // Corner brackets
  ctx.fillStyle = biome.accent;
  const br = 8;
  ctx.fillRect(6, 6, br, br);
  ctx.fillRect(W - 14, 6, br, br);
  ctx.restore();

  // #15 Pulsing danger laser barrier at the base
  const lowestY = s.balls.reduce((m, b) => Math.max(m, b.y), 0);
  const danger = computeDangerLineIntensity(lowestY, H);
  ctx.save();
  const pulse = 0.55 + 0.45 * Math.sin(elapsed * (danger > 0.3 ? 18 : 5));
  ctx.strokeStyle = danger > 0.25 ? '#F43F5E' : biome.frameColor;
  ctx.globalAlpha = (danger > 0.05 ? 0.28 + danger * 0.55 : 0.14) * pulse;
  ctx.lineWidth = danger > 0.3 ? 3 : 1.5;
  ctx.setLineDash([12, 8]);
  ctx.beginPath();
  ctx.moveTo(14, H - 11);
  ctx.lineTo(W - 14, H - 11);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // #18 Subtle combo speedlines on left/right edges when combo >= 4
  if (combo >= 4) {
    ctx.save();
    ctx.strokeStyle = comboCol;
    const strength = Math.min(1, (combo - 3) / 6);
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 8; i++) {
      const y = ((elapsed * 260 + i * 74) % H);
      const len = 32 + strength * 42;
      ctx.globalAlpha = strength * 0.32;
      ctx.beginPath();
      ctx.moveTo(16, y);
      ctx.lineTo(16, y + len);
      ctx.moveTo(W - 16, H - y);
      ctx.lineTo(W - 16, H - y - len);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawBrick(
  ctx: CanvasRenderingContext2D,
  br: BreakoutRenderBrick,
  s: BreakoutRenderState,
): void {
  const reveal = computeWaveRevealScale(s.fx.waveRevealTimer, br.row, br.col);
  if (reveal.alpha <= 0.02) return;

  const mat: BrickMaterial = pickBrickMaterial(br.row, br.maxHp);
  const darkCol = shadeHex(br.color, 0.52);
  const lightCol = shadeHex(br.color, 1.32);

  // Subtle proximity illumination from nearest ball (#12)
  let ballLit = 0;
  for (const ball of s.balls) {
    const d = Math.hypot(ball.x - br.x, ball.y - br.y);
    if (d < 130) ballLit = Math.max(ballLit, 1 - d / 130);
  }

  ctx.save();
  ctx.translate(br.x, br.y);
  ctx.scale(reveal.scale, reveal.scale);
  ctx.globalAlpha = reveal.alpha;

  const x0 = -br.w * 0.5;
  const y0 = -br.h * 0.5;

  // #1 Drop shadow under brick
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  drawRoundedRectPath(ctx, x0 + 2, y0 + 4, br.w, br.h, 4.5);
  ctx.fill();

  // #1 Beveled 3D base body
  const grad = ctx.createLinearGradient(0, y0, 0, y0 + br.h);
  if (br.flashTimer > 0) {
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(1, '#E2E8F0');
  } else if (mat === 'steel') {
    grad.addColorStop(0, '#E2E8F0');
    grad.addColorStop(0.28, br.color);
    grad.addColorStop(1, darkCol);
  } else if (mat === 'glass') {
    grad.addColorStop(0, lightCol);
    grad.addColorStop(0.55, br.color);
    grad.addColorStop(1, shadeHex(br.color, 0.65));
  } else {
    grad.addColorStop(0, lightCol);
    grad.addColorStop(0.32, br.color);
    grad.addColorStop(1, darkCol);
  }

  ctx.fillStyle = grad;
  drawRoundedRectPath(ctx, x0, y0, br.w, br.h, 4.5);
  ctx.fill();

  // Clip for inner material details (#2, #3)
  ctx.save();
  drawRoundedRectPath(ctx, x0, y0, br.w, br.h, 4.5);
  ctx.clip();

  // Top glossy specular strip
  ctx.fillStyle = 'rgba(255,255,255,0.34)';
  ctx.fillRect(x0 + 2, y0 + 1, br.w - 4, 4.5);
  // Bottom recessed shadow lip
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(x0, y0 + br.h - 4, br.w, 4);

  if (mat === 'steel') {
    // Rivets at 4 corners & brushed diagonal glint
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    const rx = br.w * 0.5 - 6;
    const ry = br.h * 0.5 - 5.5;
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(sx * rx, sy * ry, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (mat === 'glass') {
    // Diagonal prism sheen
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.beginPath();
    ctx.moveTo(x0 + 10, y0);
    ctx.lineTo(x0 + 24, y0);
    ctx.lineTo(x0 + 12, y0 + br.h);
    ctx.lineTo(x0 - 2, y0 + br.h);
    ctx.closePath();
    ctx.fill();
  } else if (mat === 'energy') {
    // Pulsing central energy slit
    const pulse = 0.5 + 0.5 * Math.sin(s.elapsed * 5 + br.col * 0.7);
    ctx.fillStyle = `rgba(255,255,255,${0.2 + pulse * 0.35})`;
    ctx.fillRect(-br.w * 0.28, -1.5, br.w * 0.56, 3);
  }

  // #3 Progressive damage cracks when damaged (hp < maxHp)
  if (br.maxHp > 1 && br.hp < br.maxHp) {
    ctx.strokeStyle = 'rgba(15,23,42,0.88)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-br.w * 0.28, y0);
    ctx.lineTo(-br.w * 0.06, -1);
    ctx.lineTo(br.w * 0.12, 3);
    ctx.lineTo(br.w * 0.26, y0 + br.h);
    ctx.moveTo(-br.w * 0.06, -1);
    ctx.lineTo(br.w * 0.18, -5);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }

  // #20 Wave-entry sheen flash
  if (reveal.sheen > 0.05) {
    ctx.fillStyle = `rgba(255,255,255,${reveal.sheen * 0.6})`;
    ctx.fillRect(x0, y0, br.w, br.h);
  }

  // #12 Dynamic ball proximity highlight
  if (ballLit > 0.05) {
    ctx.fillStyle = `rgba(255,255,255,${ballLit * 0.25})`;
    ctx.fillRect(x0, y0, br.w, br.h);
  }
  ctx.restore(); // end clip

  // Rebuild rounded path explicitly before outer stroke!
  drawRoundedRectPath(ctx, x0, y0, br.w, br.h, 4.5);
  ctx.strokeStyle =
    br.hp > 1
      ? 'rgba(248,250,252,0.85)'
      : ballLit > 0.25
        ? '#FFFFFF'
        : 'rgba(255,255,255,0.28)';
  ctx.lineWidth = br.hp > 1 ? 1.8 : 1;
  ctx.stroke();

  ctx.restore();
}

function drawPaddle(ctx: CanvasRenderingContext2D, s: BreakoutRenderState): void {
  if (!s.paddle) return;
  const { x, y, w, h } = s.paddle;
  const isWide = s.bonusTimer > 0;
  const baseCol = isWide ? '#F59E0B' : '#38BDF8';
  const darkCol = isWide ? '#92400E' : '#0369A1';
  const squash = s.fx.paddleSquash;
  const dipY = squash * 4.5;
  const scaleX = 1 + squash * 0.07;
  const scaleY = 1 - squash * 0.18;
  const ballStuck = s.balls.some((b) => b.stuck);

  ctx.save();
  ctx.translate(x, y + dipY);
  ctx.scale(scaleX, scaleY);

  // Soft thruster glow underneath (#6)
  drawFastGlow(ctx, 0, h * 0.45, w * 0.62, baseCol, 0.34);

  const x0 = -w * 0.5;
  const y0 = -h * 0.5;

  // Metallic beveled paddle body
  const body = ctx.createLinearGradient(0, y0, 0, y0 + h);
  body.addColorStop(0, '#F8FAFC');
  body.addColorStop(0.26, baseCol);
  body.addColorStop(1, darkCol);
  ctx.fillStyle = body;
  drawRoundedRectPath(ctx, x0, y0, w, h, h * 0.5);
  ctx.fill();

  // #17 Side bumper thrusters / Wide extension wings
  const capW = isWide ? 18 : 12;
  ctx.fillStyle = isWide ? '#FDE047' : '#E0F2FE';
  drawRoundedRectPath(ctx, x0, y0, capW, h, h * 0.5);
  ctx.fill();
  drawRoundedRectPath(ctx, x0 + w - capW, y0, capW, h, h * 0.5);
  ctx.fill();

  // Side exhaust flame flicker
  const flicker = 4 + Math.sin(s.elapsed * 32) * 2.5;
  ctx.fillStyle = baseCol;
  ctx.globalAlpha = 0.72;
  ctx.beginPath();
  ctx.ellipse(-w * 0.36, y0 + h + flicker * 0.45, 7, flicker, 0, 0, Math.PI * 2);
  ctx.ellipse(w * 0.36, y0 + h + flicker * 0.45, 7, flicker, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Central glowing energy core
  const corePulse = 0.65 + 0.35 * Math.sin(s.elapsed * 7);
  ctx.fillStyle = '#FFFFFF';
  ctx.globalAlpha = corePulse;
  drawRoundedRectPath(ctx, -w * 0.16, -2.5, w * 0.32, 5, 2.5);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Crisp metallic outline
  drawRoundedRectPath(ctx, x0, y0, w, h, h * 0.5);
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // #17 Magnetic launch arc indicator when ball is stuck ready to launch
  if (ballStuck) {
    ctx.strokeStyle = '#67E8F9';
    ctx.globalAlpha = 0.45 + 0.45 * Math.sin(s.elapsed * 12);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -4, 18, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }

  // #17 Wide-bonus remaining arc strip
  if (isWide) {
    const ratio = Math.max(0, Math.min(1, s.bonusTimer / 8));
    ctx.fillStyle = 'rgba(253,224,71,0.9)';
    ctx.fillRect(-w * 0.42 * ratio, y0 - 4, w * 0.84 * ratio, 2);
  }

  ctx.restore();
}

function drawBalls(ctx: CanvasRenderingContext2D, s: BreakoutRenderState): void {
  const comboCol = computeBallComboColor(s.combo, '#38BDF8');

  for (const ball of s.balls) {
    // #7 Tapered gradient comet ribbon trail
    if (ball.trail.length > 1) {
      for (let i = 0; i < ball.trail.length; i++) {
        const pt = ball.trail[i];
        const frac = (i + 1) / ball.trail.length;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = comboCol;
        ctx.globalAlpha = frac * (0.34 + Math.min(0.24, s.combo * 0.03));
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, ball.radius * (0.32 + frac * 0.62), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // #9 Plasma / speed aura intensifying with combo
    const auraRadius = ball.radius * (2.6 + Math.min(2.0, s.combo * 0.25));
    drawFastGlow(ctx, ball.x, ball.y, auraRadius, comboCol, 0.45 + Math.min(0.35, s.combo * 0.04));

    // #8 Directional squash & stretch on bounce
    const sq = s.fx.ballSquash.get(ball.id);
    ctx.save();
    ctx.translate(ball.x, ball.y);
    if (sq && sq.amount > 0.02) {
      ctx.rotate(sq.angle);
      ctx.scale(1 - sq.amount * 0.28, 1 + sq.amount * 0.34);
    }

    const ballGrad = ctx.createRadialGradient(-2, -2, 1, 0, 0, ball.radius);
    ballGrad.addColorStop(0, '#FFFFFF');
    ballGrad.addColorStop(0.55, s.combo >= 3 ? comboCol : '#E0F2FE');
    ballGrad.addColorStop(1, comboCol);
    ctx.fillStyle = ballGrad;
    ctx.beginPath();
    ctx.arc(0, 0, ball.radius, 0, Math.PI * 2);
    ctx.fill();

    // Specular glint dot
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-ball.radius * 0.3, -ball.radius * 0.32, ball.radius * 0.26, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawPowerUps(ctx: CanvasRenderingContext2D, s: BreakoutRenderState): void {
  for (const p of s.powerUps) {
    ctx.save();
    // Vertical descent glow trail (#16)
    const beam = ctx.createLinearGradient(p.x, p.y - 34, p.x, p.y);
    beam.addColorStop(0, 'rgba(0,0,0,0)');
    beam.addColorStop(1, p.color);
    ctx.strokeStyle = beam;
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = p.w * 0.45;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 34);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();

    ctx.globalAlpha = 1;
    drawFastGlow(ctx, p.x, p.y, 26, p.color, 0.55);

    ctx.translate(p.x, p.y);
    const tilt = Math.sin(s.elapsed * 6 + p.y * 0.04) * 0.14;
    ctx.rotate(tilt);

    const g = ctx.createLinearGradient(0, -p.h * 0.5, 0, p.h * 0.5);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.28, p.color);
    g.addColorStop(1, shadeHex(p.color, 0.58));
    ctx.fillStyle = g;
    drawRoundedRectPath(ctx, -p.w * 0.5 - 2, -p.h * 0.5 - 1, p.w + 4, p.h + 2, 8);
    ctx.fill();

    drawRoundedRectPath(ctx, -p.w * 0.5 - 2, -p.h * 0.5 - 1, p.w + 4, p.h + 2, 8);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#090E1A';
    ctx.font = '800 9.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.kind === 'multiball' ? 'x2' : p.kind === 'wide' ? '++' : '+1', 0, 0.5);
    ctx.restore();
  }
}

function drawShardsAndRings(ctx: CanvasRenderingContext2D, s: BreakoutRenderState): void {
  // #10 Oriented bounce rings
  ctx.save();
  for (const ring of s.fx.bounceRings) {
    if (!ring.active) continue;
    const t = ring.age / ring.maxAge;
    ctx.strokeStyle = ring.color;
    ctx.globalAlpha = (1 - t) * 0.85;
    ctx.lineWidth = 2.6 * (1 - t) + 0.5;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, 5 + ring.radius * t, ring.angle - 1.15, ring.angle + 1.15);
    ctx.stroke();
  }
  ctx.restore();

  // #5 Physical spinning brick debris shards
  ctx.save();
  for (const sh of s.fx.shards) {
    if (!sh.active) continue;
    const life = Math.max(0, 1 - sh.age / sh.maxAge);
    ctx.save();
    ctx.translate(sh.x, sh.y);
    ctx.rotate(sh.rotation);
    ctx.globalAlpha = life;
    ctx.fillStyle = sh.color;
    ctx.fillRect(-sh.w * 0.5, -sh.h * 0.5, sh.w, sh.h);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(-sh.w * 0.5, -sh.h * 0.5, sh.w, 1.5);
    ctx.restore();
  }
  ctx.restore();
}

function drawComboOverlay(ctx: CanvasRenderingContext2D, s: BreakoutRenderState): void {
  if (s.isTitle || s.combo < 2) return;
  const col = computeBallComboColor(s.combo, '#38BDF8');
  ctx.save();
  ctx.textAlign = 'right';
  ctx.fillStyle = col;
  ctx.font = '800 18px system-ui, sans-serif';
  ctx.fillText(`x${s.combo}`, s.width - 22, 34);
  ctx.fillStyle = 'rgba(248,250,252,0.72)';
  ctx.font = '700 9px monospace';
  ctx.fillText('COMBO', s.width - 22, 46);
  ctx.restore();
}

export function renderBreakoutScene(ctx: CanvasRenderingContext2D, s: BreakoutRenderState): void {
  drawArenaBackdrop(ctx, s);
  for (const br of s.bricks) drawBrick(ctx, br, s);
  drawPowerUps(ctx, s);
  drawPaddle(ctx, s);
  drawBalls(ctx, s);
  drawShardsAndRings(ctx, s);
  drawComboOverlay(ctx, s);
}
