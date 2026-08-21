import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Player } from "./Player";
import { Pickups } from "./Pickups";
import { Effects, BurstFX, SpeedLines } from "./Effects";
import { GameLoop } from "./GameLoop";
import { TrapdoorMesh } from "./Trapdoor";
import { useGameStore } from "@/store/gameStore";
import { PIPE_RADIUS, COLORS } from "./constants";
import { posOnSurface } from "./surfaceMath";
import { registerXRRenderer } from "@/components/tracking/xrBridge";

function Lights() {
  const pulse = useRef(0);
  const p1 = useRef<THREE.PointLight>(null);
  const p2 = useRef<THREE.PointLight>(null);
  const { scene } = useThree();
  const fogIn = useMemo(() => new THREE.Color("#0a1428"), []);
  const fogOut = useMemo(() => new THREE.Color("#1c0814"), []);

  useFrame((_, dt) => {
    pulse.current += dt;
    const { surfaceBlend, speed, phase, playerAngle, trapdoor, overdriveUntil } =
      useGameStore.getState();
    const od = performance.now() < overdriveUntil ? 1.35 : 1;
    const boost = (phase === "playing" ? 1 + speed * 0.02 : 1) * od;
    const flipMid =
      trapdoor?.outcome === "flipping"
        ? Math.sin(trapdoor.flipT * Math.PI)
        : 0;
    const flipBoost = 1 + flipMid * 0.55;
    if (p1.current) {
      p1.current.intensity =
        (3.6 + Math.sin(pulse.current * 3) * 0.7) * boost * flipBoost;
      p1.current.color.lerpColors(
        new THREE.Color("#2ee6c5"),
        new THREE.Color("#ff6b9d"),
        surfaceBlend,
      );
      const p = posOnSurface(playerAngle, surfaceBlend, 1.5);
      p1.current.position.set(
        p.x * 0.35,
        p.y * 0.35 + (1 - surfaceBlend) * -0.5,
        1.5,
      );
    }
    if (p2.current) {
      p2.current.intensity =
        (2.6 + Math.cos(pulse.current * 2.2) * 0.5) * boost * flipBoost;
    }
    const fog = scene.fog as THREE.Fog | null;
    if (fog) fog.color.copy(fogIn).lerp(fogOut, surfaceBlend);
  });

  return (
    <>
      <color attach="background" args={["#08101f"]} />
      {/* 3× prior fog range (was near 40 / far 160) */}
      <fog attach="fog" args={["#0a1428", 120, 480]} />
      <ambientLight intensity={0.55} color="#c8dcff" />
      <directionalLight position={[4, 8, 5]} intensity={1.15} color="#ffffff" />
      <pointLight
        ref={p1}
        position={[0, -2.2, 1.5]}
        intensity={3.5}
        color="#2ee6c5"
        distance={48}
      />
      <pointLight
        ref={p2}
        position={[0, 2.5, -40]}
        intensity={2.6}
        color="#ff6b9d"
        distance={90}
      />
      <pointLight
        position={[0, 0, -90]}
        intensity={2.2}
        color="#7ec8ff"
        distance={140}
      />
      <hemisphereLight args={["#7aa8e0", "#12081c", 0.7]} />
    </>
  );
}

/**
 * Chase cam locked to player "up" so the runner stays upright through flips.
 * Inside: pipe-center axis, behind player, looking far down the tube (3× view).
 * Outside: elevated chase above the runner on the hull.
 */
