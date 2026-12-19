// The scene: one line of jungle ground with a pit (and its vine), a swamp with a crocodile,
// treasures and the static scenery. Layout data and surface queries are pure; buildWorld()
// creates the three.js objects.

import * as THREE from 'three';
import { COLORS } from './palette';
import { flatMaterial, shadowMaterial } from './materials';
import { inInterval, pendulumAngle, pendulumAngularVelocity, shadowScale, vineTip, type Interval, type VineTip } from './physics';
import type { Surface } from './player';
import { Billboard, GEM_RING, GOLD_BAR, pixelTexture } from './sprites';

// ---------------------------------------------------------------------------------------
// Layout (pure data)
// ---------------------------------------------------------------------------------------

export interface VineDef {
  anchorX: number;
  anchorY: number;
  length: number;
  /** Max swing angle in radians. */
  amplitude: number;
  period: number;
  phase: number;
}

export interface SwampDef extends Interval {
  /** Track position of the crocodile head (a platform when the mouth is closed). */
  crocX: number;
  crocHalfWidth: number;
}

export interface TreasureDef {
  x: number;
  points: number;
  kind: 'gold' | 'gem';
}

export interface LogDef {
  /** The log appears here and rolls towards the start (decreasing x). */
  startX: number;
  endX: number;
  speed: number;
  radius: number;
}

export interface LevelLayout {
  length: number;
  finishX: number;
  trackWidth: number;
  pitDepth: number;
  waterLevel: number;
  pits: Interval[];
  swamps: SwampDef[];
  vines: VineDef[];
  logs: LogDef[];
  treasures: TreasureDef[];
}

/**
 * Tuning notes:
 * - Running jump distance is maxSpeed * jumpDuration = 2.4 m, so the 3.8 m pit needs the vine,
 *   while the 1.3 m swamp gaps around the 1.4 m croc head can be jumped. Taking off anywhere in
 *   the last 1.1 m before the swamp lands on the head at full speed.
 * - The vine tip reaches anchorX ± length*sin(amplitude) = ± 2.2 m, just past the pit edges (± 1.9 m).
 */
export const LEVEL: LevelLayout = {
  length: 60,
  finishX: 59,
  trackWidth: 2,
  pitDepth: 1.5,
  waterLevel: -0.05,
  pits: [{ start: 30.1, end: 33.9 }],
  swamps: [{ start: 47, end: 51, crocX: 49, crocHalfWidth: 0.7 }],
  vines: [{ anchorX: 32, anchorY: 5.4, length: 4.2, amplitude: 0.55, period: 3.4, phase: 0 }],
  logs: [{ startX: 26, endX: 4, speed: 1.6, radius: 0.35 }],
  treasures: [
    { x: 10, points: 2000, kind: 'gold' },
    { x: 42, points: 3000, kind: 'gem' },
    { x: 56, points: 4000, kind: 'gold' },
  ],
};

export function surfaceAt(level: LevelLayout, x: number): Surface {
  for (const pit of level.pits) if (inInterval(x, pit)) return 'pit';
  for (const sw of level.swamps) {
    if (inInterval(x, sw)) return Math.abs(x - sw.crocX) <= sw.crocHalfWidth ? 'croc' : 'water';
  }
  return 'ground';
}

/** Height of whatever the shadow falls on at track position x. */
export function surfaceHeight(level: LevelLayout, x: number): number {
  switch (surfaceAt(level, x)) {
    case 'pit':
      return -level.pitDepth;
    case 'water':
      return level.waterLevel;
    default:
      return 0;
  }
}

export function vineTipAt(v: VineDef, time: number): VineTip {
  const a = pendulumAngle(time, v.amplitude, v.period, v.phase);
  const w = pendulumAngularVelocity(time, v.amplitude, v.period, v.phase);
  return vineTip(v.anchorX, v.anchorY, v.length, a, w);
}

/** Ground intervals between holes, used to build the track geometry. */
export function solidSegments(level: LevelLayout): Interval[] {
  const holes = [...level.pits, ...level.swamps].sort((a, b) => a.start - b.start);
  const out: Interval[] = [];
  let cursor = -10; // ground extends a bit behind the start
  for (const h of holes) {
    out.push({ start: cursor, end: h.start });
    cursor = h.end;
  }
  out.push({ start: cursor, end: level.length + 10 });
  return out;
}

// ---------------------------------------------------------------------------------------
// three.js scene
// ---------------------------------------------------------------------------------------

/** Track x -> world z. */
export const toZ = (x: number): number => -x;

