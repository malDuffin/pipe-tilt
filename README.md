# Pipe Tilt

Neon arcade runner: lean around a giant glass pipe, collect coins, hit trapdoors to flip inside ↔ outside, dodge Tunnel Rush–style gates.

Part of [Face For Games](https://FaceForGames.com): accessible browser games with novel inputs. Tracking runs locally in the browser. Video never leaves the device.

First prototype video (21 August 2026): [watch on X](https://x.com/FaceForGames/status/2090897729308295171)

**Controls**

- **Desktop:** A / D or arrow keys to lean. W / ↑ / Space to jump. S / ↓ to duck.
- **Mobile:** on-screen pads, drag, or gyro (phone overlay stays world-upright as you tilt). Swipe up to jump, swipe down to duck.
- **Camera:** face / hand tracking (MediaPipe)
- **Headset:** WebXR roll

Keyboard and touch stay available if the camera, gyro, or headset is unused.

## Run locally

```bash
npm install
npm run dev
```

Open the URL Vite prints (default `http://localhost:8080`).

```bash
npm run typecheck
npm run lint
npm run build
npm run preview
```

There is no unit-test suite. `scripts/browser-smoke.mjs` is a headless load-and-screenshot helper: start the dev server, then run `node scripts/browser-smoke.mjs`.

## Documentation

- [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md): concept, mechanics, what the prototype implements, and open questions
- [AGENTS.md](AGENTS.md): instructions for AI coding agents
- [roadmap.md](roadmap.md): done, next, and later

## Stack

React 19 · TypeScript · Vite · TanStack Start · React Three Fiber · Tailwind v4 · Zustand · MediaPipe · WebXR · box3d.js
