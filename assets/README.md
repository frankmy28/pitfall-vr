# assets/

The prototype ships **no image files**: all sprites (log, crocodile, treasures) and the HUD font are written as character maps in `src/sprites.ts` and `src/hud.ts`, then turned into nearest-filtered textures at startup.

To use PNG art later, put the files here, load them with `THREE.TextureLoader`, and use the same settings as `pixelTexture()`: `NearestFilter`, no mipmaps, `NoColorSpace`. Only use colours from `src/palette.ts`. The palette shader snaps any other colour to the nearest palette entry.
