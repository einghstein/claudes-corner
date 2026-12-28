/* Lanterns — watching: two of the players sit down against each other and you look on. The game
   is kept as a list of moves, so you can go back to any of them and on again. After every move a
   search that takes no sides says whose chances are better, and a chart keeps the whole story.
   app.js draws the board; this runs the game and the panel. Exposes window.LanternWatch. */
(function () {
  'use strict';
  const C = window.Corner, $ = C.$, L = window.Lanterns, P = window.LanternPlayers;
  const PACE = { slow: 2600, steady: 1300, quick: 350 };
  const FULL = 24;                                  // twelve lanterns each
  const KIND = ['straight', 'slanted'];
  const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  const other = p => 3 - p;

  const JUDGE = { iters: 3500 };                    // what the chances were fitted to

  window.LanternWatch = function (env) {
    const { prefs } = env;
    // { seed, seats: [a, b], who: [0, orange, blue], fair, took, moves, movers, odds, turn, counted }. Under the fair
    // start b may take over a's first lantern. Then (took) the two change colours, and who is the other way round.
    let g = null;
    let at = 0, on = false, playing = false, one = false, th = null, timer = 0, hoverAt = -1, tookAt = 0;
    const tally = C.store.get('lanterns:watched', {}) || {};

    // ---------------------------------------------------------------- names
    const plain = p => P.ALL[g.who[p]].name;
    const twins = () => g.who[1] === g.who[2];
    const name = p => (twins() ? (p === 1 ? 'Orange ' : 'Blue ') : '') + plain(p);
    const of = p => name(p) + '’s';
    const pct = v => Math.round(v * 100) + '%';
    const pair = () => [g.who[1], g.who[2]].sort((a, b) => P.order.indexOf(b) - P.order.indexOf(a));
    const book = () => pair().join(' ') + (twins() && g.fair ? ' fair' : '');   // where their games are counted

    // ---------------------------------------------------------------- the game
    function open(seed, who, saved) {
      halt();
      on = true;
      g = { seed, seats: who.slice(), who: [0, ...who], fair: saved ? !!saved.fair : prefs.fair, took: false, moves: [], movers: [], odds: [], turn: null, counted: false };
      at = 0;
      if (saved && Array.isArray(saved.moves)) {
        if (g.fair && saved.took && saved.moves.length) change();
        g.moves = saved.moves.slice(); g.movers = env.show(seed, g.moves, g.fair, g.took).movers.slice(); g.moves.length = g.movers.length;
        g.odds = (saved.odds || []).slice(0, g.moves.length + 1); g.counted = !!saved.counted;
        at = C.clamp(saved.at == null ? g.moves.length : saved.at, 0, g.moves.length);
      }
      show(at);
      if (overAt() && g.moves.length) reckon();
      playing = !overAt() || at < g.moves.length;
      save();
      next();
    }
    function change() { g.took = true; g.who = [0, g.seats[1], g.seats[0]]; }
    // a first lantern that may still change hands
    const offered = () => g.fair && !g.took && g.moves.length === 1 && at === 1;
    function close() { halt(); on = false; g = null; $('#banner').hidden = true; }
    function halt() { clearTimeout(timer); if (th) th.stop(); th = null; one = false; }
    function save() { C.store.set('lanterns:watch', { seed: g.seed, who: g.seats, fair: g.fair, took: g.took, moves: g.moves, odds: g.odds, at, counted: g.counted }); }
    function show(k) { at = k; env.show(g.seed, g.moves.slice(0, k), g.fair, g.took); $('#banner').hidden = true; refresh(); }
    const atTip = () => at === g.moves.length;
    const overAt = () => atTip() && env.game.s.over;

    // whatever comes next: a move already known, a word from the judge, or some thinking
    function next() {
      clearTimeout(timer);
      if (!on || th) return;
      if (document.hidden) { timer = setTimeout(next, 500); return; }
      const s = env.game.s;
      if (!atTip()) { if (playing || one) timer = setTimeout(() => step(g.moves[at], true), one ? 0 : Math.max(0, wait())); return; }
      if (g.odds.length <= at) { judge(); return; }
      if (s.over) { ended(); return; }
      if (playing || one) ponder();
    }
    const wait = () => PACE[prefs.pace] - (performance.now() - tookAt);
    function step(m, known) {
      if (!on) return;
      const mover = env.game.s.toMove;
      if (g.fair && !g.took && at === 1) env.dye();
      if (!known) { g.moves.length = at; g.movers.length = at; g.odds.length = at + 1; g.moves.push(m); g.movers.push(mover); }
      at++; one = false; tookAt = performance.now();
      env.hang(m);
      save(); refresh(); next();
    }
    function takeOver() {
      change(); env.game.took = true; env.dye(); one = false; tookAt = performance.now();
      save(); refresh(); next();
    }
    function judge() {
      const s = env.game.s, k = at;
      const put = v => { g.odds[k] = v; save(); refresh(); next(); };
      if (s.over) { put(L.winner(s) === 1 ? 1 : 0); return; }
      th = P.think(JUDGE, s, -1, { done(m, t) { th = null; put(P.chance(s.toMove === 1 ? t.rate : 1 - t.rate, s.ply, s.toMove)); } });
      th.judge = true;
    }
    function ponder() {
      const s = env.game.s, me = s.toMove, last = g.movers.lastIndexOf(other(me));
      let told = 0;
      th = P.think(P.ALL[g.who[me]], s, last < 0 ? -1 : g.moves[last], {
        least: Math.max(120, wait()), fair: g.fair && !g.moves.length,
        step() { const t = performance.now(); if (t - told > 160) { told = t; status(); } },
        done(m, t) { th = null; if (offered() && P.wants(P.ALL[g.who[me]], t)) takeOver(); else if (m >= 0) step(m, false); },
      });
      refresh();
    }

    // ---------------------------------------------------------------- the end, and what decided it
    function reckon() {
      let best = 0;
      g.turn = null;
      for (let k = 1; k <= g.moves.length; k++) {
        const d = g.odds[k] - g.odds[k - 1];
        if (k < g.moves.length && Math.abs(d) > Math.abs(best)) { best = d; g.turn = { k, d }; }
      }
      if (g.turn && Math.abs(best) < 0.12) g.turn = null;
    }
    function ended() {
      const s = env.game.s, w = L.winner(s), c = L.count(s);
      playing = false;
      reckon();
      if (!g.counted) {
        const key = book(), t = tally[key] || (tally[key] = [0, 0]);
        t[twins() ? ((w === 1) !== g.took ? 0 : 1) : pair().indexOf(g.who[w])]++;
        C.store.set('lanterns:watched', tally);
        g.counted = true; save();
      }
      const tie = c[1] === c[2] ? `, and a tie goes to whoever ${g.fair ? 'had the first lantern' : 'went first'}` : '', b = $('#banner');
      b.innerHTML = `<h2>${C.esc(name(w))} wins</h2><p>${c[w]} lantern${c[w] === 1 ? '' : 's'} burning to ${c[other(w)]}${tie}.</p>
        <div class="row"><button class="primary" id="w-another">New garden</button><button id="w-swap">Swap sides</button></div>`;
      b.hidden = false;
      $('#w-another').addEventListener('click', () => env.again(C.seedWord(), g.seats));
      $('#w-swap').addEventListener('click', () => env.again(g.seed, [g.seats[1], g.seats[0]]));
      refresh();
    }
    // the move that changed the most, in words, and shown once more
    function story() {
      if (!g.turn) return 'It was close all the way.';
      const { k, d } = g.turn, p = g.movers[k - 1], v = i => pct(p === 1 ? g.odds[i] : 1 - g.odds[i]);
      return `Move ${k} mattered most: ${name(p)} hung a ${KIND[g.moves[k - 1] & 1]} lantern and its chances ${(d > 0) === (p === 1) ? 'rose' : 'fell'} from ${v(k - 1)} to ${v(k)}.`;
    }
    function seeTurn() {
      if (!g.turn) return;
      const k = g.turn.k;
      go(k - 1); one = true;
      clearTimeout(timer); timer = setTimeout(() => { if (on && at === k - 1) step(g.moves[k - 1], true); }, 700);
    }

    // ---------------------------------------------------------------- back and forth
    function go(k) {
      halt(); playing = false;
      show(C.clamp(k, 0, g.moves.length));
      save();
      if (g.odds.length <= at) next();
    }
    function toggle() {
      if (playing) { playing = false; if (th && !th.judge) { th.stop(); th = null; } clearTimeout(timer); refresh(); next(); return; }
      if (overAt()) { go(0); }                      // from the end, the same game once more
      playing = true; tookAt = 0; $('#banner').hidden = true;
      refresh(); next();
    }
    function forward() {
      if (overAt()) return;
      if (th && !th.judge) { th.stop(); th = null; }
      playing = false; one = true; tookAt = 0;
      refresh(); next();
    }
    function back() { if (at > 0) go(at - 1); }

    // ---------------------------------------------------------------- the panel
    function told(k) {                              // what move k did, in words
      if (!k) return '';
      const e = env.event, p = g.movers[k - 1], q = other(p);
      if (k === 1 && g.took) return `${name(q)} hung a ${KIND[g.moves[0] & 1]} lantern, and ${name(p)} took it over.`;
      let t = `${name(p)} hung a ${KIND[g.moves[k - 1] & 1]} lantern`;
      if (!e) return t + '.';
      if (e.out[q]) t += ` and put out ${NUM[e.out[q]] || e.out[q]} of ${of(q)}`;
      t += '.';
      if (e.out[p]) t += e.out[p] === 1 ? ' One of its own went out too.' : ` ${C.fmt(e.out[p])} of its own went out too.`;
      if (e.passed) t += ` ${name(e.passed)} has nowhere left to hang one, so ${name(other(e.passed))} goes again.`;
      return t;
    }
    function status() {
      if (!g) return;
      const s = env.game.s, me = s.toMove;
      let now = '';
      if (th && !th.judge) {
        const p = P.ALL[g.who[me]];
        now = `${name(me)} ${P.doing(p, g.fair && !g.moves.length, offered())}`;
        if (th.iters) now += ` ${C.fmt(th.iters)} games so far.`;
      } else if (overAt()) now = g.odds.length > at ? story() : '';
      else if (!playing) now = 'Paused.';
      const first = at ? `Move ${at}. ${told(at)}` : `An empty garden. ${name(g.took ? 2 : 1)} goes first.`;
      const html = `${C.esc(first)} <span class="muted">${C.esc(now) || '&nbsp;'}</span>`;
      if ($('#status').innerHTML !== html) $('#status').innerHTML = html;
      env.say(overAt() ? `${first} ${name(L.winner(s))} wins.` : first);
    }
    function refresh() {
      if (!g) return;
      const s = env.game.s, c = L.count(s);
      for (const [p, id] of [[1, 'you'], [2, 'them']]) {
        $('#sc-' + id).innerHTML = `${c[p]} <small>burning</small>`;
        env.hand($('#hand-' + id), s.supply[p]);
        $('#who-' + id).classList.toggle('turn', !s.over && s.toMove === p);
        $('#pick-' + p).value = g.who[p];
        $('#about-' + p).textContent = P.ALL[g.who[p]].about;
      }
      status();
      const go2 = $('#w-play');
      go2.setAttribute('aria-label', playing ? 'Pause' : overAt() ? 'Play it again' : 'Play');
      go2.innerHTML = playing ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
      $('#w-back').disabled = !at;
      $('#w-on').disabled = overAt();
      $('#w-take').hidden = s.over; $('#w-turn').hidden = !(s.over && g.turn);
      if (g.turn) $('#w-turn').textContent = `See move ${g.turn.k}`;
      const t = tally[book()];
      $('#record').textContent = !t ? '' : twins() ? `So far, whoever ${g.fair ? 'hung the first lantern' : 'went first'} has won ${t[0]} of ${t[0] + t[1]}.` : `So far: ${P.ALL[pair()[0]].name} ${t[0]}, ${P.ALL[pair()[1]].name} ${t[1]}.`;
      chart();
    }

    // ---------------------------------------------------------------- the chart: whose chances are better
    const CW = 320, CH = 142, LX = 1, RX = 284, TY = 20, BY = 122;
    const X = k => LX + (RX - LX) * k / Math.max(FULL, g.moves.length), Y = v => TY + (BY - TY) * (1 - v);
    const says = k => { const v = g.odds[k]; return v == null ? '' : v >= 0.5 ? `${name(1)} ${pct(v)}` : `${name(2)} ${pct(1 - v)}`; };
    function chart() {
      const n = g.odds.length, svg = $('#odds'), pts = g.odds.map((v, k) => `${X(k).toFixed(1)} ${Y(v).toFixed(1)}`);
      const line = a => (a.length ? 'M' + a.join('L') : ''), mid = Y(0.5);
      const area = n > 1 ? `M${X(0).toFixed(1)} ${mid}L${pts.join('L')}L${X(n - 1).toFixed(1)} ${mid}Z` : '';
      const k = hoverAt >= 0 ? hoverAt : at, v = g.odds[Math.min(k, n - 1)];
      let h = `<defs><clipPath id="oc1"><rect x="0" y="0" width="${CW}" height="${mid}"/></clipPath><clipPath id="oc2"><rect x="0" y="${mid}" width="${CW}" height="${CH}"/></clipPath></defs>`;
      for (const y of [TY, mid, BY]) h += `<path class="grid" d="M${LX} ${y}H${RX}"/>`;
      h += `<text x="${RX + 6}" y="${TY + 4}">100%</text><text x="${RX + 6}" y="${mid + 4}">50%</text><text x="${RX + 6}" y="${BY + 4}">100%</text>`;
      if (area) h += `<path d="${area}" class="a1" clip-path="url(#oc1)"/><path d="${area}" class="a2" clip-path="url(#oc2)"/>`;
      h += `<path class="later" d="${line(pts.slice(at))}"/><path class="line" d="${line(pts.slice(0, at + 1))}"/>`;
      h += `<rect class="lamp1" x="${LX}" y="4" width="8" height="8" rx="2"/><text class="who" x="${LX + 14}" y="12.5">${C.esc(name(1))}</text>`;
      h += `<rect class="lamp2" x="${LX + 0.8}" y="${CH - 11.2}" width="6.4" height="6.4" rx="1.5" transform="rotate(45 ${LX + 4} ${CH - 8})"/><text class="who" x="${LX + 14}" y="${CH - 3.5}">${C.esc(name(2))}</text>`;
      for (const m of [12, 18, 24]) h += `<text x="${X(m)}" y="${CH - 4}" text-anchor="${m === 24 ? 'end' : 'middle'}">${m === 24 ? 'move 24' : m}</text>`;
      if (v != null) {
        const x = X(Math.min(k, n - 1));
        h += `<path class="now" d="M${x} ${TY}V${BY}"/>`;
        if (g.turn && atTip() && hoverAt < 0) h += `<circle class="turn" cx="${X(g.turn.k)}" cy="${Y(g.odds[g.turn.k])}" r="7"/>`;
        h += `<circle class="dot" cx="${x}" cy="${Y(v)}" r="4.5"/>`;
      }
      svg.innerHTML = h;
      $('#odds-say').textContent = v == null ? '' : `${k ? 'move ' + k : 'start'}: ${says(Math.min(k, n - 1))}`;
      svg.setAttribute('aria-valuemax', String(g.moves.length)); svg.setAttribute('aria-valuenow', String(at));
      svg.setAttribute('aria-valuetext', `${at ? 'Move ' + at : 'The start'}, ${says(Math.min(at, n - 1))}`);
    }

    // ---------------------------------------------------------------- input
    const svg = $('#odds');
    const kAt = e => { const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * CW; return C.clamp(Math.round((x - LX) / (RX - LX) * Math.max(FULL, g.moves.length)), 0, g.moves.length); };
    let drag = false;
    svg.addEventListener('pointerdown', e => { if (!g) return; drag = true; svg.setPointerCapture(e.pointerId); hoverAt = -1; go(kAt(e)); });
    svg.addEventListener('pointermove', e => { if (!g) return; const k = kAt(e); if (drag) { if (k !== at) go(k); } else if (e.pointerType === 'mouse' && k !== hoverAt) { hoverAt = k; chart(); } });
    svg.addEventListener('pointerup', () => { drag = false; });
    svg.addEventListener('pointercancel', () => { drag = false; });
    svg.addEventListener('pointerleave', () => { hoverAt = -1; if (g) chart(); });
    $('#w-play').addEventListener('click', toggle);
    $('#w-back').addEventListener('click', back);
    $('#w-on').addEventListener('click', forward);
    $('#w-turn').addEventListener('click', seeTurn);
    $('#w-take').addEventListener('click', () => { const s = env.game.s; if (!s.over) env.take(g.seed, s.toMove, g.moves.slice(0, at), g.who[other(s.toMove)], g.fair, g.took && at > 0); });
    for (const p of [1, 2]) {
      const sel = $('#pick-' + p);
      sel.innerHTML = P.order.map(id => `<option value="${id}">${P.ALL[id].name}</option>`).join('');
      sel.addEventListener('change', () => { const who = g.seats.slice(); who[(g.took ? 3 - p : p) - 1] = sel.value; env.again(g.seed, who); });
    }
    document.addEventListener('keydown', e => {
      if (!on || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = document.activeElement, tag = el ? el.tagName : '';
      if (/INPUT|SELECT|TEXTAREA/.test(tag)) return;
      if (e.key === ' ') { if (tag === 'BUTTON' || tag === 'A') return; toggle(); }
      else if (e.key === 'ArrowLeft') back();
      else if (e.key === 'ArrowRight') forward();
      else if (e.key === 'Home') go(0);
      else if (e.key === 'End') go(g.moves.length);
      else return;
      e.preventDefault();
    });

    return {
      open, close, go, toggle, forward, back, refresh, next,
      // the fair start was switched on or off
      fair() { if (g.moves.length < 2) env.again(g.seed, g.seats); else $('#tip').textContent = 'From the next game on.'; },
      get on() { return on; }, get game() { return g; }, get at() { return at; }, get playing() { return playing; },
      get thinking() { return th && !th.judge ? th : null; },
      name: p => name(p),
    };
  };
})();
