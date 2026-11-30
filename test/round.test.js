import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SpeakerClock } from '../src/clock.js';
import { liveDeadline } from '../src/round.js';

const c = new SpeakerClock({ durationMs: 60_000, alertsMs: [] });

test('live deadline: time-up moment while running, fixed across refreshes', () => {
  const k = c.start(1_000_000);
  assert.equal(liveDeadline(k, 1_000_000), ' · time up <t:1060:R>');
  assert.equal(liveDeadline(k, 1_030_400), ' · time up <t:1060:R>');
});

test('live deadline: kept in overtime, hidden when ready, paused or done', () => {
  const over = c.start(0).tick(60_000)[0];
  assert.equal(liveDeadline(over, 75_000), ' · time up <t:60:R>');
  assert.equal(liveDeadline(c, 0), '');
  assert.equal(liveDeadline(c.start(0).pause(5_000), 9_000), '');
  assert.equal(liveDeadline(c.start(0).end(5_000), 9_000), '');
});

test('live deadline: moves when time is extended', () => {
  assert.equal(liveDeadline(c.start(0).extend(10_000, 30_000), 10_000), ' · time up <t:90:R>');
});
