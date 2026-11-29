import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { Phase } from '../src/clock.js';
import { TimerController } from '../src/controller.js';

let t, calls, ctl;
beforeEach(() => {
  t = 0;
  calls = [];
  const bell = { ding: () => calls.push('ding'), startLoop: () => calls.push('loop'), stopLoop: () => calls.push('stop') };
  ctl = new TimerController({ name: 't', speakers: 2, durationMs: 10_000, alertsMs: [5_000] }, bell, () => t);
});

test('runs speakers in order', () => {
  ctl.start();
  assert.equal(ctl.activeIndex, 0);
  t = 5_000; ctl.tick();
  t = 10_000; ctl.tick();
  assert.deepEqual(calls, ['ding', 'loop']);
  ctl.endTurn();
  assert.deepEqual(calls, ['ding', 'loop', 'stop']);
  assert.equal(ctl.activeIndex, 1);
  assert.equal(ctl.clocks[1].phase, Phase.READY);
  ctl.endTurn();
  assert.equal(ctl.activeIndex, -1);
});

test('end turn early: no bell', () => {
  ctl.start(); t = 2_000; ctl.endTurn();
  assert.deepEqual(calls, []);
  assert.equal(ctl.activeIndex, 1);
});

test('extend in overtime stops loop', () => {
  ctl.start(); t = 10_000; ctl.tick(); t = 12_000; ctl.extend(15_000);
  assert.deepEqual(calls.filter((c) => c !== 'ding'), ['loop', 'stop']);
  assert.equal(ctl.clocks[0].phase, Phase.RUNNING);
});

test('toggle pause freezes clock', () => {
  ctl.start(); t = 1_000; ctl.togglePause(); t = 9_000; ctl.tick();
  assert.equal(ctl.clocks[0].remainingMs(t), 9_000);
});

test('close stops loop', () => {
  ctl.start(); t = 10_000; ctl.tick(); ctl.close();
  assert.equal(calls.at(-1), 'stop');
});
