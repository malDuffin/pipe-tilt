import { create } from "zustand";
import { sfxPowerup } from "@/lib/audio";

export type GamePhase = "menu" | "calibrating" | "playing" | "paused" | "dead";
export type InputMode = "face" | "hand" | "xr" | "keyboard" | "touch" | "gyro";
export type SurfaceMode = "inside" | "outside";
export type TrapdoorOutcome = "pending" | "flipping" | "done";
export type Powerup = "magnet" | "shield" | "overdrive";

export type TrackingStatus = {
  faceReady: boolean;
  handReady: boolean;
  faceActive: boolean;
  handActive: boolean;
  xrActive: boolean;
  cameraError: string | null;
  fps: number;
};

export type Floater = {
  id: number;
  text: string;
  x: number;
  y: number;
  color: string;
  born: number;
};

/**
 * Trapdoor hatch: fixed on the pipe mesh (scrolls + rolls with it).
 * Hit it to flip inside ↔ outside over ~1s while staying on the same
 * circumferential sector of the pipe (radius + feet only).
 */
export type Trapdoor = {
  from: SurfaceMode;
  to: SurfaceMode;
  /** Run distance of the hatch center. */
  dist: number;
  /**
   * Pipe-local angle (static on the tube).
   * 0 = bottom of pipe mesh. Does not change after spawn.
   */
  hatchAngle: number;
  halfWidth: number;
  outcome: TrapdoorOutcome;
  /** 0→1 progress while flipping. */
  flipT: number;
  /** Seconds for the flip (default 1). */
  duration: number;
  /** 0→1 door open amount (visual). */
  doorOpen: number;
  manual: boolean;
  /**
   * Lean locked for the flip (same sector of the pipe).
   * World angle stays ≈ flipWorld for the whole transition.
   */
  flipLean: number;
  /**
   * Frozen world angle at flip start (hatch + pipe roll).
   * Player stays on this part of the pipe while radius changes.
   */
  flipWorld: number;
  /** Speed when flip began — ease back after landing. */
  speedBefore: number;
};

type GameState = {
  phase: GamePhase;
  score: number;
  coins: number;
  distance: number;
  combo: number;
  bestCombo: number;
  highScore: number;
  speed: number;
  pipeAngle: number;
  playerAngle: number;
  targetAngle: number;
  tilt: number;
  surface: SurfaceMode;
  /** 0 = fully inside, 1 = fully outside. */
  surfaceBlend: number;
  flipCharge: number;
  trapdoor: Trapdoor | null;
  surfaceWarn: SurfaceMode | null;
  surfaceWarnProgress: number;
  hatchSteer: number;
  flipSettle: number;
  inputMode: InputMode;
  tracking: TrackingStatus;
  trauma: number;
  shake: number;
  invincibleUntil: number;
  hitStopUntil: number;
  flash: number;
  flashColor: string;
  fovPunch: number;
  floaters: Floater[];
  lives: number;
  reducedMotion: boolean;
  isMobile: boolean;
  xrSupported: boolean;
  lastCoinBurst: number;
  lastHitBurst: number;
  lastFlipAt: number;
  lastNearMiss: number;
  magnetUntil: number;
  shieldUntil: number;
  overdriveUntil: number;
  /** Height along the wall normal (0 = feet on the pipe). */
  jumpY: number;
  jumpV: number;
  sliding: boolean;
  slideUntil: number;
  runId: number;

  setPhase: (phase: GamePhase) => void;
  setTilt: (tilt: number, mode: InputMode) => void;
  setTracking: (partial: Partial<TrackingStatus>) => void;
  addScore: (n: number) => void;
  addCoin: (n?: number) => void;
  setDistance: (d: number) => void;
  setSpeed: (s: number) => void;
  setPipeAngle: (a: number) => void;
  setPlayerAngle: (a: number) => void;
  setSurface: (s: SurfaceMode) => void;
  setSurfaceBlend: (v: number) => void;
  setFlipCharge: (v: number) => void;
  setTrapdoor: (t: Trapdoor | null) => void;
  patchTrapdoor: (partial: Partial<Trapdoor>) => void;
  setSurfaceWarn: (s: SurfaceMode | null) => void;
  setSurfaceWarnProgress: (v: number) => void;
  setHatchSteer: (v: number) => void;
  setFlipSettle: (v: number) => void;
  setInvincible: (ms: number) => void;
  hitObstacle: () => void;
  fallOff: () => void;
  setShake: (v: number) => void;
  addTrauma: (v: number) => void;
  setTrauma: (v: number) => void;
  setFlash: (v: number, color?: string) => void;
  setFovPunch: (v: number) => void;
  pushFloater: (text: string, color?: string) => void;
  pruneFloaters: () => void;
  setHitStop: (ms: number) => void;
  setReducedMotion: (v: boolean) => void;
  setIsMobile: (v: boolean) => void;
  setXrSupported: (v: boolean) => void;
  triggerCoinJuice: (combo: number) => void;
  triggerFlipJuice: () => void;
  triggerNearMiss: () => void;
  grantPower: (kind: Powerup) => void;
  requestJump: () => void;
  requestSlide: () => void;
  setJumpState: (y: number, v: number) => void;
  setSliding: (on: boolean, until?: number) => void;
  resetRun: () => void;
  startGame: () => void;
  loadHighScore: () => void;
  saveHighScore: () => void;
};