/** Flat colour drawn slightly in front of the surface it lies on (no z-fighting). */
function decalMaterial(hex: number): THREE.ShaderMaterial {
  const m = flatMaterial(hex);
  m.polygonOffset = true;
  m.polygonOffsetFactor = -1;
  m.polygonOffsetUnits = -1;
  return m;
}

class Vine {
  readonly pivot = new THREE.Group();
  readonly tipShadow: THREE.Mesh;
  private readonly tipShadowMat: THREE.ShaderMaterial;

  constructor(
    readonly def: VineDef,
    private readonly level: LevelLayout,
    scene: THREE.Scene,
  ) {
    this.pivot.position.set(0, def.anchorY, toZ(def.anchorX));
    const rope = new THREE.Mesh(new THREE.BoxGeometry(0.1, def.length, 0.1), flatMaterial(COLORS.vine));
    rope.position.y = -def.length / 2;
    this.pivot.add(rope);
    scene.add(this.pivot);

    // Fixed mark on the pit floor directly beneath the anchor: shows where the vine hangs from.
    const anchorMark = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), shadowMaterial(COLORS.shadow));
    (anchorMark.material as THREE.ShaderMaterial).uniforms.uOpacity.value = 0.55;
    anchorMark.rotation.x = -Math.PI / 2;
    anchorMark.position.set(0, -level.pitDepth + 0.01, toZ(def.anchorX));
    scene.add(anchorMark);

    // Moving shadow beneath the tip: the main depth cue for timing the grab.
    this.tipShadowMat = shadowMaterial(COLORS.shadow);
    this.tipShadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.tipShadowMat);
    this.tipShadow.rotation.x = -Math.PI / 2;
    scene.add(this.tipShadow);
  }

  update(time: number): void {
    const angle = pendulumAngle(time, this.def.amplitude, this.def.period, this.def.phase);
    this.pivot.rotation.x = angle; // positive rotation about X swings the tip towards -z (= forward)
    const tip = vineTipAt(this.def, time);
    const ground = surfaceHeight(this.level, tip.x);
    const size = 0.9 * shadowScale(tip.y - ground, 4, 0.6);
    this.tipShadow.position.set(0, ground + 0.02, toZ(tip.x));
    this.tipShadow.scale.set(size, size * 1.6, 1); // stretched along the track to hint at the rope
  }
}

class Treasure {
  readonly billboard: Billboard;
  collected = false;
  constructor(
    readonly def: TreasureDef,
    textures: Record<TreasureDef['kind'], THREE.Texture>,
    scene: THREE.Scene,
  ) {
    const w = def.kind === 'gold' ? 0.5 : 0.35;
    const h = def.kind === 'gold' ? 0.3 : 0.45;
    this.billboard = new Billboard([textures[def.kind]], w, h);
    this.billboard.object.position.set(0, 0.25, toZ(def.x));
    scene.add(this.billboard.object);
  }
  setCollected(c: boolean): void {
    this.collected = c;
    this.billboard.object.visible = !c;
  }
}

export class World {
  readonly vines: Vine[];
  readonly treasures: Treasure[];
  readonly billboards: Billboard[] = [];

  constructor(
    readonly level: LevelLayout,
    readonly scene: THREE.Scene,
  ) {
    scene.background = new THREE.Color(COLORS.sky);
    this.buildGround();
    this.buildPits();
    this.buildSwamps();
    this.buildScenery();
    this.vines = level.vines.map((v) => new Vine(v, level, scene));
    const textures = { gold: pixelTexture('goldBar', GOLD_BAR), gem: pixelTexture('gemRing', GEM_RING) };
    this.treasures = level.treasures.map((t) => new Treasure(t, textures, scene));
    this.billboards.push(...this.treasures.map((t) => t.billboard));
  }

  surfaceAt(x: number): Surface {
    return surfaceAt(this.level, x);
  }

  vineTip(index: number, time: number): VineTip {
    return vineTipAt(this.level.vines[index], time);
  }

  update(time: number, cameraWorld: THREE.Vector3): void {
    for (const v of this.vines) v.update(time);
    for (const t of this.treasures) {
      // Small bob so treasures read as pick-ups.
      t.billboard.object.position.y = 0.25 + 0.06 * Math.sin(time * 3 + t.def.x);
    }
    for (const b of this.billboards) b.face(cameraWorld);
  }

  resetTreasures(): void {
    for (const t of this.treasures) t.setCollected(false);
  }

