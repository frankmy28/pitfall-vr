import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { COLORS, NTSC_PALETTE, buildPaletteLut, hexToRgb, lutCell, nearestPaletteIndex } from '../src/palette';
import { ALL_SPRITES } from '../src/sprites';

describe('palette', () => {
  it('has 128 unique entries', () => {
    expect(NTSC_PALETTE.length).toBe(128);
    expect(new Set(NTSC_PALETTE).size).toBe(128);
  });
  it('every named colour and sprite colour is a palette entry', () => {
    for (const c of Object.values(COLORS)) expect(NTSC_PALETTE).toContain(c);
    for (const map of Object.values(ALL_SPRITES)) for (const c of Object.values(map.colors)) expect(NTSC_PALETTE).toContain(c);
  });
  it('nearest colour of a palette entry is itself', () => {
    NTSC_PALETTE.forEach((hex) => {
      const [r, g, b] = hexToRgb(hex);
      expect(NTSC_PALETTE[nearestPaletteIndex(r, g, b)]).toBe(hex);
    });
  });
  it('the shader LUT maps every palette entry to itself (exact colours on screen)', () => {
    const size = CONFIG.visual.paletteLutSize;
    const lut = buildPaletteLut(size);
    for (const hex of NTSC_PALETTE) {
      const [r, g, b] = hexToRgb(hex);
      const o = ((lutCell(b, size) * size + lutCell(g, size)) * size + lutCell(r, size)) * 4;
      expect([lut[o], lut[o + 1], lut[o + 2]]).toEqual([r, g, b]);
    }
  });
});
