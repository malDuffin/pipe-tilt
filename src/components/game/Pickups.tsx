import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  BLOCK_POOL,
  COIN_POOL,
  COIN_SPACING_Z,
  COLORS,
  GATE_POOL,
  OBSTACLE_POOL,
  PIPE_RADIUS,
  PLAYER_MAX_ANGLE,
  SEGMENT_LEN,
  SLIDER_POOL,
  SPINNER_POOL,
} from "./constants";
import { useGameStore, type SurfaceMode } from "@/store/gameStore";
import { pipePhysics } from "@/lib/physics/box3dWorld";
import { sfxCoin, sfxHit } from "@/lib/audio";
import {
  homeOffset,
  posOnSurface,
  surfaceHomeAngle,
} from "./surfaceMath";

/**
 * Tunnel Rush / Speed Tube–style hazard kinds:
 * - spike: point hazard on the surface
 * - block: thick wall segment (static barrier)
 * - gate: partial ring with a safe gap (classic tube gate)
 * - spinner: rotating bar(s) across the tube
 * - slider: barrier that slides left/right around the rim
 */
export type HazardKind = "spike" | "block" | "gate" | "spinner" | "slider";

type Slot = {
  active: boolean;
  angle: number;
  z: number;
  surface: "inside" | "outside";
  spin: number;
  tag: number;
  kind: "coin" | "obstacle";
  hazard: HazardKind;
  hit: boolean;
  pulse: number;
  halfWidth: number;
  gapHalf: number;
  angVel: number;
  amp: number;
  phase0: number;
};

function normAngle(a: number) {
  let x = a;
  while (x > Math.PI) x -= Math.PI * 2;
  while (x < -Math.PI) x += Math.PI * 2;
  return x;
}

function posOnPipe(
  angle: number,
  z: number,
  surface: "inside" | "outside",
  inset = 0.35,
) {
  const r =
    surface === "inside"
      ? PIPE_RADIUS - inset
      : PIPE_RADIUS + inset + 0.28;
  return {
    x: Math.sin(angle) * r,
    y: -Math.cos(angle) * r,
    z,
    r,
  };
}

function liveAngle(s: Slot, t: number): number {
  if (s.hazard === "spinner") {
    return s.angle + s.spin;
  }
  if (s.hazard === "slider") {
    return s.angle + Math.sin(t * s.angVel + s.phase0) * s.amp;
  }
  return s.angle;
}

function hitsHazard(
  s: Slot,
  playerWorld: number,
  pipeAngle: number,
  t: number,
): boolean {
  const live = liveAngle(s, t);
  const worldAng = normAngle(live + pipeAngle);
  const d = Math.abs(normAngle(worldAng - playerWorld));

  if (s.hazard === "gate") {
    return d > s.gapHalf;
  }
  if (s.hazard === "spinner") {
    const d2 = Math.min(
      d,
      Math.abs(normAngle(worldAng + Math.PI - playerWorld)),
    );
    return d2 < s.halfWidth;
  }
  return d < s.halfWidth;
}

function pickHazard(difficulty: number): HazardKind {
  const r = Math.random();
  if (difficulty < 0.15) {
    return r < 0.55 ? "block" : r < 0.85 ? "spike" : "gate";
  }
  if (difficulty < 0.4) {
    if (r < 0.28) return "spike";
    if (r < 0.5) return "block";
    if (r < 0.72) return "gate";
    if (r < 0.88) return "slider";
    return "spinner";
  }
  if (r < 0.18) return "spike";
  if (r < 0.36) return "block";
  if (r < 0.58) return "gate";
  if (r < 0.78) return "slider";
  return "spinner";
}