function CameraRig() {
  const { camera } = useThree();
  const t = useRef(0);
  const sm = useRef({
    x: 0,
    y: 0,
    z: 18.5,
    lookX: 0,
    lookY: -0.55,
    lookZ: -28,
    upX: 0,
    upY: 1,
    fov: 52,
    leanRoll: 0,
  });
  const _fwd = useRef(new THREE.Vector3());
  const _right = useRef(new THREE.Vector3());
  const _up = useRef(new THREE.Vector3());
  const _pos = useRef(new THREE.Vector3());
  const _look = useRef(new THREE.Vector3());
  const _inPos = useRef(new THREE.Vector3());
  const _outPos = useRef(new THREE.Vector3());
  const _inLook = useRef(new THREE.Vector3());
  const _outLook = useRef(new THREE.Vector3());

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    t.current += dt;
    const store = useGameStore.getState();
    const {
      trauma,
      surfaceBlend: b,
      phase,
      playerAngle,
      speed,
      fovPunch,
      reducedMotion,
      trapdoor,
      flipSettle,
      jumpY,
    } = store;

    const shakeAmt = reducedMotion ? 0 : trauma * trauma;
    const n1 = Math.sin(t.current * 37.1) * Math.cos(t.current * 23.3);
    const n2 = Math.cos(t.current * 29.7) * Math.sin(t.current * 41.2);

    const p = posOnSurface(playerAngle, b, 0);
    const fx = p.x;
    const fy = p.y;
    const wa = p.angle;
    const fz = 0.4;

    const flipping = trapdoor?.outcome === "flipping";
    const flipEnv = flipping
      ? Math.sin((trapdoor?.flipT ?? 0) * Math.PI)
      : 0;
    const settleEnv = flipSettle * flipSettle;

    const headAng = wa + b * Math.PI;
    _up.current.set(-Math.sin(headAng), Math.cos(headAng), 0).normalize();
    _fwd.current.set(0, 0, -1);
    _right.current.crossVectors(_up.current, _fwd.current).normalize();
    if (_right.current.lengthSq() < 0.01) _right.current.set(1, 0, 0);
    _fwd.current.crossVectors(_right.current, _up.current).normalize();

    const slideDrop = store.sliding ? 0.32 : 0;
    const torso =
      THREE.MathUtils.lerp(0.55, 0.7, b) + jumpY * 0.55 - slideDrop;
    const focusX = fx + _up.current.x * torso;
    const focusY = fy + _up.current.y * torso;
    const focusZ = fz;

    const outHeight = (phase === "menu" ? 7.8 : 7.0) + flipEnv * 0.2;
    const back = THREE.MathUtils.lerp(
      phase === "menu" ? 18.5 : 16.5,
      phase === "menu" ? 23.6 : 21.6,
      b,
    );
    const sideAmt =
      playerAngle *
      THREE.MathUtils.lerp(0.08, 0.1, b) *
      (1 - (flipping ? 0.85 : settleEnv * 0.5));

    let hatchPull = 0;
    if (trapdoor && trapdoor.outcome === "pending") {
      const ahead = trapdoor.dist - store.distance;
      if (ahead > -2 && ahead < 40) {
        hatchPull = (1 - Math.min(1, Math.abs(ahead - 4) / 30)) * 0.35;
      }
    }

    // 3× look-ahead so the far pipe fills the view (was ~10)
    const lookAhead = THREE.MathUtils.lerp(30, 27, b) + hatchPull * 0.8;

    _inPos.current.set(
      sideAmt * 0.35 + n1 * shakeAmt * 0.12,
      n2 * shakeAmt * 0.1,
      fz + back + hatchPull * 0.35,
    );
    _inLook.current.set(sideAmt * 0.12, -0.55, fz - lookAhead);

    _outPos.current.set(focusX, focusY, focusZ);
    _outPos.current.addScaledVector(_up.current, outHeight);
    _outPos.current.addScaledVector(_fwd.current, -(back + hatchPull * 0.35));
    _outPos.current.addScaledVector(_right.current, sideAmt);
    _outPos.current.x += n1 * shakeAmt * 0.22;
    _outPos.current.y += n2 * shakeAmt * 0.16;

    _outLook.current.set(focusX, focusY, focusZ);
    _outLook.current.addScaledVector(_fwd.current, lookAhead);
    _outLook.current.addScaledVector(_up.current, -2.6);
    _outLook.current.addScaledVector(_right.current, sideAmt * 0.15);

    _pos.current.lerpVectors(_inPos.current, _outPos.current, b);
    _look.current.lerpVectors(_inLook.current, _outLook.current, b);

    const baseFov = phase === "menu" ? 52 : THREE.MathUtils.lerp(50, 48, b);
    const speedFov = Math.min(2, Math.max(0, speed - 14) * 0.05);
    const targetFov =
      baseFov +
      speedFov +
      fovPunch * 4 +
      hatchPull * 0.5 +
      flipEnv * 1.0 +
      settleEnv * 0.25;

    const leanRoll =
      -playerAngle *
      THREE.MathUtils.lerp(0.05, 0.05, b) *
      (1 - (flipping ? 0.9 : settleEnv * 0.4));

    const k = 1 - Math.exp(-(flipping ? 12 : settleEnv > 0.05 ? 9 : 10) * dt);
    sm.current.x += (_pos.current.x - sm.current.x) * k;
    sm.current.y += (_pos.current.y - sm.current.y) * k;
    sm.current.z += (_pos.current.z - sm.current.z) * k;
    sm.current.lookX += (_look.current.x - sm.current.lookX) * k;
    sm.current.lookY += (_look.current.y - sm.current.lookY) * k;
    sm.current.lookZ += (_look.current.z - sm.current.lookZ) * k;
    sm.current.upX += (_up.current.x - sm.current.upX) * k;
    sm.current.upY += (_up.current.y - sm.current.upY) * k;
    sm.current.leanRoll += (leanRoll - sm.current.leanRoll) * k;
    sm.current.fov += (targetFov - sm.current.fov) * (1 - Math.exp(-9 * dt));

    const su = Math.hypot(sm.current.upX, sm.current.upY) || 1;
    camera.up.set(sm.current.upX / su, sm.current.upY / su, 0);
    camera.position.set(sm.current.x, sm.current.y, sm.current.z);
    camera.lookAt(sm.current.lookX, sm.current.lookY, sm.current.lookZ);
    camera.rotation.z += sm.current.leanRoll;

    if ("fov" in camera) {
      const cam = camera as THREE.PerspectiveCamera;
      cam.fov = sm.current.fov;
      cam.far = 660;
      cam.near = 0.15;
      cam.updateProjectionMatrix();
    }

    if (typeof window !== "undefined") {
      (window as unknown as { __pipeCam?: object }).__pipeCam = {
        b,
        focus: [focusX, focusY, focusZ],
        cam: [sm.current.x, sm.current.y, sm.current.z],
        look: [sm.current.lookX, sm.current.lookY, sm.current.lookZ],
        up: [sm.current.upX / su, sm.current.upY / su, 0],
        radial: Math.hypot(sm.current.x, sm.current.y),
        behind: sm.current.z - fz,
        lookAhead,
        back,
        phase: store.phase,
        surface: store.surface,
      };
    }
  });

  return null;
}

