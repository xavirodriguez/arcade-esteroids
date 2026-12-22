import { createArcadeController, type ArcadeGameContext } from '../arcadeShared';
import { rectOverlap } from '../catalogRules';

const W = 800;
const H = 540;

interface PlatLevel {
  name: string;
  plats: Array<[number, number, number, number]>;
  coins: Array<[number, number]>;
  spikes: Array<[number, number, number]>;
  goal: [number, number];
}

const LEVELS: PlatLevel[] = [
  {
    name: 'Torre de Salto',
    plats: [[0, 488, 800, 52], [110, 405, 160, 20], [340, 330, 160, 20], [560, 250, 160, 20], [310, 165, 170, 20], [640, 110, 130, 20], [748, 110, 24, 380]],
    coins: [[185, 370], [415, 295], [635, 215], [395, 130], [700, 75]],
    spikes: [[290, 474, 48], [500, 474, 48]],
    goal: [704, 62],
  },
  {
    name: 'Pozo de Muros',
    plats: [[0, 488, 800, 52], [180, 150, 26, 280], [340, 220, 26, 268], [520, 120, 26, 290], [630, 210, 140, 20], [420, 115, 95, 20]],
    coins: [[260, 340], [260, 210], [450, 340], [460, 82], [690, 175]],
    spikes: [[210, 474, 120], [375, 474, 120]],
    goal: [700, 162],
  },
  {
    name: 'Cumbre Dash',
    plats: [[0, 488, 220, 52], [320, 430, 120, 20], [540, 370, 120, 20], [340, 290, 110, 20], [110, 220, 130, 20], [380, 150, 120, 20], [620, 120, 140, 20]],
    coins: [[375, 395], [595, 335], [390, 255], [170, 185], [435, 115]],
    spikes: [[220, 526, 580]],
    goal: [690, 72],
  },
];

function loadLevel(ctx: ArcadeGameContext, idx: number): void {
  for (const a of ctx.getActors()) ctx.removeActor(a.id);
  const lvl = LEVELS[idx % LEVELS.length];
  ctx.data.level = (idx % LEVELS.length) + 1;
  ctx.spawnActor('player', 64, 430, { w: 26, h: 34, color: '#F97316', flag: 1 });
  for (const [x, y, w, h] of lvl.plats) ctx.spawnActor('plat', x, y, { w, h, color: '#334155' });
  for (const [x, y] of lvl.coins) ctx.spawnActor('coin', x, y, { w: 18, h: 18, color: '#FACC15' });
  for (const [x, y, w] of lvl.spikes) ctx.spawnActor('spike', x, y, { w, h: 14, color: '#EF4444' });
  ctx.spawnActor('goal', lvl.goal[0], lvl.goal[1], { w: 32, h: 48, color: '#22C55E' });
  ctx.setStage(ctx.data.level, lvl.name, LEVELS.length);
}

