// Self-play for Lanterns: deno run -A tools/lanterns_check.js [games] [itersA] [itersB] [supply] [size] [tie] [bonus] [shared]
// and whether the light is always right: deno run -A tools/lanterns_check.js light [games]
// and whether the copy of the rules in C (lanterns_fast.c) plays the same: … port <the program> [games]
import { load } from './harness.js';
await load('js/corner.js', 'exhibits/lanterns/game.js', 'exhibits/lanterns/ai.js');
const L = globalThis.Lanterns, AI = globalThis.LanternAI, C = globalThis.Corner;
const offset = +(Deno.env.get("OFFSET") || 0);
if (Deno.args[0] === 'light') {
  // play() only changes the light that a lantern changes; relight() works all of it out again.
  // Random games on small and large gardens, both ways after every move.
  const N = +(Deno.args[1] || 20000), r = C.rng('light'), buf = new Int16Array(400);
  let moves = 0, outs = 0, bad = 0;
  for (let g = 0; g < N && !bad; g++) {
    const size = 5 + g % 5, s = L.create({ W: size, H: size, supply: 8 + g % 12, shared: g % 7 !== 3, stones: size > 5 ? L.garden(r, size, size) : [] });
    while (!s.over && !bad) {
      const n = L.legalMoves(s, buf), who = s.toMove, had = L.count(s), waves = L.play(s, buf[(r() * n) | 0], true), t = L.clone(s), c = L.count(s);
      L.relight(t); moves++;
      const gone = [0, 0, 0]; for (const w of waves) { outs += w.cells.length; gone[w.who] += w.cells.length; }
      if (s.lit[1].join() !== t.lit[1].join() || s.lit[2].join() !== t.lit[2].join()) { bad++; console.log(`the light is wrong in game ${g}, move ${s.ply}`); }
      if (c[who] !== had[who] + 1 - gone[who] || c[3 - who] !== had[3 - who] - gone[3 - who]) { bad++; console.log(`lanterns don't add up in game ${g}, move ${s.ply}`); }
    }
  }
  console.log(`${moves} moves, ${outs} lanterns put out: ${bad ? 'WRONG' : 'the light was right after every one'}`);
  Deno.exit(bad ? 1 : 0);
}
if (Deno.args[0] === 'port') {
  // random games here and there: every square, all the light and whose turn it is, after every move
  const N = +(Deno.args[2] || 20000), r = C.rng('port'), buf = new Int16Array(400), lines = [], mine = [];
  for (let g = 0; g < N; g++) {
    const stones = L.garden(r, 7, 7), s = L.create({ stones, shared: true, tie: 'first', supply: 12 }), played = []; let h = 2166136261;
    while (!s.over) { const n = L.legalMoves(s, buf), m = buf[(r() * n) | 0]; played.push(m); L.play(s, m); for (let i = 0; i < 49; i++) h = Math.imul(h ^ (s.cell[i] + 4 * s.lit[1][i] + 64 * s.lit[2][i]), 16777619); h = Math.imul(h ^ (s.toMove + (s.over ? 4 : 0)), 16777619); }
    lines.push(`${stones.join(' ')} | ${played.join(' ')}`); mine.push(`${h >>> 0} ${L.winner(s)}`);
  }
  const p = new Deno.Command(Deno.args[1], { args: ['check'], stdin: 'piped', stdout: 'piped' }).spawn(), w = p.stdin.getWriter(); const out = p.output(); await w.write(new TextEncoder().encode(lines.join('\n') + '\n')); await w.close();
  const theirs = new TextDecoder().decode((await out).stdout).trim().split('\n'); let bad = 0; mine.forEach((m, i) => { if (m !== theirs[i] && bad++ < 3) console.log(`game ${i}: ${m} here, ${theirs[i]} there: ${lines[i]}`); });
  console.log(`${N} games: ${bad ? bad + ' WRONG' : 'the same after every move'}`); Deno.exit(bad ? 1 : 0);
}
const games = +(Deno.args[0] || 20), itA = +(Deno.args[1] || 2000), itB = +(Deno.args[2] || itA);
const supply = +(Deno.args[3] || 12), size = +(Deno.args[4] || 7), tie = Deno.args[5] || 'second', bonus = +(Deno.args[6] || 0), shared = Deno.args[7] === 'shared';
const tot = { placed: [0, 0, 0], lost: [0, 0, 0], left: [0, 0, 0] };
const margins = [];
let p1 = 0, draws = 0, aWins = 0, plies = 0, outs = 0, endCounts = [];
const t0 = performance.now();
for (let g = 0; g < games; g++) {
  const r = C.rng("lanterns-test-" + (g + offset));
  const s = L.create({ W: size, H: size, supply, tie, bonus, shared, stones: L.garden(r, size, size) });
  const aIs = g % 2 === 0 ? 1 : 2;            // A plays first in even games
  const placed = [0, 0, 0], lost = [0, 0, 0];
  while (!s.over) {
    const it = s.toMove === aIs ? itA : itB;
    const S = AI.createSearch(s, { random: r });
    S.run(it);
    const p = s.toMove;
    const waves = L.play(s, S.best(), true);
    placed[p]++;
    for (const w of waves) { outs += w.cells.length; lost[w.who] += w.cells.length; }
  }
  for (const p of [1, 2]) { tot.placed[p] += placed[p]; tot.lost[p] += lost[p]; tot.left[p] += s.supply[p]; }
  const w = L.winner(s), c = L.count(s);
  margins.push(c[1] - c[2]);
  if (w === 1) p1++; if (w === 0) draws++; if (w === aIs) aWins++;
  plies += s.ply; endCounts.push(`${c[1]}-${c[2]}`);
}
const secs = (performance.now() - t0) / 1000;
console.log(`${games} games, ${size}x${size}, supply ${supply}${bonus ? '+' + bonus : ''}, ties: ${tie}${shared ? ', shared light' : ''}, A=${itA} B=${itB} iterations`);
console.log(`first player won ${p1}, draws ${draws}, A won ${aWins}; avg plies ${(plies / games).toFixed(1)}, lanterns put out per game ${(outs / games).toFixed(1)}; ${secs.toFixed(1)} s`);
const avg = (a, p) => (a[p] / games).toFixed(1);
console.log(`first player: placed ${avg(tot.placed, 1)}, lost ${avg(tot.lost, 1)}, unplaced ${avg(tot.left, 1)} | second: placed ${avg(tot.placed, 2)}, lost ${avg(tot.lost, 2)}, unplaced ${avg(tot.left, 2)}`);
const hist = {};
for (const m of margins) hist[m] = (hist[m] || 0) + 1;
console.log('margin (first - second): ' + Object.keys(hist).map(Number).sort((a, b) => a - b).map(k => `${k > 0 ? '+' : ''}${k}:${hist[k]}`).join(' '));
if (Deno.env.get('COUNTS')) console.log('final counts: ' + endCounts.join(' '));
