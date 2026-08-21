import { useEffect, useRef } from "react";
import { useGameStore, vaultInput, type InputMode } from "@/store/gameStore";

/** On-screen pad / external manual tilt (−1..1). Written by UI buttons. */
export const padTilt = { left: false, right: false, value: 0 };

/** Set true from the HUD so gyro stays selected even before the first event. */
export const gyroControl = { enabled: false };

/** Live device orientation for the gyro HUD (degrees + normalized tilt). */
export const gyroSample = {
  tilt: 0,
  gamma: 0,
  beta: 0,
  alpha: 0,
  landscape: false,
  live: false,
  permitted: false,
};

const SWIPE_AXIS = 18;
const SWIPE_VAULT = 24;

/**
 * Unified tilt: keyboard, touch drag, gyro, on-screen pad,
 * plus MediaPipe / WebXR (higher priority when active).
 * Vertical swipe fires as soon as it crosses the jump/duck threshold.
 */
export function useTiltInput(enabled: boolean) {
  const keys = useRef({ left: false, right: false });
  const touch = useRef({
    active: false,
    startX: 0,
    startY: 0,
    value: 0,
    axis: "none" as "none" | "h" | "v",
    vaultFired: false,
  });
  const gyro = useRef({ active: false, value: 0, permitted: false });

  useEffect(() => {
    if (!enabled) return;

    const fireVault = (dy: number) => {
      if (touch.current.vaultFired) return;
      if (dy < -SWIPE_VAULT) {
        vaultInput.jump = true;
        touch.current.vaultFired = true;
      } else if (dy > SWIPE_VAULT) {
        vaultInput.slide = true;
        touch.current.vaultFired = true;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === "KeyA" || e.code === "ArrowLeft") keys.current.left = true;
      if (e.code === "KeyD" || e.code === "ArrowRight") keys.current.right = true;
      if (e.code === "KeyW" || e.code === "ArrowUp" || e.code === "Space") {
        e.preventDefault();
        vaultInput.jump = true;
      }
      if (e.code === "KeyS" || e.code === "ArrowDown") {
        e.preventDefault();
        vaultInput.slide = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "KeyA" || e.code === "ArrowLeft") keys.current.left = false;
      if (e.code === "KeyD" || e.code === "ArrowRight") keys.current.right = false;
    };

    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && typeof t.closest === "function") {
        if (t.closest("button") || t.closest("[data-ui]")) return;
      }
      touch.current.active = true;
      touch.current.startX = e.clientX;
      touch.current.startY = e.clientY;
      touch.current.value = 0;
      touch.current.axis = "none";
      touch.current.vaultFired = false;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!touch.current.active) return;
      const dx = e.clientX - touch.current.startX;
      const dy = e.clientY - touch.current.startY;
      if (touch.current.axis === "none") {
        const dist = Math.hypot(dx, dy);
        if (dist > SWIPE_AXIS) {
          touch.current.axis =
            Math.abs(dy) > Math.abs(dx) * 1.08 ? "v" : "h";
        }
      }
      if (touch.current.axis === "h") {
        const scale = window.innerWidth < 600 ? 100 : 140;
        touch.current.value = Math.max(-1, Math.min(1, dx / scale));
      } else if (touch.current.axis === "v") {
        fireVault(dy);
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      if (!touch.current.active) return;
      const dx = e.clientX - touch.current.startX;
      const dy = e.clientY - touch.current.startY;
      const vertical =
        touch.current.axis === "v" ||
        (Math.abs(dy) > 32 && Math.abs(dy) > Math.abs(dx) * 1.02);
      if (vertical) fireVault(dy);
      touch.current.active = false;
      touch.current.value = 0;
      touch.current.axis = "none";
      touch.current.vaultFired = false;
    };

    const onOrient = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null) return;
      gyro.current.permitted = true;
      const landscape = Math.abs(window.orientation ?? 0) === 90;
      const raw = landscape ? (e.beta ?? 0) / 35 : (e.gamma ?? 0) / 35;
      const tilt = Math.max(-1, Math.min(1, Math.abs(raw) < 0.05 ? 0 : raw));
      gyro.current.active = true;
      gyro.current.value = tilt;

      gyroSample.tilt = tilt;
      gyroSample.gamma = e.gamma ?? 0;
      gyroSample.beta = e.beta ?? 0;
      gyroSample.alpha = e.alpha ?? 0;
      gyroSample.landscape = landscape;
      gyroSample.live = true;
      gyroSample.permitted = true;
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    window.addEventListener("deviceorientation", onOrient);

    let raf = 0;
    const tick = () => {
      const store = useGameStore.getState();
      const tr = store.tracking;

      let pad = 0;
      if (padTilt.left) pad -= 1;
      if (padTilt.right) pad += 1;
      if (pad !== 0) padTilt.value = pad;
      else if (!padTilt.left && !padTilt.right) padTilt.value = 0;

      if (tr.xrActive || tr.faceActive || tr.handActive) {
        let override = 0;
        if (keys.current.left) override -= 1;
        if (keys.current.right) override += 1;
        if (override === 0 && padTilt.value !== 0) override = padTilt.value;
        if (override !== 0) {
          store.setTilt(override, padTilt.value !== 0 ? "touch" : "keyboard");
        }
      } else {
        let tilt = 0;
        let mode: InputMode = gyroControl.enabled ? "gyro" : "keyboard";
        if (keys.current.left) tilt -= 1;
        if (keys.current.right) tilt += 1;
        if (tilt !== 0) {
          mode = "keyboard";
        } else if (padTilt.value !== 0) {
          tilt = padTilt.value;
          mode = "touch";
        } else if (touch.current.active && touch.current.axis !== "v") {
          tilt = touch.current.value;
          mode = "touch";
        } else if (gyro.current.active || gyroControl.enabled) {
          tilt = gyro.current.active ? gyro.current.value : 0;
          mode = "gyro";
        }
        store.setTilt(tilt, mode);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      window.removeEventListener("deviceorientation", onOrient);
    };
  }, [enabled]);
}

/** iOS 13+ requires permission for DeviceOrientation. */
export async function requestGyroPermission(): Promise<boolean> {
  try {
    const DOE = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<"granted" | "denied">;
    };
    if (typeof DOE.requestPermission === "function") {
      const res = await DOE.requestPermission();
      gyroSample.permitted = res === "granted";
      gyroControl.enabled = res === "granted";
      return res === "granted";
    }
    gyroSample.permitted = true;
    gyroControl.enabled = true;
    return true;
  } catch {
    return false;
  }
}
