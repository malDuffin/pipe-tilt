import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useGameStore } from "@/store/gameStore";
import {
  PIPE_RADIUS,
  TRAPDOOR_APPROACH_DIST,
  TRAPDOOR_HALF_WIDTH,
  TRAPDOOR_WARN_DIST,
} from "./constants";
import { surfaceRadius } from "./surfaceMath";

const ARROW_COUNT = 5;
/** Travel through hatch is always local −Y (walkable +Y → through wall). */
const ARROW_PATH = 2.4;

/**
 * Trapdoor hatch — fixed to the pipe.
 * Transparent scrolling arrows: inside→OUT (through wall out), outside→IN.
 */
export function TrapdoorMesh() {
  const root = useRef<THREE.Group>(null);
  const hatch = useRef<THREE.Group>(null);
  const leftDoor = useRef<THREE.Mesh>(null);
  const rightDoor = useRef<THREE.Mesh>(null);
  const glow = useRef<THREE.Mesh>(null);
  const ring = useRef<THREE.Mesh>(null);
  const beacon = useRef<THREE.Mesh>(null);
  const arrowGroup = useRef<THREE.Group>(null);
  const arrowMeshes = useRef<(THREE.Mesh | null)[]>([]);
  const pulse = useRef(0);

  const mats = useMemo(
    () => ({
      frame: new THREE.MeshBasicMaterial({ color: "#ffd166" }),
      hole: new THREE.MeshBasicMaterial({
        color: "#050810",
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      }),
      glow: new THREE.MeshBasicMaterial({
        color: "#ffd166",
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
      hinge: new THREE.MeshBasicMaterial({ color: "#ff6b9d" }),
      doorL: new THREE.MeshBasicMaterial({
        color: "#1e2a44",
        side: THREE.DoubleSide,
      }),
      doorR: new THREE.MeshBasicMaterial({
        color: "#243050",
        side: THREE.DoubleSide,
      }),
      beacon: new THREE.MeshBasicMaterial({
        color: "#ffd166",
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
      }),
      // Shared translucent arrow material — color/opacity animated per frame
      arrow: new THREE.MeshBasicMaterial({
        color: "#ffd166",
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    }),
    [],
  );

  const arrowGeo = useMemo(() => new THREE.ConeGeometry(0.32, 0.55, 5), []);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    pulse.current += dt;
    const store = useGameStore.getState();
    if (!root.current || !hatch.current) return;

    const td = store.trapdoor;
    const menu = store.phase === "menu";

    root.current.rotation.z =
      menu && !td
        ? performance.now() * 0.00018
        : store.phase === "playing" || store.phase === "paused"
          ? store.pipeAngle
          : store.pipeAngle;

    if (!td && !menu) {
      hatch.current.visible = false;
      return;
    }
    hatch.current.visible = true;

    // Direction: outside = pink, inside = cyan. Arrows always travel local −Y
    // (from walkable side through the wall) — hatch orientation already matches surface.
    const goingOut = menu
      ? store.surfaceBlend < 0.5
      : td
        ? td.to === "outside"
        : true;
    const dirColor = goingOut ? "#ff6b9d" : "#2ee6c5";

    const animateArrows = (speed = 1.6, baseOpacity = 0.5) => {
      if (!arrowGroup.current) return;
      arrowGroup.current.visible = true;
      mats.arrow.color.set(dirColor);
      // Cones point along local −Y (through the hatch)
      // Cone default points +Y; rotate X so tip goes −Y
      for (let i = 0; i < ARROW_COUNT; i++) {
        const m = arrowMeshes.current[i];
        if (!m) continue;
        // Loop along path: start above surface (+Y) → through (−Y)
        const t =
          ((pulse.current * speed + i / ARROW_COUNT) % 1 + 1) % 1;
        // y: +1.1 → −1.3
        const y = 1.1 - t * ARROW_PATH;
        m.position.set(0, y, 0);
        m.rotation.set(Math.PI, 0, 0); // tip toward −Y
        // Fade at ends of the loop
        const edge = Math.sin(t * Math.PI);
        const fade = edge * edge;
        m.scale.setScalar(0.75 + fade * 0.55);
        // Instance-like opacity via material is shared — use scale + group opacity
      }
      mats.arrow.opacity =
        baseOpacity + Math.sin(pulse.current * 5) * 0.12;
    };

    if (menu && !td) {
      const blend = store.surfaceBlend;
      const r = surfaceRadius(blend);
      const localAng = 0;
      hatch.current.position.set(
        Math.sin(localAng) * r,
        -Math.cos(localAng) * r,
        -14,
      );
      hatch.current.rotation.z = localAng + blend * Math.PI;
      const open = 0.35 + Math.sin(pulse.current * 2) * 0.15;
      if (leftDoor.current) leftDoor.current.rotation.y = -open * 1.4;
      if (rightDoor.current) rightDoor.current.rotation.y = open * 1.4;
      mats.glow.opacity = 0.35 + Math.sin(pulse.current * 4) * 0.15;
      mats.glow.color.set(dirColor);
      mats.frame.color.set(dirColor);
      if (beacon.current) {
        beacon.current.visible = false;
      }
      animateArrows(1.4, 0.45);
      return;
    }

    if (!td) return;

    const blendForPlace =
      td.outcome === "flipping"
        ? store.surfaceBlend
        : td.from === "outside"
          ? 1
          : 0;
    const r = surfaceRadius(blendForPlace);
    const localAng = td.hatchAngle;
    const ahead = td.dist - store.distance;

    hatch.current.position.set(
      Math.sin(localAng) * r,
      -Math.cos(localAng) * r,
      -ahead,
    );
    hatch.current.rotation.set(0, 0, localAng + blendForPlace * Math.PI);

    const distT = THREE.MathUtils.clamp(ahead / TRAPDOOR_WARN_DIST, 0, 1.2);
    const farBoost = 1 + distT * 0.35;
    hatch.current.scale.setScalar(farBoost);

    const open = td.doorOpen;
    if (leftDoor.current) leftDoor.current.rotation.y = -open * Math.PI * 0.72;
    if (rightDoor.current) rightDoor.current.rotation.y = open * Math.PI * 0.72;

    const flipping = td.outcome === "flipping";
    const near = ahead < TRAPDOOR_APPROACH_DIST || flipping;
    const pulseCol =
      0.75 + Math.sin(pulse.current * (flipping ? 14 : near ? 7 : 3.5)) * 0.25;

    if (flipping) {
      mats.frame.color.setRGB(0.2 * pulseCol, 1 * pulseCol, 0.75 * pulseCol);
      mats.glow.color.set("#2ee6c5");
      mats.glow.opacity = 0.55 + Math.sin(pulse.current * 12) * 0.35;
      mats.beacon.color.set("#2ee6c5");
      // Fast arrows during flip
      animateArrows(3.2, 0.7);
    } else {
      mats.frame.color.set(dirColor);
      mats.glow.color.set("#ffd166");
      mats.glow.opacity =
        0.28 +
        (1 - distT) * 0.25 +
        open * 0.35 +
        Math.sin(pulse.current * 5) * 0.08;
      mats.beacon.color.set(dirColor);
      // Steady transparent stream
      animateArrows(near ? 2.1 : 1.35, near ? 0.62 : 0.42);
    }

    if (glow.current) {
      glow.current.scale.setScalar(
        1 + open * 0.15 + (flipping ? td.flipT * 0.3 : distT * 0.2),
      );
    }
    if (beacon.current) {
      // Beacon replaced by moving arrows — keep subtle
      beacon.current.visible = false;
    }
    if (ring.current) {
      ring.current.visible = flipping;
      if (flipping) {
        ring.current.rotation.z = td.flipT * Math.PI * 2;
        ring.current.scale.setScalar(1 + td.flipT * 0.8);
      }
    }
  });

  const w = 2 * PIPE_RADIUS * Math.sin(TRAPDOOR_HALF_WIDTH * 1.1);
  const d = 1.6;

  return (
    <group ref={root}>
      <group ref={hatch} visible={false}>
        <mesh
          material={mats.hole}
          position={[0, 0.02, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <planeGeometry args={[w * 0.95, d * 0.95]} />
        </mesh>

        <mesh material={mats.frame} position={[0, 0.06, d * 0.5]}>
          <boxGeometry args={[w + 0.2, 0.1, 0.12]} />
        </mesh>
        <mesh material={mats.frame} position={[0, 0.06, -d * 0.5]}>
          <boxGeometry args={[w + 0.2, 0.1, 0.12]} />
        </mesh>
        <mesh material={mats.frame} position={[w * 0.5, 0.06, 0]}>
          <boxGeometry args={[0.12, 0.1, d]} />
        </mesh>
        <mesh material={mats.frame} position={[-w * 0.5, 0.06, 0]}>
          <boxGeometry args={[0.12, 0.1, d]} />
        </mesh>

        <mesh
          ref={glow}
          material={mats.glow}
          position={[0, 0.04, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry
            args={[Math.min(w, d) * 0.35, Math.min(w, d) * 0.55, 20]}
          />
        </mesh>

        <mesh ref={beacon} material={mats.beacon} position={[0, 0.55, 0]} visible={false}>
          <sphereGeometry args={[0.35, 10, 10]} />
        </mesh>

        <mesh ref={ring} material={mats.hinge} position={[0, 0.12, 0]} visible={false}>
          <torusGeometry args={[0.9, 0.06, 6, 20]} />
        </mesh>

        <group position={[-w * 0.25, 0.08, 0]}>
          <mesh
            ref={leftDoor}
            material={mats.doorL}
            position={[w * 0.25, 0, 0]}
          >
            <boxGeometry args={[w * 0.48, 0.08, d * 0.9]} />
          </mesh>
          <mesh material={mats.hinge} position={[0, 0.05, d * 0.35]}>
            <boxGeometry args={[0.1, 0.12, 0.15]} />
          </mesh>
          <mesh material={mats.hinge} position={[0, 0.05, -d * 0.35]}>
            <boxGeometry args={[0.1, 0.12, 0.15]} />
          </mesh>
        </group>

        <group position={[w * 0.25, 0.08, 0]}>
          <mesh
            ref={rightDoor}
            material={mats.doorR}
            position={[-w * 0.25, 0, 0]}
          >
            <boxGeometry args={[w * 0.48, 0.08, d * 0.9]} />
          </mesh>
          <mesh material={mats.hinge} position={[0, 0.05, d * 0.35]}>
            <boxGeometry args={[0.1, 0.12, 0.15]} />
          </mesh>
          <mesh material={mats.hinge} position={[0, 0.05, -d * 0.35]}>
            <boxGeometry args={[0.1, 0.12, 0.15]} />
          </mesh>
        </group>

        {/* Transparent scrolling direction arrows through the hatch */}
        <group ref={arrowGroup}>
          {Array.from({ length: ARROW_COUNT }, (_, i) => (
            <mesh
              key={i}
              ref={(el) => {
                arrowMeshes.current[i] = el;
              }}
              geometry={arrowGeo}
              material={mats.arrow}
              position={[0, 0.8 - i * 0.45, 0]}
              rotation={[Math.PI, 0, 0]}
              renderOrder={40}
            />
          ))}
        </group>
      </group>
    </group>
  );
}
