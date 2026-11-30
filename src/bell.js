// Bell sounds synthesized as 48 kHz stereo s16le PCM, played raw (no ffmpeg).
import { readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { AudioPlayerStatus, StreamType, createAudioPlayer, createAudioResource } from '@discordjs/voice';

const RATE = 48_000;

/** A struck-bell tone: a few inharmonic partials with exponential decay. */
export function bellPcm(seconds = 1.2, f0 = 880) {
  const partials = [[1, 1, 3], [2, 0.5, 4], [2.76, 0.35, 6], [5.4, 0.2, 9]]; // [ratio, gain, decay/s]
  const n = Math.floor(seconds * RATE);
  const buf = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    let v = 0;
    for (const [r, g, d] of partials) v += g * Math.exp(-d * t) * Math.sin(2 * Math.PI * f0 * r * t);
    const attack = Math.min(1, t / 0.005); // 5 ms ramp avoids a click
    const s = Math.round(Math.max(-1, Math.min(1, (v / 2.05) * attack * 0.8)) * 32767);
    buf.writeInt16LE(s, i * 4);
    buf.writeInt16LE(s, i * 4 + 2);
  }
  return buf;
}

/**
 * The phone app's ding: Android's ToneGenerator TONE_CDMA_ALERT_CALL_GUARD (1319 Hz, 125 ms on / 125 ms off, 3 times),
 * plus the overtones a phone speaker adds, measured from a recording and brightened (see DECISIONS.md).
 */
export function callGuardPcm() {
  const harmonics = [[1, 0], [2, -16], [3, -11], [4, -22], [5, -20], [6, -28], [7, -30]]; // [multiple of 1319 Hz, dB]
  const on = 0.125 * RATE, period = 0.25 * RATE, ramp = 0.003 * RATE; // ramp avoids clicks at each edge
  const n = 3 * period;
  const wave = new Float64Array(n);
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const k = i % period;
    if (k >= on) continue;
    const env = Math.min(1, k / ramp, (on - k) / ramp);
    for (const [h, db] of harmonics) wave[i] += 10 ** (db / 20) * Math.sin((2 * Math.PI * 1319 * h * i) / RATE);
    wave[i] *= env;
    peak = Math.max(peak, Math.abs(wave[i]));
  }
  const buf = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    const s = Math.round((wave[i] / peak) * 0.89 * 32767); // -1 dBFS peak, same as the alarm
    buf.writeInt16LE(s, i * 4);
    buf.writeInt16LE(s, i * 4 + 2);
  }
  return buf;
}

const DING = callGuardPcm();
/** Time-up loop: sounds/timeup.pcm (48 kHz stereo s16le) when present, else one synthesized strike per 0.8 s. */
function loadLoop() {
  try {
    const pcm = readFileSync(new URL('../sounds/timeup.pcm', import.meta.url));
    return pcm.subarray(0, pcm.length - (pcm.length % 4)); // whole frames, so repeats stay gapless and in phase
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
    return bellPcm(0.8);
  }
}

const LOOP = loadLoop();

/** BellPort backed by a voice AudioPlayer. */
export class VoiceBell {
  constructor() {
    this.player = createAudioPlayer();
    this.looping = false;
    this.player.on('error', (e) => console.error('Audio error:', e.message));
  }

  #play(stream) {
    this.player.play(createAudioResource(stream, { inputType: StreamType.Raw }));
  }

  ding() {
    if (!this.looping) this.#play(Readable.from([DING]));
  }

  startLoop() {
    this.looping = true;
    const self = this;
    this.#play(Readable.from((function* () { while (self.looping) yield LOOP; })()));
  }

  stopLoop() {
    if (!this.looping) return;
    this.looping = false;
    if (this.player.state.status !== AudioPlayerStatus.Idle) this.player.stop(true);
  }
}
