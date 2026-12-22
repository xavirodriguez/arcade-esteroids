import { useEffect, useRef } from 'react';
import {
  Play,
  RotateCcw,
  StepForward,
  Camera,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Flame,
} from 'lucide-react';
import {
  GAME_TEMPLATES,
  type GameId,
  type HudSnapshot,
  type StudioGameController,
} from '../engine/types';
import { formatScore } from '../engine/rules';

interface GameViewportProps {
  gameId: GameId;
  controller: StudioGameController | null;
  hud: HudSnapshot;
  seed: number;
  fullscreen: boolean;
  onStart: () => void;
  onResume: () => void;
  onRestart: () => void;
  onStepOnce: () => void;
  onQuickSnapshot: () => void;
}

export function GameViewport({
  gameId,
  controller,
  hud,
  seed,
  fullscreen,
  onStart,
  onResume,
  onRestart,
  onStepOnce,
  onQuickSnapshot,
}: GameViewportProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<StudioGameController | null>(controller);
  controllerRef.current = controller;

  const meta = GAME_TEMPLATES[gameId];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const render = () => {
      const ctrl = controllerRef.current;
      if (ctrl) {
        if (canvas.width !== ctrl.worldWidth || canvas.height !== ctrl.worldHeight) {
          canvas.width = ctrl.worldWidth;
          canvas.height = ctrl.worldHeight;
        }
        ctrl.renderFrame(ctx);
      }
      rafId = window.requestAnimationFrame(render);
    };
    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [gameId]);

  const toWorldCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctrl = controllerRef.current;
    if (!canvas || !ctrl) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      wx: ((e.clientX - rect.left) / rect.width) * ctrl.worldWidth,
      wy: ((e.clientY - rect.top) / rect.height) * ctrl.worldHeight,
      ctrl,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = toWorldCoords(e);
    if (!pt) return;
    pt.ctrl.handlePointerMove(pt.wx, pt.wy);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = toWorldCoords(e);
    if (!pt) return;
    pt.ctrl.handlePointerMove(pt.wx, pt.wy);
    pt.ctrl.handlePointerDown?.(pt.wx, pt.wy);
  };

  const holdKey = (code: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      controllerRef.current?.handleKeyDown(code);
    },
    onPointerUp: () => controllerRef.current?.handleKeyUp(code),
    onPointerLeave: () => controllerRef.current?.handleKeyUp(code),
    onPointerCancel: () => controllerRef.current?.handleKeyUp(code),
  });

  return (
    <div className={`flex flex-col min-w-0 ${fullscreen ? 'flex-1 h-full p-4 lg:p-6' : 'flex-1 p-4 lg:p-5'}`}>
      {/* Quiet top readout strip */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs text-[#9AA4B2]">
        <div className="flex flex-wrap items-center gap-x-2.5 sm:gap-x-4 gap-y-1">
          <span className="whitespace-nowrap">
            Puntos <strong className="ml-1 font-mono text-sm font-semibold text-[#F0F3F7] tabular-nums">{formatScore(hud.score)}</strong>
          </span>
          <span aria-hidden="true" className="hidden sm:inline text-[#364152]">·</span>
          <span className="whitespace-nowrap">
            Récord <strong className="ml-1 font-mono text-sm font-semibold text-[#F0F3F7] tabular-nums">{formatScore(hud.bestScore)}</strong>
          </span>
          <span aria-hidden="true" className="hidden sm:inline text-[#364152]">·</span>
          <span className="whitespace-nowrap">
            {gameId === 'pong' ? 'Meta' : gameId === 'shogun' ? 'Fugitivo' : 'Vidas'}{' '}
            <strong className="ml-1 font-mono text-sm font-semibold text-[#F0F3F7] tabular-nums">
              {gameId === 'pong'
                ? `${hud.score}–${hud.secondaryValue ?? 0}`
                : gameId === 'shogun'
                  ? (hud.secondaryValue ?? '—')
                  : `${hud.lives}/${hud.maxLives}`}
            </strong>
          </span>
          {gameId !== 'pong' && gameId !== 'shogun' && hud.secondaryLabel && hud.secondaryValue !== undefined && hud.secondaryValue !== '' && (
            <>
              <span aria-hidden="true" className="hidden sm:inline text-[#364152]">·</span>
              <span className="whitespace-nowrap">
                {hud.secondaryLabel}{' '}
                <strong className="ml-1 font-mono text-sm font-semibold text-[#F59E0B] tabular-nums">
                  {hud.secondaryValue}
                </strong>
              </span>
            </>
          )}
          {gameId !== 'pong' && (
            <>
              {(gameId === 'streets' || gameId === 'hitandrun') && (
                <>
                  <span aria-hidden="true" className="hidden sm:inline text-[#364152]">·</span>
                  <span className="whitespace-nowrap">
                    Pantalla{' '}
                    <strong className="ml-1 font-mono text-sm font-semibold text-[#F59E0B] tabular-nums">
                      {hud.stageIndex ?? 1}/{hud.totalStages ?? 10}
                    </strong>
                  </span>
                </>
              )}
              <span aria-hidden="true" className="hidden sm:inline text-[#364152]">·</span>
              <span className="whitespace-nowrap">
                {gameId === 'streets' || gameId === 'hitandrun'
                  ? 'Zona'
                  : gameId === 'shogun'
                    ? 'Tramo'
                    : gameId === 'platformer' || gameId === 'flappybird' || gameId === 'asteroids'
                      ? 'Nivel'
                      : 'Oleada'}{' '}
                <strong className="ml-1 font-mono text-sm font-semibold text-[#F0F3F7] tabular-nums">
                  {gameId === 'streets' || gameId === 'hitandrun'
                    ? `${hud.wave}/3`
                    : gameId === 'shogun'
                      ? `${hud.stageIndex ?? 1}/${hud.totalStages ?? 4} · ${hud.stageName ?? ''}`
                      : gameId === 'platformer' || gameId === 'flappybird' || gameId === 'asteroids'
                        ? `${hud.stageIndex ?? 1}/${hud.totalStages ?? (gameId === 'platformer' ? 3 : 10)}${hud.stageName ? ` · ${hud.stageName}` : ''}`
                        : hud.wave}
                </strong>
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-3 font-mono text-[11px] text-[#7C8696] tabular-nums">
          <span>Seed {seed}</span>
          <span aria-hidden="true">·</span>
          <span>Tick {hud.tick}</span>
          <span aria-hidden="true">·</span>
          <span>{hud.entityCount} ent.</span>
        </div>
      </div>

      {/* Live ECS Canvas Frame */}
      <div className="flex flex-1 min-h-[240px] items-center justify-center overflow-hidden">
        <div
          className="relative w-full max-w-[920px] max-h-full aspect-[800/540] rounded-lg border border-[#262D38] bg-[#090C11] overflow-hidden"
        >
          <canvas
            ref={canvasRef}
            data-testid="game-canvas"
            width={meta.worldWidth}
            height={meta.worldHeight}
            onPointerMove={handlePointerMove}
            onPointerDown={handlePointerDown}
            tabIndex={0}
            aria-label={`Lienzo interactivo de ${meta.name}`}
            className="h-full w-full block touch-none select-none outline-none"
          />

          {/* Title overlay (no backdrop-blur over live canvas) */}
          {hud.state === 'title' && (
            <div
              className={`pointer-events-none absolute inset-0 flex flex-col px-6 text-center ${
                gameId === 'shogun'
                  ? 'items-start justify-start pt-5 pl-5 bg-transparent'
                  : 'items-center justify-center bg-[#090C11]/52'
              }`}
            >
              {gameId === 'shogun' ? (
                <div className="pointer-events-auto relative max-w-[264px] border-2 border-[#231E18] bg-[#EFE6D2]/94 px-4 py-3 text-left shadow-[0_6px_18px_rgba(12,10,8,0.45)]">
                  <div className="pointer-events-none absolute inset-[3px] border border-[#231E18]/35" />
                  <div className="relative flex items-center gap-2 text-[10px] font-bold tracking-[0.14em] text-[#7D241E]">
                    <span className="bg-[#9E2A22] px-1.5 py-0.5 font-mono text-[#F5EFE0]">追撃</span>
                    <span className="font-mono uppercase">Japón medieval</span>
                  </div>
                  <h2 className="relative mt-1 font-display text-[22px] font-bold leading-tight tracking-tight text-[#1E1A16]">
                    {meta.name}
                  </h2>
                  <p className="relative mt-0.5 text-[11px] leading-snug text-[#4E4539]">
                    Cedros, bahía, tormenta y faroles nocturnos.
                  </p>
                  <button
                    type="button"
                    data-start="true"
                    onClick={onStart}
                    className="relative mt-2.5 inline-flex items-center gap-1.5 border border-[#1E1A16] bg-[#9E2A22] px-4 py-1.5 text-xs font-semibold text-[#F6EFE0] hover:bg-[#B8342A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>Iniciar persecución</span>
                  </button>
                </div>
              ) : (
                <>
                  <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#F0F3F7]">
                    {meta.name}
                  </h2>
                  <p className="mt-2 max-w-md text-sm text-[#B5BEC9]">
                    {meta.shortDesc}
                  </p>
                  <div className="pointer-events-auto mt-6 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      data-start="true"
                      onClick={onStart}
                      className="inline-flex items-center gap-2 rounded-md bg-[#F59E0B] px-6 py-2.5 text-sm font-semibold text-[#0E1116] hover:bg-[#FBBF24] transition-colors whitespace-nowrap shrink-0"
                    >
                      <Play className="h-4 w-4" />
                      <span>Empezar partida</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

        {/* Pause overlay */}
        {hud.state === 'paused' && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#090C11]/78 px-4">
            <div className="w-full max-w-xs rounded-lg border border-[#2A3240] bg-[#161B22] p-6 text-center">
              <h2 className="font-display text-2xl font-semibold text-[#F0F3F7]">
                En pausa
              </h2>
              <p className="mt-1 font-mono text-xs text-[#9AA4B2] tabular-nums">
                Tick {hud.tick} · {hud.entityCount} entidades activas
              </p>
              <div className="mt-5 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={onResume}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#F59E0B] px-4 py-2 text-sm font-semibold text-[#0E1116] hover:bg-[#FBBF24] transition-colors"
                >
                  <Play className="h-4 w-4" />
                  <span>Reanudar</span>
                </button>
                <button
                  type="button"
                  onClick={onStepOnce}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-[#2A3240] px-4 py-2 text-sm font-medium text-[#D1D8E0] hover:bg-[#1F2733] transition-colors"
                >
                  <StepForward className="h-4 w-4" />
                  <span>Avanzar 1 frame</span>
                </button>
                <button
                  type="button"
                  onClick={onRestart}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-[#2A3240] px-4 py-2 text-sm font-medium text-[#D1D8E0] hover:bg-[#1F2733] transition-colors"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Reiniciar</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Game Over / Victory overlay */}
        {hud.state === 'gameover' && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#090C11]/82 px-4">
            <div className="w-full max-w-sm rounded-lg border border-[#2A3240] bg-[#161B22] p-6 text-center">
              <h2 className="font-display text-2xl font-bold text-[#F0F3F7]">
                {hud.outcome === 'victory' ? 'Victoria' : 'Fin de partida'}
              </h2>
              <div className="mt-4 grid grid-cols-3 gap-2 border-y border-[#262D38] py-3">
                <div>
                  <div className="text-[11px] text-[#7C8696]">Puntos</div>
                  <div className="mt-0.5 font-mono text-lg font-semibold text-[#F0F3F7] tabular-nums">
                    {hud.score}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#7C8696]">Récord</div>
                  <div className="mt-0.5 font-mono text-lg font-semibold text-[#F59E0B] tabular-nums">
                    {hud.bestScore}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#7C8696]">Tick</div>
                  <div className="mt-0.5 font-mono text-lg font-semibold text-[#F0F3F7] tabular-nums">
                    {hud.tick}
                  </div>
                </div>
              </div>
              <button
                type="button"
                data-start="true"
                onClick={onRestart}
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#F59E0B] px-4 py-2.5 text-sm font-semibold text-[#0E1116] hover:bg-[#FBBF24] transition-colors"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Jugar de nuevo</span>
              </button>
            </div>
          </div>
        )}
        </div>
      </div>

      {/* Engine toolbar beneath canvas */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[#7C8696]">
          {meta.controls}
        </p>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onStepOnce}
            disabled={hud.state === 'playing' || hud.state === 'gameover'}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#2A3240] px-2.5 py-1.5 text-xs font-medium text-[#C2CBD6] hover:bg-[#1E2530] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            <StepForward className="h-3.5 w-3.5" />
            <span>+1 Frame</span>
          </button>
          <button
            type="button"
            onClick={onQuickSnapshot}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#2A3240] px-2.5 py-1.5 text-xs font-medium text-[#C2CBD6] hover:bg-[#1E2530] transition-colors whitespace-nowrap shrink-0"
          >
            <Camera className="h-3.5 w-3.5" />
            <span>Guardar snapshot</span>
          </button>
        </div>
      </div>

      {/* Compact touch controls (mobile only) */}
      <div className="mt-3 flex md:hidden items-center justify-between gap-2 pt-2 border-t border-[#262D38]">
        {gameId === 'shogun' ? (
          <>
            <div className="flex items-center gap-1.5">
              <button type="button" aria-label="Girar izquierda" {...holdKey('ArrowLeft')} className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-[#2A3240] bg-[#161B22] text-[#F0F3F7] active:bg-[#262D38]">
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button type="button" aria-label="Girar derecha" {...holdKey('ArrowRight')} className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-[#2A3240] bg-[#161B22] text-[#F0F3F7] active:bg-[#262D38]">
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Galopar"
                {...holdKey('ArrowUp')}
                className="inline-flex h-11 items-center gap-1 rounded-md border border-[#2A3240] bg-[#161B22] px-3.5 text-xs font-semibold text-[#F0F3F7] active:bg-[#262D38] whitespace-nowrap"
              >
                <ChevronUp className="h-4 w-4" />
                <span>Galopar</span>
              </button>
              <button
                type="button"
                aria-label="Espolear"
                {...holdKey('Space')}
                className="inline-flex h-11 items-center gap-1 rounded-md bg-[#C23B2B] px-4 text-xs font-semibold text-[#F5EFE0] active:bg-[#A62B2B] whitespace-nowrap"
              >
                <Flame className="h-4 w-4" />
                <span>Espolear</span>
              </button>
            </div>
          </>
        ) : gameId === 'streets' || gameId === 'hitandrun' ? (
          <>
            <div className="grid grid-cols-3 gap-1">
              <div />
              <button type="button" aria-label="Mover arriba" {...holdKey('ArrowUp')} className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#2A3240] bg-[#161B22] text-[#F0F3F7] active:bg-[#262D38]">
                <ChevronUp className="h-4 w-4" />
              </button>
              <div />
              <button type="button" aria-label="Mover izquierda" {...holdKey('ArrowLeft')} className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#2A3240] bg-[#161B22] text-[#F0F3F7] active:bg-[#262D38]">
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button type="button" aria-label="Mover abajo" {...holdKey('ArrowDown')} className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#2A3240] bg-[#161B22] text-[#F0F3F7] active:bg-[#262D38]">
                <ChevronDown className="h-4 w-4" />
              </button>
              <button type="button" aria-label="Mover derecha" {...holdKey('ArrowRight')} className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#2A3240] bg-[#161B22] text-[#F0F3F7] active:bg-[#262D38]">
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Especial"
                {...holdKey('KeyL')}
                className="inline-flex h-11 items-center rounded-md border border-[#F59E0B]/60 bg-[#1F2733] px-3 text-xs font-semibold text-[#F59E0B] active:bg-[#262D38] whitespace-nowrap"
              >
                Esp.
              </button>
              <button
                type="button"
                aria-label="Salto"
                {...holdKey('KeyK')}
                className="inline-flex h-11 items-center rounded-md border border-[#2A3240] bg-[#161B22] px-3.5 text-xs font-semibold text-[#F0F3F7] active:bg-[#262D38] whitespace-nowrap"
              >
                Salto
              </button>
              <button
                type="button"
                aria-label="Golpe"
                {...holdKey('KeyJ')}
                className="inline-flex h-11 items-center gap-1 rounded-md bg-[#F59E0B] px-4 text-xs font-semibold text-[#0E1116] active:bg-[#FBBF24] whitespace-nowrap"
              >
                <Flame className="h-3.5 w-3.5" />
                <span>Golpe</span>
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-1.5">
              {gameId === 'pong' ? (
                <>
                  <button type="button" aria-label="Subir paleta" {...holdKey('ArrowUp')} className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-[#2A3240] bg-[#161B22] text-[#F0F3F7] active:bg-[#262D38]">
                    <ChevronUp className="h-5 w-5" />
                  </button>
                  <button type="button" aria-label="Bajar paleta" {...holdKey('ArrowDown')} className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-[#2A3240] bg-[#161B22] text-[#F0F3F7] active:bg-[#262D38]">
                    <ChevronDown className="h-5 w-5" />
                  </button>
                </>
              ) : gameId === 'towerdefense' ? (
                <p className="text-xs text-[#9AA4B2]">Toca una casilla libre para colocar torreta.</p>
              ) : gameId === 'flappybird' ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Planeo"
                    {...holdKey('ArrowDown')}
                    className="inline-flex h-11 items-center rounded-md border border-[#2A3240] bg-[#161B22] px-2.5 text-xs font-semibold text-[#FDBA74] active:bg-[#262D38]"
                  >
                    Planeo
                  </button>
                  <button
                    type="button"
                    aria-label="Embestida"
                    {...holdKey('KeyJ')}
                    className="inline-flex h-11 items-center rounded-md border border-[#38BDF8]/50 bg-[#161B22] px-2.5 text-xs font-semibold text-[#38BDF8] active:bg-[#262D38]"
                  >
                    Dash
                  </button>
                  <button
                    type="button"
                    aria-label="Escudo"
                    {...holdKey('KeyE')}
                    className="inline-flex h-11 items-center rounded-md border border-[#5EEAD4]/50 bg-[#161B22] px-2.5 text-xs font-semibold text-[#5EEAD4] active:bg-[#262D38]"
                  >
                    Escudo
                  </button>
                  <button
                    type="button"
                    aria-label="Foco lento"
                    {...holdKey('KeyK')}
                    className="inline-flex h-11 items-center rounded-md border border-[#A5B4FC]/50 bg-[#161B22] px-2.5 text-xs font-semibold text-[#A5B4FC] active:bg-[#262D38]"
                  >
                    Foco
                  </button>
                </div>
              ) : (
                <>
                  <button type="button" aria-label="Mover izquierda" {...holdKey('ArrowLeft')} className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-[#2A3240] bg-[#161B22] text-[#F0F3F7] active:bg-[#262D38]">
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  {['asteroids', 'centipede', 'frogger', 'geometrywars', 'outrun', 'racing', 'shmup'].includes(gameId) && (
                    <button type="button" aria-label="Mover arriba" {...holdKey('ArrowUp')} className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-[#2A3240] bg-[#161B22] text-[#F0F3F7] active:bg-[#262D38]">
                      <ChevronUp className="h-5 w-5" />
                    </button>
                  )}
                  {['frogger', 'geometrywars', 'outrun', 'racing', 'shmup'].includes(gameId) && (
                    <button type="button" aria-label="Mover abajo" {...holdKey('ArrowDown')} className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-[#2A3240] bg-[#161B22] text-[#F0F3F7] active:bg-[#262D38]">
                      <ChevronDown className="h-5 w-5" />
                    </button>
                  )}
                  <button type="button" aria-label="Mover derecha" {...holdKey('ArrowRight')} className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-[#2A3240] bg-[#161B22] text-[#F0F3F7] active:bg-[#262D38]">
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>
            {gameId !== 'pong' && gameId !== 'frogger' && gameId !== 'racing' && gameId !== 'towerdefense' && (
              <div className="flex items-center gap-1.5">
                {gameId === 'platformer' && (
                  <button
                    type="button"
                    aria-label="Dash"
                    {...holdKey('KeyJ')}
                    className="inline-flex h-11 items-center rounded-md border border-[#2A3240] bg-[#161B22] px-3.5 text-xs font-semibold text-[#F0F3F7] active:bg-[#262D38]"
                  >
                    Dash
                  </button>
                )}
                {gameId === 'echorunner' && (
                  <button
                    type="button"
                    aria-label="Pulso de eco"
                    {...holdKey('KeyJ')}
                    className="inline-flex h-11 items-center rounded-md border border-[#2DD4BF]/60 bg-[#1F2733] px-3.5 text-xs font-semibold text-[#2DD4BF] active:bg-[#262D38]"
                  >
                    Pulso
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Acción o disparo"
                  {...holdKey('Space')}
                  className="inline-flex h-11 items-center gap-1.5 rounded-md bg-[#F59E0B] px-5 text-sm font-semibold text-[#0E1116] active:bg-[#FBBF24]"
                >
                  <Flame className="h-4 w-4" />
                  <span>
                    {gameId === 'breakout'
                      ? 'Lanzar'
                      : gameId === 'flappybird'
                        ? 'Aletear'
                        : gameId === 'echorunner' || gameId === 'platformer'
                          ? 'Saltar'
                          : gameId === 'outrun'
                            ? 'Turbo'
                            : 'Disparar'}
                  </span>
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