export function createPlatformerGame(seed = 3801, config?: Record<string, number>) {
  return createArcadeController(
    {
      gameId: 'platformer',
      defaultSeed: 3801,
      initialLives: 3,
      onInit(ctx) {
        loadLevel(ctx, 0);
      },
      onStep(ctx, dt) {
        const p = ctx.getActors('player')[0]?.actor;
        if (!p || ctx.state !== 'playing') return;

        const moveSpd = ctx.config.moveSpeed ?? 265;
        const jumpForce = ctx.config.jumpForce ?? 490;
        const dashSpd = ctx.config.dashSpeed ?? 540;
        const gravity = ctx.config.gravity ?? 1180;

        if (ctx.data.dashTimer > 0) ctx.data.dashTimer = Math.max(0, ctx.data.dashTimer - dt);
        if (ctx.data.dashCooldown > 0) ctx.data.dashCooldown = Math.max(0, ctx.data.dashCooldown - dt);

        let dir = 0;
        if (ctx.keys.has('ArrowLeft') || ctx.keys.has('KeyA')) dir -= 1;
        if (ctx.keys.has('ArrowRight') || ctx.keys.has('KeyD')) dir += 1;
        if (dir !== 0) p.flag = dir;

        // Dash
        if ((ctx.justPressed.has('KeyJ') || ctx.justPressed.has('KeyX') || ctx.justPressed.has('ShiftLeft')) && ctx.data.dashCooldown <= 0) {
          ctx.data.dashTimer = 0.16;
          ctx.data.dashCooldown = 0.55;
          p.vx = p.flag * dashSpd;
          p.vy = 0;
          ctx.emitSfx('hop');
        }

        if (ctx.data.dashTimer <= 0) {
          p.vx = dir * moveSpd;
          p.vy += gravity * dt;
        }

        // Move X & detect wall slide
        p.x = Math.max(0, Math.min(W - p.w, p.x + p.vx * dt));
        let onWall: -1 | 0 | 1 = 0;
        for (const { actor: pl } of ctx.getActors('plat')) {
          if (rectOverlap(p.x, p.y, p.w, p.h, pl.x, pl.y, pl.w, pl.h)) {
            if (p.vx > 0) { p.x = pl.x - p.w; onWall = 1; }
            else if (p.vx < 0) { p.x = pl.x + pl.w; onWall = -1; }
          }
        }
        // Move Y & grounded check
        p.y += p.vy * dt;
        let grounded = false;
        for (const { actor: pl } of ctx.getActors('plat')) {
          if (rectOverlap(p.x, p.y, p.w, p.h, pl.x, pl.y, pl.w, pl.h)) {
            if (p.vy >= 0) { p.y = pl.y - p.h; p.vy = 0; grounded = true; }
            else { p.y = pl.y + pl.h; p.vy = 0; }
          }
        }

        if (onWall !== 0 && !grounded && p.vy > 120) p.vy = 120; // wall slide friction

        // Jump or Wall Jump
        if (ctx.justPressed.has('Space') || ctx.justPressed.has('ArrowUp') || ctx.justPressed.has('KeyW')) {
          if (grounded) {
            p.vy = -jumpForce;
            ctx.emitSfx('hop');
          } else if (onWall !== 0) {
            p.vy = -jumpForce * 0.96;
            p.vx = -onWall * moveSpd * 1.15;
            p.x += -onWall * 6;
            ctx.emitSfx('hop');
          }
        }

        // Collect coins
        for (const { id, actor: c } of ctx.getActors('coin')) {
          if (rectOverlap(p.x, p.y, p.w, p.h, c.x - 9, c.y - 9, 18, 18)) {
            ctx.removeActor(id);
            ctx.meta.score += 100;
            ctx.emitSfx('score');
          }
        }
        // Hazards & pit
        let hurt = p.y > H + 30;
        for (const { actor: sp } of ctx.getActors('spike')) {
          if (rectOverlap(p.x + 2, p.y + 2, p.w - 4, p.h - 2, sp.x, sp.y, sp.w, sp.h)) {
            hurt = true;
            break;
          }
        }
        if (hurt) {
          ctx.meta.lives -= 1;
          ctx.emitSfx('crash');
          if (ctx.meta.lives <= 0) ctx.finish('defeat');
          else loadLevel(ctx, ctx.data.level - 1);
          return;
        }
        // Goal
        const goal = ctx.getActors('goal')[0]?.actor;
        if (goal && rectOverlap(p.x, p.y, p.w, p.h, goal.x, goal.y, goal.w, goal.h)) {
          ctx.meta.score += 350;
          ctx.meta.wave += 1;
          ctx.emitSfx('victory');
          if (ctx.data.level >= LEVELS.length) ctx.finish('victory');
          else loadLevel(ctx, ctx.data.level);
        }
      },
      onSpawnExtra(ctx) {
        ctx.spawnActor('coin', 120 + ctx.world.gameplayRandom.nextFloat() * 560, 140 + ctx.world.gameplayRandom.nextFloat() * 240, {
          w: 18, h: 18, color: '#FACC15',
        });
      },
      onRender(ctx, g) {
        g.fillStyle = '#0F172A';
        g.fillRect(0, 0, W, H);
        // Platforms
        for (const { actor: pl } of ctx.getActors('plat')) {
          g.fillStyle = '#334155';
          g.fillRect(pl.x, pl.y, pl.w, pl.h);
          g.fillStyle = '#64748B';
          g.fillRect(pl.x, pl.y, pl.w, 4);
        }
        // Spikes
        g.fillStyle = '#EF4444';
        for (const { actor: sp } of ctx.getActors('spike')) {
          for (let x = sp.x; x < sp.x + sp.w; x += 12) {
            g.beginPath();
            g.moveTo(x, sp.y + sp.h);
            g.lineTo(x + 6, sp.y);
            g.lineTo(x + 12, sp.y + sp.h);
            g.closePath();
            g.fill();
          }
        }
        // Coins
        g.fillStyle = '#FACC15';
        for (const { actor: c } of ctx.getActors('coin')) {
          g.beginPath();
          g.arc(c.x, c.y + Math.sin(ctx.meta.elapsed * 5 + c.x) * 3, 8, 0, Math.PI * 2);
          g.fill();
        }
        // Goal portal
        const goal = ctx.getActors('goal')[0]?.actor;
        if (goal) {
          g.fillStyle = 'rgba(34, 197, 94, 0.25)';
          g.fillRect(goal.x - 4, goal.y - 4, goal.w + 8, goal.h + 8);
          g.strokeStyle = '#22C55E';
          g.lineWidth = 3;
          g.strokeRect(goal.x, goal.y, goal.w, goal.h);
        }
        // Player
        const p = ctx.getActors('player')[0]?.actor;
        if (p) {
          g.fillStyle = ctx.data.dashTimer > 0 ? '#38BDF8' : '#F97316';
          g.fillRect(p.x, p.y, p.w, p.h);
          g.fillStyle = '#FFFFFF';
          const eyeX = p.flag >= 0 ? p.x + 15 : p.x + 5;
          g.fillRect(eyeX, p.y + 8, 5, 5);
        }
      },
    },
    seed,
    config,
  );
}
