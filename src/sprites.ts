// Pixel sprites. The art is defined as character maps in code (one character = one pixel,
// '.' = transparent) and turned into nearest-filtered textures at startup, so the prototype
// needs no binary assets. PNG files in /assets could replace these later (see assets/README.md).

import * as THREE from 'three';
import { COLORS } from './palette';
import { textureMaterial } from './materials';

export interface PixelMap {
  rows: readonly string[];
  colors: Readonly<Record<string, number>>;
}

/** Throws if rows have different widths or use undefined characters. Tested in Node. */
export function validatePixelMap(name: string, map: PixelMap): { width: number; height: number } {
  const width = map.rows[0]?.length ?? 0;
  if (width === 0) throw new Error(`sprite ${name}: empty`);
  map.rows.forEach((row, y) => {
    if (row.length !== width) throw new Error(`sprite ${name}: row ${y} has width ${row.length}, expected ${width}`);
    for (const ch of row) {
      if (ch !== '.' && map.colors[ch] === undefined) throw new Error(`sprite ${name}: unknown pixel '${ch}' in row ${y}`);
    }
  });
  return { width, height: map.rows.length };
}

// ---------------------------------------------------------------------------------------
// Sprite art (original designs for this prototype).
// ---------------------------------------------------------------------------------------

const LOG_COLORS = { n: COLORS.logBark, N: COLORS.logLight, e: COLORS.logEnd };

/** Rolling log seen from the side; two frames with shifted bark marks fake the rotation. */
export const LOG_FRAMES: readonly PixelMap[] = [
  {
    colors: LOG_COLORS,
    rows: [
      '..nnnnnnnnnnnn..',
      '.nNNnNNNNnNNNNe.',
      'nNNNNNNnNNNNNNee',
      'nNnNNNNNNNnNNNee',
      'nNNNNnNNNNNNNNee',
      '.nNNNNNNnNNNNNe.',
      '..nnnnnnnnnnnn..',
    ],
  },
  {
    colors: LOG_COLORS,
    rows: [
      '..nnnnnnnnnnnn..',
      '.nNNNNnNNNNNnNe.',
      'nNnNNNNNNNnNNNee',
      'nNNNNnNNNNNNNNee',
      'nNNNNNNNnNNNNnee',
      '.nNnNNNNNNNnNNe.',
      '..nnnnnnnnnnnn..',
    ],
  },
];

const CROC_COLORS = { G: COLORS.croc, d: COLORS.crocDark, w: COLORS.white, r: COLORS.crocMouth, k: COLORS.black };

/** Crocodile lying across the line, head on the left (on the track). */
export const CROC_CLOSED: PixelMap = {
  colors: CROC_COLORS,
  rows: [
    '........................',
    '....wk..................',
    '.GGGGGGGG..d..d..d..d...',
    'GGGGGGGGGGGGGGGGGGGGGGd.',
    'GwGwGwGGGGGGGGGGGGGGGGGd',
    'dddddddddGGGGGGGGGGGGGd.',
    '.........dd..dd..dd.....',
    '........................',
  ],
};

export const CROC_OPEN: PixelMap = {
  colors: CROC_COLORS,
  rows: [
    'GGG.....................',
    '.GGGwk..................',
    '..GGGGGGG..d..d..d..d...',
    '...rrGGGGGGGGGGGGGGGGGd.',
    '..rrrGGGGGGGGGGGGGGGGGGd',
    'dwdwddddGGGGGGGGGGGGGGd.',
    '.........dd..dd..dd.....',
    '........................',
  ],
};
/** Fraction of the croc sprite width from the left edge to the middle of the head. */
export const CROC_HEAD_CENTER = 4 / 24;

export const GOLD_BAR: PixelMap = {
  colors: { y: COLORS.gold, Y: COLORS.goldLight, k: COLORS.black },
  rows: [
    '...YYYY...',
    '..YYYYYY..',
    '.yYYYYYYy.',
    'yyyyyyyyyy',
    'yyyyyyyyyy',
    '.kkkkkkkk.',
  ],
};

export const GEM_RING: PixelMap = {
  colors: { y: COLORS.gold, c: COLORS.gem, w: COLORS.white },
  rows: [
    '..wcw..',
    '.ccccc.',
    '..ccc..',
    '...c...',
    '.yy.yy.',
    'y.....y',
    'y.....y',
    '.y...y.',
    '..yyy..',
  ],
};

export const ALL_SPRITES: Readonly<Record<string, PixelMap>> = {
  log0: LOG_FRAMES[0],
  log1: LOG_FRAMES[1],
  crocClosed: CROC_CLOSED,
  crocOpen: CROC_OPEN,
  goldBar: GOLD_BAR,
  gemRing: GEM_RING,
};

// ---------------------------------------------------------------------------------------
// Texture creation (browser only).
// ---------------------------------------------------------------------------------------

export function pixelTexture(name: string, map: PixelMap, repeat = false): THREE.Texture {
  const { width, height } = validatePixelMap(name, map);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas not available');
  const img = ctx.createImageData(width, height);
  map.rows.forEach((row, y) => {
    for (let x = 0; x < width; x++) {
      const ch = row[x];
      const o = (y * width + x) * 4;
      if (ch === '.') continue; // stays transparent
      const hex = map.colors[ch];
      img.data[o] = (hex >> 16) & 0xff;
      img.data[o + 1] = (hex >> 8) & 0xff;
      img.data[o + 2] = hex & 0xff;
      img.data[o + 3] = 255;
    }
  });
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.NoColorSpace; // palette bytes are passed through untouched
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  return tex;
}

/**
 * A flat sprite on a plane that turns around the vertical axis to face the camera
 * (cylindrical billboard, so it never tilts). `pivotX` (0..1) is the point of the sprite
 * that sits on the billboard's origin and that it rotates around.
 */
export class Billboard {
  readonly object = new THREE.Group();
  private readonly mesh: THREE.Mesh;
  private readonly materials: THREE.ShaderMaterial[];

  constructor(textures: THREE.Texture[], width: number, height: number, pivotX = 0.5) {
    this.materials = textures.map((t) => textureMaterial(t));
    const geo = new THREE.PlaneGeometry(width, height);
    geo.translate((0.5 - pivotX) * width, height / 2, 0); // bottom edge at y = 0
    this.mesh = new THREE.Mesh(geo, this.materials[0]);
    this.object.add(this.mesh);
  }

  setFrame(i: number): void {
    this.mesh.material = this.materials[Math.max(0, Math.min(this.materials.length - 1, i))];
  }

  face(cameraWorld: THREE.Vector3): void {
    const p = this.object.position;
    this.object.rotation.y = Math.atan2(cameraWorld.x - p.x, cameraWorld.z - p.z);
  }
}
