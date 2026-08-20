import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useGameStore } from "@/store/gameStore";
import { posOnSurface } from "./surfaceMath";

/**
 * Runner stays on one sector of the pipe. Feet rotate in place with blend
 * (camera shares the same up) so they stay upright and the tube appears to roll.
 * Position always comes from playerAngle — never a separate flip path (no land snap).
 */
export function Player() {
  const group = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const halo = useRef<THREE.Mesh>(null);
  const trail = useRef<THREE.Points>(null);
  const bob = useRef(0);
  const stretch = useRef(1);
  const displayAngle = useRef(0);
  const displayBlend = useRef(0);

  const mats = useMemo(() => {
    const mk = (color: string) =>
      new THREE.MeshBasicMaterial({
        color,
        depthTest: true,
        depthWrite: true,
      });
    return {
      body: mk("#f7fbff"),
      bodyOut: mk("#e8fff8"),
      visor: mk("#1a2a44"),
      accent: mk("#2ee6c5"),
      skin: mk("#ffe8d6"),
      pack: mk("#141c30"),
      tail: mk("#ff6b9d"),
      boot: mk("#243050"),
      gold: mk("#ffd166"),
      halo: new THREE.MeshBasicMaterial({
        color: "#2ee6c5",
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        depthTest: true,
        side: THREE.BackSide,
      }),
    };
  }, []);

  const trailGeo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(60 * 3), 3),
    );
    return g;
  }, []);
  const trailMat = useMemo(
    () =>
      new THREE.PointsMaterial({
        color: "#2ee6c5",
        size: 0.14,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      }),
    [],
  );

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const {
      surfaceBlend,
      invincibleUntil,
      phase,
      playerAngle,
      speed,
      lastFlipAt,
      trapdoor,
      flipSettle,
    } = useGameStore.getState();
    bob.current += dt * (8 + Math.min(6, speed * 0.15));
    if (!group.current) return;

    const flipping = trapdoor?.outcome === "flipping";
    const flipT = trapdoor?.flipT ?? 0;

    // During flip angle is locked — track it hard so display never lags into a snap
    const angK = flipping ? 28 : flipSettle > 0.05 ? 18 : 16;
    const blendK = flipping ? 28 : 14;
    displayAngle.current +=
      (playerAngle - displayAngle.current) * (1 - Math.exp(-angK * dt));
    displayBlend.current +=
      (surfaceBlend - displayBlend.current) * (1 - Math.exp(-blendK * dt));
    // Snap residual when locked so end-of-flip has zero error
    if (flipping && Math.abs(playerAngle - displayAngle.current) < 0.0005) {
      displayAngle.current = playerAngle;
    }
    const a = displayAngle.current;
    const b = displayBlend.current;

    // Single position path always — same before / during / after flip
    const p = posOnSurface(a, b, 0.4);
    const px = p.x;
    const py = p.y;
    const wa = p.angle;

    group.current.position.set(
      px,
      py + Math.sin(bob.current) * (flipping ? 0.006 : 0.03),
      0.4,
    );

    const feetAng = wa + b * Math.PI;
    group.current.rotation.set(0, 0, feetAng);
    group.current.renderOrder = 30;
    group.current.frustumCulled = false;

    mats.body.color.set(b > 0.5 ? "#f0fffa" : "#f7fbff");
    mats.accent.color.set(b > 0.5 ? "#5fffd8" : "#2ee6c5");
    if (halo.current) {
      halo.current.visible = b > 0.35;
      mats.halo.opacity = 0.25 + b * 0.45;
      const hs = 1.05 + b * 0.12 + Math.sin(bob.current * 4) * 0.03;
      halo.current.scale.setScalar(hs);
    }

    if (body.current) {
      body.current.rotation.z = a * 0.08;
      body.current.rotation.x = 0;
      const mid = flipping ? Math.sin(flipT * Math.PI) : 0;
      const flipBoost =
        performance.now() - lastFlipAt < 500
          ? 1 + (1 - (performance.now() - lastFlipAt) / 500) * 0.18
          : 1;
      const sizeBoost = 1 + b * 0.12;
      const targetStretch =
        phase === "playing"
          ? (1 +
              Math.min(0.18, (speed - 12) * 0.008) * flipBoost +
              mid * 0.12) *
            sizeBoost
          : 1;
      stretch.current +=
        (targetStretch - stretch.current) * (1 - Math.exp(-12 * dt));
      const sy = stretch.current;
      const sx = 1 / Math.sqrt(sy / sizeBoost);
      body.current.scale.set(sx * sizeBoost, sy, sx * sizeBoost);
      body.current.position.y = Math.sin(bob.current * 2) * 0.03;
    }

    const invincible = performance.now() < invincibleUntil;
    const settling = flipSettle > 0.15;
    if (flipping || settling || b > 0.4) {
      group.current.visible = true;
    } else {
      group.current.visible =
        !invincible || Math.floor(performance.now() / 70) % 2 === 0;
    }

    if (typeof window !== "undefined") {
      (window as unknown as { __pipePlayer?: object }).__pipePlayer = {
        pos: [px, py, 0.4],
        wa,
        b,
        feetAng,
        visible: group.current.visible,
      };
    }

    if (trail.current) {
      const arr = trail.current.geometry.attributes.position
        .array as Float32Array;
      for (let i = 0; i < 60; i++) {
        arr[i * 3] = (Math.random() - 0.5) * 0.4;
        arr[i * 3 + 1] = 0.2 + Math.random() * 0.45;
        arr[i * 3 + 2] = -0.15 - Math.random() * (0.9 + speed * 0.04);
      }
      trail.current.geometry.attributes.position.needsUpdate = true;
      trailMat.color.lerpColors(
        new THREE.Color("#2ee6c5"),
        new THREE.Color("#7dffe0"),
        b,
      );
      trailMat.opacity = 0.75 + b * 0.25;
    }
  });

  return (
    <group ref={group} renderOrder={30} frustumCulled={false}>
      <mesh
        ref={halo}
        position={[0, 0.7, 0]}
        material={mats.halo}
        renderOrder={29}
        visible={false}
      >
        <sphereGeometry args={[0.75, 14, 14]} />
      </mesh>
      <group ref={body}>
        <mesh position={[0, 0.55, 0]} material={mats.body} renderOrder={31}>
          <capsuleGeometry args={[0.36, 0.55, 4, 8]} />
        </mesh>
        <mesh position={[0, 0.62, 0.26]} material={mats.visor} renderOrder={31}>
          <boxGeometry args={[0.44, 0.32, 0.08]} />
        </mesh>
        <mesh position={[0, 0.62, 0.31]} material={mats.accent} renderOrder={31}>
          <boxGeometry args={[0.24, 0.14, 0.04]} />
        </mesh>
        <mesh position={[0, 1.24, 0]} material={mats.skin} renderOrder={31}>
          <icosahedronGeometry args={[0.36, 0]} />
        </mesh>
        <mesh position={[0, 1.26, 0.24]} material={mats.accent} renderOrder={31}>
          <boxGeometry args={[0.42, 0.16, 0.1]} />
        </mesh>
        <mesh
          position={[0, 1.52, -0.05]}
          rotation={[0.3, 0, 0]}
          material={mats.tail}
          renderOrder={31}
        >
          <coneGeometry args={[0.11, 0.34, 5]} />
        </mesh>
        <mesh position={[0, 0.55, -0.34]} material={mats.pack} renderOrder={31}>
          <boxGeometry args={[0.44, 0.48, 0.24]} />
        </mesh>
        <mesh position={[0, 0.32, -0.48]} material={mats.tail} renderOrder={31}>
          <coneGeometry args={[0.17, 0.36, 6]} />
        </mesh>
        <mesh position={[0, 0.22, -0.62]} material={mats.gold} renderOrder={31}>
          <sphereGeometry args={[0.13, 6, 6]} />
        </mesh>
        <mesh
          position={[-0.18, 0.1, 0.1]}
          rotation={[0.5, 0, 0.08]}
          material={mats.boot}
          renderOrder={31}
        >
          <capsuleGeometry args={[0.13, 0.36, 3, 6]} />
        </mesh>
        <mesh
          position={[0.18, 0.1, -0.1]}
          rotation={[-0.5, 0, -0.08]}
          material={mats.boot}
          renderOrder={31}
        >
          <capsuleGeometry args={[0.13, 0.36, 3, 6]} />
        </mesh>
        <mesh
          position={[-0.44, 0.62, 0.05]}
          rotation={[0.2, 0, 0.4]}
          material={mats.body}
          renderOrder={31}
        >
          <capsuleGeometry args={[0.09, 0.34, 3, 6]} />
        </mesh>
        <mesh
          position={[0.44, 0.62, 0.05]}
          rotation={[-0.2, 0, -0.4]}
          material={mats.body}
          renderOrder={31}
        >
          <capsuleGeometry args={[0.09, 0.34, 3, 6]} />
        </mesh>
      </group>
      <points ref={trail} geometry={trailGeo} material={trailMat} />
    </group>
  );
}
