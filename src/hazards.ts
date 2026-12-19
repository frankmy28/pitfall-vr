// Rolling log and crocodile. Each has a small pure state object (tested) and a visual wrapper.

import * as THREE from 'three';
import { CONFIG } from './config';
import { flatMaterial } from './materials';
import { COLORS } from './palette';
import { hitsObstacle } from './physics';
import type { PlayerState } from './player';
import { Billboard, CROC_CLOSED, CROC_HEAD_CENTER, CROC_OPEN, LOG_FRAMES, pixelTexture } from './sprites';
import { toZ, type LogDef, type SwampDef } from './world';

// ---------------------------------------------------------------------------------------
// Log
// ---------------------------------------------------------------------------------------

export interface LogState {
  x: number;
  /** Distance rolled, drives the animation frame. */
  rolled: number;
}

export function createLogState(def: LogDef): LogState {
  return { x: def.startX, rolled: 0 };
}

/** Rolls the log towards the start; once past endX it reappears at startX. */
export function updateLog(s: LogState, def: LogDef, dt: number): void {
  s.x -= def.speed * dt;
  s.rolled += def.speed * dt;
  if (s.x < def.endX) s.x = def.startX;
}

export function logHitsPlayer(s: LogState, def: LogDef, p: PlayerState): boolean {
  if (p.mode === 'vine' || p.mode === 'falling') return false;
  // Hit height is 0.2 m below the visual top: at a closing speed of ~4.6 m/s this widens the
  // jump timing window from ~0.2 s to ~0.26 s, which matters with thumbstick + button in VR.
  return hitsObstacle(p.x, p.y, CONFIG.player.radius, s.x, def.radius, def.radius * 2 - 0.2);
}

export class RollingLog {
  readonly state: LogState;
  readonly billboard: Billboard;

  constructor(
    readonly def: LogDef,
    scene: THREE.Scene,
  ) {
    this.state = createLogState(def);
    const tex = LOG_FRAMES.map((f, i) => pixelTexture(`log${i}`, f));
    this.billboard = new Billboard(tex, 1.6, def.radius * 2);
    scene.add(this.billboard.object);
  }

  update(dt: number): void {
    updateLog(this.state, this.def, dt);
    this.billboard.object.position.set(0, 0, toZ(this.state.x));
    // Switch frame roughly every 10 cm rolled.
    this.billboard.setFrame(Math.floor(this.state.rolled / 0.1) % 2);
  }

  reset(): void {
    this.state.x = this.def.startX;
  }
}

// ---------------------------------------------------------------------------------------
// Crocodile
// ---------------------------------------------------------------------------------------

export const CROC_TIMING = {
  /** The croc only snaps when the player is this close (track distance). */
  wakeRange: 6,
  openTime: 0.9,
  closedTime: 2.4,
  /**
   * Extra closed time right after waking. A player running in at full speed reaches the head
   * about 2.1 s after waking and needs a moment to jump off again; without this bonus the
   * natural run landed exactly in the first open phase.
   */
  wakeGrace: 1.0,
  /** The head blinks red for this long before the mouth opens. */
  warnTime: 0.6,
} as const;

export interface CrocState {
  open: boolean;
  timer: number;
}

export function createCrocState(): CrocState {
  return { open: false, timer: CROC_TIMING.closedTime + CROC_TIMING.wakeGrace };
}

/** True in the last moments before the mouth opens. */
export function crocWarning(s: CrocState): boolean {
  return !s.open && s.timer <= CROC_TIMING.warnTime;
}

/** Advances the mouth cycle. Returns true on the frame the mouth snaps shut. */
export function updateCroc(s: CrocState, crocX: number, playerX: number, dt: number): boolean {
  const awake = Math.abs(playerX - crocX) <= CROC_TIMING.wakeRange;
  if (!awake) {
    const snapped = s.open;
    s.open = false;
    s.timer = CROC_TIMING.closedTime + CROC_TIMING.wakeGrace;
    return snapped;
  }
  s.timer -= dt;
  if (s.timer > 0) return false;
  s.open = !s.open;
  s.timer += s.open ? CROC_TIMING.openTime : CROC_TIMING.closedTime;
  return !s.open;
}

/** Standing on the head while the mouth is open is fatal. */
export function crocBitesPlayer(s: CrocState, def: SwampDef, p: PlayerState): boolean {
  return s.open && p.mode === 'ground' && Math.abs(p.x - def.crocX) <= def.crocHalfWidth;
}

export class Crocodile {
  readonly state = createCrocState();
  readonly billboard: Billboard;
  /**
   * Flat top of the head, spanning exactly the safe landing zone along the track. The camera-
   * facing sprite alone cannot show how long the head is in the view direction, so without
   * this slab the player had to guess where to land. Green = safe, blinking/red = danger.
   */
  private readonly head: THREE.Mesh;
  private readonly safeMat = flatMaterial(COLORS.croc);
  private readonly dangerMat = flatMaterial(COLORS.crocMouth);
  private blink = 0;

  constructor(
    readonly def: SwampDef,
    scene: THREE.Scene,
    trackWidth: number,
  ) {
    const tex = [pixelTexture('crocClosed', CROC_CLOSED), pixelTexture('crocOpen', CROC_OPEN)];
    this.billboard = new Billboard(tex, 2.4, 0.8, CROC_HEAD_CENTER);
    // Sprite bottom sits a little under the water line; the head top ends up ~0.3 m above it.
    this.billboard.object.position.set(0, -0.35, toZ(def.crocX));
    scene.add(this.billboard.object);

    const thickness = 0.12;
    this.head = new THREE.Mesh(new THREE.BoxGeometry(trackWidth, thickness, def.crocHalfWidth * 2), this.safeMat);
    this.head.position.set(0, -thickness / 2, toZ(def.crocX));
    scene.add(this.head);
  }

  /** Returns true when the jaws snap shut. */
  update(dt: number, playerX: number): boolean {
    const snapped = updateCroc(this.state, this.def.crocX, playerX, dt);
    this.billboard.setFrame(this.state.open ? 1 : 0);
    this.blink += dt;
    const flashing = crocWarning(this.state) && Math.floor(this.blink / 0.1) % 2 === 0;
    this.head.material = this.state.open || flashing ? this.dangerMat : this.safeMat;
    return snapped;
  }

  reset(): void {
    Object.assign(this.state, createCrocState());
  }
}
