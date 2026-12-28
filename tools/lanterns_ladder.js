// How strong are the players of Lanterns, and what are the chart's chances worth?
//   deno run -A tools/lanterns_ladder.js ladder [games per pair] [who who …]   every pair of them
//   deno run -A tools/lanterns_ladder.js chances <games> <file>                positions and how they ended
//   deno run -A tools/lanterns_ladder.js fit <file> …                          turn those into chances
//   deno run -A tools/lanterns_ladder.js fair <games> <who cuts> [who chooses] [file]   games that begin with
//       “I cut, you choose”: how often does the one who hung the first lantern win?
//   deno run -A tools/lanterns_ladder.js shares <file> …                       the sums of such files, also of
//       those that lanterns_fast.c makes
//   deno run -A tools/lanterns_ladder.js openings <games> <playouts> <file>    games from a first lantern hung
//   deno run -A tools/lanterns_ladder.js owned <file> …                        anywhere, and what they teach:
//       how often its owner wins, by the share of a search's games they win (lanterns_fast.c makes such
//       files several times as fast)
// OFFSET=n starts at another garden, so that several can run side by side. Fierce thinks by the
// clock on the page; here it gets FIERCE playouts a move (30,000 unless told otherwise).
import { load } from './harness.js';
await load('js/corner.js', 'exhibits/lanterns/game.js', 'exhibits/lanterns/ai.js', 'exhibits/lanterns/players.js');
const { Lanterns: L, LanternAI: AI, LanternPlayers: P, Corner: C } = globalThis;
const offset = +(Deno.env.get('OFFSET') || 0), FIERCE = +(Deno.env.get('FIERCE') || 30000);
const [mode = 'ladder', ...args] = Deno.args;

const garden = g => { const r = C.rng('lanterns-ladder-' + g); return { r, s: L.create({ supply: 12, tie: 'first', shared: true, stones: L.garden(r, 7, 7) }) }; };
function move(s, who, last, rnd, seen) {
  const p = P.ALL[who];
  if (p.quick) return p.quick(s, last, rnd).move;
  const S = AI.createSearch(s, { random: rnd });
  S.run(p.iters || FIERCE);
  const st = S.stats();
  if (seen) seen(st[0].rate);
  return P.choose(st, p, rnd);
}
function game(g, a, b, seen) {
  const { r, s } = garden(g), who = [null, a, b], last = [-1, -1, -1];
  while (!s.over) {
    const p = s.toMove, ply = s.ply, m = move(s, who[p], last[3 - p], r, seen && (x => seen(ply, p === 1 ? x : 1 - x, p)));
    last[p] = m;
    L.play(s, m);
  }
  return L.winner(s);
}

