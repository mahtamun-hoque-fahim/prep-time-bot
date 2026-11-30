import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { callGuardPcm } from '../src/bell.js';

const R = 48000;
const left = (buf, i) => buf.readInt16LE(i * 4);

test('ding: three 125 ms beeps of 1319 Hz, 125 ms apart, peak -1 dBFS', () => {
  const b = callGuardPcm();
  assert.equal(b.length, 0.75 * R * 4);
  let peak = 0;
  for (let i = 0; i < b.length / 4; i++) peak = Math.max(peak, Math.abs(left(b, i)));
  assert.ok(Math.abs(peak - 0.89 * 32767) <= 1);
  for (const t of [0.19, 0.44, 0.7]) assert.equal(left(b, Math.round(t * R)), 0); // gaps are silent
  let crossings = 0; // fundamental pitch from rising zero crossings over the first beep
  for (let i = 1; i < 0.125 * R; i++) if (left(b, i - 1) < 0 && left(b, i) >= 0) crossings++;
  assert.ok(Math.abs(crossings / 0.125 - 1319) < 20, `pitch ${crossings / 0.125}`);
});

test('rebuild-alarm: same length, stereo frames, peak at most -1 dBFS', () => {
  const dir = mkdtempSync(join(tmpdir(), 'alarm-'));
  const n = R / 2, src = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    const v = Math.round(8000 * (Math.sin((2 * Math.PI * 5470 * i) / R) + 0.5 * Math.sin((2 * Math.PI * 2179 * i) / R)));
    src.writeInt16LE(v, i * 4);
    src.writeInt16LE(v, i * 4 + 2);
  }
  writeFileSync(join(dir, 'in.pcm'), src);
  execFileSync(process.execPath, ['scripts/rebuild-alarm.js', join(dir, 'in.pcm'), join(dir, 'out.pcm')]);
  const out = readFileSync(join(dir, 'out.pcm'));
  assert.equal(out.length, src.length);
  let peak = 0;
  for (let i = 0; i < n; i++) {
    assert.equal(out.readInt16LE(i * 4), out.readInt16LE(i * 4 + 2));
    peak = Math.max(peak, Math.abs(left(out, i)));
  }
  assert.ok(peak > 0 && peak <= Math.ceil(0.89 * 32767));
});
