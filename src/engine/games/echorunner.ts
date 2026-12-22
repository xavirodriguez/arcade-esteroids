import { createArcadeController, type ArcadeGameContext } from '../arcadeShared';
import { rectOverlap } from '../catalogRules';

const W = 800;
const H = 540;
const GROUND_Y = 438;
const RUNNER_X = 165;

function spawnSegment(ctx: ArcadeGameContext, x: number): void {
  const rng = ctx.world.gameplayRandom;
  const roll = rng.nextFloat();
  if (roll < 0.45) {
    // Ground crystal drone shatterable by Echo Pulse
    ctx.spawnActor('drone', x, GROUND_Y - 38, { w: 34, h: 38, color: '#F43F5E', hp: 1 });
  } else if (roll < 0.78) {
    // Low barrier to jump over
    ctx.spawnActor('barrier', x, GROUND_Y - 52, { w: 28, h: 52, color: '#FB923C' });
  } else {
    // Floating echo orb bonus
    ctx.spawnActor('orb', x, GROUND_Y - 125 - rng.nextFloat() * 40, { w: 22, h: 22, color: '#2DD4BF' });
  }
}

export function createEchoRunnerGame(seed = 3401, config?: Record<string, number>) {
  return createArcadeController(
    {
      gameId: 'echorunner',
      defaultSeed: 3401,
      initialLives: 3,
      onInit(ctx) {
        ctx.spawnActor('runner', RUNNER_X, GROUND_Y - 40, { w: 28, h: 40, vy: 0, color: '#2DD4BF' });
        spawnSegment(ctx, 520);
        spawnSegment(ctx, 790);
        spawnSegment(ctx, 1060);
      },
      onStep(ctx, dt) {
        const r = ctx.getActors('runner')[0]?.actor;
        if (!r) return;
        const speed = ctx.config.scrollSpeed ?? 290;
        const jumpForce = ctx.config.jumpForce ?? 540;
        const pulseMaxR = ctx.config.pulseRadius ?? 155;
        const density = ctx.config.obstacleDensity ?? 1;

        ctx.data.scrollX += speed * dt;
        if (ctx.data.pulseTimer > 0) ctx.data.pulseTimer = Math.max(0, ctx.data.pulseTimer - dt);

        if (ctx.state === 'title') {
          r.y = GROUND_Y - 40;
          return;
        }
        if (ctx.state !== 'playing') return;

        // Jump
        if ((ctx.justPressed.has('Space') || ctx.justPressed.has('ArrowUp') || ctx.justPressed.has('KeyW')) && r.y >= GROUND_Y - 41) {
          r.vy = -jumpForce;
          ctx.emitSfx('hop');
        }
        // Echo pulse attack
        if ((ctx.justPressed.has('KeyJ') || ctx.justPressed.has('KeyX') || ctx.justPressed.has('KeyE')) && ctx.data.pulseTimer <= 0) {
          ctx.data.pulseTimer = 0.45;
          ctx.spawnActor('pulse', r.x + 14, r.y + 20, { w: 20, h: 20, timer: 0, extra: pulseMaxR });
          ctx.emitSfx('laser');
        }

        // Physics
        r.vy += 1280 * dt;
        r.y += r.vy * dt;
        if (r.y > GROUND_Y - 40) {
          r.y = GROUND_Y - 40;
          r.vy = 0;
        }

        // Update pulses
        for (const { id: pid, actor: p } of ctx.getActors('pulse')) {
          p.timer += dt;
          const progress = p.timer / 0.36;
          p.w = p.extra * progress;
          if (progress >= 1) {
            ctx.removeActor(pid);
            continue;
          }
          for (const { id: did, actor: d } of ctx.getActors('drone')) {
            if (Math.hypot(d.x + d.w / 2 - p.x, d.y + d.h / 2 - p.y) < p.w) {
              ctx.removeActor(did);
              ctx.meta.score += 120;
              ctx.emitSfx('hit');
            }
          }
        }

        ctx.meta.score += Math.floor(speed * dt * 0.08);
        ctx.meta.wave = 1 + Math.floor(ctx.data.scrollX / 2400);

        let furthest = 0;
        for (const kind of ['drone', 'barrier', 'orb'] as const) {
          for (const { id, actor } of ctx.getActors(kind)) {
            actor.x -= speed * dt;
            if (actor.x > furthest) furthest = actor.x;
            if (rectOverlap(r.x + 4, r.y + 4, r.w - 8, r.h - 6, actor.x, actor.y, actor.w, actor.h)) {
              ctx.removeActor(id);
              if (kind === 'orb') {
                ctx.meta.score += 150;
                ctx.emitSfx('score');
              } else if (ctx.meta.invulnTimer <= 0) {
                ctx.meta.lives -= 1;
                ctx.meta.invulnTimer = 1.2;
                ctx.meta.shake = 0.45;
                ctx.emitSfx('crash');
                if (ctx.meta.lives <= 0) {
                  ctx.finish('defeat');
                  return;
                }
              }
            } else if (actor.x < -80) {
              ctx.removeActor(id);
            }
          }
        }
        const minGap = Math.max(190, 310 / density);
        if (furthest < W - minGap * 0.6) {
          spawnSegment(ctx, W + 40 + ctx.world.gameplayRandom.nextFloat() * 140);
        }
      },
      onSpawnExtra(ctx) {
        ctx.spawnActor('drone', W + 20, GROUND_Y - 38, { w: 34, h: 38, color: '#F43F5E' });
      },
      onRender(ctx, g) {
        const bg = g.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#07131B');
        bg.addColorStop(1, '#0F2633');
        g.fillStyle = bg;
        g.fillRect(0, 0, W, H);

        // Moving procedural sonar grid background
        g.strokeStyle = 'rgba(45, 212, 191, 0.08)';
        g.lineWidth = 1;
        const gxOff = Math.floor(ctx.data.scrollX * 0.5) % 48;
        for (let x = -gxOff; x < W; x += 48) {
          g.beginPath();
          g.moveTo(x, 0);
          g.lineTo(x, GROUND_Y);
          g.stroke();
        }

        // Ground deck
        g.fillStyle = '#134E4A';
        g.fillRect(0, GROUND_Y, W, 6);
        g.fillStyle = '#091A22';
        g.fillRect(0, GROUND_Y + 6, W, H - GROUND_Y);

        // Pulses
        for (const { actor: p } of ctx.getActors('pulse')) {
          const alpha = Math.max(0, 1 - p.timer / 0.36);
          g.strokeStyle = `rgba(45, 212, 191, ${alpha})`;
          g.lineWidth = 5;
          g.beginPath();
          g.arc(p.x, p.y, Math.max(6, p.w), 0, Math.PI * 2);
          g.stroke();
        }

        for (const { actor: d } of ctx.getActors('drone')) {
          g.fillStyle = '#F43F5E';
          g.beginPath();
          g.moveTo(d.x + d.w / 2, d.y);
          g.lineTo(d.x + d.w, d.y + d.h / 2);
          g.lineTo(d.x + d.w / 2, d.y + d.h);
          g.lineTo(d.x, d.y + d.h / 2);
          g.closePath();
          g.fill();
        }
        for (const { actor: b } of ctx.getActors('barrier')) {
          g.fillStyle = '#FB923C';
          g.fillRect(b.x, b.y, b.w, b.h);
        }
        for (const { actor: o } of ctx.getActors('orb')) {
          g.fillStyle = '#2DD4BF';
          g.beginPath();
          g.arc(o.x + 11, o.y + 11, 10, 0, Math.PI * 2);
          g.fill();
        }
        const r = ctx.getActors('runner')[0]?.actor;
        if (r) {
          g.fillStyle = ctx.meta.invulnTimer > 0 && Math.floor(ctx.meta.elapsed * 16) % 2 === 0 ? '#FFFFFF' : '#2DD4BF';
          g.fillRect(r.x, r.y, r.w, r.h);
          g.fillStyle = '#0F172A';
          g.fillRect(r.x + 16, r.y + 8, 8, 6);
        }
      },
    },
    seed,
    config,
  );
}
