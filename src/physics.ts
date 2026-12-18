// Pure, browser-free game math. Everything here is unit-tested in tests/physics.test.ts.

export interface Interval {
  start: number;
  end: number;
}

export function inInterval(x: number, iv: Interval): boolean {
  return x >= iv.start && x <= iv.end;
}

/** Move `current` towards `target` by at most `maxDelta` (linear easing of speed). */
export function approach(current: number, target: number, maxDelta: number): number {
  if (current < target) return Math.min(current + maxDelta, target);
  if (current > target) return Math.max(current - maxDelta, target);
  return current;
}

export interface JumpParams {
  /** Initial upward speed. */
  v0: number;
  gravity: number;
}

/** Derives take-off speed and gravity from a desired peak height and air time. */
export function jumpParams(height: number, duration: number): JumpParams {
  // Peak at t = T/2: h = v0^2 / (2g), T = 2 v0 / g  =>  v0 = 4h/T, g = 8h/T^2
  return { v0: (4 * height) / duration, gravity: (8 * height) / (duration * duration) };
}

/** Feet height after `t` seconds of a jump (ballistic arc, clamped at the ground). */
export function jumpHeightAt(t: number, p: JumpParams): number {
  return Math.max(0, p.v0 * t - 0.5 * p.gravity * t * t);
}

/**
 * Size factor for a ground shadow: 1 on the ground, shrinking linearly to `minScale`
 * at `maxHeight` and staying there above it.
 */
export function shadowScale(height: number, maxHeight: number, minScale = 0.45): number {
  const t = Math.min(1, Math.max(0, height / maxHeight));
  return 1 - (1 - minScale) * t;
}

/** Pendulum angle (radians, positive = swung forward) of a continuously swinging vine. */
export function pendulumAngle(time: number, amplitude: number, period: number, phase = 0): number {
  return amplitude * Math.sin((2 * Math.PI * time) / period + phase);
}

export function pendulumAngularVelocity(time: number, amplitude: number, period: number, phase = 0): number {
  const w = (2 * Math.PI) / period;
  return amplitude * w * Math.cos(w * time + phase);
}

export interface VineTip {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** Position and velocity of the vine tip for a given angle and angular velocity. */
export function vineTip(anchorX: number, anchorY: number, length: number, angle: number, angularVelocity: number): VineTip {
  return {
    x: anchorX + length * Math.sin(angle),
    y: anchorY - length * Math.cos(angle),
    vx: length * Math.cos(angle) * angularVelocity,
    vy: length * Math.sin(angle) * angularVelocity,
  };
}

/** Can a player at (x, feetY) grab a vine tip? Tip must be close along the track and within arm reach above. */
export function canGrabVine(playerX: number, feetY: number, tip: VineTip, grabRadiusX: number, grabReach: number): boolean {
  const above = tip.y - feetY;
  return Math.abs(tip.x - playerX) <= grabRadiusX && above >= 0 && above <= grabReach;
}

/**
 * 1D box overlap along the track plus a height check.
 * Used for the log: the player is hit if the boxes overlap and the feet are below the obstacle top.
 */
export function hitsObstacle(playerX: number, feetY: number, playerRadius: number, obstacleX: number, obstacleHalfWidth: number, obstacleHeight: number): boolean {
  return Math.abs(playerX - obstacleX) < playerRadius + obstacleHalfWidth && feetY < obstacleHeight;
}

/** Radius pickup check for treasures. */
export function withinPickup(playerX: number, feetY: number, itemX: number, radius: number, maxHeight: number): boolean {
  return Math.abs(playerX - itemX) <= radius && feetY <= maxHeight;
}

/** 4x4 ordered-dither threshold (0..1), the same matrix the dither shaders use. */
export function bayer4(x: number, y: number): number {
  const m = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  return (m[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
}

/** "SCORE" style zero-padded number. */
export function padNumber(n: number, width: number): string {
  return Math.max(0, Math.floor(n)).toString().padStart(width, '0');
}

/** Seconds -> "M:SS". */
export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;
}
