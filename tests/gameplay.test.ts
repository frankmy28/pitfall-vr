import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { CROC_TIMING, createCrocState, createLogState, crocBitesPlayer, logHitsPlayer, updateCroc, updateLog } from '../src/hazards';
import { JUMP, createPlayer, hasFallenTooDeep, updatePlayer, type PlayerEnv, type PlayerInput } from '../src/player';
import { LEVEL, solidSegments, surfaceAt, vineTipAt } from '../src/world';
import { FONT_3X5 } from '../src/hud';
import { ALL_SPRITES, validatePixelMap } from '../src/sprites';

const DT = 1 / 120;
const IDLE: PlayerInput = { move: 0, jump: false };

function env(time: () => number = () => 0): PlayerEnv {
  return {
    length: LEVEL.length,
    surfaceAt: (x) => surfaceAt(LEVEL, x),
    vineCount: LEVEL.vines.length,
    vineTip: (i) => vineTipAt(LEVEL.vines[i], time()),
  };
}

describe('level layout', () => {
  it('classifies surfaces', () => {
    expect(surfaceAt(LEVEL, 0)).toBe('ground');
    expect(surfaceAt(LEVEL, 32)).toBe('pit');
    expect(surfaceAt(LEVEL, 48)).toBe('water');
    expect(surfaceAt(LEVEL, 49)).toBe('croc');
  });
  it('solid segments skip all holes', () => {
    for (const seg of solidSegments(LEVEL)) {
      const mid = (seg.start + seg.end) / 2;
      expect(surfaceAt(LEVEL, mid)).toBe('ground');
    }
  });
  it('the pit is too wide to jump but the vine reaches past both edges', () => {
    const pit = LEVEL.pits[0];
    const jumpDistance = CONFIG.player.maxSpeed * CONFIG.player.jumpDuration;
    expect(pit.end - pit.start).toBeGreaterThan(jumpDistance);
    const v = LEVEL.vines[0];
    const reach = v.length * Math.sin(v.amplitude);
    expect(v.anchorX - reach).toBeLessThan(pit.start);
    expect(v.anchorX + reach).toBeGreaterThan(pit.end);
  });
  it('the swamp gaps around the croc head can be jumped', () => {
    const sw = LEVEL.swamps[0];
    const jumpDistance = CONFIG.player.maxSpeed * CONFIG.player.jumpDuration;
    expect(sw.crocX - sw.crocHalfWidth - sw.start).toBeLessThan(jumpDistance);
    expect(sw.end - (sw.crocX + sw.crocHalfWidth)).toBeLessThan(jumpDistance);
  });
});

describe('player movement', () => {
  it('eases up to max speed and never exceeds it', () => {
    const p = createPlayer();
    const e = env();
    let maxV = 0;
    for (let i = 0; i < 120; i++) {
      updatePlayer(p, { move: 1, jump: false }, DT, e);
      maxV = Math.max(maxV, p.vx);
    }
    expect(maxV).toBeCloseTo(CONFIG.player.maxSpeed, 6);
    expect(p.x).toBeGreaterThan(2);
  });
  it('cannot walk behind the scene start', () => {
    const p = createPlayer();
    for (let i = 0; i < 120; i++) updatePlayer(p, { move: -1, jump: false }, DT, env());
    expect(p.x).toBe(0);
  });
  it('a standing jump goes up and lands again', () => {
    const p = createPlayer(5);
    const ev = updatePlayer(p, { move: 0, jump: true }, DT, env());
    expect(ev.jumped).toBe(true);
    let peak = 0;
    let landed = false;
    for (let i = 0; i < 200 && !landed; i++) {
      landed = updatePlayer(p, IDLE, DT, env()).landed;
      peak = Math.max(peak, p.y);
    }
    expect(landed).toBe(true);
    expect(peak).toBeCloseTo(CONFIG.player.jumpHeight, 1);
    expect(p.mode).toBe('ground');
  });
  it('walking into the pit makes the player fall and die', () => {
    const p = createPlayer(29.5);
    p.vx = CONFIG.player.maxSpeed;
    let fell = false;
    for (let i = 0; i < 240; i++) {
      const ev = updatePlayer(p, { move: 1, jump: false }, DT, env());
      if (ev.startedFalling === 'pit') fell = true;
    }
    expect(fell).toBe(true);
    expect(hasFallenTooDeep(p)).toBe(true);
  });
  it('grabs the vine when jumping into its tip, rides it and can release', () => {
    const v = LEVEL.vines[0];
    // Time when the vine is at its backward extreme (tip near the start edge of the pit).
    let time = (3 * v.period) / 4;
    const tip = vineTipAt(v, time);
    const p = createPlayer(tip.x);
    const e = env(() => time);
    updatePlayer(p, { move: 0, jump: true }, DT, e);
    let grabbed = false;
    for (let i = 0; i < 100 && !grabbed; i++) {
      time += DT;
      grabbed = updatePlayer(p, IDLE, DT, e).grabbedVine;
    }
    expect(grabbed).toBe(true);
    // Ride half a period: the player should end up on the far side.
    for (let t = 0; t < v.period / 2 - 0.1; t += DT) {
      time += DT;
      updatePlayer(p, IDLE, DT, e);
    }
    expect(p.x).toBeGreaterThan(LEVEL.pits[0].end - 0.5);
    const ev = updatePlayer(p, { move: 0, jump: true }, DT, e);
    expect(ev.releasedVine).toBe(true);
    expect(p.mode).toBe('air');
  });
});