function EnvironmentFX() {
  const nebula = useMemo(() => {
    const g = new THREE.SphereGeometry(200, 24, 16);
    const m = new THREE.MeshBasicMaterial({
      color: "#152848",
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.95,
    });
    return { g, m };
  }, []);

  const starPos = useMemo(() => {
    const n = 480;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const r = 60 + Math.random() * 120;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      pos[i * 3 + 2] = r * Math.cos(phi) - 20;
    }
    return pos;
  }, []);

  return (
    <group>
      <mesh geometry={nebula.g} material={nebula.m} />
      <mesh position={[40, 30, -80]}>
        <sphereGeometry args={[36, 12, 12]} />
        <meshBasicMaterial
          color="#2a1850"
          transparent
          opacity={0.35}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[-50, -20, -100]}>
        <sphereGeometry args={[44, 12, 12]} />
        <meshBasicMaterial
          color="#0a3048"
          transparent
          opacity={0.3}
          depthWrite={false}
        />
      </mesh>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[starPos, 3]} />
        </bufferGeometry>
        <pointsMaterial
          color="#e8f2ff"
          size={0.28}
          sizeAttenuation
          transparent
          opacity={0.9}
          depthWrite={false}
        />
      </points>
    </group>
  );
}

function EnergyCore() {
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#2ee6c5",
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    [],
  );
  const spin = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    const { surfaceBlend, speed, phase } = useGameStore.getState();
    mat.color.lerpColors(
      new THREE.Color("#2ee6c5"),
      new THREE.Color("#ff6b9d"),
      surfaceBlend,
    );
    mat.opacity =
      0.12 +
      Math.min(0.22, speed * 0.006) +
      (phase === "playing" ? 0.04 : 0.02);
    if (spin.current) spin.current.rotation.z += dt * (0.35 + speed * 0.03);
  });
  return (
    <group ref={spin}>
      <mesh
        material={mat}
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0, -90]}
      >
        <cylinderGeometry args={[0.14, 0.14, 240, 10, 1, true]} />
      </mesh>
    </group>
  );
}

