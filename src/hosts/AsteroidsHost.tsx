import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Flame,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  SnapshotSerializer,
  hashWorldSnapshot,
  type IAudioPlayer,
  type WorldSnapshot,
} from '@tiny-aster/core';
import { CanvasRenderer } from '@tiny-aster/renderer-canvas';
import { AsteroidsGame } from '../games/asteroids/AsteroidsGame';
import { registerAsteroidsVisuals } from '../games/asteroids/rendering/AsteroidsCanvasVisuals';
import type { AsteroidsComponentRegistry } from '../games/asteroids/types/components';
import type { AsteroidsStateSnapshot } from '../games/asteroids/types/state';

class HostWebAudioPlayer implements IAudioPlayer {
  private ctx: AudioContext | null = null;
  private masterVolume = 0.7;
  private sfxVolume = 0.85;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public async loadSFX(): Promise<void> {}
  public playBGM(): void {}
  public stopBGM(): void {}
  public pauseBGM(): void {}
  public setMasterVolume(v: number): void { this.masterVolume = Math.max(0, Math.min(1, v)); }
  public setSFXVolume(v: number): void { this.sfxVolume = Math.max(0, Math.min(1, v)); }
  public setBGMVolume(): void {}
  public playSpatialSFX(id: string): void { this.playSFX(id); }

  public playSFX(id: string, options?: { volume?: number; pitchRange?: number }): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const vol = (options?.volume ?? 0.5) * this.masterVolume * this.sfxVolume * 0.2;
    const jitter = options?.pitchRange ? 1 + (((Math.floor(now * 1000) % 17) - 8) / 8) * options.pitchRange : 1;

