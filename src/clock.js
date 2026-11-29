// Port of app/src/main/java/com/preptime/model/SpeakerClock.kt.
export const Phase = Object.freeze({ READY: 'READY', RUNNING: 'RUNNING', PAUSED: 'PAUSED', OVERTIME: 'OVERTIME', DONE: 'DONE' });
export const ClockEvent = Object.freeze({ ALERT: 'ALERT', TIME_UP: 'TIME_UP' });

/** One speaker's countdown. Immutable: every call takes the current time, so it is testable and drift-free. */
export class SpeakerClock {
  constructor({ durationMs, alertsMs, phase = Phase.READY, baseElapsedMs = 0, runningSince = 0, nextAlert = 0 }) {
    Object.assign(this, { durationMs, alertsMs, phase, baseElapsedMs, runningSince, nextAlert });
    Object.freeze(this);
  }

  copy(changes) { return new SpeakerClock({ ...this, ...changes }); }

  get ticking() { return this.phase === Phase.RUNNING || this.phase === Phase.OVERTIME; }

  elapsedMs(now) { return this.baseElapsedMs + (this.ticking ? now - this.runningSince : 0); }

  remainingMs(now) { return this.durationMs - this.elapsedMs(now); }

  start(now) { return this.phase === Phase.READY ? this.copy({ phase: Phase.RUNNING, runningSince: now }) : this; }

  pause(now) {
    return this.phase === Phase.RUNNING ? this.copy({ phase: Phase.PAUSED, baseElapsedMs: this.elapsedMs(now) }) : this;
  }

  resume(now) { return this.phase === Phase.PAUSED ? this.copy({ phase: Phase.RUNNING, runningSince: now }) : this; }

  end(now) { return this.phase === Phase.DONE ? this : this.copy({ phase: Phase.DONE, baseElapsedMs: this.elapsedMs(now) }); }

  extend(now, ms) {
    switch (this.phase) {
      case Phase.RUNNING:
      case Phase.PAUSED:
        return this.copy({ durationMs: this.durationMs + ms });
      // Overtime already used is not deducted: the extension starts from the tap.
      case Phase.OVERTIME:
        return this.copy({ durationMs: this.elapsedMs(now) + ms, phase: Phase.RUNNING });
      default:
        return this;
    }
  }

  /** Advances alerts; a late tick that crosses several moments reports one event, and time up wins. */
  tick(now) {
    if (this.phase !== Phase.RUNNING) return [this, null];
    const e = this.elapsedMs(now);
    let n = this.nextAlert;
    while (n < this.alertsMs.length && this.alertsMs[n] <= e) n++;
    if (e >= this.durationMs) return [this.copy({ phase: Phase.OVERTIME, nextAlert: n }), ClockEvent.TIME_UP];
    return [this.copy({ nextAlert: n }), n > this.nextAlert ? ClockEvent.ALERT : null];
  }
}

const pad = (n) => String(n).padStart(2, '0');

/** `HH:MM:SS`, seconds rounded up while counting down; `+HH:MM:SS` for overtime. */
export function formatClock(ms) {
  const s = ms >= 0 ? Math.floor((ms + 999) / 1000) : Math.floor(-ms / 1000);
  return `${ms < 0 ? '+' : ''}${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
}