function NeonPipe() {
  const group = useRef<THREE.Group>(null);
  const segs = useRef<(THREE.Group | null)[]>([]);
  const guideIn = useRef<(THREE.Mesh | null)[]>([]);
  const guideOut = useRef<(THREE.Mesh | null)[]>([]);
  const chevIn = useRef<(THREE.Group | null)[]>([]);
  const chevOut = useRef<(THREE.Group | null)[]>([]);
  const offsets = useRef<number[]>([]);
  const pulse = useRef(0);
  // Longer tunnel ribbon so 3× fog still has geometry (~42 * 6.5 ≈ 273m)
  const COUNT = 42;
  const LEN = 6.5;

  const mats = useMemo(() => {
    const glassIn = new THREE.MeshPhysicalMaterial({
      color: "#9ad8ff",
      metalness: 0.08,
      roughness: 0.08,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
      premultipliedAlpha: true,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      ior: 1.45,
      thickness: 0.4,
      specularIntensity: 1,
      specularColor: new THREE.Color("#e4f7ff"),
      emissive: new THREE.Color("#14344c"),
      emissiveIntensity: 0.32,
    });
    const glassOut = new THREE.MeshPhysicalMaterial({
      color: "#ff9ec0",
      metalness: 0.08,
      roughness: 0.12,
      transparent: true,
      opacity: 0.1,
      side: THREE.DoubleSide,
      depthWrite: false,
      premultipliedAlpha: true,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
      ior: 1.4,
      thickness: 0.55,
      specularIntensity: 1,
      specularColor: new THREE.Color("#ffd4e8"),
      emissive: new THREE.Color("#2a1020"),
      emissiveIntensity: 0.2,
    });
    const neon = (
      color: string,
      emissive: string,
      intensity: number,
    ) =>
      new THREE.MeshStandardMaterial({
        color,
        emissive,
        emissiveIntensity: intensity,
        roughness: 0.28,
        metalness: 0.45,
      });
    return {
      rimA: neon("#d8fff6", COLORS.pipeRim, 2.5),
      rimB: neon("#ffd0e4", COLORS.pipeOutside, 2.1),
      strut: neon("#c8e4ff", "#6aa8e0", 1.1),
      rail: neon("#ffe9a8", COLORS.coin, 1.6),
      guideIn: new THREE.MeshBasicMaterial({
        color: "#50ffc8",
        transparent: true,
        opacity: 1,
        depthWrite: false,
      }),
      guideOut: new THREE.MeshBasicMaterial({
        color: "#ff6b9d",
        transparent: true,
        opacity: 0.15,
        depthWrite: false,
      }),
      shell: glassIn,
      shellOuter: glassOut,
      chevronIn: new THREE.MeshBasicMaterial({
        color: "#2ee6c5",
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
      chevronOut: new THREE.MeshBasicMaterial({
        color: "#ff6b9d",
        transparent: true,
        opacity: 0.15,
        depthWrite: false,
      }),
      _glassIn: new THREE.Color("#9ad8ff"),
      _glassOut: new THREE.Color("#ff8ab0"),
    };
  }, []);

  if (offsets.current.length === 0) {
    for (let i = 0; i < COUNT; i++) offsets.current[i] = i * LEN;
  }

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    pulse.current += dt;
    const { phase, speed, pipeAngle, surfaceBlend } = useGameStore.getState();
    if (!group.current) return;

    group.current.rotation.z =
      phase === "menu" ? performance.now() * 0.00018 : pipeAngle;

    if (phase === "playing") {
      const scroll = speed * dt;
      for (let i = 0; i < COUNT; i++) {
        offsets.current[i] -= scroll;
        if (offsets.current[i] < -LEN) {
          offsets.current[i] += COUNT * LEN;
        }
        const g = segs.current[i];
        if (g) {
          g.position.z = -offsets.current[i];
          g.visible = true;
        }
      }
    }

    const b = surfaceBlend;
    mats.rimA.color.set(b < 0.5 ? "#d8fff6" : "#ffd0e4");
    mats.rimA.emissive.set(b < 0.5 ? COLORS.pipeRim : COLORS.pipeOutside);
    mats.rimB.color.set(b < 0.5 ? "#ffd0e4" : "#ffe9a8");
    mats.rimB.emissive.set(b < 0.5 ? COLORS.pipeOutside : "#ffd166");
    mats.shell.color.copy(mats._glassIn).lerp(mats._glassOut, b * 0.55);
    mats.shell.opacity = 0.18 * (1 - b * 0.28);
    mats.shell.emissiveIntensity = 0.22 + (1 - b) * 0.1;
    mats.shellOuter.color.copy(mats._glassOut).lerp(mats._glassIn, (1 - b) * 0.35);
    mats.shellOuter.opacity = 0.08 + b * 0.18;
    mats.shellOuter.emissiveIntensity = 0.12 + b * 0.14;
    mats.chevronIn.opacity =
      (0.5 + Math.sin(pulse.current * 4) * 0.2) * (1 - b);
    mats.chevronOut.opacity =
      (0.65 + Math.sin(pulse.current * 4) * 0.25) * Math.min(1, b * 1.2);
    mats.guideIn.opacity = Math.max(0.05, 1 - b * 1.1);
    mats.guideOut.opacity = Math.min(1, 0.15 + b * 1.0);

    for (let i = 0; i < COUNT; i++) {
      const gin = guideIn.current[i];
      const gout = guideOut.current[i];
      if (gin) gin.visible = b < 0.95;
      if (gout) gout.visible = b > 0.05;
      const cin = chevIn.current[i];
      const cout = chevOut.current[i];
      if (cin) cin.visible = b < 0.9;
      if (cout) cout.visible = b > 0.1;
    }
  });

  const bottomIn = -PIPE_RADIUS + 0.05;
  const bottomOut = -PIPE_RADIUS - 0.2;

  return (
    <group ref={group}>
      {Array.from({ length: COUNT }, (_, i) => (
        <group
          key={i}
          ref={(el) => {
            segs.current[i] = el;
          }}
          position={[0, 0, -i * LEN]}
        >
          <mesh
            material={mats.shell}
            rotation={[Math.PI / 2, 0, 0]}
            position={[0, 0, LEN * 0.5]}
          >
            <cylinderGeometry
              args={[
                PIPE_RADIUS * 0.98,
                PIPE_RADIUS * 0.98,
                LEN * 0.96,
                28,
                1,
                true,
              ]}
            />
          </mesh>
          <mesh
            material={mats.shellOuter}
            rotation={[Math.PI / 2, 0, 0]}
            position={[0, 0, LEN * 0.5]}
          >
            <cylinderGeometry
              args={[
                PIPE_RADIUS * 1.08,
                PIPE_RADIUS * 1.08,
                LEN * 0.96,
                28,
                1,
                true,
              ]}
            />
          </mesh>
          <mesh material={i % 2 === 0 ? mats.rimA : mats.rimB}>
            <torusGeometry args={[PIPE_RADIUS, 0.15, 8, 24]} />
          </mesh>
          <mesh material={mats.rimA} position={[0, 0, LEN * 0.5]}>
            <torusGeometry args={[PIPE_RADIUS, 0.07, 6, 18]} />
          </mesh>
          <mesh
            material={i % 2 === 0 ? mats.rimB : mats.rimA}
            position={[0, 0, LEN]}
          >
            <torusGeometry args={[PIPE_RADIUS, 0.12, 8, 20]} />
          </mesh>
          {Array.from({ length: 8 }, (_, s) => {
            const a = (s / 8) * Math.PI * 2;
            return (
              <mesh
                key={s}
                material={mats.strut}
                position={[
                  Math.cos(a) * PIPE_RADIUS,
                  Math.sin(a) * PIPE_RADIUS,
                  LEN * 0.5,
                ]}
              >
                <boxGeometry args={[0.1, 0.1, LEN * 0.96]} />
              </mesh>
            );
          })}
          <mesh
            material={mats.rail}
            position={[PIPE_RADIUS - 0.04, 0.15, LEN * 0.5]}
          >
            <boxGeometry args={[0.05, 0.12, LEN * 0.85]} />
          </mesh>
          <mesh
            material={mats.rail}
            position={[-PIPE_RADIUS + 0.04, 0.15, LEN * 0.5]}
          >
            <boxGeometry args={[0.05, 0.12, LEN * 0.85]} />
          </mesh>

          <mesh
            ref={(el) => {
              guideIn.current[i] = el;
            }}
            material={mats.guideIn}
            position={[0, bottomIn, LEN * 0.5]}
          >
            <boxGeometry args={[0.62, 0.09, LEN * 0.9]} />
          </mesh>
          <group
            ref={(el) => {
              chevIn.current[i] = el;
            }}
          >
            {[0.2, 0.5, 0.8].map((t, ci) => (
              <mesh
                key={ci}
                material={mats.chevronIn}
                position={[0, bottomIn + 0.08, LEN * t]}
                rotation={[-Math.PI / 2, 0, 0]}
              >
                <coneGeometry args={[0.18, 0.35, 3]} />
              </mesh>
            ))}
          </group>

          <mesh
            ref={(el) => {
              guideOut.current[i] = el;
            }}
            material={mats.guideOut}
            position={[0, bottomOut, LEN * 0.5]}
          >
            <boxGeometry args={[1.15, 0.16, LEN * 0.92]} />
          </mesh>
          <mesh
            material={mats.guideOut}
            position={[0, bottomOut - 0.14, LEN * 0.5]}
          >
            <boxGeometry args={[0.7, 0.1, LEN * 0.9]} />
          </mesh>
          <mesh material={mats.rail} position={[0.55, bottomOut, LEN * 0.5]}>
            <boxGeometry args={[0.08, 0.2, LEN * 0.88]} />
          </mesh>
          <mesh material={mats.rail} position={[-0.55, bottomOut, LEN * 0.5]}>
            <boxGeometry args={[0.08, 0.2, LEN * 0.88]} />
          </mesh>
          <group
            ref={(el) => {
              chevOut.current[i] = el;
            }}
          >
            {[0.2, 0.5, 0.8].map((t, ci) => (
              <mesh
                key={ci}
                material={mats.chevronOut}
                position={[0, bottomOut - 0.2, LEN * t]}
                rotation={[-Math.PI / 2, 0, 0]}
              >
                <coneGeometry args={[0.26, 0.45, 3]} />
              </mesh>
            ))}
          </group>
        </group>
      ))}
    </group>
  );
}

function XRBridge() {
  const { gl } = useThree();
  useEffect(() => {
    gl.xr.enabled = true;
    registerXRRenderer(gl);
    return () => registerXRRenderer(null);
  }, [gl]);
  return null;
}

export function GameCanvas() {
  return (
    <div className="game-canvas-host">
      <Canvas
        dpr={[1, 1.75]}
        gl={{
          antialias: true,
          powerPreference: "high-performance",
          alpha: false,
          preserveDrawingBuffer: true,
        }}
        camera={{ position: [0, 0, 16.5], fov: 50, near: 0.15, far: 660 }}
        frameloop="always"
        onCreated={({ gl }) => {
          gl.setClearColor(new THREE.Color("#08101f"), 1);
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.12;
          gl.outputColorSpace = THREE.SRGBColorSpace;
          gl.xr.enabled = true;
        }}
      >
        <Suspense fallback={null}>
          <XRBridge />
          <Lights />
          <EnvironmentFX />
          <EnergyCore />
          <NeonPipe />
          <TrapdoorMesh />
          <Pickups />
          <Player />
          <Effects />
          <BurstFX />
          <SpeedLines />
          <CameraRig />
          <GameLoop />
        </Suspense>
      </Canvas>
    </div>
  );
}
