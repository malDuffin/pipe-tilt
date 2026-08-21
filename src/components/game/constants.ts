export const PIPE_RADIUS = 3.4;
export const PIPE_SEGMENTS = 42;
export const SEGMENT_LEN = 8;
export const BASE_SPEED = 14;
export const MAX_SPEED = 38;

/** Max player arc along the pipe rim as a fraction of full circumference. */
export const PLAYER_MAX_ARC_FRAC = 0.25;
/** Radians: how far around the pipe the runner can lean. */
export const PLAYER_MAX_ANGLE = PLAYER_MAX_ARC_FRAC * Math.PI * 2;
/** How fast the runner slides toward the tilt target. */
export const PLAYER_SLIDE = 4.4;
/** Spring that pulls the runner back toward the bottom of the pipe. */
export const PLAYER_RETURN = 2.35;
/** Pipe spin rate from character offset (rad/s per rad of player lean). */
export const PIPE_FROM_PLAYER = 3.05;
/** Light pipe assist from raw input. */
export const PIPE_INPUT_ASSIST = 0.2;

export const FLIP_THRESHOLD = 0.82;
export const FLIP_HOLD = 0.55;

/**
 * Trapdoor surface flips: hit the hatch → 1s rotate to inside/outside.
 * WARN_DIST is how far ahead the hatch mesh is spawned (always visible down the tube).
 */
export const TRAPDOOR_FIRST = 42;
export const SURFACE_INSIDE_BASE = 100;
export const SURFACE_OUTSIDE_BASE = 140;
/** Spawn / keep hatch mesh this many meters ahead of the player. */
export const TRAPDOOR_WARN_DIST = 110;
/** Distance used for HUD progress / door-open ramp (closer cue). */
export const TRAPDOOR_APPROACH_DIST = 28;
/** Flip animation length (seconds). */
export const TRAPDOOR_FLIP_DURATION = 1.0;
/** Half-width of hatch catch zone in radians. */
export const TRAPDOOR_HALF_WIDTH = 0.55;
/** How close in meters to the hatch to trigger. */
export const TRAPDOOR_HIT_Z = 1.1;
export const SURFACE_SWAP_IFRAMES = 900;

export const PLAYER_Z = 0;
/** Fog / draw distance — 3× prior (was 90 / ~160). */
export const FOG_NEAR = 120;
export const FOG_FAR = 480;
export const CAMERA_FAR = 660;
export const COIN_POOL = 128;
export const GEM_POOL = 12;
/** Spacing along the pipe between coins in a trail (world units). */
export const COIN_SPACING_Z = 3.4;
/** Tunnel Rush–style blockers: spikes, gates, walls, spinners, sliders. */
export const OBSTACLE_POOL = 40;
export const RING_POOL = 20;
export const BLOCK_POOL = 24;
export const GATE_POOL = 16;
export const SPINNER_POOL = 12;
export const SLIDER_POOL = 12;
export const HURDLE_POOL = 16;
export const LIMBO_POOL = 16;

/** Jump / duck (local-up from the pipe wall). Modest hop — clears a low bar. */
export const JUMP_V0 = 7.6;
export const JUMP_G = 24;
/** Auto-stand after this if the player doesn't reverse-swipe. */
export const SLIDE_MS = 780;
/** Hurdle occupies this much local-up from the wall — jump to clear. */
export const HURDLE_TOP = 0.7;
/** Limbo bar starts this high — duck so your head stays below it. */
export const LIMBO_BOTTOM = 0.82;
export const STAND_HEIGHT = 1.38;
export const SLIDE_HEIGHT = 0.46;

export const MAGNET_MS = 8000;
export const SHIELD_MS = 12000;
export const OVERDRIVE_MS = 6000;
export const NEAR_MISS_SCORE = 40;
export const PERFECT_HATCH_SCORE = 140;

export const COLORS = {
  pipeGlass: "#7ec8ff",
  pipeRim: "#2ee6c5",
  pipeOutside: "#ff6b9d",
  coin: "#ffd166",
  coinEmissive: "#ffaa00",
  obstacle: "#ff4d6d",
  block: "#ff2d6a",
  gate: "#c44dff",
  spinner: "#ff8c42",
  slider: "#ff5c8a",
  player: "#e8f4ff",
  playerAccent: "#2ee6c5",
  skyTop: "#0a1020",
  skyBottom: "#1a0a18",
  fog: "#0b101c",
};
