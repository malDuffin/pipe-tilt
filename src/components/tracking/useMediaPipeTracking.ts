import { useEffect, useRef } from "react";
import { useGameStore } from "@/store/gameStore";
import { trackingViz, type VizPoint } from "./trackingViz";

/**
 * MediaPipe Face Landmarker + Hand Landmarker for head tilt and hand swipe.
 * Writes landmark frames into trackingViz for the always-on PIP overlay.
 */

const WASM_CDN =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm";
const FACE_MODEL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const HAND_MODEL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

type FaceLandmarker = {
  detectForVideo: (
    video: HTMLVideoElement,
    ts: number,
  ) => {
    facialTransformationMatrixes?: Array<{ data: Float32Array | number[] }>;
    faceLandmarks?: Array<Array<{ x: number; y: number; z: number }>>;
  };
  close?: () => void;
};

type HandLandmarker = {
  detectForVideo: (
    video: HTMLVideoElement,
    ts: number,
  ) => {
    landmarks?: Array<Array<{ x: number; y: number; z: number }>>;
  };
  close?: () => void;
};

function rollFromMatrix(m: ArrayLike<number>): number {
  const r10 = m[1] as number;
  const r11 = m[5] as number;
  return Math.atan2(r10, r11);
}

function rollFromLandmarks(lm: Array<{ x: number; y: number; z: number }>): number {
  const L = lm[33];
  const R = lm[263];
  if (!L || !R) return 0;
  return Math.atan2(R.y - L.y, R.x - L.x);
}

function clonePts(
  lm: Array<{ x: number; y: number; z: number }> | undefined,
): VizPoint[] | null {
  if (!lm || lm.length === 0) return null;
  return lm.map((p) => ({ x: p.x, y: p.y, z: p.z }));
}

async function waitForVideo(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  ms = 3000,
): Promise<HTMLVideoElement | null> {
  const start = performance.now();
  while (performance.now() - start < ms) {
    if (videoRef.current) return videoRef.current;
    await new Promise((r) => setTimeout(r, 50));
  }
  return videoRef.current;
}

