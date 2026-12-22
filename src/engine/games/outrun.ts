import { createArcadeController, type ArcadeGameContext } from '../arcadeShared';
import {
  SHOGUN_CAMERA_DEPTH,
  SHOGUN_CAMERA_HEIGHT,
  SHOGUN_ROAD_HALF_WIDTH,
  SHOGUN_SEG_LENGTH,
  computeCentrifugalPush,
  formatShogunTimer,
  projectSegmentPoint,
} from '../shogunRules';

const W = 800;
const H = 540;
const DRAW_DIST = 95;
const TOTAL_SEGS = 600;

interface CoastSeg {
  index: number;
  z: number;
  y: number;
  curve: number;
  palmLeft: boolean;
  palmRight: boolean;
}

const TRACK: CoastSeg[] = Array.from({ length: TOTAL_SEGS }, (_, i) => {
  const curve =
    i > 18 && i < 110
      ? Math.sin(((i - 18) / 92) * Math.PI) * 2.4
      : i > 140 && i < 235
        ? -Math.sin(((i - 140) / 95) * Math.PI) * 2.8
        : i > 270 && i < 380
          ? Math.sin(((i - 270) / 110) * Math.PI) * 2.2
          : i > 420 && i < 540
            ? -Math.sin(((i - 420) / 120) * Math.PI) * 2.5
            : 0;
  return {
    index: i,
    z: i * SHOGUN_SEG_LENGTH,
    y: Math.sin(i * 0.05) * 140,
    curve,
    palmLeft: i % 9 === 0,
    palmRight: i % 9 === 4,
  };
});

function drawPalm(g: CanvasRenderingContext2D, sx: number, sy: number, roadW: number): void {
  if (roadW < 8 || sx < -180 || sx > W + 180) return;
  const h = Math.min(260, roadW * 1.15);
  g.strokeStyle = '#5B3A29';
  g.lineWidth = Math.max(2, h * 0.07);
  g.beginPath();
  g.moveTo(sx, sy);
  g.quadraticCurveTo(sx + h * 0.08, sy - h * 0.5, sx, sy - h);
  g.stroke();
  // Fronds
  g.strokeStyle = '#0D9488';
  g.lineWidth = Math.max(2, h * 0.045);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    g.beginPath();
    g.moveTo(sx, sy - h);
    g.quadraticCurveTo(sx + Math.cos(a) * h * 0.25, sy - h - h * 0.14, sx + Math.cos(a) * h * 0.36, sy - h + Math.sin(a) * h * 0.18 + h * 0.1);
    g.stroke();
  }
}

