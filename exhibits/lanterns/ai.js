/* Lanterns — the opponent: Monte Carlo tree search. It plays thousands of quick random games
   from the current position, steering more and more of them toward the moves that keep
   winning (UCT). The UI runs it in short slices so the page stays responsive, and can show
   how much attention each square is getting. Exposes window.LanternAI. */
(function () {
  'use strict';
  const L = window.Lanterns;

  function Node(parent, move, mover) {
    this.parent = parent; this.move = move; this.mover = mover;
    this.children = []; this.untried = null;
    this.n = 0; this.w = 0;
  }

  function createSearch(root, opts = {}) {
    const rnd = opts.random || Math.random;
    const C = opts.c || 0.9;
    const buf = new Int16Array(root.N * 2 + 2), work = L.clone(root), N = root.N;
    const top = new Node(null, -1, 0);
    let iterations = 0;

    function untriedFor(node, s) {
      const n = L.legalMoves(s, buf);
      const a = Array.from(buf.subarray(0, n));
      for (let i = a.length - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; const t = a[i]; a[i] = a[j]; a[j] = t; }
      node.untried = a;
    }

    // a quick game to the end, every allowed move as likely as any other: try squares blindly,
    // and only when a dozen were no good make the list (whoever is to move always has one)
    function playout(s) {
      let guard = 0;
      while (!s.over && guard++ < 200) {
        const p = s.toMove;
        let m = -1;
        for (let t = 0; t < 12; t++) { const r = (rnd() * N * 2) | 0; if (L.canPlace(s, p, r >> 1)) { m = r; break; } }
        if (m < 0) {
          const n = L.legalMoves(s, buf);
          if (!n) break;
          m = buf[(rnd() * n) | 0];
        }
        L.play(s, m);
      }
      return L.winner(s);
    }

    function iterate() {
      const s = L.copy(work, root);
      let node = top;
      if (!node.untried) untriedFor(node, s);
      // select
      while (node.untried.length === 0 && node.children.length && !s.over) {
        let best = null, bv = -1;
        const ln = Math.log(node.n);
        for (const ch of node.children) {
          const v = ch.w / ch.n + C * Math.sqrt(ln / ch.n);
          if (v > bv) { bv = v; best = ch; }
        }
        node = best;
        L.play(s, node.move);
        if (!node.untried) untriedFor(node, s);
      }
      // expand
      if (!s.over && node.untried.length) {
        const m = node.untried.pop();
        const mover = s.toMove;
        L.play(s, m);
        const ch = new Node(node, m, mover);
        node.children.push(ch);
        node = ch;
        untriedFor(node, s);
      }
      // simulate and back up
      const w = s.over ? L.winner(s) : playout(s);
      for (let nd = node; nd; nd = nd.parent) {
        nd.n++;
        if (w === 0) nd.w += 0.5; else if (nd.mover === w) nd.w += 1;
      }
      iterations++;
    }

    return {
      run(k) { for (let i = 0; i < k; i++) iterate(); return iterations; },
      // for so many milliseconds, but no further than `cap` playouts
      runFor(ms, cap = Infinity) { const t0 = performance.now(); do { for (let i = 0; i < 20 && iterations < cap; i++) iterate(); } while (iterations < cap && performance.now() - t0 < ms); return iterations; },
      get iterations() { return iterations; },
      best() {
        let b = null;
        for (const ch of top.children) if (!b || ch.n > b.n) b = ch;
        return b ? b.move : -1;
      },
      // per root move: visits and the share of playouts it won for the side to move
      stats() { return top.children.map(ch => ({ move: ch.move, n: ch.n, rate: ch.w / ch.n })).sort((a, b) => b.n - a.n); },
      confidence() { const b = top.children.reduce((a, ch) => (!a || ch.n > a.n ? ch : a), null); return b ? b.w / b.n : 0.5; },
    };
  }

  window.LanternAI = { createSearch };
})();