export function useMediaPipeTracking(
  enabled: boolean,
  videoRef: React.RefObject<HTMLVideoElement | null>,
) {
  const streamRef = useRef<MediaStream | null>(null);
  const faceRef = useRef<FaceLandmarker | null>(null);
  const handRef = useRef<HandLandmarker | null>(null);
  const rafRef = useRef(0);
  const lastVideoTime = useRef(-1);
  const handSmoothed = useRef(0);
  const faceSmoothed = useRef(0);
  const lastFpsT = useRef(0);
  const frames = useRef(0);

  useEffect(() => {
    if (!enabled) {
      trackingViz.faceLandmarks = null;
      trackingViz.handLandmarks = null;
      trackingViz.activeMode = "none";
      trackingViz.appliedTilt = 0;
      return;
    }
    let cancelled = false;

    async function setup() {
      const setTracking = useGameStore.getState().setTracking;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: "user",
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = await waitForVideo(videoRef);
        if (video) {
          video.srcObject = stream;
          video.playsInline = true;
          video.muted = true;
          await video.play().catch(() => undefined);
        }

        const vision = await import("@mediapipe/tasks-vision");
        const { FilesetResolver, FaceLandmarker, HandLandmarker } = vision;
        const fileset = await FilesetResolver.forVisionTasks(WASM_CDN);

        if (cancelled) return;

        faceRef.current = (await FaceLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: FACE_MODEL,
            delegate: "GPU",
          },
          runningMode: "VIDEO",
          numFaces: 1,
          outputFacialTransformationMatrixes: true,
          outputFaceBlendshapes: false,
        })) as unknown as FaceLandmarker;
        setTracking({ faceReady: true });

        handRef.current = (await HandLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: HAND_MODEL,
            delegate: "GPU",
          },
          runningMode: "VIDEO",
          numHands: 1,
        })) as unknown as HandLandmarker;
        setTracking({ handReady: true });
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Camera / MediaPipe failed";
        useGameStore.getState().setTracking({
          cameraError: msg,
          faceReady: false,
          handReady: false,
        });
        try {
          const vision = await import("@mediapipe/tasks-vision");
          const { FilesetResolver, FaceLandmarker } = vision;
          const fileset = await FilesetResolver.forVisionTasks(WASM_CDN);
          faceRef.current = (await FaceLandmarker.createFromOptions(fileset, {
            baseOptions: {
              modelAssetPath: FACE_MODEL,
              delegate: "CPU",
            },
            runningMode: "VIDEO",
            numFaces: 1,
            outputFacialTransformationMatrixes: true,
          })) as unknown as FaceLandmarker;
          useGameStore.getState().setTracking({
            faceReady: true,
            cameraError: null,
          });
        } catch {
          /* keyboard/touch still work */
        }
      }

      const loop = () => {
        if (cancelled) return;
        const video = videoRef.current;
        const store = useGameStore.getState();
        if (store.tracking.xrActive) {
          trackingViz.activeMode = "none";
          rafRef.current = requestAnimationFrame(loop);
          return;
        }

        // Re-bind stream if video remounted
        if (
          video &&
          streamRef.current &&
          video.srcObject !== streamRef.current
        ) {
          video.srcObject = streamRef.current;
          void video.play().catch(() => undefined);
        }

        if (video && video.readyState >= 2) {
          const ts = performance.now();
          if (video.currentTime !== lastVideoTime.current) {
            lastVideoTime.current = video.currentTime;
            frames.current++;
            if (ts - lastFpsT.current > 1000) {
              store.setTracking({ fps: frames.current });
              frames.current = 0;
              lastFpsT.current = ts;
            }

            trackingViz.videoWidth = video.videoWidth || 640;
            trackingViz.videoHeight = video.videoHeight || 480;

            let faceTilt: number | null = null;
            let handTilt: number | null = null;
            let faceLm: VizPoint[] | null = null;
            let handLm: VizPoint[] | null = null;

            try {
              if (faceRef.current) {
                const res = faceRef.current.detectForVideo(video, ts);
                faceLm = clonePts(res.faceLandmarks?.[0]);
                const mats = res.facialTransformationMatrixes;
                if (mats && mats[0]) {
                  const roll = rollFromMatrix(mats[0].data);
                  faceTilt = Math.max(-1, Math.min(1, roll / 0.55));
                } else if (res.faceLandmarks?.[0]) {
                  const roll = rollFromLandmarks(res.faceLandmarks[0]);
                  faceTilt = Math.max(-1, Math.min(1, roll / 0.45));
                }
              }
            } catch {
              /* frame drop ok */
            }

            try {
              if (handRef.current) {
                const res = handRef.current.detectForVideo(video, ts);
                handLm = clonePts(res.landmarks?.[0]);
                const lm = res.landmarks?.[0];
                if (lm) {
                  const wrist = lm[0];
                  const mirroredX = 1 - wrist.x;
                  handTilt = Math.max(-1, Math.min(1, (mirroredX - 0.5) * 2.4));
                }
              }
            } catch {
              /* frame drop ok */
            }

            trackingViz.faceLandmarks = faceLm;
            trackingViz.handLandmarks = handLm;

            if (faceTilt !== null) {
              faceSmoothed.current =
                faceSmoothed.current * 0.65 + faceTilt * 0.35;
              trackingViz.faceTilt = faceSmoothed.current;
              trackingViz.handTilt = handTilt ?? 0;
              trackingViz.activeMode = "face";
              trackingViz.appliedTilt = faceSmoothed.current;
              trackingViz.updatedAt = ts;
              store.setTracking({
                faceActive: true,
                handActive: false,
              });
              store.setTilt(faceSmoothed.current, "face");
            } else if (handTilt !== null) {
              handSmoothed.current =
                handSmoothed.current * 0.55 + handTilt * 0.45;
              trackingViz.faceTilt = 0;
              trackingViz.handTilt = handSmoothed.current;
              trackingViz.activeMode = "hand";
              trackingViz.appliedTilt = handSmoothed.current;
              trackingViz.updatedAt = ts;
              store.setTracking({
                faceActive: false,
                handActive: true,
              });
              store.setTilt(handSmoothed.current, "hand");
            } else {
              trackingViz.faceTilt = 0;
              trackingViz.handTilt = 0;
              trackingViz.activeMode = "none";
              trackingViz.appliedTilt = 0;
              trackingViz.updatedAt = ts;
              store.setTracking({ faceActive: false, handActive: false });
            }
          }
        }
        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
    }

    void setup();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      trackingViz.faceLandmarks = null;
      trackingViz.handLandmarks = null;
      trackingViz.activeMode = "none";
      try {
        faceRef.current?.close?.();
        handRef.current?.close?.();
      } catch {
        /* ignore */
      }
      faceRef.current = null;
      handRef.current = null;
    };
  }, [enabled, videoRef]);
}
