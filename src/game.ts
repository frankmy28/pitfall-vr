// Game states and rules: start -> playing -> dead (respawn) / finished.

import { CONFIG } from './config';
import type { AudioEngine } from './audio';
import { Crocodile, RollingLog, crocBitesPlayer, logHitsPlayer } from './hazards';
import type { InputFrame } from './input';
import { formatTime, padNumber, pendulumAngularVelocity, withinPickup } from './physics';
import { createPlayer, hasFallenTooDeep, updatePlayer, type PlayerEnv, type PlayerState } from './player';
import type { World } from './world';

export type GameState = 'start' | 'playing' | 'dead' | 'finished';
export type DeathReason = 'pit' | 'water' | 'log' | 'croc';

const DEATH_TEXT: Record<DeathReason, string> = {
  pit: 'YOU FELL INTO THE PIT',
  water: 'SPLASH! INTO THE SWAMP',
  log: 'HIT BY THE LOG',
  croc: 'SNAP! THE CROC GOT YOU',
};

export class Game {
  state: GameState = 'start';
  player: PlayerState = createPlayer();
  score = 0;
  timeLeft: number = CONFIG.game.timerSeconds;
  /** Clock that drives vines and animations; runs in every state. */
  time = 0;
  deaths = 0;
  private stateTimer = 0;
  private message: string[] = ['JUNGLE RUN', 'PRESS JUMP TO START'];
  private lastVineDir = 0;
  readonly logs: RollingLog[];
  readonly crocs: Crocodile[];
  private readonly env: PlayerEnv;

  constructor(
    private readonly world: World,
    private readonly audio: AudioEngine,
  ) {
    this.logs = world.level.logs.map((d) => new RollingLog(d, world.scene));
    this.crocs = world.level.swamps.map((d) => new Crocodile(d, world.scene, world.level.trackWidth));
    this.world.billboards.push(...this.logs.map((l) => l.billboard), ...this.crocs.map((c) => c.billboard));
    this.env = {
      length: world.level.length,
      surfaceAt: (x) => world.surfaceAt(x),
      vineCount: world.level.vines.length,
      vineTip: (i) => world.vineTip(i, this.time),
    };
  }

  update(dt: number, input: InputFrame): void {
    this.time += dt;
    for (const log of this.logs) log.update(dt);
    for (const croc of this.crocs) {
      if (croc.update(dt, this.player.x) && Math.abs(this.player.x - croc.def.crocX) < 8) this.audio.play('crocSnap');
    }

    switch (this.state) {
      case 'start':
        if (input.jump) {
          this.state = 'playing';
          this.audio.play('start');
        }
        break;
      case 'playing':
        this.updatePlaying(dt, input);
        break;
      case 'dead':
        // Let a fall play out, but ignore input.
        updatePlayer(this.player, { move: 0, jump: false }, dt, this.env);
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) this.respawn();
        break;
      case 'finished':
        this.stateTimer -= dt;
        if (this.stateTimer <= 0 && input.jump) this.restart();
        break;
    }
  }

  hudLines(): string[] {
    const top = `SCORE ${padNumber(this.score, 6)}   TIME ${formatTime(this.timeLeft)}`;
    if (this.state === 'playing') return [top, '', ''];
    return [top, ...this.message];
  }

  private updatePlaying(dt: number, input: InputFrame): void {
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.finish(['TIME UP', 'PRESS JUMP TO PLAY AGAIN']);
      return;
    }

    const p = this.player;
    const ev = updatePlayer(p, { move: input.move, jump: input.jump }, dt, this.env);
    if (ev.jumped) this.audio.play('jump');
    if (ev.landed) this.audio.play('land');
    if (ev.grabbedVine || ev.releasedVine) this.audio.play('vinePulse');
    if (ev.startedFalling) this.audio.play('fall');

    // Short pulse each time the vine changes swing direction while the player hangs on it.
    if (p.mode === 'vine') {
      const v = this.world.level.vines[p.vineIndex];
      const dir = Math.sign(pendulumAngularVelocity(this.time, v.amplitude, v.period, v.phase));
      if (this.lastVineDir !== 0 && dir !== this.lastVineDir) this.audio.play('vinePulse');
      this.lastVineDir = dir;
    } else {
      this.lastVineDir = 0;
    }

    for (const t of this.world.treasures) {
      if (!t.collected && withinPickup(p.x, p.y, t.def.x, 0.5, 1.2)) {
        t.setCollected(true);
        this.score += t.def.points;
        this.audio.play('treasure');
      }
    }

    for (const log of this.logs) {
      if (logHitsPlayer(log.state, log.def, p)) return this.die('log');
    }
    for (const croc of this.crocs) {
      if (crocBitesPlayer(croc.state, croc.def, p)) return this.die('croc');
    }
    if (hasFallenTooDeep(p)) return this.die(this.world.surfaceAt(p.x) === 'water' ? 'water' : 'pit');

    if (p.mode === 'ground' && p.x >= this.world.level.finishX) {
      this.audio.play('finish');
      this.finish(['YOU MADE IT!', 'PRESS JUMP TO PLAY AGAIN']);
    }
  }

  private die(reason: DeathReason): void {
    this.state = 'dead';
    this.deaths++;
    this.stateTimer = CONFIG.game.deathPause;
    this.message = [DEATH_TEXT[reason], 'BACK TO THE START...'];
    if (reason === 'log') this.audio.play('logHit');
    if (reason === 'croc') this.audio.play('crocSnap');
  }

  private finish(message: string[]): void {
    this.state = 'finished';
    this.stateTimer = CONFIG.game.finishPause;
    this.message = message;
  }

  /** Back to the scene start after a death; score, timer and collected treasures are kept. */
  private respawn(): void {
    this.player = createPlayer();
    for (const log of this.logs) log.reset();
    for (const croc of this.crocs) croc.reset();
    this.state = 'playing';
  }

  private restart(): void {
    this.respawn();
    this.score = 0;
    this.deaths = 0;
    this.timeLeft = CONFIG.game.timerSeconds;
    this.world.resetTreasures();
    this.audio.play('start');
  }
}