    switch (id) {
      case 'laser':
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(760 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(170, now + 0.09);
        gain.gain.setValueAtTime(vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        break;
      case 'enemy_laser':
        osc.type = 'square';
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.14);
        gain.gain.setValueAtTime(vol * 0.7, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        break;
      case 'explosion':
      case 'player_hit':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(id === 'player_hit' ? 160 : 120 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(32, now + 0.28);
        gain.gain.setValueAtTime(vol * 1.4, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        break;
      case 'pickup':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(540, now);
        osc.frequency.exponentialRampToValueAtTime(980, now + 0.12);
        gain.gain.setValueAtTime(vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        break;
      case 'hyperspace':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(1180, now + 0.18);
        gain.gain.setValueAtTime(vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        break;
      case 'wave_clear':
      case 'victory':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.setValueAtTime(554, now + 0.08);
        osc.frequency.setValueAtTime(660, now + 0.16);
        gain.gain.setValueAtTime(vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        break;
      default:
        osc.type = 'sine';
        osc.frequency.setValueAtTime(320 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.08);
        gain.gain.setValueAtTime(vol * 0.75, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        break;
    }

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

type UiShellState = 'title' | 'playing' | 'paused' | 'gameover';

const INITIAL_HUD: AsteroidsStateSnapshot = {
  phase: 'playing',
  score: 0,
  bestScore: 0,
  lives: 3,
  maxLives: 3,
  level: 1,
  maxLevels: 10,
  levelName: 'Cinturón Exterior',
  biome: 'deep-indigo',
  combo: 0,
  multiplier: 1,
  shieldEnergy: 100,
  shieldMax: 100,
  shieldActive: false,
  hyperspaceCooldown: 0,
  asteroidsRemaining: 4,
  asteroidsDestroyed: 0,
  saucersDestroyed: 0,
  shardsCollected: 0,
  elapsedTime: 0,
  tick: 0,
  entityCount: 0,
  isVictory: false,
  isGameOver: false,
};

interface SavedSnapshot {
  snapshot: WorldSnapshot;
  hash: string;
  tick: number;
  score: number;
}

export interface AsteroidsHostProps {
  seed?: number;
  muted: boolean;
  onToggleMute: () => void;
}

export function AsteroidsHost({ seed = 7, muted, onToggleMute }: AsteroidsHostProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameRef = useRef<AsteroidsGame | null>(null);
  const audioRef = useRef<HostWebAudioPlayer | null>(null);
  const rendererRef = useRef<CanvasRenderer<AsteroidsComponentRegistry> | null>(null);
  const shellStateRef = useRef<UiShellState>('title');

  const [shellState, setShellState] = useState<UiShellState>('title');
  const [hud, setHud] = useState<AsteroidsStateSnapshot>(INITIAL_HUD);
  const [savedSnapshot, setSavedSnapshot] = useState<SavedSnapshot | null>(null);
  const [currentHash, setCurrentHash] = useState<string>('—');

  const setShell = useCallback((next: UiShellState) => {
    shellStateRef.current = next;
    setShellState(next);
    document.body.dataset.state = next;
  }, []);

  useEffect(() => {
    audioRef.current?.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const audio = new HostWebAudioPlayer();
    audio.setMuted(muted);
    audioRef.current = audio;

    const renderer = new CanvasRenderer<AsteroidsComponentRegistry>();
    registerAsteroidsVisuals(renderer);
    rendererRef.current = renderer;

    const game = new AsteroidsGame({
      seed,
      audio,
      canvas,
      headless: false,
      manualLoop: false,
    });
    gameRef.current = game;

    const autostart =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('autostart') === '1';

    let disposed = false;
    let unsubscribeRender: (() => void) | null = null;

    void game.init().then(() => {
      if (disposed) {
        game.destroy();
        return;
      }
      renderer.render(game.getWorld(), ctx);
      unsubscribeRender = game.getGameLoop().subscribeRender(() => {
        if (!disposed) {
          renderer.render(game.getWorld(), ctx);
        }
      });

      if (autostart) {
        game.resume();
        setShell('playing');
      } else {
        game.pause();
        setShell('title');
      }
      setHud(game.getGameState());
    });

    const hudTimer = window.setInterval(() => {
      const g = gameRef.current;
      if (!g) return;
      const s = g.getGameState();
      setHud(s);
      if (shellStateRef.current === 'playing' && (s.isGameOver || s.isVictory)) {
        setShell('gameover');
        g.pause();
      }
    }, 100);

    return () => {
      disposed = true;
      window.clearInterval(hudTimer);
      unsubscribeRender?.();
      game.destroy();
      gameRef.current = null;
      audioRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed]);

  const handleStart = useCallback(() => {
    const game = gameRef.current;
    if (!game) return;
    (document.activeElement as HTMLElement | null)?.blur();
    game.getTouchInput().reset();
    game.resume();
    setShell('playing');
    setHud(game.getGameState());
    canvasRef.current?.focus();
  }, [setShell]);

  const handlePauseToggle = useCallback(() => {
    const game = gameRef.current;
    if (!game) return;
    if (shellStateRef.current === 'playing') {
      game.pause();
      game.getTouchInput().reset();
      setShell('paused');
    } else if (shellStateRef.current === 'paused') {
      game.resume();
      setShell('playing');
      canvasRef.current?.focus();
    }
  }, [setShell]);

  const handleRestart = useCallback(() => {
    const game = gameRef.current;
    if (!game) return;
    (document.activeElement as HTMLElement | null)?.blur();
    game.getTouchInput().reset();
    void game.restart(seed).then(() => {
      game.resume();
      setShell('playing');
      setHud(game.getGameState());
      setCurrentHash('—');
      canvasRef.current?.focus();
    });
  }, [seed, setShell]);

  const handleSaveSnapshot = useCallback(() => {
    const game = gameRef.current;
    if (!game) return;
    const snapshot = SnapshotSerializer.snapshot(game.getWorld());
    const hash = hashWorldSnapshot(snapshot);
    const state = game.getGameState();
    setSavedSnapshot({ snapshot, hash, tick: state.tick, score: state.score });
    setCurrentHash(hash);
  }, []);

  const handleRestoreSnapshot = useCallback(() => {
    const game = gameRef.current;
    if (!game || !savedSnapshot) return;
    game.restore(savedSnapshot.snapshot);
    const nextHash = hashWorldSnapshot(SnapshotSerializer.snapshot(game.getWorld()));
    setCurrentHash(nextHash);
    setHud(game.getGameState());
  }, [savedSnapshot]);

  // Keyboard bindings bridged strictly to TouchInputState
  useEffect(() => {
    const setBtn = (name: string, down: boolean) => {
      gameRef.current?.getTouchInput().setButton(name, down);
    };

    const keyToButton: Record<string, string> = {
      ArrowLeft: 'left',
      KeyA: 'left',
      ArrowRight: 'right',
      KeyD: 'right',
      ArrowUp: 'thrust',
      KeyW: 'thrust',
      ArrowDown: 'brake',
      KeyS: 'brake',
      Space: 'fire',
      KeyJ: 'fire',
      ShiftLeft: 'shield',
      ShiftRight: 'shield',
      KeyE: 'shield',
      KeyK: 'shield',
      KeyX: 'hyperspace',
      KeyH: 'hyperspace',
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }

      if (e.code in keyToButton) {
        e.preventDefault();
      }

      if (shellStateRef.current === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        handleStart();
        return;
      }

      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (shellStateRef.current === 'playing' || shellStateRef.current === 'paused') {
          e.preventDefault();
          handlePauseToggle();
        }
        return;
      }

      if (e.code === 'KeyR' && shellStateRef.current !== 'title') {
        handleRestart();
        return;
      }

      if (e.code === 'KeyM') {
        onToggleMute();
        return;
      }

      const btn = keyToButton[e.code];
      if (btn && shellStateRef.current === 'playing') {
        setBtn(btn, true);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const btn = keyToButton[e.code];
      if (btn) setBtn(btn, false);
    };

    const clearAll = () => {
      gameRef.current?.getTouchInput().reset();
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
  }, [handlePauseToggle, handleRestart, handleStart, onToggleMute]);

  const holdBtn = (btn: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      gameRef.current?.getTouchInput().setButton(btn, true);
    },
    onPointerUp: () => gameRef.current?.getTouchInput().setButton(btn, false),
    onPointerLeave: () => gameRef.current?.getTouchInput().setButton(btn, false),
    onPointerCancel: () => gameRef.current?.getTouchInput().setButton(btn, false),
  });

  const shieldPct = Math.round((hud.shieldEnergy / Math.max(1, hud.shieldMax)) * 100);

  return (
    <main className="flex min-h-0 flex-1 flex-col p-4 lg:p-6 overflow-y-auto">
      {/* Compact top readout strip */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#9AA4B2]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>
            Puntos{' '}
            <strong className="ml-1 font-mono text-base font-bold text-[#F0F3F7] tabular-nums">
              {Math.round(hud.score)}
            </strong>
          </span>
          <span aria-hidden="true" className="text-[#364152]">·</span>
          <span>
            Nivel{' '}
            <strong className="ml-1 font-mono text-sm font-semibold text-[#38BDF8] tabular-nums">
              {hud.level}/{hud.maxLevels} · {hud.levelName}
            </strong>
          </span>
          <span aria-hidden="true" className="text-[#364152]">·</span>
          <span>
            Vidas{' '}
            <strong className="ml-1 font-mono text-sm font-semibold text-[#F0F3F7] tabular-nums">
              {hud.lives}/{hud.maxLives}
            </strong>
          </span>
          {hud.multiplier > 1 && (
            <>
              <span aria-hidden="true" className="text-[#364152]">·</span>
              <span className="font-mono font-semibold text-[#F59E0B] tabular-nums">
                x{hud.multiplier}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-3 font-mono text-[11px] text-[#7C8696] tabular-nums">
          <span>Seed {seed}</span>
          <span>·</span>
          <span>Tick {hud.tick}</span>
          <span>·</span>
          <span>{hud.entityCount} ent.</span>
          <button
            type="button"
            tabIndex={-1}
            aria-label={muted ? 'Activar sonido' : 'Silenciar'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#2A3240] text-[#CBD5E1] hover:bg-[#1F2733]"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label={shellState === 'paused' ? 'Reanudar' : 'Pausar'}
            onClick={(e) => {
              e.currentTarget.blur();
              handlePauseToggle();
            }}
            disabled={shellState === 'title' || shellState === 'gameover'}
            className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#2A3240] text-[#CBD5E1] hover:bg-[#1F2733] disabled:opacity-40"
          >
            {shellState === 'paused' ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Live CanvasRenderer viewport */}
      <div className="flex flex-1 min-h-[260px] items-center justify-center">
        <div className="relative w-full max-w-[920px] aspect-[800/540] rounded-lg border border-[#263244] bg-[#060913] overflow-hidden">
          <canvas
            ref={canvasRef}
            data-testid="portable-asteroids-canvas"
            width={800}
            height={540}
            tabIndex={0}
            aria-label="Lienzo de Asteroids ECS portátil"
            className="block h-full w-full touch-none select-none outline-none"
          />

          {/* In-world shield meter (playing only) */}
          {shellState === 'playing' && (
            <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-3 text-[11px] font-mono text-[#CBD5E1]">
              <div className="flex items-center gap-1.5 rounded bg-[#060913]/80 px-2.5 py-1 border border-[#38BDF8]/35">
                <Shield className="h-3.5 w-3.5 text-[#38BDF8]" />
                <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[#1E293B]">
                  <div
                    className="h-full bg-[#38BDF8] transition-[width] duration-75"
                    style={{ width: `${shieldPct}%` }}
                  />
                </div>
                <span className="tabular-nums w-8 text-right">{shieldPct}%</span>
              </div>
              <div className="flex items-center gap-1.5 rounded bg-[#060913]/80 px-2.5 py-1 border border-[#2A3240]">
                <Sparkles className="h-3.5 w-3.5 text-[#F59E0B]" />
                <span className="tabular-nums">
                  {hud.hyperspaceCooldown <= 0 ? 'SALTO LISTO' : `${hud.hyperspaceCooldown.toFixed(1)}s`}
                </span>
              </div>
            </div>
          )}

          {/* Wave clear banner */}
          {shellState === 'playing' && hud.phase === 'wave_clear' && (
            <div className="pointer-events-none absolute inset-x-0 top-6 flex justify-center">
              <div className="rounded border border-[#38BDF8]/50 bg-[#060913]/85 px-5 py-2 text-center">
                <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#38BDF8]">
                  Sector despejado
                </div>
                <div className="font-display text-xl font-bold text-[#F8FAFC]">
                  Nivel {hud.level} completado
                </div>
              </div>
            </div>
          )}

          {/* Title overlay */}
          {shellState === 'title' && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-[#060913]/45 px-6 text-center">
              <svg
                viewBox="0 0 360 74"
                className="w-72 sm:w-80 drop-shadow-[0_4px_18px_rgba(56,189,248,0.35)]"
                aria-hidden="true"
              >
                <polygon
                  points="18,37 44,19 36,37 44,55"
                  fill="#F8FAFC"
                  stroke="#38BDF8"
                  strokeWidth="2.5"
                />
                <text
                  x="60"
                  y="49"
                  fill="#F8FAFC"
                  fontFamily="system-ui, sans-serif"
                  fontWeight="800"
                  fontSize="40"
                  letterSpacing="4"
                >
                  ASTEROIDS
                </text>
              </svg>
              <p className="mt-1 text-xs font-mono uppercase tracking-[0.24em] text-[#7DD3FC]">
                10 sectores · Tiny Aster ECS
              </p>
              <button
                type="button"
                data-start="true"
                onClick={handleStart}
                className="pointer-events-auto mt-6 inline-flex items-center gap-2 rounded-md bg-[#38BDF8] px-7 py-2.5 text-sm font-bold text-[#060913] hover:bg-[#7DD3FC] transition-colors cursor-pointer"
              >
                <Play className="h-4 w-4" />
                <span>Empezar partida</span>
              </button>
              <p className="mt-6 text-[11px] font-mono text-[#94A3B8]">
                A/D Girar · W Impulso · S Freno · Espacio Disparo · Shift Escudo · X Salto · P Pausa
              </p>
            </div>
          )}

          {/* Pause modal */}
          {shellState === 'paused' && (
            <div className="absolute inset-0 flex items-center justify-center bg-[#060913]/75 px-4">
              <div className="w-full max-w-xs rounded-lg border border-[#334155] bg-[#0F172A] p-6 text-center">
                <h2 className="font-display text-2xl font-bold text-[#F8FAFC]">En pausa</h2>
                <p className="mt-1 font-mono text-xs text-[#94A3B8] tabular-nums">
                  Nivel {hud.level}/{hud.maxLevels} · Tick {hud.tick}
                </p>
                <div className="mt-5 flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={handlePauseToggle}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#38BDF8] px-4 py-2 text-sm font-bold text-[#060913] hover:bg-[#7DD3FC]"
                  >
                    <Play className="h-4 w-4" />
                    <span>Reanudar</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRestart}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-[#334155] px-4 py-2 text-sm font-medium text-[#E2E8F0] hover:bg-[#1E293B]"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Reiniciar</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Victory / Game Over modal */}
          {shellState === 'gameover' && (
            <div className="absolute inset-0 flex items-center justify-center bg-[#060913]/80 px-4">
              <div className="w-full max-w-sm rounded-lg border border-[#334155] bg-[#0F172A] p-6 text-center">
                <h2 className="font-display text-2xl font-bold text-[#F8FAFC]">
                  {hud.isVictory ? 'Victoria' : 'Fin de partida'}
                </h2>
                <div className="mt-4 grid grid-cols-3 gap-2 border-y border-[#1E293B] py-3">
                  <div>
                    <div className="text-[11px] text-[#94A3B8]">Puntos</div>
                    <div className="mt-0.5 font-mono text-lg font-bold text-[#F8FAFC] tabular-nums">
                      {Math.round(hud.score)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#94A3B8]">Nivel</div>
                    <div className="mt-0.5 font-mono text-lg font-bold text-[#38BDF8] tabular-nums">
                      {hud.level}/{hud.maxLevels}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#94A3B8]">Rocas</div>
                    <div className="mt-0.5 font-mono text-lg font-bold text-[#F59E0B] tabular-nums">
                      {hud.asteroidsDestroyed}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  data-start="true"
                  onClick={handleRestart}
                  className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#38BDF8] px-4 py-2.5 text-sm font-bold text-[#060913] hover:bg-[#7DD3FC]"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Jugar de nuevo</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Snapshot verification toolbar */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#94A3B8]">
        <div className="font-mono text-[11px] tabular-nums">
          Hash: <span className="text-[#CBD5E1]">{currentHash}</span>
          {savedSnapshot && (
            <span className="ml-3 text-[#7C8696]">
              (Guardado tick {savedSnapshot.tick} · {savedSnapshot.hash})
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSaveSnapshot}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#2A3240] px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] hover:bg-[#1E2530]"
          >
            <Camera className="h-3.5 w-3.5" />
            <span>Snapshot</span>
          </button>
          <button
            type="button"
            onClick={handleRestoreSnapshot}
            disabled={!savedSnapshot}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#2A3240] px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] hover:bg-[#1E2530] disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Restaurar</span>
          </button>
        </div>
      </div>

      {/* Compact touch controls (mobile only) */}
      <div className="mt-3 flex md:hidden items-center justify-between gap-2 border-t border-[#262D38] pt-3">
        <div className="flex items-center gap-1.5">
          <button type="button" aria-label="Girar izquierda" {...holdBtn('left')} className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-[#2A3240] bg-[#161B22] text-[#F0F3F7]">
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button type="button" aria-label="Impulso" {...holdBtn('thrust')} className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-[#2A3240] bg-[#161B22] text-[#F0F3F7]">
            <ChevronUp className="h-5 w-5" />
          </button>
          <button type="button" aria-label="Girar derecha" {...holdBtn('right')} className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-[#2A3240] bg-[#161B22] text-[#F0F3F7]">
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
        <div className="flex items-center gap-1.5">
          <button type="button" aria-label="Escudo" {...holdBtn('shield')} className="inline-flex h-11 items-center rounded-md border border-[#38BDF8]/50 bg-[#161B22] px-3 text-xs font-semibold text-[#38BDF8]">
            Escudo
          </button>
          <button type="button" aria-label="Disparar" {...holdBtn('fire')} className="inline-flex h-11 items-center gap-1 rounded-md bg-[#38BDF8] px-4 text-xs font-bold text-[#060913]">
            <Flame className="h-4 w-4" />
            <span>Fuego</span>
          </button>
        </div>
      </div>
    </main>
  );
}
