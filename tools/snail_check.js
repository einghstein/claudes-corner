// Do the snails behave? deno run -A tools/snail_check.js [seconds of close watching] [days of quick living] [kinds…]
// Watches a tank with each kind of snail closely, step by step, then lets the days go by to see what becomes of them.
import { load } from './harness.js';
await load('js/corner.js', 'exhibits/aquarium/fish.js', 'exhibits/aquarium/shrimp.js', 'exhibits/aquarium/snail.js', 'exhibits/aquarium/tank.js', 'exhibits/aquarium/crawl.js', 'exhibits/aquarium/film.js', 'exhibits/aquarium/glide.js', 'exhibits/aquarium/life.js');
const secs = +(Deno.args[0] || 480), days = +(Deno.args[1] || 60), kinds = Deno.args.slice(2).length ? Deno.args.slice(2) : Snail.FAM_LIST;
const BIO = ['planted', 'blackwater', 'stream'], dt = 1 / 30; let bad = 0;
const wrong = (n, text) => { if (n) { bad++; console.log('  WRONG: ' + text); } };
// a seed whose first snails are of the wanted kind
function tankWith(kind, i) { for (let n = 0; n < 400; n++) { const seed = `${kind}${n}`, T = Life.create(seed, BIO[i % 3]), k = T.sp.findIndex(s => s.kind === kind); if (k >= 0) return [seed, T, k]; } throw new Error('no tank with a ' + kind); }
for (const [i, kind] of kinds.entries()) {
  const [seed, T, k] = tankWith(kind, i); Life.setSize(T, 96 + i * 14, 42, 38 + i * 2);
  T.fish = T.fish.filter(f => f.glides).concat(T.fish.filter(f => !f.crawls).slice(0, 5));      // a few fish will do
  const mine = () => T.fish.filter(f => f.glides), time = {}, ground = {}, last = new Map(); let n = 0, nan = 0, out = 0, off = 0, jumps = 0, turns = 0, ms = 0, dist = 0, frame = 0, still = 0; const been = new Map(), green0 = Film.cover(T), falls = { n: 0 };
  for (let s = 0; s < secs / dt; s++) {
    if (s === 900) Life.feed(T); if (s % 2700 === 2600) { const f = mine().find(f => f.on === Glide.GLASS) || mine()[0]; Life.tap(T, f.x + 2, f.y + 1); }
    if (s === 300) Life.addSpecies(T, 'snail');                         // some more arrive through the surface
    if (s === Math.floor(secs * 0.7 / dt)) Life.wipe(T);
    const t0 = performance.now(); Life.step(T, dt); ms += performance.now() - t0;
    for (const f of mine()) {
      n++; const g = f.on === Glide.GLASS ? 'glass' : f.on === Glide.TOP ? 'surface' : f.on === -2 ? 'water' : f.on === -1 ? (f.down > 0.5 ? 'in the sand' : 'sand') : T.paths[f.on].kind, d = Glide.describe(T, f); time[d] = (time[d] || 0) + 1; ground[g] = (ground[g] || 0) + 1;
      if (!isFinite(f.x + f.y + f.z + f.a + f.u + f.out + f.bend + f.down + f.hunger + f.ready + f.fw[0] + f.fw[1] + f.fw[2] + f.up[0] + f.up[1] + f.up[2])) nan++;
      const dot = f.fw[0] * f.up[0] + f.fw[1] * f.up[1] + f.fw[2] * f.up[2]; if (Math.abs(Math.hypot(...f.fw) - 1) > 0.02 || Math.abs(Math.hypot(...f.up) - 1) > 0.02 || Math.abs(dot) > 0.02) frame++;
      if (f.x < 0 || f.x > T.W || f.z < 0 || f.z > T.Dz || f.y > T.H + (f.on === Glide.GLASS ? 3.2 : 0.3) || f.y < Tank.floorY(T, f.x, f.z) - 1.2) { if (out++ < 2) console.log(`  out at ${f.x.toFixed(1)}, ${f.y.toFixed(1)}, ${f.z.toFixed(1)} on ${g}, ${d}`); }
      if (f.on === -1 && Math.abs(f.y - Tank.floorY(T, f.x, f.z)) > 0.5 + 0.8 * f.len) off++;
      const p = last.get(f.id); if (p) { const e = Math.hypot(f.x - p.x, f.y - p.y, f.z - p.z); if (f.on !== -2) dist += e; if (e > 0.45) { jumps++; if (jumps < 4) console.log(`  a jump of ${e.toFixed(1)} cm: ${p.d} on ${p.g} to ${d} on ${g} (second ${(s * dt).toFixed(0)})`); } const q = f.fw[0] * p.fw[0] + f.fw[1] * p.fw[1] + f.fw[2] * p.fw[2]; if (q < 0.9 && f.on !== -2) turns++; if (p.g !== 'water' && g === 'water') falls.n++; }
      last.set(f.id, { x: f.x, y: f.y, z: f.z, d, g, fw: f.fw.slice() });
      if (s % 1800 === 0) { const w = been.get(f.id) || []; w.push([f.x, f.y, f.z, f.down]); been.set(f.id, w); }
    }
  }
  // nobody should sit in one spot for three minutes, unless it is dug in
  for (const w of been.values()) for (let q = 3; q < w.length; q++) if (w.slice(q - 3, q + 1).every(p => Math.hypot(p[0] - w[q][0], p[1] - w[q][1], p[2] - w[q][2]) < 1.2 && p[3] < 0.5)) still++;
  const pc = o => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(100 * v / n).toFixed(1)}%`).join(', ');
  console.log(`${Tank.BIOTOPES[T.biotope].name} "${seed}": ${mine().length} ${T.sp[k].common} (${T.sp[k].genus} ${T.sp[k].epithet}, ${T.sp[k].L.toFixed(1)} cm), ${T.fish.length - mine().length} others; ${(ms / (secs / dt)).toFixed(3)} ms a step; glass ${(green0 * 100).toFixed(0)}% green, now ${(Film.cover(T) * 100).toFixed(0)}%`);
  console.log(`  doing: ${pc(time)}\n  on: ${pc(ground)}; ${(dist / (n * dt)).toFixed(2)} cm a second; ${falls.n} times one let go; ${T.jelly.length} clutches`);
  wrong(nan, `${nan} bad numbers`); wrong(out, `${out} outside the tank`); wrong(off, `${off} not on the sand they stand on`); wrong(jumps, `${jumps} jumps`); wrong(turns, `${turns} sudden turns`); wrong(frame, `${frame} not square to themselves`); wrong(still, `${still} sat still for three minutes`);
  for (const e of T.log.slice(1)) if (e.k === k || /glass/.test(e.text)) console.log(`    day ${(e.d + 1).toFixed(2)}  ${e.text}`);
  // the long run, at a coarse step and without fish
  T.fish = mine().filter(f => f.s === k); const line = [], logged = T.log.length;
  for (let d = 0; d < days * 20; d++) { Life.catchUp(T, Life.DAY / 20); if (d % 100 === 0) { const c = Life.counts(T)[k]; line.push(`${c.adults}+${c.young}${c.eggs ? `(${c.eggs})` : ''}/${(Film.cover(T) * 100).toFixed(0)}%`); } }
  const saved = JSON.stringify(Life.save(T)), T2 = Life.load(JSON.parse(saved), T.W, T.H, T.Dz), c = Life.counts(T)[k], c2 = Life.counts(T2)[k], A = T.film.A, B = T2.film.A; let apart = 0; for (let q = 0; q < A.length; q++) apart = Math.max(apart, Math.abs(A[q] - B[q]));
  console.log(`  every five days, adults + young (eggs) / green: ${line.join(' ')}; most allowed ${Glide.most(T)}; saved ${saved.length} bytes, the film ${JSON.parse(saved).film.length}`);
  wrong(!c.adults && T.sp[k].F.breed !== 'sea', 'they died out'); wrong(Glide.crowd(T) > Glide.most(T) * 1.2, 'too many'); wrong(JSON.stringify(c) !== JSON.stringify(c2), 'it came back different: ' + JSON.stringify([c, c2])); wrong(Math.abs(Film.cover(T) - Film.cover(T2)) > 0.01, 'the film came back different');
}
console.log(bad ? `${bad} things wrong` : 'all fine'); Deno.exit(bad ? 1 : 0);
