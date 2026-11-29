import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clockFor, parseTime, parseTimes, validate } from '../src/template.js';

const ok = { id: '1', name: 'BP', speakers: 3, durationMs: 420_000, alertsMs: [60_000, 360_000] };

test('validate accepts good', () => {
  assert.equal(validate(ok), null);
  assert.equal(validate({ ...ok, speakers: 1, alertsMs: [] }), null);
});

test('validate rejects bad input', () => {
  for (const t of [
    { ...ok, name: ' ' }, { ...ok, speakers: 0 }, { ...ok, speakers: 21 }, { ...ok, durationMs: 0 },
    { ...ok, alertsMs: [0] }, { ...ok, alertsMs: [420_000] }, { ...ok, alertsMs: [500_000] },
    { ...ok, alertsMs: [60_000, 60_000] }, { ...ok, durationMs: NaN }, { ...ok, alertsMs: [NaN] },
  ]) assert.notEqual(validate(t), null, `should reject ${JSON.stringify(t)}`);
});

test('clock sorts alerts', () => {
  assert.deepEqual(clockFor({ ...ok, alertsMs: [2, 1] }).alertsMs, [1, 2]);
});

test('parse times', () => {
  assert.equal(parseTime('90'), 90_000);
  assert.equal(parseTime('7:00'), 420_000);
  assert.equal(parseTime('1:30:00'), 5_400_000);
  assert.ok(Number.isNaN(parseTime('7m')));
  assert.deepEqual(parseTimes('1:00, 6:00'), [60_000, 360_000]);
  assert.deepEqual(parseTimes(''), []);
});
