// A world's history, headless: deno run -A tools/annals_check.js [seed] [min importance] [--all]
import { load } from './harness.js';
await load('js/corner.js', 'exhibits/globe/worldgen.js', 'exhibits/globe/lang.js', 'exhibits/globe/features.js', 'exhibits/globe/tongues.js', 'exhibits/globe/annals.js');
const seed = Deno.args[0] || 'test', minImp = +(Deno.args[1] || 2);
const w = await Worldgen.generate(seed, {}, () => {});
const lang = Lang.makeLanguage(seed);
const planet = lang.name('world');
const feats = Features.find(w, lang);
const t0 = performance.now();
const A = Annals.simulate(w, feats, lang, seed, { planet: planet.name });
const t1 = performance.now();
console.log(`${planet.name}: ${A.sites.length} sites, ${A.cultures.length} peoples, ${A.polities.length} states, ${A.cities.length} cities, ${A.events.length} events in ${(t1 - t0).toFixed(0)} ms`);
const byType = {};
for (const e of A.events) byType[e.type] = (byType[e.type] || 0) + 1;
console.log('events:', Object.entries(byType).map(([k, v]) => `${k} ${v}`).join(', '));
for (const y of [500, 1000, 1500, 2000, 2500, 3000]) {
  const s = Annals.at(A, y);
  const t2 = performance.now();
  const terr = Annals.territory(A, s);
  const t3 = performance.now();
  let claimed = 0, land = 0;
  for (let k = 0; k < w.N; k++) if (A.G.isLand[k]) { land++; if (terr.owner[k] >= 0) claimed++; }
  const pop = s.cities.reduce((a, c) => a + c.pop, 0);
  console.log(`year ${y}: ${s.cities.length} cities, ${s.states.length} states, ${Math.round(pop).toLocaleString('en')} people, ${(claimed / land * 100).toFixed(0)}% of land claimed (${(t3 - t2).toFixed(0)} ms); biggest: ${s.states.slice(0, 4).map(x => `${x.p.name} (${x.kind}, ${x.n})`).join(', ')}`);
}
console.log('peoples:', A.cultures.map(c => `${c.autonym}${c.parent ? ' < ' + c.parent.autonym : ''} (${c.techs.size} arts)`).join(', '));
console.log();
for (const e of A.events) if (e.imp >= minImp) console.log(`${String(e.year).padStart(5)}  ${e.text}`);
