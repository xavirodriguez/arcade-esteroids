import { useCallback, useEffect, useRef, useState } from 'react';
import {
  GAME_TEMPLATES,
  type GameId,
  type HudSnapshot,
  type InspectorTab,
  type SnapshotRecord,
  type StudioGameController,
  type StudioView,
} from './engine/types';
import { createGameController } from './engine/gameFactory';
import { arcadeSynth } from './engine/soundSynth';
import {
  getJuiceIntensity,
  setJuiceIntensity,
  type JuiceIntensity,
} from './engine/juiceChannel';
import { StudioSidebar } from './components/StudioSidebar';
import { TopBar } from './components/TopBar';
import { GameViewport } from './components/GameViewport';
import { InspectorPanel } from './components/InspectorPanel';
import { CodeView } from './components/CodeView';
import { AudioView } from './components/AudioView';
import { ArchitectureView } from './components/ArchitectureView';
import { AsteroidsHost } from './hosts/AsteroidsHost';

const DEFAULT_SEEDS: Record<GameId, number> = {
  shogun: 1600,
  streets: 1992,
  breakout: 2026,
  asteroids: 4201,
  centipede: 1981,
  echorunner: 3042,
  flappybird: 2013,
  frogger: 1980,
  galaxian: 1979,
  geometrywars: 2003,
  hitandrun: 1995,
  outrun: 1986,
  platformer: 2018,
  pong: 1337,
  racing: 1991,
  invaders: 8080,
  towerdefense: 2009,
  shmup: 1998,
};

function buildInitialConfigs(): Record<GameId, Record<string, number>> {
  const urlBiome = (() => {
    if (typeof window === 'undefined') return undefined;
    const raw = new URLSearchParams(window.location.search).get('biome');
    if (raw === null) return undefined;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? Math.max(0, Math.min(3, Math.round(parsed))) : undefined;
  })();
  const urlLevel = (() => {
    if (typeof window === 'undefined') return undefined;
    const raw = new URLSearchParams(window.location.search).get('level');
    if (raw === null) return undefined;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? Math.max(1, Math.min(10, Math.round(parsed))) : undefined;
  })();
  const urlTheme = (() => {
    if (typeof window === 'undefined') return undefined;
    const raw = new URLSearchParams(window.location.search).get('theme');
    if (raw === null) return undefined;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? Math.max(-1, Math.min(4, Math.round(parsed))) : undefined;
  })();
  return (Object.keys(GAME_TEMPLATES) as GameId[]).reduce(
    (acc, id) => {
      acc[id] = {
        ...GAME_TEMPLATES[id].defaultConfig,
        ...(id === 'shogun' && urlBiome !== undefined ? { startBiome: urlBiome } : {}),
        ...(id === 'flappybird' && urlLevel !== undefined ? { startLevel: urlLevel } : {}),
        ...(id === 'asteroids' && urlLevel !== undefined ? { startLevel: urlLevel } : {}),
        ...(id === 'asteroids' && urlTheme !== undefined ? { themePack: urlTheme } : {}),
      };
      return acc;
    },
    {} as Record<GameId, Record<string, number>>,
  );
}

function readInitialGameFromUrl(): GameId {
  if (typeof window === 'undefined') return 'shogun';
  const requested = new URLSearchParams(window.location.search).get('game');
  if (requested && requested in GAME_TEMPLATES) return requested as GameId;
  return 'shogun';
}

const EMPTY_HUD: HudSnapshot = {
  state: 'title',
  score: 0,
  bestScore: 0,
  lives: 3,
  maxLives: 3,
  wave: 1,
  tick: 0,
  entityCount: 0,
  outcome: 'none',
  entities: [],
};

