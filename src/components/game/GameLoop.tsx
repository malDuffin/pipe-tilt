import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGameStore, vaultInput, type SurfaceMode } from "@/store/gameStore";
import {
  BASE_SPEED,
  FLIP_HOLD,
  FLIP_THRESHOLD,
  JUMP_G,
  JUMP_V0,
  MAX_SPEED,
  PIPE_FROM_PLAYER,
  PIPE_INPUT_ASSIST,
  PLAYER_MAX_ANGLE,
  PLAYER_RETURN,
  PLAYER_SLIDE,
  SLIDE_MS,
  SURFACE_INSIDE_BASE,
  SURFACE_OUTSIDE_BASE,
  SURFACE_SWAP_IFRAMES,
  TRAPDOOR_APPROACH_DIST,
  TRAPDOOR_FIRST,
  TRAPDOOR_FLIP_DURATION,
  TRAPDOOR_HALF_WIDTH,
  TRAPDOOR_HIT_Z,
  TRAPDOOR_WARN_DIST,
  PERFECT_HATCH_SCORE,
} from "./constants";
import { homeOffset } from "./surfaceMath";
import {
  sfxFlip,
  sfxJump,
  sfxLand,
  sfxPerfect,
  sfxSlide,
  sfxWhoosh,
  tickEngine,
} from "@/lib/audio";

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function smootherstep(t: number) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * x * (x * (x * 6 - 15) + 10);
}

function normAngle(a: number) {
  let x = a;
  while (x > Math.PI) x -= Math.PI * 2;
  while (x < -Math.PI) x += Math.PI * 2;
  return x;
}

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}

function pickHatchPipeLocal(isFirst: boolean): number {
  if (isFirst) return 0;
  const options = [
    -PLAYER_MAX_ANGLE * 0.45,
    -PLAYER_MAX_ANGLE * 0.22,
    0,
    PLAYER_MAX_ANGLE * 0.22,
    PLAYER_MAX_ANGLE * 0.45,
  ];
  return options[Math.floor(Math.random() * options.length)]!;
}

function playerWorldAngle(playerAngle: number, blend: number) {
  return playerAngle + homeOffset(blend);
}

/**
 * Trapdoor flips: lock lean, only radius/feet change.
 * Next hatch is spawned far ahead so the mesh is always visible down the tube.
 *
 * Vault: swipe up jumps a low bar; swipe down ducks under a hanging bar.
 * Reverse swipe returns to standing Y first — then the other move from there.
 */
