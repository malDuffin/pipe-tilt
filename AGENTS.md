# Pipe Tilt: AI agent instructions

Tool-neutral notes for any coding agent working in this repository.

## Required reading

Read [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md) before changing gameplay, controls, or presentation. That file separates what the prototype does today from stated design intent and from unconfirmed ideas.

Also read [roadmap.md](roadmap.md) and keep it aligned with the code.

## Project purpose

Pipe Tilt is a browser arcade runner from [Face For Games](https://FaceForGames.com). The player stays near the bottom of the view while tilt input rolls a transparent pipe. Coins and obstacles sit on the inner or outer wall. Trapdoors flip the runner between those surfaces.

Face For Games builds accessible browser games with novel inputs: face tracking, hand tracking, single switch, and sometimes voice. This title is an early prototype. GitHub is the source of truth for the code.

## Setup and verification

Prerequisites: Node.js 20 or later, and npm.

```bash
npm install
npm run dev          # Vite on http://localhost:8080
npm run typecheck    # tsc --noEmit
npm run lint         # eslint .
npm run build        # vite build, then scripts/migrate.mjs
npm run preview      # serve the production build on port 8080
```

There is no `npm test` script and no unit-test files. For a load check, start `npm run dev`, then:

```bash
npx playwright install chromium --with-deps   # first time only
node scripts/browser-smoke.mjs
```

That script opens the local URL, checks that the page loads, and writes a screenshot. It does not play a run.

`npm run build` also runs a database migrate step from the app scaffold. Gameplay itself does not use that database.

## Architecture map

```
src/
  routes/index.tsx              Home route; lazy-loads the game on the client
  routes/__root.tsx             HTML shell, title, fonts
  components/game/
    PipeTiltGame.tsx            Canvas plus HUD overlay
    Scene.tsx                   R3F canvas, lights, pipe, camera, XR bridge
    GameLoop.tsx                Per-frame run logic: lean, pipe roll, speed, trapdoors, jump/duck
    Pickups.tsx                 Coin and obstacle pools, spawn patterns, hit tests
    Player.tsx                  Runner mesh and pose
    Trapdoor.tsx                Hatch mesh and approach arrows
    Effects.tsx                 Dust, bursts, speed lines
    constants.ts                Tuning values and colours
    surfaceMath.ts              Inside/outside radius and world position
  components/tracking/
    useTiltInput.ts             Keyboard, pointer drag, on-screen pads, gyro, jump/duck swipes
    useMediaPipeTracking.ts     Face landmarker, then hand landmarker as fallback
    useWebXR.ts                 Headset session; roll or gamepad axis as tilt
    TrackingPreview.tsx         Mirrored camera picture-in-picture
    GyroPreview.tsx             Phone overlay that stays world-upright
    trackingViz.ts              Latest landmark frame for the overlay
    xrBridge.ts                 Shares the Three.js renderer with WebXR
  components/ui/GameOverlay.tsx Menu, HUD, pause, game over, input toggles
  store/gameStore.ts            Zustand game state, scoring, lives, high score
  lib/audio.ts                  Procedural Web Audio effects
  lib/physics/box3dWorld.ts     box3d.js world stepped beside the runner
  styles.css                    Tailwind and HUD styles
```

Scaffold files that the runner does not use for play: `src/lib/auth/`, `src/lib/db.ts`, `src/lib/multiplayer/`, `migrations/`, and the related Vite auth/PGlite plugins. Leave them unless a confirmed feature needs them. Do not treat unused scaffold as live product behaviour.

`src/routeTree.gen.ts` is generated. Do not edit it by hand.

## How a frame works

1. Input hooks write a tilt in `-1..1` into the Zustand store, plus one-shot jump/duck flags.
2. `GameLoop` turns tilt into `playerAngle`, rolls `pipeAngle`, advances distance and speed, and runs trapdoor state.
3. `Pickups` scrolls pooled coins and obstacles, then tests angle and depth against the runner.
4. Scene, player, camera, hatch, and effects read the store and draw.

Collision for scoring and damage is the custom angle/depth test in `Pickups.tsx`. The box3d world is initialised, stepped, and given coin/obstacle bodies, but pickup and hit results do not read those bodies. `getCoinPosition` is unused.

Some tuning lives in `constants.ts`. Pipe mesh length and segment count in `Scene.tsx` are local (`COUNT = 42`, `LEN = 6.5`) and do not all match `PIPE_SEGMENTS` / `SEGMENT_LEN`.

## Key conventions

- Shared run state belongs in `src/store/gameStore.ts`. Transient input flags (`vaultInput`, `padTilt`, `gyroControl`, `gyroSample`, `trackingViz`) live as module objects because they update every frame.
- Read store state inside `useFrame` with `useGameStore.getState()` when a React subscription would re-render too often.
- Keep instanced meshes and pooled slots. Do not spawn a new Three.js object per coin or obstacle each frame.
- Unlock audio on a user gesture (`unlockAudio`) before playing effects.
- Match existing HUD classes such as `liquid-glass` and `liquid-glass-btn`.
- Prefer British English in user-facing copy and in these docs.

## Input priority

From `useTiltInput.ts` and `useMediaPipeTracking.ts`:

- If WebXR, face, or hand tracking is marked active, tracking owns tilt unless the player presses A/D, arrows, or an on-screen lean pad.
- Otherwise priority is keyboard, then on-screen pads, then horizontal drag, then gyro.
- Face tracking wins over hand tracking when a face is detected. Hand tracking uses wrist X, not a swipe.
- Jump and duck come from keys, vertical swipe, or HUD pads. Face, hand, gyro, and WebXR currently steer only.

## Accessibility and privacy

- Camera frames are processed in the browser with MediaPipe. Do not upload, record, or transmit video or landmarks.
- This game does not use the microphone. If mic input is added later, keep audio on the device as well.
- MediaPipe WASM and model files are fetched from public CDNs at runtime. That is a model download, not a video upload. Keep a playable path if those downloads fail.
- Keep keyboard and touch working when camera, gyro, or WebXR is unavailable.
- `prefers-reduced-motion` currently disables camera shake. Preserve a playable reduced-motion path when adding motion effects.
- Do not remove fallback inputs to make a tracking-only build.

## Hosting

The playable game is a client-side Vite / TanStack Start app. It can be hosted as a web app without Lovable. Lovable hosting and Lovable Cloud storage are a possible later step and are not set up now. Keep the app easy to host elsewhere. Do not add a required hosted backend for core play.

High score is stored in `localStorage` under `pipe-tilt-highscore-v1`.

## Documentation rule

When you change mechanics, controls, architecture, or player-facing behaviour:

1. Update `docs/GAME_DESIGN.md`, including the "implements today" section.
2. Update `roadmap.md` if an item moves between done, next, and later.
3. Update this file if the architecture map or commands change.
4. Keep README controls and run steps accurate.

Do not copy private briefs, chat logs, local machine paths, or research dumps into the repo. Paraphrase confirmed design intent in plain language. Mark unconfirmed suggestions as such.
