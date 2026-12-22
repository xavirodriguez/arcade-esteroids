import { createArcadeController, type ArcadeGameContext } from '../arcadeShared';
import { bfsGridPath, type GridCell } from '../catalogRules';

const W = 800;
const H = 540;
const CELL = 50;
const COLS = 16;
const ROWS = 10;
const OFF_Y = 20;
const START: GridCell = { c: 0, r: 4 };
const GOAL: GridCell = { c: 15, r: 5 };
const TOWER_COST = 50;

function getBlockedSet(ctx: ArcadeGameContext): Set<string> {
  const s = new Set<string>();
  for (const { actor: t } of ctx.getActors('tower')) {
    s.add(`${Math.floor(t.x / CELL)},${Math.floor((t.y - OFF_Y) / CELL)}`);
  }
  return s;
}

function getPath(ctx: ArcadeGameContext): GridCell[] {
  return bfsGridPath(COLS, ROWS, START, GOAL, getBlockedSet(ctx)) ?? [START, GOAL];
}

function spawnCreep(ctx: ArcadeGameContext): void {
  const hp = 32 + ctx.meta.wave * 18;
  ctx.spawnActor('creep', START.c * CELL + CELL / 2, OFF_Y + START.r * CELL + CELL / 2, {
    hp,
    maxHp: hp,
    flag: 1, // path index
    color: '#F43F5E',
  });
}

