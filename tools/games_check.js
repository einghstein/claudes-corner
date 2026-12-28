// The games in the box, headless: deno run -A tools/games_check.js frogs [how many of each size]
import { load } from './harness.js';
const [what = 'frogs', ...args] = Deno.args; let wrong = 0; const bad = t => { if (wrong++ < 12) console.log('  WRONG: ' + t); };
await load('js/corner.js', 'exhibits/games/kit.js');
if (what === 'frogs') {
  await load('exhibits/games/pond.js'); const many = +(args[0] || 60);
  for (const size of Object.keys(Pond.SIZES)) {
    const S = Pond.SIZES[size], ms = [], used = [0, 0, 0, 0], tries = [], open = [], nbs = {}; let shortest = 9, clicks = 0;
    for (let g = 0; g < many; g++) {
      const t0 = performance.now(), p = Pond.make('t' + g, size); ms.push(performance.now() - t0); tries.push(p.tries); p.used.forEach((u, i) => { used[i] += u; });
      const n = p.frog.reduce((a, b) => a + b, 0); if (n !== S.frogs) bad(`${size} t${g}: ${n} frogs`); if (p.num[p.start]) bad(`${size} t${g}: a frog beside the first pad`);
      p.nb.forEach((l, i) => { nbs[l.length] = (nbs[l.length] || 0) + 1; for (const j of l) if (!p.nb[j].includes(i)) bad(`${size} t${g}: ${i} touches ${j}, but not the other way round`); if (l.length < 2) bad(`${size} t${g}: a pad with ${l.length} neighbours`); });
      p.poly.forEach((q, i) => { if (q.length < 3) bad(`${size} t${g}: pad ${i} has ${q.length} corners`); q.forEach((a, k) => { const b = q[(k + 1) % q.length], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d < shortest && p.nb[i].length > 4) shortest = Math.min(shortest, d); }); });
      // solve it again, and hold every step against the truth
      const know = new Uint8Array(p.n); for (const i of Pond.flood(p, p.start)) know[i] = 1; open.push(know.reduce((a, b) => a + b, 0)); let d;
      while ((d = Pond.deduce(p, know, S.rule))) { clicks++; for (const i of d.frogs) { if (!p.frog[i]) bad(`${size} t${g}: rule ${d.rule} sees a frog that isn't there`); know[i] = 2; } for (const i of d.safe) { if (p.frog[i]) bad(`${size} t${g}: rule ${d.rule} calls a frog's pad safe`); if (!know[i]) for (const j of Pond.flood(p, i, know)) know[j] = 1; } }
      if (!know.every(k => k)) bad(`${size} t${g}: thinking gets stuck`); if (JSON.stringify([...Pond.make('t' + g, size).frog]) !== JSON.stringify([...p.frog])) bad(`${size} t${g}: the same word made another pond`);
    }
    ms.sort((a, b) => a - b); const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
    console.log(`${size}: ${many} ponds, ${S.n} pads, ${S.frogs} frogs; ${mean(ms).toFixed(0)} ms each, ${ms[ms.length - 1].toFixed(0)} at most, ${mean(tries).toFixed(0)} tries; ${mean(open).toFixed(1)} pads open at first; steps by rule 1, 2, 3 and by counting what is left: ${[1, 2, 3, 0].map(k => (used[k] / many).toFixed(1)).join(', ')}; neighbours ${JSON.stringify(nbs)}; shortest side ${shortest.toFixed(2)}`);
  }
}
console.log(wrong ? `${wrong} things wrong` : 'all fine'); Deno.exit(wrong ? 1 : 0);