if (mode === 'ladder') {
  const games = +(args[0] || 20), who = args.length > 2 ? args.slice(1) : P.order, won = {};
  for (let i = 0; i < who.length; i++) for (let j = i + 1; j < who.length; j++) {
    const a = who[i], b = who[j], t0 = performance.now();
    let wa = 0, first = 0;
    for (let g = 0; g < games; g++) {
      const g2 = offset + (g >> 1), swap = g % 2;             // each garden twice, once each way round
      const w = swap ? game(g2, b, a) : game(g2, a, b);
      if (w === (swap ? 2 : 1)) wa++;
      if (w === 1) first++;
    }
    won[a + '|' + b] = wa;
    console.log(`${a} ${wa} – ${games - wa} ${b}   (whoever went first won ${first}; ${((performance.now() - t0) / 1000).toFixed(0)} s)`);
  }
} else if (mode === 'chances') {
  const out = [], t0 = performance.now();
  for (let g = 0; g < +args[0]; g++) {
    const seen = [], w = game(offset + g, 'thoughtful', 'thoughtful', (ply, x, p) => seen.push([ply, +x.toFixed(4), p]));
    out.push(JSON.stringify({ g: offset + g, w, seen }));
  }
  Deno.writeTextFileSync(args[1], out.join('\n') + '\n');
  console.log(`${out.length} games in ${((performance.now() - t0) / 1000).toFixed(0)} s`);
} else if (mode === 'fair') {
  const [n, a, b = a, file] = args, sum = { games: 0, cutter: 0, took: 0, owner: 0, ties: 0 }, t0 = performance.now();
  const think = (s, who, last, r, cut) => { const p = P.ALL[who]; if (p.quick) return { move: p.quick(s, last, r).move, share: 0.5 }; const even = cut && !p.sample, S = even ? AI.createCut(s, P.owned, { random: r }) : AI.createSearch(s, { random: r }); S.run(p.iters ? p.iters * (even ? P.CUT : 1) : FIERCE); return { move: P.choose(S.stats(), p, r), share: even ? 0 : S.share(), iters: S.iterations }; };
  for (let g = 0; g < +n; g++) {
    const { r, s } = garden(200000 + offset + g), last = [-1, -1, -1]; let who = [null, a, b], took = false;
    const go = m => { last[s.toMove] = m; L.play(s, m); }; go(think(s, a, -1, r, true).move);
    const t = think(s, b, last[1], r); took = P.wants(P.ALL[b], t); if (took) who = [null, b, a]; else go(t.move);
    while (!s.over) go(think(s, who[s.toMove], last[3 - s.toMove], r).move);
    const w = L.winner(s), c = L.count(s), cutter = (w === 1) !== took; sum.games++; if (cutter) sum.cutter++; if (took) sum.took++; if (w === 1) sum.owner++; if (c[1] === c[2]) sum.ties++;
    if (file) Deno.writeTextFileSync(file, JSON.stringify({ g: 200000 + offset + g, a, b, cutter, took, w, tie: c[1] === c[2], share: +t.share.toFixed(4) }) + '\n', { append: true });
  }
  const pc = k => `${sum[k]} (${(100 * sum[k] / sum.games).toFixed(0)}%)`; console.log(`${a} cuts, ${b} chooses: ${sum.games} games, whoever cut won ${pc('cutter')}; the first lantern was taken over ${pc('took')}, its owner won ${pc('owner')}, ties ${pc('ties')}; ${((performance.now() - t0) / 1000).toFixed(0)} s`);
} else if (mode === 'shares') {
  const by = {}; for (const f of args) for (const l of Deno.readTextFileSync(f).split('\n')) if (l.endsWith('}')) { const g = JSON.parse(l), k = `${g.a || g.cuts} cuts, ${g.b || g.chooses} chooses`; (by[k] || (by[k] = [])).push(g); }
  const part = (G, f) => { const n = G.length, p = G.filter(f).length / n; return n ? `${(100 * p).toFixed(1)}% (± ${(100 * Math.sqrt(p * (1 - p) / n)).toFixed(1)})` : '–'; }, won = G => part(G, g => g.w === 1);
  for (const [k, G] of Object.entries(by)) console.log(`${k}: ${G.length} games; whoever cut won ${part(G, g => g.cutter)}; the first lantern was taken over in ${part(G, g => g.took)}; its owner won ${won(G)}: ${won(G.filter(g => g.took))} when it was taken, ${won(G.filter(g => !g.took))} when it was not`);
} else if (mode === 'openings') {
  // openings <games> <playouts a move> <file>: a first lantern hung anywhere, what a search says of it, and who won
  const iters = +args[1], t0 = performance.now(), best = (s, r) => { const S = AI.createSearch(s, { random: r }); S.run(iters); return S; };
  for (let g = 0; g < +args[0]; g++) {
    const { r, s } = garden(100000 + offset + g), buf = new Int16Array(200), n = L.legalMoves(s, buf), m = buf[Math.floor(r() * n)]; L.play(s, m);
    // the share of games that whoever hung it wins: over the whole search, and in the line it likes best
    const S = AI.createSearch(s, { random: r }), seen = []; for (const k of [100, 300, 1000, 3500]) { S.run(k - S.iterations); const st = S.stats(), all = st.reduce((a, x) => a + x.n, 0); seen.push([k, +(1 - st.reduce((a, x) => a + x.rate * x.n, 0) / all).toFixed(4), +(1 - st[0].rate).toFixed(4)]); }
    while (!s.over) L.play(s, best(s, r).best());
    Deno.writeTextFileSync(args[2], JSON.stringify({ g: 100000 + offset + g, m, w: L.winner(s), iters, seen }) + '\n', { append: true });
  }
  console.log(`${args[0]} games in ${((performance.now() - t0) / 1000).toFixed(0)} s`);
} else if (mode === 'owned') {
  // P(whoever hung the first lantern wins) = sigmoid(a + b·logit(share of all the search's games they won)),
  // for every strength in the files and every size of search
  const by = {}; for (const f of args) for (const l of Deno.readTextFileSync(f).split('\n')) if (l.endsWith('}')) { const g = JSON.parse(l); (by[g.iters] || (by[g.iters] = [])).push(g); }
  const logit = p => Math.log(p / (1 - p)), sig = x => 1 / (1 + Math.exp(-x)), pc = x => (100 * x).toFixed(1) + '%';
  function fit(X, y) {
    let a = 0, b = 1, d = 1, h00, h01, h11;
    for (let it = 0; it < 40; it++) {
      let g0 = 0, g1 = 0; h00 = 1e-6; h01 = 0; h11 = 1e-6;
      X.forEach((x, i) => { const p = sig(a + b * x), e = y[i] - p, w = p * (1 - p); g0 += e; g1 += e * x; h00 += w; h01 += w * x; h11 += w * x * x; });
      d = h00 * h11 - h01 * h01; a += (h11 * g0 - h01 * g1) / d; b += (h00 * g1 - h01 * g0) / d;
    }
    return { a, b, ea: Math.sqrt(h11 / d), eb: Math.sqrt(h00 / d), loss: X.reduce((s, x, i) => s - Math.log(y[i] ? sig(a + b * x) : 1 - sig(a + b * x)), 0) / X.length };
  }
  for (const [iters, G] of Object.entries(by)) {
    const y = G.map(g => (g.w === 1 ? 1 : 0)), p = y.reduce((a, b) => a + b, 0) / G.length;
    console.log(`${iters} playouts a move, ${G.length} games: whoever owned the first lantern won ${pc(p)} (± ${pc(Math.sqrt(p * (1 - p) / G.length))}); guessing that every time costs ${(-p * Math.log(p) - (1 - p) * Math.log(1 - p)).toFixed(4)}`);
    G[0].seen.forEach(([k], i) => { const X = G.map(g => logit(Math.min(0.99, Math.max(0.01, g.seen[i][1])))), f = fit(X, y); console.log(`  after ${String(k).padStart(5)}: sigmoid(${f.a.toFixed(3)} ± ${f.ea.toFixed(2)} + ${f.b.toFixed(2)} ± ${f.eb.toFixed(2)} · x), costs ${f.loss.toFixed(4)}, even at a share of ${pc(sig(-f.a / f.b))}`); });
    const s = G.map((g, i) => [g.seen[g.seen.length - 1][1], y[i]]).sort((a, b) => a[0] - b[0]), M = 6, mean = (t, k) => t.reduce((a, x) => a + x[k], 0) / t.length;
    console.log('  in six heaps: ' + Array.from({ length: M }, (_, i) => s.slice(Math.floor(i * s.length / M), Math.floor((i + 1) * s.length / M))).map(t => `a share of ${pc(mean(t, 0))}, won ${pc(mean(t, 1))}`).join('; '));
  }
} else if (mode === 'fit') {
  // P(whoever went first wins) = sigmoid(a + b·ply + (c + d·ply)·logit(share of playouts they won) ± (e + f·ply)),
  // plus when it's their turn. Without the last part the chances swing to and fro with every move.
  const all = args.map(f => Deno.readTextFileSync(f).trim().split('\n').map(l => JSON.parse(l)));
  const rows = gs => gs.flatMap(g => g.seen.map(([ply, r, who]) => { const q = Math.min(0.996, Math.max(0.004, r)), x = Math.log(q / (1 - q)); const e = (who || 1 + ply % 2) === 1 ? 1 : -1; return { ply, f: [1, ply, x, ply * x, e, e * ply], y: g.w === 1 ? 1 : 0, r }; }));
  const M = 6, IX = Array.from({ length: M }, (_, i) => i);
  const p = (w, f) => 1 / (1 + Math.exp(-IX.reduce((s, i) => s + w[i] * f[i], 0)));
  function fit(data) {                                  // Newton's method; a few rounds are plenty
    let w = [0, 0, 1, 0, 0, 0];
    for (let it = 0; it < 30; it++) {
      const g = IX.map(() => 0), H = IX.map(i => IX.map(j => (i === j ? 1e-6 : 0)));
      for (const { f, y } of data) { const q = p(w, f); for (let i = 0; i < M; i++) { g[i] += (y - q) * f[i]; for (let j = 0; j < M; j++) H[i][j] += q * (1 - q) * f[i] * f[j]; } }
      const A = H.map((r, i) => [...r, g[i]]);
      for (let i = 0; i < M; i++) { let b = i; for (let k = i + 1; k < M; k++) if (Math.abs(A[k][i]) > Math.abs(A[b][i])) b = k; [A[i], A[b]] = [A[b], A[i]]; for (let k = 0; k < M; k++) if (k !== i) { const m = A[k][i] / A[i][i]; for (let j = i; j <= M; j++) A[k][j] -= m * A[i][j]; } }
      w = w.map((v, i) => v + A[i][M] / A[i][i]);
    }
    return w;
  }
  const loss = (data, q) => data.reduce((s, d) => { const v = Math.min(0.999, Math.max(0.001, q(d))); return s - Math.log(d.y ? v : 1 - v); }, 0) / data.length;
  const table = (data, q) => { const b = Array.from({ length: 10 }, () => [0, 0, 0]); for (const d of data) { const v = q(d), k = Math.min(9, Math.floor(v * 10)); b[k][0]++; b[k][1] += v; b[k][2] += d.y; } return b.map((x, k) => (x[0] < 15 ? '' : `said ${(x[1] / x[0] * 100).toFixed(0)}%, won ${(x[2] / x[0] * 100).toFixed(0)}% of ${x[0]}`)).filter(Boolean).join('\n  '); };
  const whole = rows(all.flat());
  console.log(`${all.flat().length} games, ${whole.length} positions; whoever went first won ${all.flat().filter(g => g.w === 1).length}`);
  // fitted on every other game and tried on the rest
  const A = rows(all.flat().filter((g, i) => i % 2)), B = rows(all.flat().filter((g, i) => i % 2 === 0)), w = fit(A);
  console.log(`on games it never saw: a loss of ${loss(B, d => p(w, d.f)).toFixed(4)}; the raw share of playouts ${loss(B, d => d.r).toFixed(4)}; a coin ${Math.log(2).toFixed(4)}`);
  console.log('  ' + table(B, d => p(w, d.f)));
  const v = fit(whole);
  console.log(`FIT: [${v.map(x => +x.toFixed(4)).join(', ')}]`);
  // how far the chances jump from one move to the next, in the same games: less is calmer
  const jump = q => { let s = 0, n = 0; for (const g of all.flat()) { const r = rows([g]); for (let i = 1; i < r.length; i++) { s += Math.abs(q(r[i]) - q(r[i - 1])); n++; } } return (s / n * 100).toFixed(1); };
  console.log(`from move to move they change by ${jump(d => p(v, d.f))} points, the raw share by ${jump(d => d.r)}`);
  for (const ply of [0, 6, 12, 18, 22]) console.log(`  after ${ply} moves: ` + [0.3, 0.4, 0.5, 0.6, 0.7].map(r => { const x = Math.log(r / (1 - r)); return `${r * 100}% → ${(p(v, [1, ply, x, ply * x, 1, ply]) * 100).toFixed(0)}/${(p(v, [1, ply, x, ply * x, -1, -ply]) * 100).toFixed(0)}%`; }).join(', '));
}
