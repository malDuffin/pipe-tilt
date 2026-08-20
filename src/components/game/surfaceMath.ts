import * as THREE from "three";
import { PIPE_RADIUS } from "./constants";

/**
 * playerAngle is lean from home (bottom of the pipe in player view).
 * Inside and outside share the same circumferential home — flips only
 * change radius / feet orientation so you stay on the same part of the pipe.
 * surfaceBlend 0 = inside, 1 = outside.
 */
export function homeOffset(_blend: number) {
  return 0;
}

/** World angle around the pipe (0 = bottom). */
export function worldAngle(playerAngle: number, _blend = 0) {
  return playerAngle + homeOffset(_blend);
}

export function surfaceRadius(
  blend: number,
  insetIn = 0.55,
  insetOut = 0.85,
) {
  const b = THREE.MathUtils.clamp(blend, 0, 1);
  return THREE.MathUtils.lerp(
    PIPE_RADIUS - insetIn,
    PIPE_RADIUS + insetOut,
    b,
  );
}

export function posOnSurface(
  playerAngle: number,
  blend: number,
  z = 0,
  insetIn = 0.55,
  insetOut = 0.85,
) {
  const a = worldAngle(playerAngle, blend);
  const r = surfaceRadius(blend, insetIn, insetOut);
  return {
    x: Math.sin(a) * r,
    y: -Math.cos(a) * r,
    z,
    angle: a,
    r,
  };
}

/** Pipe-local home lane angle (always bottom — same sector inside & out). */
export function surfaceHomeAngle(_surface: "inside" | "outside") {
  return 0;
}
