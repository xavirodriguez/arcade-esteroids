import { useMemo, useState } from 'react';
import { Copy, Check, Download } from 'lucide-react';
import {
  GAME_ORDER,
  GAME_TEMPLATES,
  type GameId,
} from '../engine/types';
import { generateGameBlueprint } from '../engine/codeGenerator';

interface CodeViewProps {
  activeGame: GameId;
  onSelectGame: (id: GameId) => void;
  configByGame: Record<GameId, Record<string, number>>;
  seedByGame: Record<GameId, number>;
}

export function CodeView({
  activeGame,
  onSelectGame,
  configByGame,
  seedByGame,
}: CodeViewProps) {
  const [copied, setCopied] = useState(false);

  const code = useMemo(
    () =>
      generateGameBlueprint(
        activeGame,
        configByGame[activeGame] ?? GAME_TEMPLATES[activeGame].defaultConfig,
        seedByGame[activeGame] ?? 4201,
      ),
    [activeGame, configByGame, seedByGame],
  );

  const filename = `${GAME_TEMPLATES[activeGame].name.replace(/\s+/g, '')}Game.ts`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([code], { type: 'text/typescript;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#262D38] pb-5">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#F0F3F7]">
              Código generado para Tiny Aster
            </h2>
            <p className="mt-1 text-sm text-[#9AA4B2]">
              Incluye tu configuración actual del estudio y la semilla determinista lista para copiar o descargar en <span className="font-mono text-[#D1D8E0]">src/games/</span>.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#2A3240] px-3.5 py-2 text-xs font-medium text-[#D1D8E0] hover:bg-[#1E2530] transition-colors whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-[#10B981]" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Copiado' : 'Copiar código'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#F59E0B] px-3.5 py-2 text-xs font-semibold text-[#0E1116] hover:bg-[#FBBF24] transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Descargar {filename}</span>
            </button>
          </div>
        </div>

        {/* Game switcher segmented buttons */}
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#12161D] p-1.5 border border-[#262D38]">
          {GAME_ORDER.map((id) => {
            const active = activeGame === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectGame(id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#1F2733] text-[#F59E0B]'
                    : 'text-[#9AA4B2] hover:text-[#F0F3F7]'
                }`}
              >
                {GAME_TEMPLATES[id].name}
              </button>
            );
          })}
        </div>

        <div className="overflow-hidden rounded-lg border border-[#262D38] bg-[#0B0E13]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262D38] bg-[#12161D] px-4 py-2 text-xs text-[#9AA4B2]">
            <span className="font-mono">{GAME_TEMPLATES[activeGame].repoFolder} → {filename}</span>
            <span>@tiny-aster/core · @tiny-aster/renderer-canvas</span>
          </div>
          <pre className="overflow-x-auto p-5 font-mono text-[13px] leading-relaxed text-[#D8DEE9]">
            <code>{code}</code>
          </pre>
        </div>
      </div>
    </div>
  );
}