const HS_KEY = "pipe-tilt-highscore-v1";
let floaterId = 1;

/** One-shot jump / duck requests from swipe, keys, or HUD pads. */
export const vaultInput = { jump: false, slide: false };

export const useGameStore = create<GameState>((set, get) => ({
  phase: "menu",
  score: 0,
  coins: 0,
  distance: 0,
  combo: 0,
  bestCombo: 0,
  highScore: 0,
  speed: 12,
  pipeAngle: 0,
  playerAngle: 0,
  targetAngle: 0,
  tilt: 0,
  surface: "inside",
  surfaceBlend: 0,
  flipCharge: 0,
  trapdoor: null,
  surfaceWarn: null,
  surfaceWarnProgress: 0,
  hatchSteer: 0,
  flipSettle: 0,
  inputMode: "keyboard",
  tracking: {
    faceReady: false,
    handReady: false,
    faceActive: false,
    handActive: false,
    xrActive: false,
    cameraError: null,
    fps: 0,
  },
  trauma: 0,
  shake: 0,
  invincibleUntil: 0,
  hitStopUntil: 0,
  flash: 0,
  flashColor: "#ffffff",
  fovPunch: 0,
  floaters: [],
  lives: 3,
  reducedMotion: false,
  isMobile: false,
  xrSupported: false,
  lastCoinBurst: 0,
  lastHitBurst: 0,
  lastFlipAt: 0,
  lastNearMiss: 0,
  magnetUntil: 0,
  shieldUntil: 0,
  overdriveUntil: 0,
  jumpY: 0,
  jumpV: 0,
  sliding: false,
  slideUntil: 0,
  runId: 0,

  setPhase: (phase) => set({ phase }),
  setTilt: (tilt, mode) =>
    set({
      tilt: Math.max(-1, Math.min(1, tilt)),
      inputMode: mode,
    }),
  setTracking: (partial) =>
    set((s) => ({ tracking: { ...s.tracking, ...partial } })),
  addScore: (n) => set((s) => ({ score: s.score + n })),
  addCoin: (n = 1) => {
    const s = get();
    const combo = s.combo + n;
    const now = performance.now();
    const fever = now < s.overdriveUntil ? 2 : 1;
    const gained = Math.round(n * 10 * Math.min(combo, 20) * fever);
    set({
      coins: s.coins + n,
      combo,
      bestCombo: Math.max(s.bestCombo, combo),
      score: s.score + gained,
    });
    get().triggerCoinJuice(combo);
    get().pushFloater(`+${gained}`, fever > 1 ? "#ff6b9d" : "#ffd166");
    if (combo === 10) get().grantPower("magnet");
    else if (combo === 16) get().grantPower("shield");
    else if (combo === 22) get().grantPower("overdrive");
    else if (combo >= 5 && combo % 5 === 0) {
      get().pushFloater(`${combo}× COMBO`, "#2ee6c5");
    }
  },
  setDistance: (d) => set({ distance: d }),
  setSpeed: (s) => set({ speed: s }),
  setPipeAngle: (a) => set({ pipeAngle: a }),
  setPlayerAngle: (playerAngle) => set({ playerAngle }),
  setSurface: (surface) => set({ surface }),
  setSurfaceBlend: (surfaceBlend) =>
    set({ surfaceBlend: Math.max(0, Math.min(1, surfaceBlend)) }),
  setFlipCharge: (flipCharge) => set({ flipCharge }),
  setTrapdoor: (trapdoor) => set({ trapdoor }),
  patchTrapdoor: (partial) =>
    set((s) =>
      s.trapdoor ? { trapdoor: { ...s.trapdoor, ...partial } } : {},
    ),
  setSurfaceWarn: (surfaceWarn) => set({ surfaceWarn }),
  setSurfaceWarnProgress: (surfaceWarnProgress) =>
    set({ surfaceWarnProgress: Math.max(0, Math.min(1, surfaceWarnProgress)) }),
  setHatchSteer: (hatchSteer) =>
    set({ hatchSteer: Math.max(-1, Math.min(1, hatchSteer)) }),
  setFlipSettle: (flipSettle) =>
    set({ flipSettle: Math.max(0, Math.min(1, flipSettle)) }),
  setInvincible: (ms) =>
    set((s) => ({
      invincibleUntil: Math.max(s.invincibleUntil, performance.now() + ms),
    })),
  hitObstacle: () => {
    const s = get();
    const now = performance.now();
    if (now < s.invincibleUntil) return;
    if (now < s.hitStopUntil) return;
    if (s.trapdoor?.outcome === "flipping") return;
    if (now < s.overdriveUntil) {
      s.addTrauma(0.12);
      s.setFlash(0.2, "#ff6b9d");
      s.pushFloater("PHASED", "#ff6b9d");
      return;
    }
    if (now < s.shieldUntil) {
      set({
        shieldUntil: 0,
        invincibleUntil: now + 900,
      });
      s.setFlash(0.55, "#eef3ff");
      s.addTrauma(0.28);
      s.setHitStop(55);
      s.setFovPunch(0.2);
      s.pushFloater("BLOCKED!", "#eef3ff");
      return;
    }
    damagePlayer("HIT!", false);
  },
  fallOff: () => {
    damagePlayer("FELL OFF!", true);
  },
  setShake: (shake) => set({ shake }),
  addTrauma: (v) =>
    set((s) => ({
      trauma: Math.min(1, s.trauma + v),
      shake: Math.min(1, s.shake + v),
    })),
  setTrauma: (trauma) => set({ trauma: Math.max(0, Math.min(1, trauma)) }),
  setFlash: (flash, color = "#ffffff") => set({ flash, flashColor: color }),
  setFovPunch: (fovPunch) => set({ fovPunch }),
  pushFloater: (text, color = "#eef3ff") =>
    set((s) => ({
      floaters: [
        ...s.floaters.slice(-12),
        {
          id: floaterId++,
          text,
          x: 42 + Math.random() * 16,
          y: 48 + Math.random() * 12,
          color,
          born: performance.now(),
        },
      ],
    })),
  pruneFloaters: () =>
    set((s) => ({
      floaters: s.floaters.filter((f) => performance.now() - f.born < 900),
    })),
  setHitStop: (ms) => set({ hitStopUntil: performance.now() + ms }),
  setReducedMotion: (reducedMotion) => set({ reducedMotion }),
  setIsMobile: (isMobile) => set({ isMobile }),
  setXrSupported: (xrSupported) => set({ xrSupported }),
  triggerCoinJuice: (combo) => {
    get().addTrauma(0.08 + Math.min(combo, 12) * 0.01);
    get().setFlash(0.18, "#ffd166");
    set({ lastCoinBurst: performance.now() });
  },
  triggerFlipJuice: () => {
    get().addTrauma(0.28);
    get().setFlash(0.35, "#ffd166");
    get().setFovPunch(0.35);
    set({ lastFlipAt: performance.now() });
  },
  triggerNearMiss: () => {
    const now = performance.now();
    const s = get();
    if (now - s.lastNearMiss < 380) return;
    const bonus = 40 + Math.min(s.combo, 12) * 2;
    set({
      lastNearMiss: now,
      score: s.score + bonus,
    });
    s.addTrauma(0.07);
    s.setFlash(0.12, "#2ee6c5");
    s.pushFloater(`CLOSE! +${bonus}`, "#2ee6c5");
  },
  grantPower: (kind) => {
    const now = performance.now();
    if (kind === "magnet") {
      set((s) => ({ magnetUntil: Math.max(s.magnetUntil, now + 8000) }));
      get().pushFloater("MAGNET!", "#2ee6c5");
      get().setFlash(0.28, "#2ee6c5");
      sfxPowerup();
    } else if (kind === "shield") {
      set((s) => ({ shieldUntil: Math.max(s.shieldUntil, now + 12000) }));
      get().pushFloater("SHIELD!", "#eef3ff");
      get().setFlash(0.28, "#eef3ff");
      sfxPowerup();
    } else {
      set((s) => ({ overdriveUntil: Math.max(s.overdriveUntil, now + 6000) }));
      get().pushFloater("OVERDRIVE!", "#ff6b9d");
      get().setFlash(0.42, "#ff6b9d");
      get().setFovPunch(0.42);
      get().addTrauma(0.22);
      sfxPowerup();
    }
  },
  requestJump: () => {
    if (get().phase === "playing") vaultInput.jump = true;
  },
  requestSlide: () => {
    if (get().phase === "playing") vaultInput.slide = true;
  },
  setJumpState: (jumpY, jumpV) => set({ jumpY, jumpV }),
  setSliding: (sliding, until) =>
    set({
      sliding,
      slideUntil: until ?? (sliding ? get().slideUntil : 0),
    }),
  resetRun: () => {
    vaultInput.jump = false;
    vaultInput.slide = false;
    set((s) => ({
      score: 0,
      coins: 0,
      distance: 0,
      combo: 0,
      bestCombo: 0,
      speed: 12,
      pipeAngle: 0,
      playerAngle: 0,
      targetAngle: 0,
      tilt: 0,
      surface: "inside",
      surfaceBlend: 0,
      flipCharge: 0,
      trapdoor: null,
      surfaceWarn: null,
      surfaceWarnProgress: 0,
      hatchSteer: 0,
      flipSettle: 0,
      shake: 0,
      trauma: 0,
      invincibleUntil: 0,
      hitStopUntil: 0,
      flash: 0,
      fovPunch: 0,
      floaters: [],
      lives: 3,
      lastCoinBurst: 0,
      lastHitBurst: 0,
      lastFlipAt: 0,
      lastNearMiss: 0,
      magnetUntil: 0,
      shieldUntil: 0,
      overdriveUntil: 0,
      jumpY: 0,
      jumpV: 0,
      sliding: false,
      slideUntil: 0,
      runId: s.runId + 1,
    }));
  },
  startGame: () => {
    get().resetRun();
    set({ phase: "playing" });
    get().setFlash(0.4, "#2ee6c5");
    get().pushFloater("GO!", "#2ee6c5");
  },
  loadHighScore: () => {
    try {
      const v = Number(localStorage.getItem(HS_KEY) || "0");
      if (!Number.isNaN(v)) set({ highScore: v });
    } catch {
      /* ignore */
    }
  },
  saveHighScore: () => {
    const { score, highScore } = get();
    if (score > highScore) {
      try {
        localStorage.setItem(HS_KEY, String(score));
      } catch {
        /* ignore */
      }
      set({ highScore: score });
    }
  },
}));

function damagePlayer(label: string, isFall: boolean) {
  const s = useGameStore.getState();
  if (s.phase !== "playing") return;
  if (!isFall && performance.now() < s.invincibleUntil) return;

  const lives = isFall ? 0 : s.lives - 1;
  s.addTrauma(isFall ? 1 : 0.7);
  s.setFlash(0.9, "#ff4d6d");
  s.setHitStop(isFall ? 120 : 70);
  s.setFovPunch(isFall ? 0.55 : 0.35);
  useGameStore.setState({ lastHitBurst: performance.now() });
  s.pushFloater(label, "#ff4d6d");

  if (lives <= 0) {
    useGameStore.setState({
      lives: 0,
      phase: "dead",
      combo: 0,
      shake: 0.9,
      trauma: 1,
      trapdoor: null,
      surfaceWarn: null,
      surfaceWarnProgress: 0,
      hatchSteer: 0,
      flipSettle: 0,
    });
    s.saveHighScore();
  } else {
    useGameStore.setState({
      lives,
      combo: 0,
      shake: 0.55,
      invincibleUntil: performance.now() + 1500,
    });
  }
}
