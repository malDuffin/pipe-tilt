# Pipe Tilt game design

This document describes the prototype in this repository, the design intent that has been stated in public copy or in the original brief, and the gaps that still need a decision.

Promo videos on Face For Games are AI-generated concept art, not recordings of this build.

## Concept

Pipe Tilt is a neon arcade runner. The player stays near the bottom of the screen. Tilt input rolls a giant transparent pipe around that fixed runner. Coins and hazards sit on the pipe wall. A hatch can flip the runner between the inside of the tube and the outer hull.

Public site copy describes it as: tilt your head left and right to spin a giant transparent pipe around a player who stays fixed at the bottom of the screen; collect coins as they roll past inside the tube; lean harder to flip the pipe inside-out and dodge obstacles on the outer wall. The same copy calls it a gentle neck workout disguised as an arcade runner.

The original brief asked for head tilts that rotate a pipe, inside or out, with the player kept at the bottom of the screen, and with obstacles and collectable items inside or outside the pipe. A later note said a phone gyroscope was used as a test, and that head tilt can also be used.

The idea behind the prototype is a hands-optional runner whose main skill is reading the rolled wall and choosing a line, with a second skill of changing which side of the glass you are on.

## Who it is for

Face For Games makes accessible browser games with novel inputs. Pipe Tilt is listed there as an in-development head-tilt game.

The current build is aimed at:

- Players who can use a webcam, a phone, a keyboard, or a touch screen
- Short browser sessions with no install and no account
- People who want a light physical input (head lean, phone tilt, or hand position) rather than a traditional controller

The site says keyboard and mouse are optional across the studio catalogue. This prototype still keeps keyboard and touch as full fallbacks.

Nothing has been stated about age range, session length targets, or competitive ranking.

## Core loop

1. Start a run from the menu. The runner begins inside the pipe.
2. Steer by leaning. The pipe rolls so the runner stays visually near the bottom.
3. Collect coins on the current surface. Combo raises coin score.
4. Avoid hazards on the current surface. Hurdles need a jump. Limbo bars need a duck.
5. Meet a trapdoor and line up with the hatch to flip inside or outside.
6. Survive with three lives. A hit costs a life. Zero lives ends the run.
7. Retry or return to the menu. Best score is kept in the browser.

The menu also shows a looping demo of the pipe, coins, and a few hazards.

## Controls and accessibility

Any of these can steer. Tracking is optional.

| Input | Steer | Jump and duck |
| --- | --- | --- |
| Keyboard | A / D or left / right arrows | W, up arrow, or Space jumps. S or down arrow ducks. |
| Touch | Horizontal drag, or on-screen left / right pads | Swipe up jumps. Swipe down ducks. HUD pads do the same. |
| Gyro | Phone tilt. Overlay can be shown on its own. | Swipe or pads |
| Face tracking | Head roll from MediaPipe Face Landmarker | Not mapped |
| Hand tracking | Wrist X from MediaPipe Hand Landmarker, used when no face is found | Not mapped |
| WebXR | Headset roll, or a gamepad axis if present | Not mapped |

On the outside surface, steer is inverted so the lean still matches the rolled hull.

If face, hand, or XR tracking is active, keyboard or lean pads can still override tilt. If tracking is off, keyboard beats pads, pads beat drag, and drag beats gyro.

iOS needs a permission prompt before device orientation events arrive. Camera use needs a browser permission prompt. If the camera or MediaPipe load fails, keyboard and touch still play the game.

Jump and duck rules in the current build:

- Jump from standing to clear a low bar.
- Duck from standing to pass under a hanging bar.
- Jump while ducking stands the runner up.
- Duck while high in a jump drops the runner back to the wall.
- A duck ends on its own after a short timer if the player does not reverse it.

Privacy: face and hand tracking run in the browser. Video is not uploaded. The camera overlay is a local picture-in-picture. MediaPipe runtime and model files are downloaded from public CDNs; that download is separate from the camera stream.

`prefers-reduced-motion` turns off camera shake. Other flashes and HUD motion still run.

Single-switch play is part of the Face For Games input set, but this prototype has no single-switch mode. Voice is used by another studio title, not by Pipe Tilt.

## Mechanics

### Steering and the pipe

Tilt sets a target lean. The runner eases toward that lean, clamped to a quarter of the pipe circumference. A return spring pulls the runner back toward the home lane when tilt eases. Pipe roll is driven mainly by the runner's lean, with a small extra from raw input.

The runner mesh stays near the bottom of the view. The camera follows the runner's local up, so a surface flip reads as the world turning around the character.

### Inside and outside

- Inside: default surface, cyan guides, inner wall.
- Outside: pink guides, outer hull, slightly higher run speed and distance score.

