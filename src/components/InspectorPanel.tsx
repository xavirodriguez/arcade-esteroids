import { useEffect, useRef, useState } from 'react';
import {
  Plus,
  RotateCcw,
  Camera,
  History,
  Trash2,
  Dices,
  Save,
  Download,
  Upload,
} from 'lucide-react';
import {
  GAME_TEMPLATES,
  type ConfigPreset,
  type GameId,
  type HudSnapshot,
  type InspectorTab,
  type SnapshotRecord,
} from '../engine/types';
import { STREET_STAGES } from '../engine/streetsStages';
import { FLAPPY_LEVELS } from '../engine/flappyRules';
import { ASTEROIDS_LEVELS } from '../engine/asteroidsLevels';
import { VISUAL_THEME_ORDER, VISUAL_THEME_PACKS, JUICE_INTENSITY_PROFILES } from '../engine/sharedVisuals';
import {
  JUICE_INTENSITY_ORDER,
  type JuiceIntensity,
} from '../engine/juiceChannel';

const PRESETS_STORAGE_KEY = 'tiny-aster-presets-v1';

function loadPresetsFromStorage(): ConfigPreset[] {
  try {
    const raw = localStorage.getItem(PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePresetsToStorage(presets: ConfigPreset[]): void {
  try {
    localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(presets));
  } catch {
    /* ignore storage quota errors */
  }
}

interface InspectorPanelProps {
  activeTab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  gameId: GameId;
  config: Record<string, number>;
  onConfigChange: (key: string, value: number) => void;
  onApplyPreset: (config: Record<string, number>) => void;
  onResetConfig: () => void;
  onSpawnExtra: () => void;
  seed: number;
  onRandomizeSeed: () => void;
  hud: HudSnapshot;
  snapshots: SnapshotRecord[];
  onSaveSnapshot: () => void;
  onRestoreSnapshot: (record: SnapshotRecord) => void;
  onDeleteSnapshot: (id: string) => void;
  onSelectStage?: (stageNumber: number) => void;
  juiceIntensity: JuiceIntensity;
  onJuiceIntensityChange: (intensity: JuiceIntensity) => void;
  onTriggerJuice: (eventId: 'impact' | 'explosion_large' | 'shield_pulse' | 'powerup') => void;
}

const TABS: Array<{ id: InspectorTab; label: string }> = [
  { id: 'config', label: 'Ajustes' },
  { id: 'entities', label: 'Entidades' },
  { id: 'snapshots', label: 'Snapshots' },
];

export function InspectorPanel({
  activeTab,
  onTabChange,
  gameId,
  config,
  onConfigChange,
  onApplyPreset,
  onResetConfig,
  onSpawnExtra,
  seed,
  onRandomizeSeed,
  hud,
  snapshots,
  onSaveSnapshot,
  onRestoreSnapshot,
  onDeleteSnapshot,
  onSelectStage,
  juiceIntensity,
  onJuiceIntensityChange,
  onTriggerJuice,
}: InspectorPanelProps) {
  const meta = GAME_TEMPLATES[gameId];
  const gameSnapshots = snapshots.filter((s) => s.gameId === gameId);
  const isBeatEmUp = gameId === 'streets' || gameId === 'hitandrun';
  const isFlappy = gameId === 'flappybird';
  const isAsteroids = gameId === 'asteroids';
  const currentStageId = hud.stageIndex ?? 1;
  const activeStage = isBeatEmUp
    ? STREET_STAGES[Math.max(0, Math.min(STREET_STAGES.length - 1, currentStageId - 1))]
    : null;
  const activeFlappyLevel = isFlappy
    ? FLAPPY_LEVELS[Math.max(0, Math.min(FLAPPY_LEVELS.length - 1, currentStageId - 1))]
    : null;
  const activeAsteroidsLevel = isAsteroids
    ? ASTEROIDS_LEVELS[Math.max(0, Math.min(ASTEROIDS_LEVELS.length - 1, currentStageId - 1))]
    : null;

  const [presets, setPresets] = useState<ConfigPreset[]>(() => loadPresetsFromStorage());
  const [presetName, setPresetName] = useState('');
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    savePresetsToStorage(presets);
  }, [presets]);

  useEffect(() => {
    setImportFeedback(null);
  }, [gameId]);

  const gamePresets = presets.filter((p) => p.gameId === gameId);

  const handleSavePreset = () => {
    const trimmed = presetName.trim() || `Preset ${gamePresets.length + 1}`;
    const next: ConfigPreset = {
      id: `${gameId}-${Date.now()}`,
      name: trimmed.slice(0, 40),
      gameId,
      config: { ...config },
      createdAt: Date.now(),
    };
    setPresets((prev) => [next, ...prev].slice(0, 60));
    setPresetName('');
    setImportFeedback('Preset guardado.');
  };

  const handleDeletePreset = (id: string) => {
    setPresets((prev) => prev.filter((p) => p.id !== id));
  };

  const handleExportJson = () => {
    const payload = {
      studio: 'Tiny Aster Studio',
      gameId,
      repoFolder: meta.repoFolder,
      seed,
      config,
      presets: gamePresets,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tiny-aster-${gameId}-config.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setImportFeedback('Configuración exportada en JSON.');
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (parsed && typeof parsed.config === 'object' && parsed.config !== null) {
          const sanitized: Record<string, number> = { ...meta.defaultConfig };
          for (const param of meta.params) {
            const val = Number(parsed.config[param.key]);
            if (Number.isFinite(val)) {
              sanitized[param.key] = Math.max(param.min, Math.min(param.max, val));
            }
          }
          onApplyPreset(sanitized);
          if (Array.isArray(parsed.presets)) {
            const imported: ConfigPreset[] = parsed.presets
              .filter((p: unknown): p is ConfigPreset => Boolean(p && typeof p === 'object' && 'name' in p && 'config' in p))
              .map((p: ConfigPreset, idx: number) => ({
                id: `${gameId}-imp-${Date.now()}-${idx}`,
                name: String(p.name).slice(0, 40),
                gameId,
                config: p.config,
                createdAt: Date.now(),
              }));
            if (imported.length > 0) {
              setPresets((prev) => [...imported, ...prev].slice(0, 60));
            }
          }
          setImportFeedback('JSON cargado y aplicado.');
        } else {
          setImportFeedback('El archivo no contiene ajustes válidos.');
        }
      } catch {
        setImportFeedback('No se pudo leer el archivo JSON.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <aside className="flex w-full lg:w-80 lg:shrink-0 flex-col border-t lg:border-t-0 lg:border-l border-[#262D38] bg-[#12161D] overflow-hidden">
      {/* Segmented tabs */}
      <div
        role="tablist"
        aria-label="Panel inspector ECS"
        className="grid grid-cols-3 border-b border-[#262D38] bg-[#0F1319] p-1 gap-1"
      >
        {TABS.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onTabChange(t.id)}
              className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#1F2733] text-[#F59E0B]'
                  : 'text-[#9AA4B2] hover:text-[#F0F3F7]'
              }`}
            >
              {t.label}
              {t.id === 'snapshots' && gameSnapshots.length > 0 ? ` (${gameSnapshots.length})` : ''}
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-4">
        {activeTab === 'config' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-2 text-[11px] text-[#7C8696] border-b border-[#262D38] pb-2.5">
              <span className="truncate font-medium text-[#C8D0DB]">{meta.name}</span>
              <span className="font-mono truncate shrink-0">{meta.repoFolder}</span>
            </div>

            {isBeatEmUp && activeStage && onSelectStage && (
              <div className="border-b border-[#262D38] pb-4">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-medium text-[#C8D0DB]">Pantallas</span>
                  <span className="font-mono text-[#F59E0B] tabular-nums">
                    {activeStage.id}/10
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5" role="group" aria-label={`Seleccionar pantalla de ${meta.name}`}>
                  {STREET_STAGES.map((st) => {
                    const isCurrent = st.id === activeStage.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => onSelectStage(st.id)}
                        title={`Pantalla ${st.id}: ${st.name} — Jefe: ${st.bossName}`}
                        aria-label={`Pantalla ${st.id}: ${st.name}`}
                        aria-pressed={isCurrent}
                        className={`h-8 rounded-md font-mono text-xs font-semibold tabular-nums transition-colors ${
                          isCurrent
                            ? 'bg-[#F59E0B] text-[#0E1116]'
                            : 'border border-[#2A3240] bg-[#161B22] text-[#C8D0DB] hover:bg-[#1F2733] hover:text-[#F0F3F7]'
                        }`}
                      >
                        {st.id}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2.5 flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#F0F3F7] truncate">{activeStage.name}</span>
                  <span className="font-mono text-[10px] text-[#7C8696] whitespace-nowrap shrink-0">
                    Jefe: {activeStage.bossName}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-[#7C8696] truncate">
                  {activeStage.subtitle}
                </p>
              </div>
            )}

            {isFlappy && activeFlappyLevel && onSelectStage && (
              <div className="border-b border-[#262D38] pb-4">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-medium text-[#C8D0DB]">Niveles y habilidades</span>
                  <span className="font-mono text-[#FACC15] tabular-nums">
                    {activeFlappyLevel.id}/10
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5" role="group" aria-label="Seleccionar nivel de Flappy Bird">
                  {FLAPPY_LEVELS.map((lvl) => {
                    const isCurrent = lvl.id === activeFlappyLevel.id;
                    return (
                      <button
                        key={lvl.id}
                        type="button"
                        onClick={() => onSelectStage(lvl.id)}
                        title={`Nivel ${lvl.id}: ${lvl.name} — ${lvl.unlockLabel}`}
                        aria-label={`Nivel ${lvl.id}: ${lvl.name}`}
                        aria-pressed={isCurrent}
                        className={`h-8 rounded-md font-mono text-xs font-semibold tabular-nums transition-colors ${
                          isCurrent
                            ? 'bg-[#FACC15] text-[#0E1116]'
                            : 'border border-[#2A3240] bg-[#161B22] text-[#C8D0DB] hover:bg-[#1F2733] hover:text-[#F0F3F7]'
                        }`}
                      >
                        {lvl.id}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2.5 flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#F0F3F7] truncate">{activeFlappyLevel.name}</span>
                  <span className="font-mono text-[10px] text-[#FACC15] whitespace-nowrap shrink-0">
                    {activeFlappyLevel.unlockLabel}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-[#7C8696]">
                  {activeFlappyLevel.unlockHint}
                </p>
              </div>
            )}

            {isAsteroids && activeAsteroidsLevel && onSelectStage && (
              <div className="border-b border-[#262D38] pb-4 space-y-3">
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-medium text-[#C8D0DB]">Sectores (1–10)</span>
                    <span className="font-mono text-[#F59E0B] tabular-nums">
                      {activeAsteroidsLevel.id}/10
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5" role="group" aria-label="Seleccionar sector de Asteroids">
                    {ASTEROIDS_LEVELS.map((lvl) => {
                      const isCurrent = lvl.id === activeAsteroidsLevel.id;
                      return (
                        <button
                          key={lvl.id}
                          type="button"
                          onClick={() => onSelectStage(lvl.id)}
                          title={`Sector ${lvl.id}: ${lvl.name} — ${lvl.unlockLabel}`}
                          aria-label={`Sector ${lvl.id}: ${lvl.name}`}
                          aria-pressed={isCurrent}
                          className={`h-8 rounded-md font-mono text-xs font-semibold tabular-nums transition-colors ${
                            isCurrent
                              ? 'bg-[#F59E0B] text-[#0E1116]'
                              : 'border border-[#2A3240] bg-[#161B22] text-[#C8D0DB] hover:bg-[#1F2733] hover:text-[#F0F3F7]'
                          }`}
                        >
                          {lvl.id}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-2.5 flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#F0F3F7] truncate">{activeAsteroidsLevel.name}</span>
                    <span className="font-mono text-[10px] text-[#F59E0B] whitespace-nowrap shrink-0">
                      {activeAsteroidsLevel.unlockLabel}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#7C8696]">
                    {activeAsteroidsLevel.unlockHint}
                  </p>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-[#C8D0DB]">Concept Pack / Tema</span>
                    <span className="font-mono text-[10px] text-[#7C8696]">
                      {(config.themePack ?? -1) < 0 ? 'Auto' : VISUAL_THEME_PACKS[VISUAL_THEME_ORDER[Math.round(config.themePack)]]?.label}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1" role="group" aria-label="Seleccionar tema visual de Asteroids">
                    <button
                      type="button"
                      onClick={() => onConfigChange('themePack', -1)}
                      aria-pressed={(config.themePack ?? -1) < 0}
                      className={`rounded-md px-1.5 py-1.5 text-[10px] font-medium transition-colors ${
                        (config.themePack ?? -1) < 0
                          ? 'bg-[#38BDF8] text-[#0E1116]'
                          : 'border border-[#2A3240] bg-[#161B22] text-[#C8D0DB] hover:bg-[#1F2733]'
                      }`}
                    >
                      Auto
                    </button>
                    {VISUAL_THEME_ORDER.map((tid, idx) => {
                      const pack = VISUAL_THEME_PACKS[tid];
                      const active = Math.round(config.themePack ?? -1) === idx;
                      return (
                        <button
                          key={tid}
                          type="button"
                          onClick={() => onConfigChange('themePack', idx)}
                          aria-pressed={active}
                          title={pack.shortDesc}
                          className={`rounded-md px-1.5 py-1.5 text-[10px] font-medium transition-colors truncate ${
                            active
                              ? 'bg-[#F59E0B] text-[#0E1116]'
                              : 'border border-[#2A3240] bg-[#161B22] text-[#C8D0DB] hover:bg-[#1F2733]'
                          }`}
                        >
                          {pack.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-4">
              {meta.params.map((p) => {
                const value = config[p.key] ?? meta.defaultConfig[p.key];
                const decimals = p.step < 0.01 ? 3 : p.step < 1 ? 2 : 0;
                return (
                  <label key={p.key} className="block">
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="font-medium text-[#C8D0DB]">{p.label}</span>
                      <span className="font-mono text-[#F0F3F7] tabular-nums">
                        {value.toFixed(decimals)}
                        {p.unit ? ` ${p.unit}` : ''}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={p.min}
                      max={p.max}
                      step={p.step}
                      value={value}
                      onChange={(e) => onConfigChange(p.key, Number(e.target.value))}
                      className="studio-slider"
                    />
                  </label>
                );
              })}
            </div>

            <div className="border-t border-[#262D38] pt-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#C8D0DB]">Respuesta / Juice</span>
                <span className="font-mono text-[11px] text-[#F59E0B] tabular-nums">
                  ×{JUICE_INTENSITY_PROFILES[juiceIntensity].particles.toFixed(2)}
                </span>
              </div>
              <div
                role="group"
                aria-label="Intensidad de juice"
                className="grid grid-cols-3 rounded-md border border-[#262D38] bg-[#0F1319] p-0.5 gap-0.5"
              >
                {JUICE_INTENSITY_ORDER.map((level) => {
                  const active = juiceIntensity === level;
                  return (
                    <button
                      key={level}
                      type="button"
                      onClick={() => onJuiceIntensityChange(level)}
                      aria-pressed={active}
                      className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#F59E0B] text-[#0E1116]'
                          : 'text-[#9AA4B2] hover:text-[#F0F3F7]'
                      }`}
                    >
                      {JUICE_INTENSITY_PROFILES[level].label}
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Prueba rápida de juice">
                <button
                  type="button"
                  onClick={() => onTriggerJuice('impact')}
                  className="rounded-md border border-[#2A3240] bg-[#161B22] px-2 py-1.5 text-[11px] font-medium text-[#D1D8E0] hover:bg-[#1F2733] hover:text-[#F0F3F7] transition-colors whitespace-nowrap"
                >
                  Impacto
                </button>
                <button
                  type="button"
                  onClick={() => onTriggerJuice('explosion_large')}
                  className="rounded-md border border-[#2A3240] bg-[#161B22] px-2 py-1.5 text-[11px] font-medium text-[#D1D8E0] hover:bg-[#1F2733] hover:text-[#F0F3F7] transition-colors whitespace-nowrap"
                >
                  Explosión
                </button>
                <button
                  type="button"
                  onClick={() => onTriggerJuice('shield_pulse')}
                  className="rounded-md border border-[#2A3240] bg-[#161B22] px-2 py-1.5 text-[11px] font-medium text-[#D1D8E0] hover:bg-[#1F2733] hover:text-[#F0F3F7] transition-colors whitespace-nowrap"
                >
                  Escudo
                </button>
                <button
                  type="button"
                  onClick={() => onTriggerJuice('powerup')}
                  className="rounded-md border border-[#2A3240] bg-[#161B22] px-2 py-1.5 text-[11px] font-medium text-[#D1D8E0] hover:bg-[#1F2733] hover:text-[#F0F3F7] transition-colors whitespace-nowrap"
                >
                  Power-up
                </button>
              </div>
            </div>

            <div className="border-t border-[#262D38] pt-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#9AA4B2]">Semilla determinista</span>
                <span className="font-mono text-[#F0F3F7] tabular-nums">{seed}</span>
              </div>
              <button
                type="button"
                onClick={onRandomizeSeed}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-[#2A3240] px-3 py-2 text-xs font-medium text-[#D1D8E0] hover:bg-[#1E2530] transition-colors"
              >
                <Dices className="h-3.5 w-3.5" />
                <span>Nueva semilla y reiniciar</span>
              </button>
              <button
                type="button"
                onClick={onSpawnExtra}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#1F2733] border border-[#323C4E] px-3 py-2 text-xs font-semibold text-[#F59E0B] hover:bg-[#273142] transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{meta.spawnLabel}</span>
              </button>
              <button
                type="button"
                onClick={onResetConfig}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md px-3 py-1.5 text-xs text-[#9AA4B2] hover:text-[#F0F3F7] transition-colors"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Restablecer valores</span>
              </button>
            </div>

            {/* Presets de configuración */}
            <div className="border-t border-[#262D38] pt-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#C8D0DB]">Presets de configuración</span>
                <span className="font-mono text-[11px] text-[#7C8696] tabular-nums">
                  {gamePresets.length}
                </span>
              </div>

              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSavePreset();
                  }}
                  placeholder="Nombre del preset..."
                  aria-label="Nombre del preset"
                  className="min-w-0 flex-1 rounded-md border border-[#2A3240] bg-[#0E1116] px-2.5 py-1.5 text-xs text-[#F0F3F7] placeholder:text-[#6D7787] focus:border-[#F59E0B]/70 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleSavePreset}
                  className="inline-flex items-center gap-1 rounded-md bg-[#F59E0B] px-2.5 py-1.5 text-xs font-semibold text-[#0E1116] hover:bg-[#FBBF24] transition-colors shrink-0 whitespace-nowrap"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Guardar</span>
                </button>
              </div>

              {gamePresets.length > 0 && (
                <div className="divide-y divide-[#222934] border-y border-[#262D38]">
                  {gamePresets.map((preset) => (
                    <div key={preset.id} className="flex items-center justify-between gap-2 py-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onApplyPreset(preset.config);
                          setImportFeedback(`Preset «${preset.name}» aplicado.`);
                        }}
                        className="min-w-0 flex-1 text-left text-xs font-medium text-[#D1D8E0] hover:text-[#F59E0B] truncate transition-colors"
                      >
                        {preset.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePreset(preset.id)}
                        aria-label={`Eliminar preset ${preset.name}`}
                        className="rounded p-1 text-[#7C8696] hover:bg-[#1E2530] hover:text-[#F43F5E] transition-colors"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#2A3240] px-2.5 py-1.5 text-xs font-medium text-[#C8D0DB] hover:bg-[#1E2530] transition-colors whitespace-nowrap"
                >
                  <Download className="h-3 w-3" />
                  <span>Exportar JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#2A3240] px-2.5 py-1.5 text-xs font-medium text-[#C8D0DB] hover:bg-[#1E2530] transition-colors whitespace-nowrap"
                >
                  <Upload className="h-3 w-3" />
                  <span>Importar JSON</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportJson}
                  className="hidden"
                />
              </div>

              {importFeedback && (
                <p className="text-[11px] text-[#F59E0B]">{importFeedback}</p>
              )}
            </div>
          </div>
        )}

        {activeTab === 'entities' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-[#9AA4B2]">
              <span>Entidades en el World</span>
              <span className="font-mono text-[#F0F3F7] tabular-nums">{hud.entityCount} total</span>
            </div>
            <div className="divide-y divide-[#222934] border-y border-[#262D38]">
              {hud.entities.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#7C8696]">
                  No hay entidades activas. Pulsa Jugar o genera una nueva.
                </p>
              ) : (
                hud.entities.map((ent) => (
                  <div key={ent.id} className="py-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[#F59E0B] tabular-nums">
                        #{ent.id}
                      </span>
                      <span className="font-medium text-[#E5E9F0] truncate">
                        {ent.role}
                      </span>
                      <span className="ml-auto font-mono text-[11px] text-[#7C8696] tabular-nums">
                        {ent.x !== undefined && ent.y !== undefined ? `${ent.x},${ent.y}` : ent.extra ?? '—'}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-[#7C8696] truncate">
                      {ent.components.join(' · ')}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === 'snapshots' && (
          <div className="space-y-4">
            <p className="text-xs leading-relaxed text-[#9AA4B2]">
              Captura el estado exacto del <span className="font-mono text-[#D1D8E0]">World</span> ECS usando{' '}
              <span className="font-mono text-[#D1D8E0]">SnapshotSerializer</span> y restáuralo al instante con rollback determinista.
            </p>
            <button
              type="button"
              onClick={onSaveSnapshot}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#F59E0B] px-3 py-2 text-xs font-semibold text-[#0E1116] hover:bg-[#FBBF24] transition-colors"
            >
              <Camera className="h-3.5 w-3.5" />
              <span>Capturar snapshot actual</span>
            </button>

            {gameSnapshots.length === 0 ? (
              <div className="rounded-md border border-dashed border-[#2C3545] py-8 px-4 text-center">
                <p className="text-xs text-[#9AA4B2]">
                  Aún no hay snapshots guardados para {meta.name}.
                </p>
                <p className="mt-1 text-[11px] text-[#6D7787]">
                  Guarda uno durante la partida para probar la restauración.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#222934] border-y border-[#262D38]">
                {gameSnapshots.map((snap) => (
                  <div key={snap.id} className="py-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#F0F3F7] truncate">
                          {snap.label}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-[#7C8696] tabular-nums">
                          Tick {snap.tick} · {snap.entityCount} ent. · {snap.hash}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteSnapshot(snap.id)}
                        aria-label={`Eliminar ${snap.label}`}
                        className="rounded p-1 text-[#7C8696] hover:bg-[#1E2530] hover:text-[#F43F5E] transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRestoreSnapshot(snap)}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-[#2A3240] px-2.5 py-1.5 text-xs font-medium text-[#D1D8E0] hover:bg-[#1F2733] hover:text-[#F59E0B] transition-colors"
                    >
                      <History className="h-3.5 w-3.5" />
                      <span>Restaurar estado</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
