import { createArcadeController } from '../arcadeShared';
import { advanceWaypointIndex, angleToTarget, computeRacingCircuitWaypoints, normalizeAngle } from '../catalogRules';

const W = 800;
const H = 540;
const WPS = computeRacingCircuitWaypoints();

export function createRacingGame(seed = 3901, config?: Record<string, number>) {
  return createArcadeController(
    {
      gameId: 'racing',
      defaultSeed: 3901,
      initialLives: 3,
      onInit(ctx) {
        ctx.spawnActor('player', 190, 440, { angle: 0, vx: 0, vy: 0, flag: 1, extra: 0, color: '#EF4444' });
        const colors = ['#38BDF8', '#FACC15', '#A855F7'];
        for (let i = 0; i < 3; i++) {
          ctx.spawnActor('ai', 145 - i * 32, 420 + (i % 2) * 32, {
            angle: 0,
            vx: 0,
            vy: 0,
            flag: 1, // waypoint idx
            extra: 0.92 + i * 0.05, // speed factor
            color: colors[i],
          });
        }
      },
      onStep(ctx, dt) {
        const p = ctx.getActors('player')[0]?.actor;
        if (!p) return;
        const maxSpd = ctx.config.maxSpeed ?? 290;
        const turnRate = ctx.config.turnRate ?? 3.1;
        const aiSkill = ctx.config.aiSkill ?? 0.92;
        const grip = ctx.config.grip ?? 0.92;

        if (ctx.state === 'playing') {
          let steer = 0;
          if (ctx.keys.has('ArrowLeft') || ctx.keys.has('KeyA')) steer -= 1;
          if (ctx.keys.has('ArrowRight') || ctx.keys.has('KeyD')) steer += 1;
          const speedMag = Math.hypot(p.vx, p.vy);
          p.angle += steer * turnRate * dt * Math.min(1, 0.35 + speedMag / 160);

          const thrust = ctx.keys.has('ArrowUp') || ctx.keys.has('KeyW') ? 380 : ctx.keys.has('ArrowDown') || ctx.keys.has('KeyS') ? -260 : 0;
          p.vx += Math.cos(p.angle) * thrust * dt;
          p.vy += Math.sin(p.angle) * thrust * dt;
          p.vx *= Math.pow(grip, dt * 16);
          p.vy *= Math.pow(grip, dt * 16);

          const curSpd = Math.hypot(p.vx, p.vy);
          if (curSpd > maxSpd) {
            p.vx = (p.vx / curSpd) * maxSpd;
            p.vy = (p.vy / curSpd) * maxSpd;
          }
          p.x = Math.max(40, Math.min(W - 40, p.x + p.vx * dt));
          p.y = Math.max(40, Math.min(H - 40, p.y + p.vy * dt));

          const prevWp = p.flag;
          p.flag = advanceWaypointIndex(p.x, p.y, WPS, p.flag, 56);
          if (prevWp === WPS.length - 1 && p.flag === 0) {
            ctx.data.laps += 1;
            ctx.meta.wave = ctx.data.laps + 1;
            ctx.meta.score += 500;
            ctx.emitSfx('score');
            if (ctx.data.laps >= ctx.data.maxLaps) {
              ctx.finish('victory');
              return;
            }
          }
          ctx.meta.score += Math.floor(curSpd * dt * 0.04);
        }

        // AI cars following waypoints
        for (const { actor: ai } of ctx.getActors('ai')) {
          const wp = WPS[ai.flag % WPS.length];
          const targetAngle = angleToTarget(ai.x, ai.y, wp.x, wp.y);
          const diff = normalizeAngle(targetAngle - ai.angle);
          ai.angle += Math.max(-turnRate * dt, Math.min(turnRate * dt, diff));
          const spd = maxSpd * 0.72 * aiSkill * ai.extra;
          ai.x = Math.max(40, Math.min(W - 40, ai.x + Math.cos(ai.angle) * spd * dt));
          ai.y = Math.max(40, Math.min(H - 40, ai.y + Math.sin(ai.angle) * spd * dt));
          ai.flag = advanceWaypointIndex(ai.x, ai.y, WPS, ai.flag, 44);
        }

        ctx.setSecondary('Vuelta', `${Math.min(ctx.data.maxLaps, ctx.data.laps + 1)}/${ctx.data.maxLaps}`);
      },
      onSpawnExtra(ctx) {
        ctx.spawnActor('ai', 160, 440, { angle: 0, flag: 1, extra: 1.0, color: '#34D399' });
      },
      onRender(ctx, g) {
        g.fillStyle = '#143322';
        g.fillRect(0, 0, W, H);
        // Circuit track loop
        g.lineJoin = 'round';
        g.lineCap = 'round';
        g.beginPath();
        WPS.forEach((wp, i) => (i === 0 ? g.moveTo(wp.x, wp.y) : g.lineTo(wp.x, wp.y)));
        g.closePath();
        g.strokeStyle = '#E2E8F0';
        g.lineWidth = 102;
        g.stroke();
        g.strokeStyle = '#334155';
        g.lineWidth = 90;
        g.stroke();
        g.strokeStyle = 'rgba(255,255,255,0.22)';
        g.lineWidth = 2;
        g.setLineDash([12, 14]);
        g.stroke();
        g.setLineDash([]);

        // Checkered finish line at start waypoint
        for (let i = 0; i < 6; i++) {
          g.fillStyle = i % 2 === 0 ? '#FFFFFF' : '#0F172A';
          g.fillRect(214, 398 + i * 14, 12, 14);
        }

        // Cars
        const drawCar = (x: number, y: number, angle: number, color: string) => {
          g.save();
          g.translate(x, y);
          g.rotate(angle);
          g.fillStyle = color;
          g.beginPath();
          g.roundRect(-16, -9, 32, 18, 4);
          g.fill();
          g.fillStyle = '#0F172A';
          g.fillRect(0, -6, 8, 12);
          g.restore();
        };
        for (const { actor: ai } of ctx.getActors('ai')) drawCar(ai.x, ai.y, ai.angle, ai.color);
        const p = ctx.getActors('player')[0]?.actor;
        if (p) drawCar(p.x, p.y, p.angle, '#EF4444');
      },
    },
    seed,
    config,
  );
}
