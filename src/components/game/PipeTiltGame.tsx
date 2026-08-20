import { GameCanvas } from "./Scene";
import { GameOverlay } from "@/components/ui/GameOverlay";

export function PipeTiltGame() {
  return (
    <div className="game-shell">
      <GameCanvas />
      <GameOverlay />
    </div>
  );
}
