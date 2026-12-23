import { useMemo, useState } from 'react';
import {
  Gamepad2,
  Code2,
  Volume2,
  Layers,
  Crosshair,
  CircleDot,
  LayoutGrid,
  Shield,
  Swords,
  Compass,
  Bug,
  Radio,
  Feather,
  Waves,
  Rocket,
  Sparkles,
  Flame,
  Gauge,
  Footprints,
  Flag,
  Castle,
  Target,
  Search,
  X,
} from 'lucide-react';
import {
  CATALOG_GAME_IDS,
  GAME_TEMPLATES,
  STUDIO_GAME_IDS,
  type GameId,
  type StudioView,
} from '../engine/types';

interface StudioSidebarProps {
  activeView: StudioView;
  activeGame: GameId;
  onSelectView: (view: StudioView) => void;
  onSelectGame: (game: GameId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  portableActive?: boolean;
  onOpenPortable?: () => void;
}

const GAME_ICONS: Record<GameId, typeof Crosshair> = {
  shogun: Compass,
  streets: Swords,
  breakout: LayoutGrid,
  asteroids: Crosshair,
  centipede: Bug,
  echorunner: Radio,
  flappybird: Feather,
  frogger: Waves,
  galaxian: Rocket,
  geometrywars: Sparkles,
  hitandrun: Flame,
  outrun: Gauge,
  platformer: Footprints,
  pong: CircleDot,
  racing: Flag,
  invaders: Shield,
  towerdefense: Castle,
  shmup: Target,
};

const NAV_ITEMS: Array<{ id: StudioView; label: string; icon: typeof Gamepad2 }> = [
  { id: 'studio', label: 'Estudio', icon: Gamepad2 },
  { id: 'code', label: 'Código', icon: Code2 },
  { id: 'audio', label: 'Audio', icon: Volume2 },
  { id: 'architecture', label: 'Arquitectura', icon: Layers },
];

export function StudioSidebar({
  activeView,
  activeGame,
  onSelectView,
  onSelectGame,
  mobileOpen,
  onCloseMobile,
  portableActive = false,
  onOpenPortable,
}: StudioSidebarProps) {
  const [query, setQuery] = useState('');

  const { filteredStudio, filteredCatalog } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matches = (id: GameId) => {
      if (!q) return true;
      const tpl = GAME_TEMPLATES[id];
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.repoFolder.toLowerCase().includes(q) ||
        tpl.shortDesc.toLowerCase().includes(q)
      );
    };
    return {
      filteredStudio: STUDIO_GAME_IDS.filter(matches),
      filteredCatalog: CATALOG_GAME_IDS.filter(matches),
    };
  }, [query]);

  const renderGameButton = (id: GameId) => {
    const tpl = GAME_TEMPLATES[id];
    const Icon = GAME_ICONS[id];
    const selected = activeGame === id;
    return (
      <button
        key={id}
        type="button"
        onClick={() => {
          onSelectGame(id);
          onSelectView('studio');
          onCloseMobile();
        }}
        title={`${tpl.name} (${tpl.repoFolder})`}
        className={`flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors ${
          selected
            ? 'bg-[#1F2733] text-[#F0F3F7]'
            : 'text-[#A0AABB] hover:bg-[#1A202A] hover:text-[#F0F3F7]'
        }`}
      >
        <Icon
          className="mt-0.5 h-4 w-4 shrink-0"
          style={{ color: selected ? tpl.accent : undefined }}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-1.5">
            <span className="text-sm font-medium leading-tight truncate">
              {tpl.name}
            </span>
          </div>
          <div className="mt-0.5 text-[11px] text-[#7C8696] leading-snug truncate">
            {tpl.shortDesc}
          </div>
        </div>
      </button>
    );
  };

  const sidebarBody = (
    <div className="flex h-full flex-col bg-[#12161D] border-r border-[#262D38]">
      <div className="flex h-14 items-center justify-between px-4 border-b border-[#262D38]">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onSelectView('studio');
            onCloseMobile();
          }}
          className="font-display text-lg font-semibold tracking-tight text-[#F0F3F7] whitespace-nowrap shrink-0"
        >
          Tiny Aster Studio
        </a>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Cerrar menú"
          className="lg:hidden rounded-md p-1.5 text-[#9AA4B2] hover:bg-[#1E2530] hover:text-[#F0F3F7]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav aria-label="Navegación del estudio" className="px-3 pt-3 pb-2.5 space-y-0.5">
        <p className="px-2.5 pb-1 text-[11px] font-medium text-[#7C8696]">
          Espacio de trabajo
        </p>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectView(item.id);
                onCloseMobile();
              }}
              className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#1F2733] text-[#F59E0B]'
                  : 'text-[#B5BEC9] hover:bg-[#1A202A] hover:text-[#F0F3F7]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="mx-3 border-t border-[#262D38]" />

      {/* Search filter */}
      <div className="px-3 pt-3 pb-1.5">
        <label className="relative block">
          <span className="sr-only">Buscar juego en el catálogo</span>
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6D7787]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar juego..."
            className="w-full rounded-md border border-[#262D38] bg-[#0E1116] py-1.5 pl-8 pr-2.5 text-xs text-[#F0F3F7] placeholder:text-[#6D7787] focus:border-[#F59E0B]/70 focus:outline-none"
          />
        </label>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-4">
        {onOpenPortable && (
          <div className="space-y-0.5">
            <p className="px-2.5 pb-1 text-[11px] font-medium text-[#38BDF8]">
              Juegos portátiles (ECS)
            </p>
            <button
              type="button"
              onClick={() => {
                onOpenPortable();
                onCloseMobile();
              }}
              className={`flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors ${
                portableActive
                  ? 'bg-[#172536] text-[#F0F3F7] ring-1 ring-[#38BDF8]/40'
                  : 'text-[#A0AABB] hover:bg-[#1A202A] hover:text-[#F0F3F7]'
              }`}
            >
              <Rocket className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]" />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium leading-tight truncate">
                  Asteroids ECS
                </div>
                <div className="mt-0.5 text-[11px] text-[#7C8696] leading-snug truncate">
                  20 escenarios · BaseGame + Jest
                </div>
              </div>
            </button>
          </div>
        )}

        {filteredStudio.length > 0 && (
          <div className="space-y-0.5">
            <p className="px-2.5 pb-1 text-[11px] font-medium text-[#7C8696]">
              Ediciones del estudio ({filteredStudio.length})
            </p>
            {filteredStudio.map(renderGameButton)}
          </div>
        )}

        {filteredCatalog.length > 0 && (
          <div className="space-y-0.5">
            <p className="px-2.5 pb-1 text-[11px] font-medium text-[#7C8696]">
              Catálogo ArcadeGames ({filteredCatalog.length})
            </p>
            {filteredCatalog.map(renderGameButton)}
          </div>
        )}

        {filteredStudio.length === 0 && filteredCatalog.length === 0 && (
          <p className="px-2.5 py-6 text-center text-xs text-[#7C8696]">
            Ningún juego coincide con «{query}».
          </p>
        )}
      </div>

      <div className="border-t border-[#262D38] px-4 py-2.5 text-xs text-[#7C8696]">
        <a
          href="https://github.com/xavirodriguez/ArcadeGames"
          target="_blank"
          rel="noreferrer"
          className="hover:text-[#F0F3F7] transition-colors"
        >
          Repositorio ArcadeGames ↗
        </a>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 h-full">
        {sidebarBody}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label="Cerrar fondo de menú"
            onClick={onCloseMobile}
            className="fixed inset-0 bg-black/60"
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw]">
            {sidebarBody}
          </aside>
        </div>
      )}
    </>
  );
}
