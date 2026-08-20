import { useEffect, useRef } from "react";
import {
  FACE_OVAL,
  HAND_CONNECTIONS,
  LEFT_EYE,
  LIPS_OUTER,
  NOSE,
  RIGHT_EYE,
  trackingViz,
  type VizPoint,
} from "./trackingViz";

/**
 * Always-visible webcam PIP with landmark mesh + L/R strength arrows.
 * Video is mirrored (selfie); landmarks are drawn in mirrored space to match.
 */

function drawPoly(
  ctx: CanvasRenderingContext2D,
  lm: VizPoint[],
  indices: number[],
  w: number,
  h: number,
  color: string,
  lineWidth: number,
) {
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  let started = false;
  for (const i of indices) {
    const p = lm[i];
    if (!p) continue;
    const x = (1 - p.x) * w;
    const y = p.y * h;
    if (!started) {
      ctx.moveTo(x, y);
      started = true;
    } else {
      ctx.lineTo(x, y);
    }
  }
  ctx.stroke();
}

function drawDots(
  ctx: CanvasRenderingContext2D,
  lm: VizPoint[],
  w: number,
  h: number,
  color: string,
  step = 4,
  radius = 1.2,
) {
  ctx.fillStyle = color;
  for (let i = 0; i < lm.length; i += step) {
    const p = lm[i];
    if (!p) continue;
    const x = (1 - p.x) * w;
    const y = p.y * h;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHand(
  ctx: CanvasRenderingContext2D,
  lm: VizPoint[],
  w: number,
  h: number,
  active: boolean,
) {
  const col = active ? "#2ee6c5" : "rgba(46,230,197,0.45)";
  ctx.strokeStyle = col;
  ctx.lineWidth = active ? 2.2 : 1.4;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const [a, b] of HAND_CONNECTIONS) {
    const pa = lm[a];
    const pb = lm[b];
    if (!pa || !pb) continue;
    ctx.beginPath();
    ctx.moveTo((1 - pa.x) * w, pa.y * h);
    ctx.lineTo((1 - pb.x) * w, pb.y * h);
    ctx.stroke();
  }
  ctx.fillStyle = active ? "#ffd166" : "rgba(255,209,102,0.55)";
  for (const p of lm) {
    ctx.beginPath();
    ctx.arc((1 - p.x) * w, p.y * h, active ? 2.4 : 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFace(
  ctx: CanvasRenderingContext2D,
  lm: VizPoint[],
  w: number,
  h: number,
  active: boolean,
) {
  const main = active ? "rgba(46,230,197,0.95)" : "rgba(46,230,197,0.4)";
  const accent = active ? "rgba(255,107,157,0.9)" : "rgba(255,107,157,0.35)";
  const soft = active ? "rgba(126,200,255,0.55)" : "rgba(126,200,255,0.25)";

  drawPoly(ctx, lm, FACE_OVAL, w, h, main, active ? 1.6 : 1.1);
  drawPoly(ctx, lm, LEFT_EYE, w, h, accent, 1.3);
  drawPoly(ctx, lm, RIGHT_EYE, w, h, accent, 1.3);
  drawPoly(ctx, lm, LIPS_OUTER, w, h, soft, 1.2);
  ctx.fillStyle = active ? "#ffd166" : "rgba(255,209,102,0.4)";
  for (const i of NOSE) {
    const p = lm[i];
    if (!p) continue;
    ctx.beginPath();
    ctx.arc((1 - p.x) * w, p.y * h, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const i of [33, 263]) {
    const p = lm[i];
    if (!p) continue;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.5;
    const x = (1 - p.x) * w;
    const y = p.y * h;
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.stroke();
  }
  drawDots(ctx, lm, w, h, soft, 6, 0.9);

  const L = lm[33];
  const R = lm[263];
  if (L && R) {
    ctx.strokeStyle = active
      ? "rgba(255,255,255,0.85)"
      : "rgba(255,255,255,0.35)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo((1 - L.x) * w, L.y * h);
    ctx.lineTo((1 - R.x) * w, R.y * h);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawStrengthArrows(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  tilt: number,
) {
  const leftStr = Math.max(0, -tilt);
  const rightStr = Math.max(0, tilt);
  const cy = h * 0.5;

  const drawArrow = (side: "left" | "right", strength: number) => {
    const baseOp = 0.22;
    const op = baseOp + strength * 0.78;
    const scale = 0.65 + strength * 0.9;
    const x = side === "left" ? w * 0.14 : w * 0.86;
    const dir = side === "left" ? -1 : 1;
    const len = 18 * scale;
    const head = 10 * scale;

    ctx.save();
    ctx.translate(x, cy);
    ctx.globalAlpha = op;
    ctx.fillStyle = side === "left" ? "#2ee6c5" : "#ff6b9d";
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = 2.5 * scale;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ctx.beginPath();
    ctx.moveTo(-dir * len * 0.15, 0);
    ctx.lineTo(dir * len, 0);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(dir * len, 0);
    ctx.lineTo(dir * len - dir * head, -head * 0.7);
    ctx.lineTo(dir * len - dir * head, head * 0.7);
    ctx.closePath();
    ctx.fill();

    const barW = 22 * scale;
    ctx.globalAlpha = 0.25 + strength * 0.65;
    ctx.fillRect(
      -barW / 2,
      14 * scale,
      barW * Math.max(0.08, strength),
      3.5 * scale,
    );

    ctx.globalAlpha = Math.max(0.35, op);
    ctx.font = `bold ${Math.round(9 * scale)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(side === "left" ? "L" : "R", 0, -12 * scale);
    if (strength > 0.05) {
      ctx.fillText(`${Math.round(strength * 100)}%`, 0, 28 * scale);
    }
    ctx.restore();
  };

  drawArrow("left", leftStr);
  drawArrow("right", rightStr);

  ctx.save();
  ctx.globalAlpha = 0.35 + (1 - Math.min(1, Math.abs(tilt))) * 0.35;
  ctx.fillStyle = "#eef3ff";
  ctx.beginPath();
  ctx.arc(w * 0.5, cy, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function fillRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
  ctx.fill();
}

type Props = {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  active: boolean;
  faceReady: boolean;
  handReady: boolean;
  fps: number;
  cameraError: string | null;
};

export function TrackingPreview({
  videoRef,
  active,
  faceReady,
  handReady,
  fps,
  cameraError,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const tick = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const w = canvas.clientWidth || 160;
        const h = canvas.clientHeight || 120;
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.clearRect(0, 0, w, h);

          const mode = trackingViz.activeMode;
          const face = trackingViz.faceLandmarks;
          const hand = trackingViz.handLandmarks;

          if (face) drawFace(ctx, face, w, h, mode === "face");
          if (hand) drawHand(ctx, hand, w, h, mode === "hand");

          const tilt =
            mode === "face"
              ? trackingViz.faceTilt
              : mode === "hand"
                ? trackingViz.handTilt
                : trackingViz.appliedTilt;
          drawStrengthArrows(ctx, w, h, tilt);

          ctx.save();
          ctx.font = "bold 10px sans-serif";
          ctx.textAlign = "left";
          const label =
            mode === "face"
              ? "FACE · head roll"
              : mode === "hand"
                ? "HAND · wrist X"
                : faceReady || handReady
                  ? "SEARCHING…"
                  : "LOADING…";
          const badgeW = ctx.measureText(label).width + 12;
          ctx.fillStyle = "rgba(6,8,15,0.55)";
          fillRoundRect(ctx, 6, h - 22, badgeW, 16, 6);
          ctx.fillStyle =
            mode === "face"
              ? "#2ee6c5"
              : mode === "hand"
                ? "#ffd166"
                : "#8b9bb8";
          ctx.fillText(label, 12, h - 10);
          ctx.restore();
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, faceReady, handReady]);

  if (!active) return null;

  return (
    <div
      data-ui
      className="tracking-pip pointer-events-none absolute z-40"
      aria-label="Webcam tracking preview"
    >
      <div className="tracking-pip-frame liquid-glass">
        <div className="tracking-pip-media">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className="tracking-pip-video"
          />
          <canvas ref={canvasRef} className="tracking-pip-canvas" />
        </div>
        <div className="tracking-pip-footer">
          <span className="tracking-pip-title">
            {cameraError
              ? "Camera error"
              : faceReady || handReady
                ? "Tracking live"
                : "Starting camera…"}
          </span>
          <span className="tracking-pip-meta">
            {fps > 0 ? `${fps} fps` : "—"}
            {faceReady ? " · Face" : ""}
            {handReady ? " · Hand" : ""}
          </span>
        </div>
        {cameraError && (
          <div className="tracking-pip-error">{cameraError}</div>
        )}
      </div>
    </div>
  );
}