describe('hazards', () => {
  it('log rolls towards the start and loops', () => {
    const def = LEVEL.logs[0];
    const s = createLogState(def);
    updateLog(s, def, 1);
    expect(s.x).toBeCloseTo(def.startX - def.speed);
    for (let i = 0; i < 100; i++) updateLog(s, def, 1);
    expect(s.x).toBeGreaterThanOrEqual(def.endX);
    expect(s.x).toBeLessThanOrEqual(def.startX);
  });
  it('log hits a grounded player but not one high in a jump', () => {
    const def = LEVEL.logs[0];
    const s = { x: 10, rolled: 0 };
    const p = createPlayer(10.3);
    expect(logHitsPlayer(s, def, p)).toBe(true);
    p.mode = 'air';
    p.y = JUMP.v0 * 0.4 - 0.5 * JUMP.gravity * 0.16; // peak
    expect(logHitsPlayer(s, def, p)).toBe(false);
  });
  it('croc cycles only when the player is close and snaps on closing', () => {
    const s = createCrocState();
    // Far away: stays closed.
    for (let i = 0; i < 400; i++) expect(updateCroc(s, 49, 10, DT)).toBe(false);
    expect(s.open).toBe(false);
    let opened = false;
    let snapped = false;
    for (let t = 0; t < CROC_TIMING.wakeGrace + CROC_TIMING.closedTime + CROC_TIMING.openTime + 0.1; t += DT) {
      if (updateCroc(s, 49, 46, DT)) snapped = true;
      opened ||= s.open;
    }
    expect(opened).toBe(true);
    expect(snapped).toBe(true);
  });
  it('a full-speed run with two well-timed jumps crosses the croc on the first try', () => {
    const sw = LEVEL.swamps[0];
    const e = env();
    const croc = createCrocState();
    // Arrive at full speed from outside the wake range, like a player running in.
    const p = createPlayer(sw.crocX - CROC_TIMING.wakeRange - 3);
    p.vx = CONFIG.player.maxSpeed;
    let jumps = 0;
    for (let t = 0; t < 10 && p.x < sw.end + 1; t += DT) {
      // First jump half a metre before the edge, second one on the first frame on the head.
      const takeoff = jumps === 0 && p.x >= sw.start - 0.5;
      const onHead = jumps === 1 && p.mode === 'ground';
      const jump = takeoff || onHead;
      if (jump) jumps++;
      updatePlayer(p, { move: 1, jump }, DT, e);
      updateCroc(croc, sw.crocX, p.x, DT);
      expect(crocBitesPlayer(croc, sw, p), `bitten at x=${p.x.toFixed(2)} t=${t.toFixed(2)}`).toBe(false);
      expect(p.mode).not.toBe('falling');
    }
    expect(jumps).toBe(2);
    expect(p.x).toBeGreaterThan(sw.end);
  });
  it('croc bites only an open mouth with the player on its head', () => {
    const sw = LEVEL.swamps[0];
    const p = createPlayer(sw.crocX);
    expect(crocBitesPlayer({ open: false, timer: 1 }, sw, p)).toBe(false);
    expect(crocBitesPlayer({ open: true, timer: 1 }, sw, p)).toBe(true);
    p.mode = 'air';
    expect(crocBitesPlayer({ open: true, timer: 1 }, sw, p)).toBe(false);
  });
});

describe('assets', () => {
  it('all sprite pixel maps are rectangular and use defined colours', () => {
    for (const [name, map] of Object.entries(ALL_SPRITES)) expect(() => validatePixelMap(name, map)).not.toThrow();
  });
  it('font glyphs are 3x5', () => {
    for (const [ch, g] of Object.entries(FONT_3X5)) {
      expect(g.length, ch).toBe(5);
      for (const row of g) expect(row.length, ch).toBe(3);
    }
  });
});
