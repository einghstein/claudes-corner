// Grows a windowsill of three plants and prints how they turned out:
//   deno run -A tools/garden_check.js [seed1 seed2 seed3] [days]
import { load } from './harness.js';
await load('js/corner.js', 'exhibits/garden/plant.js');
const PL = globalThis.Plants;
const args = Deno.args.slice();
const days = /^\d+$/.test(args[args.length - 1] || '') ? +args.pop() : 160;
const words = args.length ? args : ['fern', 'moss', 'tansy'];
const G = { W: PL.makeWorld(), plants: [], day: 0 };
const xs = [-42, 0, 42];
words.slice(0, 3).forEach((w, i) => { G.plants[i] = PL.makePlant(PL.randomGenome(w), xs[i], 0); });
const t0 = performance.now();
const marks = new Set([20, 40, 60, 90, 120, 160, 220, 300, 400]);
for (let d = 0; d < days; d++) {
  PL.step(G);
  if (marks.has(G.day)) {
    console.log(`day ${G.day}: ` + G.plants.map(P => {
      const s = PL.stats(P, G.day);
      return `${s.metamers}m ${s.leaves}lv h${s.height.toFixed(0)} tips${s.tips} fl${s.bloom}/${s.fruit}/${s.ripe}`;
    }).join(' | '));
  }
}
const ms = performance.now() - t0;
for (const P of G.plants) {
  const t = P.t;
  let xmin = 1e9, xmax = -1e9, maxOrd = 0, rBase = P.ms[0].r;
  for (const m of P.ms) { xmin = Math.min(xmin, m.x1); xmax = Math.max(xmax, m.x1); maxOrd = Math.max(maxOrd, m.ord); }
  console.log(`\n${P.name} (${P.genome.lineage}): ${PL.describe(t)}`);
  console.log(`  ${t.phyllo}, inter ${t.inter.toFixed(1)} cm, λ ${t.lambda.toFixed(2)}, angle ${(t.angle * 57.3).toFixed(0)}°, leaf ${t.leafLen.toFixed(1)} cm ${t.compound}, flowers ${t.inflo} at day ${t.flowerAge}, life ${t.life}${t.woody ? ' woody' : ''}${t.trailing ? ' trailing' : ''}`);
  console.log(`  spread ${xmin.toFixed(0)}..${xmax.toFixed(0)} cm, branch orders up to ${maxOrd}, base radius ${(rBase * 10).toFixed(1)} mm, flowers ${P.flowers.length}`);
  const saved = JSON.stringify(PL.save(P));
  const back = PL.load(JSON.parse(saved));
  console.log(`  saved ${(saved.length / 1024).toFixed(1)} KB, reloads with ${back.ms.length} metamers`);
}
console.log(`\n${days} days in ${ms.toFixed(0)} ms (${(ms / days).toFixed(2)} ms a day)`);