export function createOutrunGame(seed = 3701, config?: Record<string, number>) {
  return createArcadeController(
    {
      gameId: 'outrun',
      defaultSeed: 3701,
      initialLives: 3,
      onInit(ctx) {
        ctx.data.extraA = 0; // playerZ
        ctx.data.extraB = 0; // playerX (-1.2..1.2)
        ctx.data.extraC = 3200; // speed
        ctx.data.extraD = 60; // time left
        for (let i = 0; i < 12; i++) {
          const lane = (i % 3 - 1) * 0.45;
          ctx.spawnActor('traffic', lane, 4500 + i * 3200, {
            vx: 2600 + (i % 4) * 450,
            color: ['#38BDF8', '#FACC15', '#A855F7', '#F472B6'][i % 4],
          });
        }
      },
      onStep(ctx, dt) {
        const maxSpd = ctx.config.maxSpeed ?? 9600;
        const curveF = ctx.config.curveFactor ?? 1;
        const turbo = ctx.config.turboBoost ?? 1.28;
        const segIdx = Math.floor(ctx.data.extraA / SHOGUN_SEG_LENGTH) % TOTAL_SEGS;
        const seg = TRACK[segIdx] ?? TRACK[0];

        if (ctx.state === 'title') {
          ctx.data.extraC = maxSpd * 0.55;
          ctx.data.extraA = (ctx.data.extraA + ctx.data.extraC * dt) % (TOTAL_SEGS * SHOGUN_SEG_LENGTH);
          return;
        }
        if (ctx.state !== 'playing') return;

        const accel = ctx.keys.has('ArrowUp') || ctx.keys.has('KeyW');
        const brake = ctx.keys.has('ArrowDown') || ctx.keys.has('KeyS');
        const boost = ctx.keys.has('Space');
        const cap = boost ? maxSpd * turbo : Math.abs(ctx.data.extraB) > 1.04 ? maxSpd * 0.55 : maxSpd;

        if (brake) ctx.data.extraC -= maxSpd * 1.4 * dt;
        else if (accel || boost) ctx.data.extraC += maxSpd * (boost ? 1.1 : 0.65) * dt;
        else ctx.data.extraC -= maxSpd * 0.25 * dt;
        ctx.data.extraC = Math.max(0, Math.min(cap, ctx.data.extraC));

        let steer = 0;
        if (ctx.keys.has('ArrowLeft') || ctx.keys.has('KeyA')) steer -= 1;
        if (ctx.keys.has('ArrowRight') || ctx.keys.has('KeyD')) steer += 1;
        const ratio = ctx.data.extraC / Math.max(1, maxSpd);
        ctx.data.extraB += steer * (1.7 + ratio * 0.7) * dt;
        ctx.data.extraB += computeCentrifugalPush(ratio, seg.curve * curveF, dt);
        ctx.data.extraB = Math.max(-1.35, Math.min(1.35, ctx.data.extraB));

        ctx.data.extraA += ctx.data.extraC * dt;
        ctx.meta.score += Math.floor(ctx.data.extraC * dt * 0.05);
        ctx.data.extraD = Math.max(0, ctx.data.extraD - dt);
        if (ctx.data.extraA >= (TOTAL_SEGS - 12) * SHOGUN_SEG_LENGTH) {
          ctx.meta.score += Math.round(ctx.data.extraD * 100);
          ctx.finish('victory');
          return;
        }
        if (ctx.data.extraD <= 0) {
          ctx.finish('defeat');
          return;
        }

        // Traffic update & collision (actor.x = laneX, actor.y = z)
        for (const { actor: car } of ctx.getActors('traffic')) {
          car.y += car.vx * dt;
          if (Math.abs(car.y - ctx.data.extraA) < 220 && Math.abs(car.x - ctx.data.extraB) < 0.34) {
            ctx.data.extraC = Math.max(900, ctx.data.extraC * 0.45);
            ctx.data.extraB += ctx.data.extraB >= car.x ? 0.25 : -0.25;
            ctx.meta.shake = 0.38;
            ctx.emitSfx('crash');
            car.y = ctx.data.extraA + 8500;
          }
          if (car.y < ctx.data.extraA - 800) {
            car.y = ctx.data.extraA + 12000 + ctx.world.gameplayRandom.nextFloat() * 14000;
            car.x = (ctx.world.gameplayRandom.nextFloat() - 0.5) * 1.3;
          }
        }
        ctx.setSecondary('Tiempo', `${Math.round(ctx.data.extraC / 60)} km/h · ${formatShogunTimer(ctx.data.extraD)}`);
      },
      onSpawnExtra(ctx) {
        ctx.spawnActor('traffic', (ctx.world.gameplayRandom.nextFloat() - 0.5) * 1.2, ctx.data.extraA + 7000, {
          vx: 3000,
          color: '#34D399',
        });
      },
      onRender(ctx, g) {
        const horizon = Math.round(H * 0.44);
        // Synth sunset gradient
        const sky = g.createLinearGradient(0, 0, 0, horizon);
        sky.addColorStop(0, '#1E1B4B');
        sky.addColorStop(0.55, '#831843');
        sky.addColorStop(1, '#F97316');
        g.fillStyle = sky;
        g.fillRect(0, 0, W, horizon + 12);

        // Glowing sunset disc
        g.fillStyle = '#FDE047';
        g.beginPath();
        g.arc(W / 2 - ctx.data.extraB * 40, horizon - 28, 56, 0, Math.PI * 2);
        g.fill();

        // Ocean & distant hills parallax
        g.fillStyle = '#312E81';
        g.beginPath();
        g.moveTo(0, horizon + 6);
        for (let x = 0; x <= W; x += 28) {
          g.lineTo(x, horizon - 18 - Math.abs(Math.sin((x + ctx.data.extraB * 120) * 0.008)) * 34);
        }
        g.lineTo(W, horizon + 6);
        g.closePath();
        g.fill();

        g.fillStyle = '#0E7490';
        g.fillRect(0, horizon, W, H - horizon);

        // Project road
        const baseIdx = Math.floor(ctx.data.extraA / SHOGUN_SEG_LENGTH) % TOTAL_SEGS;
        const baseSeg = TRACK[baseIdx] ?? TRACK[0];
        const curveF = ctx.config.curveFactor ?? 1;
        const camX = ctx.data.extraB * SHOGUN_ROAD_HALF_WIDTH;
        const camY = baseSeg.y + SHOGUN_CAMERA_HEIGHT;
        const camZ = ctx.data.extraA;

        let xAcc = 0;
        let dxAcc = -baseSeg.curve * curveF * ((ctx.data.extraA % SHOGUN_SEG_LENGTH) / SHOGUN_SEG_LENGTH);
        let maxY = H + 2;
        const segs: Array<{ seg: CoastSeg; x1: number; y1: number; w1: number; x2: number; y2: number; w2: number }> = [];

        for (let n = 0; n < DRAW_DIST; n++) {
          const idx = (baseIdx + n) % TOTAL_SEGS;
          const s = TRACK[idx];
          const next = TRACK[(idx + 1) % TOTAL_SEGS];
          const z1 = Math.max(camZ + 40, camZ + n * SHOGUN_SEG_LENGTH);
          const z2 = camZ + (n + 1) * SHOGUN_SEG_LENGTH;
          const p1 = projectSegmentPoint(0, s.y, z1, camX - xAcc, camY, camZ, W, H, SHOGUN_CAMERA_DEPTH);
          const p2 = projectSegmentPoint(0, next.y, z2, camX - xAcc - dxAcc, camY, camZ, W, H, SHOGUN_CAMERA_DEPTH);
          xAcc += dxAcc;
          dxAcc += s.curve * curveF;
          if (p1.sy <= p2.sy || p2.sy >= maxY) continue;
          segs.push({ seg: s, x1: p1.sx, y1: Math.min(H, p1.sy), w1: p1.sw, x2: p2.sx, y2: p2.sy, w2: p2.sw });
          maxY = p2.sy;
        }

        const carsBySeg = new Map<number, typeof ctx.getActors extends (k?: string) => infer R ? R : never>();
        for (const item of ctx.getActors('traffic')) {
          const idx = Math.floor(item.actor.y / SHOGUN_SEG_LENGTH) % TOTAL_SEGS;
          const list = carsBySeg.get(idx) ?? [];
          list.push(item);
          carsBySeg.set(idx, list);
        }

        for (let i = segs.length - 1; i >= 0; i--) {
          const r = segs[i];
          const alt = Math.floor(r.seg.index / 3) % 2 === 0;
          g.fillStyle = alt ? '#D9C28F' : '#CBB27F'; // sunny beach sand
          g.fillRect(0, r.y2, W, Math.max(0, r.y1 - r.y2 + 1));
          g.fillStyle = alt ? '#EF4444' : '#F8FAFC';
          g.beginPath();
          g.moveTo(r.x1 - r.w1 * 1.15, r.y1);
          g.lineTo(r.x2 - r.w2 * 1.15, r.y2);
          g.lineTo(r.x2 + r.w2 * 1.15, r.y2);
          g.lineTo(r.x1 + r.w1 * 1.15, r.y1);
          g.closePath();
          g.fill();
          g.fillStyle = alt ? '#334155' : '#293548';
          g.beginPath();
          g.moveTo(r.x1 - r.w1, r.y1);
          g.lineTo(r.x2 - r.w2, r.y2);
          g.lineTo(r.x2 + r.w2, r.y2);
          g.lineTo(r.x1 + r.w1, r.y1);
          g.closePath();
          g.fill();
          if (alt) {
            g.fillStyle = '#F8FAFC';
            g.beginPath();
            g.moveTo(r.x1 - r.w1 * 0.03, r.y1);
            g.lineTo(r.x2 - r.w2 * 0.03, r.y2);
            g.lineTo(r.x2 + r.w2 * 0.03, r.y2);
            g.lineTo(r.x1 + r.w1 * 0.03, r.y1);
            g.closePath();
            g.fill();
          }
          if (r.seg.palmLeft) drawPalm(g, r.x1 - r.w1 * 1.48, r.y1, r.w1);
          if (r.seg.palmRight) drawPalm(g, r.x1 + r.w1 * 1.48, r.y1, r.w1);
          const cars = carsBySeg.get(r.seg.index);
          if (cars) {
            for (const c of cars) {
              const cx = r.x1 + c.actor.x * r.w1;
              const cw = Math.max(12, Math.min(120, r.w1 * 0.42));
              const ch = cw * 0.56;
              g.fillStyle = c.actor.color;
              g.fillRect(cx - cw / 2, r.y1 - ch, cw, ch);
              g.fillStyle = '#0F172A';
              g.fillRect(cx - cw * 0.36, r.y1 - ch * 0.86, cw * 0.72, ch * 0.32);
            }
          }
        }

        // Player crimson convertible coupe
        g.save();
        g.translate(W / 2, H - 36);
        g.fillStyle = 'rgba(0,0,0,0.4)';
        g.beginPath();
        g.ellipse(0, 14, 72, 12, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#DC2626';
        g.beginPath();
        g.roundRect(-64, -22, 128, 34, 8);
        g.fill();
        g.fillStyle = '#991B1B';
        g.fillRect(-52, -38, 104, 18);
        g.fillStyle = '#BAE6FD';
        g.fillRect(-44, -36, 88, 10);
        // Taillights
        g.fillStyle = '#FDE047';
        g.fillRect(-58, -14, 18, 8);
        g.fillRect(40, -14, 18, 8);
        g.restore();
      },
    },
    seed,
    config,
  );
}