export function Pickups() {
  const root = useRef<THREE.Group>(null);
  const coinMesh = useRef<THREE.InstancedMesh>(null);
  const spikeMesh = useRef<THREE.InstancedMesh>(null);
  const blockMesh = useRef<THREE.InstancedMesh>(null);
  const gateMesh = useRef<THREE.InstancedMesh>(null);
  const spinnerMesh = useRef<THREE.InstancedMesh>(null);
  const sliderMesh = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const coins = useRef<Slot[]>([]);
  const obstacles = useRef<Slot[]>([]);
  const spawnCursor = useRef(14);
  const lastSpawnDist = useRef(-1);
  const nextCoinTag = useRef(1);
  const nextObsTag = useRef(1);
  const physReady = useRef(false);
  const wasPlaying = useRef(false);
  const clock = useRef(0);

  useLayoutEffect(() => {
    const blank = (kind: "coin" | "obstacle"): Slot => ({
      active: false,
      angle: 0,
      z: 0,
      surface: "inside",
      spin: 0,
      tag: 0,
      kind,
      hazard: "spike",
      hit: false,
      pulse: 0,
      halfWidth: 0.4,
      gapHalf: 0.55,
      angVel: 1,
      amp: 0.6,
      phase0: 0,
    });
    coins.current = Array.from({ length: COIN_POOL }, () => blank("coin"));
    obstacles.current = Array.from({ length: OBSTACLE_POOL }, () =>
      blank("obstacle"),
    );
    let cancelled = false;
    pipePhysics.init().then(() => {
      if (!cancelled) physReady.current = true;
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const coinGeo = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.36, 0.36, 0.12, 6);
    g.rotateX(Math.PI / 2);
    return g;
  }, []);
  const spikeGeo = useMemo(() => new THREE.OctahedronGeometry(0.62, 0), []);
  const blockGeo = useMemo(() => new THREE.BoxGeometry(1.35, 0.95, 0.55), []);
  const gateGeo = useMemo(() => {
    return new THREE.TorusGeometry(
      PIPE_RADIUS * 0.92,
      0.22,
      6,
      20,
      Math.PI * 1.55,
    );
  }, []);
  const spinnerGeo = useMemo(
    () => new THREE.BoxGeometry(0.38, PIPE_RADIUS * 1.85, 0.38),
    [],
  );
  const sliderGeo = useMemo(() => new THREE.BoxGeometry(1.6, 0.7, 0.45), []);

  const coinMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: COLORS.coin }),
    [],
  );
  const spikeMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: COLORS.obstacle }),
    [],
  );
  const blockMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: COLORS.block,
        transparent: true,
        opacity: 0.92,
      }),
    [],
  );
  const gateMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: COLORS.gate,
        transparent: true,
        opacity: 0.88,
      }),
    [],
  );
  const spinnerMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: COLORS.spinner }),
    [],
  );
  const sliderMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: COLORS.slider,
        transparent: true,
        opacity: 0.9,
      }),
    [],
  );

  function resetPools() {
    for (const c of coins.current) {
      c.active = false;
      if (c.tag && physReady.current) pipePhysics.disableCoin(c.tag);
    }
    for (const o of obstacles.current) {
      o.active = false;
      if (o.tag && physReady.current) pipePhysics.disableObstacle(o.tag);
    }
    spawnCursor.current = 18;
    lastSpawnDist.current = 0;
  }

  function takeObstacle(): Slot | null {
    return obstacles.current.find((o) => !o.active) ?? null;
  }

  function configureHazard(
    slot: Slot,
    hazard: HazardKind,
    surface: SurfaceMode,
    z: number,
    difficulty: number,
  ) {
    const home = surfaceHomeAngle(surface);
    slot.active = true;
    slot.hit = false;
    slot.kind = "obstacle";
    slot.hazard = hazard;
    slot.surface = surface;
    slot.z = z;
    slot.spin = Math.random() * Math.PI * 2;
    slot.pulse = Math.random() * Math.PI * 2;
    slot.phase0 = Math.random() * Math.PI * 2;
    slot.tag = nextObsTag.current++;

    const safeGap = THREE.MathUtils.lerp(0.85, 0.55, difficulty);

    if (hazard === "spike") {
      let a = home + (Math.random() - 0.5) * Math.PI * 1.9;
      if (Math.abs(normAngle(a - home)) < 0.45) a += a >= home ? 0.6 : -0.6;
      slot.angle = a;
      slot.halfWidth = 0.42;
      slot.gapHalf = 0;
      slot.angVel = 0;
      slot.amp = 0;
    } else if (hazard === "block") {
      const side = Math.random() < 0.5 ? -1 : 1;
      const offset =
        safeGap + 0.35 + Math.random() * (PLAYER_MAX_ANGLE * 0.9);
      slot.angle = home + side * offset;
      slot.halfWidth = THREE.MathUtils.lerp(0.48, 0.72, difficulty);
      slot.gapHalf = 0;
      slot.angVel = 0;
      slot.amp = 0;
    } else if (hazard === "gate") {
      const jitter = (Math.random() - 0.5) * 0.55;
      slot.angle = home + jitter;
      slot.gapHalf = safeGap;
      slot.halfWidth = Math.PI;
      slot.angVel = 0;
      slot.amp = 0;
    } else if (hazard === "spinner") {
      slot.angle = home + Math.PI * 0.5;
      slot.halfWidth = THREE.MathUtils.lerp(0.28, 0.4, difficulty);
      slot.gapHalf = 0;
      slot.angVel =
        THREE.MathUtils.lerp(1.1, 2.4, difficulty) *
        (Math.random() < 0.5 ? 1 : -1);
      slot.amp = 0;
    } else {
      const side = Math.random() < 0.5 ? -1 : 1;
      slot.angle = home + side * (safeGap + 0.5);
      slot.halfWidth = THREE.MathUtils.lerp(0.45, 0.65, difficulty);
      slot.gapHalf = 0;
      slot.angVel = THREE.MathUtils.lerp(1.4, 2.8, difficulty);
      slot.amp = THREE.MathUtils.lerp(0.55, 1.1, difficulty);
    }

    if (physReady.current) {
      const p = posOnPipe(slot.angle, slot.z, slot.surface, 0.5);
      const sx =
        hazard === "gate"
          ? 1.2
          : hazard === "spinner"
            ? 0.35
            : hazard === "block"
              ? 0.7
              : 0.5;
      pipePhysics.spawnObstacle(slot.tag, p.x, p.y, p.z, sx, sx, 0.45);
    }
  }

  function spawnWave(distance: number, surface: SurfaceMode) {
    const difficulty = Math.min(1, distance / 900);
    const home = surfaceHomeAngle(surface);
    const base = home + (Math.random() - 0.5) * Math.PI * 1.7;
    // Fewer coins, stretched along the tube
    const count = 3 + Math.floor(Math.random() * 3);

    for (let i = 0; i < count; i++) {
      const slot = coins.current.find((c) => !c.active);
      if (!slot) break;
      slot.active = true;
      slot.hit = false;
      slot.kind = "coin";
      slot.hazard = "spike";
      slot.surface = surface;
      // gentle angular weave, strong Z spacing
      slot.angle = base + i * 0.1;
      slot.z = -spawnCursor.current - i * COIN_SPACING_Z;
      slot.spin = Math.random() * Math.PI;
      slot.pulse = Math.random() * Math.PI * 2;
      slot.tag = nextCoinTag.current++;
      slot.halfWidth = 0.35;
      if (physReady.current) {
        const p = posOnPipe(slot.angle, slot.z, slot.surface, 0.4);
        pipePhysics.spawnCoin(slot.tag, p.x, p.y, p.z);
      }
    }

    const patternRoll = Math.random();
    const z0 = -spawnCursor.current - 6;

    if (patternRoll < 0.22) {
      const slot = takeObstacle();
      if (slot) configureHazard(slot, "spike", surface, z0 - 2, difficulty);
    } else if (patternRoll < 0.42) {
      const left = takeObstacle();
      const right = takeObstacle();
      if (left) {
        configureHazard(left, "block", surface, z0, difficulty);
        left.angle = home - (0.95 + Math.random() * 0.4);
      }
      if (right) {
        configureHazard(right, "block", surface, z0 - 0.15, difficulty);
        right.angle = home + (0.95 + Math.random() * 0.4);
      }
    } else if (patternRoll < 0.62) {
      const slot = takeObstacle();
      if (slot) configureHazard(slot, "gate", surface, z0 - 1, difficulty);
      if (difficulty > 0.35 && Math.random() < 0.55) {
        const g2 = takeObstacle();
        if (g2) {
          configureHazard(g2, "gate", surface, z0 - 9, difficulty);
          g2.angle = home + (Math.random() < 0.5 ? -0.7 : 0.7);
        }
      }
    } else if (patternRoll < 0.78) {
      const slot = takeObstacle();
      if (slot) configureHazard(slot, "spinner", surface, z0 - 1.5, difficulty);
    } else if (patternRoll < 0.9) {
      const slot = takeObstacle();
      if (slot) configureHazard(slot, "slider", surface, z0 - 1, difficulty);
    } else {
      const kinds: HazardKind[] = ["block", "spike", "gate"];
      if (difficulty > 0.3) kinds.push("slider");
      if (difficulty > 0.45) kinds.push("spinner");
      const n = 1 + (Math.random() < 0.5 + difficulty * 0.4 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const slot = takeObstacle();
        if (!slot) break;
        const h = kinds[Math.floor(Math.random() * kinds.length)]!;
        const surf: SurfaceMode =
          Math.random() < 0.2
            ? surface === "inside"
              ? "outside"
              : "inside"
            : surface;
        configureHazard(
          slot,
          h,
          surf,
          z0 - i * 4.5 - Math.random() * 2,
          difficulty,
        );
      }
    }

    if (difficulty > 0.5 && Math.random() < 0.45) {
      const slot = takeObstacle();
      if (slot) {
        configureHazard(
          slot,
          pickHazard(difficulty),
          surface,
          z0 - 12 - Math.random() * 5,
          difficulty,
        );
      }
    }

    // Advance cursor past the stretched coin trail
    spawnCursor.current +=
      SEGMENT_LEN * (0.65 + Math.random() * 0.45) +
      count * COIN_SPACING_Z * 0.35;
  }

  useFrame((_, rawDt) => {
    let dt = Math.min(rawDt, 0.1);
    const store = useGameStore.getState();
    const {
      phase,
      speed,
      pipeAngle,
      playerAngle,
      surface,
      surfaceBlend,
      distance,
      hitStopUntil,
      trapdoor,
    } = store;

    if (performance.now() < hitStopUntil) dt *= 0.08;
    clock.current += dt;
    const t = clock.current;

    if (root.current) {
      root.current.rotation.z =
        phase === "menu" ? performance.now() * 0.00018 : pipeAngle;
    }

    if (phase === "playing" && !wasPlaying.current) {
      resetPools();
      spawnWave(0, "inside");
      spawnWave(8, "inside");
      spawnWave(18, "inside");
      wasPlaying.current = true;
    }
    if (phase !== "playing") {
      wasPlaying.current = phase === "paused" ? wasPlaying.current : false;
    }

    if (phase === "playing") {
      for (const c of coins.current) {
        if (!c.active) continue;
        c.z += speed * dt;
        c.spin += dt * 5;
        c.pulse += dt * 8;
        if (c.z > 6) {
          c.active = false;
          if (physReady.current) pipePhysics.disableCoin(c.tag);
        }
      }
      for (const o of obstacles.current) {
        if (!o.active) continue;
        o.z += speed * dt;
        o.pulse += dt * 6;
        if (o.hazard === "spinner") {
          o.spin += o.angVel * dt;
        } else if (o.hazard === "slider") {
          o.spin += dt * 2;
        } else {
          o.spin += dt * 1.2;
        }
        if (o.z > 8) {
          o.active = false;
          if (physReady.current) pipePhysics.disableObstacle(o.tag);
        }
      }

      const spawnEvery = Math.max(10, 16 - Math.min(5, speed * 0.12));
      if (distance - lastSpawnDist.current > spawnEvery) {
        lastSpawnDist.current = distance;
        const spawnSurf: SurfaceMode = trapdoor
          ? trapdoor.outcome === "flipping"
            ? trapdoor.to
            : trapdoor.from
          : surfaceBlend > 0.5
            ? "outside"
            : "inside";
        spawnWave(distance, spawnSurf);
      }

      if (physReady.current) {
        const p = posOnSurface(playerAngle, surfaceBlend, 0.2, 0.55, 0.72);
        pipePhysics.setPlayerPos(p.x, p.y, p.z);
        pipePhysics.setGravityTowardBottom(0);
        pipePhysics.step(dt);
      }

      const playerSurf: SurfaceMode =
        surfaceBlend > 0.55
          ? "outside"
          : surfaceBlend < 0.45
            ? "inside"
            : surface;
      const inTrap = !!trapdoor && trapdoor.outcome === "pending";
      const flipping = trapdoor?.outcome === "flipping";
      const playerWorld = playerAngle + homeOffset(surfaceBlend);

      for (const c of coins.current) {
        if (!c.active || c.hit) continue;
        if (!inTrap && c.surface !== playerSurf) continue;
        if (
          inTrap &&
          trapdoor &&
          c.surface !== trapdoor.from &&
          c.surface !== trapdoor.to
        )
          continue;
        const worldAng = normAngle(c.angle + pipeAngle);
        const dAng = Math.abs(normAngle(worldAng - playerWorld));
        if (dAng < 0.42 && Math.abs(c.z - 0.2) < 0.95) {
          c.hit = true;
          c.active = false;
          if (physReady.current) pipePhysics.disableCoin(c.tag);
          store.addCoin(1);
          sfxCoin();
        }
      }

      for (const o of obstacles.current) {
        if (!o.active || o.hit) continue;
        if (inTrap || flipping) continue;
        if (o.surface !== playerSurf) continue;
        const depth =
          o.hazard === "gate"
            ? 1.35
            : o.hazard === "spinner"
              ? 1.15
              : 1.05;
        if (Math.abs(o.z - 0.2) > depth) continue;
        if (hitsHazard(o, playerWorld, pipeAngle, t)) {
          o.hit = true;
          o.active = false;
          if (physReady.current) pipePhysics.disableObstacle(o.tag);
          store.hitObstacle();
          sfxHit();
        }
      }
    }

    if (phase === "menu" && coins.current.every((c) => !c.active)) {
      for (let i = 0; i < 12; i++) {
        const slot = coins.current[i]!;
        slot.active = true;
        slot.surface = i % 2 === 0 ? "inside" : "outside";
        slot.angle =
          surfaceHomeAngle(slot.surface) + (i / 12) * Math.PI * 2;
        slot.z = -4 - i * COIN_SPACING_Z * 0.7;
        slot.spin = i;
        slot.hit = false;
        slot.pulse = i;
        slot.kind = "coin";
      }
      const demo: { h: HazardKind; a: number; z: number; s: SurfaceMode }[] = [
        { h: "gate", a: 0, z: -10, s: "inside" },
        { h: "spinner", a: Math.PI * 0.5, z: -18, s: "inside" },
        { h: "block", a: 1.1, z: -14, s: "inside" },
        { h: "slider", a: -1.0, z: -22, s: "inside" },
      ];
      demo.forEach((d, i) => {
        const slot = obstacles.current[i];
        if (!slot) return;
        configureHazard(slot, d.h, d.s, d.z, 0.3);
        slot.angle = d.a;
      });
    }

    const hideRest = (
      mesh: THREE.InstancedMesh | null,
      start: number,
      cap: number,
    ) => {
      if (!mesh) return;
      dummy.position.set(0, 0, 200);
      dummy.scale.setScalar(0);
      dummy.updateMatrix();
      for (let i = start; i < cap; i++) mesh.setMatrixAt(i, dummy.matrix);
      mesh.instanceMatrix.needsUpdate = true;
    };

    {
      const mesh = coinMesh.current;
      if (mesh) {
        let i = 0;
        for (const s of coins.current) {
          if (!s.active) continue;
          const p = posOnPipe(s.angle, s.z, s.surface, 0.4);
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(s.spin, s.spin * 0.6, s.spin * 0.3);
          dummy.scale.setScalar(1 + Math.sin(s.pulse) * 0.12);
          dummy.updateMatrix();
          mesh.setMatrixAt(i++, dummy.matrix);
        }
        hideRest(mesh, i, COIN_POOL);
      }
    }

    {
      const mesh = spikeMesh.current;
      if (mesh) {
        let i = 0;
        for (const s of obstacles.current) {
          if (!s.active || s.hazard !== "spike") continue;
          const p = posOnPipe(s.angle, s.z, s.surface, 0.55);
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(s.spin, s.spin * 0.6, s.spin * 0.3);
          dummy.scale.setScalar(1 + Math.sin(s.pulse) * 0.08);
          dummy.updateMatrix();
          mesh.setMatrixAt(i++, dummy.matrix);
        }
        hideRest(mesh, i, OBSTACLE_POOL);
      }
    }

    {
      const mesh = blockMesh.current;
      if (mesh) {
        let i = 0;
        for (const s of obstacles.current) {
          if (!s.active || s.hazard !== "block") continue;
          const p = posOnPipe(s.angle, s.z, s.surface, 0.35);
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(
            0,
            0,
            s.angle + (s.surface === "outside" ? Math.PI : 0),
          );
          const sc = 1 + Math.sin(s.pulse) * 0.04;
          dummy.scale.set(sc * (s.halfWidth / 0.5), sc, sc);
          dummy.updateMatrix();
          mesh.setMatrixAt(i++, dummy.matrix);
        }
        hideRest(mesh, i, BLOCK_POOL);
      }
    }

    {
      const mesh = gateMesh.current;
      if (mesh) {
        let i = 0;
        for (const s of obstacles.current) {
          if (!s.active || s.hazard !== "gate") continue;
          dummy.position.set(0, 0, s.z);
          dummy.rotation.set(0, 0, s.angle + s.gapHalf + Math.PI * 0.125);
          const sc = s.surface === "outside" ? 1.12 : 1;
          dummy.scale.set(sc, sc, 1.1 + Math.sin(s.pulse) * 0.05);
          dummy.updateMatrix();
          mesh.setMatrixAt(i++, dummy.matrix);
        }
        hideRest(mesh, i, GATE_POOL);
      }
    }

    {
      const mesh = spinnerMesh.current;
      if (mesh) {
        let i = 0;
        for (const s of obstacles.current) {
          if (!s.active || s.hazard !== "spinner") continue;
          dummy.position.set(0, 0, s.z);
          dummy.rotation.set(0, 0, liveAngle(s, t));
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          mesh.setMatrixAt(i++, dummy.matrix);
        }
        hideRest(mesh, i, SPINNER_POOL);
      }
    }

    {
      const mesh = sliderMesh.current;
      if (mesh) {
        let i = 0;
        for (const s of obstacles.current) {
          if (!s.active || s.hazard !== "slider") continue;
          const a = liveAngle(s, t);
          const p = posOnPipe(a, s.z, s.surface, 0.32);
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(
            0,
            0,
            a + (s.surface === "outside" ? Math.PI : 0),
          );
          dummy.scale.set(1 + Math.sin(s.pulse) * 0.05, 1, 1);
          dummy.updateMatrix();
          mesh.setMatrixAt(i++, dummy.matrix);
        }
        hideRest(mesh, i, SLIDER_POOL);
      }
    }
  });

  return (
    <group ref={root}>
      <instancedMesh
        ref={coinMesh}
        args={[coinGeo, coinMat, COIN_POOL]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={spikeMesh}
        args={[spikeGeo, spikeMat, OBSTACLE_POOL]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={blockMesh}
        args={[blockGeo, blockMat, BLOCK_POOL]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={gateMesh}
        args={[gateGeo, gateMat, GATE_POOL]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={spinnerMesh}
        args={[spinnerGeo, spinnerMat, SPINNER_POOL]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={sliderMesh}
        args={[sliderGeo, sliderMat, SLIDER_POOL]}
        frustumCulled={false}
      />
    </group>
  );
}
