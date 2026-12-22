import { createArcadeController, type ArcadeGameContext } from '../arcadeShared';

const W = 800;
const H = 540;

function spawnFleet(ctx: ArcadeGameContext): void {
  const colors = ['#FACC15', '#EF4444', '#A855F7', '#38BDF8'];
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 8; col++) {
      const hx = 148 + col * 68;
      const hy = 72 + row * 44;
      ctx.spawnActor('alien', hx, hy, {
        w: 28,
        h: 22,
        vx: hx, // home X
        vy: hy, // home Y
        flag: 0, // 0 = formation, 1 = diving
        color: colors[row],
        timer: row,
      });
    }
  }
}

export function createGalaxianGame(seed = 3501, config?: Record<string, number>) {
  return createArcadeController(
    {
      gameId: 'galaxian',
      defaultSeed: 3501,
      initialLives: 3,
      onInit(ctx) {
        ctx.spawnActor('player', W / 2, H - 44, { w: 30, h: 24, color: '#38BDF8' });
        spawnFleet(ctx);
      },
      onStep(ctx, dt) {
        const player = ctx.getActors('player')[0]?.actor;
        if (!player) return;
        const pSpd = ctx.config.playerSpeed ?? 340;
        const bSpd = ctx.config.bulletSpeed ?? 540;
        const fleetSpd = (ctx.config.fleetSpeed ?? 72) * (1 + (ctx.meta.wave - 1) * 0.14);
        const diveRate = (ctx.config.diveRate ?? 1) * (1 + (ctx.meta.wave - 1) * 0.18);

        ctx.data.scrollX += ctx.meta.enemyDir * fleetSpd * dt;
        if (Math.abs(ctx.data.scrollX) > 70) ctx.meta.enemyDir *= -1;

        if (ctx.state === 'playing') {
          if (ctx.keys.has('ArrowLeft') || ctx.keys.has('KeyA')) player.x -= pSpd * dt;
          if (ctx.keys.has('ArrowRight') || ctx.keys.has('KeyD')) player.x += pSpd * dt;
          player.x = Math.max(24, Math.min(W - 24, player.x));

          if ((ctx.keys.has('Space') || ctx.justPressed.has('Space')) && ctx.meta.fireCooldown <= 0) {
            ctx.spawnActor('bullet', player.x, player.y - 16, { vy: -bSpd, w: 4, h: 14, color: '#FDE047' });
            ctx.meta.fireCooldown = 0.2;
            ctx.emitSfx('laser');
          }

          // Launch dive-bombers periodically
          ctx.data.spawnTimer += dt * diveRate;
          if (ctx.data.spawnTimer >= 1.5) {
            ctx.data.spawnTimer = 0;
            const pool = ctx.getActors('alien').filter((a) => a.actor.flag === 0);
            if (pool.length > 0) {
              const pick = pool[Math.floor(ctx.world.gameplayRandom.nextFloat() * pool.length)];
              pick.actor.flag = 1;
              pick.actor.phase = 0;
            }
          }
        }

        // Move bullets
        for (const { id: bid, actor: b } of ctx.getActors('bullet')) {
          b.y += b.vy * dt;
          if (b.y < -20 || b.y > H + 20) {
            ctx.removeActor(bid);
            continue;
          }
          if (b.vy < 0) {
            for (const { id: aid, actor: a } of ctx.getActors('alien')) {
              if (Math.hypot(b.x - a.x, b.y - a.y) < 18) {
                ctx.meta.score += a.flag === 1 ? 150 : 60;
                ctx.removeActor(aid);
                ctx.removeActor(bid);
                ctx.emitSfx('hit');
                break;
              }
            }
          } else if (ctx.state === 'playing' && ctx.meta.invulnTimer <= 0 && Math.hypot(b.x - player.x, b.y - player.y) < 16) {
            ctx.removeActor(bid);
            ctx.meta.lives -= 1;
            ctx.meta.invulnTimer = 1.4;
            ctx.meta.shake = 0.4;
            ctx.emitSfx('crash');
            if (ctx.meta.lives <= 0) ctx.finish('defeat');
          }
        }

        // Move aliens (formation sway or swooping dive-bomb curve)
        for (const { actor: a } of ctx.getActors('alien')) {
          if (a.flag === 0) {
            a.x = a.vx + ctx.data.scrollX;
            a.y = a.vy + Math.sin(ctx.meta.elapsed * 2 + a.timer) * 4;
          } else {
            a.phase += dt;
            a.y += (185 + ctx.meta.wave * 15) * dt;
            a.x += Math.sin(a.phase * 5.2) * 145 * dt;
            if (a.phase > 0.7 && a.phase < 0.74) {
              ctx.spawnActor('bullet', a.x, a.y + 12, { vy: 280, w: 6, h: 10, color: '#F43F5E' });
            }
            if (ctx.state === 'playing' && ctx.meta.invulnTimer <= 0 && Math.hypot(a.x - player.x, a.y - player.y) < 22) {
              ctx.meta.lives -= 1;
              ctx.meta.invulnTimer = 1.4;
              ctx.emitSfx('crash');
              a.flag = 0;
              if (ctx.meta.lives <= 0) ctx.finish('defeat');
            }
            if (a.y > H + 30) {
              a.y = -20;
              a.flag = 0;
              a.x = a.vx + ctx.data.scrollX;
            }
          }
        }

        if (ctx.state === 'playing' && ctx.getActors('alien').length === 0) {
          ctx.meta.wave += 1;
          ctx.meta.score += 500;
          spawnFleet(ctx);
        }
      },
      onSpawnExtra(ctx) {
        ctx.spawnActor('alien', 140 + ctx.world.gameplayRandom.nextFloat() * 520, 60, {
          w: 28,
          h: 22,
          vx: W / 2,
          vy: 80,
          flag: 1,
          color: '#FACC15',
        });
      },
      onRender(ctx, g) {
        g.fillStyle = '#070913';
        g.fillRect(0, 0, W, H);
        // Starfield
        g.fillStyle = 'rgba(255,255,255,0.45)';
        for (let i = 0; i < 42; i++) {
          const sx = (i * 97) % W;
          const sy = (i * 61 + ctx.meta.elapsed * (25 + (i % 3) * 18)) % H;
          g.fillRect(sx, sy, 2, 2);
        }
        // Aliens
        for (const { actor: a } of ctx.getActors('alien')) {
          g.fillStyle = a.color;
          g.beginPath();
          g.moveTo(a.x, a.y + 12);
          g.lineTo(a.x + 15, a.y - 8);
          g.lineTo(a.x + 5, a.y - 12);
          g.lineTo(a.x - 5, a.y - 12);
          g.lineTo(a.x - 15, a.y - 8);
          g.closePath();
          g.fill();
        }
        // Bullets
        for (const { actor: b } of ctx.getActors('bullet')) {
          g.fillStyle = b.color;
          g.fillRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h);
        }
        // Player
        const p = ctx.getActors('player')[0]?.actor;
        if (p) {
          g.fillStyle = ctx.meta.invulnTimer > 0 && Math.floor(ctx.meta.elapsed * 16) % 2 === 0 ? '#FFFFFF' : '#38BDF8';
          g.beginPath();
          g.moveTo(p.x, p.y - 16);
          g.lineTo(p.x + 15, p.y + 12);
          g.lineTo(p.x, p.y + 5);
          g.lineTo(p.x - 15, p.y + 12);
          g.closePath();
          g.fill();
        }
      },
    },
    seed,
    config,
  );
}