export function createTowerDefenseGame(seed = 4001, config?: Record<string, number>) {
  return createArcadeController(
    {
      gameId: 'towerdefense',
      defaultSeed: 4001,
      initialLives: 10,
      onInit(ctx) {
        ctx.data.gold = Math.round(ctx.config.startGold ?? 160);
        // Place two starter turrets so player immediately sees live pathfinding & firing!
        ctx.spawnActor('tower', 5 * CELL + 25, OFF_Y + 3 * CELL + 25, { timer: 0, color: '#14B8A6' });
        ctx.spawnActor('tower', 10 * CELL + 25, OFF_Y + 6 * CELL + 25, { timer: 0, color: '#14B8A6' });
        spawnCreep(ctx);
      },
      onPointerDown(ctx, wx, wy) {
        const c = Math.floor(wx / CELL);
        const r = Math.floor((wy - OFF_Y) / CELL);
        if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return;
        if ((c === START.c && r === START.r) || (c === GOAL.c && r === GOAL.r)) return;

        // Toggle existing tower to sell
        for (const { id, actor: t } of ctx.getActors('tower')) {
          if (Math.floor(t.x / CELL) === c && Math.floor((t.y - OFF_Y) / CELL) === r) {
            ctx.removeActor(id);
            ctx.data.gold += 35;
            ctx.emitSfx('hop');
            return;
          }
        }
        if (ctx.data.gold < TOWER_COST) return;
        const blocked = getBlockedSet(ctx);
        blocked.add(`${c},${r}`);
        // Never allow blocking the last valid path!
        if (!bfsGridPath(COLS, ROWS, START, GOAL, blocked)) return;
        ctx.spawnActor('tower', c * CELL + CELL / 2, OFF_Y + r * CELL + CELL / 2, { timer: 0, color: '#14B8A6' });
        ctx.data.gold -= TOWER_COST;
        ctx.emitSfx('score');
      },
      onStep(ctx, dt) {
        const path = getPath(ctx);
        const creepSpd = ctx.config.creepSpeed ?? 74;
        const range = ctx.config.towerRange ?? 135;
        const dmg = ctx.config.towerDamage ?? 18;

        if (ctx.state === 'playing') {
          ctx.data.spawnTimer += dt;
          if (ctx.data.spawnTimer >= Math.max(0.65, 1.5 - ctx.meta.wave * 0.08)) {
            ctx.data.spawnTimer = 0;
            spawnCreep(ctx);
          }
        }

        // Move creeps along BFS shortest path
        for (const { id, actor: cr } of ctx.getActors('creep')) {
          const targetCell = path[Math.min(path.length - 1, cr.flag)] ?? GOAL;
          const tx = targetCell.c * CELL + CELL / 2;
          const ty = OFF_Y + targetCell.r * CELL + CELL / 2;
          const dx = tx - cr.x;
          const dy = ty - cr.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 6) {
            if (cr.flag >= path.length - 1) {
              ctx.removeActor(id);
              if (ctx.state === 'playing') {
                ctx.meta.lives -= 1;
                ctx.emitSfx('crash');
                if (ctx.meta.lives <= 0) ctx.finish('defeat');
              }
              continue;
            }
            cr.flag += 1;
          } else {
            cr.x += (dx / dist) * creepSpd * dt;
            cr.y += (dy / dist) * creepSpd * dt;
          }
        }

        // Turrets shoot closest creep in range
        const creeps = ctx.getActors('creep');
        const deadCreeps = new Set<number>();
        for (const { actor: t } of ctx.getActors('tower')) {
          if (t.timer > 0) t.timer -= dt;
          if (t.timer <= 0 && creeps.length > 0) {
            let best: (typeof creeps)[0] | null = null;
            let bestD = range;
            for (const c of creeps) {
              if (deadCreeps.has(c.id)) continue;
              const d = Math.hypot(c.actor.x - t.x, c.actor.y - t.y);
              if (d <= bestD) {
                bestD = d;
                best = c;
              }
            }
            if (best) {
              t.timer = 0.52;
              best.actor.hp -= dmg;
              ctx.spawnActor('beam', t.x, t.y, { vx: best.actor.x, vy: best.actor.y, timer: 0.14 });
              if (best.actor.hp <= 0) {
                deadCreeps.add(best.id);
                ctx.removeActor(best.id);
                ctx.meta.score += 100;
                ctx.data.gold += 22;
                ctx.meta.wave = 1 + Math.floor(ctx.meta.score / 600);
                ctx.emitSfx('hit');
              }
            }
          }
        }

        for (const { id, actor: b } of ctx.getActors('beam')) {
          b.timer -= dt;
          if (b.timer <= 0) ctx.removeActor(id);
        }

        ctx.setSecondary('Oro', `${ctx.data.gold}g`);
      },
      onSpawnExtra(ctx) {
        spawnCreep(ctx);
        spawnCreep(ctx);
      },
      onRender(ctx, g) {
        g.fillStyle = '#0C1418';
        g.fillRect(0, 0, W, H);
        // Grid lines
        g.strokeStyle = 'rgba(20, 184, 166, 0.14)';
        g.lineWidth = 1;
        for (let c = 0; c <= COLS; c++) {
          g.beginPath(); g.moveTo(c * CELL, OFF_Y); g.lineTo(c * CELL, OFF_Y + ROWS * CELL); g.stroke();
        }
        for (let r = 0; r <= ROWS; r++) {
          g.beginPath(); g.moveTo(0, OFF_Y + r * CELL); g.lineTo(W, OFF_Y + r * CELL); g.stroke();
        }
        // Highlight BFS path
        const path = getPath(ctx);
        g.strokeStyle = 'rgba(244, 63, 94, 0.25)';
        g.lineWidth = 22;
        g.lineCap = 'round';
        g.lineJoin = 'round';
        g.beginPath();
        path.forEach((cell, i) => {
          const px = cell.c * CELL + CELL / 2;
          const py = OFF_Y + cell.r * CELL + CELL / 2;
          if (i === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        });
        g.stroke();

        // Start & Goal markers
        g.fillStyle = '#F59E0B';
        g.fillRect(START.c * CELL + 6, OFF_Y + START.r * CELL + 6, CELL - 12, CELL - 12);
        g.fillStyle = '#22C55E';
        g.fillRect(GOAL.c * CELL + 6, OFF_Y + GOAL.r * CELL + 6, CELL - 12, CELL - 12);

        // Towers & range rings
        const range = ctx.config.towerRange ?? 135;
        for (const { actor: t } of ctx.getActors('tower')) {
          g.strokeStyle = 'rgba(20, 184, 166, 0.14)';
          g.lineWidth = 1;
          g.beginPath(); g.arc(t.x, t.y, range, 0, Math.PI * 2); g.stroke();
          g.fillStyle = '#14B8A6';
          g.fillRect(t.x - 16, t.y - 16, 32, 32);
          g.fillStyle = '#0F172A';
          g.beginPath(); g.arc(t.x, t.y, 7, 0, Math.PI * 2); g.fill();
        }
        // Beams
        g.strokeStyle = '#5EEAD4';
        g.lineWidth = 3;
        for (const { actor: b } of ctx.getActors('beam')) {
          g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(b.vx, b.vy); g.stroke();
        }
        // Creeps with HP bars
        for (const { actor: cr } of ctx.getActors('creep')) {
          g.fillStyle = '#F43F5E';
          g.beginPath(); g.arc(cr.x, cr.y, 12, 0, Math.PI * 2); g.fill();
          const ratio = Math.max(0, cr.hp / Math.max(1, cr.maxHp));
          g.fillStyle = '#1E293B';
          g.fillRect(cr.x - 14, cr.y - 20, 28, 4);
          g.fillStyle = '#22C55E';
          g.fillRect(cr.x - 14, cr.y - 20, 28 * ratio, 4);
        }
      },
    },
    seed,
    config,
  );
}
