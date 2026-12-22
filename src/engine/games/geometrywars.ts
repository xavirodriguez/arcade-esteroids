import { createArcadeController, type ArcadeGameContext } from '../arcadeShared';
import { angleToTarget } from '../catalogRules';

const W = 800;
const H = 540;

function spawnGeoEnemy(ctx: ArcadeGameContext): void {
  const rng = ctx.world.gameplayRandom;
  const edge = Math.floor(rng.nextFloat() * 4);
  const x = edge === 0 ? 24 : edge === 1 ? W - 24 : 40 + rng.nextFloat() * (W - 80);
  const y = edge === 2 ? 24 : edge === 3 ? H - 24 : 40 + rng.nextFloat() * (H - 80);
  const roll = rng.nextFloat();
  const kind = roll < 0.55 ? 'diamond' : roll < 0.85 ? 'square' : 'pinwheel';
  ctx.spawnActor('enemy', x, y, {
    w: 22,
    h: 22,
    color: kind === 'diamond' ? '#06B6D4' : kind === 'square' ? '#A855F7' : '#F43F5E',
    flag: kind === 'diamond' ? 0 : kind === 'square' ? 1 : 2,
    angle: 0,
  });
}

export function createGeometryWarsGame(seed = 3601, config?: Record<string, number>) {
  return createArcadeController(
    {
      gameId: 'geometrywars',
      defaultSeed: 3601,
      initialLives: 3,
      onInit(ctx) {
        ctx.spawnActor('player', W / 2, H / 2, { w: 20, h: 20, angle: -Math.PI / 2, color: '#F8FAFC' });
        for (let i = 0; i < 6; i++) spawnGeoEnemy(ctx);
      },
      onStep(ctx, dt) {
        const p = ctx.getActors('player')[0]?.actor;
        if (!p) return;
        const pSpd = ctx.config.playerSpeed ?? 280;
        const eSpd = ctx.config.enemySpeed ?? 118;
        const fireRate = ctx.config.fireRate ?? 8;
        const spawnRate = ctx.config.spawnRate ?? 1;

        if (ctx.state === 'playing') {
          let mx = 0;
          let my = 0;
          if (ctx.keys.has('ArrowLeft') || ctx.keys.has('KeyA')) mx -= 1;
          if (ctx.keys.has('ArrowRight') || ctx.keys.has('KeyD')) mx += 1;
          if (ctx.keys.has('ArrowUp') || ctx.keys.has('KeyW')) my -= 1;
          if (ctx.keys.has('ArrowDown') || ctx.keys.has('KeyS')) my += 1;
          const mLen = Math.hypot(mx, my) || 1;
          p.x = Math.max(20, Math.min(W - 20, p.x + (mx / mLen) * pSpd * dt * (mx || my ? 1 : 0)));
          p.y = Math.max(20, Math.min(H - 20, p.y + (my / mLen) * pSpd * dt * (mx || my ? 1 : 0)));

          // Twin-stick aim via IJKL or pointer
          let ax = 0;
          let ay = 0;
          if (ctx.keys.has('KeyJ')) ax -= 1;
          if (ctx.keys.has('KeyL')) ax += 1;
          if (ctx.keys.has('KeyI')) ay -= 1;
          if (ctx.keys.has('KeyK')) ay += 1;
          p.angle = ax || ay ? Math.atan2(ay, ax) : angleToTarget(p.x, p.y, ctx.pointerX, ctx.pointerY);

          if ((ax || ay || ctx.keys.has('Space')) && ctx.meta.fireCooldown <= 0) {
            ctx.spawnActor('bullet', p.x + Math.cos(p.angle) * 14, p.y + Math.sin(p.angle) * 14, {
              vx: Math.cos(p.angle) * 600,
              vy: Math.sin(p.angle) * 600,
              w: 5,
              h: 5,
              color: '#FACC15',
            });
            ctx.meta.fireCooldown = 1 / Math.max(1, fireRate);
            ctx.emitSfx('laser');
          }

          ctx.data.spawnTimer += dt * spawnRate * (1 + ctx.meta.elapsed * 0.015);
          if (ctx.data.spawnTimer >= 1.1 && ctx.getActors('enemy').length < 34) {
            ctx.data.spawnTimer = 0;
            spawnGeoEnemy(ctx);
          }
        }

        // Bullets + hits
        for (const { id: bid, actor: b } of ctx.getActors('bullet')) {
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          if (b.x < 0 || b.x > W || b.y < 0 || b.y > H) {
            ctx.removeActor(bid);
            continue;
          }
          for (const { id: eid, actor: e } of ctx.getActors('enemy')) {
            if (Math.hypot(b.x - e.x, b.y - e.y) < 16) {
              ctx.removeActor(eid);
              ctx.removeActor(bid);
              ctx.meta.combo = Math.min(8, ctx.meta.combo + 1);
              ctx.meta.score += 50 * Math.max(1, ctx.meta.combo);
              ctx.emitJuice(ctx.meta.combo >= 4 ? 'explosion_large' : 'explosion_small', e.x, e.y, {
                entityId: eid,
                colorOverride: e.color,
                label: ctx.meta.combo >= 4 ? `x${ctx.meta.combo}` : undefined,
                scale: 0.9,
              });
              ctx.emitSfx('hit');
              break;
            }
          }
        }

        // Sparks
        for (const { id: sid, actor: s } of ctx.getActors('spark')) {
          s.timer -= dt;
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.vx *= 0.94;
          s.vy *= 0.94;
          if (s.timer <= 0) ctx.removeActor(sid);
        }

        // Enemies chase player
        for (const { id: eid, actor: e } of ctx.getActors('enemy')) {
          e.angle += dt * (e.flag === 2 ? 6 : 2);
          const ang = angleToTarget(e.x, e.y, p.x, p.y);
          const speed = eSpd * (e.flag === 1 ? 0.85 : e.flag === 2 ? 1.2 : 1.0);
          e.x += Math.cos(ang) * speed * dt;
          e.y += Math.sin(ang) * speed * dt;
          if (ctx.state === 'playing' && ctx.meta.invulnTimer <= 0 && Math.hypot(e.x - p.x, e.y - p.y) < 20) {
            ctx.meta.lives -= 1;
            ctx.meta.combo = 0;
            ctx.meta.invulnTimer = 1.6;
            ctx.emitJuice('player_hit', p.x, p.y, { entityId: eid, colorOverride: '#F43F5E' });
            ctx.emitSfx('crash');
            if (ctx.meta.lives <= 0) ctx.finish('defeat');
          }
        }
        ctx.meta.wave = 1 + Math.floor(ctx.meta.score / 1200);
        ctx.setSecondary('Mult.', `x${Math.max(1, ctx.meta.combo)}`);
      },
      onSpawnExtra(ctx) {
        spawnGeoEnemy(ctx);
      },
      onRender(ctx, g) {
        g.fillStyle = '#050811';
        g.fillRect(0, 0, W, H);
        // Subtle neon grid
        g.strokeStyle = 'rgba(6, 182, 212, 0.11)';
        g.lineWidth = 1;
        for (let x = 0; x <= W; x += 40) {
          g.beginPath();
          g.moveTo(x, 0);
          g.lineTo(x, H);
          g.stroke();
        }
        for (let y = 0; y <= H; y += 40) {
          g.beginPath();
          g.moveTo(0, y);
          g.lineTo(W, y);
          g.stroke();
        }
        // Sparks
        for (const { actor: s } of ctx.getActors('spark')) {
          g.globalAlpha = Math.max(0, s.timer / 0.35);
          g.fillStyle = s.color;
          g.fillRect(s.x - 2, s.y - 2, 4, 4);
        }
        g.globalAlpha = 1;
        // Enemies
        for (const { actor: e } of ctx.getActors('enemy')) {
          g.save();
          g.translate(e.x, e.y);
          g.rotate(e.angle);
          g.strokeStyle = e.color;
          g.lineWidth = 2.5;
          g.beginPath();
          if (e.flag === 0) {
            g.moveTo(0, -13);
            g.lineTo(13, 0);
            g.lineTo(0, 13);
            g.lineTo(-13, 0);
            g.closePath();
          } else if (e.flag === 1) {
            g.rect(-10, -10, 20, 20);
          } else {
            g.moveTo(-12, -4);
            g.lineTo(12, 4);
            g.moveTo(-4, 12);
            g.lineTo(4, -12);
          }
          g.stroke();
          g.restore();
        }
        // Bullets
        g.fillStyle = '#FACC15';
        for (const { actor: b } of ctx.getActors('bullet')) {
          g.beginPath();
          g.arc(b.x, b.y, 3.5, 0, Math.PI * 2);
          g.fill();
        }
        // Player ship
        const p = ctx.getActors('player')[0]?.actor;
        if (p) {
          g.save();
          g.translate(p.x, p.y);
          g.rotate(p.angle);
          g.strokeStyle = '#FFFFFF';
          g.lineWidth = 2.5;
          g.beginPath();
          g.moveTo(14, 0);
          g.lineTo(-10, -10);
          g.lineTo(-4, 0);
          g.lineTo(-10, 10);
          g.closePath();
          g.stroke();
          g.restore();
        }
      },
    },
    seed,
    config,
  );
}