`surfaceBlend` moves from 0 (inside) to 1 (outside) during a flip. Coins and hazards belong to one surface. During ordinary running, the player only collects or hits objects on the current surface. Power-up gems can still be taken from the other surface.

### Trapdoors

Hatches are fixed on the pipe and scroll toward the runner. The first hatch appears at 42 m and is a little wider than later ones. Later hatches are spawned far enough ahead to be seen down the tube.

A flip starts only if the runner is close to the hatch in depth and inside the hatch angle. The runner then stays on the same sector of the pipe while radius and foot orientation change over about one second. Speed dips during the flip, then recovers. The runner is invincible during the flip and for a short time after landing.

A centred hit awards a perfect-flip bonus. Missing the hatch shows MISSED and schedules another hatch a short distance later. A miss does not cost a life.

Lean-and-hold can also spawn a hatch: hold a hard lean (about 82 percent of full tilt, or a lean near the clamp) for about 0.55 seconds. That is the prototype's version of "lean harder to flip". It still uses a hatch, rather than flipping the pipe with no door.

HUD cues include TRAPDOOR OUT / IN, a steer left / right hint, FLIPPING, and INSIDE / OUTSIDE on landing.

### Obstacles

Hazards scroll with the pipe. Hitting one costs a life unless the runner is invincible, flipping, shielded, or in overdrive.

| Kind | What it is | How to pass |
| --- | --- | --- |
| Spike | Point hazard on the wall | Steer around |
| Block | Wide wall segment | Steer around |
| Gate | Partial ring with a gap | Steer into the gap |
| Spinner | Rotating bar | Time the gap or steer clear |
| Slider | Barrier that slides around the rim | Read the motion and dodge |
| Hurdle | Low bar | Jump |
| Limbo | High bar | Duck |

A close pass that does not hit can award a near-miss bonus. A successful jump or duck through a hurdle or limbo awards a small score and a JUMP or SLIDE floater.

Spawn mix gets harder with distance. Early waves favour hurdles, limbo bars, and blocks. Later waves add more sliders and spinners, tighter gate gaps, and occasional extra hazards.

### Coins and power-ups

Coins spawn in lines, helixes, zigzags, arcs, or rings. Most coin slots place a pair: one coin inside and one outside at the same angle and depth.

Each coin raises combo by one. Coin score is `10 * combo`, with the combo factor capped at 20, and doubled during overdrive. Combo itself is not capped, so the HUD can show a streak higher than 20.

Every fifth combo shows a combo floater. Combo 10 grants magnet, combo 16 grants shield, and combo 22 grants overdrive. Magnet pull also turns on whenever combo is 10 or higher, even after the timed magnet from a gem has ended.

Gems can also spawn in a wave:

- Magnet (about 8 seconds): nearby coins on the current surface pull toward the runner
- Shield (about 12 seconds): absorbs one hit
- Overdrive (about 6 seconds): faster run, doubled coin score, hits become a PHASED graze with no life loss

### Score, lives, and end of run

Score comes from coins, distance, near misses, hatch flips, perfect flips, and jump/duck clears. Outside running adds distance score a little faster than inside running.

Three hearts. A normal hit removes one heart, breaks combo, and gives a short invincible window. The store has a fall-off action that would end the run at once, but nothing in the current game loop calls it.

At zero lives the screen reads Pipe Cracked and shows distance, coins, best combo, score, and best score. Best score is stored in `localStorage`.

### Speed and difficulty

Start speed in the store is 12. Target speed rises with distance and a small coin bonus, up to a cap, then is multiplied by 1.1 on the outside and 1.18 during overdrive. Hatch spacing shortens as distance grows.

There are no named levels, lives pickups, or difficulty settings.

## Levels and content

The prototype is one endless pipe. Content is generated at runtime from spawn patterns, not from authored stage files.

A run always starts inside. The first hatch sends the runner outside if it is hit. After that, hatches alternate destination, with outside stretches lasting longer than inside stretches.

There is no fail state for missing coins. The fail state is losing all lives to hazards.

## Look and feel

The pipe is a scrolling glass tube with neon rims, struts, and chevrons. Inside reads cyan. Outside reads pink. The backdrop is a dark star field with fog and a distant energy core.

The runner is a small white figure with a visor, backpack, and motion trail, seen from behind. The camera sits behind and above, looks down the tube, and rolls with the runner.

Feedback includes coin bursts, screen flash, camera trauma, FOV punches, floating score text, and a tilt meter. Audio is synthesised in the browser: coin chimes that rise with combo, hit noise, flip and perfect-flip tones, jump, land, slide, near miss, power-up, and a low engine bed tied to speed. Audio starts after a user gesture.

The HUD is a glass overlay: score, hearts, coins, combo, distance, speed, IN/OUT, input mode, pause, and optional camera or gyro overlays.