export default function App() {
  const [activeView, setActiveView] = useState<StudioView>('studio');
  const [activeGame, setActiveGame] = useState<GameId>(() => readInitialGameFromUrl());
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('config');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [portableActive, setPortableActive] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('portable') === '1' || params.get('game') === 'asteroids-ecs';
  });

  const [configByGame, setConfigByGame] = useState<Record<GameId, Record<string, number>>>(() =>
    buildInitialConfigs(),
  );

  const [seedByGame, setSeedByGame] = useState<Record<GameId, number>>({ ...DEFAULT_SEEDS });
  const [snapshots, setSnapshots] = useState<SnapshotRecord[]>([]);
  const [hud, setHud] = useState<HudSnapshot>(EMPTY_HUD);
  const [juiceIntensity, setJuiceIntensityState] = useState<JuiceIntensity>(() => getJuiceIntensity());

  const controllerRef = useRef<StudioGameController | null>(null);
  const inspectorTabRef = useRef<InspectorTab>(inspectorTab);
  inspectorTabRef.current = inspectorTab;

  const autostartRef = useRef(
    typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('autostart') === '1',
  );

  // Sync active game controller whenever game changes (skipped while portable ECS host is active)
  useEffect(() => {
    const prev = controllerRef.current;
    if (prev) {
      prev.dispose();
      controllerRef.current = null;
    }
    if (portableActive) return;

    const params = new URLSearchParams(window.location.search);
    const stageParam = Number(params.get('stage'));
    const initialCfg =
      (activeGame === 'streets' || activeGame === 'hitandrun') &&
      Number.isFinite(stageParam) &&
      stageParam >= 1 &&
      stageParam <= 10
        ? { ...configByGame[activeGame], startStage: Math.trunc(stageParam) }
        : configByGame[activeGame];

    const ctrl = createGameController(
      activeGame,
      seedByGame[activeGame],
      initialCfg,
    );
    controllerRef.current = ctrl;

    if (autostartRef.current) {
      autostartRef.current = false;
      ctrl.start();
    }

    const nextHud = ctrl.getHudSnapshot(inspectorTabRef.current === 'entities');
    setHud(nextHud);
    document.body.dataset.state = nextHud.state;

    return () => {
      ctrl.dispose();
      if (controllerRef.current === ctrl) {
        controllerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeGame, portableActive]);

  // Poll HUD snapshot at low frequency (10 Hz) to keep React decoupled from 60fps canvas loop
  useEffect(() => {
    const timer = window.setInterval(() => {
      const ctrl = controllerRef.current;
      if (!ctrl) return;
      const snap = ctrl.getHudSnapshot(inspectorTabRef.current === 'entities');
      setHud(snap);
      document.body.dataset.state = snap.state;
    }, 100);
    return () => window.clearInterval(timer);
  }, []);

  // Global keyboard bindings
  useEffect(() => {
    const GAME_KEYS = new Set([
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'Space',
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
      'KeyI',
      'KeyE',
      'KeyJ',
      'KeyK',
      'KeyL',
      'KeyZ',
      'KeyX',
      'KeyC',
      'ShiftLeft',
      'ShiftRight',
    ]);

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isFormField =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (isFormField || activeView !== 'studio' || portableActive) return;

      const ctrl = controllerRef.current;
      if (!ctrl) return;

      if (GAME_KEYS.has(e.code)) {
        e.preventDefault();
      }

      const current = ctrl.getHudSnapshot(false).state;
      if (current === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur();
        ctrl.start();
        const s = ctrl.getHudSnapshot(inspectorTabRef.current === 'entities');
        setHud(s);
        document.body.dataset.state = s.state;
        return;
      }

      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (current === 'playing') ctrl.pause();
        else if (current === 'paused') ctrl.resume();
        return;
      }

      if (e.code === 'KeyR' && (current === 'playing' || current === 'paused' || current === 'gameover')) {
        ctrl.restart();
        return;
      }

      if (e.code === 'KeyM') {
        setMuted((prev) => {
          const next = !prev;
          arcadeSynth.setMuted(next);
          return next;
        });
        return;
      }

      ctrl.handleKeyDown(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      controllerRef.current?.handleKeyUp(e.code);
    };

    const clearAll = () => {
      controllerRef.current?.clearInputs();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearAll);
    document.addEventListener('visibilitychange', clearAll);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearAll);
      document.removeEventListener('visibilitychange', clearAll);
    };
  }, [activeView, portableActive]);

  const syncHudNow = useCallback(() => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    const snap = ctrl.getHudSnapshot(inspectorTabRef.current === 'entities');
    setHud(snap);
    document.body.dataset.state = snap.state;
  }, []);

  const handleStart = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    controllerRef.current?.start();
    syncHudNow();
  }, [syncHudNow]);

  const handleTogglePlay = useCallback(() => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    (document.activeElement as HTMLElement | null)?.blur();
    const s = ctrl.getHudSnapshot(false).state;
    if (s === 'playing') ctrl.pause();
    else if (s === 'paused') ctrl.resume();
    else ctrl.start();
    syncHudNow();
  }, [syncHudNow]);

  const handleResume = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    controllerRef.current?.resume();
    syncHudNow();
  }, [syncHudNow]);

  const handleRestart = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    controllerRef.current?.restart(seedByGame[activeGame]);
    syncHudNow();
  }, [activeGame, seedByGame, syncHudNow]);

  const handleStepOnce = useCallback(() => {
    controllerRef.current?.stepOnce();
    syncHudNow();
  }, [syncHudNow]);

  const handleConfigChange = useCallback(
    (key: string, value: number) => {
      setConfigByGame((prev) => {
        const nextGameCfg = { ...prev[activeGame], [key]: value };
        controllerRef.current?.setConfig({ [key]: value });
        return { ...prev, [activeGame]: nextGameCfg };
      });
    },
    [activeGame],
  );

  const handleApplyPreset = useCallback(
    (nextConfig: Record<string, number>) => {
      const merged = { ...GAME_TEMPLATES[activeGame].defaultConfig, ...nextConfig };
      setConfigByGame((prev) => ({ ...prev, [activeGame]: merged }));
      controllerRef.current?.setConfig(merged);
    },
    [activeGame],
  );

  const handleResetConfig = useCallback(() => {
    const defaults = { ...GAME_TEMPLATES[activeGame].defaultConfig };
    setConfigByGame((prev) => ({ ...prev, [activeGame]: defaults }));
    controllerRef.current?.setConfig(defaults);
  }, [activeGame]);

  const handleRandomizeSeed = useCallback(() => {
    const nextSeed = Math.floor(1000 + Math.random() * 8999);
    setSeedByGame((prev) => ({ ...prev, [activeGame]: nextSeed }));
    controllerRef.current?.restart(nextSeed);
    syncHudNow();
  }, [activeGame, syncHudNow]);

  const handleSpawnExtra = useCallback(() => {
    controllerRef.current?.spawnExtra();
    syncHudNow();
  }, [syncHudNow]);

  const handleSelectStage = useCallback(
    (stageNumber: number) => {
      if (activeGame === 'flappybird') {
        setConfigByGame((prev) => ({
          ...prev,
          flappybird: { ...prev.flappybird, startLevel: stageNumber },
        }));
        controllerRef.current?.setConfig({ startLevel: stageNumber });
      } else if (activeGame === 'asteroids') {
        setConfigByGame((prev) => ({
          ...prev,
          asteroids: { ...prev.asteroids, startLevel: stageNumber },
        }));
        controllerRef.current?.setConfig({ startLevel: stageNumber });
      } else {
        controllerRef.current?.setConfig({ startStage: stageNumber, forceStage: 1 });
      }
      syncHudNow();
    },
    [activeGame, syncHudNow],
  );

  const handleSaveSnapshot = useCallback(() => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    const count = snapshots.filter((s) => s.gameId === activeGame).length + 1;
    const rec = ctrl.captureSnapshot(`${GAME_TEMPLATES[activeGame].name} #${count}`);
    setSnapshots((prev) => [rec, ...prev].slice(0, 20));
    setInspectorTab('snapshots');
  }, [activeGame, snapshots]);

  const handleRestoreSnapshot = useCallback(
    (record: SnapshotRecord) => {
      controllerRef.current?.restoreSnapshot(record);
      syncHudNow();
    },
    [syncHudNow],
  );

  const handleDeleteSnapshot = useCallback((id: string) => {
    setSnapshots((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      arcadeSynth.setMuted(next);
      return next;
    });
  }, []);

  const handleJuiceIntensityChange = useCallback((next: JuiceIntensity) => {
    setJuiceIntensity(next);
    setJuiceIntensityState(next);
  }, []);

  const handleTriggerJuice = useCallback((eventId: 'impact' | 'explosion_large' | 'shield_pulse' | 'powerup') => {
    controllerRef.current?.triggerJuice?.(eventId);
  }, []);

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#0E1116] text-[#F0F3F7]">
      {!fullscreen && (
        <StudioSidebar
          activeView={activeView}
          activeGame={activeGame}
          onSelectView={(view) => {
            setPortableActive(false);
            setActiveView(view);
          }}
          onSelectGame={(game) => {
            setPortableActive(false);
            setActiveGame(game);
          }}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          portableActive={portableActive}
          onOpenPortable={() => {
            setPortableActive(true);
            setActiveView('studio');
          }}
        />
      )}

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopBar
          activeView={activeView}
          activeGame={activeGame}
          runState={hud.state}
          muted={muted}
          fullscreen={fullscreen}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onTogglePlay={handleTogglePlay}
          onRestart={handleRestart}
          onToggleMute={handleToggleMute}
          onToggleFullscreen={() => setFullscreen((f) => !f)}
          portableTitle={portableActive && activeView === 'studio' ? 'Asteroids ECS' : undefined}
        />

        {activeView === 'studio' && portableActive && (
          <AsteroidsHost muted={muted} onToggleMute={handleToggleMute} />
        )}

        {activeView === 'studio' && !portableActive && (
          <main className="flex min-h-0 flex-1 flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
            <GameViewport
              gameId={activeGame}
              controller={controllerRef.current}
              hud={hud}
              seed={seedByGame[activeGame]}
              fullscreen={fullscreen}
              onStart={handleStart}
              onResume={handleResume}
              onRestart={handleRestart}
              onStepOnce={handleStepOnce}
              onQuickSnapshot={handleSaveSnapshot}
            />

            {!fullscreen && (
              <InspectorPanel
                activeTab={inspectorTab}
                onTabChange={(tab) => {
                  setInspectorTab(tab);
                  if (tab === 'entities') {
                    const snap = controllerRef.current?.getHudSnapshot(true);
                    if (snap) setHud(snap);
                  }
                }}
                gameId={activeGame}
                config={configByGame[activeGame]}
                onConfigChange={handleConfigChange}
                onApplyPreset={handleApplyPreset}
                onResetConfig={handleResetConfig}
                onSpawnExtra={handleSpawnExtra}
                seed={seedByGame[activeGame]}
                onRandomizeSeed={handleRandomizeSeed}
                hud={hud}
                snapshots={snapshots}
                onSaveSnapshot={handleSaveSnapshot}
                onRestoreSnapshot={handleRestoreSnapshot}
                onDeleteSnapshot={handleDeleteSnapshot}
                onSelectStage={handleSelectStage}
                juiceIntensity={juiceIntensity}
                onJuiceIntensityChange={handleJuiceIntensityChange}
                onTriggerJuice={handleTriggerJuice}
              />
            )}
          </main>
        )}

        {activeView === 'code' && (
          <CodeView
            activeGame={activeGame}
            onSelectGame={setActiveGame}
            configByGame={configByGame}
            seedByGame={seedByGame}
          />
        )}

        {activeView === 'audio' && (
          <AudioView muted={muted} onToggleMute={handleToggleMute} />
        )}

        {activeView === 'architecture' && <ArchitectureView />}
      </div>
    </div>
  );
}
