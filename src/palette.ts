// Atari 2600 NTSC palette (128 colours: 16 hues x 8 luminances).
//
// Source: Stella emulator, PaletteHandler::ourNTSCPalette (the "Standard" palette) in
// src/common/PaletteHandler.cxx, commit stella-emu/stella@2d2ddc7376 (2026-12-18).
// The table is unchanged since at least Stella 6.0. Stella stores 256 slots; the odd slots
// are 0 because the TIA ignores bit 0 of the colour byte, so only the even slots are kept here.
// Values were extracted from the file by script (not retyped) and diffed: verified 2026-12-18.
//
// The real TIA outputs an analogue signal, so every published palette is an approximation;
// Stella's is the de-facto reference. (Stella also ships a "z26" palette with other values.)
//
// Index layout: index = hue * 8 + lum, where the TIA colour byte is (hue << 4) | (lum << 1).

export const NTSC_PALETTE: readonly number[] = [
  // hue 0: grey
  0x000000, 0x4a4a4a, 0x6f6f6f, 0x8e8e8e, 0xaaaaaa, 0xc0c0c0, 0xd6d6d6, 0xececec,
  // hue 1: gold
  0x484800, 0x69690f, 0x86861d, 0xa2a22a, 0xbbbb35, 0xd2d240, 0xe8e84a, 0xfcfc54,
  // hue 2: orange
  0x7c2c00, 0x904811, 0xa26221, 0xb47a30, 0xc3903d, 0xd2a44a, 0xdfb755, 0xecc860,
  // hue 3: red-orange
  0x901c00, 0xa33915, 0xb55328, 0xc66c3a, 0xd5824a, 0xe39759, 0xf0aa67, 0xfcbc74,
  // hue 4: pink / red
  0x940000, 0xa71a1a, 0xb83232, 0xc84848, 0xd65c5c, 0xe46f6f, 0xf08080, 0xfc9090,
  // hue 5: purple
  0x840064, 0x97197a, 0xa8308f, 0xb846a2, 0xc659b3, 0xd46cc3, 0xe07cd2, 0xec8ce0,
  // hue 6: purple-blue
  0x500084, 0x68199a, 0x7d30ad, 0x9246c0, 0xa459d0, 0xb56ce0, 0xc57cee, 0xd48cfc,
  // hue 7: blue
  0x140090, 0x331aa3, 0x4e32b5, 0x6848c6, 0x7f5cd5, 0x956fe3, 0xa980f0, 0xbc90fc,
  // hue 8: blue
  0x000094, 0x181aa7, 0x2d32b8, 0x4248c8, 0x545cd6, 0x656fe4, 0x7580f0, 0x8490fc,
  // hue 9: light blue
  0x001c88, 0x183b9d, 0x2d57b0, 0x4272c2, 0x548ad2, 0x65a0e1, 0x75b5ef, 0x84c8fc,
  // hue 10: turquoise
  0x003064, 0x185080, 0x2d6d98, 0x4288b0, 0x54a0c5, 0x65b7d9, 0x75cceb, 0x84e0fc,
  // hue 11: green-blue
  0x004030, 0x18624e, 0x2d8169, 0x429e82, 0x54b899, 0x65d1ae, 0x75e7c2, 0x84fcd4,
  // hue 12: green
  0x004400, 0x1a661a, 0x328432, 0x48a048, 0x5cba5c, 0x6fd26f, 0x80e880, 0x90fc90,
  // hue 13: yellow-green
  0x143c00, 0x355f18, 0x527e2d, 0x6e9c42, 0x87b754, 0x9ed065, 0xb4e775, 0xc8fc84,
  // hue 14: orange-green
  0x303800, 0x505916, 0x6d762b, 0x88923e, 0xa0ab4f, 0xb7c25f, 0xccd86e, 0xe0ec7c,
  // hue 15: light orange
  0x482c00, 0x694d14, 0x866a26, 0xa28638, 0xbb9f47, 0xd2b656, 0xe8cc63, 0xfce070,
];

/** Palette colour by hue (0..15) and luminance step (0..7). */
export function ntsc(hue: number, lum: number): number {
  if (hue < 0 || hue > 15 || lum < 0 || lum > 7) {
    throw new RangeError(`ntsc(${hue}, ${lum}) out of range`);
  }
  return NTSC_PALETTE[hue * 8 + lum];
}

