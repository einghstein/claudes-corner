// The games in the box, headless: deno run -A tools/games_check.js frogs [how many of each size] | dinner [how many] | clockwork [how many] [size] | crossstitch [how many] [size] | lines | discs | match <hand> <hand> [rounds] [seed]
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
    console.log(`${size}: ${many} ponds, ${S.n} pads, ${S.frogs} frogs; ${mean(ms).toFixed(0)} ms each, ${ms[ms.length - 1].toFixed(0)} at most, ${mean(open).toFixed(1)} pads open at first; steps by rule 1, 2, 3 and by counting what is left: ${[1, 2, 3, 0].map(k => (used[k] / many).toFixed(1)).join(', ')}; neighbours ${JSON.stringify(nbs)}; shortest side ${shortest.toFixed(2)}`);
  }
}
if (what === 'dinner') {
  await load('exhibits/games/seats.js'); const many = +(args[0] || 40), mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  for (const size of args[1] ? [args[1]] : Object.keys(Seats.SIZES)) {
    const S = Seats.SIZES[size], ms = [], wishes = [], quiet = [], types = {}, steps = [], from = []; let hints = 0, spare = 0;
    for (let g = 0; g < many; g++) {
      const t0 = performance.now(), p = Seats.make('t' + g, size); ms.push(performance.now() - t0); const id = `${size} t${g}`; wishes.push(p.wishes.length); quiet.push(p.quiet); steps.push(p.steps); for (const q of p.wishes) types[q.t] = (types[q.t] || 0) + 1;
      if (new Set(p.truth).size !== S.n || new Set(p.who).size !== S.n) bad(`${id}: somebody sits on a lap`); p.wishes.forEach((q, i) => { if (Seats.judge(p, i, p.truth) !== 1) bad(`${id}: wish ${i} (${q.t}) doesn't come true`); if (Seats.judge(p, i, p.truth.map(() => -1)) !== 0) bad(`${id}: wish ${i} (${q.t}) is settled before anybody sits`); });
      { const f = Seats.follow(Seats.open(S.n, p.wishes), S.think); if (f.bad >= 0 || f.can.some((m, i) => m !== 1 << p.truth[i])) bad(`${id}: the thinking that tells stories ends elsewhere`); }
      const c = Seats.count(p, 3); if (c.k !== 1 || c.last.join() !== p.truth.join()) bad(`${id}: ${c.k} seatings fit`); for (let i = 0; i < p.wishes.length; i++) if (Seats.works(S.n, p.wishes.filter((_, j) => j !== i), S.think)) spare++;
      if (JSON.stringify(Seats.make('t' + g, size)) !== JSON.stringify(p)) bad(`${id}: the same word made another party`);
      // follow the hints from an empty table to a full one, with a mistake now and then
      const r = Corner.rng(id), seat = p.truth.map(() => -1); for (let k = 0; k < 60; k++) { if (seat.every((x, i) => x === p.truth[i])) break; if (k % 4 === 1) { const free = p.truth.map((_, x) => x).filter(x => !seat.includes(x)), up = seat.map((x, i) => x < 0 ? i : -1).filter(i => i >= 0); if (up.length > 1) seat[r.pick(up)] = r.pick(free); } const h = Seats.hint(p, seat); if (!h) { bad(`${id}: no hint at ${seat}`); break; } hints++; from.push(h.from.length);
        if (h.wrong) { if (seat[h.guest] !== h.chair || p.truth[h.guest] === h.chair) bad(`${id}: it calls a right one wrong`); seat[h.guest] = -1; } else { if (p.truth[h.guest] !== h.chair) bad(`${id}: a hint puts guest ${h.guest} on ${h.chair}`); const o = seat.indexOf(h.chair); if (o >= 0) seat[o] = -1; seat[h.guest] = h.chair; } } if (seat.join() !== p.truth.join()) bad(`${id}: the hints don't get there`);
    }
    ms.sort((a, b) => a - b); const n = Object.values(types).reduce((a, b) => a + b, 0); from.sort((a, b) => a - b);
    console.log(`${size}: ${many} parties of ${S.n}; ${mean(ms).toFixed(0)} ms each, ${ms[ms.length - 1].toFixed(0)} at most; ${mean(wishes).toFixed(1)} wishes (${Math.min(...wishes)} to ${Math.max(...wishes)}), ${mean(quiet).toFixed(1)} guests without one, ${(spare / many).toFixed(1)} that only help; the opening takes ${mean(steps.map(l => l[0])).toFixed(1)} of them together, the hardest later step ${mean(steps.map(l => Math.max(...l.slice(1)))).toFixed(1)}, all steps ${mean(steps.map(l => l.reduce((a, b) => a + b, 0))).toFixed(1)}; behind a hint ${mean(from).toFixed(1)}, ${from[from.length - 1]} at most`); console.log('  ' + Object.entries(types).sort((a, b) => b[1] - a[1]).map(([t, k]) => `${t} ${(100 * k / n).toFixed(0)}%`).join(', '));
  }
}
if (what === 'clockwork') {
  await load('exhibits/games/train.js'); const many = +(args[0] || 30), mean = a => a.reduce((x, y) => x + y, 0) / a.length, T = Train;
  for (const a of T.KINDS) for (const b of T.KINDS) { const ways = [16, 16 * Math.sqrt(3), 32, 16 * Math.sqrt(7), 48].filter(d => T.meet(d, a, b) === T.MESH); if (ways.length > 1) bad(`${a} and ${b} mesh at two distances`); }
  for (const size of args[1] ? [args[1]] : Object.keys(T.SIZES)) {
    const S = T.SIZES[size], ms = [], luck = [], back = [], states = [], pegs = [], asked = [], hms = []; let worst = 0, off = 0, right = 0, figs = 0;
    for (let g = 0; g < many; g++) {
      let t0 = performance.now(); const p = T.make('t' + g, size), id = `${size} t${g}`, r = Corner.rng(id); ms.push(performance.now() - t0); luck.push(p.luck); back.push(p.back); states.push(p.states); right += p.want.filter(w => w > 0).length; figs += S.wonders; pegs.push(p.x.length); const n = p.x.length, gears = Object.values(p.tray).reduce((a, b) => a + b, 0);
      if (!T.done(p, p.answer)) bad(`${id}: its own answer doesn't run`); if (T.done(p, p.fixed)) bad(`${id}: it runs without a gear`); if (!(p.back > 0)) bad(`${id}: nothing on it can ever go backwards`); if (gears < S.gears[0] || gears > S.gears[1] || p.want.filter(w => w).length !== S.wonders) bad(`${id}: ${gears} gears`); if (T.make('t' + g, size).answer.join() !== p.answer.join()) bad(`${id}: the same word made another plate`);
      for (let i = 0; i < n; i++) { const t = Math.max(8, p.answer[i]); if (p.x[i] < t || p.y[i] < t || p.x[i] > p.W - t || p.y[i] > p.H - t) bad(`${id}: a gear sticks out over the edge`); for (let j = 0; j < i; j++) { if (p.d[i][j] < 15.9) bad(`${id}: pegs ${i} and ${j} are too near`); if (p.answer[i] && p.answer[j] && T.meet(p.d[i][j], p.answer[i], p.answer[j]) === T.CLASH) bad(`${id}: teeth clash in the answer`); if (p.fixed[i] && p.fixed[j] && T.meet(p.d[i][j], p.fixed[i], p.fixed[j])) bad(`${id}: a wonder touches another, or the spring`); } }
      // somebody who only ever adds a gear that turns, any one: as often lucky as the box says?
      const legal = on => { const t = T.run(p, on), rest = T.left(p, on), l = []; for (const k of T.KINDS) if (rest[k] > 0) for (let i = 0; i < n; i++) if (!on[i] && T.fits(p, on, i, k) && on.some((o, j) => o && t.turn[j] && T.meet(p.d[i][j], k, o) === T.MESH)) { on[i] = k; if (!T.run(p, on).jam) l.push([i, k]); on[i] = 0; } return l; };
      if (g < 8 && p.states < 9000) { const N = size === 'watch' ? 1500 : 500; let won = 0, wrong = 0; for (let k = 0; k < N; k++) { const on = p.fixed.slice(); let was = false; for (;;) { const t = T.run(p, on); if (p.want.some((w, i) => w && t.turn[i] === -w)) was = true; const l = legal(on); if (!l.length) break; const [i, q] = r.pick(l); on[i] = q; } if (T.done(p, on)) won++; if (was) wrong++; }
        for (const [what, got, said] of [['lucky', won, p.luck], ['backwards', wrong, p.back]]) { const e = (got / N - said) / Math.sqrt(Math.max(said * (1 - said), 1 / N) / N); worst = Math.max(worst, Math.abs(e)); if (Math.abs(e) > 4.5) bad(`${id}: ${what} ${got} times in ${N}, said ${said}`); } }
      // follow the hints, and do something silly now and then
      const on = p.fixed.slice(); let k = 0; for (; k < 60 && !T.done(p, on); k++) {
        if (k % 3 === 1) { const l = [], rest = T.left(p, on); for (const t of T.KINDS) if (rest[t] > 0) for (let i = 0; i < n; i++) if (!on[i] && T.fits(p, on, i, t)) l.push([i, t]); if (l.length) { const [i, t] = r.pick(l); on[i] = t; continue; } }
        t0 = performance.now(); const h = T.hint(p, on); hms.push(performance.now() - t0); if (!h || h.away && !h.away.length) { bad(`${id}: no hint`); break; } if (h.add) { const [i, t] = h.add; if (on[i] || !T.fits(p, on, i, t) || !(T.left(p, on)[t] > 0)) { bad(`${id}: a hint that can't be followed`); break; } on[i] = t; } else { for (const i of h.away) { if (!on[i] || p.fixed[i]) bad(`${id}: a hint takes away what isn't there`); on[i] = 0; } if (h.away.length > 2) off++; }
      } if (!T.done(p, on)) bad(`${id}: the hints don't get there`); asked.push(k);
    }
    const at = (l, f) => l.slice().sort((a, b) => a - b)[Math.floor(l.length * f)]; if (many > 19 && Math.abs(right / figs - 0.5) > 0.2) bad(`${size}: ${right} of ${figs} figures go clockwise`); console.log(`${size}: ${many} plates, ${mean(ms).toFixed(0)} ms each, ${Math.max(...ms).toFixed(0)} at most; ${mean(pegs).toFixed(0)} pegs; done by luck ${(100 * at(luck, 0.1)).toFixed(2)}, ${(100 * at(luck, 0.5)).toFixed(2)}, ${(100 * at(luck, 0.9)).toFixed(2)}% (a tenth, half, nine tenths of the plates), a figure goes backwards in ${(100 * at(back, 0.1)).toFixed(0)}, ${(100 * at(back, 0.5)).toFixed(0)}, ${(100 * at(back, 0.9)).toFixed(0)}% of such tries, ${right} of ${figs} figures clockwise; ${at(states, 0.5)} states; the furthest that ${size === 'watch' ? 1500 : 500} lucky tries were off: ${worst.toFixed(1)} errors; a hint takes ${mean(hms).toFixed(0)} ms, ${Math.max(...hms).toFixed(0)} at most, ${off} times it had to look at the answer`);
  }
}
if (what === 'discs' || what === 'match') await load('exhibits/games/discs.js');
// Cross-stitch: what the solver says about one line, held against every way there is to lay it
if (what === 'lines') {
  await load('exhibits/games/motifs.js', 'exhibits/games/stitch.js'); const r = Corner.rng('lines'), Q = Stitch; let none = 0, some = 0, runs = 0;
  for (let g = 0; g < +(args[0] || 6000); g++) {
    const n = r.int(3, 9), T = r.int(1, 3), all = (2 << T) - 1, truth = Array.from({ length: n }, () => r.chance(0.35) ? 0 : r.int(1, T)), clues = r.chance(0.8) ? Q.runs(truth) : Array.from({ length: r.int(0, 3) }, () => [r.int(1, 3), r.int(1, T)]), can = truth.map(c => r.chance(0.55) ? all : r.chance(0.92) ? 1 << c | (r.chance(0.5) ? 1 << r.int(0, T) : 0) : 1 << r.int(0, T));
    // every way, one after the other
    const ways = [], line = new Array(n).fill(0), lay = (j, from) => { if (j === clues.length) { if (line.every((c, i) => can[i] >> c & 1)) ways.push(line.slice()); return; } const [len, c] = clues[j]; for (let x = from; x + len <= n; x++) { if (j && clues[j - 1][1] === c && x > 0 && line[x - 1] === c) continue; for (let k = 0; k < len; k++) line[x + k] = c; lay(j + 1, x + len); for (let k = 0; k < len; k++) line[x + k] = 0; } }; lay(0, 0);
    const ends = [], out = Q.look(can, clues, ends), want = ways.length ? can.map((_, i) => ways.reduce((a, w) => a | 1 << w[i], 0)) : null; if (JSON.stringify(out) !== JSON.stringify(want)) bad(`${JSON.stringify(can)} with ${JSON.stringify(clues)}: ${out}, but it is ${want}`);
    if (ways.length) { some++; clues.forEach(([len, c], j) => { const real = new Set(ways.map(w => { let x = 0, k = -1; while (x < n) { if (w[x]) { let e = x; while (e < n && w[e] === w[x]) e++; if (++k === j) return e; x = e; } else x++; } return -1; })); runs++; if ([...real].sort((a, b) => a - b).join() !== (ends[j] || []).slice().sort((a, b) => a - b).join()) bad(`run ${j} of ${JSON.stringify(clues)} in ${can}: ends ${ends[j]}, but it is ${[...real]}`); }); } else none++;
  }
  console.log(`${some} lines that can be laid and ${none} that can't, ${runs} runs: the same as trying out every way`);
}
if (what === 'crossstitch') {
  await load('exhibits/games/motifs.js', 'exhibits/games/stitch.js'); const Q = Stitch, M = Motifs, mid = (l, q = 0.5) => l.slice().sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * q))];
  // how many pictures fit the numbers, two at most: row after row, every way to lay it, as long as the columns can still work out
  const fits = p => {
    const n = p.n, rows = p.rows.map(c => { const l = [], line = new Array(n).fill(0), lay = (j, from) => { if (j === c.length) { l.push(line.slice()); return; } const [len, k] = c[j]; let rest = 0; for (let i = j + 1; i < c.length; i++) rest += c[i][0]; for (let x = from; x + len + rest <= n; x++) { if (j && c[j - 1][1] === k && x > 0 && line[x - 1] === k) continue; for (let i = 0; i < len; i++) line[x + i] = k; lay(j + 1, x + len); for (let i = 0; i < len; i++) line[x + i] = 0; } }; lay(0, 0); return l; });
    // a column so far: which run it is in, and how much of it is there
    let found = 0, seen = 0; const at = Array.from({ length: n + 1 }, () => new Int16Array(n * 2)), go = y => { if (found > 1 || seen > 4e6) return; if (y === n) { for (let x = 0; x < n; x++) if (at[n][x * 2] < p.cols[x].length && !(at[n][x * 2] === p.cols[x].length - 1 && at[n][x * 2 + 1] === p.cols[x][at[n][x * 2]][0])) return; found++; return; }
      for (const l of rows[y]) { let ok = true; seen++; for (let x = 0; x < n && ok; x++) { const c = p.cols[x]; let j = at[y][x * 2], m = at[y][x * 2 + 1], k = l[x]; if (m && (k !== c[j][1] || m === c[j][0])) { if (m !== c[j][0]) ok = false; else { const was = c[j][1]; j++; m = 0; if (k && was === k) ok = false; } } if (ok && k) { if (j >= c.length || c[j][1] !== k) ok = false; else m++; } if (ok) { let rest = 0; for (let i = j; i < c.length; i++) rest += c[i][0]; if (rest - m > n - y - 1) ok = false; } at[y + 1][x * 2] = j; at[y + 1][x * 2 + 1] = m; } if (ok) go(y + 1); if (found > 1) return; } }; go(0); return seen > 4e6 ? -1 : found;
  };
  for (const size of args[1] ? [args[1]] : Object.keys(Q.SIZES)) {
    const S = Q.SIZES[size], many = +(args[0] || 60), ms = [], rounds = [], alone = [], hints = [], ids = {}, changed = []; let one = 0, open = 0, pins = 0, over = 0;
    for (let g = 0; g < many; g++) {
      const id = `${size} t${g}`, t0 = performance.now(), p = Q.make('t' + g, size); ms.push(performance.now() - t0); ids[p.id] = (ids[p.id] || 0) + 1; rounds.push(p.rounds); alone.push(100 * p.alone); changed.push(p.changed); if (p.off) over++; const n = p.n;
      if (n !== S.n || p.g.length !== n * n || p.threads.length > S.threads || p.threads.length < 2 || Math.max(...p.g) !== p.threads.length || !p.name) bad(`${id}: ${n} wide, ${p.threads.length} threads, “${p.name}”`); if (!p.off && (Math.max(...p.rows.map(l => l.length)) > S.rows || Math.max(...p.cols.map(l => l.length)) > S.cols)) bad(`${id}: too many numbers`);
      // the numbers, counted another way
      for (let k = 0; k < n; k++) for (const [clue, get] of [[p.rows[k], x => p.g[k * n + x]], [p.cols[k], y => p.g[y * n + k]]]) { const l = []; let was = 0; for (let i = 0; i < n; i++) { const c = get(i); if (c && c === was) l[l.length - 1][0]++; else if (c) l.push([1, c]); was = c; } if (JSON.stringify(l) !== JSON.stringify(clue)) bad(`${id}: line ${k} says ${JSON.stringify(clue)}, but it is ${JSON.stringify(l)}`); }
      const s = Q.solve(p); if (!s.done || s.known.some((v, i) => v !== 1 << p.g[i])) bad(`${id}: line by line it comes out differently`); const f = g < 60 ? fits(p) : -1; if (f === 1) one++; else if (f >= 0) bad(`${id}: ${f} pictures fit the numbers`); else open++;
      // nothing but hints, from the bare cloth to the end; what they say has to be true, and so do the numbers that fade
      let now = p.g.map(() => 0), h, k = 0; while (!Q.done(p, now) && k++ < 400 && (h = Q.hint(p, now))) { if (h.wrong || !h.at.length) { bad(`${id}: a hint without anything in it`); break; } for (const [i, c] of h.at) { if (c !== p.g[i]) bad(`${id}: a hint puts ${c} where ${p.g[i]} belongs`); now[i] = c || -1; } for (let j = 0; j < 2 * n; j++) { const l = Q.settled(p, now, j); pins += l.filter(Boolean).length; if (l.some(Boolean)) { const at2 = Q.lineOf(n, j); let x = 0, m = -1; while (x < n) { const c = p.g[at2[x]]; if (!c) { x++; continue; } let e = x, all = true; while (e < n && p.g[at2[e]] === c) { if (now[at2[e]] !== c) all = false; e++; } if (l[++m] && !all) bad(`${id}: number ${m} of line ${j} fades too early`); x = e; } } if (Q.state(p, now, j) < 0) bad(`${id}: line ${j} is called impossible`); } } if (!Q.done(p, now)) bad(`${id}: the hints don't get there`); hints.push(k);
      // something wrong gets found, all of it and nothing else
      const r = Corner.rng(id), x = [0, 1, 2].map(() => r.int(0, n * n - 1)), w = now.slice(); for (const i of x) w[i] = p.g[i] ? r.chance(0.5) ? -1 : p.g[i] % p.threads.length + 1 : 1; const t = Q.hint(p, w); if (!t || !t.wrong || t.wrong.join() !== [...new Set(x)].sort((a, b) => a - b).join()) bad(`${id}: wrong at ${x}, found ${t && t.wrong}`);
      if (JSON.stringify(Q.make('t' + g, size).g) !== JSON.stringify(p.g)) bad(`${id}: the same word made another picture`);
    }
    for (const id of M.IDS) if (M.LIST[id].from <= S.n && Q.make(id, size).id !== id) bad(`${size}: the word ${id} gives something else`);
    console.log(`${size}: ${many} cloths, ${mid(ms).toFixed(0)} ms each, ${Math.max(...ms).toFixed(0)} at most; rows and columns take turns ${mid(rounds, 0.1)}/${mid(rounds)}/${mid(rounds, 0.9)} times; single lines give away ${mid(alone, 0.1).toFixed(0)}/${mid(alone).toFixed(0)}/${mid(alone, 0.9).toFixed(0)}%; ${mid(hints)} hints from nothing to the end; ${pins} numbers faded, all rightly; stitches changed ${changed.reduce((a, b) => a + b, 0)}; ${one} with only one picture by trying everything${open ? `, ${open} not tried` : ''}; ${over} outside the limits; ${Object.keys(ids).length} kinds: ${Object.entries(ids).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  }
  for (const [w, id] of [['Kitty', 'cat'], ['two whales', 'whale'], ['day:2026-12-28', ''], ['constructor', ''], ['the sea', 'whale'], ['cherries', '']]) if (M.called(w) !== id) bad(`“${w}” means ${M.called(w) || 'nothing'}`);
}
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
