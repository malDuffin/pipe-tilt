/** Latest MediaPipe frame for the PIP overlay (updated every detection). */

export type VizPoint = { x: number; y: number; z?: number };

export type TrackingVizFrame = {
  faceLandmarks: VizPoint[] | null;
  handLandmarks: VizPoint[] | null;
  /** Raw face lean −1..1 (after smooth) */
  faceTilt: number;
  /** Raw hand lean −1..1 (after smooth) */
  handTilt: number;
  /** Active control source driving the game */
  activeMode: "face" | "hand" | "none";
  /** Effective tilt applied to the game from tracking */
  appliedTilt: number;
  videoWidth: number;
  videoHeight: number;
  updatedAt: number;
};

export const trackingViz: TrackingVizFrame = {
  faceLandmarks: null,
  handLandmarks: null,
  faceTilt: 0,
  handTilt: 0,
  activeMode: "none",
  appliedTilt: 0,
  videoWidth: 640,
  videoHeight: 480,
  updatedAt: 0,
};

/** MediaPipe hand skeleton edges (21 landmarks). */
export const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [5, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  [9, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [13, 17],
  [0, 17],
  [17, 18],
  [18, 19],
  [19, 20],
];

/** Subset of face mesh edges for a readable low-cost wireframe. */
export const FACE_OVAL = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379,
  378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162,
  21, 54, 103, 67, 109, 10,
];
export const LEFT_EYE = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246, 33];
export const RIGHT_EYE = [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466, 263];
export const LIPS_OUTER = [
  61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 308, 324, 318, 402, 317,
  14, 87, 178, 88, 95, 61,
];
export const NOSE = [1, 2, 98, 327, 168];
