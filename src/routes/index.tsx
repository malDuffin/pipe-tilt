import { createFileRoute, ClientOnly } from "@tanstack/react-router";
import { lazy, Suspense } from "react";

const PipeTiltGame = lazy(() =>
  import("@/components/game/PipeTiltGame").then((m) => ({
    default: m.PipeTiltGame,
  })),
);

export const Route = createFileRoute("/")({
  component: HomePage,
});

function HomePage() {
  return (
    <ClientOnly fallback={<BootScreen />}>
      <Suspense fallback={<BootScreen />}>
        <PipeTiltGame />
      </Suspense>
    </ClientOnly>
  );
}

function BootScreen() {
  return (
    <div className="game-shell flex items-center justify-center">
      <div className="liquid-glass px-8 py-6 text-center">
        <div className="font-[family-name:var(--font-display)] text-2xl font-bold mb-2">
          Pipe Tilt
        </div>
        <div className="text-sm text-[var(--color-muted)]">Loading…</div>
      </div>
    </div>
  );
}
