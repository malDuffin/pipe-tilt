import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { PIPE_RADIUS } from "./constants";
import { useGameStore } from "@/store/gameStore";
import { posOnSurface } from "./surfaceMath";

/** Ambient dust inside the pipe. */
export function Effects() {
  const dust = useRef<THREE.Points>(null);
  const dustGeo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const n = 220;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = PIPE_RADIUS * (0.2 + Math.random() * 0.85);
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = Math.sin(a) * r;
      pos[i * 3 + 2] = -Math.random() * 140;
    }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);
  const dustMat = useMemo(
    () =>
      new THREE.PointsMaterial({
        color: "#9ad4ff",
        size: 0.11,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      }),
    [],
  );

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const { speed, phase, surfaceBlend } = useGameStore.getState();
    if (!dust.current) return;
    const arr = dust.current.geometry.attributes.position.array as Float32Array;
    const scroll = phase === "playing" ? speed * dt * 0.8 : dt * 4;
    for (let i = 0; i < arr.length / 3; i++) {
      arr[i * 3 + 2] += scroll;
      if (arr[i * 3 + 2] > 4) {
        const a = Math.random() * Math.PI * 2;
        const r = PIPE_RADIUS * (0.25 + Math.random() * 0.6);
        arr[i * 3] = Math.cos(a) * r;
        arr[i * 3 + 1] = Math.sin(a) * r;
        arr[i * 3 + 2] = -140 - Math.random() * 30;
      }
    }
    dust.current.geometry.attributes.position.needsUpdate = true;
    dustMat.color.set(surfaceBlend > 0.5 ? "#ff9ec0" : "#9ad4ff");
  });

  return <points ref={dust} geometry={dustGeo} material={dustMat} />;
}

/** Burst particles on coin collect / hit / flip — spawn near the runner. */
export function BurstFX() {
  const ages = useRef<Float32Array>(new Float32Array(80));
  const vels = useRef<Float32Array>(new Float32Array(80 * 3));
  const lastCoin = useRef(0);
  const lastHit = useRef(0);
  const lastFlip = useRef(0);

  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(80 * 3);
    for (let i = 0; i < 80; i++) pos[i * 3 + 1] = -999;
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);

  const mat = useMemo(
    () =>
      new THREE.PointsMaterial({
        color: "#ffd166",
        size: 0.18,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      }),
    [],
  );

  function spawn(color: string, count: number, spread = 1) {
    mat.color.set(color);
    const pos = geo.attributes.position.array as Float32Array;
    const { playerAngle, surfaceBlend } = useGameStore.getState();
    const p = posOnSurface(playerAngle, surfaceBlend, 0.2);
    const ox = p.x;
    const oy = p.y + 0.5;
    let spawned = 0;
    for (let i = 0; i < 80 && spawned < count; i++) {
      if (ages.current[i] > 0) continue;
      ages.current[i] = 0.001;
      pos[i * 3] = ox + (Math.random() - 0.5) * 0.4;
      pos[i * 3 + 1] = oy + Math.random() * 0.4;
      pos[i * 3 + 2] = 0.2 + (Math.random() - 0.5) * 0.3;
      vels.current[i * 3] = (Math.random() - 0.5) * 4 * spread;
      vels.current[i * 3 + 1] = Math.random() * 3 * spread;
      vels.current[i * 3 + 2] = (Math.random() - 0.5) * 3 * spread;
      spawned++;
    }
    geo.attributes.position.needsUpdate = true;
  }

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const store = useGameStore.getState();
    if (store.lastCoinBurst !== lastCoin.current) {
      lastCoin.current = store.lastCoinBurst;
      spawn("#ffd166", 18, 1);
    }
    if (store.lastHitBurst !== lastHit.current) {
      lastHit.current = store.lastHitBurst;
      spawn("#ff4d6d", 28, 1.4);
    }
    if (store.lastFlipAt !== lastFlip.current) {
      lastFlip.current = store.lastFlipAt;
      spawn("#ff6b9d", 36, 1.8);
    }

    const pos = geo.attributes.position.array as Float32Array;
    for (let i = 0; i < 80; i++) {
      if (ages.current[i] <= 0) continue;
      ages.current[i] += dt;
      if (ages.current[i] > 0.55) {
        ages.current[i] = 0;
        pos[i * 3 + 1] = -999;
        continue;
      }
      pos[i * 3] += vels.current[i * 3] * dt;
      pos[i * 3 + 1] += vels.current[i * 3 + 1] * dt;
      pos[i * 3 + 2] += vels.current[i * 3 + 2] * dt;
      vels.current[i * 3 + 1] -= 6 * dt;
    }
    geo.attributes.position.needsUpdate = true;
    mat.opacity = 0.95;
  });

  return <points geometry={geo} material={mat} frustumCulled={false} />;
}

export function SpeedLines() {
  const lines = useRef<THREE.Group>(null);
  const mats = useMemo(
    () =>
      Array.from(
        { length: 18 },
        () =>
          new THREE.MeshBasicMaterial({
            color: "#7ec8ff",
            transparent: true,
            opacity: 0.28,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          }),
      ),
    [],
  );

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const { speed, phase, surfaceBlend, overdriveUntil } = useGameStore.getState();
    if (!lines.current) return;
    const od = performance.now() < overdriveUntil;
    const active = phase === "playing" && speed > 14;
    const t = performance.now() * 0.001;
    lines.current.children.forEach((c, i) => {
      const m = c as THREE.Mesh;
      m.visible = active;
      if (!active) return;
      const z = ((t * speed * 0.42 + i * 3.1) % 48) - 8;
      m.position.set(
        (i % 2 === 0 ? -1 : 1) * (1.8 + (i % 4) * 0.38),
        ((i * 0.7) % 2.6) - 1.3 + surfaceBlend * 2.2,
        -z,
      );
      mats[i]!.opacity =
        (od ? 0.22 : 0.1) + Math.min(0.4, (speed - 14) * 0.022);
      mats[i]!.color.set(
        od ? "#ff6b9d" : surfaceBlend > 0.5 ? "#ff8ab5" : "#7ec8ff",
      );
    });
  });

  return (
    <group ref={lines}>
      {mats.map((mat, i) => (
        <mesh key={i} material={mat}>
          <boxGeometry args={[0.045, 0.045, 3.2]} />
        </mesh>
      ))}
    </group>
  );
}
