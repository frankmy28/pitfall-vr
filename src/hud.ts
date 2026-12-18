// Flat pixel-style readout (score, timer, messages) drawn with a 3x5 bitmap font onto a
// small canvas. In VR it hangs in the world ahead of the player (attached to the rig, not
// the head), which is more comfortable than a head-locked HUD.

import * as THREE from 'three';
import { COLORS } from './palette';
import { textureMaterial } from './materials';

/** 3x5 glyphs, '#' = pixel on. */
export const FONT_3X5: Readonly<Record<string, readonly string[]>> = {
  '0': ['###', '#.#', '#.#', '#.#', '###'],
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['###', '..#', '###', '#..', '###'],
  '3': ['###', '..#', '.##', '..#', '###'],
  '4': ['#.#', '#.#', '###', '..#', '..#'],
  '5': ['###', '#..', '###', '..#', '###'],
  '6': ['###', '#..', '###', '#.#', '###'],
  '7': ['###', '..#', '.#.', '.#.', '.#.'],
  '8': ['###', '#.#', '###', '#.#', '###'],
  '9': ['###', '#.#', '###', '..#', '###'],
  A: ['.#.', '#.#', '###', '#.#', '#.#'],
  B: ['##.', '#.#', '##.', '#.#', '##.'],
  C: ['.##', '#..', '#..', '#..', '.##'],
  D: ['##.', '#.#', '#.#', '#.#', '##.'],
  E: ['###', '#..', '##.', '#..', '###'],
  F: ['###', '#..', '##.', '#..', '#..'],
  G: ['.##', '#..', '#.#', '#.#', '.##'],
  H: ['#.#', '#.#', '###', '#.#', '#.#'],
  I: ['###', '.#.', '.#.', '.#.', '###'],
  J: ['..#', '..#', '..#', '#.#', '.#.'],
  K: ['#.#', '#.#', '##.', '#.#', '#.#'],
  L: ['#..', '#..', '#..', '#..', '###'],
  M: ['#.#', '###', '###', '#.#', '#.#'],
  N: ['##.', '#.#', '#.#', '#.#', '#.#'],
  O: ['.#.', '#.#', '#.#', '#.#', '.#.'],
  P: ['##.', '#.#', '##.', '#..', '#..'],
  Q: ['.#.', '#.#', '#.#', '##.', '.##'],
  R: ['##.', '#.#', '##.', '#.#', '#.#'],
  S: ['.##', '#..', '.#.', '..#', '##.'],
  T: ['###', '.#.', '.#.', '.#.', '.#.'],
  U: ['#.#', '#.#', '#.#', '#.#', '###'],
  V: ['#.#', '#.#', '#.#', '#.#', '.#.'],
  W: ['#.#', '#.#', '###', '###', '#.#'],
  X: ['#.#', '#.#', '.#.', '#.#', '#.#'],
  Y: ['#.#', '#.#', '.#.', '.#.', '.#.'],
  Z: ['###', '..#', '.#.', '#..', '###'],
  ':': ['...', '.#.', '...', '.#.', '...'],
  '-': ['...', '...', '###', '...', '...'],
  '!': ['.#.', '.#.', '.#.', '...', '.#.'],
  '.': ['...', '...', '...', '...', '.#.'],
  '/': ['..#', '..#', '.#.', '#..', '#..'],
  ' ': ['...', '...', '...', '...', '...'],
};

const CHAR_W = 4; // 3 px glyph + 1 px spacing
const LINE_H = 7;
const COLS = 40;
const ROWS = 3;

export class Hud {
  readonly object: THREE.Mesh;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly texture: THREE.CanvasTexture;
  private lastText = '';

  constructor(worldWidth = 2.0) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = COLS * CHAR_W;
    this.canvas.height = ROWS * LINE_H;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas not available');
    this.ctx = ctx;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.magFilter = THREE.NearestFilter;
    this.texture.minFilter = THREE.NearestFilter;
    this.texture.generateMipmaps = false;
    this.texture.colorSpace = THREE.NoColorSpace;
    const aspect = this.canvas.height / this.canvas.width;
    const mat = textureMaterial(this.texture);
    mat.depthTest = false; // always readable, never hidden by scenery
    this.object = new THREE.Mesh(new THREE.PlaneGeometry(worldWidth, worldWidth * aspect), mat);
    this.object.renderOrder = 30; // after the comfort vignette (20), so the readout stays legible
  }

  /** Lines are centred; line 0 uses the accent colour. Redraws only when the text changes. */
  setLines(lines: string[]): void {
    const text = lines.join('\n');
    if (text === this.lastText) return;
    this.lastText = text;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    lines.slice(0, ROWS).forEach((line, row) => {
      const s = line.toUpperCase().slice(0, COLS);
      const x0 = Math.floor((COLS - s.length) / 2) * CHAR_W;
      ctx.fillStyle = `#${(row === 0 ? COLORS.hudAccent : COLORS.hudText).toString(16).padStart(6, '0')}`;
      for (let i = 0; i < s.length; i++) {
        const glyph = FONT_3X5[s[i]] ?? FONT_3X5[' '];
        glyph.forEach((bits, gy) => {
          for (let gx = 0; gx < 3; gx++) {
            if (bits[gx] === '#') ctx.fillRect(x0 + i * CHAR_W + gx, row * LINE_H + 1 + gy, 1, 1);
          }
        });
      }
    });
    this.texture.needsUpdate = true;
  }
}
