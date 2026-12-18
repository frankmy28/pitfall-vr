// Player state on the line: position, jump, vine hanging. The update is pure (no three.js)
// so it can be tested in Node. The visual shadow lives in world.ts / main.ts.

import { CONFIG } from './config';
import { approach, canGrabVine, jumpParams, type VineTip } from './physics';

export type Surface = 'ground' | 'pit' | 'water' | 'croc';
export type PlayerMode = 'ground' | 'air' | 'vine' | 'falling';

export interface PlayerState {
  /** Track position (metres from the scene start). */
  x: number;
  /** Feet height relative to ground level 0. */
  y: number;
  vx: number;
  vy: number;
  mode: PlayerMode;
  vineIndex: number;
  /** Offsets captured when grabbing the vine, so the camera does not snap. */
  vineDx: number;
  vineHang: number;
  regrabTimer: number;
}

export interface PlayerInput {
  /** -1 (back) .. 1 (forward). */
  move: number;
  /** True only on the frame the jump button went down. */
  jump: boolean;
}

/** What the player can query about the world. */
export interface PlayerEnv {
  length: number;
  surfaceAt(x: number): Surface;
  vineCount: number;
  vineTip(index: number): VineTip;
}

export interface PlayerEvents {
  jumped: boolean;
  landed: boolean;
  grabbedVine: boolean;
  releasedVine: boolean;
  /** Set on the frame the player starts falling into a hole. */
  startedFalling: Surface | null;
}

export const JUMP = jumpParams(CONFIG.player.jumpHeight, CONFIG.player.jumpDuration);

export function createPlayer(x = 0): PlayerState {
  return { x, y: 0, vx: 0, vy: 0, mode: 'ground', vineIndex: -1, vineDx: 0, vineHang: 0, regrabTimer: 0 };
}

function isHole(s: Surface): boolean {
  return s === 'pit' || s === 'water';
}

/** Advances the player by `dt` seconds. Mutates `p` and returns the events of this step. */
export function updatePlayer(p: PlayerState, input: PlayerInput, dt: number, env: PlayerEnv): PlayerEvents {
  const ev: PlayerEvents = { jumped: false, landed: false, grabbedVine: false, releasedVine: false, startedFalling: null };
  const cfg = CONFIG.player;
  p.regrabTimer = Math.max(0, p.regrabTimer - dt);

  switch (p.mode) {
    case 'ground': {
      const target = Math.max(-1, Math.min(1, input.move)) * cfg.maxSpeed;
      p.vx = approach(p.vx, target, cfg.accel * dt);
      p.x = clampX(p.x + p.vx * dt, env, p);
      p.y = 0;
      if (isHole(env.surfaceAt(p.x))) {
        p.mode = 'falling';
        p.vy = 0;
        ev.startedFalling = env.surfaceAt(p.x);
      } else if (input.jump) {
        // Horizontal speed is kept during the jump, with no air control (like the original).
        p.mode = 'air';
        p.vy = JUMP.v0;
        ev.jumped = true;
      }
      break;
    }
    case 'air': {
      p.vy -= JUMP.gravity * dt;
      p.y += p.vy * dt;
      p.x = clampX(p.x + p.vx * dt, env, p);
      if (p.regrabTimer <= 0 && tryGrabVine(p, env)) {
        ev.grabbedVine = true;
        break;
      }
      if (p.y <= 0 && p.vy < 0) {
        const s = env.surfaceAt(p.x);
        if (isHole(s)) {
          p.mode = 'falling';
          ev.startedFalling = s;
        } else {
          p.y = 0;
          p.vy = 0;
          p.mode = 'ground';
          ev.landed = true;
        }
      }
      break;
    }
    case 'vine': {
      const tip = env.vineTip(p.vineIndex);
      // Ease the horizontal grab offset to zero so the player ends up under the tip without a snap.
      p.vineDx = approach(p.vineDx, 0, 1.0 * dt);
      p.x = tip.x + p.vineDx;
      p.y = tip.y - p.vineHang;
      p.vx = tip.vx;
      p.vy = tip.vy;
      if (input.jump) {
        p.mode = 'air';
        p.vy = Math.max(tip.vy, 0) + CONFIG.vine.releaseHop;
        p.vineIndex = -1;
        p.regrabTimer = CONFIG.vine.regrabCooldown;
        ev.releasedVine = true;
      }
      break;
    }
    case 'falling': {
      p.vx = 0;
      p.vy -= JUMP.gravity * dt;
      p.y += p.vy * dt;
      break;
    }
  }
  return ev;
}

function clampX(x: number, env: PlayerEnv, p: PlayerState): number {
  if (x < 0) {
    p.vx = Math.max(0, p.vx);
    return 0;
  }
  if (x > env.length) {
    p.vx = Math.min(0, p.vx);
    return env.length;
  }
  return x;
}

function tryGrabVine(p: PlayerState, env: PlayerEnv): boolean {
  for (let i = 0; i < env.vineCount; i++) {
    const tip = env.vineTip(i);
    if (canGrabVine(p.x, p.y, tip, CONFIG.vine.grabRadiusX, CONFIG.vine.grabReach)) {
      p.mode = 'vine';
      p.vineIndex = i;
      p.vineDx = p.x - tip.x;
      p.vineHang = tip.y - p.y;
      return true;
    }
  }
  return false;
}

/** True once a falling player has dropped deep enough to count as dead. */
export function hasFallenTooDeep(p: PlayerState): boolean {
  return p.mode === 'falling' && p.y < CONFIG.player.fallDeathDepth;
}
