// Galaxy statistics: deno run -A tools/telescope_check.js [seed]
import { load } from './harness.js';
await load('js/corner.js', 'exhibits/globe/lang.js', 'exhibits/telescope/galaxy.js');
const G = globalThis.Galaxy;
const seed = Deno.args[0] || 'test';
const t0 = performance.now();
const g = G.make(seed);
console.log(`galaxy ${g.name.name} (${g.name.gloss || 'meaning lost'}): ${g.arms} arms, pitch ${(g.pitch * 57.3).toFixed(0)}°, bar ${g.bar ? g.bar.toFixed(1) + ' kpc' : 'none'}, dmax ${g.dmax.toFixed(2)}`);
// stars per level over the whole galaxy (sampled for the finer levels)
for (let L = 0; L < G.LEVELS; L++) {
  const T = G.T0 / (1 << L), span = Math.ceil(g.R * 1.3 / T);
  let n = 0, tiles = 0;
  const step = Math.max(1, Math.floor(span / 40));
  for (let tx = -span; tx < span; tx += step) for (let ty = -span; ty < span; ty += step) { n += G.tile(g, L, tx, ty).length; tiles++; }
  const est = n * step * step;
  console.log(`level ${L}: tile ${T.toFixed(4)} kpc, ~${Math.round(est).toLocaleString()} stars`);
}
// systems
const kinds = {}, types = {};
let stars = 0, planets = 0, habitable = 0, visitable = 0;
for (let L = 2; L < G.LEVELS; L += 2) {
  for (let k = 0; k < 400; k++) {
    const T = G.T0 / (1 << L);
    const tx = Math.floor((Math.random() - 0.5) * 2 * 9 / T), ty = Math.floor((Math.random() - 0.5) * 2 * 9 / T);
    for (const s of G.tile(g, L, tx, ty)) {
      const sys = G.system(g, s);
      stars++; kinds[s.kind] = (kinds[s.kind] || 0) + 1;
      for (const p of sys.planets) { planets++; types[p.look] = (types[p.look] || 0) + 1; if (p.habitable) habitable++; if (p.visitable) visitable++; }
    }
  }
}
console.log(`${stars} stars sampled: ` + Object.entries(kinds).map(([k, v]) => `${k} ${v}`).join(', '));
console.log(`${planets} planets: ` + Object.entries(types).map(([k, v]) => `${k} ${v}`).join(', ') + `; habitable ${habitable}, visitable ${visitable}`);
// one system in detail
const s = G.tile(g, 6, 20, 10)[0] || G.tile(g, 5, 8, 4)[0];
if (s) {
  const sys = G.system(g, s), st = sys.star;
  console.log(`\n${st.name.name} (${st.word}), ${st.T} K, ${st.M.toFixed(2)} Msun, L ${st.L.toFixed(3)}, seed ${st.seed}; zone ${sys.hzIn.toFixed(2)}–${sys.hzOut.toFixed(2)} AU, snow ${sys.snow.toFixed(2)} AU${sys.belt ? ', belt at ' + sys.belt.a.toFixed(2) + ' AU' : ''}`);
  for (const p of sys.planets) console.log(`  ${p.letter} ${G.planetName(p).name.padEnd(14)} ${p.type.padEnd(6)} ${p.look.padEnd(7)} a=${p.a.toFixed(3)} AU P=${(p.period * 365.25).toFixed(0)} d T=${(p.tsurf - 273).toFixed(0)}°C water ${p.water.toFixed(2)} moons ${p.moons}${p.habitable ? ' HABITABLE' : ''} ${p.visitable ? JSON.stringify(G.globeSettings(p)) : ''}`);
}
console.log(`\n${(performance.now() - t0).toFixed(0)} ms`);
