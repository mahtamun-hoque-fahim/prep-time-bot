// Decodes an audio file to 48 kHz stereo s16le with headless Chrome (no ffmpeg). Usage: node scripts/decode-sound.js in.ogg sounds/timeup.pcm (set CHROME to the browser path off Windows)
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const [inFile, outFile] = process.argv.slice(2);
const chrome = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  ['--headless', '--disable-gpu', '--remote-debugging-port=9333', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'decode-'))}`, 'about:blank']);
let list;
for (let i = 0; i < 50 && !list; i++) { await new Promise((r) => setTimeout(r, 200)); list = await fetch('http://127.0.0.1:9333/json').then((r) => r.json()).catch(() => null); }
const ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
const b64 = readFileSync(inFile).toString('base64');
const expr = `(async()=>{const b=Uint8Array.from(atob("${b64}"),c=>c.charCodeAt(0)).buffer;
const src=await new OfflineAudioContext(1,1,48000).decodeAudioData(b);
const ctx=new OfflineAudioContext(2,Math.ceil(src.duration*48000),48000);
const n=ctx.createBufferSource();n.buffer=src;n.connect(ctx.destination);n.start();const r=await ctx.startRendering();
const L=r.getChannelData(0),R=r.getChannelData(1),o=new Int16Array(L.length*2);
for(let i=0;i<L.length;i++){o[2*i]=Math.round(Math.max(-1,Math.min(1,L[i]))*32767);o[2*i+1]=Math.round(Math.max(-1,Math.min(1,R[i]))*32767);}
let s='';const u=new Uint8Array(o.buffer);for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));
return JSON.stringify({rate:src.sampleRate,ch:src.numberOfChannels,dur:src.duration,pcm:btoa(s)});})()`;
ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, awaitPromise: true, returnByValue: true } }));
const msg = await new Promise((r) => ws.addEventListener('message', (e) => r(JSON.parse(e.data)), { once: true }));
ws.close(); chrome.kill();
if (msg.result?.exceptionDetails) throw new Error(JSON.stringify(msg.result.exceptionDetails));
const res = JSON.parse(msg.result.result.value);
writeFileSync(outFile, Buffer.from(res.pcm, 'base64'));
console.log(`source ${res.rate} Hz, ${res.ch} ch, ${res.dur.toFixed(3)} s -> ${outFile}`);
