// A world's roads and sea lanes, headless: deno run -A tools/roads_check.js [seed] [from town] [to town]
import { load } from './harness.js';
await load('js/corner.js', 'exhibits/globe/worldgen.js', 'exhibits/globe/lang.js', 'exhibits/globe/features.js', 'exhibits/globe/tongues.js', 'exhibits/globe/annals.js', 'exhibits/globe/roads.js');
const seed = Deno.args[0] || 'test';
const w = await Worldgen.generate(seed, {}, () => {}), lang = Lang.makeLanguage(seed); lang.name('world');
const A = Annals.simulate(w, Features.find(w, lang), lang, seed, {});
const t0 = performance.now(), net = Roads.build(A), t1 = performance.now();
const sea = net.edges.filter(e => e.sea), land = net.edges.filter(e => !e.sea);
console.log(`${seed}: ${A.cities.length} cities, ${land.length} tracks (${land.filter(e => e.paved != null).length} paved in the end), ${sea.length} sea lanes, ${net.chains.length} lines with ${net.chains.reduce((s, c) => s + c.pts.length, 0)} points, in ${(t1 - t0).toFixed(0)} ms`);
const big = A.cities.filter(c => c.ended == null).sort((a, b) => b.pops[300] - a.pops[300]);
for (const y of [500, 1000, 1500, 2000, 2500, 3000]) {
  const on = net.edges.filter(e => e.since <= y), t2 = performance.now(), T = Roads.traffic(net, y), t3 = performance.now();
  const cities = Annals.at(A, y).cities, first = cities.slice().sort((a, b) => b.pop - a.pop)[0], r = Roads.reach(net, y, first.ct), got = cities.filter(c => isFinite(r[c.ct.id])).length;
  const ds = cities.map(c => r[c.ct.id]).filter(isFinite).sort((a, b) => a - b);
  console.log(`year ${y}: ${on.filter(e => !e.sea).length} tracks, ${on.filter(e => e.paved != null && e.paved <= y).length} paved, ${on.filter(e => e.sea).length} lanes; from ${first.name} one can reach ${got} of ${cities.length} towns, half of them within ${Math.round(ds[ds.length >> 1])} days, the last in ${Math.round(ds.at(-1))} (traffic ${(t3 - t2).toFixed(0)} ms)`);
}
const find = n => A.cities.find(c => c.name.toLowerCase() === String(n).toLowerCase()), a = find(Deno.args[1]) || big[0], b = find(Deno.args[2]) || big[7];
for (const y of [1000, 1500, 2000, 2500, 3000]) {
  if (a.founded > y || b.founded > y) { console.log(`year ${y}: one of the towns is not there yet`); continue; }
  const r = Roads.route(net, y, a, b); console.log(`year ${y}: ${a.name} to ${b.name}: ${r ? Math.round(r.days) + ' days, ' + Math.round(r.km) + ' km: ' + r.legs.map(l => `${l.sea ? 'ship' : l.paved ? 'road' : 'track'} to ${l.to.name} (${l.days.toFixed(1)})`).join(', ') : 'no way'}`);
}
// journeys: every one is a single line from door to door, takes the days it says, and can be walked back
{
  const rnd = Corner.rng(seed), cs = Annals.at(A, 3000).cities; let n = 0, torn = 0, late = 0, sum = 0, uneven = 0, slow = 0, none = 0;
  for (let i = 0; i < 400; i++) {
    const p = cs[rnd.int(0, cs.length - 1)].ct, q = cs[rnd.int(0, cs.length - 1)].ct, y = rnd.int(120, 300) * 10; if (p === q || p.founded > y || q.founded > y) continue;
    const r = Roads.route(net, y, p, q); if (!r) { none++; continue; } n++;
    const L = Roads.line(net, r), gap = (i, k) => Math.hypot(L.xyz[i * 3] - w.X[k], L.xyz[i * 3 + 1] - w.Y[k], L.xyz[i * 3 + 2] - w.Z[k]);
    if (gap(0, p.k) > 1e-4 || gap(L.n - 1, q.k) > 1e-4) torn++; for (let j = 1; j < L.n; j++) { if (Math.hypot(L.xyz[j * 3] - L.xyz[j * 3 - 3], L.xyz[j * 3 + 1] - L.xyz[j * 3 - 2], L.xyz[j * 3 + 2] - L.xyz[j * 3 - 1]) > 0.09) torn++; if (L.day[j] < L.day[j - 1] - 1e-3) late++; }
    if (Math.abs(r.legs.reduce((s, l) => s + l.days, 0) - r.days) > 1e-6) sum++; const back = Roads.route(net, y, q, p); if (Math.abs(back.days - r.days) > 1e-6) uneven++;
  }
  const t = performance.now(), days = Roads.reach(net, 3000, a), f = Roads.daysAt(net, days), t1 = performance.now(), px = new Uint8ClampedArray(1024 * 512 * 4), pm = new Uint8ClampedArray(px.length); Annals.warpGrid(A, 1024, 512); const t2 = performance.now(); Roads.paintDays(A, f, 1024, 512, px, { spill: true, premul: pm }); const t3 = performance.now(), line = Roads.ages(net, a, b, 50), t4 = performance.now();
  for (const c of cs) if (isFinite(days[c.ct.id]) && f[c.ct.k] > days[c.ct.id] + 1e-3) slow++;
  console.log(`journeys: ${n} looked at (${none} with no way): torn ${torn}, days running backwards ${late}, sums wrong ${sum}, other than the way back ${uneven}, towns later than their own land ${slow}; land by days ${(t1 - t).toFixed(0)} ms, its picture ${(t3 - t2).toFixed(0)}, through the years ${(t4 - t3).toFixed(0)}`);
  const r = Roads.route(net, 3000, a, b), s = Roads.sights(A, r); console.log(`${a.name} to ${b.name}: ${s.towns} towns, ${s.borders} borders, ${s.tongues} tongues; water is ${s.water.join(', ')}; ${line.filter(x => x[1]).map(([y, d]) => y + ':' + Math.round(d)).filter((x, i) => i % 6 === 0).join(' ')}`);
}
// nothing impossible: no road through the sea, no lane over land, no link older than its towns
let bad = 0; const cell = p => { const j = Math.min(w.H - 1, Math.floor((0.5 - Math.asin(p[1]) / Math.PI) * w.H)), i = Math.floor((Math.atan2(p[2], p[0]) / (Math.PI * 2) + 0.5) * w.W) % w.W; return j * w.W + i; };
let dry = 0, wet = 0, seaPts = 0, landPts = 0;
for (const c of net.chains) { if (c.sea) for (const p of c.pts.slice(2, -2)) { seaPts++; if (w.elev[cell(p)] >= 0) dry++; } else for (const p of c.pts.slice(1, -1)) { landPts++; if (!A.G.isLand[cell(p)]) wet++; } }
for (const e of net.edges) if (e.since < Math.max(e.a.founded, e.b.founded) || (e.paved != null && e.paved < e.since) || !(e.km > 0)) bad++;
console.log(`lane points on dry land: ${dry} of ${seaPts}; road points in the water: ${wet} of ${landPts}; impossible dates: ${bad}`);
