// A tank, headless: deno run -A tools/aquarium_check.js [seed] [biotope] [days]
import { load } from './harness.js';
await load('js/corner.js', 'exhibits/aquarium/fish.js', 'exhibits/aquarium/shrimp.js', 'exhibits/aquarium/snail.js', 'exhibits/aquarium/tank.js', 'exhibits/aquarium/crawl.js', 'exhibits/aquarium/film.js', 'exhibits/aquarium/glide.js', 'exhibits/aquarium/life.js');
const seed = Deno.args[0] || 'test', biotope = Deno.args[1] || null, days = +(Deno.args[2] || 6);
const T = Life.create(seed, biotope);
Life.setSize(T, 110, 42, 40);
const say = () => {
  const c = Life.counts(T);
  return T.sp.map((sp, k) => T.species[k].gone ? null : `${sp.common} ${c[k].adults}+${c[k].young}${c[k].eggs ? ` (${c[k].eggs} eggs)` : ''}`).filter(Boolean).join(', ');
};
console.log(`${Tank.BIOTOPES[T.biotope].name} "${seed}": ${T.layout.rocks.length} stones, ${T.layout.wood.length} wood, ${T.layout.plants.length} plants (${T.layout.plants.map(p => p.kind).join(' ')})`);
for (const sp of T.sp) console.log(`  ${sp.common.padEnd(32)} ${sp.genus} ${sp.epithet} · ${sp.family}, ${sp.L.toFixed(1)} cm, school ${sp.school.toFixed(2)}, zone ${sp.zone.toFixed(2)}, ${sp.F.breed}, lives ${sp.life} d`);
console.log(`capacity ${Life.capacity(T).toFixed(0)} cm, load ${Life.bioload(T).toFixed(0)} cm, ${T.fish.length} fish`);
const dt = 1 / 30, perDay = Life.DAY / dt;
const t0 = performance.now();
let steps = 0, feeds = 0, stuck = 0;
for (let d = 0; d < days; d++) {
  for (let i = 0; i < perDay; i++) {
    Life.step(T, dt); steps++;
    if (i % Math.round(perDay / 2) === 10) { Life.feed(T); feeds++; }
    if (i % 600 === 0) for (const f of T.fish) if (!isFinite(f.x + f.y + f.z + f.hx + f.v)) stuck++;
  }
  const hunger = T.fish.reduce((a, f) => a + f.hunger, 0) / Math.max(1, T.fish.length);
  console.log(`day ${T.day.toFixed(1)}: ${T.fish.length} fish, load ${Life.bioload(T).toFixed(0)}/${Life.capacity(T).toFixed(0)} cm, hunger ${hunger.toFixed(2)}, food ${T.food.length}, clutches ${T.clutches.length}, nests ${T.nests.length} — ${say()}`);
}
const ms = (performance.now() - t0) / steps;
console.log(`${steps} steps, ${ms.toFixed(3)} ms a step with ~${T.fish.length} fish, ${feeds} feedings, ${stuck} bad numbers`);
let wall = 0, sp = 0;
for (const f of T.fish) {
  const L = f.len;
  if (f.x < L * 0.3 + 0.5 || f.x > T.W - L * 0.3 - 0.5 || f.z < 0.6 + L * 0.08 || f.z > T.Dz - 0.7) wall++;
  sp += f.v / (T.sp[f.s].speed * L);
}
console.log(`against the glass: ${wall}/${T.fish.length}; mean speed ${(sp / T.fish.length).toFixed(2)} of cruising`);
const modes = {};
for (const f of T.fish) modes[f.mode] = (modes[f.mode] || 0) + 1;
console.log('modes now:', JSON.stringify(modes));
console.log('\nlog:');
for (const e of T.log) console.log(`  day ${e.d.toFixed(2)}  ${e.text}`);
// round trip through a save
const S = JSON.stringify(Life.save(T));
const T2 = Life.load(JSON.parse(S), 110, 42, 40);
console.log(`\nsaved ${S.length} bytes; reloaded ${T2.fish.length} fish, ${T2.clutches.length} clutches, ${T2.sp.length} species`);
const cu = Life.catchUp(T2, 2 * Life.DAY);
console.log('after two days away:', JSON.stringify(cu), T2.fish.length, 'fish');