## What the prototype implements today

Checked against the current code on `main`:

| Area | In this build |
| --- | --- |
| Endless auto-run pipe | Yes |
| Head, hand, gyro, keyboard, touch, WebXR steer | Yes |
| Inside / outside surfaces | Yes |
| Trapdoor flips | Yes |
| Lean-and-hold hatch spawn | Yes |
| Coins, combo, three power-ups | Yes |
| Seven hazard kinds, including jump and duck bars | Yes |
| Three lives, pause, local high score | Yes |
| Camera and gyro overlays | Yes |
| Single-switch mode | No |
| Voice or pitch input | No |
| Authored levels | No |
| Online scores or accounts | No |
| Multiplayer | No |
| Live public game URL from this repo | No GitHub Pages site is enabled |

Unused scaffold in the repo (auth helpers, database client, peer-to-peer room code) is not part of the playable loop.

## Prototype today versus stated design

| Topic | Stated intent | Current prototype |
| --- | --- | --- |
| Main input | Head tilt left and right | Head tilt works, and so do hands, gyro, keys, touch, and WebXR |
| Player position | Player stays fixed at the bottom | Runner stays near the bottom; the pipe rolls |
| Collect | Coins inside the tube | Coins spawn on both surfaces; only the current surface is collected in normal play |
| Flip | Lean harder to flip the pipe inside-out | Flip happens through a trapdoor. A hard lean can spawn a hatch, then the same trapdoor flip runs |
| Outer wall | Dodge obstacles on the outer wall | Outside play is implemented, with its own hazards and a speed bump |
| Neck workout | Gentle head lean as the fantasy | Head lean is optional; other inputs can finish a full run |
| Jump and duck | Not in the site card | Added in the second commit; swipe, keys, and pads |
| Multiplayer | Studio copy: add where it fits | Not started |
| Further development | Studio copy: prototypes will be developed further | No Pipe Tilt-specific plan has been stated |

## Known differences between versions

The repository has two commits.

First commit, "Add Pipe Tilt arcade runner": neon pipe, trapdoor inside/outside flips, coins, Tunnel Rush-style hazards, face and hand tracking, gyro, WebXR, and a gyro overlay tied to enabling gyro.

Second commit, "Add jump/duck vaults and a standalone gyro overlay": hurdles and limbo bars, jump and duck, reverse input to stand, jump/duck HUD pads, and a gyro overlay that can be shown without turning gyro steering on. Lean, camera, and spawn tuning also changed in that commit.

The public site card still describes head tilt and a lean-harder flip. It does not mention trapdoors, jump, duck, hands, gyro, or WebXR. The in-game menu text does mention those extra inputs and the jump/duck swipes.

## Where the game is aiming

Stated direction, and only this:

- Face For Games describes the catalogue as early prototypes that will be developed further over time.
- Site copy for this title centres on head tilt, a fixed runner, coins, an inside-out flip, and outer-wall obstacles.
- Studio copy says multiplayer will be added where it fits, for co-op or head-to-head play.
- Studio copy says AI-generated thumbnails will be replaced with real screenshots.

No Pipe Tilt-specific ending, level list, business model, or multiplayer design has been stated. The original brief does not name a finish line, lives count, or camera style beyond keeping the player at the bottom.

## Open questions for Mal

1. Should the lasting flip fantasy be "lean harder and the pipe turns inside-out", as the site card says, or the trapdoor hatch the prototype uses now?
2. Is head tilt the primary input for the public build, with gyro, hands, keys, and WebXR as extras, or should every input stay equal?
3. Should jump and duck stay, given they are in the prototype but not in the site card? If they stay, should face or head tracking also be able to jump and duck?
4. Should coins and hazards on the far surface stay visible as a reason to flip, or should a surface hide the other side more strongly?
5. Is the long-term shape still an endless runner, or should there be stages, a finish, or a daily seed?
6. Does multiplayer fit Pipe Tilt? If yes, is that co-op on one pipe, a race, or ghosts?
7. Should this title get a single-switch mode, in line with other Face For Games inputs?
8. Should a public play URL be published from this repository?
9. Are local high scores enough, or should scores or profiles live online later?
10. Should the unused auth, database, and peer-to-peer scaffold stay for later features, or be removed so the repo matches the game?

## Proposed ideas (not confirmed by Mal)

These are suggestions only. They are not a plan.

- A first-run card that names the active input and the jump/duck gestures
- Clearer far-surface silhouettes so a flip feels like a choice, not a surprise
- Optional camera recentre / calibration before a head-tilt run
- A reduced-motion mode that also tones down flashes and FOV punches
- Removing or clearly labelling unused scaffold so later agents do not wire it in by accident
