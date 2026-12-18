// Central tuning values. Distances are metres, times are seconds.
// The world is a single line: "track x" grows forward, world z = -x.

export const CONFIG = {
  player: {
    /** Max run speed. The original runner crosses a screen in roughly 4–5 s; ~3 m/s feels similar at VR scale. */
    maxSpeed: 3.0,
    /** Linear acceleration / deceleration used to ease speed in and out (comfort). */
    accel: 9.0,
    /** Peak jump height of the feet. */
    jumpHeight: 0.9,
    /** Total air time of a standing jump. */
    jumpDuration: 0.8,
    /** Half-length of the player's collision box along the track. */
    radius: 0.25,
    /** Feet below this height (relative to ground) count as "fell in". */
    fallDeathDepth: -1.0,
  },
  vine: {
    /** Max horizontal distance between player and vine tip to grab it. */
    grabRadiusX: 0.6,
    /** How far above the feet the vine tip may be and still be reached (arm reach). */
    grabReach: 1.6,
    /** Upward speed added when letting go, so the release feels like a hop. */
    releaseHop: 1.5,
    /** Seconds after release before the same or another vine can be grabbed again. */
    regrabCooldown: 0.6,
  },
  camera: {
    /** Eye height above the feet in desktop mode. */
    desktopHeight: 1.6,
    /** Desktop camera looks slightly down so the ground and shadow are readable. */
    desktopPitchDeg: -18,
    /**
     * Added to the tracked head height in VR ('local-floor' space).
     * 0 for standing play; ~0.5 for seated play so the eye level matches a standing runner.
     */
    vrHeightOffset: 0.0,
    fov: 70,
  },
  comfort: {
    /** Darken the peripheral view while moving (VR and desktop). Toggle at runtime with V. */
    vignette: true,
    /** Max vignette coverage at full speed, 0..1. */
    vignetteStrength: 0.85,
  },
  visual: {
    /** Optional scanline effect, applied before palette quantisation. Toggle with K. */
    scanlines: false,
    /** Off for crisp pixels; turn on if edge shimmer bothers you in the headset. */
    antialias: false,
    /**
     * Desktop only: draw the player shadow this far ahead of the feet so it is visible
     * without looking straight down. In VR the shadow sits exactly beneath the head.
     */
    desktopShadowForward: 1.5,
    /** Resolution of the RGB -> palette lookup table (per channel). */
    paletteLutSize: 64,
  },
  game: {
    /** The original gives 20 minutes; the prototype uses 3 to keep test runs short. */
    timerSeconds: 180,
    /** Pause after a death before respawning at the start of the scene. */
    deathPause: 1.5,
    /** Pause on the finished screen before jump restarts. */
    finishPause: 1.5,
  },
  audio: {
    masterVolume: 0.4,
  },
  input: {
    /** Thumbstick deadzone, 0..1. */
    deadzone: 0.2,
  },
  debug: {
    /** Log XR input sources, their mapping and first presses of each button index. */
    logInput: true,
  },
} as const;

/** Values that can be changed at runtime (key toggles). */
export const runtimeSettings = {
  scanlines: CONFIG.visual.scanlines as boolean,
  vignette: CONFIG.comfort.vignette as boolean,
  masterVolume: CONFIG.audio.masterVolume as number,
};
