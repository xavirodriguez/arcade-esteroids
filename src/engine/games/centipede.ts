import { createArcadeController, type ArcadeGameContext } from '../arcadeShared';
import { computeCentipedeStepX } from '../catalogRules';

const W = 800;
const H = 540;
const ROW_H = 24;

function spawnCentipedeChain(ctx: ArcadeGameContext, len: number, startY = 40): void {
  for (let i = 0; i < len; i++) {
    ctx.spawnActor('segment', 180 + i * 24, startY, {
      vx: 1,
      w: 22,
      h: 22,
      flag: i === len - 1 ? 1 : 0, // head indicator
      color: i === len - 1 ? '#FACC15' : '#84CC16',
    });
  }
}

export function createCentipedeGame(seed = 3301, config?: Record<string, number>) {
  return createArcadeController(
    {
      gameId: 'centipede',
      defaultSeed: 3301,
      initialLives: 3,
      onInit(ctx) {
        ctx.spawnActor('player', W / 2, H - 46, { w: 26, h: 20, color: '#38BDF8' });
        const mCount = Math.round(ctx.config.mushroomCount ?? 28);
        for (let i = 0; i < mCount; i++) {
          const x = 60 + Math.floor(ctx.world.gameplayRandom.nextFloat() * 28) * 24;
          const y = 76 + Math.floor(ctx.world.gameplayRandom.nextFloat() * 14) * ROW_H;
          ctx.spawnActor('mushroom', x, y, { w: 20, h: 20, hp: 3, maxHp: 3, color: '#EC4899' });
        }
        spawnCentipedeChain(ctx, Math.round(ctx.config.segmentCount ?? 12));
      },
      onStep(ctx, dt) {
        const player = ctx.getActors('player')[0]?.actor;
        if (!player) return;
        const speed = ctx.config.centipedeSpeed ?? 135;
        const pSpd = ctx.config.playerSpeed ?? 290;

        if (ctx.state === 'playing') {
          if (ctx.keys.has('ArrowLeft') || ctx.keys.has('KeyA')) player.x -= pSpd * dt;
          if (ctx.keys.has('ArrowRight') || ctx.keys.has('KeyD')) player.x += pSpd * dt;
          if (ctx.keys.has('ArrowUp') || ctx.keys.has('KeyW')) player.y -= pSpd * dt;
          if (ctx.keys.has('ArrowDown') || ctx.keys.has('KeyS')) player.y += pSpd * dt;
          player.x = Math.max(24, Math.min(W - 24, player.x));
          player.y = Math.max(H - 135, Math.min(H - 28, player.y));

          if ((ctx.keys.has('Space') || ctx.justPressed.has('Space')) && ctx.meta.fireCooldown <= 0) {
            ctx.spawnActor('bullet', player.x, player.y - 16, { vy: -600, w: 4, h: 12, color: '#FDE047' });
            ctx.meta.fireCooldown = 0.14;
            ctx.emitSfx('laser');
          }
        }

        const bullets = ctx.getActors('bullet');
        const mushrooms = ctx.getActors('mushroom');
        const segments = ctx.getActors('segment');
        const deadSegments = new Set<number>();
        const deadMushrooms = new Set<number>();

        // Move bullets & hit segments/mushrooms
        for (const { id: bid, actor: b } of bullets) {
          b.y += b.vy * dt;
          if (b.y < -20) {
            ctx.removeActor(bid);
            continue;
          }
          let hit = false;
          for (const { id: sid, actor: s } of segments) {
            if (deadSegments.has(sid)) continue;
            if (Math.hypot(b.x - s.x, b.y - s.y) < 16) {
              // Killed segment turns into a mushroom!
              ctx.spawnActor('mushroom', Math.round(s.x / 24) * 24, Math.round(s.y / ROW_H) * ROW_H, {
                w: 20,
                h: 20,
                hp: 3,
                maxHp: 3,
                color: '#EC4899',
              });
              deadSegments.add(sid);
              ctx.removeActor(sid);
              ctx.removeActor(bid);
              ctx.meta.score += 100;
              ctx.emitSfx('hit');
              hit = true;
              break;
            }
          }
          if (hit) continue;
          for (const { id: mid, actor: m } of mushrooms) {
            if (deadMushrooms.has(mid)) continue;
            if (Math.hypot(b.x - m.x, b.y - m.y) < 14) {
              m.hp -= 1;
              ctx.removeActor(bid);
              if (m.hp <= 0) {
                deadMushrooms.add(mid);
                ctx.removeActor(mid);
                ctx.meta.score += 20;
              }
              break;
            }
          }
        }

        // Move centipede segments
        for (const { actor: s } of ctx.getActors('segment')) {
          const dir: 1 | -1 = s.vx >= 0 ? 1 : -1;
          const step = computeCentipedeStepX(s.x, dir, speed * (1 + (ctx.meta.wave - 1) * 0.12), dt, 24, W - 24);
          s.x = step.x;
          s.vx = step.dir;
          let hitShroom = false;
          for (const { actor: m } of ctx.getActors('mushroom')) {
            if (Math.abs(s.y - m.y) < 14 && Math.abs(s.x - m.x) < 16) {
              hitShroom = true;
              break;
            }
          }
          if (step.turned || hitShroom) {
            s.vx = hitShroom ? -dir : step.dir;
            s.x += s.vx * 14;
            s.y += ROW_H;
            if (s.y > H - 28) s.y = H - 110;
          }
          if (ctx.state === 'playing' && ctx.meta.invulnTimer <= 0 && Math.hypot(s.x - player.x, s.y - player.y) < 20) {
            ctx.meta.lives -= 1;
            ctx.meta.invulnTimer = 1.4;
            ctx.meta.shake = 0.4;
            ctx.emitSfx('crash');
            if (ctx.meta.lives <= 0) ctx.finish('defeat');
          }
        }

        if (ctx.state === 'playing' && ctx.getActors('segment').length === 0) {
          ctx.meta.wave += 1;
          ctx.meta.score += 400;
          spawnCentipedeChain(ctx, Math.min(20, Math.round(ctx.config.segmentCount ?? 12) + ctx.meta.wave));
        }
      },
      onSpawnExtra(ctx) {
        spawnCentipedeChain(ctx, 6, 48);
      },
      onRender(ctx, g) {
        g.fillStyle = '#0B1018';
        g.fillRect(0, 0, W, H);
        // Subtle player zone boundary
        g.strokeStyle = 'rgba(132,204,22,0.16)';
        g.setLineDash([6, 8]);
        g.beginPath();
        g.moveTo(0, H - 140);
        g.lineTo(W, H - 140);
        g.stroke();
        g.setLineDash([]);

        // Mushrooms
        for (const { actor: m } of ctx.getActors('mushroom')) {
          const alpha = m.hp / Math.max(1, m.maxHp);
          g.globalAlpha = 0.35 + alpha * 0.65;
          g.fillStyle = '#EC4899';
          g.beginPath();
          g.arc(m.x, m.y - 2, 10, Math.PI, Math.PI * 2);
          g.fill();
          g.fillStyle = '#FBCFE8';
          g.fillRect(m.x - 4, m.y - 2, 8, 9);
          g.globalAlpha = 1;
        }
        // Segments
        for (const { actor: s } of ctx.getActors('segment')) {
          g.fillStyle = s.flag ? '#FACC15' : '#84CC16';
          g.beginPath();
          g.arc(s.x, s.y, 11, 0, Math.PI * 2);
          g.fill();
          g.strokeStyle = '#1A2E05';
          g.lineWidth = 2;
          g.stroke();
          if (s.flag) {
            g.fillStyle = '#DC2626';
            g.beginPath();
            g.arc(s.x + s.vx * 4, s.y - 3, 2.5, 0, Math.PI * 2);
            g.arc(s.x + s.vx * 4, s.y + 3, 2.5, 0, Math.PI * 2);
            g.fill();
          }
        }
        // Bullets
        g.fillStyle = '#FDE047';
        for (const { actor: b } of ctx.getActors('bullet')) {
          g.fillRect(b.x - 2, b.y - 6, 4, 12);
        }
        // Player blaster
        const player = ctx.getActors('player')[0]?.actor;
        if (player) {
          g.fillStyle = ctx.meta.invulnTimer > 0 && Math.floor(ctx.meta.elapsed * 16) % 2 === 0 ? '#FFFFFF' : '#38BDF8';
          g.beginPath();
          g.moveTo(player.x, player.y - 14);
          g.lineTo(player.x + 13, player.y + 10);
          g.lineTo(player.x - 13, player.y + 10);
          g.closePath();
          g.fill();
        }
      },
    },
    seed,
    config,
  );
}
