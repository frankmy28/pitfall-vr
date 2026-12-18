import { describe, expect, it } from 'vitest';
import {
  approach,
  bayer4,
  canGrabVine,
  formatTime,
  hitsObstacle,
  jumpHeightAt,
  jumpParams,
  padNumber,
  pendulumAngle,
  shadowScale,
  vineTip,
  withinPickup,
} from '../src/physics';

describe('jump arc', () => {
  const p = jumpParams(0.9, 0.8);
  it('reaches the peak height at half the air time', () => {
    expect(jumpHeightAt(0.4, p)).toBeCloseTo(0.9, 6);
  });
  it('starts and ends on the ground', () => {
    expect(jumpHeightAt(0, p)).toBe(0);
    expect(jumpHeightAt(0.8, p)).toBeCloseTo(0, 6);
    expect(jumpHeightAt(1.2, p)).toBe(0);
  });
  it('is symmetric', () => {
    expect(jumpHeightAt(0.2, p)).toBeCloseTo(jumpHeightAt(0.6, p), 6);
  });
});

describe('approach (speed easing)', () => {
  it('moves towards the target without overshooting', () => {
    expect(approach(0, 3, 1)).toBe(1);
    expect(approach(2.5, 3, 1)).toBe(3);
    expect(approach(0, -3, 1)).toBe(-1);
    expect(approach(-0.5, 0, 1)).toBe(0);
  });
});

describe('shadow scale', () => {
  it('is full size on the ground and shrinks with height', () => {
    expect(shadowScale(0, 2)).toBe(1);
    expect(shadowScale(1, 2, 0.4)).toBeCloseTo(0.7);
    expect(shadowScale(5, 2, 0.4)).toBeCloseTo(0.4);
    expect(shadowScale(-1, 2)).toBe(1);
  });
});

describe('vine', () => {
  it('hangs straight down at angle 0', () => {
    const t = vineTip(10, 5, 4, 0, 0);
    expect(t.x).toBeCloseTo(10);
    expect(t.y).toBeCloseTo(1);
  });
  it('swings forward for positive angles', () => {
    const t = vineTip(10, 5, 4, Math.PI / 2, 0);
    expect(t.x).toBeCloseTo(14);
    expect(t.y).toBeCloseTo(5);
  });
  it('tip velocity is tangential', () => {
    const t = vineTip(0, 5, 4, 0.3, 1.2);
    // Velocity is perpendicular to the rope vector (tip - anchor).
    const rx = t.x - 0;
    const ry = t.y - 5;
    expect(rx * t.vx + ry * t.vy).toBeCloseTo(0, 6);
    expect(Math.hypot(t.vx, t.vy)).toBeCloseTo(4 * 1.2, 6);
  });
  it('pendulum stays within its amplitude', () => {
    for (let time = 0; time < 10; time += 0.13) {
      expect(Math.abs(pendulumAngle(time, 0.55, 3.4))).toBeLessThanOrEqual(0.55 + 1e-9);
    }
  });
  it('grab needs the tip close and within reach above the feet', () => {
    const tip = { x: 5, y: 2, vx: 0, vy: 0 };
    expect(canGrabVine(5.3, 0.8, tip, 0.6, 1.6)).toBe(true);
    expect(canGrabVine(6, 0.8, tip, 0.6, 1.6)).toBe(false); // too far along the track
    expect(canGrabVine(5, 0, tip, 0.6, 1.6)).toBe(false); // out of reach from the ground
    expect(canGrabVine(5, 2.5, tip, 0.6, 1.6)).toBe(false); // tip below the feet
  });
});

describe('collisions', () => {
  it('obstacle hit needs overlap along the track and low feet', () => {
    expect(hitsObstacle(10, 0, 0.25, 10.4, 0.35, 0.6)).toBe(true);
    expect(hitsObstacle(10, 0, 0.25, 10.7, 0.35, 0.6)).toBe(false);
    expect(hitsObstacle(10, 0.7, 0.25, 10, 0.35, 0.6)).toBe(false); // jumped over
  });
  it('pickup radius and height', () => {
    expect(withinPickup(10, 0, 10.4, 0.5, 1.2)).toBe(true);
    expect(withinPickup(10, 0, 10.6, 0.5, 1.2)).toBe(false);
    expect(withinPickup(10, 1.5, 10, 0.5, 1.2)).toBe(false);
  });
});

describe('helpers', () => {
  it('bayer thresholds are unique and in (0,1)', () => {
    const v = new Set<number>();
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) v.add(bayer4(x, y));
    expect(v.size).toBe(16);
    for (const t of v) expect(t > 0 && t < 1).toBe(true);
  });
  it('formats score and time', () => {
    expect(padNumber(2000, 6)).toBe('002000');
    expect(formatTime(180)).toBe('3:00');
    expect(formatTime(59.2)).toBe('1:00');
    expect(formatTime(-3)).toBe('0:00');
  });
});
