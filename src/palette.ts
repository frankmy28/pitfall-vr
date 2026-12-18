// Atari 2600 NTSC palette (128 colours: 16 hues x 8 luminances).
//
// Source: the NTSC palette table used by the Stella emulator ("ourNTSCPalette"
// in Stella's src/emucore/ sources), as also published on the AtariAge / Wikipedia
// "List of video game console palettes" pages.
//
// TODO(verify): these values were entered from the Stella table without an automated
// cross-check. Diff them once against the current Stella source before treating them
// as final. The real TIA outputs an analogue signal, so every published palette is an
// approximation; Stella's is the de-facto reference.
//
// Index layout: index = hue * 8 + lum, where the TIA colour byte is (hue << 4) | (lum << 1).

export const NTSC_PALETTE: readonly number[] = [
  // hue 0: grey
  0x000000, 0x404040, 0x6c6c6c, 0x909090, 0xb0b0b0, 0xc8c8c8, 0xdcdcdc, 0xececec,
  // hue 1: gold
  0x444400, 0x646410, 0x848424, 0xa0a034, 0xb8b840, 0xd0d050, 0xe8e85c, 0xfcfc68,
  // hue 2: orange
  0x702800, 0x844414, 0x985c28, 0xac783c, 0xbc8c4c, 0xcca05c, 0xdcb468, 0xecc878,
  // hue 3: red-orange
  0x841800, 0x983418, 0xac5030, 0xc06848, 0xd0805c, 0xe09470, 0xeca880, 0xfcbc94,
  // hue 4: pink / red
  0x880000, 0x9c2020, 0xb03c3c, 0xc05858, 0xd07070, 0xe08888, 0xeca0a0, 0xfcb4b4,
  // hue 5: purple
  0x78005c, 0x8c2074, 0xa03c88, 0xb0589c, 0xc070b0, 0xd084c0, 0xdc9cd0, 0xecb0e0,
  // hue 6: purple-blue
  0x480078, 0x602090, 0x783ca4, 0x8c58b8, 0xa070cc, 0xb484dc, 0xc49cec, 0xd4b0fc,
  // hue 7: blue
  0x140084, 0x302098, 0x4c3cac, 0x6858c0, 0x7c70d0, 0x9488e0, 0xa8a0ec, 0xbcb4fc,
  // hue 8: blue
  0x000088, 0x1c209c, 0x3840b0, 0x505cc0, 0x6874d0, 0x7c8ce0, 0x90a4ec, 0xa4b8fc,
  // hue 9: light blue
  0x00187c, 0x1c3890, 0x3854a8, 0x5070bc, 0x6888cc, 0x7c9cdc, 0x90b4ec, 0xa4c8fc,
  // hue 10: turquoise
  0x002c5c, 0x1c4c78, 0x386890, 0x5084ac, 0x689cc0, 0x7cb4d4, 0x90cce8, 0xa4e0fc,
  // hue 11: green-blue
  0x003c2c, 0x1c5c48, 0x387c64, 0x509c80, 0x68b494, 0x7cd0ac, 0x90e4c0, 0xa4fcd4,
  // hue 12: green
  0x003c00, 0x205c20, 0x407c40, 0x5c9c5c, 0x74b474, 0x8cd08c, 0xa4e4a4, 0xb8fcb8,
  // hue 13: yellow-green
  0x143800, 0x345c1c, 0x507c38, 0x6c9850, 0x84b468, 0x9ccc7c, 0xb4e490, 0xc8fca4,
  // hue 14: orange-green
  0x2c3000, 0x4c501c, 0x687034, 0x848c4c, 0x9ca864, 0xb4c078, 0xccd488, 0xe0ec9c,
  // hue 15: light orange
  0x442800, 0x644818, 0x846830, 0xa08444, 0xb89c58, 0xd0b46c, 0xe8cc7c, 0xfce08c,
];

/** Palette colour by hue (0..15) and luminance step (0..7). */
export function ntsc(hue: number, lum: number): number {
  if (hue < 0 || hue > 15 || lum < 0 || lum > 7) {
    throw new RangeError(`ntsc(${hue}, ${lum}) out of range`);
  }
  return NTSC_PALETTE[hue * 8 + lum];
}

/**
 * Which palette entry each surface uses.
 * TODO(art): these assignments were picked by eye from the palette above for an
 * original jungle scene. They are guaranteed to be real palette entries, but they are
 * not sampled from any reference game. Replace the (hue, lum) pairs if you want
 * specific colours.
 */
export const COLORS = {
  sky: ntsc(12, 1),
  canopy: ntsc(13, 2),
  canopyDark: ntsc(12, 0),
  trunk: ntsc(15, 1),
  dirt: ntsc(1, 4),
  dirtDark: ntsc(1, 3),
  grass: ntsc(12, 4),
  jungleFloor: ntsc(12, 2),
  pitFloor: ntsc(15, 3),
  pitWall: ntsc(15, 1),
  water: ntsc(10, 3),
  shadow: ntsc(0, 0),
  vine: ntsc(13, 5), // light enough to stand out against the dark green backdrop
  logBark: ntsc(15, 1),
  logLight: ntsc(15, 3),
  logEnd: ntsc(15, 5),
  croc: ntsc(12, 3),
  crocDark: ntsc(12, 1),
  crocMouth: ntsc(4, 3),
  white: ntsc(0, 7),
  gold: ntsc(1, 6),
  goldLight: ntsc(1, 7),
  gem: ntsc(9, 5),
  hudText: ntsc(0, 7),
  hudAccent: ntsc(1, 6),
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
