// Minimal chiptune sound effects with the WebAudio API: square / triangle oscillators with
// short pitch and volume envelopes. One master gain node controls the overall volume.

import { runtimeSettings } from './config';

type Wave = 'square' | 'triangle';

interface ToneSpec {
  wave: Wave;
  from: number;
  to: number;
  duration: number;
  volume?: number;
  delay?: number;
}

export type SoundName = 'jump' | 'land' | 'treasure' | 'fall' | 'logHit' | 'crocSnap' | 'vinePulse' | 'start' | 'finish';

const SOUNDS: Record<SoundName, ToneSpec[]> = {
  jump: [{ wave: 'square', from: 280, to: 620, duration: 0.12, volume: 0.5 }],
  land: [{ wave: 'triangle', from: 140, to: 70, duration: 0.07, volume: 0.8 }],
  treasure: [
    { wave: 'square', from: 660, to: 660, duration: 0.06, volume: 0.4 },
    { wave: 'square', from: 880, to: 880, duration: 0.06, volume: 0.4, delay: 0.07 },
    { wave: 'square', from: 1320, to: 1320, duration: 0.1, volume: 0.4, delay: 0.14 },
  ],
  fall: [{ wave: 'square', from: 700, to: 60, duration: 0.9, volume: 0.45 }],
  logHit: [
    { wave: 'triangle', from: 110, to: 40, duration: 0.3, volume: 1.0 },
    { wave: 'square', from: 90, to: 50, duration: 0.15, volume: 0.3 },
  ],
  crocSnap: [
    { wave: 'square', from: 220, to: 120, duration: 0.04, volume: 0.6 },
    { wave: 'square', from: 180, to: 90, duration: 0.05, volume: 0.6, delay: 0.06 },
  ],
  vinePulse: [{ wave: 'triangle', from: 330, to: 300, duration: 0.05, volume: 0.6 }],
  start: [
    { wave: 'square', from: 440, to: 440, duration: 0.08, volume: 0.35 },
    { wave: 'square', from: 660, to: 660, duration: 0.12, volume: 0.35, delay: 0.09 },
  ],
  finish: [
    { wave: 'square', from: 523, to: 523, duration: 0.1, volume: 0.35 },
    { wave: 'square', from: 659, to: 659, duration: 0.1, volume: 0.35, delay: 0.11 },
    { wave: 'square', from: 784, to: 784, duration: 0.25, volume: 0.35, delay: 0.22 },
  ],
};

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;

  /** Must be called from a user gesture (key press, click, Enter VR) to satisfy autoplay rules. */
  unlock(): void {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.applyVolume();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  applyVolume(): void {
    if (this.master) this.master.gain.value = runtimeSettings.masterVolume;
  }

  changeVolume(delta: number): void {
    runtimeSettings.masterVolume = Math.round(Math.min(1, Math.max(0, runtimeSettings.masterVolume + delta)) * 10) / 10;
    this.applyVolume();
  }

  play(name: SoundName): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master || ctx.state !== 'running') return;
    for (const t of SOUNDS[name]) {
      const start = ctx.currentTime + (t.delay ?? 0);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = t.wave;
      osc.frequency.setValueAtTime(t.from, start);
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, t.to), start + t.duration);
      const vol = (t.volume ?? 0.5) * 0.4;
      gain.gain.setValueAtTime(vol, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + t.duration);
      osc.connect(gain).connect(master);
      osc.start(start);
      osc.stop(start + t.duration + 0.02);
    }
  }
}
