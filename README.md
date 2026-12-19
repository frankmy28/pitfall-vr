# Jungle Run VR (prototype)

A first-person jungle runner for the Meta Quest 3 browser, with an Atari 2600-style look. You only move forward and backward along one line. You jump logs, swing over a pit on a vine, hop across a crocodile's head and collect treasures before the timer runs out. You are never shown; a dithered shadow beneath you is your body and your main depth cue.

It's built with Three.js, TypeScript (strict), WebXR and Vite.

## Setup

```bash
npm install
npm run dev        # HTTPS dev server on port 5173 (needed for the Quest)
npm run dev:http   # plain HTTP on http://localhost:5174 (desktop testing only)
npm test           # Vitest unit tests (Node, no browser)
npm run build      # strict type check + production build into dist/
```

Requires Node 20+.

## Desktop controls (fallback for testing)

| Key | Action |
|---|---|
| ↑ / W | run forward |
| ↓ / S | run backward |
| Space | jump. In the air, touching the vine tip grabs it. On the vine, Space lets go |
| K | toggle scanlines |
| V | toggle comfort vignette |
| − / + | master volume |

Space also starts and restarts the game. The desktop camera looks slightly down. The player shadow is drawn 1.5 m ahead of the feet there so you can see it (`CONFIG.visual.desktopShadowForward`). In VR it sits directly beneath your head.

## Playing on the Meta Quest 3

The Quest Browser only allows WebXR on secure origins (HTTPS). `@vitejs/plugin-basic-ssl` gives the dev server a self-signed certificate.

1. Put the computer and the Quest on the **same Wi-Fi**.
2. Run `npm run dev`. Vite prints a `Network:` line, for example `https://192.168.178.193:5173/`.
   You can also find your address with `ipconfig getifaddr en0` (macOS) or `ip addr` (Linux).
3. In the headset, open the **Meta Quest Browser** and type that `https://<your-ip>:5173` address.
4. The browser warns that the certificate is not trusted (self-signed). Choose **Advanced → Proceed**. You need to do this once per certificate.
5. Press **Enter VR**. The button stays disabled ("VR NOT SUPPORTED") over plain HTTP.
6. Controls: **left thumbstick** forward/back to run, **right A button** to jump, grab and release the vine.

If the dev server can't be reached: allow incoming connections for Node in the macOS firewall, and check that the Wi-Fi does not isolate clients (guest networks often do).

**Debugging on the headset:** connect the Quest by USB with developer mode on. Open `chrome://inspect` in desktop Chrome and inspect the Quest Browser tab. The `[input]` console lines show each controller's profile, its `mapping`, its axes/buttons counts, and the first press of every button index (see below).

## Controller mapping

`src/input.ts` → `XR_GAMEPAD_MAPPING` (typed constant), per the WebXR "xr-standard" gamepad layout:

- left thumbstick: `axes[2]` (X, unused) / `axes[3]` (Y, forward = negative)
- right A button: `buttons[4]`

The mapping can differ between browsers and runtimes. At session start, the game logs a warning if the gamepad mapping isn't `xr-standard` or the indices don't exist. It also logs `right button N pressed` the first time each button is pressed, so if A doesn't jump, you can read the correct index there.

## Project layout

```
src/
  main.ts       renderer, WebXR session, camera rig, shadow, vignette, frame loop
  input.ts      keyboard + XR gamepad input, controller mapping, input debug log
  player.ts     player state machine on the line (ground / air / vine / falling), pure
  physics.ts    pure math: jump arc, easing, pendulum, vine tip, collisions, shadow scale
  world.ts      level layout data, surface queries, scene building, vines, treasures
  hazards.ts    rolling log and crocodile (pure state + visuals)
  sprites.ts    pixel-art maps (as code), nearest-filtered textures, billboards
  materials.ts  palette ShaderMaterials (LUT quantisation, dithered shadows, vignette)
  palette.ts    Atari 2600 NTSC palette, colour roles, RGB→palette LUT builder
  hud.ts        3x5 pixel font readout (score, timer, messages)
  audio.ts      WebAudio square/triangle sound effects, master volume
  game.ts       game states: start, playing, dead, finished
  config.ts     speeds, jump, comfort options, camera height, timer
tests/          Vitest: physics, gameplay/hazards, palette & LUT, sprite/font data
assets/         placeholder; sprites are generated from code (see assets/README.md)
```

