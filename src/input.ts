// Keyboard (desktop fallback) and WebXR gamepad input.
//
// Controller mapping follows the WebXR Gamepads Module "xr-standard" layout:
//   axes:    [0] touchpad X, [1] touchpad Y, [2] thumbstick X, [3] thumbstick Y
//   buttons: [0] trigger, [1] squeeze, [2] touchpad, [3] thumbstick press, [4] A/X, [5] B/Y
// NOTE: The mapping may differ between browsers and runtimes (older browsers put the
// thumbstick on axes[0]/[1]; some controllers report fewer buttons). The debug log below
// prints what the runtime actually reports so the constant can be adjusted.

import type * as THREE from 'three';
import { CONFIG } from './config';

export const XR_GAMEPAD_MAPPING = {
  left: { thumbstickX: 2, thumbstickY: 3 },
  right: { buttonA: 4 },
} as const satisfies {
  left: { thumbstickX: number; thumbstickY: number };
  right: { buttonA: number };
};

export interface InputFrame {
  /** -1 back .. +1 forward. */
  move: number;
  /** Jump button went down this frame (space / right A). */
  jump: boolean;
  /** Desktop-only toggles and volume. */
  toggleScanlines: boolean;
  toggleVignette: boolean;
  volumeDelta: number;
}

/** Applies a radial-free 1D deadzone and rescales the remaining range to 0..1. */
export function applyDeadzone(v: number, deadzone: number): number {
  const a = Math.abs(v);
  if (a <= deadzone) return 0;
  return Math.sign(v) * Math.min(1, (a - deadzone) / (1 - deadzone));
}

const FORWARD_KEYS = new Set(['ArrowUp', 'KeyW']);
const BACK_KEYS = new Set(['ArrowDown', 'KeyS']);

export class InputManager {
  private readonly held = new Set<string>();
  private jumpQueued = false;
  private scanlineQueued = false;
  private vignetteQueued = false;
  private volumeQueued = 0;
  private prevA = false;
  /** Button indices already logged per hand, so each first press is reported once. */
  private readonly loggedButtons = new Map<string, Set<number>>();

  constructor(
    private readonly xr: THREE.WebXRManager,
    onUserGesture: () => void,
  ) {
    window.addEventListener('keydown', (e) => {
      onUserGesture();
      if (e.repeat) return;
      this.held.add(e.code);
      if (e.code === 'Space') {
        this.jumpQueued = true;
        e.preventDefault();
      }
      if (e.code === 'KeyK') this.scanlineQueued = true;
      if (e.code === 'KeyV') this.vignetteQueued = true;
      if (e.code === 'Minus' || e.code === 'NumpadSubtract') this.volumeQueued -= 0.1;
      if (e.code === 'Equal' || e.code === 'NumpadAdd') this.volumeQueued += 0.1;
      if (e.code.startsWith('Arrow')) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    window.addEventListener('blur', () => this.held.clear());
    window.addEventListener('pointerdown', onUserGesture);

    xr.addEventListener('sessionstart', () => {
      const session = xr.getSession();
      if (!session) return;
      this.logSources(session.inputSources, 'session start');
      session.addEventListener('inputsourceschange', (e: XRInputSourcesChangeEvent) => this.logSources(e.added, 'added'));
    });
  }

  poll(): InputFrame {
    let move = 0;
    if ([...FORWARD_KEYS].some((k) => this.held.has(k))) move += 1;
    if ([...BACK_KEYS].some((k) => this.held.has(k))) move -= 1;
    let jump = this.jumpQueued;

    const session = this.xr.isPresenting ? this.xr.getSession() : null;
    if (session) {
      for (const src of session.inputSources) {
        const gp = src.gamepad;
        if (!gp) continue;
        if (src.handedness === 'left') {
          // Thumbstick forward is negative Y.
          const y = gp.axes[XR_GAMEPAD_MAPPING.left.thumbstickY] ?? 0;
          const stick = -applyDeadzone(y, CONFIG.input.deadzone);
          if (Math.abs(stick) > Math.abs(move)) move = stick;
        } else if (src.handedness === 'right') {
          const pressed = gp.buttons[XR_GAMEPAD_MAPPING.right.buttonA]?.pressed ?? false;
          if (pressed && !this.prevA) jump = true;
          this.prevA = pressed;
        }
        if (CONFIG.debug.logInput) this.logFirstPresses(src.handedness, gp);
      }
    }

    const frame: InputFrame = {
      move,
      jump,
      toggleScanlines: this.scanlineQueued,
      toggleVignette: this.vignetteQueued,
      volumeDelta: this.volumeQueued,
    };
    this.jumpQueued = false;
    this.scanlineQueued = false;
    this.vignetteQueued = false;
    this.volumeQueued = 0;
    return frame;
  }

  /** Startup check: prints each controller's profile and whether the expected indices exist. */
  private logSources(sources: Iterable<XRInputSource>, when: string): void {
    if (!CONFIG.debug.logInput) return;
    for (const src of sources) {
      const gp = src.gamepad;
      const info = {
        when,
        handedness: src.handedness,
        profiles: src.profiles,
        mapping: gp?.mapping ?? '(no gamepad)',
        axes: gp?.axes.length ?? 0,
        buttons: gp?.buttons.length ?? 0,
      };
      console.info('[input] XR input source', info);
      if (!gp) continue;
      if (gp.mapping !== 'xr-standard') console.warn(`[input] ${src.handedness}: mapping is "${gp.mapping}", not "xr-standard"; indices may differ.`);
      if (src.handedness === 'left' && gp.axes.length <= XR_GAMEPAD_MAPPING.left.thumbstickY) {
        console.warn(`[input] left: thumbstick Y axis index ${XR_GAMEPAD_MAPPING.left.thumbstickY} not present (axes=${gp.axes.length}).`);
      }
      if (src.handedness === 'right' && gp.buttons.length <= XR_GAMEPAD_MAPPING.right.buttonA) {
        console.warn(`[input] right: A button index ${XR_GAMEPAD_MAPPING.right.buttonA} not present (buttons=${gp.buttons.length}).`);
      }
    }
  }

  /** Logs the first press of every button index, to identify the real A button if the mapping is off. */
  private logFirstPresses(hand: string, gp: Gamepad): void {
    let seen = this.loggedButtons.get(hand);
    if (!seen) {
      seen = new Set();
      this.loggedButtons.set(hand, seen);
    }
    gp.buttons.forEach((b, i) => {
      if (b.pressed && !seen.has(i)) {
        seen.add(i);
        const note = hand === 'right' && i === XR_GAMEPAD_MAPPING.right.buttonA ? ' (mapped to JUMP)' : '';
        console.info(`[input] ${hand} button ${i} pressed${note}`);
      }
    });
  }
}
