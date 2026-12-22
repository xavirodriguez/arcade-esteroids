import { createArcadeController, type ArcadeGameContext } from '../arcadeShared';
import { rectOverlap } from '../catalogRules';

const W = 800;
const H = 540;
const CELL = 45;
const ROWS = 12; // 12 * 45 = 540
const HOME_COLS = [1, 5, 9, 13, 16];

function resetFrog(ctx: ArcadeGameContext): void {
  const frog = ctx.getActors('frog')[0]?.actor;
  if (frog) {
    frog.x = 382;
    frog.y = 11 * CELL + 6;
    frog.timer = 0;
  }
}

export function createFroggerGame(seed = 3201, config?: Record<string, number>) {
  return createArcadeController(
    {
      gameId: 'frogger',
      defaultSeed: 3201,
      initialLives: 3,
      onInit(ctx) {
        ctx.spawnActor('frog', 382, 11 * CELL + 6, { w: 32, h: 32, color: '#22C55E' });
        // Home lily pads (flag=1 when filled)
        for (const col of HOME_COLS) {
          ctx.spawnActor('home', col * CELL + 4, 4, { w: 38, h: 36, flag: 0 });
        }
        // Road traffic (rows 6..9)
        const carRows = [
          { row: 6, dir: -1, speed: 1.0, count: 3, w: 66, color: '#EF4444' },
          { row: 7, dir: 1, speed: 1.25, count: 3, w: 54, color: '#F59E0B' },
          { row: 8, dir: -1, speed: 0.9, count: 2, w: 96, color: '#38BDF8' },
          { row: 9, dir: 1, speed: 1.45, count: 3, w: 52, color: '#F472B6' },
        ];
        for (const cr of carRows) {
          for (let i = 0; i < cr.count; i++) {
            const x = i * (W / cr.count) + ctx.world.gameplayRandom.nextFloat() * 40;
            ctx.spawnActor('car', x, cr.row * CELL + 6, {
              vx: cr.dir * cr.speed,
              w: cr.w,
              h: 32,
              color: cr.color,
            });
          }
        }
        // River logs (rows 2..4)
        const logRows = [
          { row: 2, dir: 1, speed: 0.95, count: 3, w: 120 },
          { row: 3, dir: -1, speed: 1.15, count: 3, w: 100 },
          { row: 4, dir: 1, speed: 0.85, count: 3, w: 138 },
        ];
        for (const lr of logRows) {
          for (let i = 0; i < lr.count; i++) {
            ctx.spawnActor('log', i * (W / lr.count) + 30, lr.row * CELL + 6, {
              vx: lr.dir * lr.speed,
              w: lr.w,
              h: 32,
              color: '#925B32',
            });
          }
        }
      },
      onStep(ctx, dt) {
        const frog = ctx.getActors('frog')[0]?.actor;
        if (!frog) return;
        const mult = ctx.config.trafficMult ?? 1;
        const carSpd = (ctx.config.trafficSpeed ?? 120) * mult;
        const logSpd = (ctx.config.logSpeed ?? 90) * mult;

        for (const { actor } of ctx.getActors('car')) {
          actor.x += actor.vx * carSpd * dt;
          if (actor.vx > 0 && actor.x > W + 30) actor.x = -actor.w - 20;
          if (actor.vx < 0 && actor.x + actor.w < -20) actor.x = W + 30;
        }
        for (const { actor } of ctx.getActors('log')) {
          actor.x += actor.vx * logSpd * dt;
          if (actor.vx > 0 && actor.x > W + 30) actor.x = -actor.w - 20;
          if (actor.vx < 0 && actor.x + actor.w < -20) actor.x = W + 30;
        }

        if (ctx.state !== 'playing') return;

        if (frog.timer > 0) frog.timer = Math.max(0, frog.timer - dt);
        if (frog.timer <= 0) {
          const cd = ctx.config.hopCooldown ?? 0.12;
          if (ctx.justPressed.has('ArrowUp') || ctx.justPressed.has('KeyW')) {
            frog.y = Math.max(6, frog.y - CELL);
            frog.timer = cd;
            ctx.meta.score += 10;
            ctx.emitSfx('hop');
          } else if (ctx.justPressed.has('ArrowDown') || ctx.justPressed.has('KeyS')) {
            frog.y = Math.min((ROWS - 1) * CELL + 6, frog.y + CELL);
            frog.timer = cd;
            ctx.emitSfx('hop');
          } else if (ctx.justPressed.has('ArrowLeft') || ctx.justPressed.has('KeyA')) {
            frog.x = Math.max(8, frog.x - CELL);
            frog.timer = cd;
            ctx.emitSfx('hop');
          } else if (ctx.justPressed.has('ArrowRight') || ctx.justPressed.has('KeyD')) {
            frog.x = Math.min(W - 42, frog.x + CELL);
            frog.timer = cd;
            ctx.emitSfx('hop');
          }
        }

        const row = Math.floor(frog.y / CELL);
        // Check road collision
        if (row >= 6 && row <= 9) {
          for (const { actor } of ctx.getActors('car')) {
            if (rectOverlap(frog.x + 3, frog.y + 3, frog.w - 6, frog.h - 6, actor.x, actor.y, actor.w, actor.h)) {
              ctx.meta.lives -= 1;
              ctx.meta.shake = 0.4;
              ctx.emitSfx('crash');
              if (ctx.meta.lives <= 0) ctx.finish('defeat');
              else resetFrog(ctx);
              return;
            }
          }
        }
        // Check river logs
        if (row >= 2 && row <= 4) {
          let onLog: number | null = null;
          for (const { actor } of ctx.getActors('log')) {
            if (rectOverlap(frog.x + 6, frog.y + 4, frog.w - 12, frog.h - 8, actor.x, actor.y, actor.w, actor.h)) {
              onLog = actor.vx * logSpd;
              break;
            }
          }
          if (onLog === null) {
            ctx.meta.lives -= 1;
            ctx.emitSfx('crash');
            if (ctx.meta.lives <= 0) ctx.finish('defeat');
            else resetFrog(ctx);
            return;
          }
          frog.x += onLog * dt;
          if (frog.x < -10 || frog.x + frog.w > W + 10) {
            ctx.meta.lives -= 1;
            if (ctx.meta.lives <= 0) ctx.finish('defeat');
            else resetFrog(ctx);
            return;
          }
        }
        // Home lily pads
        if (row <= 1) {
          const homes = ctx.getActors('home');
          let landed = false;
          for (const { actor } of homes) {
            if (!actor.flag && Math.abs(frog.x - actor.x) < 34) {
              actor.flag = 1;
              ctx.meta.score += 250;
              ctx.emitSfx('score');
              landed = true;
              break;
            }
          }
          if (landed) {
            if (homes.every((h) => h.actor.flag === 1)) {
              ctx.meta.wave += 1;
              ctx.meta.score += 500;
              for (const h of homes) h.actor.flag = 0;
            }
            resetFrog(ctx);
          } else {
            ctx.meta.lives -= 1;
            if (ctx.meta.lives <= 0) ctx.finish('defeat');
            else resetFrog(ctx);
          }
        }
      },
      onSpawnExtra(ctx) {
        const row = 6 + Math.floor(ctx.world.gameplayRandom.nextFloat() * 4);
        ctx.spawnActor('car', -40, row * CELL + 6, { vx: 1.2, w: 58, h: 32, color: '#A855F7' });
      },
      onRender(ctx, g) {
        // Background zones
        g.fillStyle = '#0F2E1F';
        g.fillRect(0, 0, W, CELL * 2);
        g.fillStyle = '#133C64';
        g.fillRect(0, CELL * 2, W, CELL * 3);
        g.fillStyle = '#2A3441';
        g.fillRect(0, CELL * 5, W, CELL); // median
        g.fillStyle = '#1B2028';
        g.fillRect(0, CELL * 6, W, CELL * 4); // highway
        g.fillStyle = '#2A3441';
        g.fillRect(0, CELL * 10, W, CELL * 2); // start safe zone

        // Dashed highway lane lines
        g.strokeStyle = 'rgba(255,255,255,0.2)';
        g.setLineDash([18, 18]);
        g.lineWidth = 2;
        for (let r = 7; r <= 9; r++) {
          g.beginPath();
          g.moveTo(0, r * CELL);
          g.lineTo(W, r * CELL);
          g.stroke();
        }
        g.setLineDash([]);

        // Lily pads
        for (const { actor } of ctx.getActors('home')) {
          g.fillStyle = actor.flag ? '#22C55E' : '#1E5B3A';
          g.beginPath();
          g.arc(actor.x + actor.w / 2, actor.y + actor.h / 2 + 12, 18, 0, Math.PI * 2);
          g.fill();
          if (actor.flag) {
            g.fillStyle = '#FACC15';
            g.beginPath();
            g.arc(actor.x + actor.w / 2, actor.y + actor.h / 2 + 12, 7, 0, Math.PI * 2);
            g.fill();
          }
        }
        // Logs
        for (const { actor } of ctx.getActors('log')) {
          g.fillStyle = actor.color;
          g.strokeStyle = '#4A2B13';
          g.lineWidth = 2;
          g.beginPath();
          g.roundRect(actor.x, actor.y, actor.w, actor.h, 8);
          g.fill();
          g.stroke();
        }
        // Cars
        for (const { actor } of ctx.getActors('car')) {
          g.fillStyle = actor.color;
          g.beginPath();
          g.roundRect(actor.x, actor.y, actor.w, actor.h, 6);
          g.fill();
          g.fillStyle = '#0F172A';
          const windX = actor.vx > 0 ? actor.x + actor.w - 18 : actor.x + 8;
          g.fillRect(windX, actor.y + 5, 10, actor.h - 10);
        }
        // Frog
        const frog = ctx.getActors('frog')[0]?.actor;
        if (frog) {
          g.fillStyle = '#22C55E';
          g.strokeStyle = '#052E16';
          g.lineWidth = 2;
          g.beginPath();
          g.roundRect(frog.x + 4, frog.y + 4, frog.w - 8, frog.h - 8, 8);
          g.fill();
          g.stroke();
          g.fillStyle = '#FFFFFF';
          g.beginPath();
          g.arc(frog.x + 11, frog.y + 10, 3.5, 0, Math.PI * 2);
          g.arc(frog.x + frog.w - 11, frog.y + 10, 3.5, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = '#0F172A';
          g.beginPath();
          g.arc(frog.x + 11, frog.y + 10, 1.5, 0, Math.PI * 2);
          g.arc(frog.x + frog.w - 11, frog.y + 10, 1.5, 0, Math.PI * 2);
          g.fill();
        }
      },
    },
    seed,
    config,
  );
}
