import { useState } from 'react';
import { Play, Volume2, VolumeX } from 'lucide-react';
import {
  SFX_RECIPES,
  arcadeSynth,
  type SfxName,
} from '../engine/soundSynth';

interface AudioViewProps {
  muted: boolean;
  onToggleMute: () => void;
}

export function AudioView({ muted, onToggleMute }: AudioViewProps) {
  const [volume, setVolume] = useState(arcadeSynth.getVolume());
  const [lastPlayed, setLastPlayed] = useState<SfxName | null>(null);

  const handleVolumeChange = (next: number) => {
    setVolume(next);
    arcadeSynth.setVolume(next);
  };

  const triggerSfx = (name: SfxName) => {
    if (muted) onToggleMute();
    arcadeSynth.play(name);
    setLastPlayed(name);
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#262D38] pb-5">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#F0F3F7]">
              Sintetizador de efectos arcade
            </h2>
            <p className="mt-1 text-sm text-[#9AA4B2]">
              Prueba los sonidos procedurales conectados al bus de eventos{' '}
              <span className="font-mono text-[#D1D8E0]">eventBus.emit(&quot;PlaySFX&quot;, &#123; name &#125;)</span>{' '}
              de Tiny Aster.
            </p>
          </div>

          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2.5 text-xs text-[#9AA4B2]">
              <span>Volumen</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={volume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                className="studio-slider w-24"
              />
              <span className="font-mono text-[#F0F3F7] w-8 text-right tabular-nums">
                {Math.round(volume * 100)}%
              </span>
            </label>

            <button
              type="button"
              onClick={onToggleMute}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#2A3240] px-3 py-2 text-xs font-medium text-[#D1D8E0] hover:bg-[#1E2530] transition-colors whitespace-nowrap shrink-0"
            >
              {muted ? <VolumeX className="h-3.5 w-3.5 text-[#F43F5E]" /> : <Volume2 className="h-3.5 w-3.5" />}
              <span>{muted ? 'Silenciado' : 'Activo'}</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-[#262D38] bg-[#12161D]">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#262D38] text-xs font-medium text-[#7C8696]">
                <th className="py-3 px-4">Efecto</th>
                <th className="py-3 px-4 hidden sm:table-cell">Evento</th>
                <th className="py-3 px-4 hidden md:table-cell">Onda</th>
                <th className="py-3 px-4 text-right hidden sm:table-cell">Frecuencia</th>
                <th className="py-3 px-4 text-right">Duración</th>
                <th className="py-3 px-4 text-right">Probar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2530]">
              {SFX_RECIPES.map((r) => {
                const isLast = lastPlayed === r.name;
                return (
                  <tr
                    key={r.name}
                    className={`transition-colors hover:bg-[#181E27] ${isLast ? 'bg-[#19202B]' : ''}`}
                  >
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#F0F3F7]">{r.label}</div>
                      <div className="text-xs text-[#7C8696]">{r.description}</div>
                    </td>
                    <td className="py-3 px-4 hidden sm:table-cell font-mono text-xs text-[#F59E0B]">
                      {r.name}
                    </td>
                    <td className="py-3 px-4 hidden md:table-cell font-mono text-xs text-[#9AA4B2]">
                      {r.noise ? 'ruido + ' : ''}
                      {r.waveform}
                    </td>
                    <td className="py-3 px-4 text-right hidden sm:table-cell font-mono text-xs text-[#C2CBD6] tabular-nums">
                      {r.freqStart} → {r.freqEnd} Hz
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-[#C2CBD6] tabular-nums">
                      {Math.round(r.duration * 1000)} ms
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => triggerSfx(r.name)}
                        aria-label={`Reproducir ${r.label}`}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#2A3240] bg-[#1A202A] px-2.5 py-1.5 text-xs font-medium text-[#F0F3F7] hover:border-[#F59E0B] hover:text-[#F59E0B] transition-colors whitespace-nowrap shrink-0"
                      >
                        <Play className="h-3 w-3" />
                        <span>Sonar</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
