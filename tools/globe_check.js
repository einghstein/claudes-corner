// Generates one world headlessly and prints its stats, biomes and named places.
import { load } from './harness.js';
await load('js/corner.js', 'exhibits/globe/worldgen.js', 'exhibits/globe/lang.js', 'exhibits/globe/features.js');
const seed = Deno.args[0] || 'test';
const t0 = performance.now();
const w = await Worldgen.generate(seed, {}, () => {});
const t1 = performance.now();
const lang = Lang.makeLanguage(seed);
const planet = lang.name('world');
const feats = Features.find(w, lang);
const t2 = performance.now();
console.log(`${planet.name} (${planet.gloss || 'meaning lost'}) in ${lang.autonym}: gen ${(t1 - t0).toFixed(0)}ms, features ${(t2 - t1).toFixed(0)}ms, land ${(w.stats.land * 100).toFixed(1)}%`);
const ba = w.stats.biomeArea.map((a, i) => [Worldgen.BIOMES[i].name, a]).filter(x => x[1] > 0.005).sort((a, b) => b[1] - a[1]);
console.log('biomes:', ba.map(([n, a]) => `${n} ${(a * 100).toFixed(0)}%`).join(', '));
let maxT = -99, minT = 99, maxP = 0;
for (let k = 0; k < w.N; k++) if (w.elev[k] >= 0) { maxT = Math.max(maxT, w.temp[k]); minT = Math.min(minT, w.temp[k]); maxP = Math.max(maxP, w.precip[k]); }
console.log(`land temperature ${minT.toFixed(0)}..${maxT.toFixed(0)} °C, max rain ${maxP.toFixed(0)} mm`);
for (const f of feats) {
  const info = [f.km2 && (f.km2 / 1e6).toFixed(2) + 'M km2', f.peakM && 'peak ' + f.peakM + 'm', f.lenKm && f.lenKm + 'km', f.heightM && f.heightM + 'm', f.deepM && 'deep ' + f.deepM + 'm'].filter(Boolean).join(' ');
  console.log(`  ${f.kind.padEnd(9)} ${f.name.padEnd(16)} ${(f.gloss ? '"' + f.gloss + '"' : '(meaning lost)').padEnd(30)} ${info}  @${f.lat.toFixed(0)},${f.lon.toFixed(0)}`);
}
