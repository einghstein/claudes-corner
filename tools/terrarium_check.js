// Runs the Terrarium headlessly: deno run -A tools/terrarium_check.js [seed] [ticks]
// Prints grazer/hunter counts and species over time, to check the ecosystem's balance.
import { load } from './harness.js';
await load('js/corner.js', 'exhibits/terrarium/sim.js');
const seed = Deno.args[0] || 'test', ticks = Number(Deno.args[1] || 20000);
const world = new Terrarium.World(seed, {});
const t0 = performance.now();
for (let t = 1; t <= ticks; t++) {
  world.step();
  if (t % 2000 === 0) {
    let g = 0, h = 0;
    for (const c of world.creatures) (c.g.diet > 0.5 ? h++ : g++);
    console.log(`tick ${String(t).padStart(6)}  grazers ${String(g).padStart(4)}  hunters ${String(h).padStart(3)}  species alive ${new Set(world.creatures.map(c => c.sp)).size}`);
  }
}
console.log(`${((performance.now() - t0) / ticks).toFixed(3)} ms/tick`);
