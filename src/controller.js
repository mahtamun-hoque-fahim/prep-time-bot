// Port of app/src/main/java/com/preptime/timer/TimerController.kt.
import { ClockEvent, Phase } from './clock.js';
import { clockFor } from './template.js';

/**
 * Runs a template's speakers in order. Only the first speaker not yet done can be controlled.
 * `bell` has ding(), startLoop(), stopLoop().
 */
export class TimerController {
  constructor(template, bell, now = Date.now) {
    this.clocks = Array.from({ length: template.speakers }, () => clockFor(template));
    this.bell = bell;
    this.now = now;
  }

  get activeIndex() { return this.clocks.findIndex((c) => c.phase !== Phase.DONE); }

  get active() { return this.clocks[this.activeIndex] ?? null; }

  get isLive() { return [Phase.RUNNING, Phase.PAUSED, Phase.OVERTIME].includes(this.active?.phase); }

  start() { this.#update((c) => c.start(this.now())); }

  togglePause() { this.#update((c) => (c.phase === Phase.PAUSED ? c.resume(this.now()) : c.pause(this.now()))); }

  extend(ms) {
    this.#stopLoopIfOvertime();
    this.#update((c) => c.extend(this.now(), ms));
  }

  endTurn() {
    this.#stopLoopIfOvertime();
    this.#update((c) => c.end(this.now()));
  }

  tick() {
    const c = this.active;
    if (!c) return;
    const [next, event] = c.tick(this.now());
    if (next !== c) this.#update(() => next);
    if (event === ClockEvent.ALERT) this.bell.ding();
    else if (event === ClockEvent.TIME_UP) this.bell.startLoop();
  }

  close() { this.bell.stopLoop(); }

  #stopLoopIfOvertime() {
    if (this.active?.phase === Phase.OVERTIME) this.bell.stopLoop();
  }

  #update(f) {
    const i = this.activeIndex;
    if (i < 0) return;
    this.clocks = this.clocks.map((c, j) => (j === i ? f(c) : c));
  }
}
