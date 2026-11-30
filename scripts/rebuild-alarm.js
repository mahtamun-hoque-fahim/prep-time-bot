// Rebuilds the time-up alarm from a decoded alarm recording: traces each ring of the bell, re-creates it with clean
// tones, then shapes it like a phone speaker, sharp and loud. Why each number is what it is: DECISIONS.md, "Sounds".
// Usage:
//   node scripts/decode-sound.js AlarmClock.ogg sounds/alarm-original.pcm
//   node scripts/rebuild-alarm.js sounds/alarm-original.pcm sounds/timeup.pcm
import { readFileSync, writeFileSync } from 'node:fs';

const R = 48000;
const [inFile, outFile] = process.argv.slice(2);
if (!inFile || !outFile) {
  console.error('Usage: node scripts/rebuild-alarm.js <in.pcm> <out.pcm>  (48 kHz stereo s16le, from decode-sound.js)');
  process.exit(1);
}
const b = readFileSync(inFile), n = b.length / 4, x = new Float64Array(n);
for (let i = 0; i < n; i++) x[i] = b.readInt16LE(i * 4) / 32768;

// 1. Trace each bell ring (Hz) and re-create it as a clean tone, keeping its loudness and pitch wobble (the rattle).
//    Gains (dB) follow the phone speaker measured from recordings, plus extra 4146 Hz and 9627 Hz for sharpness.
const rings = [[2179, 14], [2791, 20], [4146, 10], [5470, 0], [9627, 3]];
const W = Math.round(R * 0.003); // 3 ms moving average, applied twice: keeps the ±45-60 Hz rattle sidebands
const smooth = (a) => { const o = new Float64Array(a.length); let s = 0; for (let i = 0; i < a.length; i++) { s += a[i] - (i >= W ? a[i - W] : 0); o[i] = s / W; } return o; };
const out = new Float64Array(n);
for (const [f, g] of rings) {
  const w = (2 * Math.PI * f) / R, re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0; i < n; i++) { re[i] = x[i] * Math.cos(w * i); im[i] = -x[i] * Math.sin(w * i); }
  const r2 = smooth(smooth(re)), i2 = smooth(smooth(im)), gain = 2 * 10 ** (g / 20), lag = W - 1; // lag undoes the filters' delay
  for (let i = 0; i < n; i++) { const j = Math.min(n - 1, i + lag); out[i] += gain * (r2[j] * Math.cos(w * i) - i2[j] * Math.sin(w * i)); }
}

// 2. Light, lopsided speaker distortion: adds the 0.6-1.6 kHz body a phone speaker gives (e.g. 2791-2179 = 612 Hz).
let pk0 = 0; for (const v of out) pk0 = Math.max(pk0, Math.abs(v));
for (let i = 0; i < n; i++) { const v = out[i] / pk0; out[i] = Math.tanh(2 * (v + v * v)) / Math.tanh(2); }
let dc = 0; for (let i = 0; i < n; i++) { dc += (out[i] - dc) * 0.0008; out[i] -= dc; } // remove the offset that part adds

// 3. Tone shaping (RBJ peaking biquads). The first pass warms each filter on the loop's end so the loop point stays seamless.
const biquad = ([b0, b1, b2, a0, a1, a2]) => {
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) {
    const xi = out[i], y = (b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = xi; y2 = y1; y1 = y;
    if (pass) out[i] = y;
  }
};
const peak = (f, q, gdb) => { const w = (2 * Math.PI * f) / R, al = Math.sin(w) / (2 * q), c = Math.cos(w), A = 10 ** (gdb / 40); return [1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A]; };
biquad(peak(3500, 1.0, 6)); // the ear's most sensitive band: urgency
biquad(peak(8200, 1.5, -15)); // distortion tones pile up here (e.g. 2791+5470 = 8261 Hz)

// 4. Soft limiter: about 10 dB louder than the original, peaks at -1 dBFS, no hard clipping.
let pk = 0; for (const v of out) pk = Math.max(pk, Math.abs(v));
const L = 4, pcm = Buffer.alloc(n * 4);
for (let i = 0; i < n; i++) {
  const s = Math.round((Math.tanh((L * out[i]) / pk) / Math.tanh(L)) * 0.89 * 32767);
  pcm.writeInt16LE(s, i * 4);
  pcm.writeInt16LE(s, i * 4 + 2);
}
writeFileSync(outFile, pcm);
console.log(`Wrote ${outFile} (${(n / R).toFixed(3)} s)`);
