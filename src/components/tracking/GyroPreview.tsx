import { useEffect, useRef } from "react";
import { useGameStore } from "@/store/gameStore";
import { gyroSample } from "./useTiltInput";

/**
 * Gyro HUD: a phone silhouette that stays world-upright (counter-rotated
 * against device roll) so you can see how far the real phone is tilting.
 * L/R arrows scale with lean strength, matching the webcam overlay language.
 *
 * When DeviceOrientation is unavailable (desktop preview), A/D / pads drive
 * a simulated roll so the overlay still demonstrates the effect.
 */
export function GyroPreview({ active }: { active: boolean }) {
  const phoneRef = useRef<HTMLDivElement>(null);
  const horizonRef = useRef<HTMLDivElement>(null);
  const leftRef = useRef<HTMLDivElement>(null);
  const rightRef = useRef<HTMLDivElement>(null);
  const metaRef = useRef<HTMLSpanElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const tick = () => {
      const g = gyroSample;
      const storeTilt = useGameStore.getState().tilt;
      const live = g.live;
      const rollDeg = live
        ? g.landscape
          ? g.beta
          : g.gamma
        : storeTilt * 35;
      const tilt = live ? g.tilt : storeTilt;
      const clamped = Math.max(-50, Math.min(50, rollDeg));
      // Inverse of device roll → graphic stays gravity-upright
      const counter = -clamped;
      if (phoneRef.current) {
        phoneRef.current.style.transform = `rotate(${counter}deg)`;
      }
      if (horizonRef.current) {
        horizonRef.current.style.transform = `rotate(${counter}deg)`;
      }

      const left = Math.max(0, -tilt);
      const right = Math.max(0, tilt);
      if (leftRef.current) {
        leftRef.current.style.opacity = String(0.22 + left * 0.78);
        leftRef.current.style.transform = `scale(${0.7 + left * 0.9})`;
      }
      if (rightRef.current) {
        rightRef.current.style.opacity = String(0.22 + right * 0.78);
        rightRef.current.style.transform = `scale(${0.7 + right * 0.9})`;
      }
      if (fillRef.current) {
        const pct = (tilt * 0.5 + 0.5) * 100;
        fillRef.current.style.left = `${Math.min(50, pct)}%`;
        fillRef.current.style.width = `${Math.abs(tilt) * 50}%`;
        fillRef.current.style.background =
          tilt < 0 ? "var(--color-primary)" : "var(--color-accent)";
      }
      if (metaRef.current) {
        const deg = Math.round(rollDeg);
        const side =
          Math.abs(tilt) < 0.08 ? "level" : tilt < 0 ? "left" : "right";
        metaRef.current.textContent = live
          ? `${deg > 0 ? "+" : ""}${deg}° · ${side}`
          : Math.abs(tilt) > 0.04
            ? `preview · ${side}`
            : "waiting…";
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active]);

  if (!active) return null;

  return (
    <div
      data-ui
      className="tracking-pip gyro-pip pointer-events-none absolute z-40"
      aria-label="Gyro tilt preview"
    >
      <div className="tracking-pip-frame liquid-glass">
        <div className="gyro-stage">
          {/* Gravity-locked horizon (stays world-horizontal) */}
          <div ref={horizonRef} className="gyro-horizon" />

          {/* Phone stays upright in world space while the device rolls */}
          <div ref={phoneRef} className="gyro-phone">
            <svg
              viewBox="0 0 72 128"
              className="gyro-phone-svg"
              aria-hidden
            >
              <rect
                x="6"
                y="4"
                width="60"
                height="120"
                rx="10"
                fill="#0c1424"
                stroke="rgba(232,242,255,0.85)"
                strokeWidth="3"
              />
              <rect
                x="12"
                y="16"
                width="48"
                height="88"
                rx="4"
                fill="#152848"
              />
              <rect x="28" y="8" width="16" height="4" rx="2" fill="#2ee6c5" />
              <circle
                cx="36"
                cy="114"
                r="5"
                fill="#243050"
                stroke="#2ee6c5"
                strokeWidth="1.4"
              />
              <text
                x="36"
                y="58"
                textAnchor="middle"
                fill="#2ee6c5"
                fontSize="9"
                fontWeight="700"
                letterSpacing="0.08em"
              >
                UP
              </text>
              <path d="M36 28 L32 36 H40 Z" fill="#2ee6c5" />
            </svg>
          </div>

          <div ref={leftRef} className="gyro-arrow gyro-arrow-left">
            ◀
          </div>
          <div ref={rightRef} className="gyro-arrow gyro-arrow-right">
            ▶
          </div>
        </div>
        <div className="gyro-meter">
          <div className="gyro-meter-mid" />
          <div ref={fillRef} className="gyro-meter-fill" />
        </div>
        <div className="tracking-pip-footer">
          <span className="tracking-pip-title">Gyro · upright</span>
          <span ref={metaRef} className="tracking-pip-meta">
            waiting…
          </span>
        </div>
      </div>
    </div>
  );
}
