import { createArcadeController, type ArcadeGameContext } from '../arcadeShared';
import { computeGrazeGain } from '../catalogRules';

const W = 800;
const H = 540;

function spawnBoss(ctx: ArcadeGameContext): void {
  const hp = 260 + ctx.meta.wave * 120;
  ctx.spawnActor('boss', W / 2, 92, { hp, maxHp: hp, w: 88, h: 48, vx: 110, timer: 0, color: '#E11D48' });
  ctx.data.bossActive = true;
}

export function createShmupGame(seed = 4101, config?: Record<string, number>) {
  return createArcadeController(
    {
      gameId: 'shmup',
      defaultSeed: 4101,
      initialLives: 3,
      onInit(ctx) {
        ctx.spawnActor('player', W / 2, H - 62, { w: 24, h: 24, color: '#38BDF8' });
        spawnBoss(ctx);
      },
      onStep(ctx, dt) {
        const p = ctx.getActors('player')[0]?.actor;
        if (!p) return;
        const focus = ctx.keys.has('ShiftLeft') || ctx.keys.has('ShiftRight');
        const spd = (ctx.config.playerSpeed ?? 290) * (focus ? 0.48 : 1);
        const density = ctx.config.bulletDensity ?? 1;
        const grazeR = ctx.config.grazeRadius ?? 30;

        if (ctx.state === 'playing') {
          let mx = 0;
          let my = 0;
          if (ctx.keys.has('ArrowLeft') || ctx.keys.has('KeyA')) mx -= 1;
          if (ctx.keys.has('ArrowRight') || ctx.keys.has('KeyD')) mx += 1;
          if (ctx.keys.has('ArrowUp') || ctx.keys.has('KeyW')) my -= 1;
          if (ctx.keys.has('ArrowDown') || ctx.keys.has('KeyS')) my += 1;
          p.x = Math.max(20, Math.min(W - 20, p.x + mx * spd * dt));
          p.y = Math.max(40, Math.min(H - 24, p.y + my * spd * dt));

          if (ctx.keys.has('Space') && ctx.meta.fireCooldown <= 0) {
            ctx.spawnActor('pbullet', p.x - 8, p.y - 16, { vy: -640, color: '#38BDF8' });
            ctx.spawnActor('pbullet', p.x + 8, p.y - 16, { vy: -640, color: '#38BDF8' });
            ctx.meta.fireCooldown = 0.08;
            ctx.emitSfx('laser');
          }
        }

        // Boss radial bullet-hell curtains
        let boss: ReturnType<typeof ctx.getActors>[0] | undefined = ctx.getActors('boss')[0];
        if (boss) {
          boss.actor.x += boss.actor.vx * dt;
          if (boss.actor.x < 120 || boss.actor.x > W - 120) boss.actor.vx *= -1;
          boss.actor.timer += dt;
          if (boss.actor.timer >= Math.max(0.28, 0.72 / density)) {
            boss.actor.timer = 0;
            boss.actor.phase += 0.35;
            const spokes = Math.round(10 * density);
            for (let i = 0; i < spokes; i++) {
              const a = boss.actor.phase + (i / spokes) * Math.PI * 2;
              const bspd = 135 + (ctx.config.enemySpeed ?? 105) * 0.45;
              ctx.spawnActor('ebullet', boss.actor.x, boss.actor.y + 12, {
                vx: Math.cos(a) * bspd,
                vy: Math.sin(a) * bspd,
                flag: 0, // grazed flag
                color: i % 2 === 0 ? '#FB7185' : '#FDE047',
              });
            }
          }
        } else if (ctx.state === 'playing') {
          ctx.meta.wave += 1;
          ctx.meta.score += 1000;
          spawnBoss(ctx);
        }

        // Player bullets hit boss
        for (const { id: bid, actor: b } of ctx.getActors('pbullet')) {
          b.y += b.vy * dt;
          if (b.y < -16) { ctx.removeActor(bid); continue; }
          if (boss && Math.abs(b.x - boss.actor.x) < 46 && Math.abs(b.y - boss.actor.y) < 28) {
            ctx.removeActor(bid);
            boss.actor.hp -= 12 + ctx.data.graze * 0.15;
            ctx.meta.score += 20;
            if (boss.actor.hp <= 0) {
              const bx = boss.actor.x;
              const by = boss.actor.y;
              const bId = boss.id;
              ctx.removeActor(bId);
              boss = undefined;
              ctx.emitJuice('boss_defeat', bx, by, { entityId: bId, label: 'JEFE DESTRUIDO', scale: 1.2 });
              ctx.emitSfx('victory');
            } else {
              ctx.emitJuice('boss_hit', b.x, b.y, { entityId: boss.id });
            }
            continue;
          }
        }

        // Enemy bullets + Graze economy!
        for (const { id: bid, actor: eb } of ctx.getActors('ebullet')) {
          eb.x += eb.vx * dt;
          eb.y += eb.vy * dt;
          if (eb.x < -20 || eb.x > W + 20 || eb.y < -20 || eb.y > H + 20) {
            ctx.removeActor(bid);
            continue;
          }
          if (ctx.state === 'playing') {
            if (Math.hypot(eb.x - p.x, eb.y - p.y) < 6 && ctx.meta.invulnTimer <= 0) {
              ctx.removeActor(bid);
              ctx.meta.lives -= 1;
              ctx.meta.invulnTimer = 1.6;
              ctx.emitJuice('player_hit', p.x, p.y, { entityId: bid });
              ctx.emitSfx('crash');
              if (ctx.meta.lives <= 0) ctx.finish('defeat');
              continue;
            }
            if (!eb.flag && computeGrazeGain(p.x, p.y, eb.x, eb.y, 6, grazeR)) {
              eb.flag = 1;
              ctx.data.graze += 1;
              ctx.meta.score += 45;
              ctx.emitJuice('combo_up', eb.x, eb.y, { entityId: bid, colorOverride: '#38BDF8', label: 'GRAZE', scale: 0.78 });
              ctx.emitSfx('hop');
            }
          }
        }
        ctx.setSecondary('Graze', `${ctx.data.graze}`);
      },
      onSpawnExtra(ctx) {
        if (ctx.getActors('boss').length === 0) spawnBoss(ctx);
        else {
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2;
            ctx.spawnActor('ebullet', W / 2, 110, { vx: Math.cos(a) * 160, vy: Math.sin(a) * 160, color: '#FDE047' });
          }
        }
      },
      onRender(ctx, g) {
        g.fillStyle = '#090612';
        g.fillRect(0, 0, W, H);
        // Starfield
        g.fillStyle = 'rgba(255,255,255,0.4)';
        for (let i = 0; i < 40; i++) {
          g.fillRect((i * 89) % W, (i * 53 + ctx.meta.elapsed * 90) % H, 2, 2);
        }
        // Player bullets
        g.fillStyle = '#7DD3FC';
        for (const { actor: b } of ctx.getActors('pbullet')) g.fillRect(b.x - 2, b.y - 8, 4, 14);
        // Boss
        const boss = ctx.getActors('boss')[0]?.actor;
        if (boss) {
          g.fillStyle = '#E11D48';
          g.beginPath();
          g.moveTo(boss.x, boss.y + 28);
          g.lineTo(boss.x + 48, boss.y - 12);
          g.lineTo(boss.x + 24, boss.y - 24);
          g.lineTo(boss.x - 24, boss.y - 24);
          g.lineTo(boss.x - 48, boss.y - 12);
          g.closePath();
          g.fill();
          // HP bar
          g.fillStyle = '#1E293B';
          g.fillRect(140, 18, W - 280, 8);
          g.fillStyle = '#F43F5E';
          g.fillRect(140, 18, (W - 280) * Math.max(0, boss.hp / Math.max(1, boss.maxHp)), 8);
        }
        // Enemy bullet curtain
        for (const { actor: eb } of ctx.getActors('ebullet')) {
          g.fillStyle = eb.color;
          g.beginPath(); g.arc(eb.x, eb.y, 5, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#FFFFFF';
          g.beginPath(); g.arc(eb.x, eb.y, 2, 0, Math.PI * 2); g.fill();
        }
        // Player + tiny hitbox core & graze ring
        const p = ctx.getActors('player')[0]?.actor;
        if (p) {
          const grazeR = ctx.config.grazeRadius ?? 30;
          g.strokeStyle = 'rgba(56, 189, 248, 0.25)';
          g.lineWidth = 1;
          g.beginPath(); g.arc(p.x, p.y, grazeR, 0, Math.PI * 2); g.stroke();
          g.fillStyle = '#38BDF8';
          g.beginPath();
          g.moveTo(p.x, p.y - 14); g.lineTo(p.x + 12, p.y + 12); g.lineTo(p.x - 12, p.y + 12); g.closePath();
          g.fill();
          g.fillStyle = '#FFFFFF';
          g.beginPath(); g.arc(p.x, p.y, 4, 0, Math.PI * 2); g.fill();
        }
      },
    },
    seed,
    config,
  );
}
