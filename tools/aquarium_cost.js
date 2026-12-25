// What does a frame of the tank cost to draw, and has the picture changed? deno run -A tools/aquarium_cost.js [commit, or HEAD] [folder for pictures]
// Draws three empty tanks with today's tank.js and with the one from an earlier commit, by turns in the same browser, without a graphics card.
import { open, sleep } from './look.js';
const rev = Deno.args[0] || 'HEAD', dir = Deno.args[1], git = await new Deno.Command('git', { args: ['show', `${rev}:exhibits/aquarium/tank.js`], cwd: new URL('..', import.meta.url).pathname }).output();
if (!git.success) { console.log(new TextDecoder().decode(git.stderr)); Deno.exit(1); }
const before = new TextDecoder().decode(git.stdout), b = await open();
for (const [seed, bio] of [['fern', 'planted'], ['root', 'blackwater'], ['otter', 'stream']]) {
  const p = await b.page('exhibits/aquarium/index.html', { w: 1500, h: 950 }); await sleep(500);
  await p.run(`window.requestAnimationFrame = () => 0; aquarium.newTank('${seed}', '${bio}'); aquarium.step(5); window.NOW = window.Tank; 1`);
  await p.run(before + '; window.BEFORE = window.Tank; window.Tank = window.NOW; 1');
  const r = await p.run(`(() => { const T = aquarium.T, tank = document.getElementById('tank'), d = tank.width / tank.clientWidth, out = {}, pics = {};
    // the median would do, but whatever else the computer is doing only ever makes it slower: a little below it
    const time = (g, f, n = 21) => { const a = []; for (let k = 0; k < n; k++) { const t0 = performance.now(); f(); g.getImageData(0, 0, 1, 1); a.push(performance.now() - t0); } a.sort((x, y) => x - y); return +a[Math.floor(n / 3)].toFixed(1); };
    for (const [name, K] of [['before', BEFORE], ['now', NOW], ['before', BEFORE], ['now', NOW]]) {
      const s = new K.Scene(), c = document.createElement('canvas'), g = c.getContext('2d'); let t = 100; c.width = tank.width; c.height = tank.height; s.resize(T, tank.clientWidth, tank.clientHeight, d); g.setTransform(d, 0, 0, d, 0, 0);
      const frame = l => { t += 0.017; s.draw(g, T, t, l, []); s.drawOver(g, T, t, l); }, r = { day: time(g, () => frame(1)), night: time(g, () => frame(0)) };
      T.layout.plants.forEach((q, i) => { if (q.kind !== 'float') r[q.kind] = (r[q.kind] || 0) + time(g, () => { t += 0.017; s.drawPlant(g, T, i, t); }, 9); });
      const o = out[name] = out[name] || r; for (const k in r) o[k] = Math.min(o[k], r[k]);
      t = 200; s.draw(g, T, t, 1, []); s.drawOver(g, T, t, 1); pics[name] = c;
    }
    const [A, B] = ['before', 'now'].map(k => pics[k].getContext('2d').getImageData(0, 0, tank.width, tank.height).data); let sum = 0, most = 0, far = 0; for (let i = 0; i < A.length; i++) { const q = Math.abs(A[i] - B[i]); sum += q; most = Math.max(most, q); if (q > 12) far++; }
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = tank.width; c.height = tank.height * 2 + 8; g.drawImage(pics.before, 0, 0); g.drawImage(pics.now, 0, tank.height + 8); window.PAIR = c;
    out.differ = 'the pictures differ by ' + (sum / A.length).toFixed(2) + ' of 255 on average, ' + most + ' at most, ' + (100 * far / A.length).toFixed(2) + '% by more than 12'; return out; })()`);
  console.log(`${seed} (${bio}): ${r.differ}`); for (const k of ['before', 'now']) console.log(`  ${k.padEnd(7)}${Object.entries(r[k]).map(([n, v]) => `${n} ${v.toFixed(1)}`).join(', ')} ms`);
  if (dir) await Deno.writeFile(`${dir}/${seed}.jpg`, Uint8Array.from(atob((await p.run(`PAIR.toDataURL('image/jpeg', 0.92)`)).split(',')[1]), c => c.charCodeAt(0)));
  if (p.errors.length) console.log(p.errors); await p.close();
}
await b.close(); Deno.exit(0);
