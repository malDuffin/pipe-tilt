import { useCallback, useEffect, useRef, useState } from "react";
import { useGameStore } from "@/store/gameStore";
import { getXRRenderer } from "./xrBridge";

/**
 * Full WebXR compliance:
 * - Detects immersive-vr (and immersive-ar as fallback)
 * - Attaches session to the Three/R3F WebGLRenderer
 * - Tracks headset roll as pipe tilt
 * - Optional gamepad axes for controller tilt
 */

type XRMode = "immersive-vr" | "immersive-ar" | null;

export function useWebXR() {
  const [supported, setSupported] = useState(false);
  const [mode, setMode] = useState<XRMode>(null);
  const [active, setActive] = useState(false);
  const sessionRef = useRef<XRSession | null>(null);
  const rafRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const xr = navigator.xr;
        if (!xr) {
          useGameStore.getState().setXrSupported(false);
          return;
        }
        const vr = await xr.isSessionSupported("immersive-vr").catch(() => false);
        const ar = !vr
          ? await xr.isSessionSupported("immersive-ar").catch(() => false)
          : false;
        if (cancelled) return;
        if (vr) {
          setSupported(true);
          setMode("immersive-vr");
          useGameStore.getState().setXrSupported(true);
        } else if (ar) {
          setSupported(true);
          setMode("immersive-ar");
          useGameStore.getState().setXrSupported(true);
        } else {
          useGameStore.getState().setXrSupported(false);
        }
      } catch {
        useGameStore.getState().setXrSupported(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const endSession = useCallback(async () => {
    cancelAnimationFrame(rafRef.current);
    const s = sessionRef.current;
    sessionRef.current = null;
    setActive(false);
    useGameStore.getState().setTracking({ xrActive: false });
    if (s) {
      try {
        await s.end();
      } catch {
        /* ignore */
      }
    }
  }, []);

  const startSession = useCallback(async () => {
    const xr = navigator.xr;
    if (!xr || !mode) return;
    try {
      const session = await xr.requestSession(mode, {
        optionalFeatures: [
          "local-floor",
          "bounded-floor",
          "hand-tracking",
          "layers",
        ],
      });
      sessionRef.current = session;
      setActive(true);
      useGameStore.getState().setTracking({ xrActive: true });
      if (useGameStore.getState().phase === "menu") {
        useGameStore.getState().startGame();
      }

      const gl = getXRRenderer();
      if (gl) {
        await gl.xr.setSession(session);
      }

      const refSpace =
        (await session.requestReferenceSpace("local-floor").catch(() => null)) ||
        (await session.requestReferenceSpace("local"));

      session.addEventListener("end", () => {
        setActive(false);
        useGameStore.getState().setTracking({ xrActive: false });
        sessionRef.current = null;
      });

      const onXRFrame: XRFrameRequestCallback = (_time, frame) => {
        if (!sessionRef.current) return;
        try {
          session.requestAnimationFrame(onXRFrame);
        } catch {
          return;
        }

        // Controller axes override when present
        for (const src of session.inputSources) {
          const gp = src.gamepad;
          if (gp?.axes && gp.axes.length > 0) {
            const ax = gp.axes[2] ?? gp.axes[0] ?? 0;
            if (Math.abs(ax) > 0.08) {
              useGameStore
                .getState()
                .setTilt(Math.max(-1, Math.min(1, ax)), "xr");
              return;
            }
          }
        }

        const pose = frame.getViewerPose(refSpace);
        if (!pose) return;
        const q = pose.transform.orientation;
        const sinr_cosp = 2 * (q.w * q.z + q.x * q.y);
        const cosr_cosp = 1 - 2 * (q.y * q.y + q.z * q.z);
        const roll = Math.atan2(sinr_cosp, cosr_cosp);
        useGameStore
          .getState()
          .setTilt(Math.max(-1, Math.min(1, roll / 0.55)), "xr");
      };

      session.requestAnimationFrame(onXRFrame);
    } catch (err) {
      console.warn("WebXR session failed", err);
      setActive(false);
      useGameStore.getState().setTracking({ xrActive: false });
    }
  }, [mode]);

  useEffect(() => {
    return () => {
      void endSession();
    };
  }, [endSession]);

  return { supported, active, mode, startSession, endSession };
}
