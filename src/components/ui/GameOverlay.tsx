import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Coins,
  Hand,
  Headset,
  Heart,
  Keyboard,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  ScanFace,
  Smartphone,
  Shield,
  Sparkles,
  Trophy,
  Zap,
} from "lucide-react";
import { useGameStore } from "@/store/gameStore";
import { sfxGameOver, sfxStart, unlockAudio } from "@/lib/audio";
import {
  gyroControl,
  padTilt,
  requestGyroPermission,
  useTiltInput,
} from "@/components/tracking/useTiltInput";
import { useMediaPipeTracking } from "@/components/tracking/useMediaPipeTracking";
import { useWebXR } from "@/components/tracking/useWebXR";
import { TrackingPreview } from "@/components/tracking/TrackingPreview";
import { GyroPreview } from "@/components/tracking/GyroPreview";

function Glass({
  className = "",
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return <div className={`liquid-glass ${className}`}>{children}</div>;
}

const MODE_LABEL: Record<string, string> = {
  face: "Face",
  hand: "Hand",
  xr: "WebXR",
  keyboard: "Keys",
  touch: "Touch",
  gyro: "Gyro",
};

export function GameOverlay() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [trackingOn, setTrackingOn] = useState(false);
  const [gyroOn, setGyroOn] = useState(false);
  const [gyroOverlayOn, setGyroOverlayOn] = useState(false);

  const phase = useGameStore((s) => s.phase);
  const score = useGameStore((s) => s.score);
  const coins = useGameStore((s) => s.coins);
  const distance = useGameStore((s) => s.distance);
  const highScore = useGameStore((s) => s.highScore);
  const bestCombo = useGameStore((s) => s.bestCombo);
  const lives = useGameStore((s) => s.lives);
  const tilt = useGameStore((s) => s.tilt);
  const surface = useGameStore((s) => s.surface);
  const flipCharge = useGameStore((s) => s.flipCharge);
  const inputMode = useGameStore((s) => s.inputMode);
  const tracking = useGameStore((s) => s.tracking);
  const combo = useGameStore((s) => s.combo);
  const speed = useGameStore((s) => s.speed);
  const flash = useGameStore((s) => s.flash);
  const flashColor = useGameStore((s) => s.flashColor);
  const floaters = useGameStore((s) => s.floaters);
  const isMobile = useGameStore((s) => s.isMobile);
  const xrSupported = useGameStore((s) => s.xrSupported);
  const trapdoor = useGameStore((s) => s.trapdoor);
  const surfaceWarn = useGameStore((s) => s.surfaceWarn);
  const surfaceWarnProgress = useGameStore((s) => s.surfaceWarnProgress);
  const hatchSteer = useGameStore((s) => s.hatchSteer);
  const magnetUntil = useGameStore((s) => s.magnetUntil);
  const shieldUntil = useGameStore((s) => s.shieldUntil);
  const overdriveUntil = useGameStore((s) => s.overdriveUntil);

  const xr = useWebXR();
  useTiltInput(true);
  useMediaPipeTracking(trackingOn, videoRef);

  useEffect(() => {
    useGameStore.getState().loadHighScore();
    const mobile =
      window.matchMedia("(max-width: 768px)").matches ||
      "ontouchstart" in window;
    useGameStore.getState().setIsMobile(mobile);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    useGameStore.getState().setReducedMotion(reduce);
    const onResize = () => {
      useGameStore.getState().setIsMobile(
        window.matchMedia("(max-width: 768px)").matches ||
          "ontouchstart" in window,
      );
    };
    window.addEventListener("resize", onResize);
    const debug = window as unknown as {
      __pipeDebug?: {
        jump: () => void;
        slide: () => void;
        state: () => {
          phase: string;
          jumpY: number;
          jumpV: number;
          sliding: boolean;
          slideUntil: number;
          trap: string | null;
          dist: number;
        };
      };
    };
    debug.__pipeDebug = {
      jump: () => useGameStore.getState().requestJump(),
      slide: () => useGameStore.getState().requestSlide(),
      state: () => {
        const s = useGameStore.getState();
        return {
          phase: s.phase,
          jumpY: s.jumpY,
          jumpV: s.jumpV,
          sliding: s.sliding,
          slideUntil: s.slideUntil,
          trap: s.trapdoor?.outcome ?? null,
          dist: Math.round(s.distance),
        };
      },
    };
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (phase === "dead") sfxGameOver();
  }, [phase]);

  const enableTracking = async () => {
    await unlockAudio();
    setTrackingOn(true);
  };

  const enableGyro = async () => {
    await unlockAudio();
    const ok = await requestGyroPermission();
    gyroControl.enabled = ok || true;
    setGyroOn(true);
    setGyroOverlayOn(true);
    useGameStore.getState().setTilt(0, "gyro");
  };

  const toggleGyroOverlay = () => {
    setGyroOverlayOn((on) => !on);
  };

  const startRun = async () => {
    await unlockAudio();
    sfxStart();
    useGameStore.getState().startGame();
  };

  const showGyroPip = gyroOverlayOn && !trackingOn;
  const hudRightPad =
    trackingOn || showGyroPip
      ? "pr-[min(48vw,200px)] sm:pr-[220px]"
      : "pr-3 sm:pr-4";

  const showHud = phase === "playing" || phase === "paused";
  const showPads =
    showHud &&
    (isMobile || inputMode === "touch" || inputMode === "gyro") &&
    !tracking.xrActive;
  const showMenu = phase === "menu";
  const showDead = phase === "dead";
  const showPaused = phase === "paused";

  const hatchCue =
    trapdoor &&
    (trapdoor.outcome === "flipping" ||
      (trapdoor.outcome === "pending" && surfaceWarnProgress > 0.04));

  const hatchLabel =
    trapdoor?.outcome === "flipping"
      ? `FLIPPING · ${trapdoor.to === "outside" ? "OUT" : "IN"}`
      : surfaceWarn === "outside"
        ? "TRAPDOOR · OUT"
        : "TRAPDOOR · IN";

  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col safe-area">
      <div
        className="juice-flash"
        style={{
          opacity: flash,
          background: `radial-gradient(circle at 50% 60%, ${flashColor}55 0%, transparent 65%)`,
        }}
      />

      {floaters.map((f) => {
        const t = Math.min(1, (performance.now() - f.born) / 900);
        return (
          <div
            key={f.id}
            className="floater"
            style={{
              left: `${f.x}%`,
              top: `${f.y - t * 18}%`,
              color: f.color,
              opacity: 1 - t,
              transform: `translate(-50%, -50%) scale(${1 + t * 0.4})`,
            }}
          >
            {f.text}
          </div>
        );
      })}

      <TrackingPreview
        videoRef={videoRef}
        active={trackingOn}
        faceReady={tracking.faceReady}
        handReady={tracking.handReady}
        fps={tracking.fps}
        cameraError={tracking.cameraError}
      />
      <GyroPreview active={showGyroPip} />

      {showHud && (
        <div
          className={`pointer-events-auto flex items-start justify-between gap-2 p-3 sm:p-4 ${hudRightPad} pt-[max(0.75rem,env(safe-area-inset-top))]`}
        >
          <Glass className="px-3 py-2 min-w-[88px]">
            <div className="hud-label">Score</div>
            <div className="hud-value text-lg sm:text-[1.35rem]">
              {score.toLocaleString()}
            </div>
          </Glass>

          <div className="flex flex-col items-center gap-1.5 sm:gap-2">
            <Glass className="px-2.5 sm:px-3 py-1.5 sm:py-2 flex items-center gap-2 sm:gap-3">
              <div className="flex items-center gap-0.5">
                {Array.from({ length: 3 }, (_, i) => (
                  <Heart
                    key={i}
                    className="size-3.5 sm:size-4"
                    fill={i < lives ? "var(--color-accent)" : "transparent"}
                    color={
                      i < lives ? "var(--color-accent)" : "var(--color-muted)"
                    }
                  />
                ))}
              </div>
              <div className="h-4 w-px bg-white/15" />
              <div className="flex items-center gap-1 text-xs sm:text-sm font-semibold text-[var(--color-coin)]">
                <Coins className="size-3 sm:size-3.5" />
                {coins}
              </div>
              {combo > 1 && (
                <>
                  <div className="h-4 w-px bg-white/15" />
                  <div className="text-xs sm:text-sm font-bold text-[var(--color-primary)] combo-pop">
                    ×{combo}
                  </div>
                </>
              )}
              {performance.now() < magnetUntil && (
                <Sparkles className="size-3.5 text-[var(--color-primary)]" />
              )}
              {performance.now() < shieldUntil && (
                <Shield className="size-3.5 text-[var(--color-fg)]" />
              )}
              {performance.now() < overdriveUntil && (
                <Zap className="size-3.5 text-[var(--color-accent)]" />
              )}
            </Glass>
            <Glass className="px-2.5 sm:px-3 py-1 text-[10px] sm:text-xs text-[var(--color-muted)]">
              {Math.floor(distance)}m · {speed.toFixed(0)} ·{" "}
              <span
                className={
                  surface === "outside"
                    ? "text-[var(--color-accent)] font-semibold"
                    : "text-[var(--color-fg)]"
                }
              >
                {surface === "inside" ? "IN" : "OUT"}
              </span>
            </Glass>
          </div>

          <div className="flex items-start gap-2">
            <button
              type="button"
              className={`liquid-glass-btn !min-h-11 !min-w-11 !px-3 !py-2 ${
                gyroOverlayOn ? "text-[var(--color-primary)]" : ""
              }`}
              aria-label={
                gyroOverlayOn ? "Hide gyro overlay" : "Show gyro overlay"
              }
              aria-pressed={gyroOverlayOn}
              onClick={toggleGyroOverlay}
            >
              <PictureInPicture2 className="size-4" />
            </button>
            <button
              type="button"
              className="liquid-glass-btn !min-h-11 !min-w-11 !px-3 !py-2"
              aria-label={phase === "paused" ? "Resume" : "Pause"}
              onClick={() =>
                useGameStore
                  .getState()
                  .setPhase(phase === "paused" ? "playing" : "paused")
              }
            >
              {phase === "paused" ? (
                <Play className="size-4" />
              ) : (
                <Pause className="size-4" />
              )}
            </button>
          </div>
        </div>
      )}

      {showPads && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between px-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 z-20">
          <button
            type="button"
            data-ui
            className="tilt-pad pointer-events-auto"
            aria-label="Tilt left"
            onPointerDown={(e) => {
              e.preventDefault();
              padTilt.left = true;
            }}
            onPointerUp={() => {
              padTilt.left = false;
            }}
            onPointerLeave={() => {
              padTilt.left = false;
            }}
            onPointerCancel={() => {
              padTilt.left = false;
            }}
          >
            <ChevronLeft className="size-8" />
          </button>
          <div className="flex flex-col gap-2 pb-1">
            <button
              type="button"
              data-ui
              className="tilt-pad pointer-events-auto !h-14 !w-14 sm:!h-16 sm:!w-16"
              aria-label="Jump"
              onPointerDown={(e) => {
                e.preventDefault();
                useGameStore.getState().requestJump();
              }}
            >
              <ChevronUp className="size-7" />
            </button>
            <button
              type="button"
              data-ui
              className="tilt-pad pointer-events-auto !h-14 !w-14 sm:!h-16 sm:!w-16"
              aria-label="Duck"
              onPointerDown={(e) => {
                e.preventDefault();
                useGameStore.getState().requestSlide();
              }}
            >
              <ChevronDown className="size-7" />
            </button>
          </div>
          <button
            type="button"
            data-ui
            className="tilt-pad pointer-events-auto"
            aria-label="Tilt right"
            onPointerDown={(e) => {
              e.preventDefault();
              padTilt.right = true;
            }}
            onPointerUp={() => {
              padTilt.right = false;
            }}
            onPointerLeave={() => {
              padTilt.right = false;
            }}
            onPointerCancel={() => {
              padTilt.right = false;
            }}
          >
            <ChevronRight className="size-8" />
          </button>
        </div>
      )}

      {showHud && (
        <div
          className={`pointer-events-none mt-auto px-3 sm:px-4 ${showPads ? "pb-24" : "pb-5 sm:pb-6"}`}
          style={{
            paddingBottom: showPads
              ? "max(6rem, env(safe-area-inset-bottom))"
              : "max(1.25rem, env(safe-area-inset-bottom))",
          }}
        >
          <div className="mx-auto max-w-md">
            <Glass className="px-3 sm:px-4 py-2.5 sm:py-3">
              <div className="mb-2 flex items-center justify-between text-[10px] sm:text-xs gap-2">
                <span className="text-[var(--color-muted)] flex items-center gap-1.5 min-w-0">
                  {inputMode === "face" ? (
                    <ScanFace className="size-3.5 shrink-0" />
                  ) : inputMode === "hand" ? (
                    <Hand className="size-3.5 shrink-0" />
                  ) : inputMode === "xr" ? (
                    <Headset className="size-3.5 shrink-0" />
                  ) : inputMode === "gyro" ? (
                    <Smartphone className="size-3.5 shrink-0" />
                  ) : (
                    <Keyboard className="size-3.5 shrink-0" />
                  )}
                  <span className="truncate">
                    {MODE_LABEL[inputMode] ?? inputMode}
                    {tracking.fps > 0 && trackingOn && (
                      <span className="opacity-60"> · {tracking.fps}fps</span>
                    )}
                  </span>
                </span>
                <span className="text-[var(--color-primary)] font-semibold shrink-0">
                  {hatchCue ? hatchLabel : "Swipe ↑ jump · ↓ duck"}
                </span>
              </div>
              <div className="tilt-meter">
                <div className="absolute inset-y-0 left-1/2 w-0.5 bg-white/40 z-[1]" />
                <div
                  className="tilt-meter-fill"
                  style={
                    tilt >= 0
                      ? {
                          left: "50%",
                          transform: `scaleX(${Math.abs(tilt)})`,
                          transformOrigin: "left center",
                        }
                      : {
                          right: "50%",
                          left: "auto",
                          transform: `scaleX(${Math.abs(tilt)})`,
                          transformOrigin: "right center",
                        }
                  }
                />
              </div>
              {hatchCue && trapdoor && (
                <div className="mt-2">
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full transition-[width] duration-75"
                      style={{
                        width: `${
                          trapdoor.outcome === "flipping"
                            ? trapdoor.flipT * 100
                            : surfaceWarnProgress * 100
                        }%`,
                        background:
                          trapdoor.to === "outside"
                            ? "var(--color-accent)"
                            : "var(--color-primary)",
                      }}
                    />
                  </div>
                  {trapdoor.outcome === "pending" &&
                    Math.abs(hatchSteer) > 0.12 && (
                      <div className="mt-1 text-center text-[10px] font-semibold tracking-wide text-[var(--color-coin)]">
                        {hatchSteer < 0 ? "◀ steer left" : "steer right ▶"}
                      </div>
                    )}
                </div>
              )}
              {flipCharge > 0.05 && !hatchCue && (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-[var(--color-accent)] transition-[width] duration-75"
                    style={{ width: `${flipCharge * 100}%` }}
                  />
                </div>
              )}
            </Glass>
          </div>
        </div>
      )}

      {showMenu && (
        <div className="pointer-events-auto absolute inset-0 flex items-center justify-center p-3 sm:p-4 bg-gradient-to-b from-black/55 via-black/35 to-black/65 overflow-y-auto">
          <Glass className="w-full max-w-md p-5 sm:p-8 my-auto">
            <div className="mb-1 flex items-center gap-2 text-[var(--color-primary)]">
              <Zap className="size-5" />
              <span className="font-[family-name:var(--font-display)] text-[10px] sm:text-xs font-semibold tracking-[0.2em] uppercase">
                Arcade Runner
              </span>
            </div>
            <h1 className="font-[family-name:var(--font-display)] text-3xl sm:text-5xl font-bold tracking-tight mb-2">
              Pipe Tilt
            </h1>
            <p className="text-[var(--color-muted)] text-sm sm:text-base leading-relaxed mb-5">
              Spin a neon pipe with your head, hands, phone, or headset. Swipe
              up to jump low bars, swipe down to duck under hanging gates.
              Reverse-swipe stands you back up — then jump or duck from there.
            </p>
            <div className="grid grid-cols-4 gap-2 mb-5 text-center">
              {[
                { icon: ScanFace, label: "Face" },
                { icon: Hand, label: "Hands" },
                { icon: Smartphone, label: "Gyro" },
                { icon: Headset, label: "WebXR" },
              ].map(({ icon: Icon, label }) => (
                <div
                  key={label}
                  className="rounded-2xl bg-white/5 border border-white/10 px-2 py-3"
                >
                  <Icon className="size-5 mx-auto mb-1 text-[var(--color-primary)]" />
                  <div className="text-xs text-[var(--color-muted)]">{label}</div>
                </div>
              ))}
            </div>
            {highScore > 0 && (
              <div className="mb-4 flex items-center justify-center gap-2 text-sm text-[var(--color-coin)]">
                <Trophy className="size-4" />
                Best {highScore.toLocaleString()}
              </div>
            )}
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                className="liquid-glass-btn w-full"
                onClick={() => void startRun()}
              >
                <Play className="size-4" />
                Start Run
              </button>
              <button
                type="button"
                className="liquid-glass-btn liquid-glass-btn-accent w-full"
                onClick={() => void enableTracking()}
                disabled={trackingOn && tracking.faceReady}
              >
                <ScanFace className="size-4" />
                {trackingOn
                  ? tracking.faceReady
                    ? "Camera Ready"
                    : tracking.cameraError
                      ? "Camera Unavailable"
                      : "Loading MediaPipe…"
                  : "Face & Hand Tracking"}
              </button>
              <button
                type="button"
                className="liquid-glass-btn w-full"
                aria-pressed={gyroOverlayOn}
                onClick={toggleGyroOverlay}
              >
                <PictureInPicture2 className="size-4" />
                {gyroOverlayOn ? "Gyro Overlay On" : "Show Gyro Overlay"}
              </button>
              <button
                type="button"
                className="liquid-glass-btn w-full"
                onClick={() => void enableGyro()}
              >
                <Smartphone className="size-4" />
                {gyroOn
                  ? gyroOverlayOn
                    ? "Gyro On · overlay on"
                    : "Gyro On · overlay off"
                  : "Enable Gyro Tilt"}
              </button>
              {(xr.supported || xrSupported) && (
                <button
                  type="button"
                  className="liquid-glass-btn w-full"
                  onClick={() => void xr.startSession()}
                >
                  <Headset className="size-4" />
                  {xr.active
                    ? "XR Active"
                    : `Enter WebXR${xr.mode === "immersive-ar" ? " (AR)" : ""}`}
                </button>
              )}
            </div>
            <p className="mt-4 text-center text-[11px] sm:text-xs text-[var(--color-muted)] leading-relaxed">
              Desktop: A/D lean · W/↑ jump · S/↓ duck · Mobile: swipe / pads
              {showGyroPip
                ? " · Phone overlay stays world-upright as you tilt"
                : ""}
            </p>
          </Glass>
        </div>
      )}

      {showPaused && (
        <div className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-black/45 p-4">
          <Glass className="w-full max-w-xs p-6 text-center">
            <h2 className="font-[family-name:var(--font-display)] text-2xl font-bold mb-4">
              Paused
            </h2>
            <button
              type="button"
              className="liquid-glass-btn w-full mb-2"
              onClick={() => useGameStore.getState().setPhase("playing")}
            >
              <Play className="size-4" /> Resume
            </button>
            {xr.active && (
              <button
                type="button"
                className="liquid-glass-btn w-full mb-2"
                onClick={() => void xr.endSession()}
              >
                <Headset className="size-4" /> Exit XR
              </button>
            )}
            <button
              type="button"
              className="liquid-glass-btn w-full mb-2"
              aria-pressed={gyroOverlayOn}
              onClick={toggleGyroOverlay}
            >
              <PictureInPicture2 className="size-4" />
              {gyroOverlayOn ? "Hide Gyro Overlay" : "Show Gyro Overlay"}
            </button>
            <button
              type="button"
              className="liquid-glass-btn w-full mb-2"
              onClick={() => void enableGyro()}
            >
              <Smartphone className="size-4" />
              {gyroOn ? "Gyro On" : "Enable Gyro Tilt"}
            </button>
            <button
              type="button"
              className="liquid-glass-btn liquid-glass-btn-accent w-full"
              onClick={() => useGameStore.getState().setPhase("menu")}
            >
              Quit to Menu
            </button>
          </Glass>
        </div>
      )}

      {showDead && (
        <div className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-black/55 p-4">
          <Glass className="w-full max-w-sm p-6 sm:p-8 text-center">
            <h2 className="font-[family-name:var(--font-display)] text-3xl font-bold mb-1">
              Pipe Cracked
            </h2>
            <p className="text-[var(--color-muted)] text-sm mb-5">
              Distance {Math.floor(distance)}m · {coins} coins · best combo ×
              {bestCombo}
            </p>
            <div className="text-4xl font-bold text-[var(--color-primary)] mb-1 font-[family-name:var(--font-display)]">
              {score.toLocaleString()}
            </div>
            <div className="text-xs text-[var(--color-muted)] mb-6 flex items-center justify-center gap-1">
              <Trophy className="size-3.5 text-[var(--color-coin)]" />
              Best {Math.max(highScore, score).toLocaleString()}
            </div>
            <button
              type="button"
              className="liquid-glass-btn w-full mb-2"
              onClick={() => void startRun()}
            >
              <RotateCcw className="size-4" /> Run Again
            </button>
            <button
              type="button"
              className="liquid-glass-btn liquid-glass-btn-accent w-full"
              onClick={() => useGameStore.getState().setPhase("menu")}
            >
              Menu
            </button>
          </Glass>
        </div>
      )}
    </div>
  );
}
