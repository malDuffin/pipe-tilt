# Pipe Tilt roadmap

This file records what the repository already contains, then what is still open. There was no earlier roadmap in the repo.

## Done

Present in the current code (two commits on `main`):

- Endless neon pipe runner with automatic forward motion
- Lean input that rolls the pipe while the runner stays near the bottom of the view
- Inside and outside surfaces, with trapdoor hatches that flip between them
- Optional lean-and-hold that spawns a hatch in front of the runner
- Coins, combo scoring, near-miss bonus, and a local high score
- Power-up gems: magnet, shield, overdrive; combo milestones also grant those powers
- Obstacles: spike, block, gate, spinner, slider, hurdle, limbo
- Jump and duck, including reverse input to stand back up
- Keyboard, touch pads, pointer drag, and phone gyro
- Face tracking and hand tracking via MediaPipe, with a camera overlay
- Standalone gyro overlay
- WebXR headset roll, with optional gamepad axis
- Procedural sound and a speed-linked engine tone
- Pause, three lives, and a game-over screen
- Reduced-motion camera shake off

## Next

Nothing in this list has been confirmed by Mal as the next Pipe Tilt task.

Stated for Face For Games titles in general, not as a Pipe Tilt-specific plan:

- Develop the prototypes further over time
- Replace AI-generated thumbnails with real screenshots
- Add multiplayer (co-op or head-to-head) where it fits

### Proposed ideas (not confirmed by Mal)

- Publish a live build (GitHub Pages is not enabled on the public repo)
- Align site copy with the trapdoor flip the prototype actually uses
- Add jump and duck to face, hand, gyro, or headset play, or document that those inputs steer only
- Decide whether lean-harder flip should replace trapdoors, sit beside them, or stay as the current hatch spawn
- Single-switch steering, if this title should follow the studio's one-tap pattern
- A short first-run control hint for each input mode

## Later

Nothing in this list has been confirmed by Mal as a later Pipe Tilt task.

### Proposed ideas (not confirmed by Mal)

- Multiplayer for this title, if it fits after the core loop is settled
- Online leaderboards or cloud high scores
- Named stages or a finish line, if endless running is not the long-term shape
- Extra visual themes or runner skins
- Use the unused auth, database, or peer-to-peer scaffold, or remove it
- Lovable hosting or Lovable Cloud storage
