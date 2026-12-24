// A world's roads and sea lanes, headless: deno run -A tools/roads_check.js [seed] [from town] [to town]
import { load } from './harness.js';
await load('js/corner.js', 'exhibits/globe/worldgen.js', 'exhibits/globe/lang.js', 'exhibits/globe/features.js', 'exhibits/globe/annals.js', 'exhibits/globe/roads.js');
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
// nothing impossible: no road through the sea, no lane over land, no link older than its towns
let bad = 0; const cell = p => { const j = Math.min(w.H - 1, Math.floor((0.5 - Math.asin(p[1]) / Math.PI) * w.H)), i = Math.floor((Math.atan2(p[2], p[0]) / (Math.PI * 2) + 0.5) * w.W) % w.W; return j * w.W + i; };
let dry = 0, wet = 0, seaPts = 0, landPts = 0;
for (const c of net.chains) { if (c.sea) for (const p of c.pts.slice(2, -2)) { seaPts++; if (w.elev[cell(p)] >= 0) dry++; } else for (const p of c.pts.slice(1, -1)) { landPts++; if (!A.G.isLand[cell(p)]) wet++; } }
for (const e of net.edges) if (e.since < Math.max(e.a.founded, e.b.founded) || (e.paved != null && e.paved < e.since) || !(e.km > 0)) bad++;
console.log(`lane points on dry land: ${dry} of ${seaPts}; road points in the water: ${wet} of ${landPts}; impossible dates: ${bad}`);
