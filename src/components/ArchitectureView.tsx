import { ArrowUpRight } from 'lucide-react';

const PACKAGES = [
  {
    name: '@tiny-aster/core',
    role: 'Núcleo ECS determinista',
    detail: 'Gestiona World, EntityBuilder, Component, System, EventBus, gameplayRandom y SnapshotSerializer / SnapshotRestore.',
  },
  {
    name: '@tiny-aster/renderer-canvas',
    role: 'Adaptador de render 2D',
    detail: 'Implementa CanvasRenderer y dibujantes de formas/sprites desacoplados de la lógica de simulación.',
  },
  {
    name: '@tiny-aster/gameplay-kit',
    role: 'Sistemas reutilizables',
    detail: 'Capas de colisión, combate, oleadas, power-ups, logros y mutadores para acelerar nuevos títulos.',
  },
];

const WORKFLOW_STEPS = [
  {
    title: '01. Definir componentes y estado',
    body: 'Modela cada objeto del juego (nave, enemigo, proyectil, puntuación) como entidades con componentes serializables planos en World.',
  },
  {
    title: '02. Usar aleatoriedad con semilla',
    body: 'Sustituye Math.random() por world.gameplayRandom para que cada partida pueda reproducirse o restaurarse exactamente.',
  },
  {
    title: '03. Emitir sonido por EventBus',
    body: 'Desacopla los sistemas de audio emitiendo eventBus.emit("PlaySFX", { name }) para mantener el núcleo portable.',
  },
  {
    title: '04. Guardar y restaurar snapshots',
    body: 'Llama a SnapshotSerializer.snapshot(world) y SnapshotRestore.restore(world, snapshot) para rollback, depuración o replays.',
  },
];

export function ArchitectureView() {
  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-8">
      <div className="mx-auto max-w-4xl space-y-8">
        <div className="border-b border-[#262D38] pb-5">
          <h2 className="font-display text-2xl font-semibold text-[#F0F3F7]">
            Arquitectura de Tiny Aster (ArcadeGames)
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[#9AA4B2]">
            Este estudio integra directamente los paquetes sin dependencias de{' '}
            <a
              href="https://github.com/xavirodriguez/ArcadeGames"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-0.5 text-[#F59E0B] hover:underline"
            >
              xavirodriguez/ArcadeGames
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>{' '}
            para que prototipes juegos 2D sobre el mismo motor ECS real.
          </p>
        </div>

        <section className="space-y-3">
          <h3 className="font-display text-lg font-semibold text-[#F0F3F7]">
            Paquetes integrados en este estudio
          </h3>
          <div className="divide-y divide-[#262D38] border-y border-[#262D38]">
            {PACKAGES.map((pkg) => (
              <div key={pkg.name} className="grid gap-2 py-4 sm:grid-cols-12 sm:items-baseline">
                <div className="sm:col-span-4 font-mono text-xs text-[#F59E0B]">
                  {pkg.name}
                </div>
                <div className="sm:col-span-3 text-sm font-medium text-[#F0F3F7]">
                  {pkg.role}
                </div>
                <div className="sm:col-span-5 text-sm text-[#9AA4B2] leading-relaxed">
                  {pkg.detail}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-4">
          <h3 className="font-display text-lg font-semibold text-[#F0F3F7]">
            Flujo recomendado para crear un nuevo juego
          </h3>
          <div className="grid gap-5 sm:grid-cols-2">
            {WORKFLOW_STEPS.map((step) => (
              <div
                key={step.title}
                className="rounded-lg border border-[#262D38] bg-[#12161D] p-5"
              >
                <h4 className="font-display text-base font-semibold text-[#F0F3F7]">
                  {step.title}
                </h4>
                <p className="mt-1.5 text-sm leading-relaxed text-[#9AA4B2]">
                  {step.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-3">
          <h3 className="font-display text-lg font-semibold text-[#F0F3F7]">
            Estructura en el repositorio original
          </h3>
          <pre className="overflow-x-auto rounded-lg border border-[#262D38] bg-[#0B0E13] p-5 font-mono text-xs leading-relaxed text-[#CBD5E1]">
{`ArcadeGames/
├── packages/
│   ├── core/              # ECS determinista, snapshots, replay, EventBus
│   ├── renderer-canvas/   # Renderizado 2D HTML5 Canvas
│   ├── renderer-skia/     # Renderizado nativo Skia (Expo / móvil)
│   ├── gameplay-kit/      # Combate, spawning, power-ups, colisiones
│   └── arcade-sound-kit/  # Generación offline de SFX WAV y manifiestos
└── src/games/
    ├── asteroids/         # Nave, física de inercia, división de rocas
    ├── pong/              # Paletas con spin, IA, red
    ├── arkanoid/          # Bloques, combos y bonus
    └── space-invaders/    # Oleadas, escudos y disparos telegrafiados`}
          </pre>
        </section>
      </div>
    </div>
  );
}
