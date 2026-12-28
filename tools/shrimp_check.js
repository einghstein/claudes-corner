// Do the shrimp behave? deno run -A tools/shrimp_check.js [seconds of close watching] [days of quick living] [seeds…]
// Watches a few tanks closely, step by step, then lets the days go by to see what becomes of the colony.
import { load } from './harness.js';
await load('js/corner.js', 'exhibits/aquarium/fish.js', 'exhibits/aquarium/shrimp.js', 'exhibits/aquarium/snail.js', 'exhibits/aquarium/tank.js', 'exhibits/aquarium/crawl.js', 'exhibits/aquarium/film.js', 'exhibits/aquarium/glide.js', 'exhibits/aquarium/life.js');
const secs = +(Deno.args[0] || 240), days = +(Deno.args[1] || 60), seeds = Deno.args.slice(2).length ? Deno.args.slice(2) : ['fern', 'root', 'otter', 'moss'];
const BIO = ['planted', 'blackwater', 'stream'], dt = 1 / 30; let bad = 0;
const wrong = (n, text) => { if (n) { bad++; console.log('  WRONG: ' + text); } };
for (const [i, seed] of seeds.entries()) {
  const T = Life.create(seed, BIO[i % 3]); Life.setSize(T, 100 + i * 12, 42, 38 + i * 2);
  if (!T.sp.some(s => s.family === 'shrimp')) Life.addSpecies(T, 'shrimp');
  const k = T.sp.findIndex(s => s.family === 'shrimp'), mine = () => T.fish.filter(f => f.crawls && !f.glides), time = {}, ground = {}; let n = 0, nan = 0, out = 0, off = 0, jumps = 0, sunk = 0, ms = 0, fed = 0, atMeal = 0, most = 0, dist = 0, long = 0; const last = new Map(), since = new Map();
  for (let s = 0; s < secs / dt; s++) {
    if (s === 900) Life.feed(T);
    if (s % 2400 === 2000) Life.tap(T, T.W * Math.random(), 8);
    const t0 = performance.now(); Life.step(T, dt); ms += performance.now() - t0;
    let eating = 0;
    for (const f of mine()) {
      n++; time[f.mode] = (time[f.mode] || 0) + 1; const g = f.on === -2 ? 'water' : f.on === -1 ? 'sand' : T.paths[f.on].kind; ground[g] = (ground[g] || 0) + 1; if (f.mode === 'eat') eating++;
      if (!isFinite(f.x + f.y + f.z + f.yaw + f.tilt + f.curl + f.lift + f.u)) nan++;
      if (f.x < 0 || f.x > T.W || f.z < 0 || f.z > T.Dz || f.y > T.H) out++;
      const fl = Tank.floorY(T, f.x, f.z); if (f.y < fl - 0.9) sunk++;
      if (f.on === -1 && Math.abs(f.y - fl) > 0.9) off++;
      const p = last.get(f.id); if (p) { const d = Math.hypot(f.x - p[0], f.y - p[1], f.z - p[2]); dist += d; if (d > 2.6 && f.mode !== 'dart') { jumps++; if (jumps < 4) console.log(`  a jump of ${d.toFixed(1)} cm: ${p[3]} to ${f.mode}, on ${p[4]} to ${f.on} ${g}`); } } last.set(f.id, [f.x, f.y, f.z, f.mode, f.on]);
      const w = since.get(f.id); if (!w || w[0] !== f.mode) since.set(f.id, [f.mode, s]); else if (f.mode !== 'graze' && f.mode !== 'eat' && f.mode !== 'seek' && (s - w[1]) * dt > 16) { long++; if (long < 3) console.log(`  stuck ${f.mode} for 16 s at ${f.x.toFixed(1)}, ${f.y.toFixed(1)}, ${f.z.toFixed(1)}`); since.set(f.id, [f.mode, s]); }
    }
    most = Math.max(most, eating);
  }
  const pc = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(100 * v / n).toFixed(1)}%`).join(', ');
  console.log(`${Tank.BIOTOPES[T.biotope].name} "${seed}": ${mine().length} ${T.sp[k].common}, ${T.fish.length - mine().length} fish, ${T.paths.length} paths; ${(ms / (secs / dt)).toFixed(3)} ms a step`);
  console.log(`  doing: ${pc(time)}\n  on: ${pc(ground)}; ${(dist / (n * dt)).toFixed(2)} cm a second; at most ${most} at a meal; wafers left ${T.food.filter(p => p.kind === 'wafer').map(p => p.left.toFixed(2)).join() || 'none'}; ${T.shells.length} shells`);
  wrong(nan, `${nan} bad numbers`); wrong(out, `${out} outside the tank`); wrong(sunk, `${sunk} under the sand`); wrong(off, `${off} not on the sand they stand on`); wrong(jumps, `${jumps} jumps`); wrong(long, `${long} stuck`);
  for (const e of T.log.slice(1)) console.log(`    day ${(e.d + 1).toFixed(2)}  ${e.text}`);
  // the long run, at a coarse step and without fish, so only their own rules decide
  T.fish = mine(); const line = [];
  for (let d = 0; d < days * 20; d++) { Life.catchUp(T, Life.DAY / 20); if (d % 100 === 0) { const c = Life.counts(T)[k]; line.push(`${c.adults}+${c.young}`); } }
  const saved = JSON.stringify(Life.save(T)), T2 = Life.load(JSON.parse(saved), T.W, T.H, T.Dz), c = Life.counts(T)[k], c2 = Life.counts(T2)[k];
  console.log(`  every five days: ${line.join(' ')}; most allowed ${Crawl.most(T)}; saved ${saved.length} bytes`);
  wrong(!c.adults, 'the colony died out'); wrong(Crawl.crowd(T) > Crawl.most(T) * 1.25, 'too many'); wrong(JSON.stringify(c) !== JSON.stringify(c2), 'it came back different: ' + JSON.stringify([c, c2]));
}
console.log(bad ? `${bad} things wrong` : 'all fine'); Deno.exit(bad ? 1 : 0);