export function GameLoop() {
  const scoreAcc = useRef(0);
  const nextHatchAt = useRef(TRAPDOOR_FIRST);
  const nextSurface = useRef<SurfaceMode>("outside");
  const warned = useRef(false);
  const lastRunId = useRef(-1);
  const hatchCount = useRef(0);
  const settleSpeedFrom = useRef(12);
  const slideLeft = useRef(0);

  useFrame((_, rawDt) => {
    let dt = Math.min(rawDt, 0.1);
    const store = useGameStore.getState();

    if (store.trauma > 0) store.setTrauma(store.trauma - dt * 1.6);
    if (store.shake > 0) store.setShake(Math.max(0, store.shake - dt * 2.2));
    if (store.flash > 0) {
      store.setFlash(Math.max(0, store.flash - dt * 2.8), store.flashColor);
    }
    if (store.fovPunch > 0) {
      store.setFovPunch(Math.max(0, store.fovPunch - dt * 1.8));
    }
    if (store.flipSettle > 0) {
      store.setFlipSettle(Math.max(0, store.flipSettle - dt * 1.35));
    }
    store.pruneFloaters();
    tickEngine(
      store.phase === "playing" ? store.speed : store.phase === "menu" ? 10 : 0,
      store.phase === "playing" || store.phase === "menu",
    );

    if (store.phase === "menu") {
      const t = performance.now() * 0.001;
      const demo = Math.sin(t * 0.7) * PLAYER_MAX_ANGLE * 0.55;
      store.setPlayerAngle(demo);
      store.setPipeAngle(
        store.pipeAngle - demo * PIPE_FROM_PLAYER * 0.35 * dt,
      );
      store.setSurfaceBlend(0.5 + Math.sin(t * 0.35) * 0.5);
      store.setSurface(store.surfaceBlend > 0.5 ? "outside" : "inside");
      store.setHatchSteer(0);
      store.setJumpState(0, 0);
      store.setSliding(false);
      slideLeft.current = 0;
      vaultInput.jump = false;
      vaultInput.slide = false;
      return;
    }

    if (store.phase !== "playing") return;

    if (store.runId !== lastRunId.current) {
      lastRunId.current = store.runId;
      nextHatchAt.current = TRAPDOOR_FIRST;
      nextSurface.current = "outside";
      warned.current = false;
      hatchCount.current = 0;
      store.setTrapdoor(null);
      store.setSurfaceWarn(null);
      store.setSurfaceWarnProgress(0);
      store.setSurface("inside");
      store.setSurfaceBlend(0);
      store.setHatchSteer(0);
      store.setFlipSettle(0);
      store.setJumpState(0, 0);
      store.setSliding(false);
      slideLeft.current = 0;
      vaultInput.jump = false;
      vaultInput.slide = false;
    }

    if (performance.now() < store.hitStopUntil) {
      dt *= 0.05;
    }

    const { tilt, pipeAngle, playerAngle, flipCharge, distance, trapdoor } =
      store;

    const flipping = trapdoor?.outcome === "flipping";
    const sideSign = 1 - 2 * store.surfaceBlend;
    const steer = tilt * sideSign;

    if (flipping && trapdoor) {
      store.setJumpState(0, 0);
      store.setSliding(false);
      slideLeft.current = 0;
      vaultInput.jump = false;
      vaultInput.slide = false;
      store.setPlayerAngle(trapdoor.flipLean);

      const flipT = Math.min(1, trapdoor.flipT + dt / trapdoor.duration);
      const e = smootherstep(flipT);
      const blend = trapdoor.from === "inside" ? e : 1 - e;
      store.setSurfaceBlend(blend);
      store.patchTrapdoor({ flipT, doorOpen: 1 });

      const speedMul = 0.42 + 0.58 * (1 - Math.sin(e * Math.PI) * 0.55);
      const crawl = Math.max(7, trapdoor.speedBefore * speedMul);
      store.setSpeed(crawl);
      const newDist = distance + crawl * dt;
      store.setDistance(newDist);

      const mid = Math.sin(e * Math.PI);
      store.setFovPunch(mid * 0.22);

      if (flipT >= 1) {
        store.setSurface(trapdoor.to);
        store.setSurfaceBlend(trapdoor.to === "outside" ? 1 : 0);
        store.setPlayerAngle(trapdoor.flipLean);
        settleSpeedFrom.current = crawl;
        store.setFlipSettle(1);
        store.setTrapdoor(null);
        store.setSurfaceWarn(null);
        store.setSurfaceWarnProgress(0);
        store.setHatchSteer(0);
        store.setInvincible(SURFACE_SWAP_IFRAMES);
        store.setFovPunch(0.08);
        store.pushFloater(
          trapdoor.to === "outside" ? "OUTSIDE!" : "INSIDE!",
          trapdoor.to === "outside" ? "#ff6b9d" : "#2ee6c5",
        );
        warned.current = false;
        hatchCount.current += 1;
        const difficulty = Math.min(1, newDist / 1200);
        if (trapdoor.to === "outside") {
          nextHatchAt.current =
            newDist +
            SURFACE_OUTSIDE_BASE * (1.1 - difficulty * 0.1) +
            Math.random() * 12;
          nextSurface.current = "inside";
        } else {
          nextHatchAt.current =
            newDist +
            SURFACE_INSIDE_BASE * (1 - difficulty * 0.25) +
            Math.random() * 20;
          nextSurface.current = "outside";
        }
      }
      return;
    }

    const target = steer * PLAYER_MAX_ANGLE;
    const kIn = PLAYER_SLIDE;
    const settle = store.flipSettle;
    const kRet =
      PLAYER_RETURN *
      (0.45 + (1 - Math.min(1, Math.abs(steer))) * 0.95) *
      (1 - settle * 0.85);
    let nextPlayer =
      playerAngle + (kIn * (target - playerAngle) - kRet * playerAngle) * dt;
    nextPlayer = clamp(nextPlayer, -PLAYER_MAX_ANGLE, PLAYER_MAX_ANGLE);
    store.setPlayerAngle(nextPlayer);

    const now = performance.now();
    let jumpY = store.jumpY;
    let jumpV = store.jumpV;
    let sliding = store.sliding;
    const grounded = jumpY <= 0.04 && jumpV <= 0.05;

    const wantJump = vaultInput.jump;
    const wantSlide = vaultInput.slide;
    vaultInput.jump = false;
    vaultInput.slide = false;

    // Swipe ↑ from standing = jump. Swipe ↑ while ducking = stand back up.
    // Swipe ↓ from standing = duck. Swipe ↓ high in the air = land back to Y.
    // Opposite action is never queued — a fresh swipe from standing starts it.
    if (wantJump) {
      if (sliding) {
        sliding = false;
        slideLeft.current = 0;
        store.setSliding(false);
        jumpY = 0;
        jumpV = 0;
      } else if (grounded) {
        jumpV = JUMP_V0;
        jumpY = 0.08;
        sfxJump();
      }
    } else if (wantSlide) {
      if (!grounded && jumpY > 0.2) {
        jumpY = 0;
        jumpV = 0;
        sfxLand();
      } else {
        jumpY = 0;
        jumpV = 0;
        const fresh = !sliding;
        sliding = true;
        slideLeft.current = SLIDE_MS / 1000;
        store.setSliding(true, now + SLIDE_MS);
        if (fresh) sfxSlide();
      }
    }

    if (sliding) {
      jumpY = 0;
      jumpV = 0;
      slideLeft.current -= dt;
    }

    if (jumpY > 0 || jumpV !== 0) {
      const wasAir = jumpY > 0.05;
      jumpV -= JUMP_G * dt;
      jumpY += jumpV * dt;
      if (jumpY <= 0) {
        jumpY = 0;
        jumpV = 0;
        if (wasAir) sfxLand();
      }
    }
    store.setJumpState(jumpY, jumpV);
    if (sliding && slideLeft.current <= 0) {
      store.setSliding(false);
      sliding = false;
      slideLeft.current = 0;
    }

    const pipeMul = 1 - settle * 0.75;
    const pipeOmega =
      -(nextPlayer * PIPE_FROM_PLAYER + steer * PIPE_INPUT_ASSIST) * pipeMul;
    const newPipeAngle = pipeAngle + pipeOmega * dt;
    store.setPipeAngle(newPipeAngle);

    const t = distance / 600;
    const outBoost = store.surface === "outside" ? 1.1 : 1;
    const od =
      performance.now() < store.overdriveUntil ? 1.18 : 1;
    let newSpeed =
      Math.min(
        MAX_SPEED,
        BASE_SPEED + t * 18 + Math.min(store.coins * 0.05, 4),
      ) *
      outBoost *
      od;

    if (settle > 0.001) {
      const land = smootherstep(1 - settle);
      newSpeed =
        settleSpeedFrom.current +
        (newSpeed - settleSpeedFrom.current) * land;
    }
    store.setSpeed(newSpeed);
    const newDist = distance + newSpeed * dt;
    store.setDistance(newDist);

    scoreAcc.current +=
      newSpeed * dt * (store.surface === "outside" ? 0.5 : 0.35);
    if (scoreAcc.current >= 1) {
      const add = Math.floor(scoreAcc.current);
      scoreAcc.current -= add;
      store.addScore(add);
    }

    // Spawn hatch far ahead so the visual is always on the pipe (no late pop-in)
    if (
      !trapdoor &&
      !warned.current &&
      nextHatchAt.current - newDist <= TRAPDOOR_WARN_DIST
    ) {
      warned.current = true;
      const to = nextSurface.current;
      const from: SurfaceMode = to === "outside" ? "inside" : "outside";
      const hatchAngle = pickHatchPipeLocal(hatchCount.current === 0);
      const half =
        hatchCount.current === 0
          ? TRAPDOOR_HALF_WIDTH * 1.25
          : TRAPDOOR_HALF_WIDTH;
      store.setTrapdoor({
        from,
        to,
        dist: nextHatchAt.current,
        hatchAngle,
        halfWidth: half,
        outcome: "pending",
        flipT: 0,
        duration: TRAPDOOR_FLIP_DURATION,
        doorOpen: 0.08,
        manual: false,
        flipLean: 0,
        flipWorld: 0,
        speedBefore: newSpeed,
      });
      store.setSurfaceWarn(to);
      // Soft flash only when entering approach range (not at far spawn)
      if (nextHatchAt.current - newDist < TRAPDOOR_APPROACH_DIST) {
        store.setFlash(0.18, "#ffd166");
        sfxWhoosh();
      }
    }

    if (store.trapdoor && store.trapdoor.outcome === "pending") {
      const td = store.trapdoor;
      const pWorld = playerWorldAngle(nextPlayer, store.surfaceBlend);
      const hWorld = td.hatchAngle + newPipeAngle;
      const err = normAngle(hWorld - pWorld);
      store.setHatchSteer(
        Math.max(-1, Math.min(1, (err / (td.halfWidth * 1.5)) * sideSign)),
      );

      const remain = td.dist - newDist;
      // HUD progress only in close approach band
      if (remain > 0 && remain < TRAPDOOR_APPROACH_DIST) {
        store.setSurfaceWarnProgress(1 - remain / TRAPDOOR_APPROACH_DIST);
      } else if (remain >= TRAPDOOR_APPROACH_DIST) {
        store.setSurfaceWarnProgress(0);
      }

      // Doors crack open from far, open fully near
      const farOpen = smoothstep(TRAPDOOR_WARN_DIST, TRAPDOOR_APPROACH_DIST, remain) * 0.2;
      const nearOpen = smoothstep(TRAPDOOR_APPROACH_DIST, 0.5, remain);
      const aligned = Math.abs(err) <= td.halfWidth;
      const open = Math.max(
        farOpen,
        nearOpen * (aligned ? 1 : 0.55),
      );
      store.patchTrapdoor({
        doorOpen: Math.max(td.doorOpen * 0.92, open),
      });

      // Whoosh once when entering approach band
      if (
        remain < TRAPDOOR_APPROACH_DIST &&
        remain + newSpeed * dt >= TRAPDOOR_APPROACH_DIST
      ) {
        store.setFlash(0.18, "#ffd166");
        sfxWhoosh();
      }

      if (Math.abs(remain) <= TRAPDOOR_HIT_Z && aligned) {
        const flipLean = clamp(nextPlayer, -PLAYER_MAX_ANGLE, PLAYER_MAX_ANGLE);
        const flipWorld = flipLean;
        const perfect = Math.abs(err) < td.halfWidth * 0.28;
        store.patchTrapdoor({
          outcome: "flipping",
          flipT: 0,
          doorOpen: 1,
          flipLean,
          flipWorld,
          speedBefore: newSpeed,
        });
        store.setPlayerAngle(flipLean);
        store.triggerFlipJuice();
        if (perfect) {
          sfxPerfect();
          store.addScore(PERFECT_HATCH_SCORE);
          store.pushFloater("PERFECT FLIP", "#ffd166");
        } else {
          sfxFlip();
          store.pushFloater("TRAPDOOR!", "#ffd166");
        }
        store.addScore(td.manual ? 50 : 40);
        store.setInvincible(TRAPDOOR_FLIP_DURATION * 1000 + 400);
        store.setHatchSteer(0);
      } else if (newDist > td.dist + TRAPDOOR_HIT_Z + 0.8) {
        store.setTrapdoor(null);
        store.setSurfaceWarn(null);
        store.setSurfaceWarnProgress(0);
        store.setHatchSteer(0);
        store.pushFloater("MISSED", "#eef3ff");
        warned.current = false;
        nextHatchAt.current = newDist + 28 + Math.random() * 20;
      }
    } else {
      const targetBlend = store.surface === "outside" ? 1 : 0;
      if (Math.abs(store.surfaceBlend - targetBlend) > 0.001) {
        store.setSurfaceBlend(
          store.surfaceBlend +
            (targetBlend - store.surfaceBlend) * (1 - Math.exp(-10 * dt)),
        );
      } else if (store.surfaceBlend !== targetBlend) {
        store.setSurfaceBlend(targetBlend);
      }
      store.setHatchSteer(0);
      if (store.surfaceWarnProgress > 0 && !trapdoor) {
        store.setSurfaceWarnProgress(0);
      }
    }

    const leanHard =
      Math.abs(tilt) >= FLIP_THRESHOLD ||
      Math.abs(nextPlayer) >= PLAYER_MAX_ANGLE * 0.9;
    if (leanHard && !store.trapdoor) {
      const next = flipCharge + dt / FLIP_HOLD;
      if (next >= 1) {
        const to: SurfaceMode =
          store.surface === "inside" ? "outside" : "inside";
        const from: SurfaceMode = store.surface;
        const hatchDist = newDist + 14;
        const pWorld = playerWorldAngle(nextPlayer, store.surfaceBlend);
        const hatchAngle = pWorld - newPipeAngle;
        store.setFlipCharge(0);
        store.setTrapdoor({
          from,
          to,
          dist: hatchDist,
          hatchAngle,
          halfWidth: TRAPDOOR_HALF_WIDTH * 1.2,
          outcome: "pending",
          flipT: 0,
          duration: TRAPDOOR_FLIP_DURATION,
          doorOpen: 0.15,
          manual: true,
          flipLean: 0,
          flipWorld: 0,
          speedBefore: newSpeed,
        });
        store.setSurfaceWarn(to);
        store.setFlash(0.22, "#ffd166");
        sfxWhoosh();
        nextHatchAt.current =
          hatchDist +
          (to === "outside"
            ? SURFACE_OUTSIDE_BASE * 0.9
            : SURFACE_INSIDE_BASE * 0.6);
        nextSurface.current = to === "outside" ? "inside" : "outside";
        warned.current = true;
      } else {
        store.setFlipCharge(next);
      }
    } else if (flipCharge > 0 && !store.trapdoor) {
      store.setFlipCharge(Math.max(0, flipCharge - dt * 1.2));
    } else if (store.trapdoor && flipCharge > 0) {
      store.setFlipCharge(0);
    }
  });

  return null;
}
