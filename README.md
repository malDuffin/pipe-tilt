# Pipe Tilt

Neon arcade runner: lean around a giant glass pipe, collect coins, hit trapdoors to flip inside ↔ outside, dodge Tunnel Rush–style gates.

**Controls**

- **Desktop:** A / D or arrow keys
- **Mobile:** on-screen pads, drag, or gyro (phone overlay stays world-upright as you tilt)
- **Camera:** face / hand tracking (MediaPipe)
- **Headset:** WebXR roll

## Run locally

```bash
npm install
npm run dev
```

Open the URL Vite prints (default `http://localhost:8080`).

```bash
npm run typecheck
npm run build
```

## Stack

React 19 · TypeScript · Vite · TanStack Start · React Three Fiber · Tailwind v4 · Zustand · MediaPipe · WebXR · box3d.js
