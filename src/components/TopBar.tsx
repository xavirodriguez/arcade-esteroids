import {
  Menu,
  Play,
  Pause,
  RotateCcw,
  Maximize2,
  Minimize2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  GAME_TEMPLATES,
  type GameId,
  type GameRunState,
  type StudioView,
} from '../engine/types';

interface TopBarProps {
  activeView: StudioView;
  activeGame: GameId;
  runState: GameRunState;
  muted: boolean;
  fullscreen: boolean;
  onOpenMobileMenu: () => void;
  onTogglePlay: () => void;
  onRestart: () => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  portableTitle?: string;
}

const VIEW_LABELS: Record<StudioView, string> = {
  studio: 'Estudio',
  code: 'Código',
  audio: 'Audio',
  architecture: 'Arquitectura',
};

export function TopBar({
  activeView,
  activeGame,
  runState,
  muted,
  fullscreen,
  onOpenMobileMenu,
  onTogglePlay,
  onRestart,
  onToggleMute,
  onToggleFullscreen,
  portableTitle,
}: TopBarProps) {
  const game = GAME_TEMPLATES[activeGame];

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#262D38] bg-[#12161D] px-4 lg:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Abrir menú"
          className="lg:hidden rounded-md p-2 text-[#B5BEC9] hover:bg-[#1E2530] hover:text-[#F0F3F7]"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div className="flex min-w-0 items-center gap-2 text-sm">
          <span className="hidden sm:inline text-[#7C8696] whitespace-nowrap shrink-0">
            {VIEW_LABELS[activeView]}
          </span>
          <span aria-hidden="true" className="hidden sm:inline text-[#4A5568]">
            /
          </span>
          <h1 className="font-display text-base font-semibold text-[#F0F3F7] truncate">
            {activeView === 'studio'
              ? (portableTitle ?? game.name)
              : activeView === 'code'
                ? `Plantilla ${game.name}`
                : VIEW_LABELS[activeView]}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {activeView === 'studio' && !portableTitle && (
          <>
            <button
              type="button"
              onClick={onTogglePlay}
              data-start={runState === 'title' ? 'true' : undefined}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                runState === 'title'
                  ? 'border border-[#2A3240] text-[#D1D8E0] hover:bg-[#1E2530]'
                  : 'bg-[#F59E0B] text-[#0E1116] hover:bg-[#FBBF24]'
              }`}
            >
              {runState === 'playing' ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  <span>Pausar</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  <span>{runState === 'paused' ? 'Reanudar' : 'Jugar'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onRestart}
              aria-label="Reiniciar partida"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#2A3240] text-[#B5BEC9] hover:bg-[#1E2530] hover:text-[#F0F3F7] transition-colors shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </>
        )}

        {activeView === 'studio' && (
          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-label={fullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
            className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#2A3240] text-[#B5BEC9] hover:bg-[#1E2530] hover:text-[#F0F3F7] transition-colors shrink-0"
          >
            {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        )}

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#2A3240] text-[#B5BEC9] hover:bg-[#1E2530] hover:text-[#F0F3F7] transition-colors shrink-0"
        >
          {muted ? <VolumeX className="h-3.5 w-3.5 text-[#F43F5E]" /> : <Volume2 className="h-3.5 w-3.5" />}
        </button>
      </div>
    </header>
  );
}
