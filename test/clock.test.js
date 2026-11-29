import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ClockEvent, Phase, SpeakerClock, formatClock } from '../src/clock.js';

const c = new SpeakerClock({ durationMs: 10_000, alertsMs: [5_000, 7_000] });

test('format', () => {
  assert.equal(formatClock(600_000), '00:10:00');
  assert.equal(formatClock(1), '00:00:01');
  assert.equal(formatClock(0), '00:00:00');
  assert.equal(formatClock(-12_400), '+00:00:12');
  assert.equal(formatClock(3_600_000), '01:00:00');
});

test('alerts fire once in order', () => {
  let k = c.start(0);
  assert.equal(k.tick(4_999)[1], null);
  let ev;
  [k, ev] = k.tick(5_000); assert.equal(ev, ClockEvent.ALERT);
  [k, ev] = k.tick(5_100); assert.equal(ev, null);
  [k, ev] = k.tick(7_000); assert.equal(ev, ClockEvent.ALERT);
  const [end, last] = k.tick(10_000);
  assert.equal(last, ClockEvent.TIME_UP);
  assert.equal(end.phase, Phase.OVERTIME);
  assert.equal(end.remainingMs(12_000), -2_000);
});

test('pause does not count and alert fires once after resume', () => {
  const k = c.start(0).pause(4_000).resume(9_000); // 5 s paused
  assert.equal(k.elapsedMs(9_000), 4_000);
  assert.equal(k.tick(9_500)[1], null); // 4.5 s spoken
  assert.equal(k.tick(10_000)[1], ClockEvent.ALERT); // 5 s spoken
});

test('late tick crossing alerts and end reports only time up', () => {
  const [k, ev] = c.start(0).tick(11_000);
  assert.equal(ev, ClockEvent.TIME_UP);
  assert.equal(k.tick(12_000)[1], null);
});

test('late tick crossing two alerts reports one alert', () => {
  const [k, ev] = c.start(0).tick(8_000);
  assert.equal(ev, ClockEvent.ALERT);
  assert.equal(k.tick(8_100)[1], null);
});

test('extend while running adds to duration', () => {
  assert.equal(c.start(0).extend(1_000, 15_000).durationMs, 25_000);
});

test('extend in overtime restarts from tap', () => {
  const over = c.start(0).tick(10_000)[0];
  const k = over.extend(13_000, 30_000); // 3 s over when extended
  assert.equal(k.phase, Phase.RUNNING);
  assert.equal(k.remainingMs(13_000), 30_000);
  assert.equal(k.tick(20_000)[1], null); // no old alert re-rings
  assert.equal(k.tick(43_000)[1], ClockEvent.TIME_UP);
});

test('end freezes time', () => {
  const k = c.start(0).end(3_000);
  assert.equal(k.phase, Phase.DONE);
  assert.equal(k.elapsedMs(99_000), 3_000);
});

test('invalid transitions are no-ops', () => {
  assert.equal(c.pause(0), c);
  assert.equal(c.tick(0)[0], c);
});
