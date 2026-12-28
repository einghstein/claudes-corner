/* Lanterns — who can sit down at the board, and how they think without stopping the page. Three
   of them search (ai.js), each for a different time. Two don't look ahead at all: the Copycat
   answers with the mirror image, and the Moth flies at whatever it can put out right now.
   Exposes window.LanternPlayers. */
(function () {
  'use strict';
  const L = window.Lanterns, AI = window.LanternAI;

  // in the order of their strength, measured with tools/lanterns_ladder.js
  const ALL = {
    copycat: { name: 'Copycat', about: 'Answers with the mirror image.', busy: 'is counting squares…', quick: copycat, takes: false, eyes: 'is thinking of a copy…' },
    gentle: { name: 'Gentle', about: 'Looks a little, plays what it likes.', busy: 'is looking around…', iters: 350, sample: true },
    moth: { name: 'Moth', about: 'Puts out what it can. Never looks ahead.', busy: 'is looking for something to put out…', quick: moth, takes: true, eyes: 'is drawn to the light…' },
    thoughtful: { name: 'Thoughtful', about: 'Plays 3,500 games in its head each move.', busy: 'is thinking…', iters: 3500 },
    fierce: { name: 'Fierce', about: 'Plays games in its head for 2.6 seconds.', busy: 'is thinking…', ms: 2600 },
  };

  // The board turned half way round. Rows stay rows and diagonals stay diagonals, so the kind of
  // lantern stays too. (I kept the stones out of mirrored pairs to stop this. It loses without
  // any stones as well: whoever hangs a lantern puts out first, and then there's nothing to copy.)
  function copycat(s, last) {
    const marks = new Float32Array(s.N), mid = (s.N - 1) / 2;
    const want = last >= 0 ? s.N - 1 - (last >> 1) : mid, k = last >= 0 ? last & 1 : 0;
    let best = -1, bd = 1e9;
    for (let i = 0; i < s.N; i++) {
      if (!L.canPlace(s, s.toMove, i)) continue;
      const d = Math.hypot(i % s.W - want % s.W, ((i / s.W) | 0) - ((want / s.W) | 0));
      if (d < bd) { bd = d; best = i; }
    }
    if (best >= 0) marks[best] = 1;
    return { move: best < 0 ? -1 : best * 2 + k, marks };
  }

  // Tries every lantern it could hang and counts what goes out: theirs for it, its own against.
  // Between equals it prefers the brightest square, as moths do.
  function moth(s, last, rnd) {
    const marks = new Float32Array(s.N), buf = new Int16Array(s.N * 2 + 2), t = L.clone(s);
    const n = L.legalMoves(s, buf), me = s.toMove, was = L.count(s);
    let best = -1, bv = -1e9;
    for (let a = 0; a < n; a++) {
      const m = buf[a], i = m >> 1;
      L.play(L.copy(t, s), m);
      const c = L.count(t), gain = (was[3 - me] - c[3 - me]) - (was[me] + 1 - c[me]);
      const v = gain * 10 + s.lit[1][i] + s.lit[2][i] + rnd() * 0.5;
      marks[i] = Math.max(marks[i], gain > 0 ? gain : gain === 0 ? 0.12 * (1 + s.lit[1][i] + s.lit[2][i]) : 0);
      if (v > bv) { bv = v; best = m; }
    }
    return { move: best, marks };
  }

  // which of the moves it looked at a searcher plays; the gentle one picks among those it liked
  function choose(stats, p, rnd) {
    if (!stats.length) return -1;
    if (!p.sample) return stats[0].move;
    let tot = 0;
    for (const x of stats) tot += x.n * x.n;
    let r = rnd() * tot;
    for (const x of stats) { r -= x.n * x.n; if (r <= 0) return x.move; }
    return stats[0].move;
  }

  // looking for an even first lantern takes more games than an ordinary move
  const CUT = 6;

  // a message channel runs the next slice right away, without the 4 ms floor of nested timeouts
  const queue = [];
  let channel = null;
  function soon(f) {
    if (!channel) { channel = new MessageChannel(); channel.port1.onmessage = () => { const g = queue.shift(); if (g) g(); }; }
    queue.push(f); channel.port2.postMessage(0);
  }

  // Let player p think about s, in short slices so the page stays alive. `last` is the other
  // side's last move, `least` how long to take at the very least. Calls step(th) as it goes on
  // and done(move, th) at the end; th.stop() makes it forget the whole thing. With `fair` this is
  // a first lantern that the other side may take over: then those who look ahead want an even one.
  function think(p, s, last, { least = 0, fair, step, done }) {
    let alive = true;
    const cut = fair && evens(p), most = p.iters * (cut ? CUT : 1);
    const t0 = performance.now();
    const th = { by: s.toMove, counts: new Float32Array(s.N), iters: 0, best: -1, rate: 0.5, share: 0.5, stop() { alive = false; } };
    const finish = move => setTimeout(() => { if (alive) { alive = false; done(move, th); } }, Math.max(0, least - (performance.now() - t0)));
    if (p.quick) {
      const q = p.quick(s, last, Math.random);
      th.counts.set(q.marks); th.best = q.move;
      finish(q.move);
      return th;
    }
    const S = cut ? AI.createCut(s, owned) : AI.createSearch(s);
    const slice = () => {
      if (!alive) return;
      S.runFor(14, most || Infinity);
      const st = S.stats();
      th.counts.fill(0);
      for (const x of st) th.counts[x.move >> 1] += x.n;
      th.best = st.length ? st[0].move : -1;
      th.rate = st.length ? st[0].rate : 0.5;
      th.iters = S.iterations; th.share = S.share ? S.share() : 0.5;
      if (step) step(th);
      if (most ? S.iterations < most : performance.now() - t0 < p.ms) soon(slice);
      else finish(choose(st, p, Math.random));
    };
    setTimeout(slice, 40);
    return th;
  }

  // How often a random game from here is won isn't how often a real one is. These numbers turn
  // the one into the other: fitted to 480 games between two Thoughtful players, with
  // tools/lanterns_ladder.js. `share` and the result are for whoever went first. The search
  // flatters whoever is to move, so whose turn it is counts too; without that the chances swing
  // to and fro with every lantern.
  const FIT = [0.0349, -0.0222, 1.2112, -0.014, -0.4786, -0.0099];
  function chance(share, ply, toMove) {
    const r = Math.min(0.996, Math.max(0.004, share)), x = Math.log(r / (1 - r));
    return 1 / (1 + Math.exp(-(FIT[0] + FIT[1] * ply + (FIT[2] + FIT[3] * ply) * x + (toMove === 1 ? 1 : -1) * (FIT[4] + FIT[5] * ply))));
  }

  // How often the owner of a first lantern goes on to win, by the share of a search's games that they
  // win and by how many games that search was: the more of them, the more a small lead means. Fitted
  // to 1,800 games between two Thoughtful players and 270 between two Fierce ones that began with a
  // lantern hung anywhere at all.
  function owned(share, games) {
    const r = Math.min(0.99, Math.max(0.01, share)), d = Math.log10(Math.min(40000, Math.max(100, games))) - 2;
    return 1 / (1 + Math.exp(Math.min(0.76, 0.29 + 0.33 * d) - (0.59 + 1.45 * d) * Math.log(r / (1 - r))));
  }
  // Would p take the first lantern over? The Moth can't resist a light and the Copycat needs one to
  // copy. The rest go by what they have just thought about it.
  const wants = (p, th) => (p.takes == null ? owned(th.share, th.iters) > 0.5 : p.takes);

  // who looks for an even first lantern, and what to say of p while it thinks: about the first one of all, or
  // about one it may take over
  const evens = p => !p.quick && !p.sample;
  const doing = (p, first, offered) => (first && evens(p) ? 'is looking for an even start…' : offered ? p.eyes || 'is wondering whether to take it over…' : p.busy);

  window.LanternPlayers = { ALL, order: Object.keys(ALL), choose, think, chance, owned, wants, evens, doing, CUT };
})();