  private addPlane(w: number, d: number, x: number, y: number, zCenter: number, mat: THREE.Material): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, zCenter);
    this.scene.add(m);
    return m;
  }

  private buildGround(): void {
    const L = this.level;
    const dirtMat = flatMaterial(COLORS.dirt);
    const bandMat = decalMaterial(COLORS.dirtDark);
    const grassMat = flatMaterial(COLORS.grass);
    const floorMat = flatMaterial(COLORS.jungleFloor);
    const sideWidth = 14;
    const grassWidth = 0.25;
    // Flat colours on purpose: fine pixel tiles alias into moire stripes at grazing angles,
    // which shimmers badly in a headset. Large crosswise bands give a clear sense of speed instead.
    const bandSpacing = 3;
    for (const seg of solidSegments(L)) {
      const len = seg.end - seg.start;
      const zc = toZ((seg.start + seg.end) / 2);
      this.addPlane(L.trackWidth, len, 0, 0, zc, dirtMat);
      for (let x = Math.ceil(seg.start / bandSpacing) * bandSpacing; x < seg.end - 0.4; x += bandSpacing) {
        const band = this.addPlane(L.trackWidth, 0.3, 0, 0.003, toZ(x + 0.15), bandMat);
        band.renderOrder = 1;
      }
      // Grass strips along both edges of the line.
      const gx = L.trackWidth / 2 + grassWidth / 2;
      this.addPlane(grassWidth, len, -gx, 0, zc, grassMat);
      this.addPlane(grassWidth, len, gx, 0, zc, grassMat);
      // Jungle floor beyond.
      const fx = L.trackWidth / 2 + grassWidth + sideWidth / 2;
      this.addPlane(sideWidth, len, -fx, 0, zc, floorMat);
      this.addPlane(sideWidth, len, fx, 0, zc, floorMat);
    }
  }

  private buildPits(): void {
    const L = this.level;
    const wallMat = flatMaterial(COLORS.pitWall, THREE.DoubleSide);
    const floorMat = flatMaterial(COLORS.pitFloor);
    const width = L.trackWidth + 0.5 + 28; // the hole spans the whole visible floor width
    for (const pit of L.pits) {
      const len = pit.end - pit.start;
      const zc = toZ((pit.start + pit.end) / 2);
      this.addPlane(width, len, 0, -L.pitDepth, zc, floorMat);
      for (const edge of [pit.start, pit.end]) {
        const wall = new THREE.Mesh(new THREE.PlaneGeometry(width, L.pitDepth), wallMat);
        wall.position.set(0, -L.pitDepth / 2, toZ(edge));
        this.scene.add(wall);
      }
    }
  }

  private buildSwamps(): void {
    const L = this.level;
    const waterMat = flatMaterial(COLORS.water, THREE.DoubleSide);
    const width = L.trackWidth + 0.5 + 28;
    const wallMat = flatMaterial(COLORS.pitWall, THREE.DoubleSide);
    for (const sw of L.swamps) {
      const len = sw.end - sw.start;
      // Double-sided so it still hides the world when the player sinks below it.
      this.addPlane(width, len, 0, L.waterLevel, toZ((sw.start + sw.end) / 2), waterMat);
      for (const edge of [sw.start, sw.end]) {
        const wall = new THREE.Mesh(new THREE.PlaneGeometry(width, 0.5), wallMat);
        wall.position.set(0, -0.25, toZ(edge));
        this.scene.add(wall);
      }
    }
  }

  private buildScenery(): void {
    const L = this.level;
    // Canopy: a flat roof of leaves with a darker band below it, like a layered jungle backdrop.
    const canopyY = 5.6;
    this.addPlane(40, L.length + 40, 0, canopyY, toZ(L.length / 2), flatMaterial(COLORS.canopy, THREE.DoubleSide));
    const band = new THREE.Mesh(new THREE.PlaneGeometry(40, 1.2), flatMaterial(COLORS.canopyDark, THREE.DoubleSide));
    band.position.set(0, canopyY - 0.6, toZ(L.length + 12));
    this.scene.add(band);

    // Tree trunks on both sides at irregular but deterministic spacing.
    const trunkMat = flatMaterial(COLORS.trunk);
    const trunkGeo = new THREE.BoxGeometry(0.35, canopyY, 0.35);
    trunkGeo.translate(0, canopyY / 2, 0);
    for (let i = 0; i * 3.5 < L.length + 20; i++) {
      const x = -6 + i * 3.5;
      for (const side of [-1, 1]) {
        const offset = 2.6 + ((i * 7 + (side > 0 ? 3 : 0)) % 5) * 0.9;
        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.set(side * offset, 0, toZ(x + (side > 0 ? 1.7 : 0)));
        this.scene.add(trunk);
      }
    }

    // Finish marker: two trunks framing the line.
    const goalMat = flatMaterial(COLORS.white);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.4, 0.15), goalMat);
      post.position.set(side * (L.trackWidth / 2 + 0.3), 1.2, toZ(L.finishX));
      this.scene.add(post);
    }
  }
}
