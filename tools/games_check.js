// The games in the box, headless: deno run -A tools/games_check.js frogs [how many of each size] | discs | match <hand> <hand> [rounds] [seed]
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
if (what === 'discs' || what === 'match') await load('exhibits/games/discs.js');
if (what === 'discs') {
  const D = Discs, B = D.B, r = Corner.rng('discs'), near = (a, b, e = 1e-6) => Math.abs(a - b) < e, put = (s, side, x, y) => { const i = s.n++; s.who[i] = side; s.at[i] = D.ON; s.x[i] = x; s.y[i] = y; return i; }, UP = -Math.PI / 2;
  // how it slides: v² = 2 a d, and most of the speed goes over in a full hit
  { const s = D.board(); D.shoot(s, 0, 11, 6, UP, 20); D.settle(s); if (!near(6 - s.y[0], 400 / 2 / B.slow, 0.02)) bad('a disc slides ' + (6 - s.y[0])); }
  { const s = D.board(), a = put(s, 1, 8, 0); D.shoot(s, 0, 8, 8, UP, 80); while (!s.moved[a]) D.step(s); const v = -s.vy[a], u = -s.vy[1]; if (!near(u / v, (1 - B.bounce) / (1 + B.bounce), 0.02)) bad(`a full hit shares the speed ${u} : ${v}`); }
  // many random boards and shots: nothing gains speed, overlaps, or behaves differently the second time
  let most = 0, shots = 0, steps = 0; const t0 = performance.now(), mirror = [];
  for (let g = 0; g < 700; g++) {
    const s = D.board(), n = r.int(0, 11); for (let i = 0; i < n; i++) { let x, y, k = 0; do { const a = r() * 6.283, d = Math.sqrt(r()) * 11; x = Math.cos(a) * d; y = Math.sin(a) * d; } while (k++ < 60 && (!D.free(s, x, y) || D.PEG.some(p => Math.hypot(p[0] - x, p[1] - y) < B.r + B.peg) || Math.hypot(x, y) < 0.7)); if (k < 60) put(s, r.int(0, 1), x, y); }
    const side = r.int(0, 1), turn = r.float(-1, 1), [x, y] = D.spot(side, turn); if (!D.free(s, x, y)) continue; const angle = Math.atan2(-y, -x) + r.float(-0.7, 0.7), speed = r.float(20, 150), again = D.copy(s), flip = D.copy(s); for (let i = 0; i < s.n; i++) flip.x[i] = -s.x[i];
    D.shoot(s, side, x, y, angle, speed); D.shoot(again, side, x, y, angle, speed); D.shoot(flip, side, -x, y, Math.PI - angle, speed); let e = 1e9, h; shots++;
    while ((h = D.step(s))) { steps++; let q = 0; for (let i = 0; i < s.n; i++) if (s.at[i] === D.ON) q += s.vx[i] ** 2 + s.vy[i] ** 2; if (q > e * 1.0001) bad(`shot ${g}: speed out of nothing, ${e} to ${q}`); e = q; most = Math.max(most, q); }
    D.settle(again); D.settle(flip); for (let i = 0; i < s.n; i++) { if (s.x[i] !== again.x[i] || s.y[i] !== again.y[i] || s.at[i] !== again.at[i]) bad(`shot ${g}: not the same the second time`); if (s.at[i] === D.ON && flip.at[i] === D.ON) mirror.push(Math.hypot(s.x[i] + flip.x[i], s.y[i] - flip.y[i])); }
    for (let i = 0; i < s.n; i++) if (s.at[i] === D.ON) { for (let j = 0; j < i; j++) if (s.at[j] === D.ON && Math.hypot(s.x[i] - s.x[j], s.y[i] - s.y[j]) < 2 * B.r - 0.02) bad(`shot ${g}: discs ${i} and ${j} lie in each other, ${Math.hypot(s.x[i] - s.x[j], s.y[i] - s.y[j])}`); for (const p of D.PEG) if (Math.hypot(s.x[i] - p[0], s.y[i] - p[1]) < B.r + B.peg - 0.02) bad(`shot ${g}: disc ${i} lies in a peg`); if (Math.hypot(s.x[i], s.y[i]) < 0.6 && !s.full) bad(`shot ${g}: a disc lies on the hole`); }
  }
  mirror.sort((a, b) => a - b); if (mirror[Math.floor(mirror.length * 0.9)] > 0.01) bad(`a mirrored board plays differently: ${mirror[Math.floor(mirror.length * 0.9)]}`); const ms = performance.now() - t0;
  // the rules, one by one
  const rule = (name, set, shot, want) => { const s = D.board(); for (const [k, x, y] of set) put(s, k, x, y); D.shoot(s, 0, ...shot); D.settle(s); const j = D.judge(s), got = want(s, j); if (got !== true) bad(`${name}: ${got}`); }, off = (s, i) => s.at[i] === D.GONE, on = (s, i) => s.at[i] === D.ON, me = s => s.shot;
  rule('an open shot that stops short comes off', [], [0, 12, UP, 24], (s, j) => !j.fair && off(s, 0) || 'stayed'); rule('an open shot into the inner circle stays', [], [0, 12, UP - 0.06, 33], (s, j) => j.fair && on(s, 0) || JSON.stringify([j.fair, s.at[0], s.x[0], s.y[0]]));
  rule('an open twenty counts and is taken off', [], [0, 12, UP, 41], (s, j) => j.fair && s.at[0] === D.KEPT && s.twenties[0] === 1 && D.count(s)[0] === 20 || s.at[0]); rule('a shot that misses comes off', [[1, 6, 0]], [0, 12, UP, 41], (s, j) => !j.fair && off(s, 1) && s.twenties[0] === 0 && on(s, 0) || 'it counted');
  rule('a hit stays', [[1, 6, 5]], [6, 10.4, UP, 60], (s, j) => j.fair && on(s, 1) || JSON.stringify([j.fair, s.at[1], s.y[1]])); rule('a hit by way of one of yours is a hit', [[0, 6, 5], [1, 6, 3]], [6, 10.4, UP, 90], (s, j) => j.fair || 'not fair'); rule('yours moved by a miss come off too', [[0, 6, 5], [1, -6, 0]], [6, 10.4, UP, 60], (s, j) => !j.fair && off(s, 0) && off(s, 2) && on(s, 1) || 'something stayed');
  rule('theirs knocked in counts for them', [[1, 0, 1.6]], [0, 12, UP, 45], (s, j) => s.twenties[1] === 1 && D.count(s)[1] === 20 || JSON.stringify([s.at[0], s.y[0]])); rule('what touches the outer line comes off', [[0, 11, 3], [1, 6, 5]], [6, 10.4, UP, 60], (s, j) => j.fair && off(s, 0) === (Math.hypot(11, 3) + B.r >= B.line) || 'wrong');
  for (const [d, w] of [[4 - B.r - 0.01, 15], [4 - B.r + 0.01, 10], [8 - B.r - 0.01, 10], [8 - B.r + 0.01, 5], [12 - B.r - 0.01, 5], [12 - B.r + 0.01, 0]]) if (D.worth(d) !== w) bad(`${d} from the middle is worth ${D.worth(d)}`);
  const made = Object.keys(D.HANDS).map(h => { let n = 0; for (let k = 0; k < 1500; k++) { const s = D.board(), c = D.hand({ x: 0, y: 12, angle: UP, speed: 41 }, h, r); D.shoot(s, 0, c.x, c.y, c.angle, c.speed); D.settle(s); if (s.at[0] === D.HOLE) n++; } return `${h} ${(n / 15).toFixed(0)}%`; });
  console.log(`${shots} shots, ${(steps / shots).toFixed(0)} steps and ${(ms / shots / 3).toFixed(2)} ms each; open twenties: ${made.join(', ')}`);
}
if (what === 'match') {
  const D = Discs, [p = 'steady', q = 'gentle', N = 24, seed = '1'] = args, rr = Corner.rng('m' + seed), won = [0, 0, 0], sc = [0, 0], tw = [0, 0], fair = [0, 0]; let sq = 0, ms = 0;
  for (let g = 0; g < +N; g++) { const s = D.board(), left = [8, 8]; let side = g % 2; while (left[0] + left[1]) { left[side]--; const t0 = performance.now(), it = D.think(s, side, side ? q : p, left[side], left[1 - side], rr); let c; while (!(c = it.next()).done); ms += performance.now() - t0; const h = D.hand(c.value, side ? q : p, rr); D.shoot(s, side, h.x, h.y, h.angle, h.speed); D.settle(s); if (D.judge(s).fair) fair[side]++; side = 1 - side; } const c = D.count(s); sc[0] += c[0]; sc[1] += c[1]; tw[0] += s.twenties[0]; tw[1] += s.twenties[1]; sq += (c[0] - c[1]) ** 2; won[c[0] > c[1] ? 0 : c[1] > c[0] ? 1 : 2]++; }
  const d = (sc[0] - sc[1]) / N; console.log(`${p} against ${q}, ${N} rounds: won ${won.join('/')} (yours, theirs, even), ${d.toFixed(1)} (± ${(Math.sqrt((sq / N - d * d) / N)).toFixed(1)}) points a round; twenties ${tw.map(t => (t / N).toFixed(1)).join(' : ')}; fair shots ${fair.map(f => (f / N / 0.08).toFixed(0) + '%').join(' : ')}; ${(ms / N / 16).toFixed(0)} ms to think about a shot`);
}
console.log(wrong ? `${wrong} things wrong` : 'all fine'); Deno.exit(wrong ? 1 : 0);