## Design decisions

- **One line, rig-based movement.** The camera sits in a "rig" group that the game moves along the track (world z = −track x). In VR the headset pose is applied on top of the rig through the `local-floor` reference space. Collisions use the rig position, not the head.
- **Palette source.** `NTSC_PALETTE` is Stella's standard NTSC table (`PaletteHandler::ourNTSCPalette`). It was extracted from the Stella source by script and checked to be identical (commit and date are in `palette.ts`).
- **Crocodile.** The head is a 1.4 m platform drawn as a flat slab along the track, because the camera-facing sprite cannot show its length in the view direction. The slab is green when safe, blinks red for 0.6 s before the mouth opens, and stays red while it is open (0.9 s of every 3.3 s). When you come within 6 m the first closed phase is 1 s longer, so a straight full-speed run with two jumps gets across.
- **Surface colours.** Each surface's palette entry (`COLORS` in `palette.ts`) was chosen by brightness contrast between things that sit next to each other in play, because hue alone reads poorly in a dim headset. For example: shadow on dirt 5.8:1, croc on water 3.6:1, HUD text on canopy 4.1:1. The comment in `palette.ts` lists all of them.
- **Palette shader via a lookup table.** Every surface uses a custom `ShaderMaterial` that maps its colour to the nearest NTSC palette entry. A 64³ RGB→palette 3D texture does this in one texture fetch per pixel, instead of a 128-step loop per pixel (too slow at Quest 3 resolution). A unit test checks that the LUT maps every palette colour to itself. The shaders write sRGB bytes unchanged (`NoColorSpace`, no colour-space chunk). Three.js uses an `RGBA8` XR layer, so the headset gets the exact palette bytes.
- **No alpha blending.** Blending would create colours that aren't in the palette. Soft shadows and the vignette use 4×4 ordered (Bayer) dithering instead.
- **Flat ground, no fine textures.** A first version used 5 cm pixel tiles on the ground. They aliased into moiré stripes at grazing angles, which would shimmer in a headset. The ground now uses flat palette colours with large crosswise dirt bands, which also give a sense of speed.
- **Vine depth cue.** There's a fixed dithered mark on the pit floor beneath the anchor, plus a moving shadow beneath the vine tip. The tip shadow is stretched along the track and grows as the tip swings low.
- **Vine grab without snapping.** The offset between your feet and the vine tip is stored at the moment you grab, and the horizontal part eases to zero. This avoids a camera jump in VR.
- **Forgiving log hitbox.** The log hits only below 0.5 m (it's drawn 0.7 m tall). That gives about 0.26 s of jump timing at the 4.6 m/s closing speed.
- **HUD attached to the rig, not the head.** It floats 3 m ahead and above the line. That's more comfortable than a head-locked overlay.
- **Original art and name.** The game copies the genre and mechanics, not any existing game's sprites, layout, name or characters. The sprites are new designs, written as character maps in `sprites.ts`.

## Dependencies

| Package | Why |
|---|---|
| `three` | rendering + WebXR (required) |
| `@types/three`, `@types/webxr` | type definitions (required by the brief) |
| `vite` | dev server / bundler (required by the brief) |
| `@vitejs/plugin-basic-ssl` | self-signed HTTPS for the Quest Browser |
| `vitest` | unit tests (required by the brief) |
| `typescript` | strict type checking |

Nothing else: no physics engine, no UI library, no audio library.

## Known limitations / open TODOs

- **Not yet tested on a Quest 3.** The controller mapping, comfort (especially the vine swing), performance and the self-signed HTTPS flow all still need checking on the headset.
- Vine swinging moves the camera along an arc. It's the most intense motion in the game, and the vignette softens it. If it's too much, consider lowering `amplitude`/`period` in `LEVEL.vines`.
- Thumbstick X (`axes[2]`) is read but unused, because there's no sideways movement.
- The timer is 3 minutes (`CONFIG.game.timerSeconds`); the original is 20.
- Out of scope for now: ducking, ladders, tar pits, multiple screens/levels, high scores, menus.
- `dev:http` is for desktop only. WebXR needs HTTPS on the Quest.
- In dev builds the game object is available as `window.__game` for debugging.
