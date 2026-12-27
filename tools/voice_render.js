// Says words with the Globe's voice and hands over the samples, for tools/voice_check.py:
//   echo '[["zoobao", "speaker", "family", {"pitch": 120}]]' | deno run -A tools/voice_render.js > out
// out: the length of the list as four bytes, the list (JSON), then all samples as 32-bit floats
import { load } from './harness.js';
await load('js/corner.js', 'exhibits/globe/voice.js');
const list = JSON.parse(await new Response(Deno.stdin.readable).text()), parts = [], notes = []; let n = 0;
for (const [word, id, family, more] of list) { const r = Voice.render(word, { ...Voice.who(id, family || 'family'), ...(more || {}) }); parts.push(r.data); notes.push({ word, id, at: n, n: r.data.length, rate: r.rate, marks: r.marks }); n += r.data.length; }
const head = new TextEncoder().encode(JSON.stringify(notes)), out = new Uint8Array(4 + head.length + n * 4), all = new Float32Array(n); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
new DataView(out.buffer).setUint32(0, head.length, true); out.set(head, 4); out.set(new Uint8Array(all.buffer), 4 + head.length);
for (let i = 0; i < out.length;) i += await Deno.stdout.write(out.subarray(i));
