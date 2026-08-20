/** Lightweight procedural audio — unlocks on first user gesture. */

let ctx: AudioContext | null = null;
let unlocked = false;

function getCtx() {
  if (!ctx) {
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    ctx = new AC();
  }
  return ctx;
}

export async function unlockAudio() {
  const c = getCtx();
  if (c.state === "suspended") await c.resume();
  unlocked = true;
}

function tone(
  freq: number,
  dur: number,
  type: OscillatorType = "sine",
  gain = 0.08,
  when = 0,
  slideTo?: number,
) {
  if (!unlocked) return;
  const c = getCtx();
  const t0 = c.currentTime + when;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo != null) {
    o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  }
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g);
  g.connect(c.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

function noiseBurst(dur: number, gain = 0.04, when = 0) {
  if (!unlocked) return;
  const c = getCtx();
  const t0 = c.currentTime + when;
  const n = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
  const data = n.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = n;
  const g = c.createGain();
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = 1200;
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f);
  f.connect(g);
  g.connect(c.destination);
  src.start(t0);
  src.stop(t0 + dur);
}

export function sfxCoin() {
  const pitch = 880 + Math.random() * 120;
  tone(pitch, 0.07, "triangle", 0.055);
  tone(pitch * 1.5, 0.1, "sine", 0.04, 0.04);
}

export function sfxHit() {
  noiseBurst(0.12, 0.06);
  tone(140, 0.16, "sawtooth", 0.06);
  tone(70, 0.22, "square", 0.035, 0.03);
}

export function sfxFlip() {
  tone(220, 0.1, "sine", 0.05, 0, 440);
  tone(440, 0.12, "triangle", 0.05, 0.06, 880);
  tone(660, 0.18, "sine", 0.045, 0.12, 990);
  noiseBurst(0.15, 0.03, 0.05);
}

export function sfxStart() {
  tone(330, 0.09, "triangle", 0.05);
  tone(440, 0.1, "triangle", 0.05, 0.07);
  tone(660, 0.16, "sine", 0.06, 0.14);
}

export function sfxGameOver() {
  tone(300, 0.18, "sawtooth", 0.05, 0, 200);
  tone(200, 0.22, "sawtooth", 0.045, 0.1, 120);
  tone(120, 0.35, "triangle", 0.055, 0.24);
}

export function sfxWhoosh() {
  noiseBurst(0.18, 0.035);
  tone(180, 0.15, "sine", 0.03, 0, 90);
}
