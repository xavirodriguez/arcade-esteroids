export type SfxName =
  | 'laser'
  | 'bounce'
  | 'hit'
  | 'punch'
  | 'heavy'
  | 'kick'
  | 'ko'
  | 'pickup'
  | 'go'
  | 'explosion'
  | 'score'
  | 'powerup'
  | 'hurt'
  | 'start'
  | 'pause'
  | 'gameover'
  | 'victory'
  | 'hoof'
  | 'whinny'
  | 'crash'
  | 'gong'
  | 'flap'
  | 'hop';

export interface SfxRecipe {
  name: SfxName;
  label: string;
  description: string;
  waveform: OscillatorType;
  freqStart: number;
  freqEnd: number;
  duration: number;
  gain: number;
  noise?: boolean;
}

export const SFX_RECIPES: SfxRecipe[] = [
  { name: 'hoof', label: 'Galope', description: 'Pisada rítmica de caballo sobre piedra', waveform: 'triangle', freqStart: 145, freqEnd: 55, duration: 0.055, gain: 0.1, noise: true },
  { name: 'whinny', label: 'Espolear / Relincho', description: 'Impulso veloz del corcel samurái', waveform: 'sawtooth', freqStart: 420, freqEnd: 880, duration: 0.24, gain: 0.11 },
  { name: 'crash', label: 'Choque carreta', description: 'Golpe de madera y mercancía al esquivar mal', waveform: 'sawtooth', freqStart: 165, freqEnd: 34, duration: 0.3, gain: 0.18, noise: true },
  { name: 'gong', label: 'Gong Torii', description: 'Campanada al cruzar un portal torii', waveform: 'sine', freqStart: 220, freqEnd: 196, duration: 0.52, gain: 0.15 },
  { name: 'flap', label: 'Aleteo', description: 'Impulso corto ascendente para Flappy Bird', waveform: 'triangle', freqStart: 260, freqEnd: 520, duration: 0.09, gain: 0.11 },
  { name: 'hop', label: 'Salto rana', description: 'Salto breve de cuadrícula para Frogger', waveform: 'square', freqStart: 280, freqEnd: 480, duration: 0.07, gain: 0.09 },
  { name: 'punch', label: 'Puñetazo', description: 'Golpe seco de jab o cross arcade', waveform: 'square', freqStart: 220, freqEnd: 58, duration: 0.085, gain: 0.14, noise: true },
  { name: 'heavy', label: 'Golpe fuerte', description: 'Uppercut o impacto de tubería con peso', waveform: 'sawtooth', freqStart: 170, freqEnd: 38, duration: 0.19, gain: 0.18, noise: true },
  { name: 'kick', label: 'Patada / Giro', description: 'Barrido rápido o patada voladora', waveform: 'triangle', freqStart: 360, freqEnd: 110, duration: 0.12, gain: 0.13, noise: true },
  { name: 'ko', label: 'KO Enemigo', description: 'Impacto final y caída al suelo', waveform: 'sawtooth', freqStart: 140, freqEnd: 32, duration: 0.36, gain: 0.18, noise: true },
  { name: 'pickup', label: 'Botín / Comida', description: 'Recoger pollo asado, tubería o dinero', waveform: 'triangle', freqStart: 520, freqEnd: 1180, duration: 0.22, gain: 0.13 },
  { name: 'go', label: 'Avanza (GO)', description: 'Señal clásica de zona despejada', waveform: 'square', freqStart: 587, freqEnd: 880, duration: 0.18, gain: 0.12 },
  { name: 'laser', label: 'Láser', description: 'Pulso descendente rápido de nave', waveform: 'sawtooth', freqStart: 920, freqEnd: 180, duration: 0.11, gain: 0.11 },
  { name: 'bounce', label: 'Rebote', description: 'Impacto seco de bola en paleta o pared', waveform: 'triangle', freqStart: 420, freqEnd: 260, duration: 0.06, gain: 0.14 },
  { name: 'hit', label: 'Impacto', description: 'Golpe metálico sobre bloque o enemigo', waveform: 'square', freqStart: 320, freqEnd: 120, duration: 0.09, gain: 0.1 },
  { name: 'explosion', label: 'Explosión', description: 'Ráfaga de ruido blanco filtrado', waveform: 'sawtooth', freqStart: 180, freqEnd: 42, duration: 0.34, gain: 0.16, noise: true },
  { name: 'score', label: 'Punto', description: 'Acorde ascendente de puntuación', waveform: 'square', freqStart: 523, freqEnd: 784, duration: 0.15, gain: 0.11 },
  { name: 'powerup', label: 'Bonus', description: 'Arpegio brillante al recoger mejora', waveform: 'triangle', freqStart: 440, freqEnd: 1046, duration: 0.24, gain: 0.13 },
  { name: 'hurt', label: 'Daño', description: 'Alarma grave al perder una vida', waveform: 'sawtooth', freqStart: 220, freqEnd: 65, duration: 0.28, gain: 0.14, noise: true },
  { name: 'start', label: 'Inicio', description: 'Señal de arranque de partida', waveform: 'triangle', freqStart: 330, freqEnd: 660, duration: 0.22, gain: 0.12 },
  { name: 'pause', label: 'Pausa', description: 'Tono breve al pausar simulación', waveform: 'sine', freqStart: 480, freqEnd: 320, duration: 0.1, gain: 0.1 },
  { name: 'victory', label: 'Victoria', description: 'Fanfarria corta al completar nivel', waveform: 'triangle', freqStart: 523, freqEnd: 1046, duration: 0.42, gain: 0.14 },
  { name: 'gameover', label: 'Fin de partida', description: 'Descenso cromático retro', waveform: 'sawtooth', freqStart: 280, freqEnd: 92, duration: 0.48, gain: 0.12 },
];

class ArcadeSynth {
  private ctx: AudioContext | null = null;
  private muted = false;
  private volume = 0.7;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
  }

  public getVolume(): number {
    return this.volume;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public play(name: SfxName, custom?: Partial<SfxRecipe>): void {
    if (this.muted || this.volume <= 0.001) return;
    const base = SFX_RECIPES.find((r) => r.name === name);
    if (!base) return;
    const recipe = custom ? { ...base, ...custom } : base;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const peakGain = recipe.gain * this.volume;

    // Slight natural pitch variation (±5%) for arcade feel
    const jitter = 0.95 + Math.random() * 0.1;

    if (recipe.noise) {
      const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * recipe.duration));
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.max(120, recipe.freqStart * 4), now);
      filter.frequency.exponentialRampToValueAtTime(Math.max(60, recipe.freqEnd * 2), now + recipe.duration);

      const gainNode = ctx.createGain();
      gainNode.gain.setValueAtTime(peakGain, now);
      gainNode.gain.exponentialRampToValueAtTime(0.0008, now + recipe.duration);

      noise.connect(filter);
      filter.connect(gainNode);
      gainNode.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + recipe.duration);
    }

    const osc = ctx.createOscillator();
    osc.type = recipe.waveform;
    osc.frequency.setValueAtTime(Math.max(30, recipe.freqStart * jitter), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, recipe.freqEnd * jitter), now + recipe.duration);

    const gainNode = ctx.createGain();
    gainNode.gain.setValueAtTime(peakGain * 0.9, now);
    gainNode.gain.exponentialRampToValueAtTime(0.0008, now + recipe.duration);

    osc.connect(gainNode);
    gainNode.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + recipe.duration);
  }
}

export const arcadeSynth = new ArcadeSynth();