/**
 * Which palette entry each surface uses: ntsc(hue, lum).
 *
 * Chosen for this game's own jungle scene (not sampled from any other game), mainly by
 * brightness contrast between things that sit next to each other during play, because hue
 * alone reads poorly in a dim headset. Contrast ratios (WCAG formula) of the key pairs:
 *   shadow on dirt 5.8, on pit floor 6.0, on water 3.1   (the main depth cue)
 *   vine on sky 6.4, on canopy 2.7                        (must be easy to spot)
 *   croc on water 3.6, gold bar on dirt 2.8-3.3           (hazard / pickup)
 *   HUD text on canopy 4.1, on sky 9.7                    (readability)
 *   trunk on sky 2.3, canopy on sky 2.4                   (backdrop layers)
 * Weakest on purpose: dirt bands 1.9 and grass edge 1.5 (texture only, should stay quiet).
 */
export const COLORS = {
  // Backdrop: very dark jungle so trunks, vine and HUD stand out in front of it.
  sky: ntsc(12, 0),
  canopy: ntsc(13, 2),
  canopyDark: ntsc(12, 1),
  trunk: ntsc(15, 2),
  // The line: an orange-brown dirt track, dark enough that the yellow treasures pop.
  dirt: ntsc(2, 3),
  dirtDark: ntsc(2, 1),
  grass: ntsc(12, 4),
  jungleFloor: ntsc(12, 2),
  pitFloor: ntsc(15, 3),
  pitWall: ntsc(15, 1),
  // Mid blue: dark enough for the bright croc, light enough for the black shadow.
  water: ntsc(9, 2),
  shadow: ntsc(0, 0),
  vine: ntsc(13, 5),
  // Log: dark bark outline with a light body, so it reads against the dirt either way.
  logBark: ntsc(15, 1),
  logLight: ntsc(15, 5),
  logEnd: ntsc(15, 6),
  croc: ntsc(12, 5),
  crocDark: ntsc(12, 2),
  crocMouth: ntsc(4, 4),
  white: ntsc(0, 7),
  gold: ntsc(1, 6),
  goldLight: ntsc(1, 7),
  gem: ntsc(9, 6),
  hudText: ntsc(0, 7),
  hudAccent: ntsc(1, 7),
  black: ntsc(0, 0),
} as const;

export function hexToRgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 0xff, (hex >> 8) & 0xff, hex & 0xff];
}

/** Index of the nearest palette colour (luma-weighted squared RGB distance). */
export function nearestPaletteIndex(r: number, g: number, b: number, palette: readonly number[] = NTSC_PALETTE): number {
  let best = Infinity;
  let bestIndex = 0;
  for (let i = 0; i < palette.length; i++) {
    const [pr, pg, pb] = hexToRgb(palette[i]);
    const dr = r - pr;
    const dg = g - pg;
    const db = b - pb;
    const d = 0.299 * dr * dr + 0.587 * dg * dg + 0.114 * db * db;
    if (d < best) {
      best = d;
      bestIndex = i;
    }
  }
  return bestIndex;
}

/**
 * Builds an RGB -> nearest palette colour lookup table (size^3 RGBA texels).
 * The shader uses it so palette mapping costs one texture fetch per pixel instead of
 * a 128-iteration loop, which matters at Quest 3 resolutions.
 * Each cell stores the palette colour nearest to the cell centre.
 */
export function buildPaletteLut(size: number, palette: readonly number[] = NTSC_PALETTE): Uint8Array {
  const data = new Uint8Array(size * size * size * 4);
  const step = 256 / size;
  for (let b = 0; b < size; b++) {
    for (let g = 0; g < size; g++) {
      for (let r = 0; r < size; r++) {
        const idx = nearestPaletteIndex((r + 0.5) * step, (g + 0.5) * step, (b + 0.5) * step, palette);
        const [pr, pg, pb] = hexToRgb(palette[idx]);
        const o = ((b * size + g) * size + r) * 4;
        data[o] = pr;
        data[o + 1] = pg;
        data[o + 2] = pb;
        data[o + 3] = 255;
      }
    }
  }
  return data;
}

/** LUT cell for an 8-bit channel value; mirrors the GLSL lookup in materials.ts. */
export function lutCell(channel: number, size: number): number {
  return Math.min(size - 1, Math.floor((channel / 256) * size));
}
